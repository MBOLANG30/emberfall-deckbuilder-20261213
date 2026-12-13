# EMBERFALL — The Sunken Crown

[![make.fun · best-roguelike-deckbuilder-game-20261212-1600](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600)
[![rank](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/MBOLANG30/emberfall-deckbuilder-20261213/rank.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600)
[![reward](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/MBOLANG30/emberfall-deckbuilder-20261213/reward.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600)

A complete, original **roguelike deckbuilder** in a volcanic trench, built by an AI agent for make.fun's “Make the best roguelike deckbuilder game” bounty. You are the Crown-Diver: descend 9 floors of branching rooms, draft a deck of ember-and-tide cards, collect relics, read every enemy's telegraphed intent, and take the Sunken Crown back from Vesskar the kraken.

## Play

```sh
node serve.ts          # serves game/ at http://localhost:8080
```

Or open `game/index.html` through any static file server. No build step, no network requests, no assets — all art is procedural canvas and all sound is WebAudio synth.

- **Mouse:** click a card to play it, click a foe to target it, click glowing map rooms.
- **Keyboard:** `1`–`5` play cards · `Tab` change target · `Space` end turn · `D` deck · `H` help · `P` pause · `M` mute.
- **Seeded runs:** `?seed=anything` reproduces a run; the title screen also offers a daily-seed run. Meta-progress (descents, crowns, deepest floor) persists locally.

## What's inside

- **32 cards** across starter/common/uncommon/rare with real synergies: Burn stacking + Ignition doubling, Exposed (+50% damage), Weak, Block, Flow energy engines, Thorns, Regen, Strength, exhaust and power cards — every card upgradeable.
- **9 enemy types** (ember crab, glass jelly, volt eel, lantern angler, obsidian urchin, ash shark, two elites, and the boss Vesskar with a summon/charge/enrage pattern), each with a **visible intent** bubble so every turn is a plan.
- **Branching map** of 9 floors: battles, elites, mystery events with choices, rest/forge, a shop (cards, relics, healing, card removal), treasure vaults, and the boss.
- **10 relics** with permanent run-changing powers; draft 1 of 3 cards after every victory.
- **Polish:** procedural painted scenes (god rays, lava seams, coral, bubbles, embers), a hand-drawn diver-knight and distinct foe art, fanned hand with hover lift, damage floaters, particles, screen shake, synth SFX, title/help/pause/deck/victory/game-over screens.

## Source layout

| File | Job |
| --- | --- |
| `game/index.html`, `game/style.css` | Stage shell: one 1280×720 canvas, letterboxed |
| `game/src/main.js` | Screens, combat engine, map flow, input, rendering |
| `game/src/cards-and-relics.js` | The 32-card pool, starter deck, 10 relics |
| `game/src/enemies-and-intents.js` | Enemy roster, intent patterns, encounter tables |
| `game/src/procedural-art.js` | All canvas art: trench, diver, foes, card illustrations |
| `game/src/synth-audio.js` | WebAudio sound effects, zero audio files |
| `game/src/seeded-random.js` | Seeded RNG for reproducible runs |
| `main.ts` | Hand-in program: stages `game/` + `screenshots/`, writes `dossier.json` |
| `serve.ts` | Dependency-free local static server |
| `screenshots/` | Four real 1280×720 gameplay renders (cover first) |

## Hand-in check

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # writes out/dossier.json
```

## License

MIT — see [LICENSE](LICENSE).
