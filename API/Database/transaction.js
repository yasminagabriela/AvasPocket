// Exécute du code dans une transaction MySQL.
// - Tout se passe bien → COMMIT (tout est enregistré).
// - Une erreur est lancée (même un throw new ErreurApi) → ROLLBACK (rien n'est enregistré).
// La connexion est toujours rendue au pool, quoi qu'il arrive.
//
//   const resultat = await transaction(async (conn) => {
//     await conn.query(...);
//     return quelqueChose;
//   });
const pool = require("./db");

async function transaction(travail) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const resultat = await travail(conn);
    await conn.commit();
    return resultat;
  } catch (err) {
    await conn.rollback();
    throw err;  // l'erreur continue jusqu'au gestionnaire d'erreurs de server.js
  } finally {
    conn.release();
  }
}

module.exports = transaction;
