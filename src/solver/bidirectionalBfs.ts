import {
  ALL_MOVES,
  SOLVED_FACELETS,
  applyMove,
  invertMove,
  isSolved,
  type FaceletState,
  type Move,
} from '../cube';
import type { SolveResult } from './types';

interface FrontierEntry {
  parent: FaceletState | null;
  move: Move | null;
  lastFace: number;
}

function moveFaceIndex(moveIdx: number): number {
  return (moveIdx / 3) | 0;
}

function isRedundantNextFace(lastFace: number, nextFace: number): boolean {
  if (lastFace === -1) return false;
  if (nextFace === lastFace) return true;
  // Canonicalize commutative opposite faces: enforce U(0) before D(3), R(1) before L(4), F(2) before B(5)
  if (lastFace >= 3 && nextFace === lastFace - 3) return true;
  return false;
}

function reconstructStates(start: FaceletState, moves: Move[]): FaceletState[] {
  const states: FaceletState[] = [start];
  let cur = start;
  for (const m of moves) {
    cur = applyMove(cur, m);
    states.push(cur);
  }
  return states;
}

/**
 * Exact Bidirectional BFS solver in HTM (18 moves).
 * Guarantees a mathematically shortest path for any state within `maxDepth` moves of SOLVED.
 *
 * Depth 6 explores at most 3 levels from start and 3 levels from solved (~4,500 states each),
 * finishing in ~15-30ms in JavaScript.
 */
export function solveBidirectionalBfs(
  startState: FaceletState,
  maxDepth = 6
): SolveResult {
  const t0 = performance.now();

  if (isSolved(startState)) {
    return {
      solved: true,
      moves: [],
      states: [startState],
      algorithmUsed: 'Bidirectional BFS (Already Solved)',
      nodesExplored: 1,
      durationMs: performance.now() - t0,
      optimal: true,
    };
  }

  const forwardVisited = new Map<FaceletState, FrontierEntry>();
  const backwardVisited = new Map<FaceletState, FrontierEntry>();

  forwardVisited.set(startState, { parent: null, move: null, lastFace: -1 });
  backwardVisited.set(SOLVED_FACELETS, { parent: null, move: null, lastFace: -1 });

  let forwardFrontier: FaceletState[] = [startState];
  let backwardFrontier: FaceletState[] = [SOLVED_FACELETS];

  let forwardDepth = 0;
  let backwardDepth = 0;
  let nodesExplored = 2;

  const buildSolution = (meetState: FaceletState): SolveResult => {
    const fMoves: Move[] = [];
    let cur: FaceletState | null = meetState;
    while (cur !== null) {
      const entry = forwardVisited.get(cur);
      if (!entry || !entry.move) break;
      fMoves.push(entry.move);
      cur = entry.parent;
    }
    fMoves.reverse();

    const bMoves: Move[] = [];
    cur = meetState;
    while (cur !== null) {
      const entry = backwardVisited.get(cur);
      if (!entry || !entry.move) break;
      // Backward step applied `entry.move` from solved-side parent -> child,
      // so moving forward from meetState toward solved uses the inverse move.
      bMoves.push(invertMove(entry.move));
      cur = entry.parent;
    }

    const moves = [...fMoves, ...bMoves];
    return {
      solved: true,
      moves,
      states: reconstructStates(startState, moves),
      algorithmUsed: `Bidirectional BFS (Optimal, d=${moves.length})`,
      nodesExplored,
      durationMs: performance.now() - t0,
      optimal: true,
    };
  };

  while (forwardDepth + backwardDepth < maxDepth) {
    // Always expand the smaller frontier for optimal meet-in-the-middle branching
    const expandForward = forwardFrontier.length <= backwardFrontier.length;

    if (expandForward) {
      const nextFrontier: FaceletState[] = [];
      for (let i = 0; i < forwardFrontier.length; i++) {
        const state = forwardFrontier[i];
        const entry = forwardVisited.get(state)!;

        for (let mIdx = 0; mIdx < 18; mIdx++) {
          const face = moveFaceIndex(mIdx);
          if (isRedundantNextFace(entry.lastFace, face)) continue;

          const move = ALL_MOVES[mIdx];
          const next = applyMove(state, move);
          nodesExplored++;

          if (forwardVisited.has(next)) continue;

          forwardVisited.set(next, { parent: state, move, lastFace: face });
          if (backwardVisited.has(next)) {
            return buildSolution(next);
          }
          nextFrontier.push(next);
        }
      }
      forwardFrontier = nextFrontier;
      forwardDepth++;
    } else {
      const nextFrontier: FaceletState[] = [];
      for (let i = 0; i < backwardFrontier.length; i++) {
        const state = backwardFrontier[i];
        const entry = backwardVisited.get(state)!;

        for (let mIdx = 0; mIdx < 18; mIdx++) {
          const face = moveFaceIndex(mIdx);
          if (isRedundantNextFace(entry.lastFace, face)) continue;

          const move = ALL_MOVES[mIdx];
          const next = applyMove(state, move);
          nodesExplored++;

          if (backwardVisited.has(next)) continue;

          backwardVisited.set(next, { parent: state, move, lastFace: face });
          if (forwardVisited.has(next)) {
            return buildSolution(next);
          }
          nextFrontier.push(next);
        }
      }
      backwardFrontier = nextFrontier;
      backwardDepth++;
    }
  }

  return {
    solved: false,
    moves: [],
    states: [startState],
    algorithmUsed: `Bidirectional BFS (depth limit ${maxDepth} reached)`,
    nodesExplored,
    durationMs: performance.now() - t0,
    optimal: false,
    error: `No solution within ${maxDepth} moves (try Auto or Kociemba Two-Phase).`,
  };
}
