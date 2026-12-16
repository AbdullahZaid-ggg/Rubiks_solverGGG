import { describe, expect, it } from 'vitest';
import {
  ALL_ALGS,
  F2L_ALGS,
  OLL_ALGS,
  PLL_ALGS,
  COLL_ALGS,
  ZBLL_ALGS,
  algToPlayableMoves,
  analyzeAlgorithm,
} from '../../algs';
import { PUZZLES, generatePuzzleScramble } from '../puzzles';
import {
  analyzeSpeedcubePerformance,
  computeSessionStats,
  computeWcaAverage,
  type SolveRecord,
} from '../stats';

describe('Speedcubing Academy, Multi-Puzzle Scrambles & csTimer Stats', () => {
  it('contains complete F2L (41), OLL (57), PLL (21), plus COLL and ZBLL sets', () => {
    expect(F2L_ALGS.length).toBe(41);
    expect(OLL_ALGS.length).toBe(57);
    expect(PLL_ALGS.length).toBe(21);
    expect(COLL_ALGS.length).toBeGreaterThanOrEqual(20);
    expect(ZBLL_ALGS.length).toBeGreaterThanOrEqual(10);

    for (const alg of ALL_ALGS) {
      const analysis = analyzeAlgorithm(alg.alg);
      expect(analysis.htmCount).toBeGreaterThan(0);
      expect(algToPlayableMoves(alg.alg).length).toBeGreaterThan(0);
    }
  });

  it('generates valid scrambles for all supported WCA puzzles', () => {
    for (const p of PUZZLES) {
      const scr = generatePuzzleScramble(p.id);
      expect(scr.trim().length).toBeGreaterThan(10);
    }
  });

  it('computes WCA trimmed ao5, mo3, DNF handling, and CFOP bottleneck diagnosis accurately', () => {
    // Trimmed ao5 of [10000, 12000, 11000, 15000, 13000] drops 10000 and 15000 -> mean(11000, 12000, 13000) = 12000
    expect(computeWcaAverage([10000, 12000, 11000, 15000, 13000], 5)).toBe(12000);
    // One DNF in ao5 is dropped as worst; two DNFs make ao5 = DNF (-1)
    expect(computeWcaAverage([10000, 12000, 11000, -1, 13000], 5)).toBe(12000);
    expect(computeWcaAverage([10000, -1, 11000, -1, 13000], 5)).toBe(-1);

    const mockSolves: SolveRecord[] = [
      {
        id: '1',
        timeMs: 14000,
        penalty: 'OK',
        scramble: "R U R' U'",
        puzzle: '3x3',
        timestamp: Date.now(),
        source: 'keyboard',
        splits: { crossMs: 3200, f2lMs: 6500, ollMs: 2000, pllMs: 2300 },
      },
      {
        id: '2',
        timeMs: 15000,
        penalty: 'OK',
        scramble: "F R U R' U' F'",
        puzzle: '3x3',
        timestamp: Date.now(),
        source: 'stackmat',
        splits: { crossMs: 3500, f2lMs: 7000, ollMs: 2100, pllMs: 2400 },
      },
    ];

    const stats = computeSessionStats(mockSolves);
    expect(stats.bestSingle).toBe(14000);
    expect(stats.sessionMean).toBe(14500);

    const diag = analyzeSpeedcubePerformance(mockSolves);
    expect(diag).not.toBeNull();
    // Cross is ~23% vs ideal 12%, so Cross must be diagnosed as weakest phase!
    expect(diag!.weakestPhase).toBe('Cross');
  });
});
