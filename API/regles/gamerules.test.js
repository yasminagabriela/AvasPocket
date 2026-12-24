// Tests des règles du jeu. Lancer avec : npm test
// On utilise de fausses dates : pas besoin d'attendre des heures !
const test = require("node:test");
const assert = require("node:assert");
const { mettreAJour, infos, estNuit, conditionsGraduation } = require("./gamerules");

const FUSEAU = "UTC";  // en UTC, l'heure locale = l'heure écrite dans la date

// Un oiseau tout neuf, en pleine forme, avec des besoins normaux
function nouvelOiseau(depuis) {
  return {
    stats: { hunger: 5, thirst: 5, affection: 0, happiness: 5, tidiness: 5 },
    besoins: { hunger: 1, thirst: 1, affection: 1, happiness: 1, tidiness: 1 },
    sante: "healthy",
    created_at: new Date(depuis),
    stats_updated_at: new Date(depuis),
    neglected_since: null,
    sick_since: null,
    recovery_ends_at: null,
  };
}

test("aucun temps écoulé : rien ne change", () => {
  const debut = new Date("2026-12-18T10:00:00Z");
  const o = mettreAJour(nouvelOiseau(debut), debut, FUSEAU);
  assert.strictEqual(o.stats.hunger, 5);
});

test("2 h 24 de jour : chaque stat perd 1 point", () => {
  const o = mettreAJour(nouvelOiseau("2026-12-18T10:00:00Z"), new Date("2026-12-18T12:24:00Z"), FUSEAU);
  assert.strictEqual(o.stats.hunger, 4);
  assert.strictEqual(o.stats.thirst, 4);
});

test("la nuit, les stats baissent deux fois moins vite", () => {
  // 4 h 48 de nuit = le double de 2 h 24 : l'oiseau perd seulement 1 point
  const o = mettreAJour(nouvelOiseau("2026-12-18T22:00:00Z"), new Date("2026-12-19T02:48:00Z"), FUSEAU);
  assert.strictEqual(o.stats.hunger, 4);
});

test("une espèce gourmande a faim plus vite", () => {
  const oiseau = nouvelOiseau("2026-12-18T10:00:00Z");
  oiseau.besoins.hunger = 1.25;  // ex. perruche anglaise
  const o = mettreAJour(oiseau, new Date("2026-12-18T12:24:00Z"), FUSEAU);
  assert.strictEqual(o.stats.hunger, 3.75);
});

test("une stat ne descend jamais sous 0", () => {
  const o = mettreAJour(nouvelOiseau("2026-12-18T10:00:00Z"), new Date("2026-12-25T10:00:00Z"), FUSEAU);
  assert.strictEqual(o.stats.hunger, 0);
});

test("négligé trop longtemps : l'oiseau tombe malade", () => {
  const o = mettreAJour(nouvelOiseau("2026-12-18T08:00:00Z"), new Date("2026-12-20T08:00:00Z"), FUSEAU);
  assert.strictEqual(o.sante, "sick");
  assert.ok(o.neglected_since);
});

test("bien soigné : l'affection monte", () => {
  const oiseau = nouvelOiseau("2026-12-18T08:00:00Z");
  // 3 h plus tard, les stats sont encore au-dessus de 4
  const o = mettreAJour(oiseau, new Date("2026-12-18T11:00:00Z"), FUSEAU);
  assert.ok(o.stats.affection > 0);
});

test("à 3 ou plus partout, l'affection monte quand même", () => {
  const oiseau = nouvelOiseau("2026-12-18T08:00:00Z");
  oiseau.stats = { hunger: 3.5, thirst: 3.5, affection: 0, happiness: 3.5, tidiness: 3.5 };
  // 1 h plus tard, les stats sont autour de 3.1 : encore au-dessus du seuil de 3
  const o = mettreAJour(oiseau, new Date("2026-12-18T09:00:00Z"), FUSEAU);
  assert.ok(o.stats.affection > 0);
});

test("le médicament fait effet : guéri, stats remontées à 2", () => {
  const oiseau = nouvelOiseau("2026-12-18T08:00:00Z");
  oiseau.stats = { hunger: 0, thirst: 0, affection: 1, happiness: 0, tidiness: 0 };
  oiseau.sante = "recovering";
  oiseau.recovery_ends_at = new Date("2026-12-18T09:00:00Z");
  const o = mettreAJour(oiseau, new Date("2026-12-18T09:30:00Z"), FUSEAU);
  assert.strictEqual(o.sante, "healthy");
  assert.strictEqual(o.stats.hunger, 1.79);  // remonté à 2, puis 30 min de baisse (2 - 30/144)
});

test("âge et étape de vie", () => {
  const oiseau = nouvelOiseau("2026-12-01T10:00:00Z");
  const r = infos(oiseau, new Date("2026-12-13T10:00:00Z"), FUSEAU);
  assert.strictEqual(r.age_jours, 12);
  assert.strictEqual(r.etape, "juvénile");
  assert.strictEqual(r.age_max, false);
});

test("jour et nuit", () => {
  assert.strictEqual(estNuit(new Date("2026-12-18T23:00:00Z"), FUSEAU), true);
  assert.strictEqual(estNuit(new Date("2026-12-18T12:00:00Z"), FUSEAU), false);
});


// ---------- Actions ----------
const { appliquerAction } = require("./gamerules");

function oiseauDeJour(stats = {}) {
  return {
    nom: "Kiwi",
    stats: { hunger: 2, thirst: 2, affection: 1, happiness: 2, tidiness: 2, ...stats },
    sante: "healthy",
    dort: false,
  };
}

test("boire : +2 soif", () => {
  const r = appliquerAction(oiseauDeJour(), { type: "boire" });
  assert.strictEqual(r.accepte, true);
  assert.strictEqual(r.stats.thirst, 4);
});

test("une stat ne dépasse jamais 5", () => {
  const r = appliquerAction(oiseauDeJour({ tidiness: 4 }), { type: "bain" });
  assert.strictEqual(r.stats.tidiness, 5);
});

test("presque plein (4.99) : refusé, pas de pièces à gagner en cliquant sans arrêt", () => {
  const r = appliquerAction(oiseauDeJour({ thirst: 4.99 }), { type: "boire" });
  assert.strictEqual(r.accepte, false);
});

test("déjà propre : l'oiseau refuse le bain", () => {
  const r = appliquerAction(oiseauDeJour({ tidiness: 5 }), { type: "bain" });
  assert.strictEqual(r.accepte, false);
});

test("la nuit, l'oiseau dort et refuse tout", () => {
  const oiseau = oiseauDeJour();
  oiseau.dort = true;
  const r = appliquerAction(oiseau, { type: "boire" });
  assert.strictEqual(r.accepte, false);
  assert.strictEqual(r.stats.thirst, 2);
});

test("nourriture normale : nourrit seulement", () => {
  const r = appliquerAction(oiseauDeJour(), { type: "manger", nourriture: { hunger_gain: 2, suitability: "good" } });
  assert.strictEqual(r.stats.hunger, 4);
  assert.strictEqual(r.stats.happiness, 2);
  assert.strictEqual(r.consomme, true);
});

test("nourriture préférée : nourrit ET rend heureux", () => {
  const r = appliquerAction(oiseauDeJour(), { type: "manger", nourriture: { hunger_gain: 1, suitability: "favorite" } });
  assert.strictEqual(r.stats.hunger, 3);
  assert.strictEqual(r.stats.happiness, 3);
});

test("mauvaise nourriture : refusée, pas utilisée", () => {
  const r = appliquerAction(oiseauDeJour(), { type: "manger", nourriture: { hunger_gain: 2, suitability: "bad" } });
  assert.strictEqual(r.accepte, false);
  assert.strictEqual(r.consomme, false);
  assert.strictEqual(r.stats.hunger, 2);
});

test("jouet préféré : +2 bonheur, autre jouet : +1", () => {
  assert.strictEqual(appliquerAction(oiseauDeJour(), { type: "jouer", jouet: { is_favorite: true } }).stats.happiness, 4);
  assert.strictEqual(appliquerAction(oiseauDeJour(), { type: "jouer", jouet: { is_favorite: false } }).stats.happiness, 3);
});

test("malade : pas de jeu, et une morsure si on le caresse", () => {
  const oiseau = oiseauDeJour();
  oiseau.sante = "sick";
  assert.strictEqual(appliquerAction(oiseau, { type: "jouer", jouet: { is_favorite: true } }).accepte, false);
  const r = appliquerAction(oiseau, { type: "caresser" });
  assert.strictEqual(r.accepte, false);
  assert.strictEqual(r.morsure, true);
  assert.strictEqual(appliquerAction(oiseau, { type: "boire" }).accepte, true);  // boire reste permis
});

// ---------- Graduation ----------

function oiseauAdulte() {
  return { etape: "adulte", sante: "healthy", stats: { hunger: 5, thirst: 5, affection: 5, happiness: 5, tidiness: 5 } };
}

test("graduation : possible quand il est adulte, avec toute l'affection et en santé", () => {
  assert.deepStrictEqual(conditionsGraduation(oiseauAdulte()), []);
});

test("graduation : chaque condition manquante est nommée", () => {
  const oiseau = oiseauAdulte();
  oiseau.etape = "juvenile";
  oiseau.stats.affection = 4.5;
  oiseau.sante = "sick";
  assert.strictEqual(conditionsGraduation(oiseau).length, 3);
});

// ---------- Médicament ----------

test("médicament : un oiseau malade guérit après le temps de guérison", () => {
  const malade = oiseauDeJour();
  malade.sante = "sick";
  const r = appliquerAction(malade, { type: "soigner", medicament: { cure_hours: 3 } });
  assert.strictEqual(r.accepte, true);
  assert.strictEqual(r.consomme, true);
  assert.strictEqual(r.sante, "recovering");
});

test("médicament : refusé (et gardé) si l'oiseau n'est pas malade", () => {
  const r = appliquerAction(oiseauDeJour(), { type: "soigner", medicament: { cure_hours: 3 } });
  assert.strictEqual(r.accepte, false);
  assert.strictEqual(r.consomme, false);
});