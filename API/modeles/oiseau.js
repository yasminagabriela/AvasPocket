// ----------- Routes pour l'oiseau ------------


// GET /api/especes
// GET /api/oiseau 
// POST /api/oiseau


const express = require("express");
const pool = require("../Database/db");
const { requireLogin } = require("../routes/session");
const { mettreAJour, infos, appliquerAction, ACTIONS } = require("../regles/gamerules");
const { gagner, lirePieces, GAIN_ACTION } = require("../pieces");


const router = express.Router();


const NOM_VALIDE = /^[\p{L}\p{N} '-]{2,20}$/u;





// ------- lit le oiseau actif d'un joueur et le met en forme ------

// Lit l'oiseau actif d'un joueur, le met à jour avec le temps écoulé,
// enregistre ses nouvelles stats et le met en forme pour le jeu.
// Retourne null si le joueur n'a pas d'oiseau actif.
async function lireOiseauActif(userId, db = pool) {
  const [lignes] = await db.query(
    `SELECT b.id, b.name, b.gender, b.health_status,
            b.hunger, b.thirst, b.affection, b.happiness, b.tidiness,
            b.created_at, b.stats_updated_at, b.neglected_since, b.sick_since, b.recovery_ends_at,
            s.id AS espece_id, s.name AS espece,
            v.id AS variation_id, v.name AS variation,
            s.hunger_need * v.hunger_need       AS besoin_hunger,
            s.thirst_need * v.thirst_need       AS besoin_thirst,
            s.happiness_need * v.happiness_need AS besoin_happiness,
            s.tidiness_need * v.tidiness_need   AS besoin_tidiness,
            s.affection_need * v.affection_need AS besoin_affection,
            u.timezone
     FROM birds b
     JOIN species s            ON s.id = b.species_id
     JOIN species_variations v ON v.id = b.variation_id
     JOIN users u              ON u.id = b.user_id
     WHERE b.user_id = ? AND b.status = 'active'
     LIMIT 1`,
    [userId]
  );
  if (lignes.length === 0) return null;

  const ligne = lignes[0];
  const maintenant = new Date();

  // 1. Applique les règles du jeu (le temps qui passe)
  const oiseau = mettreAJour(
    {
      stats: {
        hunger: ligne.hunger,
        thirst: ligne.thirst,
        affection: ligne.affection,
        happiness: ligne.happiness,
        tidiness: ligne.tidiness,
      },
      besoins: {
        hunger: ligne.besoin_hunger,
        thirst: ligne.besoin_thirst,
        happiness: ligne.besoin_happiness,
        tidiness: ligne.besoin_tidiness,
        affection: ligne.besoin_affection,
      },
      sante: ligne.health_status,
      created_at: ligne.created_at,
      stats_updated_at: ligne.stats_updated_at,
      neglected_since: ligne.neglected_since,
      sick_since: ligne.sick_since,
      recovery_ends_at: ligne.recovery_ends_at,
    },
    maintenant,
    ligne.timezone
  );

  // 2. Enregistre le nouvel état (la prochaine fois, on repartira d'ici)
  await db.query(
    `UPDATE birds
     SET hunger = ?, thirst = ?, affection = ?, happiness = ?, tidiness = ?,
         health_status = ?, stats_updated_at = ?,
         neglected_since = ?, sick_since = ?, recovery_ends_at = ?
     WHERE id = ?`,
    [
      oiseau.stats.hunger, oiseau.stats.thirst, oiseau.stats.affection,
      oiseau.stats.happiness, oiseau.stats.tidiness,
      oiseau.sante, oiseau.stats_updated_at,
      oiseau.neglected_since, oiseau.sick_since, oiseau.recovery_ends_at,
      ligne.id,
    ]
  );

  // 3. Ce qui se calcule sans être enregistré : âge, étape, humeur, sommeil
  const calcule = infos({ ...oiseau, created_at: ligne.created_at }, maintenant, ligne.timezone);

  return {
    id: ligne.id,
    nom: ligne.name,
    genre: ligne.gender,
    espece: { id: ligne.espece_id, nom: ligne.espece },
    variation: { id: ligne.variation_id, nom: ligne.variation },
    stats: oiseau.stats,
    sante: oiseau.sante,
    age_jours: calcule.age_jours,
    age_max: calcule.age_max,
    etape: calcule.etape,
    humeur: calcule.humeur,
    dort: calcule.dort,
  };
}







// ------------- GET /api/especes ------------------

router.get("/api/especes", requireLogin, async (req, res) => {
  try {
    // Une variation est disponible si elle est « de départ » OU débloquée par ce joueur.
    // LEFT JOIN : garde toutes les variations, même celles sans ligne dans user_unlocks.
    const [lignes] = await pool.query(
      `SELECT s.id AS espece_id, s.name AS espece, v.id AS variation_id, v.name AS variation
       FROM species s
       JOIN species_variations v ON v.species_id = s.id
       LEFT JOIN user_unlocks u  ON u.variation_id = v.id AND u.user_id = ?
       WHERE v.is_starter = TRUE OR u.user_id IS NOT NULL
       ORDER BY s.id, v.id`,
      [req.session.userId]
    );


    // Regroupe les lignes par espèce : [{ id, nom, variations: [{ id, nom }] }]
    const especes = [];
    for (const ligne of lignes) {
      let espece = especes.find((e) => e.id === ligne.espece_id);
      if (!espece) {
        espece = { id: ligne.espece_id, nom: ligne.espece, variations: [] };
        especes.push(espece);
      }
      espece.variations.push({ id: ligne.variation_id, nom: ligne.variation });
    }

    res.json(especes);
  } catch (err) {
    console.error(err);
    res.status(500).json({ erreur: "Erreur du serveur" });
  }
});







// ----------------- GET/api/oiseau ------------------
router.get("/api/oiseau", requireLogin, async (req, res) => {
    try{
        res.json({oiseau: await lireOiseauActif(req.session.userId)});

    } catch(err) {
        console.error(err);
        res.status(500).json({erreur : "Erreur du serveur"});
    }
});








// --------------- POST/api/oiseau --------------------



// POST /api/oiseau   corps JSON : { "nom": "Kiwi", "variation_id": 4 }
// Le genre commence toujours à « unknown » : on le découvre plus tard, comme avec un vrai oiseau.
router.post("/api/oiseau", requireLogin, async (req, res) => {
  const userId = req.session.userId;
  const nom = String(req.body.nom || "").trim();
  const variationId = Number(req.body.variation_id);

  // 1. Vérifications simples (avant de toucher à la base)
  if (!NOM_VALIDE.test(nom)) {
    return res.status(400).json({
      erreur: "Le nom doit avoir de 2 à 20 caractères (lettres, chiffres, espaces, - ou ').",
    });
  }
  if (!Number.isInteger(variationId) || variationId <= 0) {
    return res.status(400).json({ erreur: "Variation invalide." });
  }

  // 2. Transaction : toutes les requêtes passent par la MÊME connexion,
  //    et rien n'est enregistré tant qu'on n'a pas fait COMMIT.
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // Verrouille la ligne du joueur : si deux requêtes arrivent en même temps
    // (double clic), la deuxième attend ici que la première soit terminée.
    await conn.query("SELECT id FROM users WHERE id = ? FOR UPDATE", [userId]);

    // Un seul oiseau actif à la fois
    const [actifs] = await conn.query(
      "SELECT id FROM birds WHERE user_id = ? AND status = 'active'",
      [userId]
    );
    if (actifs.length > 0) {
      await conn.rollback();
      return res.status(409).json({ erreur: "Tu as déjà un oiseau." });
    }

    // La variation doit exister ET être disponible pour ce joueur.
    // L'espèce vient de la base, pas du client : impossible de l'inventer.
    const [variations] = await conn.query(
      `SELECT v.id, v.species_id
       FROM species_variations v
       LEFT JOIN user_unlocks u ON u.variation_id = v.id AND u.user_id = ?
       WHERE v.id = ? AND (v.is_starter = TRUE OR u.user_id IS NOT NULL)`,
      [userId, variationId]
    );
    if (variations.length === 0) {
      await conn.rollback();
      return res.status(400).json({ erreur: "Cette variation n'est pas disponible." });
    }

    // Le genre, les stats et created_at prennent les valeurs par défaut de la table
    // (gender = 'unknown', stats à 5, affection à 0)
    await conn.query(
      "INSERT INTO birds (user_id, name, species_id, variation_id) VALUES (?, ?, ?, ?)",
      [userId, nom, variations[0].species_id, variationId]
    );

    // Trousse de départ : une balançoire (gardée pour toujours) et 3 mélanges de graines.
    // Ici, APRÈS la création de l'oiseau : seulement si l'adoption réussit.
    // INSERT IGNORE : si le joueur a déjà la balançoire (2e oiseau), on ne fait rien.
    await conn.query(
      "INSERT IGNORE INTO user_toys (user_id, toy_id) SELECT ?, id FROM toys WHERE name = 'Swing'",
      [userId]
    );
    await conn.query(
      `INSERT INTO user_food_inventory (user_id, food_id, quantity)
       SELECT ?, id, 3 FROM foods WHERE name = 'Seed mix'
       ON DUPLICATE KEY UPDATE quantity = quantity + 3`,
      [userId]
    );

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    console.error(err);
    return res.status(500).json({ erreur: "Erreur du serveur" });
  } finally {
    conn.release(); // rend la connexion au pool, même en cas d'erreur
  }

  // 201 = « créé »
  res.status(201).json({ oiseau: await lireOiseauActif(userId) });
});







// ---------- GET /api/inventaire ----------
// La nourriture (avec la quantité) et les jouets du joueur.
// On ne dit PAS lesquels sont les préférés : c'est au joueur de les découvrir !
router.get("/api/inventaire", requireLogin, async (req, res) => {
  try {
    const [nourriture] = await pool.query(
      `SELECT f.id, f.name AS nom, f.category AS categorie, i.quantity AS quantite
       FROM user_food_inventory i
       JOIN foods f ON f.id = i.food_id
       WHERE i.user_id = ? AND i.quantity > 0
       ORDER BY f.id`,
      [req.session.userId]
    );
    const [jouets] = await pool.query(
      `SELECT t.id, t.name AS nom
       FROM user_toys ut
       JOIN toys t ON t.id = ut.toy_id
       WHERE ut.user_id = ?
       ORDER BY t.id`,
      [req.session.userId]
    );
    res.json({ nourriture, jouets });
  } catch (err) {
    console.error(err);
    res.status(500).json({ erreur: "Erreur du serveur" });
  }
});


// ---------- POST /api/oiseau/action ----------
// Corps JSON : { "action": "boire" }
//              { "action": "manger", "food_id": 1 }
//              { "action": "jouer", "toy_id": 3 }
// Réponse : { accepte, message, morsure?, oiseau }
// Un refus de l'oiseau n'est pas une erreur : la réponse est 200 avec accepte = false.
router.post("/api/oiseau/action", requireLogin, async (req, res) => {
  const userId = req.session.userId;
  const type = String(req.body.action || "");

  if (!ACTIONS.includes(type)) {
    return res.status(400).json({ erreur: "Action inconnue." });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // Verrouille le joueur : deux clics rapides sont traités l'un après l'autre
    await conn.query("SELECT id FROM users WHERE id = ? FOR UPDATE", [userId]);

    // L'oiseau à jour (le temps qui a passé est appliqué AVANT l'action)
    const oiseau = await lireOiseauActif(userId, conn);
    if (!oiseau) {
      await conn.rollback();
      return res.status(404).json({ erreur: "Tu n'as pas d'oiseau." });
    }

    const action = { type, nourriture: null, jouet: null };

    if (type === "manger") {
      const foodId = Number(req.body.food_id);
      // La nourriture doit être dans l'inventaire ; on récupère aussi ce que l'espèce en pense
      const [lignes] = await conn.query(
        `SELECT f.hunger_gain, sf.suitability
         FROM user_food_inventory i
         JOIN foods f ON f.id = i.food_id
         LEFT JOIN species_foods sf ON sf.food_id = f.id AND sf.species_id = ?
         WHERE i.user_id = ? AND i.food_id = ? AND i.quantity > 0`,
        [oiseau.espece.id, userId, foodId]
      );
      if (lignes.length === 0) {
        await conn.rollback();
        return res.status(400).json({ erreur: "Tu n'as pas cette nourriture." });
      }
      action.nourriture = lignes[0];  // suitability vaut null si l'espèce n'a pas d'avis
      
    }

    if (type === "jouer") {
      const toyId = Number(req.body.toy_id);
      const [possede] = await conn.query(
        "SELECT toy_id FROM user_toys WHERE user_id = ? AND toy_id = ?",
        [userId, toyId]
      );
      if (possede.length === 0) {
        await conn.rollback();
        return res.status(400).json({ erreur: "Tu n'as pas ce jouet." });
      }
      // Le jouet doit être dans la liste de l'espèce
      const [liste] = await conn.query(
        "SELECT is_favorite FROM species_toys WHERE species_id = ? AND toy_id = ?",
        [oiseau.espece.id, toyId]
      );
      if (liste.length === 0) {
        await conn.rollback();
        return res.json({ accepte: false, message: `${oiseau.nom} ne s'intéresse pas à ce jouet.`, oiseau });
      }
      action.jouet = { is_favorite: Boolean(liste[0].is_favorite) };
    }

    // Les règles décident (gamerules.js)
    const resultat = appliquerAction(oiseau, action);

    if (resultat.accepte) {
      await conn.query(
        "UPDATE birds SET hunger = ?, thirst = ?, happiness = ?, tidiness = ? WHERE id = ?",
        [resultat.stats.hunger, resultat.stats.thirst, resultat.stats.happiness, resultat.stats.tidiness, oiseau.id]
      );
      if (resultat.consomme) {
        await conn.query(
          "UPDATE user_food_inventory SET quantity = quantity - 1 WHERE user_id = ? AND food_id = ? AND quantity > 0",
          [userId, Number(req.body.food_id)]
        );
      }
            // Récompense : seulement quand l'oiseau accepte (un refus ne rapporte rien)
      await gagner(conn, userId, GAIN_ACTION);
    }

    await conn.commit();

    res.json({
      accepte: resultat.accepte,
      message: resultat.message,
      morsure: Boolean(resultat.morsure),
      gain: resultat.accepte ? GAIN_ACTION : 0,
      pieces: await lirePieces(pool, userId),   // le nouveau solde, pour le jeu
      oiseau: await lireOiseauActif(userId),  // relu : l'humeur est recalculée avec les nouvelles stats
    });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ erreur: "Erreur du serveur" });
  } finally {
    conn.release();
  }
});




module.exports = router;

