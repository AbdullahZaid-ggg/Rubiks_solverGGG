import {
  CENTER_INDICES,
  CORNER_COLORS,
  CORNER_FACELETS,
  EDGE_COLORS,
  EDGE_FACELETS,
  FACES,
} from './constants';
import type { CubieState, Face, FaceletState, ValidationResult } from './types';

function permutationParity(perm: Uint8Array): number {
  let inversions = 0;
  for (let i = 0; i < perm.length; i++) {
    for (let j = i + 1; j < perm.length; j++) {
      if (perm[i] > perm[j]) inversions++;
    }
  }
  return inversions & 1;
}

/**
 * Convert a 54-char facelet string into a CubieState while checking all Rubik's Cube
 * group solvability invariants:
 *  1. Valid length & alphabet
 *  2. Standard fixed centers (U, R, F, D, L, B)
 *  3. Exactly 9 stickers of each color
 *  4. All 8 physical corner pieces present exactly once
 *  5. All 12 physical edge pieces present exactly once
 *  6. Corner twist invariant: sum(co) ≡ 0 (mod 3)
 *  7. Edge flip invariant: sum(eo) ≡ 0 (mod 2)
 *  8. Permutation parity invariant: parity(cp) === parity(ep)
 */
export function validateAndParseFacelets(state: FaceletState): ValidationResult {
  const errors: string[] = [];

  if (state.length !== 54) {
    return { valid: false, errors: [`Expected 54 facelets, got ${state.length}.`] };
  }

  const counts: Record<Face, number> = { U: 0, R: 0, F: 0, D: 0, L: 0, B: 0 };
  for (let i = 0; i < 54; i++) {
    const ch = state[i] as Face;
    if (!(ch in counts)) {
      return { valid: false, errors: [`Invalid color "${state[i]}" at index ${i}.`] };
    }
    counts[ch]++;
  }

  for (const face of FACES) {
    if (state[CENTER_INDICES[face]] !== face) {
      errors.push(`Center of ${face} face must be ${face} (found ${state[CENTER_INDICES[face]]}).`);
    }
  }

  const badCounts = FACES.filter((f) => counts[f] !== 9).map((f) => `${f}:${counts[f]}`);
  if (badCounts.length > 0) {
    errors.push(`Each color must appear exactly 9 times (${badCounts.join(', ')}).`);
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  const cp = new Uint8Array(8);
  const co = new Uint8Array(8);
  const seenCorners = new Uint8Array(8);

  for (let c = 0; c < 8; c++) {
    const f0 = state[CORNER_FACELETS[c][0]] as Face;
    const f1 = state[CORNER_FACELETS[c][1]] as Face;
    const f2 = state[CORNER_FACELETS[c][2]] as Face;
    const colors = [f0, f1, f2];

    let ori = -1;
    for (let k = 0; k < 3; k++) {
      if (colors[k] === 'U' || colors[k] === 'D') {
        ori = k;
        break;
      }
    }

    if (ori === -1) {
      errors.push(`Corner slot #${c + 1} (${f0}${f1}${f2}) is missing a U/D sticker.`);
      continue;
    }

    const col0 = colors[ori];
    const col1 = colors[(ori + 1) % 3];
    const col2 = colors[(ori + 2) % 3];

    let matched = -1;
    for (let piece = 0; piece < 8; piece++) {
      const target = CORNER_COLORS[piece];
      if (target[0] === col0 && target[1] === col1 && target[2] === col2) {
        matched = piece;
        break;
      }
    }

    if (matched === -1) {
      errors.push(`Corner slot #${c + 1} (${f0}${f1}${f2}) is an impossible corner sticker combination.`);
      continue;
    }

    if (seenCorners[matched]) {
      errors.push(`Duplicate corner piece (${CORNER_COLORS[matched].join('')}).`);
      continue;
    }

    seenCorners[matched] = 1;
    cp[c] = matched;
    co[c] = ori;
  }

  const ep = new Uint8Array(12);
  const eo = new Uint8Array(12);
  const seenEdges = new Uint8Array(12);

  for (let e = 0; e < 12; e++) {
    const f0 = state[EDGE_FACELETS[e][0]] as Face;
    const f1 = state[EDGE_FACELETS[e][1]] as Face;

    let matched = -1;
    let ori = 0;

    for (let piece = 0; piece < 12; piece++) {
      const target = EDGE_COLORS[piece];
      if (target[0] === f0 && target[1] === f1) {
        matched = piece;
        ori = 0;
        break;
      }
      if (target[0] === f1 && target[1] === f0) {
        matched = piece;
        ori = 1;
        break;
      }
    }

    if (matched === -1) {
      errors.push(`Edge slot #${e + 1} (${f0}${f1}) is an impossible edge sticker combination.`);
      continue;
    }

    if (seenEdges[matched]) {
      errors.push(`Duplicate edge piece (${EDGE_COLORS[matched].join('')}).`);
      continue;
    }

    seenEdges[matched] = 1;
    ep[e] = matched;
    eo[e] = ori;
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  // Group-theoretic solvability parity checks
  let coSum = 0;
  for (let i = 0; i < 8; i++) coSum += co[i];
  if (coSum % 3 !== 0) {
    errors.push('Unsolvable corner twist parity: sum of corner orientations must be divisible by 3.');
  }

  let eoSum = 0;
  for (let i = 0; i < 12; i++) eoSum += eo[i];
  if ((eoSum & 1) !== 0) {
    errors.push('Unsolvable edge flip parity: an even number of edges must be flipped.');
  }

  const cParity = permutationParity(cp);
  const eParity = permutationParity(ep);
  if (cParity !== eParity) {
    errors.push('Unsolvable permutation parity: corner and edge swap parities must match.');
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  const cubie: CubieState = { cp, co, ep, eo };
  return { valid: true, errors: [], cubie };
}

export function faceletsToCubie(state: FaceletState): CubieState {
  const res = validateAndParseFacelets(state);
  if (!res.valid || !res.cubie) {
    throw new Error(res.errors[0] ?? 'Invalid cube facelet state');
  }
  return res.cubie;
}
