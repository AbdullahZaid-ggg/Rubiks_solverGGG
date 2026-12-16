import type { FaceletState, Move } from '../cube';

export type SolverStrategy = 'auto' | 'bfs' | 'two-phase';

export interface SolveOptions {
  strategy?: SolverStrategy;
  /** Maximum depth for standalone Bidirectional BFS (default 6, max 8) */
  maxBfsDepth?: number;
  /** Target move length for Kociemba Two-Phase (default 20) */
  targetLength?: number;
  /** Time budget in ms to keep refining solutions after first solution is found */
  refineBudgetMs?: number;
}

export interface SolveResult {
  solved: boolean;
  moves: Move[];
  /** Sequence of FaceletStates from startState (index 0) to SOLVED (last index) */
  states: FaceletState[];
  algorithmUsed: string;
  nodesExplored: number;
  durationMs: number;
  /** True when optimality is mathematically guaranteed (e.g. Bidirectional BFS or 0 moves) */
  optimal: boolean;
  error?: string;
}
