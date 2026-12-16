import { isSolved, type FaceletState } from '../cube';
import { solveBidirectionalBfs } from './bidirectionalBfs';
import { solveKociemba } from './kociemba';
import type { SolveOptions, SolveResult } from './types';

/**
 * Synchronous solver entry point (usable both in Web Worker and unit tests).
 */
export function solveCubeSync(
  startState: FaceletState,
  options: SolveOptions = {}
): SolveResult {
  const {
    strategy = 'auto',
    maxBfsDepth = 6,
    targetLength = 20,
    refineBudgetMs = 450,
  } = options;

  if (isSolved(startState)) {
    return {
      solved: true,
      moves: [],
      states: [startState],
      algorithmUsed: 'Already Solved',
      nodesExplored: 1,
      durationMs: 0,
      optimal: true,
    };
  }

  if (strategy === 'bfs') {
    return solveBidirectionalBfs(startState, maxBfsDepth);
  }

  if (strategy === 'two-phase') {
    return solveKociemba(startState, targetLength, refineBudgetMs);
  }

  // 'auto': try instant exact Bidirectional BFS up to depth 6 first,
  // then seamlessly escalate to Kociemba Two-Phase IDA* for deeper states.
  const bfsResult = solveBidirectionalBfs(startState, Math.min(maxBfsDepth, 6));
  if (bfsResult.solved) {
    return bfsResult;
  }

  const kociembaResult = solveKociemba(startState, targetLength, refineBudgetMs);
  return {
    ...kociembaResult,
    nodesExplored: bfsResult.nodesExplored + kociembaResult.nodesExplored,
    durationMs: bfsResult.durationMs + kociembaResult.durationMs,
  };
}
