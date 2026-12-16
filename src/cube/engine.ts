import {
  ALL_MOVES,
  CORNER_COLORS,
  CORNER_FACELETS,
  EDGE_COLORS,
  EDGE_FACELETS,
  FACES,
  MOVE_META,
  SOLVED_FACELETS,
} from './constants';
import type { CubieState, Face, FaceletState, Move } from './types';

export function createSolvedCubie(): CubieState {
  return {
    cp: new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7]),
    co: new Uint8Array(8),
    ep: new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]),
    eo: new Uint8Array(12),
  };
}

export function cloneCubie(c: CubieState): CubieState {
  return {
    cp: new Uint8Array(c.cp),
    co: new Uint8Array(c.co),
    ep: new Uint8Array(c.ep),
    eo: new Uint8Array(c.eo),
  };
}

/**
 * Multiply cubie state A by move/state B: result = A * B.
 */
export function multiplyCubies(a: CubieState, b: CubieState): CubieState {
  const cp = new Uint8Array(8);
  const co = new Uint8Array(8);
  const ep = new Uint8Array(12);
  const eo = new Uint8Array(12);

  for (let i = 0; i < 8; i++) {
    const src = b.cp[i];
    cp[i] = a.cp[src];
    co[i] = (a.co[src] + b.co[i]) % 3;
  }

  for (let i = 0; i < 12; i++) {
    const src = b.ep[i];
    ep[i] = a.ep[src];
    eo[i] = (a.eo[src] + b.eo[i]) & 1;
  }

  return { cp, co, ep, eo };
}

// 6 Basic clockwise quarter-turn cubie permutations (U, R, F, D, L, B)
const BASIC_MOVE_CUBIES: Record<Face, CubieState> = {
  U: {
    cp: new Uint8Array([3, 0, 1, 2, 4, 5, 6, 7]),
    co: new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0]),
    ep: new Uint8Array([3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11]),
    eo: new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
  },
  R: {
    cp: new Uint8Array([4, 1, 2, 0, 7, 5, 6, 3]),
    co: new Uint8Array([2, 0, 0, 1, 1, 0, 0, 2]),
    ep: new Uint8Array([8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0]),
    eo: new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
  },
  F: {
    cp: new Uint8Array([1, 5, 2, 3, 0, 4, 6, 7]),
    co: new Uint8Array([1, 2, 0, 0, 2, 1, 0, 0]),
    ep: new Uint8Array([0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11]),
    eo: new Uint8Array([0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0]),
  },
  D: {
    cp: new Uint8Array([0, 1, 2, 3, 5, 6, 7, 4]),
    co: new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0]),
    ep: new Uint8Array([0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11]),
    eo: new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
  },
  L: {
    cp: new Uint8Array([0, 2, 6, 3, 4, 1, 5, 7]),
    co: new Uint8Array([0, 1, 2, 0, 0, 2, 1, 0]),
    ep: new Uint8Array([0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11]),
    eo: new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
  },
  B: {
    cp: new Uint8Array([0, 1, 3, 7, 4, 5, 2, 6]),
    co: new Uint8Array([0, 0, 1, 2, 0, 0, 2, 1]),
    ep: new Uint8Array([0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7]),
    eo: new Uint8Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1]),
  },
};

// Precomputed 18 HTM cubie moves (indexed both by Move and 0..17 matching ALL_MOVES)
export const MOVE_CUBIES: Record<Move, CubieState> = {} as Record<Move, CubieState>;
export const MOVE_CUBIES_LIST: CubieState[] = [];

for (const face of FACES) {
  const m1 = BASIC_MOVE_CUBIES[face];
  const m2 = multiplyCubies(m1, m1);
  const m3 = multiplyCubies(m2, m1);
  MOVE_CUBIES[face as Move] = m1;
  MOVE_CUBIES[`${face}2` as Move] = m2;
  MOVE_CUBIES[`${face}'` as Move] = m3;
}

for (const m of ALL_MOVES) {
  MOVE_CUBIES_LIST.push(MOVE_CUBIES[m]);
}

/**
 * Convert a CubieState into its canonical 54-char URFDLB FaceletState.
 */
export function cubieToFacelets(cubie: CubieState): FaceletState {
  const f = new Array<string>(54);
  // Centers are invariant
  f[4] = 'U';
  f[13] = 'R';
  f[22] = 'F';
  f[31] = 'D';
  f[40] = 'L';
  f[49] = 'B';

  for (let c = 0; c < 8; c++) {
    const piece = cubie.cp[c];
    const ori = cubie.co[c];
    for (let k = 0; k < 3; k++) {
      f[CORNER_FACELETS[c][(k + ori) % 3]] = CORNER_COLORS[piece][k];
    }
  }

  for (let e = 0; e < 12; e++) {
    const piece = cubie.ep[e];
    const ori = cubie.eo[e];
    for (let k = 0; k < 2; k++) {
      f[EDGE_FACELETS[e][(k + ori) & 1]] = EDGE_COLORS[piece][k];
    }
  }

  return f.join('');
}

/**
 * Precompute exact 54-element facelet index permutation for all 18 HTM moves.
 * `perm[dst] = src`, meaning newFacelets[dst] = oldFacelets[perm[dst]].
 * Derived directly from cubie algebra so facelet and cubie engines are guaranteed 100% isomorphic!
 */
function buildFaceletPermutation(move: Move): Uint8Array {
  // Label each of the 54 stickers uniquely by running cubie move on piece stickers
  const perm = new Uint8Array(54);
  for (let i = 0; i < 54; i++) perm[i] = i;

  const mc = MOVE_CUBIES[move];

  for (let c = 0; c < 8; c++) {
    const srcCorner = mc.cp[c];
    const ori = mc.co[c];
    for (let k = 0; k < 3; k++) {
      const dstIdx = CORNER_FACELETS[c][(k + ori) % 3];
      const srcIdx = CORNER_FACELETS[srcCorner][k];
      perm[dstIdx] = srcIdx;
    }
  }

  for (let e = 0; e < 12; e++) {
    const srcEdge = mc.ep[e];
    const ori = mc.eo[e];
    for (let k = 0; k < 2; k++) {
      const dstIdx = EDGE_FACELETS[e][(k + ori) & 1];
      const srcIdx = EDGE_FACELETS[srcEdge][k];
      perm[dstIdx] = srcIdx;
    }
  }

  return perm;
}

export const FACELET_MOVE_PERMS: Record<Move, Uint8Array> = {} as Record<Move, Uint8Array>;
for (const m of ALL_MOVES) {
  FACELET_MOVE_PERMS[m] = buildFaceletPermutation(m);
}

/**
 * Fast O(54) application of any HTM move to a 54-char facelet state.
 */
export function applyMove(state: FaceletState, move: Move): FaceletState {
  const perm = FACELET_MOVE_PERMS[move];
  let out = '';
  for (let i = 0; i < 54; i++) {
    out += state[perm[i]];
  }
  return out;
}

/**
 * Apply a sequence of moves to a facelet state.
 */
export function applyMoves(state: FaceletState, moves: readonly Move[]): FaceletState {
  let current = state;
  for (let i = 0; i < moves.length; i++) {
    current = applyMove(current, moves[i]);
  }
  return current;
}

/**
 * Apply a move directly to a CubieState.
 */
export function applyMoveToCubie(state: CubieState, move: Move): CubieState {
  return multiplyCubies(state, MOVE_CUBIES[move]);
}

export function invertMove(move: Move): Move {
  return MOVE_META[move].inverse;
}

export function invertMoves(moves: readonly Move[]): Move[] {
  const res: Move[] = [];
  for (let i = moves.length - 1; i >= 0; i--) {
    res.push(invertMove(moves[i]));
  }
  return res;
}

export function isSolved(state: FaceletState): boolean {
  return state === SOLVED_FACELETS;
}

/**
 * Parse a standard WCA move sequence string (e.g. "R U R' U' F2").
 * Supports curly apostrophes (’) and extra whitespace.
 */
export function parseMoveSequence(input: string): { moves: Move[]; error?: string } {
  const trimmed = input.trim();
  if (!trimmed) return { moves: [] };

  const normalized = trimmed.replace(/[’`´]/g, "'");
  const tokens = normalized.split(/[\s,]+/).filter(Boolean);
  const moves: Move[] = [];
  const validSet = new Set<string>(ALL_MOVES);

  for (const raw of tokens) {
    const token = raw.toUpperCase();
    if (!validSet.has(token)) {
      return {
        moves: [],
        error: `Invalid move token "${raw}". Use standard WCA notation: U, R, F, D, L, B with optional ' or 2.`,
      };
    }
    moves.push(token as Move);
  }

  return { moves };
}

/**
 * Generate a canonical WCA-style random scramble of given length
 * (avoids consecutive moves on the same face and redundant A-B-A opposite-face triples).
 */
export function generateRandomScramble(length = 12): Move[] {
  const moves: Move[] = [];
  let prevFace = -1;
  let prevPrevFace = -1;

  for (let i = 0; i < length; i++) {
    let faceIdx: number;
    while (true) {
      faceIdx = Math.floor(Math.random() * 6);
      if (faceIdx === prevFace) continue;
      // Opposite faces in URFDLB are (0,3), (1,4), (2,5), i.e., |a - b| === 3
      if (prevFace !== -1 && Math.abs(faceIdx - prevFace) === 3 && faceIdx === prevPrevFace) {
        continue;
      }
      break;
    }
    const power = Math.floor(Math.random() * 3); // 0 -> '', 1 -> '2', 2 -> "'"
    const move = ALL_MOVES[faceIdx * 3 + power];
    moves.push(move);
    prevPrevFace = prevFace;
    prevFace = faceIdx;
  }

  return moves;
}

/**
 * Deterministic short human-readable hash ID for a 54-char cube state.
 */
export function getStateShortId(state: FaceletState): string {
  if (state === SOLVED_FACELETS) return 'SOLVED';
  // FNV-1a 32-bit hash formatted as 6 uppercase hex chars
  let hash = 0x811c9dc5;
  for (let i = 0; i < state.length; i++) {
    hash ^= state.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return '#' + ((hash >>> 0) & 0xffffff).toString(16).toUpperCase().padStart(6, '0');
}

/**
 * Count how many non-center stickers currently match their solved face color (0..48).
 */
export function countSolvedStickers(state: FaceletState): number {
  let count = 0;
  for (let i = 0; i < 54; i++) {
    if (i % 9 === 4) continue;
    if (state[i] === SOLVED_FACELETS[i]) count++;
  }
  return count;
}
