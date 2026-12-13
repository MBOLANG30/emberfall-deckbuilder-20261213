// Enemy roster: every foe telegraphs its next intent, so turns are plans.
// pattern entries: {k:"attack",n} {k:"multi",n,hits} {k:"block",n}
// {k:"buff",n} (+Strength) {k:"debuff"} (Weakens you) {k:"charge"} then big hit
// {k:"summon"} (boss calls a minion) {k:"heal",n}
const E = (id, name, hp, art, hue, pattern, flavor, extra = {}) =>
  ({ id, name, hp, art, hue, pattern, flavor, ...extra });

export const ENEMIES = [
  E("crab", "Ember Crab", [26, 32], "crab", 18,
    [{ k: "attack", n: 7 }, { k: "block", n: 8 }, { k: "attack", n: 10 }],
    "Its claws glow like coals in a forge."),
  E("jelly", "Glass Jelly", [20, 25], "jelly", 315,
    [{ k: "debuff" }, { k: "attack", n: 6 }, { k: "attack", n: 8 }],
    "You can see yesterday's victims through it."),
  E("eel", "Volt Eel", [24, 30], "eel", 55,
    [{ k: "multi", n: 3, hits: 3 }, { k: "attack", n: 9 }, { k: "buff", n: 2 }],
    "It hums a note that sets teeth on edge."),
  E("angler", "Lantern Angler", [34, 42], "angler", 265,
    [{ k: "attack", n: 11 }, { k: "charge" }, { k: "attack", n: 18 }, { k: "block", n: 10 }],
    "Follow the light, it whispers. Follow the light."),
  E("urchin", "Obsidian Urchin", [28, 34], "urchin", 280,
    [{ k: "block", n: 12 }, { k: "attack", n: 8 }, { k: "multi", n: 2, hits: 4 }],
    "A fortress that learned to walk."),
  E("shark", "Ash Shark", [38, 46], "shark", 205,
    [{ k: "attack", n: 12 }, { k: "attack", n: 9 }, { k: "buff", n: 2 }, { k: "multi", n: 5, hits: 2 }],
    "It smells the fire in your blood."),
  E("golem", "Basalt Golem", [52, 62], "golem", 25,
    [{ k: "attack", n: 13 }, { k: "block", n: 14 }, { k: "charge" }, { k: "attack", n: 22 }],
    "The trench floor, standing up to object.", { elite: true }),
  E("siren", "Cinder Siren", [44, 52], "siren", 340,
    [{ k: "debuff" }, { k: "multi", n: 4, hits: 3 }, { k: "buff", n: 2 }, { k: "attack", n: 15 }],
    "Her song is a drowning, set to music.", { elite: true }),
  E("kraken", "VESSKAR, THE SUNKEN CROWN", [138, 138], "kraken", 350,
    [{ k: "attack", n: 13 }, { k: "summon" }, { k: "multi", n: 5, hits: 3 },
     { k: "charge" }, { k: "attack", n: 24 }, { k: "block", n: 16 }, { k: "buff", n: 2 }],
    "It wore the crown down into the dark. It is still wearing it.", { boss: true }),
];
export const ENEMY_BY_ID = Object.fromEntries(ENEMIES.map((e) => [e.id, e]));

// Encounter tables by depth: [enemyId...] groups the map can roll.
export const ENCOUNTERS = {
  early: [["crab"], ["jelly", "jelly"], ["eel"], ["crab", "jelly"]],
  mid: [["angler"], ["urchin", "eel"], ["shark"], ["crab", "crab"], ["angler", "jelly"]],
  late: [["shark", "eel"], ["angler", "urchin"], ["shark", "angler"], ["urchin", "urchin", "jelly"]],
  elite: [["golem"], ["siren"], ["golem", "jelly"], ["siren", "eel"]],
  boss: [["kraken"]],
};
export function encounterFor(kind, floor, rng) {
  if (kind === "boss") return ENCOUNTERS.boss[0];
  if (kind === "elite") return rng.pick(ENCOUNTERS.elite);
  const table = floor <= 2 ? ENCOUNTERS.early : floor <= 5 ? ENCOUNTERS.mid : ENCOUNTERS.late;
  return rng.pick(table);
}
export function intentLabel(intent, strength = 0, weak = 0) {
  if (!intent) return "";
  const dmg = (n) => Math.max(0, Math.floor((n + strength) * (weak > 0 ? 0.75 : 1)));
  switch (intent.k) {
    case "attack": return `⚔ ${dmg(intent.n)}`;
    case "multi": return `⚔ ${dmg(intent.n)}×${intent.hits}`;
    case "block": return `⛨ ${intent.n}`;
    case "buff": return `✦ +${intent.n} STR`;
    case "debuff": return "☠ WEAKEN";
    case "charge": return "◉ CHARGING";
    case "summon": return "✚ SUMMON";
    case "heal": return `✚ ${intent.n}`;
    default: return "?";
  }
}
export function intentIsAttack(intent) {
  return intent && (intent.k === "attack" || intent.k === "multi");
}
