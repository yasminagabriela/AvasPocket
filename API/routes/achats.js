// Les achats : acheter = CRÉER un achat.
//   POST /api/achats   corps : { type: "nourriture", id: 4 }, { type: "jouet", id: 1 } ou { type: "soin", id: 1 }
// Réponse : { message, article, catalogue } (le solde et l'inventaire à jour)
// Le paiement passe par modeles/pieces.js (depenser) : jamais de solde négatif.
const express = require("express");
const pool = require("../Database/db");
const { requireLogin } = require("../outils/session");
const transaction = require("../Database/transaction");
const { ok, ErreurApi, verifierChamps } = require("../outils/reponses");
const { verifierId } = require("../regles/validation");
const { depenser } = require("../modeles/pieces");
const { lireCatalogue } = require("../modeles/catalogue");





const router = express.Router();





// Le type d'article → sa table. Les noms de tables viennent de NOTRE code (pas du client).
const TABLES = { nourriture: "foods", jouet: "toys", soin: "medicines" };

router.post("/api/achats", requireLogin, async (req, res) => {
  const userId = req.session.userId;
  const type = String(req.body.type || "");
  const id = Number(req.body.id);

  const champs = {};
  if (!Object.keys(TABLES).includes(type)) champs.type = "Le type doit être nourriture, jouet ou soin.";
  const e = verifierId(id); if (e) champs.id = e;
  verifierChamps(champs);

  const article = await transaction(async (conn) => {
    // Verrouille le joueur : deux achats rapides sont traités l'un après l'autre
    await conn.query("SELECT id FROM users WHERE id = ? FOR UPDATE", [userId]);

    // Le prix vient de la base, jamais du client.
    // Le nom de la table vient de NOTRE code (pas du client) : pas d'injection possible.
    const table = TABLES[type];
    const [articles] = await conn.query(`SELECT id, name, price FROM ${table} WHERE id = ?`, [id]);
    if (articles.length === 0) {
      throw new ErreurApi(404, "Cet article n'existe pas.");
    }
    const article = articles[0];

    // Un jouet s'achète une seule fois : on le garde pour toujours
    if (type === "jouet") {
      const [deja] = await conn.query(
        "SELECT toy_id FROM user_toys WHERE user_id = ? AND toy_id = ?",
        [userId, id]
      );
      if (deja.length > 0) {
        throw new ErreurApi(409, "Tu as déjà ce jouet !");
      }
    }

    // Payer (refusé si le joueur n'a pas assez de pièces)
    if (!(await depenser(conn, userId, article.price))) {
      throw new ErreurApi(400, "Tu n'as pas assez de pièces.");
    }

    // Donner l'article
    if (type === "nourriture") {
      await conn.query(
        `INSERT INTO user_food_inventory (user_id, food_id, quantity) VALUES (?, ?, 1)
         ON DUPLICATE KEY UPDATE quantity = quantity + 1`,
        [userId, id]
      );
    } else if (type === "soin") {
      // Un médicament se garde dans l'inventaire jusqu'à ce qu'on en ait besoin
      await conn.query(
        `INSERT INTO user_medicine_inventory (user_id, medicine_id, quantity) VALUES (?, ?, 1)
         ON DUPLICATE KEY UPDATE quantity = quantity + 1`,
        [userId, id]
      );
    } else {
      await conn.query("INSERT INTO user_toys (user_id, toy_id) VALUES (?, ?)", [userId, id]);
    }
    return article;
  });

  ok(res, {
    message: "Merci pour ton achat !",
    article: article.name,
    catalogue: await lireCatalogue(pool, userId),
  }, 201);
});

module.exports = router;
