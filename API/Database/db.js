// Pool de connexions MySQL partagé par toutes les routes.
// Un « pool » garde quelques connexions ouvertes et les réutilise :
// c'est plus rapide que d'ouvrir une connexion à chaque requête.
const mysql = require("mysql2/promise");

const pool = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "avaspocket",
  waitForConnections: true,
  connectionLimit: 10,
  decimalNumbers: true,
});

module.exports = pool;
