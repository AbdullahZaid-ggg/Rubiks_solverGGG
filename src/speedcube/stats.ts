import type { Move } from '../cube';
import type { PuzzleType } from './puzzles';

export type Penalty = 'OK' | '+2' | 'DNF';
export type InputSource = 'keyboard' | 'stackmat' | 'bluetooth';

export interface CfopSplits {
  crossMs: number;
  f2lMs: number;
  ollMs: number;
  pllMs: number;
}

export interface SolveRecord {
  id: string;
  timeMs: number;
  penalty: Penalty;
  scramble: string;
  puzzle: PuzzleType;
  timestamp: number;
  comment?: string;
  source: InputSource;
  splits?: CfopSplits;
  recordedMoves?: Move[];
  tps?: number;
}

export interface TimerSession {
  id: string;
  name: string;
  puzzle: PuzzleType;
  solves: SolveRecord[];
  createdAt: number;
}

/**
 * Effective solve time in ms (-1 represents DNF).
 */
export function getEffectiveTimeMs(solve: SolveRecord): number {
  if (solve.penalty === 'DNF') return -1;
  return solve.timeMs + (solve.penalty === '+2' ? 2000 : 0);
}

/**
 * Standard WCA trimmed average of N (drops best 5% and worst 5%, min 1 each for N >= 5;
 * for N === 3 computes Mean of 3 without trimming).
 * Returns null if fewer than N solves, or -1 if DNF.
 */
export function computeWcaAverage(times: number[], n: number): number | null {
  if (times.length < n) return null;
  const slice = times.slice(times.length - n);

  if (n === 3) {
    if (slice.some((t) => t < 0)) return -1;
    return slice.reduce((a, b) => a + b, 0) / 3;
  }

  const trim = Math.max(1, Math.ceil(n * 0.05));
  const dnfCount = slice.filter((t) => t < 0).length;
  if (dnfCount > trim) return -1;

  // Sort valid times ascending, placing DNFs (-1) at the end as worst
  const sorted = [...slice].sort((a, b) => {
    if (a < 0 && b < 0) return 0;
    if (a < 0) return 1;
    if (b < 0) return -1;
    return a - b;
  });

  const middle = sorted.slice(trim, sorted.length - trim);
  return middle.reduce((a, b) => a + b, 0) / middle.length;
}

export interface SessionStats {
  count: number;
  validCount: number;
  bestSingle: number | null;
  worstSingle: number | null;
  sessionMean: number | null;
  stdDevMs: number | null;
  mo3: number | null;
  bestMo3: number | null;
  ao5: number | null;
  bestAo5: number | null;
  ao12: number | null;
  bestAo12: number | null;
  ao50: number | null;
  ao100: number | null;
}

function bestRollingAvg(times: number[], n: number): number | null {
  if (times.length < n) return null;
  let best: number | null = null;
  for (let i = n; i <= times.length; i++) {
    const val = computeWcaAverage(times.slice(0, i), n);
    if (val !== null && val >= 0) {
      if (best === null || val < best) best = val;
    }
  }
  return best;
}

export function computeSessionStats(solves: readonly SolveRecord[]): SessionStats {
  const times = solves.map(getEffectiveTimeMs);
  const valid = times.filter((t) => t >= 0);

  const sessionMean =
    valid.length > 0 ? valid.reduce((a, b) => a + b, 0) / valid.length : null;

  let stdDevMs: number | null = null;
  if (valid.length >= 2 && sessionMean !== null) {
    const variance =
      valid.reduce((acc, t) => acc + (t - sessionMean) * (t - sessionMean), 0) /
      valid.length;
    stdDevMs = Math.sqrt(variance);
  }

  return {
    count: solves.length,
    validCount: valid.length,
    bestSingle: valid.length > 0 ? Math.min(...valid) : null,
    worstSingle: valid.length > 0 ? Math.max(...valid) : null,
    sessionMean,
    stdDevMs,
    mo3: computeWcaAverage(times, 3),
    bestMo3: bestRollingAvg(times, 3),
    ao5: computeWcaAverage(times, 5),
    bestAo5: bestRollingAvg(times, 5),
    ao12: computeWcaAverage(times, 12),
    bestAo12: bestRollingAvg(times, 12),
    ao50: computeWcaAverage(times, 50),
    ao100: computeWcaAverage(times, 100),
  };
}

/**
 * Ideal world-class CFOP phase percentages (used to diagnose bottlenecks):
 * Cross: 12%, F2L: 50%, OLL: 16.5%, PLL: 21.5%
 */
export const IDEAL_CFOP_RATIOS = {
  cross: 0.12,
  f2l: 0.50,
  oll: 0.165,
  pll: 0.215,
} as const;

export interface CfopDiagnosis {
  avgSplitMs: CfopSplits;
  actualRatios: { cross: number; f2l: number; oll: number; pll: number };
  weakestPhase: 'Cross' | 'F2L' | 'OLL' | 'PLL';
  estimatedTps: number;
  consistencyPct: number;
  currentTier: string;
  nextMilestoneSec: number;
  insights: string[];
}

export function analyzeSpeedcubePerformance(solves: readonly SolveRecord[]): CfopDiagnosis | null {
  const valid = solves.filter((s) => getEffectiveTimeMs(s) > 0);
  if (valid.length === 0) return null;

  const meanMs =
    valid.reduce((acc, s) => acc + getEffectiveTimeMs(s), 0) / valid.length;
  const meanSec = meanMs / 1000;

  // Use actual user splits when available; otherwise estimate realistic phase distribution
  const withSplits = valid.filter((s) => s.splits);
  let avgSplitMs: CfopSplits;

  if (withSplits.length > 0) {
    avgSplitMs = {
      crossMs: withSplits.reduce((a, s) => a + s.splits!.crossMs, 0) / withSplits.length,
      f2lMs: withSplits.reduce((a, s) => a + s.splits!.f2lMs, 0) / withSplits.length,
      ollMs: withSplits.reduce((a, s) => a + s.splits!.ollMs, 0) / withSplits.length,
      pllMs: withSplits.reduce((a, s) => a + s.splits!.pllMs, 0) / withSplits.length,
    };
  } else {
    // Realistic estimate based on solve time bracket
    const crossPct = meanSec > 25 ? 0.16 : meanSec > 15 ? 0.14 : 0.12;
    const f2lPct = meanSec > 25 ? 0.50 : meanSec > 15 ? 0.51 : 0.50;
    const ollPct = 0.165;
    const pllPct = 1 - crossPct - f2lPct - ollPct;
    avgSplitMs = {
      crossMs: meanMs * crossPct,
      f2lMs: meanMs * f2lPct,
      ollMs: meanMs * ollPct,
      pllMs: meanMs * pllPct,
    };
  }

  const totalSplit =
    avgSplitMs.crossMs + avgSplitMs.f2lMs + avgSplitMs.ollMs + avgSplitMs.pllMs || meanMs;
  const actualRatios = {
    cross: avgSplitMs.crossMs / totalSplit,
    f2l: avgSplitMs.f2lMs / totalSplit,
    oll: avgSplitMs.ollMs / totalSplit,
    pll: avgSplitMs.pllMs / totalSplit,
  };

  // Identify phase furthest above ideal ratio
  const deltas: { phase: 'Cross' | 'F2L' | 'OLL' | 'PLL'; excess: number }[] = [
    { phase: 'Cross', excess: actualRatios.cross - IDEAL_CFOP_RATIOS.cross },
    { phase: 'F2L', excess: actualRatios.f2l - IDEAL_CFOP_RATIOS.f2l },
    { phase: 'OLL', excess: actualRatios.oll - IDEAL_CFOP_RATIOS.oll },
    { phase: 'PLL', excess: actualRatios.pll - IDEAL_CFOP_RATIOS.pll },
  ];
  deltas.sort((a, b) => b.excess - a.excess);
  const weakestPhase = deltas[0].phase;

  // Estimated TPS (standard CFOP ~55 HTM moves, or measured Bluetooth/recorded TPS)
  const measuredTps = valid.filter((s) => s.tps && s.tps > 0);
  const estimatedTps =
    measuredTps.length > 0
      ? measuredTps.reduce((a, s) => a + s.tps!, 0) / measuredTps.length
      : Math.min(14, Math.max(0.8, 55 / Math.max(2, meanSec)));

  const stats = computeSessionStats(valid);
  const cv = stats.stdDevMs && meanMs > 0 ? stats.stdDevMs / meanMs : 0.12;
  const consistencyPct = Math.round(Math.max(0, Math.min(100, (1 - cv) * 100)));

  let currentTier = 'Beginner (30s+)';
  let nextMilestoneSec = 30;
  if (meanSec < 8) {
    currentTier = 'World-Class (Sub-8)';
    nextMilestoneSec = 7;
  } else if (meanSec < 10) {
    currentTier = 'Elite (Sub-10)';
    nextMilestoneSec = 8;
  } else if (meanSec < 12) {
    currentTier = 'Advanced (Sub-12)';
    nextMilestoneSec = 10;
  } else if (meanSec < 15) {
    currentTier = 'Fast Intermediate (Sub-15)';
    nextMilestoneSec = 12;
  } else if (meanSec < 20) {
    currentTier = 'Intermediate (Sub-20)';
    nextMilestoneSec = 15;
  } else if (meanSec < 30) {
    currentTier = 'Developing (Sub-30)';
    nextMilestoneSec = 20;
  }

  const insights: string[] = [];
  if (actualRatios.cross > 0.145) {
    insights.push(
      `Cross takes ${(actualRatios.cross * 100).toFixed(1)}% of your solve (ideal ~12%). Practice planning all 4 cross edges blind in 15s inspection.`
    );
  }
  if (actualRatios.f2l > 0.515 || meanSec > 12) {
    insights.push(
      `F2L accounts for ${(actualRatios.f2l * 100).toFixed(1)}% of your solve. Use slow-turn Metronome Look-Ahead drills (120–160 BPM) to eliminate pauses between pairs.`
    );
  }
  if (actualRatios.oll > 0.18) {
    insights.push(
      `OLL takes ${(actualRatios.oll * 100).toFixed(1)}% (ideal ~16.5%). Upgrade remaining 2-Look OLL cases to Full 57 OLL and eliminate pre-OLL cube rotations.`
    );
  }
  if (actualRatios.pll > 0.23) {
    insights.push(
      `PLL takes ${(actualRatios.pll * 100).toFixed(1)}% (ideal ~21.5%). Drill 2-sided PLL recognition and regripless RUD G-Perms & thumb-F′ T/Jb-Perms.`
    );
  }
  if (consistencyPct < 84) {
    insights.push(
      `Consistency is ${consistencyPct}% (high variance between solves). Focus on smoother turning speed instead of high-TPS lockups.`
    );
  }
  if (insights.length === 0) {
    insights.push(
      `Balanced CFOP splits! To break Sub-${nextMilestoneSec}s, focus on Cross+1 inspection planning, regripless back-slot F2L, and COLL/ZBLL subsets.`
    );
  }

  return {
    avgSplitMs,
    actualRatios,
    weakestPhase,
    estimatedTps,
    consistencyPct,
    currentTier,
    nextMilestoneSec,
    insights,
  };
}
