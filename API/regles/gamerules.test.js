// Tests des règles du jeu. Lancer avec : npm test
const test = require("node:test");
const assert = require("node:assert");
const { mettreAJour, infos, estNuit, conditionsGraduation } = require("./gamerules");

const FUSEAU = "UTC";  // en UTC, l'heure locale = l'heure écrite dans la date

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

test("4 h de jour : chaque stat perd 1 point", () => {
  const o = mettreAJour(nouvelOiseau("2026-12-18T10:00:00Z"), new Date("2026-12-18T14:00:00Z"), FUSEAU);
  assert.strictEqual(o.stats.hunger, 4);
});

test("la nuit, les stats baissent deux fois moins vite", () => {
  const o = mettreAJour(nouvelOiseau("2026-12-18T22:00:00Z"), new Date("2026-12-19T02:00:00Z"), FUSEAU);
  assert.strictEqual(o.stats.hunger, 4.5);
});

test("négligé trop longtemps : l'oiseau tombe malade", () => {
  const o = mettreAJour(nouvelOiseau("2026-12-18T08:00:00Z"), new Date("2026-12-20T08:00:00Z"), FUSEAU);
  assert.strictEqual(o.sante, "sick");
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

test("mauvaise nourriture : refusée, pas utilisée", () => {
  const r = appliquerAction(oiseauDeJour(), { type: "manger", nourriture: { hunger_gain: 2, suitability: "bad" } });
  assert.strictEqual(r.accepte, false);
  assert.strictEqual(r.consomme, false);
});

test("nourriture préférée : nourrit ET rend heureux", () => {
  const r = appliquerAction(oiseauDeJour(), { type: "manger", nourriture: { hunger_gain: 1, suitability: "favorite" } });
  assert.strictEqual(r.stats.hunger, 3);
  assert.strictEqual(r.stats.happiness, 3);
});

test("malade : une morsure si on le caresse", () => {
  const oiseau = oiseauDeJour();
  oiseau.sante = "sick";
  const r = appliquerAction(oiseau, { type: "caresser" });
  assert.strictEqual(r.morsure, true);
});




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