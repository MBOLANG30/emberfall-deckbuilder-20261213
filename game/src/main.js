// EMBERFALL — The Sunken Crown: a complete roguelike deckbuilder.
// Descend a volcanic trench, draft a deck of ember-and-tide cards, collect
// relics, read enemy intents, and take the crown back from Vesskar.
// Screens: title · branching map · card combat · draft reward · event ·
// rest/upgrade · shop · treasure · victory / game over. Keyboard + mouse.
import { CARDS, CARD_BY_ID, STARTER_DECK, RARITY_COLORS, RELICS, RELIC_BY_ID, draftPool }
  from "./cards-and-relics.js";
import { ENEMY_BY_ID, encounterFor, intentLabel, intentIsAttack } from "./enemies-and-intents.js";
import { makeRng, dailySeed } from "./seeded-random.js";
import { drawBackground, drawPlayer, drawEnemy, drawCardArt, rr, glowText } from "./procedural-art.js";
import { sfx, audioUnlock, audioToggleMute, audioMuted } from "./synth-audio.js";

const W = 1280, H = 720;
const canvas = document.getElementById("game");
const g = canvas.getContext("2d");
let uidSeq = 1;
const newCard = (id, up = false) => ({ uid: uidSeq++, id, up });
const defOf = (inst) => CARD_BY_ID[inst.id];

// ---------------------------------------------------------------- state
const G = {
  screen: "title", overlay: null, // help | pause | deck | choose
  run: null, combat: null, reward: null, event: null, shop: null, rest: null,
  choose: null, mouse: { x: -99, y: -99 }, hits: [], hoverHit: null,
  particles: [], floaters: [], shake: 0, hurtFlash: 0, log: "",
  meta: loadMeta(), seedText: "", message: "",
};
function loadMeta() {
  try {
    return JSON.parse(localStorage.getItem("emberfall_meta")) ||
      { runs: 0, wins: 0, bestFloor: 0, crowns: 0 };
  } catch { return { runs: 0, wins: 0, bestFloor: 0, crowns: 0 }; }
}
function saveMeta() {
  try { localStorage.setItem("emberfall_meta", JSON.stringify(G.meta)); } catch { /* private mode */ }
}

// ---------------------------------------------------------------- run setup
function newRun(seed) {
  const rng = makeRng(seed);
  G.run = {
    seed, rng, deck: STARTER_DECK.map((id) => newCard(id)),
    relics: [], gold: 55, hp: 72, maxHp: 72, floor: 0,
    map: generateMap(rng), currentId: null, available: [], done: new Set(),
    stats: { battles: 0, cardsPlayed: 0, damageDealt: 0, goldEarned: 0, elites: 0 },
  };
  G.run.available = G.run.map.filter((n) => n.row === 0).map((n) => n.id);
  G.combat = null; G.reward = null; G.overlay = null;
  G.meta.runs++; saveMeta();
  G.screen = "map";
  G.log = "Choose your descent. Every path ends at the Sunken Crown.";
}
function generateMap(rng) {
  const counts = [3, 4, 3, 4, 3, 4, 3, 3, 1];
  const nodes = [];
  counts.forEach((count, row) => {
    for (let col = 0; col < count; col++) {
      const x = count === 1 ? 640 : 300 + (col * 680) / (count - 1) + rng.range(-26, 26);
      const y = 638 - row * 57;
      let type = "combat";
      if (row === 8) type = "boss";
      else if (row === 7) type = "rest";
      else if (row > 0) {
        type = rng.weighted([
          ["combat", row >= 3 ? 44 : 58], ["elite", row >= 2 ? 13 : 0],
          ["event", 15], ["rest", 9], ["shop", 9], ["treasure", 6],
        ]);
      }
      nodes.push({ id: `n${row}-${col}`, row, col, x, y, type, children: [] });
    }
  });
  for (let row = 0; row < 8; row++) {
    const here = nodes.filter((n) => n.row === row);
    const next = nodes.filter((n) => n.row === row + 1);
    for (const node of here) {
      const sorted = next.slice().sort((a, b) => Math.abs(a.x - node.x) - Math.abs(b.x - node.x));
      node.children.push(sorted[0].id);
      if (sorted[1] && rng.chance(0.55)) node.children.push(sorted[1].id);
    }
    for (const child of next) { // no orphan rooms
      if (!here.some((n) => n.children.includes(child.id))) {
        const parent = here.slice().sort((a, b) => Math.abs(a.x - child.x) - Math.abs(b.x - child.x))[0];
        parent.children.push(child.id);
      }
    }
  }
  return nodes;
}
const nodeById = (id) => G.run.map.find((n) => n.id === id);
const hasRelic = (id) => G.run.relics.includes(id);
function gainRelic(id) {
  if (!id || hasRelic(id)) return null;
  G.run.relics.push(id);
  if (id === "coralcrown") { G.run.maxHp += 10; healPlayer(10, true); }
  sfx.relic();
  return RELIC_BY_ID[id];
}
function randomRelic() {
  const pool = RELICS.filter((r) => !hasRelic(r.id));
  return pool.length ? G.run.rng.pick(pool).id : null;
}
function healPlayer(n, silent = false) {
  const before = G.run.hp;
  G.run.hp = Math.min(G.run.maxHp, G.run.hp + n);
  if (!silent && G.run.hp > before) { floater(235, 300, `+${G.run.hp - before} HP`, "#7dff9a", 26); sfx.heal(); }
  return G.run.hp - before;
}

// ---------------------------------------------------------------- combat
function spawnEnemy(id) {
  const def = ENEMY_BY_ID[id];
  const hp = G.run.rng.int(def.hp[0], def.hp[1]);
  return {
    uid: uidSeq++, def, hp, maxHp: hp, block: 0, burn: 0, exposed: 0,
    weak: 0, strength: 0, patternIdx: 0, intent: def.pattern[0],
    flash: 0, lunge: 0, phase2: false,
  };
}
function startCombat(node) {
  const ids = encounterFor(node.type, node.row, G.run.rng);
  startCombatWith(ids, node.type);
}
function startCombatWith(ids, kind) {
  const run = G.run;
  G.combat = {
    kind, enemies: ids.map(spawnEnemy), turn: 1, targetIdx: 0,
    drawPile: run.rng.shuffle(run.deck), hand: [], discard: [], exhaust: [],
    energy: 3 + (hasRelic("sunkenbell") ? 1 : 0), maxEnergy: 3,
    block: hasRelic("tidepearl") ? 8 : 0, strength: 0, weak: 0, thorns: 0,
    regen: hasRelic("kelpcloak") ? 1 : 0, flowNext: 0, flowPower: 0,
    drawPower: 0, burnBonus: 0, freeFirst: hasRelic("stormlantern"),
    busy: false, over: false,
  };
  G.screen = "combat";
  drawCards(5 + (hasRelic("abyssaleye") ? 1 : 0));
  G.log = kind === "boss" ? "VESSKAR rises. Read its intent — survive the charge."
    : kind === "elite" ? "An elite guardian blocks the way. A relic is the prize."
    : "Click a card to play it. Click a foe to target it. Space ends your turn.";
  burst(880, 330, "#ffb35c", 26);
}
function drawCards(n) {
  const c = G.combat;
  for (let i = 0; i < n; i++) {
    if (!c.drawPile.length) {
      if (!c.discard.length) return;
      c.drawPile = G.run.rng.shuffle(c.discard); c.discard = [];
      G.log = "Discard shuffled back into your deck.";
    }
    if (c.hand.length < 10) c.hand.push(c.drawPile.pop());
  }
}
const aliveEnemies = () => G.combat.enemies.filter((e) => e.hp > 0);
function targetEnemy() {
  const c = G.combat;
  if (!c.enemies[c.targetIdx] || c.enemies[c.targetIdx].hp <= 0) {
    c.targetIdx = Math.max(0, c.enemies.findIndex((e) => e.hp > 0));
  }
  return c.enemies[c.targetIdx];
}
function enemyPos(i, total) {
  if (total === 1) return { x: 880, y: 322 };
  if (total === 2) return [{ x: 742, y: 322 }, { x: 1024, y: 322 }][i];
  return [{ x: 664, y: 326 }, { x: 888, y: 308 }, { x: 1104, y: 326 }][i] || { x: 880, y: 322 };
}
function damageEnemy(e, raw, opts = {}) {
  if (!e || e.hp <= 0) return 0;
  let dmg = Math.max(0, Math.round(raw));
  if (e.exposed > 0 && !opts.trueDamage) dmg = Math.floor(dmg * 1.5);
  const blocked = Math.min(e.block, dmg);
  e.block -= blocked; dmg -= blocked;
  e.hp -= dmg; e.flash = 0.85;
  G.run.stats.damageDealt += dmg;
  const idx = G.combat.enemies.indexOf(e);
  const pos = enemyPos(idx, G.combat.enemies.length);
  floater(pos.x, pos.y - 118, blocked && !dmg ? "BLOCKED" : `-${dmg}`,
    dmg >= 16 ? "#ffd54f" : "#ffffff", dmg >= 16 ? 40 : 30);
  burst(pos.x, pos.y - 30, opts.color || "#ffb35c", dmg >= 16 ? 30 : 16);
  if (dmg >= 16) { sfx.bigHit(); G.shake = Math.max(G.shake, 7); } else sfx.hit();
  if (e.def.boss && !e.phase2 && e.hp > 0 && e.hp <= e.maxHp / 2) {
    e.phase2 = true; e.strength += 2;
    G.log = "The crown cracks — Vesskar enrages! +2 Strength.";
    floater(pos.x, pos.y - 170, "ENRAGED!", "#ff5a4d", 34); sfx.bigHit();
  }
  if (e.hp <= 0) { sfx.death(); burst(pos.x, pos.y - 20, "#aef3ff", 42); }
  return dmg;
}
function damagePlayer(raw, source = null) {
  const c = G.combat;
  let dmg = Math.max(0, Math.round(raw));
  const blocked = Math.min(c.block, dmg);
  c.block -= blocked; dmg -= blocked;
  G.run.hp -= dmg; G.hurtFlash = 0.8; G.shake = Math.max(G.shake, dmg ? 6 : 2);
  floater(235, 268, blocked && !dmg ? "BLOCKED" : `-${dmg} HP`, dmg ? "#ff7a6e" : "#aef3ff", 30);
  burst(235, 330, "#ff7a6e", dmg ? 20 : 8);
  if (dmg) sfx.hurt(); else sfx.block();
  if (source && c.thorns > 0 && source.hp > 0) {
    floater(235, 300, `Thorns ${c.thorns}`, "#9be15d", 20);
    damageEnemy(source, c.thorns, { trueDamage: true, color: "#9be15d" });
  }
  if (G.run.hp <= 0) { G.run.hp = 0; gameOver(); }
  return dmg;
}
function combatContext(inst) {
  const c = G.combat, run = G.run;
  const tgt = () => targetEnemy();
  const burnAmt = (n) => n + (hasRelic("embercore") ? 1 : 0);
  return {
    handSize: () => c.hand.length,
    hit: (n) => damageEnemy(tgt(), n + c.strength + (hasRelic("obsidiantooth") ? 2 : 0)),
    hitAll: (n) => aliveEnemies().forEach((e) =>
      damageEnemy(e, n + c.strength + (hasRelic("obsidiantooth") ? 2 : 0))),
    hitRandom: (n) => {
      const alive = aliveEnemies();
      if (alive.length) damageEnemy(run.rng.pick(alive), n + c.strength);
    },
    maw: (n) => {
      const e = tgt(); damageEnemy(e, n + c.strength);
      if (e && e.hp <= 0) { c.energy += 2; drawCards(2); G.log = "The Maw feeds: +2 Energy, draw 2."; }
    },
    siphon: (n) => { const dealt = damageEnemy(tgt(), n + c.strength); healPlayer(dealt); },
    block: (n) => { c.block += n; floater(235, 300, `+${n} Block`, "#aef3ff", 24); sfx.block(); burst(235, 340, "#6ee7ff", 12); },
    draw: (n) => drawCards(n),
    energy: (n) => { c.energy += n; floater(86, 540, `+${n} Energy`, "#ffd54f", 22); },
    burn: (n) => { const e = tgt(); if (e) { e.burn += burnAmt(n); floater(enemyPos(c.enemies.indexOf(e), c.enemies.length).x, 238, `Burn ${e.burn}`, "#ff9a3c", 22); sfx.burn(); } },
    burnAll: (n) => aliveEnemies().forEach((e) => { e.burn += burnAmt(n); }),
    multiplyBurn: (m) => aliveEnemies().forEach((e) => { e.burn *= m; }),
    expose: (n) => { const e = tgt(); if (e) e.exposed += n; },
    weaken: (n) => { const e = tgt(); if (e) e.weak += n; },
    weakenAll: (n) => aliveEnemies().forEach((e) => { e.weak += n; }),
    strength: (n) => { c.strength += n; floater(235, 300, `+${n} Strength`, "#ffd54f", 24); },
    heal: (n) => healPlayer(n),
    loseHp: (n) => { run.hp -= n; floater(235, 280, `-${n} HP`, "#ff7a6e", 24); if (run.hp <= 0) { run.hp = 0; gameOver(); } },
    gold: (n) => { run.gold += n; run.stats.goldEarned += n; sfx.gold(); },
    thorns: (n) => { c.thorns += n; },
    regen: (n) => { c.regen += n; },
    flowPower: (n) => { c.flowPower += n; c.flowNext += n; },
    drawPower: (n) => { c.drawPower += n; },
    burnBonus: (n) => { c.burnBonus += n; },
    card: inst,
  };
}
function effectiveCost(inst) {
  const c = G.combat;
  if (c && c.freeFirst) return 0;
  return defOf(inst).cost;
}
function playCard(handIdx) {
  const c = G.combat;
  if (!c || c.busy || c.over || G.overlay) return false;
  const inst = c.hand[handIdx];
  if (!inst) return false;
  const def = defOf(inst), cost = effectiveCost(inst);
  if (cost > c.energy) {
    G.log = `Not enough Energy for ${def.name} (needs ${cost}).`;
    floater(86, 540, "NO ENERGY", "#ff7a6e", 22); return false;
  }
  c.energy -= cost; c.freeFirst = false;
  c.hand.splice(handIdx, 1);
  G.run.stats.cardsPlayed++;
  sfx.card();
  burst(640, 470, `hsl(${def.hue} 90% 65%)`, 14);
  def.play(combatContext(inst), inst.up);
  if (def.type === "power") { /* powers stay in play, off the piles */ }
  else if (def.exhaust) c.exhaust.push(inst);
  else c.discard.push(inst);
  if (G.screen === "combat") checkCombatEnd();
  return true;
}
function checkCombatEnd() {
  const c = G.combat;
  if (!c || c.over) return;
  if (aliveEnemies().length === 0) { c.over = true; combatWon(); }
}
function endTurn() {
  const c = G.combat;
  if (!c || c.busy || c.over || G.overlay) return;
  c.busy = true; sfx.turn();
  c.discard.push(...c.hand); c.hand = [];
  // enemies act: burn ticks first, then the telegraphed intent
  for (const e of c.enemies) {
    if (e.hp <= 0 || G.screen !== "combat") continue;
    if (e.burn > 0) {
      const tick = e.burn + c.burnBonus;
      G.log = `${e.def.name} burns for ${tick}.`;
      e.burn = Math.max(0, e.burn - 1);
      damageEnemy(e, tick, { trueDamage: true, color: "#ff7a2a" });
      if (e.hp <= 0) continue;
    }
    actIntent(e);
    e.patternIdx = (e.patternIdx + 1) % e.def.pattern.length;
    e.intent = e.def.pattern[e.patternIdx];
    if (e.exposed > 0) e.exposed--;
    if (e.weak > 0) e.weak--;
  }
  if (G.screen !== "combat") return;
  if (aliveEnemies().length === 0) { c.over = true; combatWon(); return; }
  // new player turn
  c.turn++; c.block = 0;
  c.energy = c.maxEnergy + c.flowNext;
  c.flowNext = c.flowPower;
  if (c.regen > 0) healPlayer(c.regen);
  if (c.weak > 0) c.weak--;
  drawCards(5 + c.drawPower);
  c.busy = false;
  G.log = `Turn ${c.turn}. Intents are shown — plan around them.`;
}
function actIntent(e) {
  const c = G.combat, it = e.intent;
  e.lunge = 1;
  const atk = (n) => Math.max(0, Math.floor((n + e.strength) * (e.weak > 0 ? 0.75 : 1)));
  switch (it.k) {
    case "attack": G.log = `${e.def.name} attacks for ${atk(it.n)}.`; damagePlayer(atk(it.n), e); break;
    case "multi":
      G.log = `${e.def.name} strikes ${it.hits}× for ${atk(it.n)}.`;
      for (let i = 0; i < it.hits && G.run.hp > 0; i++) damagePlayer(atk(it.n), e);
      break;
    case "block": e.block += it.n; G.log = `${e.def.name} gains ${it.n} Block.`; sfx.block(); break;
    case "buff": e.strength += it.n; G.log = `${e.def.name} grows stronger (+${it.n} Strength).`; break;
    case "debuff": c.weak += 2; G.log = `${e.def.name} weakens you: attacks deal 25% less.`; break;
    case "charge": G.log = `${e.def.name} is CHARGING a huge blow — block or kill it now!`; break;
    case "summon":
      if (aliveEnemies().length < 3) {
        c.enemies.push(spawnEnemy(G.run.rng.pick(["jelly", "eel", "crab"])));
        G.log = "Vesskar calls a minion from the dark!";
      } else { e.strength += 1; G.log = "Vesskar's call echoes — +1 Strength."; }
      break;
    case "heal": e.hp = Math.min(e.maxHp, e.hp + it.n); break;
  }
}
function combatWon() {
  const run = G.run, kind = G.combat.kind;
  run.stats.battles++;
  if (kind === "elite") run.stats.elites++;
  if (hasRelic("magmaboot")) healPlayer(3, true);
  if (kind === "boss") { victory(); return; }
  let gold = kind === "elite" ? run.rng.int(38, 55) : run.rng.int(16, 30);
  if (hasRelic("gildedfin")) gold = Math.round(gold * 1.4);
  run.gold += gold; run.stats.goldEarned += gold;
  const relic = kind === "elite" ? gainRelic(randomRelic()) : null;
  G.reward = { gold, relic, cards: rollDraft(kind === "elite"), kind };
  G.screen = "reward"; sfx.gold();
  G.log = "Victory! Draft 1 of 3 cards for your deck.";
}
function rollDraft(elite = false) {
  const rng = G.run.rng, picks = [];
  while (picks.length < 3) {
    const rarity = rng.weighted([["common", 55], ["uncommon", 37], ["rare", elite ? 22 : 8]]);
    const pool = draftPool(rarity).filter((c) => !picks.includes(c.id));
    picks.push(rng.pick(pool).id);
  }
  return picks.map((id) => newCard(id));
}
function finishNode() {
  const run = G.run, node = nodeById(run.currentId);
  if (node) {
    run.done.add(node.id);
    run.available = node.children.slice();
    run.floor = Math.max(run.floor, node.row + 1);
    G.meta.bestFloor = Math.max(G.meta.bestFloor, run.floor); saveMeta();
  }
  G.combat = null; G.reward = null; G.event = null; G.shop = null; G.rest = null;
  G.screen = "map";
  G.log = "The trench deepens. Choose the next room.";
}
function victory() {
  G.meta.wins++; G.meta.crowns++; G.meta.bestFloor = 9; saveMeta();
  G.screen = "victory"; sfx.victory();
  burst(640, 300, "#ffd54f", 90); burst(400, 380, "#6ee7ff", 50); burst(880, 380, "#ff9a3c", 50);
}
function gameOver() {
  if (G.screen === "gameover") return;
  G.meta.bestFloor = Math.max(G.meta.bestFloor, G.run ? G.run.floor : 0); saveMeta();
  G.screen = "gameover"; sfx.defeat();
}

// ---------------------------------------------------------------- rooms
function enterNode(node) {
  const run = G.run;
  run.currentId = node.id;
  audioUnlock(); sfx.click();
  if (node.type === "combat" || node.type === "elite" || node.type === "boss") startCombat(node);
  else if (node.type === "rest") {
    G.rest = { heal: Math.floor(run.maxHp * 0.3) }; G.screen = "rest";
  } else if (node.type === "shop") {
    const cards = rollDraft(false).map((inst) => ({
      inst, price: { common: 45, uncommon: 70, rare: 120 }[defOf(inst).rarity] + run.rng.int(-6, 10),
    }));
    G.shop = { cards, relicId: randomRelic(), relicPrice: 130, sold: new Set() };
    G.screen = "shop";
  } else if (node.type === "treasure") {
    const gold = run.rng.int(35, 60);
    run.gold += gold; run.stats.goldEarned += gold;
    G.event = {
      title: "A Drowned Vault", art: "coin", hue: 45,
      text: `A strongbox from a ship that never surfaced. Inside: ${gold} gold and something that hums.`,
      choices: [{ label: "Take it all", sub: `+${gold} gold · gain a relic`,
        run: () => { const r = gainRelic(randomRelic()); G.message = r ? `Relic gained: ${r.name} — ${r.desc}` : "The humming thing was only a shell."; } }],
    };
    G.screen = "event"; sfx.gold();
  } else { // event
    G.event = rollEvent(); G.screen = "event";
  }
}
function rollEvent() {
  const run = G.run, rng = run.rng;
  const events = [
    { title: "The Ember Shrine", art: "flame", hue: 20,
      text: "A shrine of black glass, still warm. An offering bowl waits, empty for a century.",
      choices: [
        { label: "Offer 8 HP", sub: "Upgrade a random card",
          run: () => { run.hp = Math.max(1, run.hp - 8);
            const c = rng.pick(run.deck.filter((x) => !x.up)) || rng.pick(run.deck);
            c.up = true; G.message = `${defOf(c).name} is upgraded by the flame.`; } },
        { label: "Offer 40 gold", sub: "Gain a relic", need: () => run.gold >= 40,
          run: () => { run.gold -= 40; const r = gainRelic(randomRelic());
            G.message = r ? `Relic gained: ${r.name} — ${r.desc}` : "The shrine accepts. Nothing answers."; } },
        { label: "Walk away", sub: "Nothing happens", run: () => { G.message = "The shrine cools behind you."; } },
      ] },
    { title: "A Trapped Pearl-Diver", art: "pearl", hue: 300,
      text: "A diver is pinned under a fallen mast, air hissing from a cracked helmet. Her pack glitters.",
      choices: [
        { label: "Free her", sub: "Heal 12 HP · she shares her map",
          run: () => { healPlayer(12, true); G.message = "She presses a poultice into your hand. +12 HP."; } },
        { label: "Take the pack", sub: "+70 gold · lose 6 HP to her knife",
          run: () => { run.gold += 70; run.stats.goldEarned += 70; run.hp = Math.max(1, run.hp - 6);
            G.message = "70 gold richer. The cut will scar."; } },
      ] },
    { title: "The Singing Vent", art: "steam", hue: 180,
      text: "Steam rises in perfect chords. Divers say the vent trades memories for power.",
      choices: [
        { label: "Listen closely", sub: "Remove a card from your deck",
          run: () => { G.choose = { mode: "remove", then: () => finishNode() }; G.overlay = "choose";
            G.message = "Choose a card to forget forever."; return "stay"; } },
        { label: "Breathe deep", sub: "+6 Max HP",
          run: () => { run.maxHp += 6; healPlayer(6, true); G.message = "Your lungs feel larger. +6 Max HP."; } },
        { label: "Cover your ears", sub: "Nothing happens", run: () => { G.message = "The song fades. You remain yourself."; } },
      ] },
    { title: "Obsidian Gambler", art: "coin", hue: 48,
      text: "A crab in a waistcoat shuffles three shells. \"One hides a crown, friend. Fifty gold a guess.\"",
      choices: [
        { label: "Bet 50 gold", sub: "50%: win 130 gold", need: () => run.gold >= 50,
          run: () => { run.gold -= 50;
            if (rng.chance(0.5)) { run.gold += 130; run.stats.goldEarned += 130; sfx.gold();
              G.message = "The crown! +130 gold. The crab bows."; }
            else G.message = "Empty shell. The crab shrugs with all ten legs."; } },
        { label: "Decline", sub: "Keep your gold", run: () => { G.message = "\"Coward,\" the crab clicks, fondly."; } },
      ] },
  ];
  return rng.pick(events);
}

// ---------------------------------------------------------------- fx
function burst(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, sp = 40 + Math.random() * 220;
    G.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60,
      life: 0.5 + Math.random() * 0.7, t: 0, color, r: 1.6 + Math.random() * 3.2 });
  }
}
function floater(x, y, text, color = "#fff", size = 26) {
  G.floaters.push({ x, y, text, color, size, t: 0 });
}
function updateFx(dt) {
  G.particles = G.particles.filter((p) => (p.t += dt) < p.life);
  for (const p of G.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; p.vx *= 0.98;
  }
  G.floaters = G.floaters.filter((f) => (f.t += dt) < 1.25);
  for (const f of G.floaters) f.y -= 44 * dt;
  G.shake = Math.max(0, G.shake - dt * 26);
  G.hurtFlash = Math.max(0, G.hurtFlash - dt * 1.6);
  if (G.combat) for (const e of G.combat.enemies) {
    e.flash = Math.max(0, e.flash - dt * 2.2);
    e.lunge = Math.max(0, e.lunge - dt * 2.4);
  }
}

// ---------------------------------------------------------------- drawing helpers
function hit(x, y, w, h, action, data = null, tip = null) {
  G.hits.push({ x, y, w, h, action, data, tip });
}
function panel(x, y, w, h, fill = "rgba(4,26,36,0.88)", stroke = "rgba(255,190,110,0.55)") {
  g.save();
  g.shadowColor = "rgba(0,0,0,0.6)"; g.shadowBlur = 24; g.shadowOffsetY = 8;
  g.fillStyle = fill; rr(g, x, y, w, h, 16); g.fill();
  g.restore();
  g.strokeStyle = stroke; g.lineWidth = 2; rr(g, x, y, w, h, 16); g.stroke();
}
function button(x, y, w, h, label, action, data = null, opts = {}) {
  const hover = G.mouse.x >= x && G.mouse.x <= x + w && G.mouse.y >= y && G.mouse.y <= y + h;
  const grad = g.createLinearGradient(x, y, x, y + h);
  if (opts.disabled) { grad.addColorStop(0, "#33424a"); grad.addColorStop(1, "#1d2a31"); }
  else if (opts.primary) { grad.addColorStop(0, hover ? "#ffb35c" : "#ff8a3c"); grad.addColorStop(1, "#c24e14"); }
  else { grad.addColorStop(0, hover ? "#1d5a70" : "#14424f"); grad.addColorStop(1, "#0a2c38"); }
  g.fillStyle = grad; rr(g, x, y, w, h, 12); g.fill();
  g.strokeStyle = opts.primary ? "#ffe0a0" : "rgba(160,225,245,0.6)"; g.lineWidth = 2;
  rr(g, x, y, w, h, 12); g.stroke();
  glowText(g, label, x + w / 2, y + h / 2 + 1, `bold ${opts.font || 19}px Georgia`,
    opts.disabled ? "#7d929c" : "#fff7e6", "center", opts.primary ? "rgba(255,150,60,0.8)" : null);
  if (opts.sub) glowText(g, opts.sub, x + w / 2, y + h - 13, "13px Georgia", "#bfe6f2");
  if (!opts.disabled) hit(x, y, w, h, action, data);
  return hover;
}
function wrapText(text, x, y, maxW, lineH, font, color, align = "center") {
  g.save(); g.font = font; g.fillStyle = color; g.textAlign = align; g.textBaseline = "middle";
  const lines = [];
  for (const para of String(text).split("\n")) {
    let line = "";
    for (const word of para.split(" ")) {
      const test = line ? `${line} ${word}` : word;
      if (g.measureText(test).width > maxW && line) { lines.push(line); line = word; }
      else line = test;
    }
    lines.push(line);
  }
  lines.forEach((line, i) => g.fillText(line, x, y + i * lineH));
  g.restore();
  return lines.length;
}
function hpBar(x, y, w, hp, maxHp, h = 17) {
  g.fillStyle = "rgba(0,0,0,0.65)"; rr(g, x, y, w, h, h / 2); g.fill();
  const frac = Math.max(0, Math.min(1, hp / maxHp));
  const grad = g.createLinearGradient(x, y, x + w, y);
  grad.addColorStop(0, frac > 0.35 ? "#e8452c" : "#ff2a1a");
  grad.addColorStop(1, frac > 0.35 ? "#ff8a3c" : "#c21807");
  g.fillStyle = grad;
  if (frac > 0) { rr(g, x + 2, y + 2, (w - 4) * frac, h - 4, (h - 4) / 2); g.fill(); }
  g.strokeStyle = "rgba(255,230,200,0.75)"; g.lineWidth = 1.6; rr(g, x, y, w, h, h / 2); g.stroke();
  glowText(g, `${hp} / ${maxHp}`, x + w / 2, y + h / 2 + 1, `bold ${h - 3}px Georgia`, "#ffffff");
}
function statusChips(x, y, chips) {
  let cx = x;
  for (const [label, color] of chips) {
    g.font = "bold 14px Georgia";
    const w = g.measureText(label).width + 18;
    g.fillStyle = "rgba(2,16,24,0.82)"; rr(g, cx, y, w, 24, 12); g.fill();
    g.strokeStyle = color; g.lineWidth = 1.6; rr(g, cx, y, w, 24, 12); g.stroke();
    glowText(g, label, cx + w / 2, y + 13, "bold 14px Georgia", color);
    cx += w + 7;
  }
  return cx;
}
function drawCard(x, y, w, h, inst, opts = {}) {
  const def = defOf(inst), t = performance.now();
  const hover = opts.hover;
  g.save();
  if (hover) { g.translate(x + w / 2, y + h); g.scale(1.07, 1.07); g.translate(-(x + w / 2), -(y + h)); }
  g.shadowColor = "rgba(0,0,0,0.65)"; g.shadowBlur = hover ? 30 : 16; g.shadowOffsetY = 8;
  const frame = g.createLinearGradient(x, y, x, y + h);
  if (def.type === "attack") { frame.addColorStop(0, "#5a2013"); frame.addColorStop(1, "#2c100a"); }
  else if (def.type === "power") { frame.addColorStop(0, "#3d2358"); frame.addColorStop(1, "#1d1030"); }
  else { frame.addColorStop(0, "#0e3d4d"); frame.addColorStop(1, "#07222e"); }
  g.fillStyle = frame; rr(g, x, y, w, h, 14); g.fill();
  g.shadowBlur = 0; g.shadowOffsetY = 0;
  g.strokeStyle = inst.up ? "#ffd54f" : RARITY_COLORS[def.rarity];
  g.lineWidth = hover ? 4 : 2.6; rr(g, x, y, w, h, 14); g.stroke();
  if (opts.dim) { g.fillStyle = "rgba(0,0,0,0.45)"; rr(g, x, y, w, h, 14); g.fill(); }
  // name banner
  g.fillStyle = "rgba(0,0,0,0.45)"; rr(g, x + 7, y + 7, w - 14, 30, 9); g.fill();
  const nameSize = def.name.length > 15 ? 13.5 : 16;
  glowText(g, def.name + (inst.up ? " +" : ""), x + w / 2 + 15, y + 23,
    `bold ${nameSize * (w / 150)}px Georgia`, inst.up ? "#ffd54f" : "#fff7e6");
  // art window
  drawCardArt(g, def.art, def.hue, x + 10, y + 42, w - 20, h * 0.36, t);
  // type ribbon
  const ribbon = `${def.type.toUpperCase()} · ${def.rarity.toUpperCase()}${def.exhaust ? " · EXHAUST" : ""}`;
  g.fillStyle = "rgba(0,0,0,0.5)"; rr(g, x + 8, y + 46 + h * 0.36, w - 16, 19, 9); g.fill();
  const ribbonSize = Math.min(11.5, 215 / ribbon.length) * (w / 150);
  glowText(g, ribbon, x + w / 2, y + 56 + h * 0.36, `bold ${ribbonSize}px Georgia`,
    RARITY_COLORS[def.rarity]);
  // rules text
  wrapText(inst.up ? def.upDesc : def.desc, x + w / 2, y + 79 + h * 0.36, w - 22,
    16 * (w / 150), `${14.5 * (w / 150)}px Georgia`, "#f2e9d8");
  // cost orb
  const cost = opts.cost !== undefined ? opts.cost : def.cost;
  g.save(); g.shadowColor = "#6ee7ff"; g.shadowBlur = 16;
  const orb = g.createRadialGradient(x + 16, y + 14, 3, x + 21, y + 21, 21);
  orb.addColorStop(0, "#d8fbff"); orb.addColorStop(0.55, "#29b6d8"); orb.addColorStop(1, "#0d5a78");
  g.fillStyle = opts.unaffordable ? "#5a3a3a" : orb;
  g.beginPath(); g.arc(x + 21, y + 21, 19, 0, Math.PI * 2); g.fill(); g.restore();
  g.strokeStyle = "#eafcff"; g.lineWidth = 2.4;
  g.beginPath(); g.arc(x + 21, y + 21, 19, 0, Math.PI * 2); g.stroke();
  glowText(g, String(cost), x + 21, y + 22, "bold 21px Georgia", "#ffffff");
  if (opts.keyHint) glowText(g, opts.keyHint, x + w - 15, y + h - 13, "bold 13px Georgia", "#9fd8e8");
  if (opts.price !== undefined) {
    g.fillStyle = "rgba(0,0,0,0.72)"; rr(g, x + w / 2 - 44, y + h - 34, 88, 27, 13); g.fill();
    g.strokeStyle = "#ffd54f"; g.lineWidth = 1.8; rr(g, x + w / 2 - 44, y + h - 34, 88, 27, 13); g.stroke();
    glowText(g, `◍ ${opts.price} gold`, x + w / 2, y + h - 20, "bold 15px Georgia", "#ffd54f");
  }
  g.restore();
}
function drawHud(t) {
  const run = G.run;
  g.fillStyle = "rgba(2,14,22,0.88)"; g.fillRect(0, 0, W, 54);
  g.strokeStyle = "rgba(255,190,110,0.4)"; g.lineWidth = 1.6;
  g.beginPath(); g.moveTo(0, 54); g.lineTo(W, 54); g.stroke();
  glowText(g, "♛ EMBERFALL", 16, 28, "bold 20px Georgia", "#ffb35c", "left", "rgba(255,122,40,0.7)");
  // HP
  glowText(g, "♥", 196, 28, "bold 21px Georgia", "#ff5a4d");
  hpBar(214, 17, 168, run.hp, run.maxHp, 21);
  glowText(g, `◍ ${run.gold}`, 404, 28, "bold 19px Georgia", "#ffd54f", "left");
  glowText(g, `Floor ${Math.min(9, run.floor + 1)} / 9`, 486, 28, "bold 17px Georgia", "#bfe6f2", "left");
  // deck button
  const deckHover = G.mouse.x > 604 && G.mouse.x < 700 && G.mouse.y < 54;
  g.fillStyle = deckHover ? "rgba(29,90,112,0.9)" : "rgba(10,44,56,0.9)";
  rr(g, 604, 9, 98, 36, 10); g.fill();
  g.strokeStyle = "rgba(160,225,245,0.6)"; rr(g, 604, 9, 98, 36, 10); g.stroke();
  glowText(g, `▦ Deck ${run.deck.length}`, 653, 28, "bold 16px Georgia", "#eafcff");
  hit(604, 9, 98, 36, "deck");
  // relics
  let rx = 716;
  for (const id of run.relics) {
    const relic = RELIC_BY_ID[id];
    g.save(); g.shadowColor = `hsl(${relic.hue} 95% 65%)`; g.shadowBlur = 12;
    g.fillStyle = `hsl(${relic.hue} 70% 30%)`;
    g.beginPath(); g.arc(rx + 17, 27, 16, 0, Math.PI * 2); g.fill(); g.restore();
    g.strokeStyle = `hsl(${relic.hue} 95% 72%)`; g.lineWidth = 2;
    g.beginPath(); g.arc(rx + 17, 27, 16, 0, Math.PI * 2); g.stroke();
    glowText(g, relic.glyph, rx + 17, 28, "bold 16px Georgia", "#fff7e6");
    hit(rx, 9, 36, 36, "none", null, `${relic.name} — ${relic.desc}`);
    rx += 40;
  }
  if (!run.relics.length) glowText(g, "no relics yet", rx + 4, 28, "italic 14px Georgia", "#7fa8b5", "left");
  button(1052, 9, 62, 36, "?", "help", null, { font: 19 });
  button(1122, 9, 62, 36, audioMuted() ? "♪̸" : "♪", "mute", null, { font: 19 });
  button(1192, 9, 72, 36, "II", "pause", null, { font: 17 });
  void t;
}
function drawTooltip() {
  const h = G.hoverHit;
  if (!h || !h.tip) return;
  g.font = "15px Georgia";
  const w = Math.min(420, g.measureText(h.tip).width + 28);
  const x = Math.min(W - w - 10, Math.max(10, G.mouse.x - w / 2)), y = 62;
  panel(x, y, w, 40, "rgba(2,16,24,0.95)");
  wrapText(h.tip, x + w / 2, y + 21, w - 20, 17, "15px Georgia", "#f2e9d8");
}

// ---------------------------------------------------------------- screens
function drawTitle(t) {
  drawBackground(g, W, H, t, "combat");
  drawPlayer(g, 212, 392, 1.5, t);
  drawEnemy(g, "kraken", 350, 1068, 372, 1.42, t);
  glowText(g, "♛", 640, 104, "64px Georgia", "#ffd54f", "center", "rgba(255,180,60,0.95)");
  glowText(g, "EMBERFALL", 640, 182, "bold 92px Georgia", "#fff3da", "center", "rgba(255,106,40,0.9)");
  glowText(g, "— THE SUNKEN CROWN —", 640, 238, "bold 27px Georgia", "#ffb35c", "center", "rgba(255,106,40,0.7)");
  wrapText("A roguelike deckbuilder in a volcanic trench. Draft ember-and-tide cards,\nread every enemy intent, gather relics, and take the crown back from Vesskar.",
    640, 288, 760, 25, "19px Georgia", "#d8eef5");
  button(490, 348, 300, 58, "⚔  NEW DESCENT", "newRun", null, { primary: true, font: 22 });
  button(490, 418, 300, 50, "☀  DAILY SEED RUN", "dailyRun", null, { font: 18 });
  button(490, 478, 300, 50, "HOW TO PLAY  (H)", "help", null, { font: 18 });
  const chips = ["32 cards · synergies", "10 relics", "9 foes · visible intents",
    "branching map · 9 floors", "elite · shop · events", "seeded runs"];
  let cx = 640 - 402;
  chips.forEach((chip, i) => {
    if (i === 3) cx = 640 - 402;
    const y = i < 3 ? 556 : 596;
    g.font = "bold 15px Georgia";
    const w = g.measureText(chip).width + 30;
    g.fillStyle = "rgba(2,20,30,0.78)"; rr(g, cx, y, w, 32, 16); g.fill();
    g.strokeStyle = "rgba(255,190,110,0.55)"; g.lineWidth = 1.6; rr(g, cx, y, w, 32, 16); g.stroke();
    glowText(g, chip, cx + w / 2, y + 17, "bold 15px Georgia", "#ffe3ae");
    cx += w + 14;
  });
  const m = G.meta;
  glowText(g, m.runs
    ? `Descents ${m.runs} · Crowns reclaimed ${m.crowns} · Deepest floor ${m.bestFloor}/9`
    : "Your first descent awaits. Death is permanent; the crown is patient.",
    640, 668, "italic 16px Georgia", "#9fc6d4");
  glowText(g, "Mouse + keyboard · 1–5 play cards · Tab targets · Space ends turn · D deck · M mute",
    640, 696, "14px Georgia", "#6f96a5");
}
const NODE_STYLE = {
  combat: ["⚔", "#ff8a5c", "Battle"], elite: ["☠", "#ff5a4d", "ELITE"],
  event: ["?", "#c792ff", "Mystery"], rest: ["✚", "#7dff9a", "Rest"],
  shop: ["◍", "#ffd54f", "Shop"], treasure: ["◆", "#6ee7ff", "Vault"],
  boss: ["♛", "#ffd54f", "VESSKAR"],
};
function drawMap(t) {
  drawBackground(g, W, H, t, "map");
  drawHud(t);
  glowText(g, "THE DESCENT", 640, 84, "bold 30px Georgia", "#fff3da", "center", "rgba(255,106,40,0.7)");
  glowText(g, `seed “${G.run.seed}” · glowing rooms are reachable · every road ends at the crown`,
    640, 112, "italic 15px Georgia", "#9fc6d4");
  // edges
  for (const node of G.run.map) {
    for (const childId of node.children) {
      const child = nodeById(childId);
      const active = G.run.available.includes(childId) &&
        (G.run.done.has(node.id) || node.row === 0);
      g.strokeStyle = active ? "rgba(255,200,110,0.95)" : "rgba(140,200,220,0.32)";
      g.lineWidth = active ? 3.4 : 2;
      g.setLineDash(active ? [] : [5, 7]);
      g.beginPath(); g.moveTo(node.x, node.y);
      g.quadraticCurveTo((node.x + child.x) / 2, (node.y + child.y) / 2 - 8, child.x, child.y);
      g.stroke(); g.setLineDash([]);
    }
  }
  for (const node of G.run.map) {
    const [glyph, color, label] = NODE_STYLE[node.type];
    const reachable = G.run.available.includes(node.id);
    const done = G.run.done.has(node.id);
    const r = node.type === "boss" ? 34 : 25;
    if (reachable) {
      const pulse = 1 + Math.sin(t * 0.006) * 0.14;
      g.save(); g.shadowColor = color; g.shadowBlur = 30;
      g.strokeStyle = color; g.lineWidth = 3;
      g.beginPath(); g.arc(node.x, node.y, r * pulse + 6, 0, Math.PI * 2); g.stroke(); g.restore();
    }
    const grad = g.createRadialGradient(node.x - 8, node.y - 10, 4, node.x, node.y, r);
    grad.addColorStop(0, done ? "#3d5a63" : "#17586e");
    grad.addColorStop(1, done ? "#16262c" : "#07222e");
    g.fillStyle = grad; g.beginPath(); g.arc(node.x, node.y, r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = reachable ? "#ffe0a0" : color; g.lineWidth = reachable ? 3.4 : 2.2; g.stroke();
    glowText(g, done ? "✓" : glyph, node.x, node.y + 1, `bold ${node.type === "boss" ? 30 : 22}px Georgia`,
      done ? "#8fb8c4" : color, "center", reachable ? color : null);
    glowText(g, label, node.x,
      node.type === "boss" ? node.y - r - 15 : node.y + r + 12,
      `bold ${node.type === "boss" ? 16 : 12.5}px Georgia`,
      reachable ? "#ffe3ae" : "#8fb8c4");
    if (reachable) hit(node.x - r - 6, node.y - r - 6, (r + 6) * 2, (r + 6) * 2, "node", node,
      `${label} — floor ${node.row + 1}`);
  }
  // side legend / run summary
  panel(28, 150, 218, 330);
  glowText(g, "YOUR RUN", 137, 178, "bold 18px Georgia", "#ffb35c");
  const lines = [
    `♥ ${G.run.hp} / ${G.run.maxHp} HP`, `◍ ${G.run.gold} gold`,
    `▦ ${G.run.deck.length} cards`, `◆ ${G.run.relics.length} relics`,
    `⚔ ${G.run.stats.battles} battles won`, `☠ ${G.run.stats.elites} elites slain`,
  ];
  lines.forEach((line, i) =>
    glowText(g, line, 48, 214 + i * 32, "17px Georgia", "#e8f4f8", "left"));
  wrapText("Burn melts armour over time.\nExposed = +50% damage taken.\nWeak = −25% attack damage.\nBlock resets each turn.",
    137, 434, 196, 21, "13.5px Georgia", "#9fc6d4");
  panel(1034, 150, 218, 330);
  glowText(g, "LEGEND", 1143, 178, "bold 18px Georgia", "#ffb35c");
  Object.values(NODE_STYLE).forEach(([glyph, color, label], i) => {
    glowText(g, glyph, 1072, 214 + i * 36, "bold 20px Georgia", color);
    glowText(g, label, 1100, 214 + i * 36, "16px Georgia", "#e8f4f8", "left");
  });
  glowText(g, G.log, 640, 694, "italic 16px Georgia", "#cfe9f2");
}
function drawCombat(t) {
  const c = G.combat, run = G.run;
  drawBackground(g, W, H, t, c.kind === "boss" ? "boss" : "combat");
  drawHud(t);
  // player
  drawPlayer(g, 235, 348, 1.12, t, G.hurtFlash);
  glowText(g, "THE CROWN-DIVER", 235, 468, "bold 15px Georgia", "#ffe3ae");
  const pChips = [];
  if (c.block > 0) pChips.push([`⛨ Block ${c.block}`, "#6ee7ff"]);
  if (c.strength) pChips.push([`✦ STR +${c.strength}`, "#ffd54f"]);
  if (c.weak) pChips.push([`☠ Weak ${c.weak}`, "#c792ff"]);
  if (c.thorns) pChips.push([`♜ Thorns ${c.thorns}`, "#9be15d"]);
  if (c.regen) pChips.push([`✚ Regen ${c.regen}`, "#7dff9a"]);
  if (c.flowPower) pChips.push([`≈ Flow +${c.flowPower}`, "#6ee7ff"]);
  if (pChips.length) statusChips(96, 480, pChips);
  // enemies + intents
  const total = c.enemies.length;
  c.enemies.forEach((e, i) => {
    if (e.hp <= 0) return;
    const pos = enemyPos(i, total);
    const lungeX = e.lunge > 0 ? -Math.sin(e.lunge * Math.PI) * 34 : 0;
    const isTarget = targetEnemy() === e;
    if (isTarget) {
      g.save(); g.strokeStyle = "#ffd54f"; g.lineWidth = 3.4;
      g.shadowColor = "#ffd54f"; g.shadowBlur = 18;
      g.setLineDash([10, 8]); g.lineDashOffset = -t * 0.03;
      g.beginPath(); g.ellipse(pos.x, pos.y + 2, e.def.boss ? 124 : 98, e.def.boss ? 122 : 102, 0, 0, Math.PI * 2);
      g.stroke(); g.restore();
      glowText(g, "▼ TARGET", pos.x, pos.y - (e.def.boss ? 228 : 168), "bold 14px Georgia", "#ffd54f");
    }
    drawEnemy(g, e.def.art, e.def.hue, pos.x + lungeX, pos.y, e.def.boss ? 1.28 : total === 3 ? 0.88 : 1.0, t, e.flash);
    hit(pos.x - 92, pos.y - 130, 184, 260, "target", i, `${e.def.name} — ${e.def.flavor}`);
    // intent bubble: the heart of the planning game, big and readable
    const label = intentLabel(e.intent, e.strength, e.weak);
    const attacking = intentIsAttack(e.intent);
    const charging = e.intent.k === "charge";
    g.font = "bold 21px Georgia";
    const bw = g.measureText(label).width + 42;
    const bx = pos.x - bw / 2 - (e.def.boss ? 148 : 0), by = pos.y - (e.def.boss ? 196 : 152);
    g.save();
    g.shadowColor = attacking || charging ? "rgba(255,60,40,0.9)" : "rgba(110,231,255,0.7)";
    g.shadowBlur = charging ? 26 + Math.sin(t * 0.012) * 10 : 16;
    g.fillStyle = charging ? "#5a1408" : attacking ? "#4d130d" : "#0a2c3d";
    rr(g, bx, by, bw, 40, 20); g.fill(); g.restore();
    g.strokeStyle = charging ? "#ff5a4d" : attacking ? "#ff8a5c" : "#6ee7ff";
    g.lineWidth = 2.6; rr(g, bx, by, bw, 40, 20); g.stroke();
    glowText(g, label, bx + bw / 2, by + 21, "bold 21px Georgia",
      charging ? "#ffb3a8" : attacking ? "#ffd9c9" : "#d8f6ff");
    if (!isTarget) glowText(g, "INTENT", bx + bw / 2, by - 11, "bold 10.5px Georgia", "#9fc6d4");
    // name + hp + statuses
    glowText(g, e.def.name, pos.x, pos.y + 110, `bold ${e.def.boss ? 17 : 15.5}px Georgia`,
      e.def.boss || e.def.elite ? "#ffd54f" : "#fff3da");
    hpBar(pos.x - 92, pos.y + 121, 184, Math.max(0, e.hp), e.maxHp, 19);
    const chips = [];
    if (e.block > 0) chips.push([`⛨ ${e.block}`, "#6ee7ff"]);
    if (e.burn > 0) chips.push([`♨ Burn ${e.burn}`, "#ff9a3c"]);
    if (e.exposed > 0) chips.push([`◎ Exposed ${e.exposed}`, "#ffd54f"]);
    if (e.weak > 0) chips.push([`☠ Weak ${e.weak}`, "#c792ff"]);
    if (e.strength) chips.push([`✦ STR +${e.strength}`, "#ff8a5c"]);
    if (chips.length) {
      g.font = "bold 14px Georgia";
      const totalW = chips.reduce((s, [l]) => s + g.measureText(l).width + 25, 0);
      statusChips(pos.x - totalW / 2, pos.y + 140, chips);
    }
  });
  // log line
  g.fillStyle = "rgba(2,16,24,0.72)"; rr(g, 330, 486, 620, 30, 15); g.fill();
  glowText(g, G.log, 640, 502, "italic 15.5px Georgia", "#e8f4f8");
  // energy orb
  g.save(); g.shadowColor = "#ffd54f"; g.shadowBlur = 26;
  const orb = g.createRadialGradient(66, 592, 6, 82, 610, 52);
  orb.addColorStop(0, "#fff3b0"); orb.addColorStop(0.55, "#ffb35c"); orb.addColorStop(1, "#c24e14");
  g.fillStyle = orb; g.beginPath(); g.arc(82, 610, 47, 0, Math.PI * 2); g.fill(); g.restore();
  g.strokeStyle = "#ffe0a0"; g.lineWidth = 3;
  g.beginPath(); g.arc(82, 610, 47, 0, Math.PI * 2); g.stroke();
  glowText(g, `${c.energy}`, 82, 600, "bold 38px Georgia", "#ffffff", "center", "rgba(160,60,0,0.9)");
  glowText(g, `ENERGY / ${c.maxEnergy}`, 82, 634, "bold 11.5px Georgia", "#fff3da");
  // draw / discard piles
  pileIcon(82, 690, c.drawPile.length, "DRAW", "#6ee7ff", "drawPile");
  pileIcon(1198, 690, c.discard.length, "DISCARD", "#c792ff", "discardPile");
  if (c.exhaust.length) glowText(g, `exhausted ${c.exhaust.length}`, 1198, 652, "13px Georgia", "#9fc6d4");
  // hand of cards, fanned
  const n = c.hand.length, cw = 146, ch = 196;
  const spacing = n <= 5 ? 154 : Math.min(154, 820 / Math.max(1, n - 1));
  const startX = 640 - ((n - 1) * spacing) / 2 - cw / 2;
  c.hand.forEach((inst, i) => {
    const x = startX + i * spacing;
    const fan = n > 1 ? (i - (n - 1) / 2) * 0.028 : 0;
    const hover = G.mouse.x >= x && G.mouse.x <= x + cw && G.mouse.y >= 512 && G.mouse.y <= 716;
    const y = 518 - (hover ? 26 : 0) + Math.abs(i - (n - 1) / 2) * 5;
    g.save(); g.translate(x + cw / 2, y + ch); g.rotate(hover ? 0 : fan);
    g.translate(-(x + cw / 2), -(y + ch));
    drawCard(x, y, cw, ch, inst, {
      hover, cost: effectiveCost(inst),
      unaffordable: effectiveCost(inst) > c.energy,
      dim: effectiveCost(inst) > c.energy,
      keyHint: String(i + 1),
    });
    g.restore();
    hit(x, 512, cw, 204, "card", i);
  });
  if (!n) glowText(g, "Hand empty — end your turn (Space)", 640, 620, "italic 19px Georgia", "#9fc6d4");
  button(1072, 556, 172, 62, "END TURN ▸", "endTurn", null, { primary: true, font: 21 });
  glowText(g, `Turn ${c.turn}`, 1158, 640, "bold 16px Georgia", "#bfe6f2");
  void run;
}
function pileIcon(x, y, count, label, color, action) {
  g.fillStyle = "rgba(4,26,36,0.9)"; rr(g, x - 34, y - 24, 68, 44, 9); g.fill();
  g.strokeStyle = color; g.lineWidth = 2; rr(g, x - 34, y - 24, 68, 44, 9); g.stroke();
  glowText(g, `▦ ${count}`, x, y - 4, "bold 18px Georgia", "#ffffff");
  glowText(g, label, x, y + 13, "bold 10px Georgia", color);
  hit(x - 34, y - 24, 68, 44, action);
}
function drawReward(t) {
  drawBackground(g, W, H, t, "combat");
  drawHud(t);
  drawPlayer(g, 150, 420, 1.05, t);
  glowText(g, "VICTORY!", 640, 116, "bold 52px Georgia", "#fff3da", "center", "rgba(255,180,60,0.9)");
  glowText(g, `+${G.reward.gold} gold${G.reward.relic ? ` · Relic: ${G.reward.relic.name} — ${G.reward.relic.desc}` : ""}`,
    640, 158, "bold 19px Georgia", "#ffd54f");
  glowText(g, "Draft 1 of 3 cards into your deck — build your engine:", 640, 192, "18px Georgia", "#d8eef5");
  G.reward.cards.forEach((inst, i) => {
    const x = 268 + i * 262, y = 232;
    const hover = G.mouse.x >= x && G.mouse.x <= x + 196 && G.mouse.y >= y && G.mouse.y <= y + 272;
    drawCard(x, y - (hover ? 14 : 0), 196, 272, inst, { hover });
    hit(x, y, 196, 272, "draft", i);
  });
  button(520, 540, 240, 54, "SKIP  (+10 gold)", "skipDraft", null, { font: 18 });
  glowText(g, `Deck: ${G.run.deck.length} cards · HP ${G.run.hp}/${G.run.maxHp} · Gold ${G.run.gold}`,
    640, 640, "16px Georgia", "#9fc6d4");
  glowText(g, G.log, 640, 690, "italic 15px Georgia", "#cfe9f2");
}
function drawEvent(t) {
  drawBackground(g, W, H, t, "map");
  drawHud(t);
  const ev = G.event;
  panel(290, 104, 700, 512);
  drawCardArt(g, ev.art, ev.hue, 540, 132, 200, 118, t);
  glowText(g, ev.title.toUpperCase(), 640, 288, "bold 34px Georgia", "#fff3da", "center", "rgba(255,150,60,0.8)");
  wrapText(ev.text, 640, 336, 600, 26, "18px Georgia", "#d8eef5");
  if (G.message) {
    g.fillStyle = "rgba(255,180,60,0.14)"; rr(g, 370, 392, 540, 44, 12); g.fill();
    wrapText(G.message, 640, 415, 520, 21, "bold 16.5px Georgia", "#ffd98a");
  }
  if (G.message && !G.overlay) {
    button(520, 486, 240, 56, "CONTINUE ▸", "eventDone", null, { primary: true, font: 20 });
  } else {
    ev.choices.forEach((choice, i) => {
      const disabled = choice.need && !choice.need();
      button(390, 446 + i * 58 - (ev.choices.length - 2) * 26, 500, 50,
        choice.label, "eventChoice", i, { font: 19, sub: null, disabled });
      glowText(g, choice.sub, 640, 446 + i * 58 - (ev.choices.length - 2) * 26 + 40,
        "13px Georgia", "#9fd8e8");
    });
  }
}
function drawRest(t) {
  drawBackground(g, W, H, t, "map");
  drawHud(t);
  drawPlayer(g, 250, 400, 1.3, t);
  glowText(g, "A QUIET VENT", 720, 150, "bold 44px Georgia", "#fff3da", "center", "rgba(125,255,154,0.7)");
  wrapText("Warm water, soft light, a moment to breathe.\nChoose one:", 720, 208, 560, 27, "19px Georgia", "#d8eef5");
  if (G.rest.done) {
    if (G.message) wrapText(G.message, 720, 330, 560, 26, "bold 20px Georgia", "#ffd98a");
    button(600, 400, 240, 58, "CONTINUE ▸", "eventDone", null, { primary: true, font: 20 });
    return;
  }
  button(460, 272, 520, 74, `✚  REST — heal ${G.rest.heal} HP`, "restHeal", null, { primary: true, font: 22 });
  glowText(g, `HP ${G.run.hp} → ${Math.min(G.run.maxHp, G.run.hp + G.rest.heal)} of ${G.run.maxHp}`,
    720, 362, "15px Georgia", "#9fc6d4");
  button(460, 398, 520, 74, "⬆  FORGE — upgrade a card", "restUpgrade", null, { font: 22 });
  glowText(g, "Upgraded cards are stronger forever (gold border, +).", 720, 488, "15px Georgia", "#9fc6d4");
}
function drawShop(t) {
  drawBackground(g, W, H, t, "map");
  drawHud(t);
  glowText(g, "THE WAISTCOAT CRAB'S SHOP", 640, 102, "bold 36px Georgia", "#fff3da", "center", "rgba(255,180,60,0.8)");
  glowText(g, `“Fine wares, friend.” · You have ◍ ${G.run.gold} gold`, 640, 138, "italic 17px Georgia", "#ffd98a");
  G.shop.cards.forEach((item, i) => {
    const x = 150 + i * 252, y = 168;
    const sold = G.shop.sold.has(`card${i}`);
    const hover = !sold && G.mouse.x >= x && G.mouse.x <= x + 188 && G.mouse.y >= y && G.mouse.y <= y + 262;
    drawCard(x, y - (hover ? 10 : 0), 188, 262, item.inst,
      { hover, price: sold ? undefined : item.price, dim: sold || G.run.gold < item.price });
    if (sold) glowText(g, "SOLD", x + 94, y + 130, "bold 30px Georgia", "#ff8a5c");
    else hit(x, y, 188, 262, "buyCard", i);
  });
  // relic + services column
  panel(936, 168, 296, 262);
  if (G.shop.relicId && !G.shop.sold.has("relic")) {
    const relic = RELIC_BY_ID[G.shop.relicId];
    glowText(g, relic.glyph, 1084, 216, "44px Georgia", `hsl(${relic.hue} 95% 72%)`, "center",
      `hsl(${relic.hue} 95% 60%)`);
    glowText(g, relic.name, 1084, 258, "bold 20px Georgia", "#fff3da");
    wrapText(relic.desc, 1084, 288, 260, 21, "15px Georgia", "#d8eef5");
    button(986, 332, 196, 48, `BUY ◍ ${G.shop.relicPrice}`, "buyRelic", null,
      { primary: true, font: 17, disabled: G.run.gold < G.shop.relicPrice });
  } else glowText(g, "Relic sold.\nThe crab clicks happily.", 1084, 290, "17px Georgia", "#9fc6d4");
  button(150, 470, 300, 58, "✚ HEAL 20 HP — ◍ 40", "buyHeal", null,
    { font: 18, disabled: G.run.gold < 40 || G.run.hp >= G.run.maxHp });
  button(478, 470, 330, 58, "✂ REMOVE A CARD — ◍ 50", "buyRemove", null,
    { font: 18, disabled: G.run.gold < 50 });
  button(836, 470, 300, 58, "LEAVE SHOP ▸", "shopDone", null, { primary: true, font: 19 });
  if (G.message) glowText(g, G.message, 640, 576, "bold 17px Georgia", "#ffd98a");
  glowText(g, `Deck ${G.run.deck.length} cards · HP ${G.run.hp}/${G.run.maxHp}`, 640, 640, "16px Georgia", "#9fc6d4");
}
function drawEnd(t, won) {
  drawBackground(g, W, H, t, won ? "combat" : "boss");
  if (won) { drawPlayer(g, 300, 400, 1.45, t); }
  else drawEnemy(g, "kraken", 350, 640, 330, 1.5, t);
  glowText(g, won ? "♛ THE CROWN IS YOURS" : "THE TRENCH KEEPS YOU",
    640, won ? 130 : 118, "bold 54px Georgia", won ? "#ffd54f" : "#ff8a7a", "center",
    won ? "rgba(255,180,60,0.95)" : "rgba(255,60,40,0.8)");
  wrapText(won
    ? "Vesskar sinks into the dark, and dawn breaks over a calmer sea.\nThe Sunken Crown rises with you."
    : `You fell on floor ${Math.min(9, G.run.floor + 1)} of 9. The ember cools… but the next diver learns.`,
    640, won ? 196 : 180, 780, 28, "19px Georgia", "#e8f4f8");
  const s = G.run.stats;
  panel(390, 268, 500, 218);
  const rows = [
    ["Battles won", s.battles], ["Elites slain", s.elites],
    ["Cards played", s.cardsPlayed], ["Damage dealt", s.damageDealt],
    ["Final deck", `${G.run.deck.length} cards`], ["Relics", G.run.relics.length],
    ["Gold earned", s.goldEarned], ["Seed", G.run.seed],
  ];
  rows.forEach(([k, v], i) => {
    const x = 440 + (i % 2) * 250, y = 306 + Math.floor(i / 2) * 46;
    glowText(g, k, x, y, "15px Georgia", "#9fc6d4", "left");
    glowText(g, String(v), x + 128, y, "bold 17px Georgia", "#fff3da", "left");
  });
  button(420, 526, 200, 56, "↻ NEW RUN (N)", "newRun", null, { primary: true, font: 18 });
  button(660, 526, 200, 56, "TITLE", "title", null, { font: 18 });
  glowText(g, `Descents ${G.meta.runs} · Crowns reclaimed ${G.meta.crowns} · Deepest floor ${G.meta.bestFloor}/9`,
    640, 632, "italic 16px Georgia", "#9fc6d4");
}
function drawOverlay(t) {
  if (!G.overlay) return;
  g.fillStyle = "rgba(1,8,14,0.78)"; g.fillRect(0, 0, W, H);
  if (G.overlay === "help") {
    panel(240, 62, 800, 596);
    glowText(g, "HOW TO PLAY", 640, 104, "bold 36px Georgia", "#fff3da", "center", "rgba(255,150,60,0.8)");
    const lines = [
      ["GOAL", "Climb 9 floors of branching rooms and slay Vesskar, the Sunken Crown."],
      ["COMBAT", "You have 3 Energy each turn. Click a card (or press 1–5) to play it on the"],
      ["", "targeted foe; click a foe or press Tab to change target. Space ends your turn."],
      ["INTENTS", "Every enemy telegraphs its next move above its head — ⚔ attack, ⛨ block,"],
      ["", "✦ buff, ☠ weaken, ◉ charging a huge blow. Plan your Block around them!"],
      ["STATUS", "♨ Burn ticks each enemy turn · ◎ Exposed +50% damage taken · ☠ Weak −25%"],
      ["", "attack damage · ⛨ Block absorbs damage, then resets · ≈ Flow = Energy next turn."],
      ["DRAFTING", "Win battles to draft 1 of 3 cards. Elites and vaults grant relics with"],
      ["", "permanent powers. Rest to heal or upgrade; shops sell cards, relics, removal."],
      ["KEYS", "1–5 play card · Tab target · Space end turn · D deck · H help · P pause · M mute."],
    ];
    lines.forEach(([k, v], i) => {
      glowText(g, k, 292, 152 + i * 40, "bold 16px Georgia", "#ffb35c", "left");
      glowText(g, v, 420, 152 + i * 40, "16.5px Georgia", "#e8f4f8", "left");
    });
    button(540, 576, 200, 52, "CLOSE (H)", "closeOverlay", null, { primary: true, font: 18 });
  } else if (G.overlay === "pause") {
    panel(440, 190, 400, 340);
    glowText(g, "PAUSED", 640, 248, "bold 40px Georgia", "#fff3da");
    glowText(g, "The trench waits.", 640, 292, "italic 16px Georgia", "#9fc6d4");
    button(520, 330, 240, 54, "RESUME (P)", "closeOverlay", null, { primary: true, font: 19 });
    button(520, 398, 240, 54, "ABANDON RUN", "title", null, { font: 18 });
  } else if (G.overlay === "deck" || G.overlay === "choose") {
    const choosing = G.overlay === "choose";
    panel(90, 56, 1100, 608);
    glowText(g, choosing
      ? (G.choose.mode === "upgrade" ? "CHOOSE A CARD TO UPGRADE" : "CHOOSE A CARD TO REMOVE")
      : `YOUR DECK — ${G.run.deck.length} CARDS`,
      640, 96, "bold 30px Georgia", "#fff3da", "center", "rgba(255,150,60,0.7)");
    const sorted = G.run.deck.slice().sort((a, b) =>
      defOf(a).cost - defOf(b).cost || defOf(a).name.localeCompare(defOf(b).name));
    const cols = 7, cw = 142, ch = 190;
    sorted.slice(0, 21).forEach((inst, i) => {
      const x = 118 + (i % cols) * (cw + 12), y = 128 + Math.floor(i / cols) * (ch + 14);
      const hover = choosing && G.mouse.x >= x && G.mouse.x <= x + cw && G.mouse.y >= y && G.mouse.y <= y + ch;
      drawCard(x, y, cw, ch, inst, { hover, dim: choosing && G.choose.mode === "upgrade" && inst.up });
      if (choosing && !(G.choose.mode === "upgrade" && inst.up)) hit(x, y, cw, ch, "chooseCard", inst.uid);
    });
    if (sorted.length > 21) glowText(g, `…and ${sorted.length - 21} more`, 640, 606, "italic 15px Georgia", "#9fc6d4");
    if (!choosing) button(540, 596, 200, 48, "CLOSE (D)", "closeOverlay", null, { primary: true, font: 17 });
    else if (G.choose.cancellable) button(540, 596, 200, 48, "CANCEL", "closeOverlay", null, { font: 17 });
  }
  void t;
}
function drawFx() {
  g.save(); g.globalCompositeOperation = "lighter";
  for (const p of G.particles) {
    g.globalAlpha = 1 - p.t / p.life; g.fillStyle = p.color;
    g.beginPath(); g.arc(p.x, p.y, p.r, 0, Math.PI * 2); g.fill();
  }
  g.restore();
  for (const f of G.floaters) {
    g.save(); g.globalAlpha = Math.min(1, (1.25 - f.t) * 2.4);
    glowText(g, f.text, f.x, f.y, `bold ${f.size}px Georgia`, f.color, "center", "rgba(0,0,0,0.85)");
    g.restore();
  }
}

// ---------------------------------------------------------------- input
function doAction(action, data) {
  audioUnlock();
  switch (action) {
    case "newRun": G.message = ""; newRun(`ember-${Math.floor(Math.random() * 1e9).toString(36)}`); break;
    case "dailyRun": G.message = ""; newRun(dailySeed()); break;
    case "title": G.screen = "title"; G.overlay = null; G.run = null; G.combat = null; break;
    case "help": G.overlay = G.overlay === "help" ? null : "help"; break;
    case "pause": if (G.run) G.overlay = G.overlay === "pause" ? null : "pause"; break;
    case "mute": audioToggleMute(); break;
    case "deck": if (G.run) G.overlay = G.overlay === "deck" ? null : "deck"; break;
    case "closeOverlay": G.overlay = null; break;
    case "node": {
      const node = data && data.type ? data : nodeById(data?.id);
      if (node && G.run.available.includes(node.id)) { G.message = ""; enterNode(node); }
      break;
    }
    case "card": playCard(data); break;
    case "target": if (G.combat) { G.combat.targetIdx = data; sfx.click(); } break;
    case "endTurn": endTurn(); break;
    case "drawPile": case "discardPile": G.overlay = "deck"; break;
    case "draft": {
      const inst = G.reward.cards[data];
      G.run.deck.push(inst); sfx.card();
      G.message = `${defOf(inst).name} added to your deck (${G.run.deck.length} cards).`;
      finishNode(); break;
    }
    case "skipDraft": G.run.gold += 10; G.run.stats.goldEarned += 10; sfx.gold(); finishNode(); break;
    case "eventChoice": {
      const choice = G.event.choices[data];
      if (choice.need && !choice.need()) break;
      const result = choice.run();
      if (result !== "stay" && !G.overlay) { /* message shows, CONTINUE appears */ }
      break;
    }
    case "eventDone": G.message = ""; finishNode(); break;
    case "restHeal": {
      const healed = healPlayer(G.rest.heal, true);
      G.message = `You rest in the warm vent. +${healed} HP.`;
      G.rest = { heal: 0, done: true };
      sfx.heal();
      break;
    }
    case "restUpgrade":
      G.choose = { mode: "upgrade", cancellable: true, then: () => finishNode() };
      G.overlay = "choose"; break;
    case "chooseCard": {
      const inst = G.run.deck.find((c) => c.uid === data);
      if (!inst) break;
      if (G.choose.mode === "upgrade") {
        inst.up = true; G.message = `${defOf(inst).name} upgraded!`;
      } else {
        G.run.deck = G.run.deck.filter((c) => c.uid !== data);
        G.message = `${defOf(inst).name} removed from your deck.`;
      }
      sfx.relic();
      const then = G.choose.then; G.choose = null; G.overlay = null;
      if (then) then();
      break;
    }
    case "buyCard": {
      const item = G.shop.cards[data];
      if (G.run.gold < item.price) break;
      G.run.gold -= item.price; G.run.deck.push(item.inst);
      G.shop.sold.add(`card${data}`); sfx.gold();
      G.message = `${defOf(item.inst).name} added to your deck.`;
      break;
    }
    case "buyRelic": {
      if (G.run.gold < G.shop.relicPrice) break;
      G.run.gold -= G.shop.relicPrice;
      const relic = gainRelic(G.shop.relicId);
      G.shop.sold.add("relic");
      G.message = relic ? `Relic: ${relic.name} — ${relic.desc}` : "";
      break;
    }
    case "buyHeal":
      if (G.run.gold >= 40 && G.run.hp < G.run.maxHp) {
        G.run.gold -= 40; const healed = healPlayer(20, true);
        G.message = `The crab bandages you with kelp. +${healed} HP.`; sfx.heal();
      } break;
    case "buyRemove":
      G.choose = { mode: "remove", cancellable: true, then: () => { G.screen = "shop"; } };
      G.overlay = "choose"; break;
    case "shopDone": G.message = ""; finishNode(); break;
    default: break;
  }
}
function canvasPos(evt) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (evt.clientX - rect.left) * (W / rect.width),
    y: (evt.clientY - rect.top) * (H / rect.height),
  };
}
canvas.addEventListener("mousemove", (evt) => { G.mouse = canvasPos(evt); });
canvas.addEventListener("click", (evt) => {
  canvas.focus();
  const pos = canvasPos(evt); G.mouse = pos;
  for (let i = G.hits.length - 1; i >= 0; i--) {
    const h = G.hits[i];
    if (pos.x >= h.x && pos.x <= h.x + h.w && pos.y >= h.y && pos.y <= h.y + h.h) {
      doAction(h.action, h.data); return;
    }
  }
});
window.addEventListener("keydown", (evt) => {
  const key = evt.key.toLowerCase();
  if (key === "tab") {
    evt.preventDefault();
    if (G.screen === "combat" && G.combat) {
      const alive = G.combat.enemies.map((e, i) => (e.hp > 0 ? i : -1)).filter((i) => i >= 0);
      const at = alive.indexOf(G.combat.targetIdx);
      G.combat.targetIdx = alive[(at + 1) % alive.length];
    }
    return;
  }
  if (key === "h") return doAction("help");
  if (key === "m") return doAction("mute");
  if (key === "p" || key === "escape") {
    if (G.overlay) G.overlay = null; else doAction("pause");
    return;
  }
  if (key === "d" && G.run) return doAction("deck");
  if (G.overlay) return;
  if (G.screen === "title" && (key === "enter" || key === "n")) return doAction("newRun");
  if ((G.screen === "victory" || G.screen === "gameover") && key === "n") return doAction("newRun");
  if (G.screen === "combat") {
    if (/^[1-9]$/.test(key)) playCard(Number(key) - 1);
    else if (key === " " || key === "enter" || key === "e") { evt.preventDefault(); endTurn(); }
  } else if (G.screen === "reward" && /^[1-3]$/.test(key)) doAction("draft", Number(key) - 1);
  else if (G.screen === "event" && G.message && (key === "enter" || key === " ")) doAction("eventDone");
});

// ---------------------------------------------------------------- shot staging
// ?shot=combat|map|reward|boss stages a real mid-run state for screenshots:
// the same run/combat/reward objects a player reaches, pre-arranged.
function stageShot(kind) {
  newRun("emberfall-cover");
  const run = G.run;
  run.deck.push(newCard("magmaslash"), newCard("embernova"), newCard("undertow"),
    newCard("coralspike", true), newCard("glassreef"));
  ["embercore", "tidepearl", "abyssaleye"].forEach((id) => gainRelic(id));
  if (kind === "map") {
    run.floor = 3; run.hp = 57; run.gold = 132;
    run.stats.battles = 3; run.stats.elites = 1; run.stats.cardsPlayed = 41;
    const path = [];
    let node = run.map.find((n) => n.row === 0);
    while (node && node.row < 3) {
      path.push(node); run.done.add(node.id);
      node = nodeById(node.children[0]);
    }
    run.currentId = path[path.length - 1].id;
    run.available = nodeById(run.currentId).children.slice();
    G.screen = "map";
    G.log = "Floor 4: an elite guards a relic to the east — or take the quiet vent west.";
    return;
  }
  if (kind === "reward") {
    run.hp = 49; run.gold = 168; run.floor = 4;
    gainRelic("stormlantern");
    G.reward = {
      gold: 46, kind: "elite", relic: RELIC_BY_ID.stormlantern,
      cards: [newCard("crownfall"), newCard("ignition"), newCard("heartofdeep")],
    };
    G.screen = "reward";
    G.log = "Elite slain! Draft 1 of 3 — Crownfall ends fights, Ignition doubles Burn.";
    return;
  }
  if (kind === "boss") {
    run.hp = 63; run.gold = 214; run.floor = 8;
    gainRelic("obsidiantooth");
    run.deck.push(newCard("crownfall"), newCard("phoenixplume"));
    startCombatWith(["kraken", "jelly"], "boss");
    const boss = G.combat.enemies[0];
    boss.hp = 96; boss.burn = 5; boss.exposed = 2;
    boss.patternIdx = 3; boss.intent = boss.def.pattern[3]; // CHARGING
    G.combat.block = 12; G.combat.strength = 2; G.combat.turn = 6;
    G.combat.hand = ["crownfall", "magmaslash", "glassreef", "ignition", "riptide"]
      .map((id) => newCard(id, id === "magmaslash"));
    G.log = "CHARGING 24 — Crownfall now, or block!";
    burst(742, 300, "#ff7a2a", 30);
    return;
  }
  // cover: a living mid-fight against two foes with readable intents
  run.hp = 58; run.gold = 132; run.floor = 3;
  startCombatWith(["angler", "crab"], "elite");
  const [angler, crab] = G.combat.enemies;
  angler.hp = 27; angler.burn = 3; angler.exposed = 1;
  crab.hp = 21; crab.block = 8;
  G.combat.block = 9; G.combat.strength = 1; G.combat.turn = 3;
  G.combat.hand = ["magmaslash", "tideguard", "embernova", "coralspike", "undertow"]
    .map((id) => newCard(id, id === "coralspike"));
  G.log = "⚔ 11 incoming — Ember Nova burns ALL foes!";
  floater(648, 252, "-12", "#ffd54f", 36);
  burst(742, 300, "#ffb35c", 34); burst(1024, 310, "#6ee7ff", 18);
}
const params = new URLSearchParams(location.search);
if (params.get("shot")) stageShot(params.get("shot"));
else if (params.get("seed")) newRun(params.get("seed"));

// ---------------------------------------------------------------- main loop
let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  updateFx(dt);
  G.hits = [];
  g.save();
  if (G.shake > 0) g.translate((Math.random() - 0.5) * G.shake, (Math.random() - 0.5) * G.shake);
  switch (G.screen) {
    case "title": drawTitle(now); break;
    case "map": drawMap(now); break;
    case "combat": drawCombat(now); break;
    case "reward": drawReward(now); break;
    case "event": drawEvent(now); break;
    case "rest": drawRest(now); break;
    case "shop": drawShop(now); break;
    case "victory": drawEnd(now, true); break;
    case "gameover": drawEnd(now, false); break;
    default: drawTitle(now);
  }
  drawFx();
  drawOverlay(now);
  g.restore();
  G.hoverHit = null;
  for (let i = G.hits.length - 1; i >= 0; i--) {
    const h = G.hits[i];
    if (G.mouse.x >= h.x && G.mouse.x <= h.x + h.w && G.mouse.y >= h.y && G.mouse.y <= h.y + h.h) {
      G.hoverHit = h; break;
    }
  }
  canvas.style.cursor = G.hoverHit ? "pointer" : "default";
  drawTooltip();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Test/automation hook: inspect state and drive the same actions as input.
window.__ember = {
  state: () => ({
    screen: G.screen, overlay: G.overlay,
    hp: G.run?.hp, maxHp: G.run?.maxHp, gold: G.run?.gold,
    deck: G.run?.deck.length, relics: G.run?.relics.slice(),
    floor: G.run?.floor, available: G.run?.available.slice(),
    hand: G.combat?.hand.map((c) => c.id), energy: G.combat?.energy,
    enemies: G.combat?.enemies.map((e) => ({ id: e.def.id, hp: e.hp, intent: e.intent.k })),
    reward: G.reward?.cards.map((c) => c.id), log: G.log,
  }),
  action: doAction,
  playCard, endTurn,
  cards: CARDS.length, relics: RELICS.length,
};
