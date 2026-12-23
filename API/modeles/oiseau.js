// L'oiseau actif d'un joueur : lecture + mise à jour avec le temps écoulé.
// Utilisé par plusieurs routeurs (oiseaux, soins...), donc dans son propre fichier.
const pool = require("../Database/db");
const { mettreAJour, infos, conditionsGraduation } = require("../regles/gamerules");

// Lit l'oiseau actif d'un joueur, le met à jour avec le temps écoulé,
// enregistre ses nouvelles stats et le met en forme pour le jeu.
// Retourne null si le joueur n'a pas d'oiseau actif.
// « db » : le pool par défaut, ou la connexion d'une transaction en cours.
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

  const resultat = {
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

    // Peut-il aller à la volière ? (le jeu affiche le bouton, ou ce qui manque)
  const manque = conditionsGraduation(resultat);
  resultat.graduation = { possible: manque.length === 0, manque };
  return resultat;
}

module.exports = { lireOiseauActif };
