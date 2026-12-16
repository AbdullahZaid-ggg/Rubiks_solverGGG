import { describe, expect, it } from 'vitest';
import {
  ALL_MOVES,
  SOLVED_FACELETS,
  applyMove,
  applyMoveToCubie,
  applyMoves,
  createSolvedCubie,
  cubieToFacelets,
  faceletsToCubie,
  generateRandomScramble,
  invertMove,
  invertMoves,
  isSolved,
  parseMoveSequence,
  validateAndParseFacelets,
} from '../index';
import { solveBidirectionalBfs, solveCubeSync, solveKociemba } from '../../solver';

describe('Rubik Cube Core Engine', () => {
  it('cubie-to-facelet and facelet-to-cubie are exact inverses across all 18 moves', () => {
    for (const move of ALL_MOVES) {
      const fNext = applyMove(SOLVED_FACELETS, move);
      const cNext = applyMoveToCubie(createSolvedCubie(), move);
      expect(cubieToFacelets(cNext)).toBe(fNext);

      const roundTrip = faceletsToCubie(fNext);
      expect(Array.from(roundTrip.cp)).toEqual(Array.from(cNext.cp));
      expect(Array.from(roundTrip.co)).toEqual(Array.from(cNext.co));
      expect(Array.from(roundTrip.ep)).toEqual(Array.from(cNext.ep));
      expect(Array.from(roundTrip.eo)).toEqual(Array.from(cNext.eo));
    }
  });

  it('every move composed with its inverse yields identity, and quarter turns have order 4', () => {
    for (const move of ALL_MOVES) {
      const s1 = applyMove(SOLVED_FACELETS, move);
      expect(s1).not.toBe(SOLVED_FACELETS);
      expect(applyMove(s1, invertMove(move))).toBe(SOLVED_FACELETS);
    }

    for (const basic of ['U', 'R', 'F', 'D', 'L', 'B'] as const) {
      const s4 = applyMoves(SOLVED_FACELETS, [basic, basic, basic, basic]);
      expect(s4).toBe(SOLVED_FACELETS);
      const s2 = applyMoves(SOLVED_FACELETS, [basic, basic]);
      expect(s2).toBe(applyMove(SOLVED_FACELETS, `${basic}2` as typeof ALL_MOVES[number]));
    }
  });

  it('respects classical Rubik group orders: (R U R\' U\')^6 = I and (R U)^105 = I', () => {
    const sexy = parseMoveSequence("R U R' U'").moves;
    let cur = SOLVED_FACELETS;
    for (let i = 0; i < 6; i++) {
      cur = applyMoves(cur, sexy);
      if (i < 5) expect(cur).not.toBe(SOLVED_FACELETS);
    }
    expect(cur).toBe(SOLVED_FACELETS);

    const ru = parseMoveSequence('R U').moves;
    cur = SOLVED_FACELETS;
    for (let i = 0; i < 105; i++) {
      cur = applyMoves(cur, ru);
    }
    expect(cur).toBe(SOLVED_FACELETS);
  });

  it('validates solvability invariants (twist, flip, permutation parity)', () => {
    expect(validateAndParseFacelets(SOLVED_FACELETS).valid).toBe(true);

    // Twist single corner URF: swap U8(8), R0(9), F2(20)
    const twisted = SOLVED_FACELETS.split('');
    [twisted[8], twisted[9], twisted[20]] = [twisted[9], twisted[20], twisted[8]];
    const twistRes = validateAndParseFacelets(twisted.join(''));
    expect(twistRes.valid).toBe(false);
    expect(twistRes.errors[0]).toMatch(/corner twist/i);

    // Flip single edge UF: swap U7(7) and F1(19)
    const flipped = SOLVED_FACELETS.split('');
    [flipped[7], flipped[19]] = [flipped[19], flipped[7]];
    const flipRes = validateAndParseFacelets(flipped.join(''));
    expect(flipRes.valid).toBe(false);
    expect(flipRes.errors[0]).toMatch(/edge flip/i);

    // Swap two edges UF and UR (odd permutation parity)
    const swapped = SOLVED_FACELETS.split('');
    [swapped[7], swapped[5]] = [swapped[5], swapped[7]];
    [swapped[19], swapped[10]] = [swapped[10], swapped[19]];
    const swapRes = validateAndParseFacelets(swapped.join(''));
    expect(swapRes.valid).toBe(false);
    expect(swapRes.errors[0]).toMatch(/permutation parity/i);
  });
});

describe('Modular Solver Engine', () => {
  it('Bidirectional BFS finds exact optimal shortest path up to depth 6', () => {
    const scramble = parseMoveSequence("R U R' U' F2").moves;
    const scrambled = applyMoves(SOLVED_FACELETS, scramble);

    const res = solveBidirectionalBfs(scrambled, 6);
    expect(res.solved).toBe(true);
    expect(res.optimal).toBe(true);
    expect(res.moves.length).toBeLessThanOrEqual(5);
    expect(isSolved(applyMoves(scrambled, res.moves))).toBe(true);
    expect(res.states[0]).toBe(scrambled);
    expect(res.states[res.states.length - 1]).toBe(SOLVED_FACELETS);
  });

  it('Kociemba Two-Phase solves T-Perm, Checkerboard, and Superflip cleanly', () => {
    const checker = applyMoves(SOLVED_FACELETS, parseMoveSequence('R2 L2 U2 D2 F2 B2').moves);
    const checkerRes = solveKociemba(checker, 20);
    expect(checkerRes.solved).toBe(true);
    expect(checkerRes.moves.length).toBe(6);
    expect(isSolved(applyMoves(checker, checkerRes.moves))).toBe(true);

    const tperm = applyMoves(
      SOLVED_FACELETS,
      parseMoveSequence("R U R' U' R' F R2 U' R' U' R U R' F'").moves
    );
    const tpermRes = solveKociemba(tperm, 20);
    expect(tpermRes.solved).toBe(true);
    expect(tpermRes.moves.length).toBeLessThanOrEqual(20);
    expect(isSolved(applyMoves(tperm, tpermRes.moves))).toBe(true);

    const superflip = applyMoves(
      SOLVED_FACELETS,
      parseMoveSequence("U R2 F B R B2 R U2 L B2 R U' D' R2 F R' L B2 U2 F2").moves
    );
    const sfRes = solveKociemba(superflip, 20, 800);
    expect(sfRes.solved).toBe(true);
    expect(sfRes.moves.length).toBeLessThanOrEqual(22);
    expect(isSolved(applyMoves(superflip, sfRes.moves))).toBe(true);
  });

  it('Auto solver solves random 18-move scrambles reliably within <= 21 moves', () => {
    for (let i = 0; i < 3; i++) {
      const scramble = generateRandomScramble(18);
      const state = applyMoves(SOLVED_FACELETS, scramble);
      const res = solveCubeSync(state, { strategy: 'auto', targetLength: 20 });
      expect(res.solved).toBe(true);
      expect(res.moves.length).toBeLessThanOrEqual(21);
      expect(isSolved(applyMoves(state, res.moves))).toBe(true);
      // Verify inverse restores state
      expect(applyMoves(SOLVED_FACELETS, invertMoves(res.moves))).toBe(state);
    }
  });
});
