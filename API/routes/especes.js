// La ressource « espèce » (lecture seulement).
const express = require("express");
const pool = require("../Database/db");
const { requireLogin } = require("../outils/session");
const { ok } = require("../outils/reponses");

const router = express.Router();






//   GET /api/especes → les espèces et les variations que CE joueur peut choisir

router.get("/api/especes", requireLogin, async (req, res) => {
  // Une variation est disponible si elle est « de départ » OU débloquée par ce joueur.
  // LEFT JOIN : garde toutes les variations, même celles sans ligne dans user_unlocks.
  const [lignes] = await pool.query(
    `SELECT s.id AS espece_id, s.name AS espece, v.id AS variation_id, v.name AS variation
     FROM species s
     JOIN species_variations v ON v.species_id = s.id
     LEFT JOIN user_unlocks u  ON u.variation_id = v.id AND u.user_id = ?
     WHERE v.is_starter = TRUE OR u.user_id IS NOT NULL
     ORDER BY s.id, v.id`,
    [req.session.userId]
  );

  // Regroupe les lignes par espèce : [{ id, nom, variations: [{ id, nom }] }]
  const especes = [];
  for (const ligne of lignes) {
    let espece = especes.find((e) => e.id === ligne.espece_id);
    if (!espece) {
      espece = { id: ligne.espece_id, nom: ligne.espece, variations: [] };
      especes.push(espece);
    }
    espece.variations.push({ id: ligne.variation_id, nom: ligne.variation });
  }

  ok(res, especes);
});







module.exports = router;
