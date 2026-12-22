// La boutique de Milo :
//   GET  /api/boutique          → le catalogue (prix + ce que le joueur possède déjà)
//   POST /api/boutique/acheter  → acheter une nourriture ou un jouet
// Le paiement passe par pieces.js (depenser) : jamais de solde négatif.
const express = require("express");
const pool = require("../Database/db");
const { requireLogin } = require("./session");
const { depenser, lirePieces } = require("./pieces");

const router = express.Router();








// Le catalogue complet, avec ce que CE joueur possède.
// On ne dit pas quels objets sont les préférés de son oiseau : à découvrir en jouant !
async function lireCatalogue(db, userId) {
  const [nourriture] = await db.query(
    `SELECT f.id, f.name AS nom, f.category AS categorie, f.price AS prix,
            COALESCE(i.quantity, 0) AS quantite
     FROM foods f
     LEFT JOIN user_food_inventory i ON i.food_id = f.id AND i.user_id = ?
     ORDER BY f.price, f.id`,
    [userId]
  );
  const [jouets] = await db.query(
    `SELECT t.id, t.name AS nom, t.price AS prix,
            (ut.toy_id IS NOT NULL) AS possede
     FROM toys t
     LEFT JOIN user_toys ut ON ut.toy_id = t.id AND ut.user_id = ?
     ORDER BY t.price, t.id`,
    [userId]
  );
  for (const jouet of jouets) jouet.possede = Boolean(jouet.possede);
  return {
    pieces: await lirePieces(db, userId),
    nourriture,
    jouets,
  };
}








// ----------- GET /api/boutique -------------

router.get("/api/boutique", requireLogin, async (req, res) => {
  try {
    res.json(await lireCatalogue(pool, req.session.userId));
  } catch (err) {
    console.error(err);
    res.status(500).json({ erreur: "Erreur du serveur" });
  }
});





// POST /api/boutique/acheter   corps JSON : { "type": "nourriture", "id": 4 }
//                                           { "type": "jouet", "id": 1 }
// Réponse : { message, pieces, catalogue }
router.post("/api/boutique/acheter", requireLogin, async (req, res) => {
  const userId = req.session.userId;
  const type = String(req.body.type || "");
  const id = Number(req.body.id);

  if (!["nourriture", "jouet"].includes(type) || !Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ erreur: "Article invalide." });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // Verrouille le joueur : deux achats rapides sont traités l'un après l'autre
    await conn.query("SELECT id FROM users WHERE id = ? FOR UPDATE", [userId]);

    // Le prix vient de la base, jamais du client
    const table = type === "nourriture" ? "foods" : "toys";
    const [articles] = await conn.query(`SELECT id, name, price FROM ${table} WHERE id = ?`, [id]);
    if (articles.length === 0) {
      await conn.rollback();
      return res.status(404).json({ erreur: "Cet article n'existe pas." });
    }
    const article = articles[0];

    // Un jouet s'achète une seule fois : on le garde pour toujours
    if (type === "jouet") {
      const [deja] = await conn.query(
        "SELECT toy_id FROM user_toys WHERE user_id = ? AND toy_id = ?",
        [userId, id]
      );
      if (deja.length > 0) {
        await conn.rollback();
        return res.status(409).json({ erreur: "Tu as déjà ce jouet !" });
      }
    }

    // Payer (refusé si le joueur n'a pas assez de pièces)
    const paye = await depenser(conn, userId, article.price);
    if (!paye) {
      await conn.rollback();
      return res.status(400).json({ erreur: "Tu n'as pas assez de pièces." });
    }

    // Donner l'article
    if (type === "nourriture") {
      await conn.query(
        `INSERT INTO user_food_inventory (user_id, food_id, quantity) VALUES (?, ?, 1)
         ON DUPLICATE KEY UPDATE quantity = quantity + 1`,
        [userId, id]
      );
    } else {
      await conn.query("INSERT INTO user_toys (user_id, toy_id) VALUES (?, ?)", [userId, id]);
    }

    await conn.commit();

    res.json({
      message: "Merci pour ton achat !",
      article: article.name,
      catalogue: await lireCatalogue(pool, userId),  // le solde et l'inventaire à jour
    });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ erreur: "Erreur du serveur" });
  } finally {
    conn.release();
  }
});





module.exports = router;
