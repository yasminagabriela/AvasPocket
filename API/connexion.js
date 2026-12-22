// POST /connexion et POST /deconnexion
const express = require("express");
const bcrypt = require("bcryptjs");
const pool = require("./Database/db");
const { ouvrirSession } = require("./outils/session");

const router = express.Router();

router.post("/connexion", async (req, res) => {
  const username = String(req.body.username || "").trim();
  const password = String(req.body.password || "");
  const seSouvenir = Boolean(req.body.remember);

  try {
    const [lignes] = await pool.query(
      "SELECT id, username, password_hash FROM users WHERE username = ?",
      [username]
    );
    const user = lignes[0];

    // bcrypt.compare hache le mot de passe reçu et le compare au hachage enregistré.
    // Même message dans les deux cas : on ne révèle pas si le nom d'utilisateur existe.
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.redirect(
        "/connexion.html?erreur=" + encodeURIComponent("Nom d'utilisateur ou mot de passe incorrect.")
      );
    }

    await ouvrirSession(req, user, seSouvenir);
    res.redirect("/");
  } catch (err) {
    console.error(err);
    res.redirect("/connexion.html?erreur=" + encodeURIComponent("Erreur du serveur, réessaie plus tard."));
  }
});

// POST (et pas un simple lien GET) : un autre site ne peut pas déconnecter le joueur avec une image.
router.post("/deconnexion", (req, res) => {
  req.session.destroy(() => {
    res.clearCookie("avaspocket.sid");
    res.redirect("/connexion.html");
  });
});

module.exports = router;
