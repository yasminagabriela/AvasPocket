// Outils de session partagés par les routes.
const { ErreurApi } = require("./outils/reponses");




// Middleware : laisse passer seulement un joueur connecté.
// - Pour l'API (/api/...), on lance une erreur 401 (réponse JSON, format habituel).
// - Pour une page, on redirige vers la page de connexion.
function requireLogin(req, res, next) {
  if (req.session.userId) {
    return next();
  }
  if (req.originalUrl.startsWith("/api/")) {
    throw new ErreurApi(401, "Non connecté");
  }
  res.redirect("/connexion.html");
}





// Connecte le joueur après une inscription ou une connexion réussie.
// regenerate() crée un NOUVEL identifiant de session : un identifiant
// volé avant la connexion ne sert donc plus à rien (« session fixation »).
function ouvrirSession(req, user, seSouvenir) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) return reject(err);

      req.session.userId = user.id;
      req.session.username = user.username;

      if (seSouvenir) {
        req.session.cookie.maxAge = 30 * 24 * 60 * 60 * 1000; // 30 jours
      } else {
        req.session.cookie.expires = false; // cookie effacé à la fermeture du navigateur
      }

      req.session.save((err) => (err ? reject(err) : resolve()));
    });
  });
}




// Déconnecte : supprime la session sur le serveur et le cookie dans le navigateur
function fermerSession(req, res) {
  return new Promise((resolve) => {
    req.session.destroy(() => {
      res.clearCookie("avaspocket.sid");
      resolve();
    });
  });
}





module.exports = { requireLogin, ouvrirSession, fermerSession };
