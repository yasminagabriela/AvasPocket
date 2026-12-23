// Le catalogue de la boutique, avec ce que CE joueur possède déjà.
// On ne dit pas quels objets sont les préférés de son oiseau : à découvrir en jouant !
const { lirePieces } = require("./pieces");

async function lireCatalogue(db, userId) {
  const [nourriture] = await db.query(
    `SELECT f.id, f.name AS nom, f.category AS categorie, f.price AS prix,
            COALESCE(i.quantity, 0) AS quantite
     FROM foods f
     LEFT JOIN user_food_inventory i ON i.food_id = f.id AND i.user_id = ?
     ORDER BY f.price, f.id`,
    [userId]
  );
  const [jouets] = await db.query(
    `SELECT t.id, t.name AS nom, t.price AS prix,
            (ut.toy_id IS NOT NULL) AS possede
     FROM toys t
     LEFT JOIN user_toys ut ON ut.toy_id = t.id AND ut.user_id = ?
     ORDER BY t.price, t.id`,
    [userId]
  );
  for (const jouet of jouets) jouet.possede = Boolean(jouet.possede);
  const [soins] = await db.query(
    `SELECT m.id, m.name AS nom, m.price AS prix, m.cure_hours AS duree_heures,
            COALESCE(i.quantity, 0) AS quantite
     FROM medicines m
     LEFT JOIN user_medicine_inventory i ON i.medicine_id = m.id AND i.user_id = ?
     ORDER BY m.price, m.id`,
    [userId]
  );
  return { pieces: await lirePieces(db, userId), nourriture, jouets, soins };
}

module.exports = { lireCatalogue };
