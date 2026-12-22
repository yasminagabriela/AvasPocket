// Petits outils partagés par les pages pour parler à l'API.
//
// Toutes les réponses de l'API ont le même format :
//   succès : { donnees: ... }
//   erreur : { erreur: { message, champs: { nomDuChamp: "message" } } }




// Envoie une requête à l'API et retourne toujours { ok, donnees, erreur }.
//   const rep = await appelApi("POST", "/api/session", { username, password });
async function appelApi(methode, adresse, corps) {
  try {
    const reponse = await fetch(adresse, {
      method: methode,
      headers: corps ? { "Content-Type": "application/json" } : {},
      body: corps ? JSON.stringify(corps) : undefined,
    });
    const json = await reponse.json();
    return { ok: reponse.ok, donnees: json.donnees, erreur: json.erreur };
  } catch {
    return { ok: false, erreur: { message: "Impossible de joindre le serveur.", champs: {} } };
  }
}





// Lit tous les champs d'un formulaire dans un objet { name: valeur }.
// Les cases à cocher donnent true/false.
function lireFormulaire(formulaire) {
  const valeurs = {};
  for (const champ of formulaire.elements) {
    if (!champ.name) continue;
    valeurs[champ.name] = champ.type === "checkbox" ? champ.checked : champ.value;
  }
  return valeurs;
}





// Affiche les erreurs d'une réponse :
// - chaque erreur de champ sous son champ (<p class="erreur-champ" data-champ="username">)
// - le message général dans la zone indiquée (ex. <p id="erreur">)
function afficherErreurs(formulaire, zoneMessage, erreur) {
  effacerErreurs(formulaire, zoneMessage);
  const champs = (erreur && erreur.champs) || {};

  for (const [nom, message] of Object.entries(champs)) {
    const zone = formulaire.querySelector(`.erreur-champ[data-champ="${nom}"]`);
    if (zone) {
      zone.textContent = message;  // textContent : jamais interprété comme du HTML
      zone.hidden = false;
    }
  }

  // Le message général seulement s'il n'y a pas d'erreur de champ (sinon c'est répétitif)
  if (Object.keys(champs).length === 0 && erreur && erreur.message) {
    zoneMessage.textContent = erreur.message;
    zoneMessage.hidden = false;
  }
}





function effacerErreurs(formulaire, zoneMessage) {
  formulaire.querySelectorAll(".erreur-champ").forEach((zone) => {
    zone.textContent = "";
    zone.hidden = true;
  });
  zoneMessage.textContent = "";
  zoneMessage.hidden = true;
}
