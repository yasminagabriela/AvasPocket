// L'inventaire du joueur (ce qu'il possède).
//   GET /api/joueurs/moi/inventaire → { nourriture: [...], jouets: [...] }
// L'adresse montre le lien : l'inventaire APPARTIENT au joueur.
const express = require("express");
const pool = require("../Database/db");
const { requireLogin } = require("../outils/session");
const { ok } = require("../outils/reponses");

const router = express.Router();





//   GET /api/joueurs/moi/inventaire 

router.get("/api/joueurs/moi/inventaire", requireLogin, async (req, res) => {
  const [nourriture] = await pool.query(
    `SELECT f.id, f.name AS nom, f.category AS categorie, i.quantity AS quantite
     FROM user_food_inventory i
     JOIN foods f ON f.id = i.food_id
     WHERE i.user_id = ? AND i.quantity > 0
     ORDER BY f.id`,
    [req.session.userId]
  );
  const [jouets] = await pool.query(
    `SELECT t.id, t.name AS nom
     FROM user_toys ut
     JOIN toys t ON t.id = ut.toy_id
     WHERE ut.user_id = ?
     ORDER BY t.id`,
    [req.session.userId]
  );
  ok(res, { nourriture, jouets });
});




module.exports = router;
