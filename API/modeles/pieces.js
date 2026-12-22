// Les pièces du joueur : le SEUL endroit qui change le solde.
// Les pièces appartiennent au compte (table users), pas à l'oiseau.
//
// « db » : le pool, ou la connexion d'une transaction en cours.

const GAIN_ACTION = 2;  // pièces gagnées pour chaque soin accepté par l'oiseau

// Lit le solde du joueur
async function lirePieces(db, userId) {
  const [lignes] = await db.query("SELECT coins FROM users WHERE id = ?", [userId]);
  return lignes.length ? lignes[0].coins : 0;
}

// Ajoute des pièces (en une seule requête : jamais de valeur perdue)
async function gagner(db, userId, montant) {
  await db.query("UPDATE users SET coins = coins + ? WHERE id = ?", [montant, userId]);
}

// Retire des pièces SEULEMENT si le joueur en a assez.
// La vérification et le retrait se font dans la même requête :
// deux clics rapides ne peuvent pas rendre le solde négatif.
// Retourne true si le paiement a réussi, false sinon.
async function depenser(db, userId, montant) {
  const [resultat] = await db.query(
    "UPDATE users SET coins = coins - ? WHERE id = ? AND coins >= ?",
    [montant, userId, montant]
  );
  return resultat.affectedRows === 1;
}

module.exports = { lirePieces, gagner, depenser, GAIN_ACTION };