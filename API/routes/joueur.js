// GET /api/joueur : les infos du joueur connecté (pour la page d'accueil et le jeu Godot).
const express = require("express");
const pool = require("../Database/db");
const { requireLogin } = require("./session");

const router = express.Router();

router.get("/api/joueur", requireLogin, async (req, res) => {
  try {
    // On ne renvoie jamais password_hash ni le courriel : seulement ce dont le jeu a besoin.
    const [lignes] = await pool.query(
      "SELECT username, coins, timezone FROM users WHERE id = ?",
      [req.session.userId]
    );
    if (lignes.length === 0) {
      return res.status(401).json({ erreur: "Compte introuvable" });
    }
    res.json(lignes[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ erreur: "Erreur du serveur" });
  }
});

module.exports = router;
