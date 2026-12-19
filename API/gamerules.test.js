// Tests des règles du jeu. Lancer avec : npm test
const test = require("node:test");
const assert = require("node:assert");
const { mettreAJour, infos, estNuit } = require("./gamerules");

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