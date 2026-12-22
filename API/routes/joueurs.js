// La ressource « joueur » : le CRUD complet du compte.
//   POST   /api/joueurs       → créer un compte (inscription)
//   GET    /api/joueurs/moi   → lire son profil
//   PUT    /api/joueurs/moi   → modifier son courriel, son fuseau horaire ou son mot de passe
//   DELETE /api/joueurs/moi   → supprimer son compte (et tout ce qui lui appartient)
//
// « moi » = le joueur connecté : on ne peut jamais lire ou modifier le compte de quelqu'un d'autre.
const express = require("express");
const bcrypt = require("bcryptjs");
const pool = require("../Database/db");
const { requireLogin, ouvrirSession, fermerSession } = require("../outils/session");
const { ok, ErreurApi, verifierChamps } = require("../outils/reponses");
const {
  verifierUsername, verifierEmail, verifierMotDePasse, verifierFuseau,
} = require("../regles/validation");

const router = express.Router();






// Le profil, sans jamais le mot de passe haché
async function lireProfil(userId) {
  const [lignes] = await pool.query(
    "SELECT username, email, timezone, coins AS pieces, created_at FROM users WHERE id = ?",
    [userId]
  );
  return lignes[0] || null;
}







// Vérifie le mot de passe actuel du joueur (pour les actions sensibles)
async function motDePasseCorrect(userId, motDePasse) {
  const [lignes] = await pool.query("SELECT password_hash FROM users WHERE id = ?", [userId]);
  return lignes.length > 0 && (await bcrypt.compare(motDePasse, lignes[0].password_hash));
}






// Une erreur « doublon » de MySQL → une erreur 409 sur le bon champ
function erreurDoublon(err) {
  if (err.code !== "ER_DUP_ENTRY") return err;
  return err.message.includes("uq_users_email")
    ? new ErreurApi(409, "Ce courriel est déjà utilisé.", { email: "Ce courriel est déjà utilisé." })
    : new ErreurApi(409, "Ce nom d'utilisateur est déjà pris.", { username: "Ce nom d'utilisateur est déjà pris." });
}










// ---------- POST /api/joueurs : inscription ----------
// Corps : { username, email, password, confirmPassword, terms, timezone }
router.post("/api/joueurs", async (req, res) => {
  // String(...) : on ne fait jamais confiance au type de ce qui arrive du client.
  const username = String(req.body.username || "").trim();
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  const confirmPassword = String(req.body.confirmPassword || "");
  const timezone = String(req.body.timezone || "America/Toronto");

  // On vérifie TOUS les champs et on renvoie toutes les erreurs d'un coup, une par champ.
  const champs = {};
  const e1 = verifierUsername(username); if (e1) champs.username = e1;
  const e2 = verifierEmail(email); if (e2) champs.email = e2;
  const e3 = verifierMotDePasse(password); if (e3) champs.password = e3;
  if (password !== confirmPassword) champs.confirmPassword = "Les mots de passe ne correspondent pas.";
  if (!req.body.terms) champs.terms = "Tu dois accepter les conditions d'utilisation.";
  const e4 = verifierFuseau(timezone); if (e4) champs.timezone = e4;
  verifierChamps(champs);  // lance une erreur 400 s'il y a au moins une erreur

  // 10 = « coût » du hachage : assez lent pour décourager les attaques, assez rapide pour nous.
  const hash = await bcrypt.hash(password, 10);
  let resultat;
  try {
    // Les ? sont remplacés de façon sécuritaire par mysql2 (pas d'injection SQL).
    [resultat] = await pool.query(
      "INSERT INTO users (username, email, password_hash, timezone) VALUES (?, ?, ?, ?)",
      [username, email, hash, timezone]
    );
  } catch (err) {
    // Les index UNIQUE empêchent les doublons, même si deux inscriptions arrivent en même temps.
    throw erreurDoublon(err);
  }

  await ouvrirSession(req, { id: resultat.insertId, username }, false);
  ok(res, await lireProfil(resultat.insertId), 201);  // 201 = « créé »
});








// ---------- GET /api/joueurs/moi : lire son profil ----------
router.get("/api/joueurs/moi", requireLogin, async (req, res) => {
  const profil = await lireProfil(req.session.userId);
  if (!profil) {
    // Le compte a été supprimé pendant que la session existait encore
    await fermerSession(req, res);
    throw new ErreurApi(401, "Compte introuvable.");
  }
  ok(res, profil);
});








// ---------- PUT /api/joueurs/moi : modifier son compte ----------
// Corps (tout est optionnel, mais au moins un changement) :
//   { email, timezone, nouveauMotDePasse, confirmation, motDePasseActuel }
// Changer le courriel ou le mot de passe demande le mot de passe actuel.
router.put("/api/joueurs/moi", requireLogin, async (req, res) => {
  const userId = req.session.userId;
  const changements = {};
  const champs = {};

  if (req.body.email !== undefined) {
    const email = String(req.body.email).trim().toLowerCase();
    const e = verifierEmail(email);
    if (e) champs.email = e; else changements.email = email;
  }
  if (req.body.timezone !== undefined) {
    const timezone = String(req.body.timezone);
    const e = verifierFuseau(timezone);
    if (e) champs.timezone = e; else changements.timezone = timezone;
  }
  if (req.body.nouveauMotDePasse !== undefined) {
    const nouveau = String(req.body.nouveauMotDePasse);
    const e = verifierMotDePasse(nouveau);
    if (e) champs.nouveauMotDePasse = e;
    else if (nouveau !== String(req.body.confirmation || "")) champs.confirmation = "Les mots de passe ne correspondent pas.";
    else changements.password_hash = await bcrypt.hash(nouveau, 10);
  }

  const sensible = changements.email !== undefined || changements.password_hash !== undefined;
  if (sensible && !(await motDePasseCorrect(userId, String(req.body.motDePasseActuel || "")))) {
    champs.motDePasseActuel = "Mot de passe actuel incorrect.";
  }
  verifierChamps(champs);

  if (Object.keys(changements).length === 0) {
    throw new ErreurApi(400, "Rien à modifier.");
  }

  // Construit « SET email = ?, timezone = ? » seulement avec les champs à changer.
  // Les noms de colonnes viennent de NOTRE code (pas du client) : pas d'injection possible.
  const colonnes = Object.keys(changements).map((colonne) => `${colonne} = ?`).join(", ");
  try {
    await pool.query(`UPDATE users SET ${colonnes} WHERE id = ?`, [...Object.values(changements), userId]);
  } catch (err) {
    throw erreurDoublon(err);
  }

  ok(res, await lireProfil(userId));
});








// ---------- DELETE /api/joueurs/moi : supprimer son compte ----------
// Corps : { motDePasse } — on confirme avec le mot de passe, c'est irréversible.
// Grâce aux ON DELETE CASCADE de la base, ses oiseaux, son inventaire,
// ses jouets et ses déblocages sont supprimés avec lui.
router.delete("/api/joueurs/moi", requireLogin, async (req, res) => {
  const userId = req.session.userId;
  if (!(await motDePasseCorrect(userId, String(req.body.motDePasse || "")))) {
    throw new ErreurApi(400, "Certains champs ne sont pas valides.", { motDePasse: "Mot de passe incorrect." });
  }

  await pool.query("DELETE FROM users WHERE id = ?", [userId]);
  await fermerSession(req, res);
  ok(res, null);
});

module.exports = router;
