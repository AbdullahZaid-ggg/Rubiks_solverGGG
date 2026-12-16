import { create } from 'zustand';
import {
  BASIC_MOVES,
  SOLVED_FACELETS,
  applyMove,
  getStateShortId,
  invertMove,
  isSolved,
  type FaceletState,
  type Move,
} from '../cube';
import { solveCubeAsync, type SolveResult, type SolverStrategy } from '../solver';

export interface GraphNodeRecord {
  id: FaceletState;
  shortId: string;
  isSolved: boolean;
  isRoot: boolean;
  depth: number;
  order: number;
  position: { x: number; y: number };
  expandedMoves: Move[];
}

export interface GraphEdgeRecord {
  id: string;
  source: FaceletState;
  target: FaceletState;
  move: Move;
}

export interface CubeAnimation {
  id: number;
  fromState: FaceletState;
  toState: FaceletState;
  move: Move;
  durationMs: number;
}

export interface SolutionPathState {
  nodeIds: FaceletState[];
  edgeIds: string[];
  moves: Move[];
  currentStep: number;
  algorithmUsed: string;
  nodesExplored: number;
  durationMs: number;
  optimal: boolean;
}

export interface ToastNotice {
  id: number;
  message: string;
  tone: 'info' | 'cycle' | 'success' | 'error';
}

export type LayoutMode = 'radial' | 'layered';

interface CubeGraphState {
  nodes: Record<FaceletState, GraphNodeRecord>;
  edges: Record<string, GraphEdgeRecord>;
  activeNodeId: FaceletState;
  history: { state: FaceletState; move: Move }[];
  cyclesMerged: number;
  nodeCounter: number;

  animation: CubeAnimation | null;
  animationIdCounter: number;

  // Solver state
  solverStrategy: SolverStrategy;
  isSolving: boolean;
  solution: SolutionPathState | null;
  solverError: string | null;

  // Scramble playback
  isAnimatingSequence: boolean;

  // Toast notification
  toast: ToastNotice | null;

  // Actions
  applyMoveFromActive: (move: Move, opts?: { animate?: boolean; durationMs?: number; clearSolution?: boolean }) => FaceletState;
  expandNode: (nodeId: FaceletState, moves?: readonly Move[]) => void;
  selectNode: (nodeId: FaceletState, opts?: { animateIfAdjacent?: boolean }) => void;
  updateNodePosition: (nodeId: FaceletState, position: { x: number; y: number }) => void;
  setCustomState: (state: FaceletState) => void;
  undoLastMove: () => void;
  resetGraph: () => void;
  clearAnimation: (id: number) => void;
  setSolverStrategy: (strategy: SolverStrategy) => void;
  findShortestPathToSolved: () => Promise<SolveResult | null>;
  stepSolution: (targetStep: number) => void;
  clearSolution: () => void;
  autoLayout: (mode: LayoutMode) => void;
  setIsAnimatingSequence: (val: boolean) => void;
  showToast: (message: string, tone?: ToastNotice['tone']) => void;
  dismissToast: () => void;
}

export function makeEdgeId(source: FaceletState, move: Move, target: FaceletState): string {
  return `${source}__${move}__${target}`;
}

const NODE_MIN_DIST = 195;

function findNonOverlappingPosition(
  anchor: { x: number; y: number },
  existingNodes: Record<FaceletState, GraphNodeRecord>,
  preferredAngleRad?: number,
  radius = 235
): { x: number; y: number } {
  const existing = Object.values(existingNodes);
  const isFree = (x: number, y: number): boolean => {
    for (let i = 0; i < existing.length; i++) {
      const dx = existing[i].position.x - x;
      const dy = existing[i].position.y - y;
      if (dx * dx + dy * dy < NODE_MIN_DIST * NODE_MIN_DIST) {
        return false;
      }
    }
    return true;
  };

  // Try preferred angle first, then fan out in golden-angle/radial rings
  const baseAngle =
    preferredAngleRad !== undefined
      ? preferredAngleRad
      : Math.atan2(anchor.y, anchor.x) + (existing.length % 7) * 0.42;

  for (let ring = 0; ring < 6; ring++) {
    const r = radius + ring * 160;
    const steps = 12 + ring * 6;
    for (let s = 0; s < steps; s++) {
      const offset = s === 0 ? 0 : (s % 2 === 1 ? 1 : -1) * Math.ceil(s / 2) * ((Math.PI * 2) / steps);
      const angle = baseAngle + offset;
      const x = Math.round(anchor.x + Math.cos(angle) * r);
      const y = Math.round(anchor.y + Math.sin(angle) * r);
      if (isFree(x, y)) return { x, y };
    }
  }

  return {
    x: Math.round(anchor.x + radius),
    y: Math.round(anchor.y + (Math.random() - 0.5) * 200),
  };
}

function createInitialNodes(): Record<FaceletState, GraphNodeRecord> {
  return {
    [SOLVED_FACELETS]: {
      id: SOLVED_FACELETS,
      shortId: 'SOLVED',
      isSolved: true,
      isRoot: true,
      depth: 0,
      order: 0,
      position: { x: 0, y: 0 },
      expandedMoves: [],
    },
  };
}

let toastCounter = 0;

export const useCubeGraphStore = create<CubeGraphState>((set, get) => ({
  nodes: createInitialNodes(),
  edges: {},
  activeNodeId: SOLVED_FACELETS,
  history: [],
  cyclesMerged: 0,
  nodeCounter: 1,

  animation: null,
  animationIdCounter: 0,

  solverStrategy: 'auto',
  isSolving: false,
  solution: null,
  solverError: null,

  isAnimatingSequence: false,
  toast: null,

  showToast: (message, tone = 'info') => {
    const id = ++toastCounter;
    set({ toast: { id, message, tone } });
  },

  dismissToast: () => set({ toast: null }),

  setIsAnimatingSequence: (val) => set({ isAnimatingSequence: val }),

  clearAnimation: (id) => {
    const cur = get().animation;
    if (cur && cur.id === id) {
      set({ animation: null });
    }
  },

  applyMoveFromActive: (move, opts = {}) => {
    const { animate = true, durationMs = 210, clearSolution = true } = opts;
    const state = get();
    const sourceId = state.activeNodeId;
    const sourceNode = state.nodes[sourceId];
    const targetId = applyMove(sourceId, move);

    const nodes = { ...state.nodes };
    const edges = { ...state.edges };
    let cyclesMerged = state.cyclesMerged;
    let nodeCounter = state.nodeCounter;
    let toast = state.toast;

    const alreadyExisted = Boolean(nodes[targetId]);
    if (alreadyExisted) {
      cyclesMerged++;
      toast = {
        id: ++toastCounter,
        message: `Cycle / transposition merged into existing state ${nodes[targetId].shortId} via ${move}`,
        tone: 'cycle',
      };
    } else {
      // Place linearly to the right/slightly staggered when stepping manually so chains read cleanly
      const anchor = sourceNode.position;
      const outDegree = Object.values(edges).filter((e) => e.source === sourceId).length;
      const preferredAngle = outDegree === 0 ? 0 : (outDegree % 2 === 1 ? 1 : -1) * Math.ceil(outDegree / 2) * 0.55;
      const position = findNonOverlappingPosition(anchor, nodes, preferredAngle, 230);

      nodes[targetId] = {
        id: targetId,
        shortId: getStateShortId(targetId),
        isSolved: isSolved(targetId),
        isRoot: false,
        depth: sourceNode.depth + 1,
        order: nodeCounter++,
        position,
        expandedMoves: [],
      };
    }

    // Track expanded move on source node
    if (!sourceNode.expandedMoves.includes(move)) {
      nodes[sourceId] = {
        ...sourceNode,
        expandedMoves: [...sourceNode.expandedMoves, move],
      };
    }

    const edgeId = makeEdgeId(sourceId, move, targetId);
    if (!edges[edgeId]) {
      edges[edgeId] = { id: edgeId, source: sourceId, target: targetId, move };
    }

    const animId = state.animationIdCounter + 1;
    set({
      nodes,
      edges,
      activeNodeId: targetId,
      history: [...state.history.slice(-99), { state: sourceId, move }],
      cyclesMerged,
      nodeCounter,
      toast,
      animationIdCounter: animId,
      animation: animate
        ? { id: animId, fromState: sourceId, toState: targetId, move, durationMs }
        : null,
      solution: clearSolution ? null : state.solution,
      solverError: clearSolution ? null : state.solverError,
    });

    return targetId;
  },

  expandNode: (nodeId, moves = BASIC_MOVES) => {
    const state = get();
    const sourceNode = state.nodes[nodeId];
    if (!sourceNode) return;

    const nodes = { ...state.nodes };
    const edges = { ...state.edges };
    let cyclesMerged = state.cyclesMerged;
    let nodeCounter = state.nodeCounter;
    let newNodesCount = 0;
    let mergedCount = 0;

    const expandedSet = new Set<Move>(sourceNode.expandedMoves);
    const total = moves.length;
    const baseRadius = total <= 6 ? 250 : total <= 12 ? 320 : 390;

    moves.forEach((move, idx) => {
      const targetId = applyMove(nodeId, move);
      expandedSet.add(move);

      if (nodes[targetId]) {
        const edgeId = makeEdgeId(nodeId, move, targetId);
        if (!edges[edgeId]) {
          edges[edgeId] = { id: edgeId, source: nodeId, target: targetId, move };
          cyclesMerged++;
          mergedCount++;
        }
      } else {
        const angle = (idx / total) * Math.PI * 2 - Math.PI / 2;
        const position = findNonOverlappingPosition(sourceNode.position, nodes, angle, baseRadius);
        nodes[targetId] = {
          id: targetId,
          shortId: getStateShortId(targetId),
          isSolved: isSolved(targetId),
          isRoot: false,
          depth: sourceNode.depth + 1,
          order: nodeCounter++,
          position,
          expandedMoves: [],
        };
        newNodesCount++;
        const edgeId = makeEdgeId(nodeId, move, targetId);
        edges[edgeId] = { id: edgeId, source: nodeId, target: targetId, move };
      }
    });

    nodes[nodeId] = {
      ...sourceNode,
      expandedMoves: Array.from(expandedSet),
    };

    const toast: ToastNotice = {
      id: ++toastCounter,
      message: `Expanded ${sourceNode.shortId}: +${newNodesCount} new state${newNodesCount === 1 ? '' : 's'}${mergedCount > 0 ? `, ${mergedCount} cycle edge${mergedCount === 1 ? '' : 's'} merged` : ''}`,
      tone: mergedCount > 0 ? 'cycle' : 'info',
    };

    set({
      nodes,
      edges,
      cyclesMerged,
      nodeCounter,
      toast,
    });
  },

  selectNode: (nodeId, opts = {}) => {
    const { animateIfAdjacent = true } = opts;
    const state = get();
    if (!state.nodes[nodeId]) return;
    if (nodeId === state.activeNodeId) return;

    // Check if there is a direct edge from activeNodeId -> nodeId (or inverse of nodeId -> activeNodeId)
    let anim: CubeAnimation | null = null;
    let animId = state.animationIdCounter;

    if (animateIfAdjacent) {
      const directEdge = Object.values(state.edges).find(
        (e) => e.source === state.activeNodeId && e.target === nodeId
      );
      if (directEdge) {
        animId++;
        anim = {
          id: animId,
          fromState: state.activeNodeId,
          toState: nodeId,
          move: directEdge.move,
          durationMs: 220,
        };
      } else {
        const reverseEdge = Object.values(state.edges).find(
          (e) => e.source === nodeId && e.target === state.activeNodeId
        );
        if (reverseEdge) {
          animId++;
          anim = {
            id: animId,
            fromState: state.activeNodeId,
            toState: nodeId,
            move: invertMove(reverseEdge.move),
            durationMs: 220,
          };
        }
      }
    }

    // Update solution step index if the clicked node is part of the highlighted solution
    let solution = state.solution;
    if (solution) {
      const stepIdx = solution.nodeIds.indexOf(nodeId);
      if (stepIdx !== -1) {
        solution = { ...solution, currentStep: stepIdx };
      }
    }

    set({
      activeNodeId: nodeId,
      animation: anim,
      animationIdCounter: animId,
      solution,
    });
  },

  updateNodePosition: (nodeId, position) => {
    const state = get();
    const node = state.nodes[nodeId];
    if (!node) return;
    set({
      nodes: {
        ...state.nodes,
        [nodeId]: { ...node, position },
      },
    });
  },

  setCustomState: (customFacelets) => {
    const state = get();
    const nodes = { ...state.nodes };
    let nodeCounter = state.nodeCounter;
    let cyclesMerged = state.cyclesMerged;

    if (nodes[customFacelets]) {
      cyclesMerged++;
      set({
        activeNodeId: customFacelets,
        cyclesMerged,
        animation: null,
        solution: null,
        solverError: null,
        toast: {
          id: ++toastCounter,
          message: `Selected existing state ${nodes[customFacelets].shortId} from Color Net Editor`,
          tone: 'cycle',
        },
      });
      return;
    }

    const activeNode = nodes[state.activeNodeId];
    const position = findNonOverlappingPosition(
      activeNode ? activeNode.position : { x: 0, y: 0 },
      nodes,
      -Math.PI / 2,
      260
    );

    nodes[customFacelets] = {
      id: customFacelets,
      shortId: getStateShortId(customFacelets),
      isSolved: isSolved(customFacelets),
      isRoot: false,
      depth: 0,
      order: nodeCounter++,
      position,
      expandedMoves: [],
    };

    set({
      nodes,
      nodeCounter,
      activeNodeId: customFacelets,
      animation: null,
      solution: null,
      solverError: null,
      toast: {
        id: ++toastCounter,
        message: `Added custom state ${nodes[customFacelets].shortId} to State-Space Graph`,
        tone: 'success',
      },
    });
  },

  undoLastMove: () => {
    const state = get();
    if (state.history.length === 0) return;
    const last = state.history[state.history.length - 1];
    const animId = state.animationIdCounter + 1;
    set({
      activeNodeId: last.state,
      history: state.history.slice(0, -1),
      animationIdCounter: animId,
      animation: {
        id: animId,
        fromState: state.activeNodeId,
        toState: last.state,
        move: invertMove(last.move),
        durationMs: 200,
      },
    });
  },

  resetGraph: () => {
    set({
      nodes: createInitialNodes(),
      edges: {},
      activeNodeId: SOLVED_FACELETS,
      history: [],
      cyclesMerged: 0,
      nodeCounter: 1,
      animation: null,
      solution: null,
      solverError: null,
      isSolving: false,
      isAnimatingSequence: false,
      toast: {
        id: ++toastCounter,
        message: 'Graph reset to Solved identity state (e)',
        tone: 'info',
      },
    });
  },

  setSolverStrategy: (solverStrategy) => set({ solverStrategy }),

  clearSolution: () => set({ solution: null, solverError: null }),

  findShortestPathToSolved: async () => {
    const { activeNodeId, solverStrategy, isSolving } = get();
    if (isSolving) return null;

    if (isSolved(activeNodeId)) {
      set({
        solution: {
          nodeIds: [SOLVED_FACELETS],
          edgeIds: [],
          moves: [],
          currentStep: 0,
          algorithmUsed: 'Already at Solved Identity State',
          nodesExplored: 1,
          durationMs: 0,
          optimal: true,
        },
        solverError: null,
        toast: {
          id: ++toastCounter,
          message: 'Active state is already the Solved identity state!',
          tone: 'success',
        },
      });
      return null;
    }

    set({ isSolving: true, solverError: null });

    try {
      const result = await solveCubeAsync(activeNodeId, {
        strategy: solverStrategy,
        maxBfsDepth: 6,
        targetLength: 20,
        refineBudgetMs: 400,
      });

      if (!result.solved) {
        set({
          isSolving: false,
          solverError: result.error ?? 'Solver could not find a solution.',
          toast: {
            id: ++toastCounter,
            message: result.error ?? 'No solution found.',
            tone: 'error',
          },
        });
        return result;
      }

      // Materialize every intermediate node and edge of the solution path into the graph
      const current = get();
      const nodes = { ...current.nodes };
      const edges = { ...current.edges };
      let nodeCounter = current.nodeCounter;
      let cyclesMerged = current.cyclesMerged;
      const edgeIds: string[] = [];

      const startPos = nodes[result.states[0]]?.position ?? { x: 0, y: 0 };
      const solvedPos = nodes[SOLVED_FACELETS]?.position;
      const pathLen = result.moves.length;

      // Interpolate intermediate solution nodes smoothly along an arc from active -> SOLVED
      for (let i = 0; i < result.states.length; i++) {
        const s = result.states[i];
        if (!nodes[s]) {
          let pos: { x: number; y: number };
          if (solvedPos && pathLen > 1) {
            const t = i / pathLen;
            const dx = solvedPos.x - startPos.x;
            const dy = solvedPos.y - startPos.y;
            const dist = Math.hypot(dx, dy);
            const perpX = dist > 1 ? -dy / dist : 0;
            const perpY = dist > 1 ? dx / dist : 1;
            const arcOffset = Math.sin(t * Math.PI) * Math.min(260, 70 + pathLen * 14);
            const targetX = startPos.x + dx * t + perpX * arcOffset;
            const targetY = startPos.y + dy * t + perpY * arcOffset;
            pos = findNonOverlappingPosition({ x: targetX, y: targetY }, nodes, 0, 1);
          } else {
            const prevNode = nodes[result.states[i - 1]];
            pos = findNonOverlappingPosition(prevNode.position, nodes, Math.PI / 4, 225);
          }

          nodes[s] = {
            id: s,
            shortId: getStateShortId(s),
            isSolved: isSolved(s),
            isRoot: s === SOLVED_FACELETS,
            depth: Math.max(0, pathLen - i),
            order: nodeCounter++,
            position: pos,
            expandedMoves: [],
          };
        } else if (i > 0) {
          cyclesMerged++;
        }

        if (i > 0) {
          const prev = result.states[i - 1];
          const move = result.moves[i - 1];
          const eid = makeEdgeId(prev, move, s);
          if (!edges[eid]) {
            edges[eid] = { id: eid, source: prev, target: s, move };
          }
          edgeIds.push(eid);

          if (!nodes[prev].expandedMoves.includes(move)) {
            nodes[prev] = {
              ...nodes[prev],
              expandedMoves: [...nodes[prev].expandedMoves, move],
            };
          }
        }
      }

      set({
        nodes,
        edges,
        nodeCounter,
        cyclesMerged,
        isSolving: false,
        solverError: null,
        solution: {
          nodeIds: result.states,
          edgeIds,
          moves: result.moves,
          currentStep: 0,
          algorithmUsed: result.algorithmUsed,
          nodesExplored: result.nodesExplored,
          durationMs: result.durationMs,
          optimal: result.optimal,
        },
        toast: {
          id: ++toastCounter,
          message: `Found ${result.moves.length}-move path to Solved (${result.algorithmUsed}) in ${Math.round(result.durationMs)}ms`,
          tone: 'success',
        },
      });

      return result;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Solver execution failed';
      set({
        isSolving: false,
        solverError: msg,
        toast: { id: ++toastCounter, message: msg, tone: 'error' },
      });
      return null;
    }
  },

  stepSolution: (targetStep) => {
    const state = get();
    const sol = state.solution;
    if (!sol) return;
    const clamped = Math.max(0, Math.min(sol.nodeIds.length - 1, targetStep));
    const prevStep = sol.currentStep;
    if (clamped === prevStep && state.activeNodeId === sol.nodeIds[clamped]) return;

    const fromState = state.activeNodeId;
    const toState = sol.nodeIds[clamped];

    let anim: CubeAnimation | null = null;
    let animId = state.animationIdCounter;

    if (clamped === prevStep + 1 && fromState === sol.nodeIds[prevStep]) {
      animId++;
      anim = {
        id: animId,
        fromState,
        toState,
        move: sol.moves[prevStep],
        durationMs: 240,
      };
    } else if (clamped === prevStep - 1 && fromState === sol.nodeIds[prevStep]) {
      animId++;
      anim = {
        id: animId,
        fromState,
        toState,
        move: invertMove(sol.moves[clamped]),
        durationMs: 240,
      };
    }

    set({
      activeNodeId: toState,
      solution: { ...sol, currentStep: clamped },
      animation: anim,
      animationIdCounter: animId,
    });
  },

  autoLayout: (mode) => {
    const state = get();
    const allNodes = Object.values(state.nodes);
    if (allNodes.length <= 1) return;

    // BFS layering from SOLVED (or first root node) over undirected graph edges
    const rootId = state.nodes[SOLVED_FACELETS] ? SOLVED_FACELETS : allNodes[0].id;
    const adj = new Map<FaceletState, Set<FaceletState>>();
    for (const n of allNodes) adj.set(n.id, new Set());
    for (const e of Object.values(state.edges)) {
      adj.get(e.source)?.add(e.target);
      adj.get(e.target)?.add(e.source);
    }

    const layerOf = new Map<FaceletState, number>();
    const queue: FaceletState[] = [rootId];
    layerOf.set(rootId, 0);

    while (queue.length > 0) {
      const cur = queue.shift()!;
      const d = layerOf.get(cur)!;
      for (const nxt of adj.get(cur) ?? []) {
        if (!layerOf.has(nxt)) {
          layerOf.set(nxt, d + 1);
          queue.push(nxt);
        }
      }
    }

    // Assign any disconnected custom nodes to the outermost layer
    let maxLayer = 0;
    for (const d of layerOf.values()) if (d > maxLayer) maxLayer = d;
    for (const n of allNodes) {
      if (!layerOf.has(n.id)) {
        layerOf.set(n.id, maxLayer + 1);
      }
    }

    const layers = new Map<number, GraphNodeRecord[]>();
    for (const n of allNodes) {
      const l = layerOf.get(n.id)!;
      if (!layers.has(l)) layers.set(l, []);
      layers.get(l)!.push(n);
    }

    const nextNodes = { ...state.nodes };

    if (mode === 'radial') {
      for (const [layer, group] of layers.entries()) {
        group.sort((a, b) => a.order - b.order);
        if (layer === 0) {
          nextNodes[group[0].id] = { ...group[0], position: { x: 0, y: 0 } };
        } else {
          const radius = Math.max(layer * 270, (group.length * 190) / (2 * Math.PI));
          group.forEach((n, idx) => {
            const angle = (idx / group.length) * Math.PI * 2 - Math.PI / 2;
            nextNodes[n.id] = {
              ...n,
              position: {
                x: Math.round(Math.cos(angle) * radius),
                y: Math.round(Math.sin(angle) * radius),
              },
            };
          });
        }
      }
    } else {
      // Layered left-to-right tree layout
      const colSpacing = 270;
      const rowSpacing = 175;
      for (const [layer, group] of layers.entries()) {
        group.sort((a, b) => a.order - b.order);
        const startY = -((group.length - 1) * rowSpacing) / 2;
        group.forEach((n, idx) => {
          nextNodes[n.id] = {
            ...n,
            position: {
              x: Math.round(layer * colSpacing),
              y: Math.round(startY + idx * rowSpacing),
            },
          };
        });
      }
    }

    set({
      nodes: nextNodes,
      toast: {
        id: ++toastCounter,
        message: `Applied ${mode === 'radial' ? 'Radial Cayley' : 'Layered Tree'} layout (${allNodes.length} states)`,
        tone: 'info',
      },
    });
  },
}));
