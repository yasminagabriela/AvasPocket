// Les règles du jeu : comment l'oiseau change avec le temps.
// Aucun SQL ici : on reçoit un oiseau, on renvoie l'oiseau mis à jour.
// On peut donc tester ces règles avec de fausses dates (voir regles.test.js).





// ---------- Réglages (à ajuster) ----------

// 1 = temps réel. 60 = une minute réelle vaut une heure de jeu (pratique pour la démo).
const VITESSE_TEMPS = Number(process.env.VITESSE_TEMPS) || 1;

const MINUTES_PAR_POINT = 144;   // une stat perd 1 point toutes les 4 h de jeu (besoin normal)
const FACTEUR_NUIT = 0.5;        // la nuit, les stats baissent deux fois moins vite
const NUIT_DEBUT = 21;           // 21 h
const NUIT_FIN = 7;              // 7 h
// NUIT=off dans le .env : jamais de nuit (pratique pour tester le soir)
const NUIT_ACTIVE = process.env.NUIT !== "off";

const AFFECTION_GAIN_MINUTES = 24 * 60;   // +1 affection par jour de jeu bien soigné
const AFFECTION_PERTE_MINUTES = 12 * 60;  // -1 affection par 12 h de jeu négligé
const MINUTES_AVANT_MALADIE = 12 * 60;    // 12 h de jeu avec une stat à 0 → malade

const AGE_MAX_JOURS = 30;
const ETAPES = [            // âge minimum (jours de jeu) → nom de l'étape
  { depuis: 0, nom: "oisillon" },
  { depuis: 3, nom: "bébé" },
  { depuis: 10, nom: "juvénile" },
  { depuis: 20, nom: "adulte" },
];

const PAS_MINUTES = 15;  // on avance dans le temps par tranches de 15 minutes de jeu

const STATS_QUI_BAISSENT = ["hunger", "thirst", "happiness", "tidiness"];
const STATS_VITALES = ["hunger", "thirst", "happiness"];  // à 0 trop longtemps → malade









// ---------- Petits outils ----------

// Créer un formateur de date est lent : on en garde un par fuseau horaire
const formateurs = {};

// Heure locale (0 à 23) du joueur à une date donnée, dans son fuseau horaire
function heureLocale(date, fuseau) {
  if (!formateurs[fuseau]) {
    formateurs[fuseau] = new Intl.DateTimeFormat("en-US", {
      timeZone: fuseau,
      hour: "numeric",
      hourCycle: "h23",
    });
  }
  return Number(formateurs[fuseau].format(date));
}

function estNuit(date, fuseau) {
  if (!NUIT_ACTIVE) return false;
  const heure = heureLocale(date, fuseau);
  return heure >= NUIT_DEBUT || heure < NUIT_FIN;
}

// Minutes réelles entre deux dates → minutes de jeu
function minutesDeJeu(debut, fin) {
  return ((fin - debut) / 60000) * VITESSE_TEMPS;
}

function borner(valeur) {
  return Math.min(5, Math.max(0, valeur));
}

function arrondir(valeur) {
  return Math.round(valeur * 100) / 100;  // 2 décimales, comme dans la base
}







// ---------- 1. Mettre l'oiseau à jour ----------

// oiseau : { stats, besoins, sante, stats_updated_at, neglected_since,
//            sick_since, recovery_ends_at }
// Retourne un NOUVEL objet (l'oiseau reçu n'est pas modifié).
function mettreAJour(oiseau, maintenant, fuseau) {
  const o = {
    ...oiseau,
    stats: { ...oiseau.stats },
  };

  let t = new Date(o.stats_updated_at);
  const pasReel = (PAS_MINUTES * 60000) / VITESSE_TEMPS;  // durée réelle d'une tranche, en ms

  // On avance tranche par tranche, car une tranche peut être de jour et la suivante de nuit
  while (t < maintenant) {
    const fin = new Date(Math.min(t.getTime() + pasReel, maintenant.getTime()));
    const facteur = estNuit(t, fuseau) ? FACTEUR_NUIT : 1;
    const minutes = minutesDeJeu(t, fin) * facteur;

    // Les stats baissent selon les besoins de l'oiseau (espèce × variation)
    for (const stat of STATS_QUI_BAISSENT) {
      const perte = (minutes / MINUTES_PAR_POINT) * o.besoins[stat];
      o.stats[stat] = borner(o.stats[stat] - perte);
    }

    // L'affection suit la qualité des soins
    const autres = STATS_QUI_BAISSENT.map((stat) => o.stats[stat]);
    if (autres.every((v) => v >= SEUIL_BIEN_SOIGNE)) {
      o.stats.affection = borner(o.stats.affection + minutes / AFFECTION_GAIN_MINUTES / o.besoins.affection);
    } else if (autres.some((v) => v <= 1)) {
      o.stats.affection = borner(o.stats.affection - (minutes / AFFECTION_PERTE_MINUTES) * o.besoins.affection);
    }

    // Négligé : depuis quand une stat vitale est à 0 ?
    const uneStatAZero = STATS_VITALES.some((stat) => o.stats[stat] <= 0);
    if (!uneStatAZero) {
      o.neglected_since = null;
    } else if (!o.neglected_since) {
      o.neglected_since = fin;
    }

    // Malade si négligé trop longtemps
    if (o.sante === "healthy" && o.neglected_since &&
        minutesDeJeu(o.neglected_since, fin) >= MINUTES_AVANT_MALADIE) {
      o.sante = "sick";
      o.sick_since = fin;
    }

    // Guéri quand le médicament a fini d'agir : chaque stat remonte au moins à 2
    if (o.sante === "recovering" && o.recovery_ends_at && fin >= new Date(o.recovery_ends_at)) {
      o.sante = "healthy";
      for (const stat of STATS_QUI_BAISSENT) {
        o.stats[stat] = Math.max(o.stats[stat], 2);
      }
      o.sick_since = null;
      o.recovery_ends_at = null;
      o.neglected_since = null;
    }

    t = fin;

    // Tout est à 0 et l'oiseau est déjà malade : plus rien ne peut changer, on arrête
    const toutAZero = STATS_QUI_BAISSENT.every((stat) => o.stats[stat] === 0) && o.stats.affection === 0;
    if (toutAZero && o.sante === "sick") break;
  }

  for (const stat of Object.keys(o.stats)) {
    o.stats[stat] = arrondir(o.stats[stat]);
  }
  o.stats_updated_at = maintenant;
  return o;
}






// ---------- 2. Ce qu'on calcule sans l'enregistrer ----------

// Âge, étape de vie, humeur, sommeil : toujours recalculés, jamais stockés
function infos(oiseau, maintenant, fuseau) {
  const ageJours = Math.min(AGE_MAX_JOURS, minutesDeJeu(new Date(oiseau.created_at), maintenant) / (24 * 60));

  let etape = ETAPES[0].nom;
  for (const e of ETAPES) {
    if (ageJours >= e.depuis) etape = e.nom;
  }

  // L'humeur dépend de la stat la plus basse
  const plusBasse = Math.min(...STATS_QUI_BAISSENT.map((stat) => oiseau.stats[stat]));
  let humeur = "content";
  if (plusBasse < 1) humeur = "triste";
  else if (plusBasse < 2.5) humeur = "neutre";

  return {
    age_jours: Math.floor(ageJours),
    age_max: ageJours >= AGE_MAX_JOURS,
    etape,
    humeur,
    dort: estNuit(maintenant, fuseau),
  };
}





// ---------- 3. Les actions du joueur ----------

// Ce que chaque action simple fait gagner
const ACTIONS_SIMPLES = {
  boire: { stat: "thirst", gain: 2 },
  bain: { stat: "tidiness", gain: 2 },
  caresser: { stat: "happiness", gain: 1 },
};
const GAIN_JOUET = 1;
const GAIN_JOUET_FAVORI = 2;
const BONUS_NOURRITURE_FAVORITE = 1;  // la nourriture préférée rend aussi heureux
// Au-dessus de ce seuil, l'oiseau n'en a pas besoin et refuse
// (sinon on pourrait cliquer sans arrêt pour gagner des pièces à 4.99 sur 5)
const SEUIL_BIEN_SOIGNE = 3;              // l'affection monte si toutes les autres stats sont à 3 ou plus
// Au-dessus de ce seuil, l'oiseau n'en a pas besoin et refuse
// (sinon on pourrait cliquer sans arrêt pour gagner des pièces à 4.99 sur 5)
const SEUIL_PAS_BESOIN = 4.5;

// L'oiseau a le droit de refuser : on renvoie un refus avec un message,
// et rien ne change (la nourriture n'est pas utilisée).
function refus(oiseau, message, extra = {}) {
  return { accepte: false, message, stats: oiseau.stats, consomme: false, ...extra };
}

// oiseau : { nom, stats, sante, dort } (déjà à jour)
// action : { type, nourriture: { hunger_gain, suitability } ou null,
//                  jouet: { is_favorite } ou null,
//                  medicament: { cure_hours } ou null }
// Retourne { accepte, message, stats, consomme, morsure?, sante?, recovery_ends_at? }
function appliquerAction(oiseau, action, maintenant = new Date()) {
  const nom = oiseau.nom;
  const stats = { ...oiseau.stats };

  // Soigner : permis même la nuit (on peut donner un médicament à un oiseau qui dort)
  if (action.type === "soigner") {
    if (oiseau.sante === "healthy") {
      return refus(oiseau, `${nom} n'est pas malade : garde le médicament pour plus tard.`);
    }
    if (oiseau.sante === "recovering") {
      return refus(oiseau, `${nom} a déjà pris son médicament. Laisse-le se reposer.`);
    }
    const heures = action.medicament.cure_hours;
    // Les heures de guérison sont des heures de JEU : on les convertit en temps réel
    const finGuerison = new Date(maintenant.getTime() + (heures * 60 / VITESSE_TEMPS) * 60000);
    return {
      accepte: true,
      message: `${nom} a pris son médicament. Il ira mieux dans ${heures} heures.`,
      stats,
      consomme: true,
      sante: "recovering",
      recovery_ends_at: finGuerison,
    };
  }

  if (oiseau.dort) {
    return refus(oiseau, `${nom} dort. Reviens demain matin !`);
  }

  // Malade : pas de jeu, et on ne touche pas à un oiseau qui a mal
  if (oiseau.sante !== "healthy") {
    if (action.type === "jouer") {
      return refus(oiseau, `${nom} n'a pas la force de jouer.`);
    }
    if (action.type === "caresser") {
      return refus(oiseau, `Aïe ! ${nom} t'a mordu. ${nom} ne se sent pas bien…`, { morsure: true });
    }
  }

  if (action.type === "manger") {
    if (action.nourriture.suitability === "bad") {
      return refus(oiseau, `${nom} refuse de manger ça : ce n'est pas bon pour sa santé.`);
    }
    if (stats.hunger >= SEUIL_PAS_BESOIN) {
      return refus(oiseau, `${nom} n'a plus faim.`);
    }
    stats.hunger = borner(stats.hunger + action.nourriture.hunger_gain);
    let message = `${nom} a bien mangé.`;
    if (action.nourriture.suitability === "favorite") {
      stats.happiness = borner(stats.happiness + BONUS_NOURRITURE_FAVORITE);
      message = `${nom} adore ça !`;
    }
    return { accepte: true, message, stats, consomme: true };
  }

  if (action.type === "jouer") {
    if (stats.happiness >= SEUIL_PAS_BESOIN) {
      return refus(oiseau, `${nom} n'a pas envie de jouer pour l'instant.`);
    }
    const gain = action.jouet.is_favorite ? GAIN_JOUET_FAVORI : GAIN_JOUET;
    stats.happiness = borner(stats.happiness + gain);
    const message = action.jouet.is_favorite ? `${nom} adore ce jouet !` : `${nom} s'amuse.`;
    return { accepte: true, message, stats, consomme: false };
  }

  // Boire, bain, caresser
  const regle = ACTIONS_SIMPLES[action.type];
  if (stats[regle.stat] >= SEUIL_PAS_BESOIN) {
    return refus(oiseau, `${nom} n'en a pas besoin pour l'instant.`);
  }
  stats[regle.stat] = borner(stats[regle.stat] + regle.gain);
  const messages = {
    boire: `${nom} a bu de l'eau fraîche.`,
    bain: `${nom} est propre comme un sou neuf !`,
    caresser: `${nom} ferme les yeux de bonheur.`,
  };
  return { accepte: true, message: messages[action.type], stats, consomme: false };
}




// ---------- Graduation (la fin de la partie) ----------

// Un oiseau gradue à la volière quand il est adulte, que son affection est au maximum
// et qu'il est en santé. Retourne la liste de ce qui manque ([] = il peut graduer).
// « oiseau » : la forme renvoyée par lireOiseauActif (etape, stats, sante).
function conditionsGraduation(oiseau) {
  const manque = [];
  if (oiseau.etape !== "adulte") {
    manque.push("Il doit être adulte.");
  }
  if (oiseau.stats.affection < 5) {
    manque.push("Son affection doit être au maximum (5/5).");
  }
  if (oiseau.sante !== "healthy") {
    manque.push("Il doit être en santé.");
  }
  return manque;
}




module.exports = {
  mettreAJour, infos, estNuit, appliquerAction, conditionsGraduation,
  ACTIONS: ["boire", "bain", "caresser", "manger", "jouer", "soigner"],
};
