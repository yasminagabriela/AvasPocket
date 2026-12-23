// La ressource « oiseau » et ses soins.
//   GET  /api/oiseaux/actif        → l'oiseau actif du joueur (null s'il n'en a pas)
//   POST /api/oiseaux              → adopter un oiseau
//   POST /api/oiseaux/:id/soins    → donner un soin (boire, bain, caresser, manger, jouer)
//
// Un soin est une ressource qu'on CRÉE (POST) : « l'oiseau 3 a reçu un bain ».
const express = require("express");
const pool = require("../Database/db");
const { requireLogin } = require("../outils/session");
const transaction = require("../Database/transaction");
const { ok, ErreurApi, verifierChamps } = require("../outils/reponses");
const { verifierNomOiseau, verifierId } = require("../regles/validation");
const { appliquerAction, ACTIONS } = require("../regles/gamerules");
const { lireOiseauActif } = require("../modeles/oiseau");
const { gagner, lirePieces, GAIN_ACTION } = require("../modeles/pieces");

const router = express.Router();







// ---------- GET /api/oiseaux/actif ----------

router.get("/api/oiseaux/actif", requireLogin, async (req, res) => {
  ok(res, await lireOiseauActif(req.session.userId));
});








// ---------- POST /api/oiseaux : adopter ----------

// Corps : { nom, variation_id }
// Le genre commence toujours à « unknown » : on le découvre plus tard, chez le vétérinaire.
router.post("/api/oiseaux", requireLogin, async (req, res) => {
  const userId = req.session.userId;
  const nom = String(req.body.nom || "").trim();
  const variationId = Number(req.body.variation_id);

  const champs = {};
  const e1 = verifierNomOiseau(nom); if (e1) champs.nom = e1;
  const e2 = verifierId(variationId); if (e2) champs.variation_id = e2;
  verifierChamps(champs);

  await transaction(async (conn) => {
    // Verrouille la ligne du joueur : si deux requêtes arrivent en même temps
    // (double clic), la deuxième attend ici que la première soit terminée.
    await conn.query("SELECT id FROM users WHERE id = ? FOR UPDATE", [userId]);

    // Un seul oiseau actif à la fois
    const [actifs] = await conn.query(
      "SELECT id FROM birds WHERE user_id = ? AND status = 'active'",
      [userId]
    );
    if (actifs.length > 0) {
      throw new ErreurApi(409, "Tu as déjà un oiseau.");
    }

    // La variation doit exister ET être disponible pour ce joueur.
    // L'espèce vient de la base, pas du client : impossible de l'inventer.
    const [variations] = await conn.query(
      `SELECT v.id, v.species_id
       FROM species_variations v
       LEFT JOIN user_unlocks u ON u.variation_id = v.id AND u.user_id = ?
       WHERE v.id = ? AND (v.is_starter = TRUE OR u.user_id IS NOT NULL)`,
      [userId, variationId]
    );
    if (variations.length === 0) {
      throw new ErreurApi(400, "Certains champs ne sont pas valides.", {
        variation_id: "Cette variation n'est pas disponible.",
      });
    }

    // Le genre, les stats et created_at prennent les valeurs par défaut de la table
    await conn.query(
      "INSERT INTO birds (user_id, name, species_id, variation_id) VALUES (?, ?, ?, ?)",
      [userId, nom, variations[0].species_id, variationId]
    );

    // Trousse de départ, seulement si l'adoption réussit : une balançoire et 3 mélanges de graines
    await conn.query(
      "INSERT IGNORE INTO user_toys (user_id, toy_id) SELECT ?, id FROM toys WHERE name = 'Swing'",
      [userId]
    );
    await conn.query(
      `INSERT INTO user_food_inventory (user_id, food_id, quantity)
       SELECT ?, id, 3 FROM foods WHERE name = 'Seed mix'
       ON DUPLICATE KEY UPDATE quantity = quantity + 3`,
      [userId]
    );
  });

  ok(res, await lireOiseauActif(userId), 201);  // 201 = « créé »
});











// ---------- POST /api/oiseaux/:id/soins : donner un soin ----------


// Corps : { type: "boire" }
//         { type: "manger", food_id: 1 }
//         { type: "jouer", toy_id: 3 }
//         { type: "soigner", medicine_id: 1 }
// Un refus de l'oiseau n'est pas une erreur : 201 avec accepte = false.
router.post("/api/oiseaux/:id/soins", requireLogin, async (req, res) => {
  const userId = req.session.userId;
  const oiseauId = Number(req.params.id);
  const type = String(req.body.type || "");

  const champs = {};
  if (!ACTIONS.includes(type)) champs.type = "Soin inconnu.";
  if (type === "manger") { const e = verifierId(Number(req.body.food_id)); if (e) champs.food_id = e; }
  if (type === "jouer") { const e = verifierId(Number(req.body.toy_id)); if (e) champs.toy_id = e; }
  if (type === "soigner") { const e = verifierId(Number(req.body.medicine_id)); if (e) champs.medicine_id = e; }
  verifierChamps(champs);

  const resultat = await transaction(async (conn) => {
    // Verrouille le joueur : deux clics rapides sont traités l'un après l'autre
    await conn.query("SELECT id FROM users WHERE id = ? FOR UPDATE", [userId]);

    // Autorisation : on ne soigne que SON oiseau.
    //   404 = cet oiseau n'existe pas
    //   403 = il existe, mais il appartient à quelqu'un d'autre
    const [trouves] = await conn.query("SELECT user_id, status FROM birds WHERE id = ?", [oiseauId]);
    if (trouves.length === 0) {
      throw new ErreurApi(404, "Cet oiseau n'existe pas.");
    }
    if (trouves[0].user_id !== userId) {
      throw new ErreurApi(403, "Cet oiseau n'est pas à toi.");
    }
    if (trouves[0].status !== "active") {
      throw new ErreurApi(409, "Cet oiseau vit maintenant à la volière.");
    }

    // L'oiseau à jour (le temps qui a passé est appliqué AVANT le soin)
    const oiseau = await lireOiseauActif(userId, conn);

    const action = { type, nourriture: null, jouet: null, medicament: null };

    if (type === "manger") {
      const foodId = Number(req.body.food_id);
      // La nourriture doit être dans l'inventaire ; on récupère aussi ce que l'espèce en pense
      const [lignes] = await conn.query(
        `SELECT f.hunger_gain, sf.suitability
         FROM user_food_inventory i
         JOIN foods f ON f.id = i.food_id
         LEFT JOIN species_foods sf ON sf.food_id = f.id AND sf.species_id = ?
         WHERE i.user_id = ? AND i.food_id = ? AND i.quantity > 0`,
        [oiseau.espece.id, userId, foodId]
      );
      if (lignes.length === 0) {
        throw new ErreurApi(400, "Certains champs ne sont pas valides.", { food_id: "Tu n'as pas cette nourriture." });
      }
      action.nourriture = lignes[0];  // suitability vaut null si l'espèce n'a pas d'avis
    }

    if (type === "jouer") {
      const toyId = Number(req.body.toy_id);
      const [possede] = await conn.query(
        "SELECT toy_id FROM user_toys WHERE user_id = ? AND toy_id = ?",
        [userId, toyId]
      );
      if (possede.length === 0) {
        throw new ErreurApi(400, "Certains champs ne sont pas valides.", { toy_id: "Tu n'as pas ce jouet." });
      }
      // Le jouet doit être dans la liste de l'espèce
      const [liste] = await conn.query(
        "SELECT is_favorite FROM species_toys WHERE species_id = ? AND toy_id = ?",
        [oiseau.espece.id, toyId]
      );
      if (liste.length === 0) {
        return { accepte: false, message: `${oiseau.nom} ne s'intéresse pas à ce jouet.`, morsure: false };
      }
      action.jouet = { is_favorite: Boolean(liste[0].is_favorite) };
    }

    if (type === "soigner") {
      const [lignes] = await conn.query(
        `SELECT m.cure_hours
         FROM user_medicine_inventory i
         JOIN medicines m ON m.id = i.medicine_id
         WHERE i.user_id = ? AND i.medicine_id = ? AND i.quantity > 0`,
        [userId, Number(req.body.medicine_id)]
      );
      if (lignes.length === 0) {
        throw new ErreurApi(400, "Certains champs ne sont pas valides.", { medicine_id: "Tu n'as pas ce médicament." });
      }
      action.medicament = lignes[0];
    }

    // Les règles décident (regles/gamerules.js)
    const r = appliquerAction(oiseau, action);

    if (r.accepte) {
      await conn.query(
        "UPDATE birds SET hunger = ?, thirst = ?, happiness = ?, tidiness = ? WHERE id = ?",
        [r.stats.hunger, r.stats.thirst, r.stats.happiness, r.stats.tidiness, oiseau.id]
      );
      // Le médicament change la santé : l'oiseau est « en convalescence » jusqu'à recovery_ends_at
      if (r.sante) {
        await conn.query(
          "UPDATE birds SET health_status = ?, recovery_ends_at = ? WHERE id = ?",
          [r.sante, r.recovery_ends_at, oiseau.id]
        );
      }
      // Ce qui a été utilisé quitte l'inventaire
      if (r.consomme && type === "manger") {
        await conn.query(
          "UPDATE user_food_inventory SET quantity = quantity - 1 WHERE user_id = ? AND food_id = ? AND quantity > 0",
          [userId, Number(req.body.food_id)]
        );
      }
      if (r.consomme && type === "soigner") {
        await conn.query(
          "UPDATE user_medicine_inventory SET quantity = quantity - 1 WHERE user_id = ? AND medicine_id = ? AND quantity > 0",
          [userId, Number(req.body.medicine_id)]
        );
      }
      // Récompense : seulement quand l'oiseau accepte (un refus ne rapporte rien)
      await gagner(conn, userId, GAIN_ACTION);
    }
    return { accepte: r.accepte, message: r.message, morsure: Boolean(r.morsure) };
  });

  ok(res, {
    ...resultat,
    gain: resultat.accepte ? GAIN_ACTION : 0,
    pieces: await lirePieces(pool, userId),  // le nouveau solde
    oiseau: await lireOiseauActif(userId),  // relu : l'humeur est recalculée avec les nouvelles stats
  }, 201);
});







module.exports = router;
