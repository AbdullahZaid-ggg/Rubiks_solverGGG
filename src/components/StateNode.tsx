import React from 'react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { CheckCircle2, Plus } from 'lucide-react';
import { BASIC_MOVES, type FaceletState } from '../cube';
import { useCubeGraphStore } from '../store/useCubeGraphStore';
import { CubeMiniSvg } from './CubeMiniSvg';

export interface CubeNodeData extends Record<string, unknown> {
  stateId: FaceletState;
  shortId: string;
  isSolved: boolean;
  isActive: boolean;
  inSolution: boolean;
  solutionStep: number | null;
  expandedCount: number;
}

export type CubeFlowNode = Node<CubeNodeData, 'cubeState'>;

export const StateNode: React.FC<NodeProps<CubeFlowNode>> = React.memo(({ data }) => {
  const expandNode = useCubeGraphStore((s) => s.expandNode);

  const {
    stateId,
    shortId,
    isSolved,
    isActive,
    inSolution,
    solutionStep,
    expandedCount,
  } = data;

  let borderClass = 'border-slate-700/80 bg-slate-900/90 hover:border-slate-500';
  if (isActive) {
    borderClass =
      'border-cyan-400 bg-slate-900/95 shadow-[0_0_24px_rgba(34,211,238,0.38)] ring-1 ring-cyan-400/50';
  } else if (inSolution) {
    borderClass =
      'border-emerald-400/90 bg-slate-900/95 shadow-[0_0_18px_rgba(52,211,153,0.3)]';
  } else if (isSolved) {
    borderClass =
      'border-emerald-500/70 bg-slate-900/95 shadow-[0_0_14px_rgba(16,185,129,0.22)]';
  }

  return (
    <div
      className={`group relative flex w-[144px] items-center gap-2 rounded-xl border px-2 py-2 transition-all duration-150 ${borderClass}`}
    >
      {/* Hidden centered handles used by floating edge geometry */}
      <Handle
        type="target"
        position={Position.Left}
        className="!pointer-events-none !left-1/2 !top-1/2 !h-1 !w-1 !-translate-x-1/2 !-translate-y-1/2 !border-0 !bg-transparent !opacity-0"
      />
      <Handle
        type="source"
        position={Position.Right}
        className="!pointer-events-none !left-1/2 !top-1/2 !h-1 !w-1 !-translate-x-1/2 !-translate-y-1/2 !border-0 !bg-transparent !opacity-0"
      />

      <CubeMiniSvg state={stateId} size={46} />

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-1">
          {isSolved && <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-400" />}
          <span
            className={`truncate font-mono text-[11px] font-bold tracking-tight ${
              isSolved
                ? 'text-emerald-300'
                : isActive
                  ? 'text-cyan-200'
                  : 'text-slate-100'
            }`}
          >
            {shortId}
          </span>
        </div>

        <div className="mt-1 flex items-center gap-1">
          <span className="rounded bg-slate-800/90 px-1 py-0.5 font-mono text-[9px] text-slate-400">
            deg {expandedCount}/18
          </span>
        </div>

        {solutionStep !== null && (
          <div className="mt-1 inline-flex w-fit items-center rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-emerald-300">
            Step {solutionStep}
          </div>
        )}
      </div>

      {/* Quick lazy-expand button */}
      <button
        type="button"
        title="Expand +6 basic moves (U, R, F, D, L, B) from this state"
        onClick={(e) => {
          e.stopPropagation();
          expandNode(stateId, BASIC_MOVES);
        }}
        className={`nodrag nopan absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full border border-slate-700 bg-slate-900 text-slate-300 shadow-md transition hover:border-cyan-400 hover:bg-cyan-500/20 hover:text-cyan-200 ${
          isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
        }`}
      >
        <Plus className="h-3 w-3" />
      </button>
    </div>
  );
});

StateNode.displayName = 'StateNode';
