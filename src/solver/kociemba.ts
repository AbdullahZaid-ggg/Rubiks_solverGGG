import {
  ALL_MOVES,
  MOVE_CUBIES_LIST,
  applyMove,
  cloneCubie,
  createSolvedCubie,
  faceletsToCubie,
  isSolved,
  multiplyCubies,
  type CubieState,
  type FaceletState,
  type Move,
} from '../cube';
import type { SolveResult } from './types';

// Phase 1 coordinate cardinalities
const N_TWIST = 2187;   // 3^7
const N_FLIP = 2048;    // 2^11
const N_SLICE = 495;    // C(12, 4)

// Phase 2 coordinate cardinalities
const N_CP = 40320;     // 8!
const N_UDEP = 40320;   // 8!
const N_SLICEP = 24;    // 4!

// Phase 2 allowed move indices in ALL_MOVES:
// U(0), U2(1), U'(2), R2(4), F2(7), D(9), D2(10), D'(11), L2(13), B2(16)
const P2_MOVE_INDICES = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16] as const;
const N_P2_MOVES = P2_MOVE_INDICES.length;
const P2_MOVE_FACES = P2_MOVE_INDICES.map((m) => (m / 3) | 0);

// Precomputed binomial coefficients C(n, k) for n <= 12, k <= 4
const BINOM: number[][] = Array.from({ length: 13 }, () => Array(5).fill(0));
for (let n = 0; n <= 12; n++) {
  BINOM[n][0] = 1;
  for (let k = 1; k <= Math.min(n, 4); k++) {
    BINOM[n][k] = BINOM[n - 1][k - 1] + BINOM[n - 1][k];
  }
}

const FACTORIAL = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];

// --- Coordinate Encoders & Decoders ---

function getTwist(c: CubieState): number {
  let ret = 0;
  for (let i = 0; i < 7; i++) {
    ret = ret * 3 + c.co[i];
  }
  return ret;
}

function setTwist(c: CubieState, twist: number): void {
  let sum = 0;
  let t = twist;
  for (let i = 6; i >= 0; i--) {
    const val = t % 3;
    c.co[i] = val;
    sum += val;
    t = (t / 3) | 0;
  }
  c.co[7] = (3 - (sum % 3)) % 3;
}

function getFlip(c: CubieState): number {
  let ret = 0;
  for (let i = 0; i < 11; i++) {
    ret = (ret << 1) | c.eo[i];
  }
  return ret;
}

function setFlip(c: CubieState, flip: number): void {
  let parity = 0;
  let f = flip;
  for (let i = 10; i >= 0; i--) {
    const bit = f & 1;
    c.eo[i] = bit;
    parity ^= bit;
    f >>= 1;
  }
  c.eo[11] = parity;
}

/**
 * Combinatorial index (0..494) of which 4 slots hold the UD-slice edges (8..11).
 * Solved state {8,9,10,11} maps to 0.
 */
function getUdSlice(c: CubieState): number {
  let sum = 0;
  let k = 1;
  for (let j = 0; j < 12; j++) {
    if (c.ep[j] >= 8) {
      sum += BINOM[j][k];
      k++;
    }
  }
  return 494 - sum;
}

function setUdSlice(c: CubieState, idx: number): void {
  let r = 494 - idx;
  let k = 4;
  let sliceEdge = 11;
  let otherEdge = 7;

  for (let j = 11; j >= 0; j--) {
    if (k > 0 && r >= BINOM[j][k]) {
      r -= BINOM[j][k];
      k--;
      c.ep[j] = sliceEdge--;
    } else {
      c.ep[j] = otherEdge--;
    }
  }
}

function encodePerm(arr: Uint8Array, offset: number, len: number, baseVal: number): number {
  let idx = 0;
  for (let i = 0; i < len - 1; i++) {
    const vi = arr[offset + i] - baseVal;
    let smaller = 0;
    for (let j = i + 1; j < len; j++) {
      if (arr[offset + j] - baseVal < vi) smaller++;
    }
    idx += smaller * FACTORIAL[len - 1 - i];
  }
  return idx;
}

function decodePerm(arr: Uint8Array, offset: number, len: number, baseVal: number, idx: number): void {
  const pool: number[] = [];
  for (let i = 0; i < len; i++) pool.push(i);

  let rem = idx;
  for (let i = 0; i < len; i++) {
    const fact = FACTORIAL[len - 1 - i];
    const q = (rem / fact) | 0;
    rem = rem % fact;
    arr[offset + i] = pool[q] + baseVal;
    pool.splice(q, 1);
  }
}

function getCp(c: CubieState): number {
  return encodePerm(c.cp, 0, 8, 0);
}

function setCp(c: CubieState, idx: number): void {
  decodePerm(c.cp, 0, 8, 0, idx);
}

function getUdEp(c: CubieState): number {
  return encodePerm(c.ep, 0, 8, 0);
}

function setUdEp(c: CubieState, idx: number): void {
  decodePerm(c.ep, 0, 8, 0, idx);
}

function getSliceEp(c: CubieState): number {
  return encodePerm(c.ep, 8, 4, 8);
}

function setSliceEp(c: CubieState, idx: number): void {
  decodePerm(c.ep, 8, 4, 8, idx);
}

// --- Lazy-Initialized Move & Pruning Tables ---

interface KociembaTables {
  twistMove: Uint16Array;      // 2187 * 18
  flipMove: Uint16Array;       // 2048 * 18
  sliceMove: Uint16Array;      // 495 * 18
  cpMove: Uint16Array;         // 40320 * 10
  udEpMove: Uint16Array;       // 40320 * 10
  sliceEpMove: Uint8Array;     // 24 * 10

  sliceTwistPrune: Uint8Array; // 495 * 2187
  sliceFlipPrune: Uint8Array;  // 495 * 2048
  sliceCpPrune: Uint8Array;    // 24 * 40320
  sliceUdEpPrune: Uint8Array;  // 24 * 40320
}

let cachedTables: KociembaTables | null = null;

function buildPairPruningTable(
  nA: number,
  nB: number,
  nMoves: number,
  moveA: Uint16Array | Uint8Array,
  moveB: Uint16Array | Uint8Array
): Uint8Array {
  const total = nA * nB;
  const dist = new Uint8Array(total);
  dist.fill(255);
  const queue = new Int32Array(total);

  dist[0] = 0;
  let head = 0;
  let tail = 0;
  queue[tail++] = 0;

  while (head < tail) {
    const state = queue[head++];
    const d = dist[state] + 1;
    const a = (state / nB) | 0;
    const b = state - a * nB;
    const aBase = a * nMoves;
    const bBase = b * nMoves;

    for (let m = 0; m < nMoves; m++) {
      const next = moveA[aBase + m] * nB + moveB[bBase + m];
      if (dist[next] === 255) {
        dist[next] = d;
        queue[tail++] = next;
      }
    }
  }

  return dist;
}

export function initKociembaTables(): KociembaTables {
  if (cachedTables) return cachedTables;

  // 1. Phase 1 move tables
  const twistMove = new Uint16Array(N_TWIST * 18);
  const flipMove = new Uint16Array(N_FLIP * 18);
  const sliceMove = new Uint16Array(N_SLICE * 18);

  const tmp = createSolvedCubie();
  for (let i = 0; i < N_TWIST; i++) {
    setTwist(tmp, i);
    const base = i * 18;
    for (let m = 0; m < 18; m++) {
      const next = multiplyCubies(tmp, MOVE_CUBIES_LIST[m]);
      twistMove[base + m] = getTwist(next);
    }
  }

  const tmpFlip = createSolvedCubie();
  for (let i = 0; i < N_FLIP; i++) {
    setFlip(tmpFlip, i);
    const base = i * 18;
    for (let m = 0; m < 18; m++) {
      const next = multiplyCubies(tmpFlip, MOVE_CUBIES_LIST[m]);
      flipMove[base + m] = getFlip(next);
    }
  }

  const tmpSlice = createSolvedCubie();
  for (let i = 0; i < N_SLICE; i++) {
    setUdSlice(tmpSlice, i);
    const base = i * 18;
    for (let m = 0; m < 18; m++) {
      const next = multiplyCubies(tmpSlice, MOVE_CUBIES_LIST[m]);
      sliceMove[base + m] = getUdSlice(next);
    }
  }

  // 2. Phase 2 move tables (10 moves of G1)
  const cpMove = new Uint16Array(N_CP * N_P2_MOVES);
  const udEpMove = new Uint16Array(N_UDEP * N_P2_MOVES);
  const sliceEpMove = new Uint8Array(N_SLICEP * N_P2_MOVES);

  const p2MoveCubies = P2_MOVE_INDICES.map((idx) => MOVE_CUBIES_LIST[idx]);

  const tmpCp = createSolvedCubie();
  for (let i = 0; i < N_CP; i++) {
    setCp(tmpCp, i);
    const base = i * N_P2_MOVES;
    for (let m = 0; m < N_P2_MOVES; m++) {
      // Corner permutation only depends on cp
      const mc = p2MoveCubies[m];
      const nextCp = new Uint8Array(8);
      for (let k = 0; k < 8; k++) nextCp[k] = tmpCp.cp[mc.cp[k]];
      cpMove[base + m] = encodePerm(nextCp, 0, 8, 0);
    }
  }

  const tmpUdEp = createSolvedCubie();
  for (let i = 0; i < N_UDEP; i++) {
    setUdEp(tmpUdEp, i);
    const base = i * N_P2_MOVES;
    for (let m = 0; m < N_P2_MOVES; m++) {
      const mc = p2MoveCubies[m];
      const nextEp = new Uint8Array(8);
      for (let k = 0; k < 8; k++) nextEp[k] = tmpUdEp.ep[mc.ep[k]];
      udEpMove[base + m] = encodePerm(nextEp, 0, 8, 0);
    }
  }

  const tmpSliceEp = createSolvedCubie();
  for (let i = 0; i < N_SLICEP; i++) {
    setSliceEp(tmpSliceEp, i);
    const base = i * N_P2_MOVES;
    for (let m = 0; m < N_P2_MOVES; m++) {
      const mc = p2MoveCubies[m];
      const nextSlice = new Uint8Array(4);
      for (let k = 0; k < 4; k++) nextSlice[k] = tmpSliceEp.ep[mc.ep[8 + k]];
      sliceEpMove[base + m] = encodePerm(nextSlice, 0, 4, 8);
    }
  }

  // 3. Exact BFS Pruning tables
  const sliceTwistPrune = buildPairPruningTable(N_SLICE, N_TWIST, 18, sliceMove, twistMove);
  const sliceFlipPrune = buildPairPruningTable(N_SLICE, N_FLIP, 18, sliceMove, flipMove);
  const sliceCpPrune = buildPairPruningTable(N_SLICEP, N_CP, N_P2_MOVES, sliceEpMove, cpMove);
  const sliceUdEpPrune = buildPairPruningTable(N_SLICEP, N_UDEP, N_P2_MOVES, sliceEpMove, udEpMove);

  cachedTables = {
    twistMove,
    flipMove,
    sliceMove,
    cpMove,
    udEpMove,
    sliceEpMove,
    sliceTwistPrune,
    sliceFlipPrune,
    sliceCpPrune,
    sliceUdEpPrune,
  };
  return cachedTables;
}

function isSkipFace(lastFace: number, nextFace: number): boolean {
  if (lastFace === -1) return false;
  if (nextFace === lastFace) return true;
  if (lastFace >= 3 && nextFace === lastFace - 3) return true;
  return false;
}

/**
 * Full Kociemba Two-Phase IDA* Solver.
 * Solves any valid Rubik's Cube configuration, typically finding <= 20 moves in < 150ms.
 */
export function solveKociemba(
  startState: FaceletState,
  targetLength = 20,
  refineBudgetMs = 450
): SolveResult {
  const t0 = performance.now();

  if (isSolved(startState)) {
    return {
      solved: true,
      moves: [],
      states: [startState],
      algorithmUsed: 'Kociemba Two-Phase (Already Solved)',
      nodesExplored: 1,
      durationMs: performance.now() - t0,
      optimal: true,
    };
  }

  let startCubie: CubieState;
  try {
    startCubie = faceletsToCubie(startState);
  } catch (err) {
    return {
      solved: false,
      moves: [],
      states: [startState],
      algorithmUsed: 'Kociemba Two-Phase',
      nodesExplored: 0,
      durationMs: performance.now() - t0,
      optimal: false,
      error: err instanceof Error ? err.message : 'Invalid cube state',
    };
  }

  const tables = initKociembaTables();
  const {
    twistMove,
    flipMove,
    sliceMove,
    cpMove,
    udEpMove,
    sliceEpMove,
    sliceTwistPrune,
    sliceFlipPrune,
    sliceCpPrune,
    sliceUdEpPrune,
  } = tables;

  const initTwist = getTwist(startCubie);
  const initFlip = getFlip(startCubie);
  const initSlice = getUdSlice(startCubie);

  const p1Moves = new Int32Array(32);
  const p2Moves = new Int32Array(32);

  const best: { moves: Move[] | null } = { moves: null };
  let maxTotalDepth = 28;
  let nodesExplored = 0;
  let firstFoundAt = -1;
  let stopSearch = false;

  // Phase 2 IDA* search
  const searchPhase2 = (
    cp: number,
    udEp: number,
    sliceEp: number,
    depthLeft: number,
    lastFace: number,
    p2Len: number
  ): boolean => {
    nodesExplored++;

    const h1 = sliceCpPrune[sliceEp * N_CP + cp];
    const h2 = sliceUdEpPrune[sliceEp * N_UDEP + udEp];
    const h = h1 > h2 ? h1 : h2;

    if (h > depthLeft) return false;
    if (depthLeft === 0) {
      return cp === 0 && udEp === 0 && sliceEp === 0;
    }

    const cpBase = cp * N_P2_MOVES;
    const udBase = udEp * N_P2_MOVES;
    const slBase = sliceEp * N_P2_MOVES;

    for (let m = 0; m < N_P2_MOVES; m++) {
      const face = P2_MOVE_FACES[m];
      if (isSkipFace(lastFace, face)) continue;

      p2Moves[p2Len] = P2_MOVE_INDICES[m];
      if (
        searchPhase2(
          cpMove[cpBase + m],
          udEpMove[udBase + m],
          sliceEpMove[slBase + m],
          depthLeft - 1,
          face,
          p2Len + 1
        )
      ) {
        return true;
      }
    }

    return false;
  };

  // Evaluate a G1 candidate reached at the end of Phase 1
  const tryPhase2 = (p1Len: number, lastFace: number): void => {
    // Reconstruct cubie after p1Moves[0..p1Len-1]
    let cur = cloneCubie(startCubie);
    for (let i = 0; i < p1Len; i++) {
      cur = multiplyCubies(cur, MOVE_CUBIES_LIST[p1Moves[i]]);
    }

    const cp = getCp(cur);
    const udEp = getUdEp(cur);
    const sliceEp = getSliceEp(cur);

    const h1 = sliceCpPrune[sliceEp * N_CP + cp];
    const h2 = sliceUdEpPrune[sliceEp * N_UDEP + udEp];
    const minP2 = h1 > h2 ? h1 : h2;

    const maxP2 = maxTotalDepth - 1 - p1Len;
    if (minP2 > maxP2) return;

    for (let d2 = minP2; d2 <= maxP2; d2++) {
      if (searchPhase2(cp, udEp, sliceEp, d2, lastFace, 0)) {
        const candidate: Move[] = [];
        for (let i = 0; i < p1Len; i++) candidate.push(ALL_MOVES[p1Moves[i]]);
        for (let i = 0; i < d2; i++) candidate.push(ALL_MOVES[p2Moves[i]]);

        best.moves = candidate;
        maxTotalDepth = candidate.length;

        if (firstFoundAt === -1) {
          firstFoundAt = performance.now();
        }
        if (candidate.length <= targetLength) {
          stopSearch = true;
        }
        return;
      }
    }
  };

  // Phase 1 IDA* search
  const searchPhase1 = (
    twist: number,
    flip: number,
    slice: number,
    depthLeft: number,
    lastFace: number,
    p1Len: number
  ): void => {
    if (stopSearch) return;
    nodesExplored++;

    if (firstFoundAt !== -1 && (nodesExplored & 4095) === 0) {
      if (performance.now() - firstFoundAt >= refineBudgetMs) {
        stopSearch = true;
        return;
      }
    }

    const h1 = sliceTwistPrune[slice * N_TWIST + twist];
    const h2 = sliceFlipPrune[slice * N_FLIP + flip];
    const h = h1 > h2 ? h1 : h2;

    if (h > depthLeft) return;

    if (depthLeft === 0) {
      if (twist === 0 && flip === 0 && slice === 0) {
        tryPhase2(p1Len, lastFace);
      }
      return;
    }

    // Do not continue Phase 1 past an already-reached G1 state
    if (p1Len > 0 && twist === 0 && flip === 0 && slice === 0) {
      return;
    }

    const tBase = twist * 18;
    const fBase = flip * 18;
    const sBase = slice * 18;

    for (let m = 0; m < 18; m++) {
      const face = (m / 3) | 0;
      if (isSkipFace(lastFace, face)) continue;

      p1Moves[p1Len] = m;
      searchPhase1(
        twistMove[tBase + m],
        flipMove[fBase + m],
        sliceMove[sBase + m],
        depthLeft - 1,
        face,
        p1Len + 1
      );

      if (stopSearch) return;
    }
  };

  const minP1 = Math.max(
    sliceTwistPrune[initSlice * N_TWIST + initTwist],
    sliceFlipPrune[initSlice * N_FLIP + initFlip]
  );

  for (let d1 = minP1; d1 < maxTotalDepth && !stopSearch; d1++) {
    searchPhase1(initTwist, initFlip, initSlice, d1, -1, 0);
  }

  const elapsed = performance.now() - t0;

  const foundMoves = best.moves;
  if (!foundMoves) {
    return {
      solved: false,
      moves: [],
      states: [startState],
      algorithmUsed: 'Kociemba Two-Phase IDA*',
      nodesExplored,
      durationMs: elapsed,
      optimal: false,
      error: 'Could not find a solution within depth limit.',
    };
  }

  const states: FaceletState[] = [startState];
  let curState = startState;
  for (const m of foundMoves) {
    curState = applyMove(curState, m);
    states.push(curState);
  }

  return {
    solved: true,
    moves: foundMoves,
    states,
    algorithmUsed: `Kociemba Two-Phase IDA* (${foundMoves.length} moves)`,
    nodesExplored,
    durationMs: elapsed,
    optimal: foundMoves.length <= 1,
  };
}
