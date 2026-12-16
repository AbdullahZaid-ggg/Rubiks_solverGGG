import React, { useCallback, useEffect, useMemo } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type NodeChange,
  type NodeTypes,
  type EdgeTypes,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  GitFork,
  Maximize2,
  Network,
  Orbit,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { ALL_MOVES, BASIC_MOVES, QTM_MOVES } from '../cube';
import { useCubeGraphStore } from '../store/useCubeGraphStore';
import { StateNode, type CubeFlowNode, type CubeNodeData } from './StateNode';
import { MoveEdge, type MoveFlowEdge } from './MoveEdge';

const nodeTypes: NodeTypes = {
  cubeState: StateNode,
};

const edgeTypes: EdgeTypes = {
  moveEdge: MoveEdge,
};

const StateGraphInner: React.FC = () => {
  const nodesMap = useCubeGraphStore((s) => s.nodes);
  const edgesMap = useCubeGraphStore((s) => s.edges);
  const activeNodeId = useCubeGraphStore((s) => s.activeNodeId);
  const cyclesMerged = useCubeGraphStore((s) => s.cyclesMerged);
  const solution = useCubeGraphStore((s) => s.solution);
  const selectNode = useCubeGraphStore((s) => s.selectNode);
  const expandNode = useCubeGraphStore((s) => s.expandNode);
  const updateNodePosition = useCubeGraphStore((s) => s.updateNodePosition);
  const autoLayout = useCubeGraphStore((s) => s.autoLayout);
  const resetGraph = useCubeGraphStore((s) => s.resetGraph);

  const { fitView } = useReactFlow();

  const solutionNodeStepMap = useMemo(() => {
    const map = new Map<string, number>();
    if (solution) {
      solution.nodeIds.forEach((id, idx) => map.set(id, idx));
    }
    return map;
  }, [solution]);

  const solutionEdgeSet = useMemo(() => {
    return new Set(solution?.edgeIds ?? []);
  }, [solution]);

  const activeSolutionEdgeId = useMemo(() => {
    if (!solution) return null;
    if (solution.currentStep >= solution.edgeIds.length) return null;
    return solution.edgeIds[solution.currentStep];
  }, [solution]);

  const rfNodes: CubeFlowNode[] = useMemo(() => {
    return Object.values(nodesMap).map((n) => {
      const step = solutionNodeStepMap.get(n.id) ?? null;
      return {
        id: n.id,
        type: 'cubeState',
        position: n.position,
        selected: n.id === activeNodeId,
        data: {
          stateId: n.id,
          shortId: n.shortId,
          isSolved: n.isSolved,
          isActive: n.id === activeNodeId,
          inSolution: step !== null,
          solutionStep: step,
          expandedCount: n.expandedMoves.length,
        },
      };
    });
  }, [nodesMap, activeNodeId, solutionNodeStepMap]);

  const rfEdges: MoveFlowEdge[] = useMemo(() => {
    const edgeList = Object.values(edgesMap);

    // Group edges between the same unordered pair of nodes to assign clean non-overlapping curve offsets
    const pairGroups = new Map<string, typeof edgeList>();
    for (const e of edgeList) {
      const key = e.source < e.target ? `${e.source}|${e.target}` : `${e.target}|${e.source}`;
      const list = pairGroups.get(key);
      if (list) list.push(e);
      else pairGroups.set(key, [e]);
    }

    return edgeList.map((e) => {
      const key = e.source < e.target ? `${e.source}|${e.target}` : `${e.target}|${e.source}`;
      const siblings = pairGroups.get(key)!;
      let curveOffset = 0;

      if (siblings.length > 1) {
        const idx = siblings.indexOf(e);
        const dirSign = e.source < e.target ? 1 : -1;
        const spread = (idx - (siblings.length - 1) / 2) * 34;
        curveOffset = spread * dirSign;
      }

      const inSol = solutionEdgeSet.has(e.id);
      const isActiveStep = e.id === activeSolutionEdgeId;

      return {
        id: e.id,
        source: e.source,
        target: e.target,
        type: 'moveEdge',
        animated: inSol,
        zIndex: inSol ? 20 : 1,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          width: 14,
          height: 14,
          color: inSol ? (isActiveStep ? '#22d3ee' : '#34d399') : '#64748b',
        },
        data: {
          move: e.move,
          inSolution: inSol,
          isActiveStep,
          curveOffset,
        },
      };
    });
  }, [edgesMap, solutionEdgeSet, activeSolutionEdgeId]);

  const handleNodesChange = useCallback(
    (changes: NodeChange<CubeFlowNode>[]) => {
      for (const ch of changes) {
        if (ch.type === 'position' && ch.position) {
          updateNodePosition(ch.id, ch.position);
        }
      }
    },
    [updateNodePosition]
  );

  // Auto-fit slightly when graph resets to 1 node or solution finishes
  useEffect(() => {
    if (rfNodes.length === 1) {
      const t = setTimeout(() => fitView({ padding: 0.45, duration: 300, maxZoom: 1.15 }), 40);
      return () => clearTimeout(t);
    }
  }, [rfNodes.length, fitView]);

  useEffect(() => {
    if (solution) {
      const t = setTimeout(() => fitView({ padding: 0.2, duration: 420 }), 60);
      return () => clearTimeout(t);
    }
  }, [solution?.algorithmUsed, solution?.moves.length, fitView]);

  const nodeCount = rfNodes.length;
  const edgeCount = rfEdges.length;

  return (
    <div className="relative h-full w-full bg-[#060a13]">
      {/* Top Graph Toolbar */}
      <div className="pointer-events-none absolute inset-x-3 top-3 z-10 flex flex-wrap items-center justify-between gap-2">
        {/* Metrics pill */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-lg border border-slate-800/90 bg-slate-950/85 px-3 py-1.5 backdrop-blur-md">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
            <Network className="h-3.5 w-3.5 text-cyan-400" />
            <span>Cayley State-Space</span>
          </div>
          <span className="h-3.5 w-px bg-slate-800" />
          <div className="flex items-center gap-3 font-mono text-[11px]">
            <span className="text-slate-400">
              V=<strong className="text-slate-100">{nodeCount}</strong>
            </span>
            <span className="text-slate-400">
              E=<strong className="text-slate-100">{edgeCount}</strong>
            </span>
            <span className="text-slate-400">
              Cycles=<strong className="text-amber-300">{cyclesMerged}</strong>
            </span>
            <span
              className="hidden text-slate-500 xl:inline"
              title="Total reachable states in the Rubik's Cube group G"
            >
              |G| ≈ 4.33×10¹⁹
            </span>
          </div>
        </div>

        {/* Action controls */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          <div className="flex items-center overflow-hidden rounded-lg border border-slate-800 bg-slate-950/85 backdrop-blur-md">
            <span className="border-r border-slate-800 px-2 py-1 text-[10px] font-medium uppercase tracking-wider text-slate-500">
              Expand
            </span>
            <button
              type="button"
              onClick={() => expandNode(activeNodeId, BASIC_MOVES)}
              title="Expand active node with 6 clockwise quarter turns (U, R, F, D, L, B)"
              className="px-2 py-1 font-mono text-[11px] font-semibold text-cyan-300 transition hover:bg-cyan-500/15"
            >
              +6
            </button>
            <button
              type="button"
              onClick={() => expandNode(activeNodeId, QTM_MOVES)}
              title="Expand active node with all 12 Quarter-Turn Metric moves"
              className="border-l border-slate-800 px-2 py-1 font-mono text-[11px] font-semibold text-slate-300 transition hover:bg-slate-800 hover:text-white"
            >
              +12
            </button>
            <button
              type="button"
              onClick={() => expandNode(activeNodeId, ALL_MOVES)}
              title="Expand active node with all 18 Half-Turn Metric neighbors"
              className="border-l border-slate-800 px-2 py-1 font-mono text-[11px] font-semibold text-slate-300 transition hover:bg-slate-800 hover:text-white"
            >
              +18
            </button>
          </div>

          <div className="flex items-center overflow-hidden rounded-lg border border-slate-800 bg-slate-950/85 backdrop-blur-md">
            <button
              type="button"
              onClick={() => {
                autoLayout('radial');
                setTimeout(() => fitView({ padding: 0.2, duration: 350 }), 40);
              }}
              title="Arrange nodes in concentric radial rings from Solved"
              className="flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
            >
              <Orbit className="h-3 w-3 text-cyan-400" />
              Radial
            </button>
            <button
              type="button"
              onClick={() => {
                autoLayout('layered');
                setTimeout(() => fitView({ padding: 0.2, duration: 350 }), 40);
              }}
              title="Arrange nodes in left-to-right BFS depth layers"
              className="flex items-center gap-1 border-l border-slate-800 px-2 py-1 text-[11px] font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
            >
              <GitFork className="h-3 w-3 text-indigo-400" />
              Tree
            </button>
          </div>

          <button
            type="button"
            onClick={() => fitView({ padding: 0.22, duration: 320 })}
            title="Fit all explored states in view"
            className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950/85 px-2 py-1 text-[11px] font-medium text-slate-300 backdrop-blur-md transition hover:border-slate-700 hover:bg-slate-900 hover:text-white"
          >
            <Maximize2 className="h-3 w-3" />
            Fit
          </button>

          <button
            type="button"
            onClick={resetGraph}
            title="Reset graph back to Solved root node"
            className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950/85 px-2 py-1 text-[11px] font-medium text-rose-300/90 backdrop-blur-md transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-200"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
        </div>
      </div>

      {/* Solution Path Active Banner */}
      {solution && solution.moves.length > 0 && (
        <div className="pointer-events-none absolute left-3 top-14 z-10">
          <div className="pointer-events-auto flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-950/80 px-2.5 py-1 text-[11px] text-emerald-200 shadow-lg backdrop-blur-md">
            <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
            <span className="font-semibold">
              {solution.optimal ? 'Optimal Path:' : 'Shortest Path:'} {solution.moves.length} moves
            </span>
            <span className="font-mono text-[10px] text-emerald-300/80">
              (Step {solution.currentStep}/{solution.moves.length})
            </span>
          </div>
        </div>
      )}

      <ReactFlow<CubeFlowNode, MoveFlowEdge>
        nodes={rfNodes}
        edges={rfEdges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={handleNodesChange}
        onNodeClick={(_, node) => selectNode(node.id)}
        fitView
        fitViewOptions={{ padding: 0.45, maxZoom: 1.1 }}
        minZoom={0.12}
        maxZoom={2.2}
        proOptions={{ hideAttribution: true }}
        colorMode="dark"
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={22}
          size={1.2}
          color="#1e293b"
        />
        <Controls
          showInteractive={false}
          className="!rounded-lg !border !border-slate-800 !bg-slate-950/90 !shadow-lg [&>button]:!border-slate-800 [&>button]:!bg-slate-950 [&>button]:!fill-slate-300 [&>button:hover]:!bg-slate-800"
        />
        <MiniMap
          pannable
          zoomable
          nodeColor={(node) => {
            const data = node.data as CubeNodeData | undefined;
            if (data?.isActive) return '#22d3ee';
            if (data?.inSolution) return '#34d399';
            if (data?.isSolved) return '#10b981';
            return '#475569';
          }}
          maskColor="rgba(6, 10, 19, 0.72)"
          className="!rounded-lg !border !border-slate-800 !bg-slate-950/90"
        />
      </ReactFlow>

      {/* Bottom Legend */}
      <div className="pointer-events-none absolute bottom-3 left-14 z-10 hidden items-center gap-3 rounded-lg border border-slate-800/80 bg-slate-950/80 px-2.5 py-1 text-[10px] text-slate-400 backdrop-blur-sm sm:flex">
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-cyan-400" /> Active Node
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-emerald-400" /> Solved / Solution Path
        </span>
        <span className="text-slate-500">Click any node to sync 3D cube • Hover node + to expand</span>
      </div>
    </div>
  );
};

export const StateGraph: React.FC = () => (
  <ReactFlowProvider>
    <StateGraphInner />
  </ReactFlowProvider>
);
