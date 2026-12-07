// Cube model for the Trident solver (original code, written for this entry).
//
// A cube is eight corners and twelve edges (cubies).  Each corner sits in a
// position 0..7 and carries a twist 0..2; each edge sits in a position 0..11
// and carries a flip 0..1.  Positions are named after the solved cube:
//
//   corners: 0 URF, 1 UFL, 2 ULB, 3 UBR, 4 DFR, 5 DLF, 6 DBL, 7 DRB
//   edges:   0 UR, 1 UF, 2 UL, 3 UB, 4 DR, 5 DF, 6 DL, 7 DB,
//            8 FR, 9 FL, 10 BL, 11 BR
//
// A facelet string is Kociemba's: 54 letters, faces in the order U R F D L B,
// nine facelets each, read row by row as the face is seen from outside with U
// up for R, F, L and B, F at the bottom of U's picture and F at the top of D's.
// The solved cube is UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB.
//
// A move is a number m = face*3 + power, faces in U R F D L B order, power 0 a
// clockwise quarter turn as seen looking at the face, 1 a half turn, 2 a
// counter-clockwise quarter turn.  Each move counts one in the half-turn metric.

export const FACES = 'URFDLB';

// The six quarter turns as cubie permutations.  `cp[i]` is the corner that
// moves into position i, `co[i]` the twist it gains on the way; `ep`/`eo` the
// same for edges.  These six tables *are* the definition of the moves: the
// competition's checker uses the same permutations, so any correct solver
// must agree with them.
const U = { cp: [3, 0, 1, 2, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] };
const R = { cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [2, 0, 0, 1, 1, 0, 0, 2], ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] };
const F = { cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [1, 2, 0, 0, 2, 1, 0, 0], ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] };
const D = { cp: [0, 1, 2, 3, 5, 6, 7, 4], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] };
const L = { cp: [0, 2, 6, 3, 4, 1, 5, 7], co: [0, 1, 2, 0, 0, 2, 1, 0], ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] };
const B = { cp: [0, 1, 3, 7, 4, 5, 2, 6], co: [0, 0, 1, 2, 0, 0, 2, 1], ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] };
export const QUARTER = [U, R, F, D, L, B];

// Facelet positions of each cubie, in the net:
//
//              U1 U2 U3
//              U4 U5 U6
//              U7 U8 U9
//    L1 L2 L3  F1 F2 F3  R1 R2 R3  B1 B2 B3
//    L4 L5 L6  F4 F5 F6  R4 R5 R6  B4 B5 B6
//    L7 L8 L9  F7 F8 F9  R7 R8 R9  B7 B8 B9
//              D1 D2 D3
//              D4 D5 D6
//              D7 D8 D9
const at = (face, n) => 9 * FACES.indexOf(face) + n - 1;
const CORNER_SPOTS = [
  [at('U', 9), at('R', 1), at('F', 3)], [at('U', 7), at('F', 1), at('L', 3)],
  [at('U', 1), at('L', 1), at('B', 3)], [at('U', 3), at('B', 1), at('R', 3)],
  [at('D', 3), at('F', 9), at('R', 7)], [at('D', 1), at('L', 9), at('F', 7)],
  [at('D', 7), at('B', 9), at('L', 7)], [at('D', 9), at('R', 9), at('B', 7)],
];
const EDGE_SPOTS = [
  [at('U', 6), at('R', 2)], [at('U', 8), at('F', 2)], [at('U', 4), at('L', 2)], [at('U', 2), at('B', 2)],
  [at('D', 6), at('R', 8)], [at('D', 2), at('F', 8)], [at('D', 4), at('L', 8)], [at('D', 8), at('B', 8)],
  [at('F', 6), at('R', 4)], [at('F', 4), at('L', 6)], [at('B', 6), at('L', 4)], [at('B', 4), at('R', 6)],
];
const CORNER_NAMES = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_NAMES = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

export class Cube {
  constructor(other) {
    this.cp = other ? other.cp.slice() : [0, 1, 2, 3, 4, 5, 6, 7];
    this.co = other ? other.co.slice() : [0, 0, 0, 0, 0, 0, 0, 0];
    this.ep = other ? other.ep.slice() : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    this.eo = other ? other.eo.slice() : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  }

  clone() { return new Cube(this); }

  // Compose this cube with a quarter turn (or any cubie move): this := this * m.
  multiply(m) {
    const ncp = new Array(8); const nco = new Array(8);
    for (let i = 0; i < 8; i++) { ncp[i] = this.cp[m.cp[i]]; nco[i] = (this.co[m.cp[i]] + m.co[i]) % 3; }
    const nep = new Array(12); const neo = new Array(12);
    for (let i = 0; i < 12; i++) { nep[i] = this.ep[m.ep[i]]; neo[i] = (this.eo[m.ep[i]] + m.eo[i]) % 2; }
    this.cp = ncp; this.co = nco; this.ep = nep; this.eo = neo;
    return this;
  }

  // Apply move number m (face*3 + power).
  turn(m) {
    const q = QUARTER[(m / 3) | 0];
    for (let k = 0; k <= m % 3; k++) this.multiply(q);
    return this;
  }

  apply(moves) { for (const m of moves) this.turn(m); return this; }

  isSolved() {
    for (let i = 0; i < 8; i++) if (this.cp[i] !== i || this.co[i] !== 0) return false;
    for (let i = 0; i < 12; i++) if (this.ep[i] !== i || this.eo[i] !== 0) return false;
    return true;
  }

  // The inverse cube: the moves that undo this one, as a state.
  invert() {
    const inv = new Cube();
    for (let i = 0; i < 8; i++) { inv.cp[this.cp[i]] = i; inv.co[this.cp[i]] = (3 - this.co[i]) % 3; }
    for (let i = 0; i < 12; i++) { inv.ep[this.ep[i]] = i; inv.eo[this.ep[i]] = this.eo[i]; }
    return inv;
  }

  toFacelets() {
    const out = new Array(54);
    for (let i = 0; i < 6; i++) out[9 * i + 4] = FACES[i];
    for (let i = 0; i < 8; i++) for (let n = 0; n < 3; n++) out[CORNER_SPOTS[i][(n + this.co[i]) % 3]] = CORNER_NAMES[this.cp[i]][n];
    for (let i = 0; i < 12; i++) for (let n = 0; n < 2; n++) out[EDGE_SPOTS[i][(n + this.eo[i]) % 2]] = EDGE_NAMES[this.ep[i]][n];
    return out.join('');
  }

  static fromFacelets(s) {
    if (typeof s !== 'string' || !/^[URFDLB]{54}$/.test(s)) return null;
    for (let i = 0; i < 6; i++) if (s[9 * i + 4] !== FACES[i]) return null;
    const c = new Cube();
    const seenC = new Set();
    for (let i = 0; i < 8; i++) {
      let ori = 0;
      while (ori < 3 && s[CORNER_SPOTS[i][ori]] !== 'U' && s[CORNER_SPOTS[i][ori]] !== 'D') ori++;
      if (ori === 3) return null;
      const col1 = s[CORNER_SPOTS[i][(ori + 1) % 3]];
      const col2 = s[CORNER_SPOTS[i][(ori + 2) % 3]];
      const j = CORNER_NAMES.findIndex((cc) => cc[0] === s[CORNER_SPOTS[i][ori]] && cc[1] === col1 && cc[2] === col2);
      if (j < 0 || seenC.has(j)) return null;
      seenC.add(j);
      c.cp[i] = j; c.co[i] = ori;
    }
    const seenE = new Set();
    for (let i = 0; i < 12; i++) {
      const a = s[EDGE_SPOTS[i][0]]; const b = s[EDGE_SPOTS[i][1]];
      let j = EDGE_NAMES.findIndex((ec) => ec[0] === a && ec[1] === b);
      let o = 0;
      if (j < 0) { j = EDGE_NAMES.findIndex((ec) => ec[0] === b && ec[1] === a); o = 1; }
      if (j < 0 || seenE.has(j)) return null;
      seenE.add(j);
      c.ep[i] = j; c.eo[i] = o;
    }
    if (c.toFacelets() !== s) return null;
    return c;
  }
}

export const moveName = (m) => FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];

export function parseMoves(text) {
  const out = [];
  for (const tok of text.split(/\s+/)) {
    if (tok === '') continue;
    const m = /^([URFDLB])([2']?)$/.exec(tok);
    if (m === null) return null;
    out.push(FACES.indexOf(m[1]) * 3 + (m[2] === '' ? 0 : m[2] === '2' ? 1 : 2));
  }
  return out;
}

// Whole-cube rotations, as facelet-position permutations plus a colour rename.
// A rotation acts on a facelet string in two steps: permute the positions (a
// sticker moves to the rotated position) and rename the colours by the same
// face map (so the centres land on their own faces again and the solved state
// maps to itself).  newString[i] = colormap[oldString[perm[i]]].
// The tables were computed from the 3-D geometry of the net (tools/rotations.mjs
// in dev) and verified by round-trip tests.
//   ROT_X: tips the cube so U -> F, F -> D, D -> B, B -> U (R, L stay put).
//   ROT_Z: tips the cube so U -> R, R -> D, D -> L, L -> U (F, B stay put).
// Each is paired with `back`: a move on face f of the rotated cube is a move
// on face back[f] of the original cube (conjugate by the inverse rotation).
export const ROT_X = {
  perm: [53, 52, 51, 50, 49, 48, 47, 46, 45, 11, 14, 17, 10, 13, 16, 9, 12, 15, 0, 1, 2, 3, 4, 5, 6, 7, 8, 18, 19, 20, 21, 22, 23, 24, 25, 26, 42, 39, 36, 43, 40, 37, 44, 41, 38, 35, 34, 33, 32, 31, 30, 29, 28, 27],
  colormap: [2, 1, 3, 5, 4, 0],
  back: [5, 1, 0, 2, 4, 3],
};
export const ROT_Z = {
  perm: [42, 39, 36, 43, 40, 37, 44, 41, 38, 6, 3, 0, 7, 4, 1, 8, 5, 2, 24, 21, 18, 25, 22, 19, 26, 23, 20, 15, 12, 9, 16, 13, 10, 17, 14, 11, 33, 30, 27, 34, 31, 28, 35, 32, 29, 47, 50, 53, 46, 49, 52, 45, 48, 51],
  colormap: [1, 3, 2, 4, 0, 5],
  back: [4, 0, 2, 1, 3, 5],
};

// Rotate a facelet string by a rotation table (positions + colour rename).
export function rotateFacelets(s, rot) {
  const out = new Array(54);
  for (let i = 0; i < 54; i++) out[i] = FACES[rot.colormap[FACES.indexOf(s[rot.perm[i]])]]; 
  return out.join('');
}

// Map a move of the rotated cube back to a move of the original cube.
export function unrotateMove(m, rot) {
  return rot.back[(m / 3) | 0] * 3 + (m % 3);
}
