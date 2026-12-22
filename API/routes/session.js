// La ressource « session » : se connecter = créer une session, se déconnecter = la supprimer.
//   POST   /api/session   → connexion
//   DELETE /api/session   → déconnexion
const express = require("express");
const bcrypt = require("bcryptjs");
const pool = require("../Database/db");
const { ouvrirSession, fermerSession } = require("../outils/session");
const { ok, ErreurApi, verifierChamps } = require("../outils/reponses");

const router = express.Router();





// ---------- POST /api/session : connexion ----------
// Corps : { username, password, seSouvenir }
router.post("/api/session", async (req, res) => {
  const username = String(req.body.username || "").trim();
  const password = String(req.body.password || "");
  const seSouvenir = Boolean(req.body.seSouvenir);

  const champs = {};
  if (!username) champs.username = "Entre ton nom d'utilisateur.";
  if (!password) champs.password = "Entre ton mot de passe.";
  verifierChamps(champs);

  const [lignes] = await pool.query(
    "SELECT id, username, password_hash FROM users WHERE username = ?",
    [username]
  );
  const user = lignes[0];

  // bcrypt.compare hache le mot de passe reçu et le compare au hachage enregistré.
  // Même message dans les deux cas : on ne révèle pas si le nom d'utilisateur existe.
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    throw new ErreurApi(401, "Nom d'utilisateur ou mot de passe incorrect.");
  }

  await ouvrirSession(req, user, seSouvenir);
  ok(res, { username: user.username }, 201);
});





// ---------- DELETE /api/session : déconnexion ----------
// DELETE (et pas un simple lien GET) : un autre site ne peut pas déconnecter le joueur avec une image.
router.delete("/api/session", async (req, res) => {
  await fermerSession(req, res);
  ok(res, null);
});





module.exports = router;
