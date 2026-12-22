// Les pièces du joueur : le SEUL endroit qui change le solde.
// Les pièces appartiennent au compte (table users), pas à l'oiseau :
// elles restent quand un oiseau part à la volière, et la boutique s'en servira.
//
// « db » : le pool, ou la connexion d'une transaction en cours.

const express = require("express");
const pool = require("./Database/db");
const { requireLogin } = require("./session");

const GAIN_ACTION = 2;  // pièces gagnées pour chaque action acceptée par l'oiseau

// Lit le solde du joueur
async function lirePieces(db, userId) {
  const [lignes] = await db.query("SELECT coins FROM users WHERE id = ?", [userId]);
  return lignes.length ? lignes[0].coins : 0;
}

// Ajoute des pièces (en une seule requête : jamais de valeur perdue)
async function gagner(db, userId, montant) {
  await db.query("UPDATE users SET coins = coins + ? WHERE id = ?", [montant, userId]);
}

// Retire des pièces SEULEMENT si le joueur en a assez.
// La vérification et le retrait se font dans la même requête :
// deux clics rapides ne peuvent pas rendre le solde négatif.
// Retourne true si l'achat a pu être payé, false sinon.
async function depenser(db, userId, montant) {
  const [resultat] = await db.query(
    "UPDATE users SET coins = coins - ? WHERE id = ? AND coins >= ?",
    [montant, userId, montant]
  );
  return resultat.affectedRows === 1;
}

// GET /api/pieces → { pieces: 54 }
const router = express.Router();

router.get("/api/pieces", requireLogin, async (req, res) => {
  try {
    res.json({ pieces: await lirePieces(pool, req.session.userId) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ erreur: "Erreur du serveur" });
  }
});

module.exports = { router, lirePieces, gagner, depenser, GAIN_ACTION };