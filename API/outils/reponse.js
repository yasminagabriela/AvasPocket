// Le format des réponses de l'API : le même pour TOUTES les routes.
//
//   Succès : { "donnees": ... }
//   Erreur : { "erreur": { "message": "...", "champs": { "nom": "..." } } }
//
// « champs » contient une erreur par champ du formulaire (vide si l'erreur
// ne concerne pas un champ précis, ex. « Non connecté »).

// Répond avec succès. 200 par défaut, 201 quand on vient de créer quelque chose.
function ok(res, donnees, statut = 200) {
  res.status(statut).json({ donnees });
}

// Une erreur « voulue » : mauvaise donnée, pas les droits, introuvable...
// On la lance avec throw ; le gestionnaire d'erreurs de server.js la transforme en JSON.
//   throw new ErreurApi(400, "Vérifie les champs.", { nom: "Trop court." });
class ErreurApi extends Error {
  constructor(statut, message, champs = {}) {
    super(message);
    this.statut = statut;
    this.champs = champs;
  }
}

// Lance une erreur 400 si au moins un champ est invalide.
// « champs » : { nomDuChamp: "message" } (vide = tout est bon).
function verifierChamps(champs) {
  if (Object.keys(champs).length > 0) {
    throw new ErreurApi(400, "Certains champs ne sont pas valides.", champs);
  }
}

module.exports = { ok, ErreurApi, verifierChamps };
