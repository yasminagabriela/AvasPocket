const path = require("path");
const express = require("express");
const session = require("express-session");
const { requireLogin } = require("./API/session");


if (!process.env.SESSION_SECRET) {
  console.error("SESSION_SECRET manquant : copie .env.example vers .env et remplis-le.");
  process.exit(1);
}

const app = express();
const PORT = process.env.PORT || 3000;
const VIEWS = path.join(__dirname, "public", "views");

app.use(express.urlencoded({ extended: false })); // lit les formulaires HTML
app.use(express.json()); // lit le JSON envoyé par le jeu Godot (req.body)

// Sessions : le navigateur garde seulement un identifiant dans le cookie « avaspocket.sid »,
// les données (userId...) restent sur le serveur.
app.use(
  session({
    name: "avaspocket.sid",
    secret: process.env.SESSION_SECRET, // signe le cookie pour qu'il ne puisse pas être falsifié
    resave: false,
    saveUninitialized: false, // pas de cookie tant que personne n'est connecté
    cookie: {
      httpOnly: true, // le JavaScript de la page ne peut pas lire le cookie
      sameSite: "lax", // le cookie n'est pas envoyé par les formulaires d'autres sites
    },
  })
);

// Routes de l'API
app.use(require("./API/inscription"));
app.use(require("./API/connexion"));
app.use(require("./API/joueur"));
app.use(require("./API/oiseau"));
app.use(require("./API/pieces").router);
app.use(require("./API/routes/boutique"));

// Pages protégées : déclarées AVANT express.static, sinon le fichier serait servi sans vérification.
app.get(["/", "/index.html"], requireLogin, (req, res) => {
  res.sendFile(path.join(VIEWS, "index.html"));
});
app.use("/game", requireLogin, express.static(path.join(__dirname, "public", "game")));

// Un joueur déjà connecté n'a pas besoin de revoir ces pages.
app.get(["/connexion.html", "/inscription.html"], (req, res, next) => {
  if (req.session.userId) return res.redirect("/");
  next();
});

// Pages publiques (connexion, inscription)
app.use(express.static(VIEWS, { index: false }));

app.listen(PORT, () => console.log(`http://localhost:${PORT}`));