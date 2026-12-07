// Trident — entrypoint.  Run by the grader as `node /bot/main.ts` (Node 22,
// no install step, no network).  Reads every cube from $MAKEFUN_INPUT_DIR
// (or ./input), writes one solution per cube to $MAKEFUN_OUTPUT_DIR (or
// ./output).  The budget is fixed in nodes, never in seconds, so two runs on
// the same set produce byte-identical outputs.
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { Cube } from './cube.mjs';
import { solveCube } from './solver.mjs';

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR ?? './input';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? './output';
// Nodes per cube, split evenly over the solver's six views (three axes, each
// on the cube and on its inverse).  At ~15M nodes a second this keeps a
// ten-cube set around a third of the 60-second budget.
const BUDGET_PER_CUBE = 20000000;

const FACES = ['U', 'R', 'F', 'D', 'L', 'B'];
const POWERS = ['', '2', "'"];
const moveName = (m) => FACES[(m / 3) | 0] + POWERS[m % 3];

function main() {
  const ids = readdirSync(INPUT_DIR).sort();
  for (const id of ids) {
    const cubeText = readFileSync(join(INPUT_DIR, id, 'cube.txt'), 'utf8').trim();
    const cube = Cube.fromFacelets(cubeText);
    const { moves } = solveCube(cube, BUDGET_PER_CUBE);
    const outDir = join(OUTPUT_DIR, id);
    mkdirSync(outDir, { recursive: true });
    // A missing solution would score 0 for the instance; the solver's first
    // view is given enough nodes that this does not happen on 16-18 move
    // scrambles, but never write an empty file if it did.
    const text = moves === null ? '' : moves.map(moveName).join(' ') + '\n';
    writeFileSync(join(outDir, 'solution.txt'), text, 'utf8');
  }
}

main();
