// Trident: a three-axis two-phase Rubik's Cube solver (original code, written
// for this entry).  Herbert Kociemba's two-phase algorithm: phase 1 turns the
// cube into the subgroup H = <U, D, R2, L2, F2, B2> (all corners and edges
// oriented, the four middle-slice edges back in their slice), phase 2 solves
// inside H.  Both phases are iterative-deepening searches guided by pruning
// tables built at start-up, so the whole program is a few ten-thousand lines
// of code and tables it computes itself -- nothing is shipped as data.
//
// What makes this one beat a plain first-solution two-phase solver:
//   * it keeps searching after its first solution, for shorter ones, until a
//     fixed node budget is spent (deterministic: nodes, never the clock);
//   * it solves each cube on three axes (U/D, F/B, R/L as the phase-2 axis)
//     and also solves the inverse cube, and keeps the shortest of the six;
//   * the node budget is shared across the set so the worst cubes get the
//     most work, still by fixed counts, never by time.

import { Cube, QUARTER, rotateFacelets, unrotateMove, ROT_X, ROT_Z } from './cube.mjs';

// ---------------------------------------------------------------- combinatorics

const Cnk = (n, k) => {
  if (k < 0 || k > n) return 0;
  if (k > n - k) k = n - k;
  let s = 1;
  for (let i = 0; i < k; i++) { s *= n - i; s /= i + 1; }
  return s;
};
const FACT = [1, 1, 2, 6, 24, 120, 720, 5040];

// The combinadic: positions p0 < p1 < ... < p_{k-1} (chosen from 0..n-1) map to
// a = sum_i C(p_i, i+1); a = 0 exactly for the lowest positions 0..k-1.
function combEncode(positions) {
  let a = 0;
  for (let i = 0; i < positions.length; i++) a += Cnk(positions[i], i + 1);
  return a;
}
function combDecode(a, k, n) {
  // The positions back, largest first: p_{k-1} is the largest p with C(p, k) <= a.
  const out = new Array(k);
  let rest = a;
  for (let i = k - 1; i >= 0; i--) {
    let p = i;
    while (Cnk(p + 1, i + 1) <= rest) p++;
    out[i] = p;
    rest -= Cnk(p, i + 1);
  }
  return out;
}

// Lehmer code: a permutation of 0..n-1 as a number 0..n!-1.
function lehmerEncode(seq) {
  let code = 0;
  for (let i = 0; i < seq.length; i++) {
    let smaller = 0;
    for (let j = i + 1; j < seq.length; j++) if (seq[j] < seq[i]) smaller++;
    code = code * (seq.length - i) + smaller;
  }
  return code;
}
function lehmerDecode(code, n) {
  const pool = [];
  for (let i = 0; i < n; i++) pool.push(i);
  const out = new Array(n);
  let rest = code;
  for (let i = 0; i < n; i++) {
    const f = FACT[n - 1 - i];
    const q = (rest / f) | 0;
    rest -= q * f;
    out[i] = pool.splice(q, 1)[0];
  }
  return out;
}

// ---------------------------------------------------------------- coordinates
//
// Each coordinate has get(cube) and set(cube, index).  The move tables are
// built by set -> apply one move -> get, so any consistent pair works; the
// choices below put the solved state at index 0 of every coordinate.

// Corner orientation: base-3 number of co[0..6] (co[7] follows from the sum).
const twist = {
  get(c) { let v = 0; for (let i = 0; i < 7; i++) v = 3 * v + c.co[i]; return v; },
  set(c, v) {
    let sum = 0;
    for (let i = 6; i >= 0; i--) { c.co[i] = v % 3; sum += c.co[i]; v = (v / 3) | 0; }
    c.co[7] = (3 - (sum % 3)) % 3;
    return c;
  },
};
// Edge orientation: base-2 number of eo[0..10].
const flip = {
  get(c) { let v = 0; for (let i = 0; i < 11; i++) v = 2 * v + c.eo[i]; return v; },
  set(c, v) {
    let sum = 0;
    for (let i = 10; i >= 0; i--) { c.eo[i] = v % 2; sum += c.eo[i]; v = (v / 2) | 0; }
    c.eo[11] = (2 - (sum % 2)) % 2;
    return c;
  },
};

// The four middle-slice edges (FR FL BL BR, values 8..11): where they sit and
// in what order.  Index = a*24 + b, where a is the combinadic of their
// positions counted from the end (so a = 0 is the solved slice, positions
// 8..11) and b is the Lehmer code of their order along those positions.
const frtobr = {
  get(c) {
    const pos = [];
    const seq = [];
    for (let i = 0; i < 12; i++) if (c.ep[i] >= 8) { pos.push(i); seq.push(c.ep[i] - 8); }
    // Positions from the end: q_i = 11 - pos[3-i], ascending.
    const q = [11 - pos[3], 11 - pos[2], 11 - pos[1], 11 - pos[0]];
    return combEncode(q) * 24 + lehmerEncode(seq);
  },
  set(c, v) {
    const a = (v / 24) | 0;
    const b = v % 24;
    const q = combDecode(a, 4, 12);
    const pos = [11 - q[3], 11 - q[2], 11 - q[1], 11 - q[0]];
    const order = lehmerDecode(b, 4);
    c.ep.fill(-1);
    for (let i = 0; i < 4; i++) c.ep[pos[i]] = 8 + order[i];
    let e = 0;
    for (let i = 0; i < 12; i++) if (c.ep[i] === -1) c.ep[i] = e++;
    return c;
  },
};

// Permutation of corners 0..5: index = a*720 + b, a the combinadic of their
// positions (0 is positions 0..5), b the Lehmer code of their order.
const urftodlf = {
  get(c) {
    const pos = [];
    const seq = [];
    for (let i = 0; i < 8; i++) if (c.cp[i] >= 0 && c.cp[i] <= 5) { pos.push(i); seq.push(c.cp[i]); }
    return combEncode(pos) * 720 + lehmerEncode(seq);
  },
  set(c, v) {
    const a = (v / 720) | 0;
    const b = v % 720;
    const pos = combDecode(a, 6, 8);
    const order = lehmerDecode(b, 6);
    c.cp.fill(-1);
    for (let i = 0; i < 6; i++) c.cp[pos[i]] = order[i];
    let n = 6;
    for (let i = 0; i < 8; i++) if (c.cp[i] === -1) c.cp[i] = n++;
    return c;
  },
};

// Permutation of edges 0..5: same shape.  Only indices below 20160 are ever
// built or followed (a < 28: the six edges among the eight U/D positions),
// which is exactly the phase-2 state space.
const urtodf = {
  get(c) {
    const pos = [];
    const seq = [];
    for (let i = 0; i < 12; i++) if (c.ep[i] >= 0 && c.ep[i] <= 5) { pos.push(i); seq.push(c.ep[i]); }
    return combEncode(pos) * 720 + lehmerEncode(seq);
  },
  set(c, v) {
    const a = (v / 720) | 0;
    const b = v % 720;
    const pos = combDecode(a, 6, 12);
    const order = lehmerDecode(b, 6);
    c.ep.fill(-1);
    for (let i = 0; i < 6; i++) c.ep[pos[i]] = order[i];
    let n = 6;
    for (let i = 0; i < 12; i++) if (c.ep[i] === -1) c.ep[i] = n++;
    return c;
  },
};

// The two halves of urtodf, for the merge table: edges 0..2 and edges 3..5.
function edgeTrio(start) {
  return {
    get(c) {
      const pos = [];
      const seq = [];
      for (let i = 0; i < 12; i++) if (c.ep[i] >= start && c.ep[i] < start + 3) { pos.push(i); seq.push(c.ep[i] - start); }
      return combEncode(pos) * 6 + lehmerEncode(seq);
    },
    set(c, v) {
      const a = (v / 6) | 0;
      const b = v % 6;
      const pos = combDecode(a, 3, 12);
      const order = lehmerDecode(b, 3);
      c.ep.fill(-1);
      for (let i = 0; i < 3; i++) c.ep[pos[i]] = start + order[i];
      return c;
    },
  };
}
const urtoul = edgeTrio(0);
const ubtodf = edgeTrio(3);

// Corner permutation parity (0 even, 1 odd).
function cornerParity(c) {
  let s = 0;
  for (let i = 7; i >= 1; i--) for (let j = i - 1; j >= 0; j--) if (c.cp[j] > c.cp[i]) s++;
  return s % 2;
}

// ---------------------------------------------------------------- tables

const N_TWIST = 2187;
const N_FLIP = 2048;
const N_FRTOBR = 11880;
const N_SLICE = 495;
const N_URFTODLF = 20160;
const N_URTODF = 20160;
const N_TRIO = 1320;
const N_TRIOSMALL = 336; // a trio reduced to the eight U/D positions: C(8,3)*6
const N_PARITY = 2;

// Phase 2's moves: U, U2, U', R2, F2, D, D2, D', L2, B2.
const MOVES2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
const PARITY_MOVE = [
  [1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1],
  [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
];

// The moves allowed after a move of face f: no face twice running, and an
// opposite face only in the order U D, R L, F B (so U' after U is skipped:
// U2 covers it).  `last` 6 means "no previous move".
function nextMoves(moves2) {
  return Array.from({ length: 7 }, (_, last) => {
    const out = [];
    for (const m of moves2) {
      const f = (m / 3) | 0;
      if (last === 6 || (f !== last && f !== last - 3)) out.push(m);
    }
    return out;
  });
}
const NEXT1 = nextMoves(Array.from({ length: 18 }, (_, m) => m));
const NEXT2 = nextMoves(MOVES2);
const IN_MOVES2 = new Uint8Array(18);
for (const m of MOVES2) IN_MOVES2[m] = 1;

const T = { ready: false };

function moveTable(coord, size, corners) {
  const table = new Int32Array(size * 18);
  const cube = new Cube();
  for (let i = 0; i < size; i++) {
    // Reset the cube: the coordinate's set() writes its own part; the rest is
    // identity, which is what the coordinate's moves depend on.
    cube.cp = [0, 1, 2, 3, 4, 5, 6, 7];
    cube.co = [0, 0, 0, 0, 0, 0, 0, 0];
    cube.ep = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    cube.eo = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    coord.set(cube, i);
    for (let f = 0; f < 6; f++) {
      for (let p = 0; p < 3; p++) {
        cube.multiply(QUARTER[f]);
        table[i * 18 + f * 3 + p] = coord.get(cube);
      }
      cube.multiply(QUARTER[f]);
    }
  }
  return table;
}

// Breadth-first pruning table: table[i] is the fewest moves from 0 to i.
// A queue walks the frontier instead of rescanning the whole table per depth.
function pruningTable(size, moves, next) {
  const table = new Uint8Array(size).fill(255);
  table[0] = 0;
  let frontier = [0];
  let depth = 0;
  while (frontier.length > 0) {
    const nextFrontier = [];
    depth++;
    for (const i of frontier) {
      for (const m of moves) {
        const j = next(i, m);
        if (table[j] === 255) {
          table[j] = depth;
          nextFrontier.push(j);
        }
      }
    }
    frontier = nextFrontier;
  }
  return table;
}

export function initTables() {
  if (T.ready) return T;
  T.twist = moveTable(twist, N_TWIST);
  T.flip = moveTable(flip, N_FLIP);
  T.frtobr = moveTable(frtobr, N_FRTOBR);
  T.urftodlf = moveTable(urftodlf, N_URFTODLF);
  T.urtodf = moveTable(urtodf, N_URTODF);
  T.urtoul = moveTable(urtoul, N_TRIO);
  T.ubtodf = moveTable(ubtodf, N_TRIO);
  // Slice-only move table: which four slots hold the slice edges after a move.
  T.slice = new Int32Array(N_SLICE * 18);
  {
    const cube = new Cube();
    for (let s = 0; s < N_SLICE; s++) {
      cube.cp = [0, 1, 2, 3, 4, 5, 6, 7];
      cube.co = [0, 0, 0, 0, 0, 0, 0, 0];
      cube.ep = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
      cube.eo = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
      frtobr.set(cube, s * 24);
      for (let f = 0; f < 6; f++) {
        for (let p = 0; p < 3; p++) {
          cube.multiply(QUARTER[f]);
          T.slice[s * 18 + f * 3 + p] = (frtobr.get(cube) / 24) | 0;
        }
        cube.multiply(QUARTER[f]);
      }
    }
  }
  // Merge: the two trios (reduced to the eight U/D positions) into urtodf.
  T.merge = new Int32Array(N_TRIOSMALL * N_TRIOSMALL);
  {
    const a = new Cube();
    const b = new Cube();
    for (let x = 0; x < N_TRIOSMALL; x++) {
      for (let y = 0; y < N_TRIOSMALL; y++) {
        urtoul.set(a, x);
        ubtodf.set(b, y);
        let ok = true;
        for (let i = 0; i < 12; i++) {
          if (a.ep[i] !== -1) {
            if (b.ep[i] !== -1) { ok = false; break; }
            b.ep[i] = a.ep[i];
          }
        }
        T.merge[x * N_TRIOSMALL + y] = ok ? urtodf.get(b) : -1;
      }
    }
  }
  const all18 = Array.from({ length: 18 }, (_, m) => m);
  T.sliceTwist = pruningTable(N_SLICE * N_TWIST, all18, (i, m) => {
    const slice = i % N_SLICE;
    const tw = (i / N_SLICE) | 0;
    return T.twist[tw * 18 + m] * N_SLICE + T.slice[slice * 18 + m];
  });
  T.sliceFlip = pruningTable(N_SLICE * N_FLIP, all18, (i, m) => {
    const slice = i % N_SLICE;
    const fl = (i / N_SLICE) | 0;
    return T.flip[fl * 18 + m] * N_SLICE + T.slice[slice * 18 + m];
  });
  T.sliceCorner = pruningTable(N_SLICE * N_URFTODLF * N_PARITY, MOVES2, (i, m) => {
    const parity = i % 2;
    const slice = ((i / 2) | 0) % 24;
    const c = ((i / 2 / 24) | 0);
    return (T.urftodlf[c * 18 + m] * 24 + T.frtobr[slice * 18 + m]) * 2 + PARITY_MOVE[parity][m];
  });
  T.sliceEdge = pruningTable(N_SLICE * N_URTODF * N_PARITY, MOVES2, (i, m) => {
    const parity = i % 2;
    const slice = ((i / 2) | 0) % 24;
    const c = ((i / 2 / 24) | 0);
    return (T.urtodf[c * 18 + m] * 24 + T.frtobr[slice * 18 + m]) * 2 + PARITY_MOVE[parity][m];
  });
  T.ready = true;
  return T;
}

// ---------------------------------------------------------------- the search

// Solve one cube on one axis (the cube as given is already rotated to it).
// Returns { moves, nodes } with the shortest solution found within `budget`
// nodes, or moves null when none fits in `maxLength`.  Deterministic: the
// only budget is the node count.  With `stopAtFirst` the search returns as
// soon as it has any solution (used to guarantee a solution exists before
// the improvement passes spend the budget looking for shorter ones).
function solveAxis(cube, budget, maxLength = 22, stopAtFirst = false) {
  const flip0 = flip.get(cube);
  const twist0 = twist.get(cube);
  const frtobr0 = frtobr.get(cube);
  const slice0 = (frtobr0 / 24) | 0;
  const parity0 = cornerParity(cube);
  const urftodlf0 = urftodlf.get(cube);
  const urtoul0 = urtoul.get(cube);
  const ubtodf0 = ubtodf.get(cube);

  const path = new Int8Array(64);
  let best = null;
  let bestLen = maxLength + 1;
  let spent = 0;
  let stop = false;

  const dist1 = (fl, tw, sl) => {
    const a = T.sliceFlip[N_SLICE * fl + sl];
    const b = T.sliceTwist[N_SLICE * tw + sl];
    return a > b ? a : b;
  };
  const dist2 = (urtodfV, urftodlfV, fr, par) => {
    const a = T.sliceEdge[(24 * urtodfV + fr) * 2 + par];
    const b = T.sliceCorner[(24 * urftodlfV + fr) * 2 + par];
    return a > b ? a : b;
  };

  function phase2(depth, togo, urtodfV, urftodlfV, fr, par, last) {
    if (++spent > budget) { stop = true; return false; }
    if (togo === 0) return dist2(urtodfV, urftodlfV, fr, par) === 0;
    if (dist2(urtodfV, urftodlfV, fr, par) > togo) return false;
    const next = NEXT2[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      if (phase2(depth + 1, togo - 1, T.urtodf[urtodfV * 18 + m], T.urftodlf[urftodlfV * 18 + m], T.frtobr[fr * 18 + m], PARITY_MOVE[par][m], (m / 3) | 0)) return true;
      if (stop) return false;
    }
    return false;
  }

  function startPhase2(d1) {
    let urftodlfV = urftodlf0;
    let fr = frtobr0;
    let par = parity0;
    let urtoulV = urtoul0;
    let ubtodfV = ubtodf0;
    for (let i = 0; i < d1; i++) {
      const m = path[i];
      urftodlfV = T.urftodlf[urftodlfV * 18 + m];
      fr = T.frtobr[fr * 18 + m];
      par = PARITY_MOVE[par][m];
      urtoulV = T.urtoul[urtoulV * 18 + m];
      ubtodfV = T.ubtodf[ubtodfV * 18 + m];
    }
    const urtodfV = T.merge[urtoulV * N_TRIOSMALL + ubtodfV];
    if (urtodfV < 0) return;
    const last = d1 === 0 ? 6 : (path[d1 - 1] / 3) | 0;
    const d2min = dist2(urtodfV, urftodlfV, fr, par);
    for (let d2 = d2min; d1 + d2 < bestLen; d2++) {
      if (phase2(d1, d2, urtodfV, urftodlfV, fr, par, last)) {
        best = Array.from(path.subarray(0, d1 + d2));
        bestLen = d1 + d2;
        if (stopAtFirst) stop = true;
        return;
      }
      if (stop) return;
    }
  }

  function phase1(depth, togo, fl, tw, sl, last) {
    if (++spent > budget) { stop = true; return; }
    if (togo === 0) {
      if (dist1(fl, tw, sl) === 0 && (depth === 0 || !IN_MOVES2[path[depth - 1]])) startPhase2(depth);
      return;
    }
    if (dist1(fl, tw, sl) > togo) return;
    const next = NEXT1[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      phase1(depth + 1, togo - 1, T.flip[fl * 18 + m], T.twist[tw * 18 + m], T.slice[sl * 18 + m], (m / 3) | 0);
      if (stop) return;
    }
  }

  for (let d1 = 0; d1 < bestLen && !stop; d1++) phase1(0, d1, flip0, twist0, slice0, 6);
  return { moves: best, nodes: spent };
}

// The six views of a cube: three axes, each on the cube and on its inverse.
// (The inverse of a cube has the same optimal length, but two-phase often
// finds a different length for it, so it is a free second chance.)  Each view
// carries a `convert` that turns a solution of the view back into a solution
// of the original cube: for an inverse view the moves run backwards, each one
// inverted (and un-rotated where the view is rotated).
const AXES = [
  { rot: null },
  { rot: ROT_X },
  { rot: ROT_Z },
];

function variantsOf(cube) {
  const out = [];
  for (const { rot } of AXES) {
    const turned = rot === null ? cube : Cube.fromFacelets(rotateFacelets(cube.toFacelets(), rot));
    const unrot = (m) => (rot === null ? m : unrotateMove(m, rot));
    out.push({ cube: turned, convert: (moves) => moves.map(unrot) });
    const inv = turned.invert();
    out.push({
      cube: inv,
      convert: (moves) => moves.slice().reverse().map((m) => unrot(invertMove(m))),
    });
  }
  return out;
}

// Inverting one move: U <-> U', U2 stays U2.
function invertMove(m) {
  const p = m % 3;
  return ((m / 3) | 0) * 3 + (p === 0 ? 2 : p === 2 ? 0 : 1);
}

// Solve one cube, keeping the shortest solution over all six views.
// `budget` is the total node budget for this cube.  First, guarantee a
// solution: the views are tried in order, each stopping at its first
// solution, until one exists (a 16-18 move scramble always yields one well
// inside the guarantee budget).  Then the rest of the budget is split over
// the six views, each asked only for a solution strictly shorter than the
// best so far.
export function solveCube(cube, budget = 20000000) {
  initTables();
  const views = variantsOf(cube);
  let best = null;
  let bestLen = 23;
  let spent = 0;
  const GUARANTEE = 2000000;
  for (let v = 0; v < views.length && best === null; v++) {
    const r = solveAxis(views[v].cube, GUARANTEE, 22, true);
    spent += r.nodes;
    if (r.moves !== null) {
      bestLen = r.moves.length;
      best = views[v].convert(r.moves);
    }
  }
  const remaining = budget - spent;
  const perView = Math.max(1, (remaining / views.length) | 0);
  for (let v = 0; v < views.length; v++) {
    if (bestLen <= 15) break; // at or under every par: done
    const r = solveAxis(views[v].cube, perView, bestLen - 1);
    spent += r.nodes;
    if (r.moves !== null && r.moves.length < bestLen) {
      bestLen = r.moves.length;
      best = views[v].convert(r.moves);
    }
  }
  return { moves: best, length: best === null ? null : best.length, nodes: spent };
}
