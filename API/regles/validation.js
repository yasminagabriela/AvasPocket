// Les règles de validation des champs, partagées par les routes.
// Chaque fonction retourne un message d'erreur, ou null si la valeur est bonne.

function verifierUsername(username) {
  if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) {
    return "De 3 à 20 caractères : lettres, chiffres ou _.";
  }
  return null;
}





function verifierEmail(email) {
  if (email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return "Le courriel n'est pas valide.";
  }
  return null;
}





// bcrypt ignore tout ce qui dépasse 72 octets : on refuse plutôt que de couper en silence.
function verifierMotDePasse(motDePasse) {
  if (motDePasse.length < 8 || Buffer.byteLength(motDePasse) > 72) {
    return "De 8 à 72 caractères.";
  }
  return null;
}





// Le fuseau horaire doit exister vraiment (ex. « America/Toronto »)
function verifierFuseau(fuseau) {
  try {
    new Intl.DateTimeFormat("fr", { timeZone: fuseau });
    return fuseau.length <= 64 ? null : "Fuseau horaire inconnu.";
  } catch {
    return "Fuseau horaire inconnu.";
  }
}




// Nom d'un oiseau : 2 à 20 caractères, lettres (accents compris), chiffres, espaces, - et '
function verifierNomOiseau(nom) {
  if (!/^[\p{L}\p{N} '-]{2,20}$/u.test(nom)) {
    return "De 2 à 20 caractères : lettres, chiffres, espaces, - ou '.";
  }
  return null;
}





// Un identifiant (ex. variation_id) : un entier positif
function verifierId(valeur) {
  return Number.isInteger(valeur) && valeur > 0 ? null : "Identifiant invalide.";
}






module.exports = {
  verifierUsername,
  verifierEmail,
  verifierMotDePasse,
  verifierFuseau,
  verifierNomOiseau,
  verifierId,
};
