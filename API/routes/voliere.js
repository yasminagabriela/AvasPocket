// La volière du joueur : les oiseaux qui ont gradué (la fin de la partie).
//   GET  /api/joueurs/moi/voliere   → les oiseaux gradués (l'historique du joueur)
//   POST /api/joueurs/moi/voliere   → envoyer son oiseau à la volière (graduation)
// La volière APPARTIENT au joueur : l'adresse le montre, comme l'inventaire.



const express = require("express");
const pool = require("../Database/db");
const { requireLogin } = require("../outils/session");
const transaction = require("../Database/transaction");
const { ok, ErreurApi, verifierChamps } = require("../outils/reponses");
const { verifierId } = require("../regles/validation");
const { lireOiseauActif } = require("../modeles/oiseau");
const { gagner, lirePieces } = require("../modeles/pieces");

const router = express.Router();

const RECOMPENSE_GRADUATION = 100;  // pièces gagnées quand un oiseau gradue
// Ce que la graduation débloque : la perruche verte (une seule fois par joueur)
const DEBLOCAGE = { espece: "Budgie", variation: "Green" };








// ---------- GET /api/joueurs/moi/voliere : les oiseaux gradués ----------

router.get("/api/joueurs/moi/voliere", requireLogin, async (req, res) => {
  // Les stats sont figées : on les lit telles qu'elles étaient le jour de la graduation
  const [oiseaux] = await pool.query(
    `SELECT b.id, b.name AS nom, b.gender AS genre,
            s.name AS espece, v.name AS variation,
            b.created_at AS ne_le, b.graduated_at AS gradue_le
     FROM birds b
     JOIN species s            ON s.id = b.species_id
     JOIN species_variations v ON v.id = b.variation_id
     WHERE b.user_id = ? AND b.status = 'aviary'
     ORDER BY b.graduated_at`,
    [req.session.userId]
  );
  ok(res, oiseaux);
});







// ---------- POST /api/joueurs/moi/voliere : graduation ----------
// Corps : { oiseau_id }
// Réponse : { message, pieces, deblocage } — deblocage vaut null si rien de nouveau
router.post("/api/joueurs/moi/voliere", requireLogin, async (req, res) => {
  const userId = req.session.userId;
  const oiseauId = Number(req.body.oiseau_id);

  const champs = {};
  const e = verifierId(oiseauId); if (e) champs.oiseau_id = e;
  verifierChamps(champs);

  const resultat = await transaction(async (conn) => {
    // Verrouille le joueur : un double clic ne fait pas graduer deux fois
    await conn.query("SELECT id FROM users WHERE id = ? FOR UPDATE", [userId]);

    // Autorisation : seulement SON oiseau, et seulement s'il est encore actif
    const [trouves] = await conn.query("SELECT user_id, status FROM birds WHERE id = ?", [oiseauId]);
    if (trouves.length === 0) {
      throw new ErreurApi(404, "Cet oiseau n'existe pas.");
    }
    if (trouves[0].user_id !== userId) {
      throw new ErreurApi(403, "Cet oiseau n'est pas à toi.");
    }
    if (trouves[0].status !== "active") {
      throw new ErreurApi(409, "Cet oiseau vit déjà à la volière.");
    }

    // Les règles décident (regles/gamerules.js) : l'oiseau est mis à jour avec le temps écoulé d'abord
    const oiseau = await lireOiseauActif(userId, conn);
    if (!oiseau.graduation.possible) {
      // 409 : la demande est valide, mais l'état de l'oiseau ne le permet pas encore
      throw new ErreurApi(409, `${oiseau.nom} n'est pas encore prêt. ${oiseau.graduation.manque.join(" ")}`);
    }

    // 1. L'oiseau part à la volière : ses stats ne bougeront plus
    await conn.query(
      "UPDATE birds SET status = 'aviary', graduated_at = NOW() WHERE id = ?",
      [oiseau.id]
    );

    // 2. La récompense
    await gagner(conn, userId, RECOMPENSE_GRADUATION);

    // 3. Le déblocage (INSERT IGNORE : s'il est déjà débloqué, rien ne change)
    const [ajout] = await conn.query(
      `INSERT IGNORE INTO user_unlocks (user_id, variation_id, unlocked_by_bird_id)
       SELECT ?, v.id, ?
       FROM species_variations v
       JOIN species s ON s.id = v.species_id
       WHERE s.name = ? AND v.name = ?`,
      [userId, oiseau.id, DEBLOCAGE.espece, DEBLOCAGE.variation]
    );

    return {
      message: `${oiseau.nom} rejoint la volière ! Merci d'en avoir pris soin.`,
      deblocage: ajout.affectedRows === 1 ? DEBLOCAGE : null,
    };
  });

  ok(res, { ...resultat, gain: RECOMPENSE_GRADUATION, pieces: await lirePieces(pool, userId) }, 201);
});






module.exports = router;
