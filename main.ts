// EMBERFALL hand-in program (program/v1): copies game/ and screenshots/ from
// this repository into the output directory and writes dossier.json with the
// kit's buildDossier, byte for byte as the gate rebuilds it. Runs twice in
// the grader sandbox, so it is fully deterministic: sorted walks, no clock,
// no randomness, no network, standard library only.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

// The gate's caps: 4 screenshots of at most 256 KiB, dossier text 160 KiB.
const gateCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
};

function stageDirectory(name: string): void {
  const from = join(repoRoot, name);
  const to = join(outputDir, name);
  mkdirSync(to, { recursive: true });
  if (existsSync(from)) cpSync(from, to, { recursive: true });
}

function handIn(): void {
  mkdirSync(outputDir, { recursive: true });
  stageDirectory("game");
  stageDirectory("screenshots");
  // Fail loudly rather than hand in a dossier the gate would refuse:
  // exactly four screenshots (cover first by name) must have staged.
  const shots = readdirSync(join(outputDir, "screenshots"))
    .filter((name) => !name.startsWith(".")).sort();
  if (shots.length !== 4) {
    throw new Error(`emberfall: expected 4 screenshots, staged ${shots.length}: ${shots.join(", ")}`);
  }
  const dossier = buildDossier(outputDir, gateCaps);
  writeFileSync(join(outputDir, "dossier.json"), dossier);
  console.log(`emberfall: game + screenshots staged, dossier.json ${dossier.length} bytes`);
}

handIn();
