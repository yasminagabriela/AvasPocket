// Les articles de la boutique de Milo (lecture seulement).
//   GET /api/articles → { pieces, nourriture: [...], jouets: [...] }
const express = require("express");
const pool = require("../Database/db");
const { requireLogin } = require("../outils/session");
const { ok } = require("../outils/reponses");
const { lireCatalogue } = require("../modeles/catalogue");

const router = express.Router();




router.get("/api/articles", requireLogin, async (req, res) => {
  ok(res, await lireCatalogue(pool, req.session.userId));
});

module.exports = router;
