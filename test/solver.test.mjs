// Repo test: solve 20 random 16-18 move scrambles (the competition's
// scramble shape) and verify every solution with the cube model.
// Run: node test/solver.test.mjs
import { Cube } from '../cube.mjs';
import { solveCube } from '../solver.mjs';

function rng(seed) {
  let s = seed >>> 0;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const rand = rng(20261206);

let fails = 0;
let worst = 0;
let totalLen = 0;
for (let t = 0; t < 20; t++) {
  const len = 16 + ((rand() * 3) | 0);
  const moves = [];
  let last = -1;
  for (let i = 0; i < len; i++) {
    let f;
    do { f = (rand() * 6) | 0; } while (f === last);
    last = f;
    moves.push(f * 3 + ((rand() * 3) | 0));
  }
  const cube = new Cube().apply(moves);
  const { moves: sol, length } = solveCube(cube, 3000000);
  if (sol === null) { fails++; console.log(`FAIL t${t}: no solution for ${len}-move scramble`); continue; }
  const solved = new Cube(cube).apply(sol).isSolved();
  if (!solved) { fails++; console.log(`FAIL t${t}: solution does not solve the cube`); continue; }
  if (length > 22) { fails++; console.log(`FAIL t${t}: solution length ${length} > 22`); }
  worst = Math.max(worst, length);
  totalLen += length;
}
console.log(`scrambles solved: ${20 - fails}/20, worst length ${worst}, mean length ${(totalLen / 20).toFixed(1)}`);
console.log(fails === 0 ? 'ALL SOLVER TESTS PASS' : `${fails} FAILURES`);
process.exit(fails === 0 ? 0 : 1);
