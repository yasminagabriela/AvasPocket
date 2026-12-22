// POST /inscription : crée un compte puis connecte le joueur.
const express = require("express");
const bcrypt = require("bcryptjs");
const pool = require("./Database/db");
const { ouvrirSession } = require("./outils/session");

const router = express.Router();

// Renvoie vers le formulaire avec un message d'erreur dans l'URL.
function erreur(res, message) {
  res.redirect("/inscription.html?erreur=" + encodeURIComponent(message));
}

// Vérifie que le fuseau horaire envoyé par le navigateur existe vraiment
// (ex. « America/Toronto »). Sinon on garde celui par défaut.
function fuseauValide(fuseau) {
  try {
    new Intl.DateTimeFormat("fr", { timeZone: fuseau });
    return fuseau.length <= 64;
  } catch {
    return false;
  }
}

router.post("/inscription", async (req, res) => {
  // String(...) : on ne fait jamais confiance au type de ce qui arrive du formulaire.
  const username = String(req.body.username || "").trim();
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  const confirmPassword = String(req.body.confirmPassword || "");
  const fuseau = String(req.body.timezone || "");

  // Les attributs HTML (required, minlength...) aident le joueur,
  // mais n'importe qui peut les contourner : le serveur revérifie tout.
  if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) {
    return erreur(res, "Le nom d'utilisateur doit avoir de 3 à 20 caractères (lettres, chiffres ou _).");
  }
  if (email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return erreur(res, "Le courriel n'est pas valide.");
  }
  // bcrypt ignore tout ce qui dépasse 72 octets : on refuse plutôt que de couper en silence.
  if (password.length < 8 || Buffer.byteLength(password) > 72) {
    return erreur(res, "Le mot de passe doit avoir de 8 à 72 caractères.");
  }
  if (password !== confirmPassword) {
    return erreur(res, "Les mots de passe ne correspondent pas.");
  }
  if (!req.body.terms) {
    return erreur(res, "Tu dois accepter les conditions d'utilisation.");
  }

  try {
    // 10 = « coût » du hachage : assez lent pour décourager les attaques, assez rapide pour nous.
    const hash = await bcrypt.hash(password, 10);

    // Les ? sont remplacés de façon sécuritaire par mysql2 (pas d'injection SQL).
    // Les pièces (50) viennent de la valeur par défaut de la table.
    const [resultat] = await pool.query(
      "INSERT INTO users (username, email, password_hash, timezone) VALUES (?, ?, ?, ?)",
      [username, email, hash, fuseauValide(fuseau) ? fuseau : "America/Toronto"]
    );

    await ouvrirSession(req, { id: resultat.insertId, username }, false);
    res.redirect("/");
  } catch (err) {
    // Les index UNIQUE de la table empêchent les doublons, même si deux inscriptions arrivent en même temps.
    if (err.code === "ER_DUP_ENTRY") {
      return erreur(
        res,
        err.message.includes("uq_users_email")
          ? "Ce courriel est déjà utilisé."
          : "Ce nom d'utilisateur est déjà pris."
      );
    }
    console.error(err);
    erreur(res, "Erreur du serveur, réessaie plus tard.");
  }
});

module.exports = router;
