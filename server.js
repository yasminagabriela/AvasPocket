const path = require("path");
const express = require("express");
const session = require("express-session");
const { requireLogin } = require("./API/outils/session");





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



// -------------- Routes de l'API ---------------

app.use(require("./API/routes/joueurs"));     // POST, GET, PUT, DELETE /api/joueurs(/moi)
app.use(require("./API/routes/session"));     // POST, DELETE /api/session
app.use(require("./API/routes/especes"));     // GET /api/especes
app.use(require("./API/routes/oiseaux"));     // /api/oiseaux...
app.use(require("./API/routes/inventaire"));  // GET /api/joueurs/moi/inventaire
app.use(require("./API/routes/articles"));    // GET /api/articles
app.use(require("./API/routes/achats"));      // POST /api/achats
app.use(require("./API/routes/voliere"));     // /api/joueurs/moi/voliere (graduation, historique)




// ------------------------------------------------------------------------------------------------------

// Pages protégées : déclarées AVANT express.static, sinon le fichier serait servi sans vérification.
app.get(["/", "/index.html"], requireLogin, (req, res) => {
  res.sendFile(path.join(VIEWS, "index.html"));
});
app.use("/game", requireLogin, express.static(path.join(__dirname, "public", "game")));


app.get("/compte.html", requireLogin, (req, res) => {
  res.sendFile(path.join(VIEWS, "compte.html"));
});
app.use("/game", requireLogin, express.static(path.join(__dirname, "public", "game")));



// Un joueur déjà connecté n'a pas besoin de revoir ces pages.
app.get(["/connexion.html", "/inscription.html"], (req, res, next) => {
  if (req.session.userId) return res.redirect("/");
  next();
});


app.get("/voliere.html", requireLogin, (req, res) => {
  res.sendFile(path.join(VIEWS, "voliere.html"));
});





// -------------------------------------------------------
// Pages publiques (connexion, inscription)
app.use(express.static(VIEWS, { index: false }));


// Page introuvable : aucune route ni aucun fichier n'a répondu.
app.use((req, res) => {
  res.status(404).sendFile(path.join(VIEWS, "404.html"));
});

const { ErreurApi } = require("./API/outils/reponses");   // en haut, avec les autres require



// Une adresse /api/... qui n'existe pas → 404 en JSON (après toutes les routes)
app.use("/api", () => {
  throw new ErreurApi(404, "Cette adresse n'existe pas.");
});




// Le gestionnaire d'erreurs : 4 paramètres, c'est comme ça qu'Express le reconnaît
app.use((err, req, res, next) => {
  if (err instanceof ErreurApi) {
    return res.status(err.statut).json({ erreur: { message: err.message, champs: err.champs } });
  }
  // JSON mal formé envoyé par le client
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ erreur: { message: "Le JSON envoyé n'est pas valide.", champs: {} } });
  }
  // Une erreur imprévue : on la note dans la console, sans montrer les détails au client
  console.error(err);
  res.status(500).json({ erreur: { message: "Erreur du serveur, réessaie plus tard.", champs: {} } });
});





app.listen(PORT, () => console.log(`http://localhost:${PORT}`));