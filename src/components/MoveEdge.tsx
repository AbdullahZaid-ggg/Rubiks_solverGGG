import React from 'react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  useInternalNode,
  type Edge,
  type EdgeProps,
} from '@xyflow/react';
import { FACE_HEX, MOVE_META, type Move } from '../cube';

export interface MoveEdgeData extends Record<string, unknown> {
  move: Move;
  inSolution: boolean;
  isActiveStep: boolean;
  /** Offset curve curvature when parallel/bidirectional edges exist */
  curveOffset: number;
}

export type MoveFlowEdge = Edge<MoveEdgeData, 'moveEdge'>;

function getRectIntersection(
  centerA: { x: number; y: number },
  w: number,
  h: number,
  centerB: { x: number; y: number }
): { x: number; y: number } {
  const dx = centerB.x - centerA.x;
  const dy = centerB.y - centerA.y;
  if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) {
    return centerA;
  }

  const hw = w / 2 + 4;
  const hh = h / 2 + 4;
  const tx = Math.abs(dx) > 0.001 ? hw / Math.abs(dx) : Infinity;
  const ty = Math.abs(dy) > 0.001 ? hh / Math.abs(dy) : Infinity;
  const t = Math.min(tx, ty);

  return {
    x: centerA.x + dx * t,
    y: centerA.y + dy * t,
  };
}

export const MoveEdge: React.FC<EdgeProps<MoveFlowEdge>> = ({
  id,
  source,
  target,
  data,
  markerEnd,
}) => {
  const sourceNode = useInternalNode(source);
  const targetNode = useInternalNode(target);

  if (!sourceNode || !targetNode) return null;

  const sw = sourceNode.measured?.width ?? 144;
  const sh = sourceNode.measured?.height ?? 64;
  const tw = targetNode.measured?.width ?? 144;
  const th = targetNode.measured?.height ?? 64;

  const sCenter = {
    x: sourceNode.internals.positionAbsolute.x + sw / 2,
    y: sourceNode.internals.positionAbsolute.y + sh / 2,
  };
  const tCenter = {
    x: targetNode.internals.positionAbsolute.x + tw / 2,
    y: targetNode.internals.positionAbsolute.y + th / 2,
  };

  const start = getRectIntersection(sCenter, sw, sh, tCenter);
  const end = getRectIntersection(tCenter, tw, th, sCenter);

  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;

  const offset = data?.curveOffset ?? 0;
  const midX = (start.x + end.x) / 2 + nx * offset;
  const midY = (start.y + end.y) / 2 + ny * offset;

  // Quadratic bezier path
  const path =
    Math.abs(offset) < 1
      ? `M ${start.x},${start.y} L ${end.x},${end.y}`
      : `M ${start.x},${start.y} Q ${midX},${midY} ${end.x},${end.y}`;

  // Point at t = 0.5 on quadratic bezier
  const labelX = 0.25 * start.x + 0.5 * midX + 0.25 * end.x;
  const labelY = 0.25 * start.y + 0.5 * midY + 0.25 * end.y;

  const move = data?.move ?? 'R';
  const inSolution = Boolean(data?.inSolution);
  const isActiveStep = Boolean(data?.isActiveStep);
  const faceHex = FACE_HEX[MOVE_META[move].face];

  const strokeColor = inSolution
    ? isActiveStep
      ? '#22d3ee'
      : '#34d399'
    : '#475569';

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        style={{
          stroke: strokeColor,
          strokeWidth: inSolution ? (isActiveStep ? 3.2 : 2.6) : 1.5,
          strokeDasharray: inSolution ? '6 4' : undefined,
          filter: inSolution
            ? 'drop-shadow(0 0 6px rgba(52, 211, 153, 0.55))'
            : undefined,
        }}
      />
      <EdgeLabelRenderer>
        <div
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            pointerEvents: 'all',
          }}
          className={`nodrag nopan select-none rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none shadow-sm transition ${
            inSolution
              ? isActiveStep
                ? 'border-cyan-400 bg-cyan-950/95 text-cyan-200 shadow-[0_0_10px_rgba(34,211,238,0.5)]'
                : 'border-emerald-400/80 bg-emerald-950/95 text-emerald-200'
              : 'border-slate-700/90 bg-slate-950/90 text-slate-200 hover:border-slate-500'
          }`}
        >
          <span
            className="mr-1 inline-block h-1.5 w-1.5 rounded-full align-middle"
            style={{ backgroundColor: faceHex }}
          />
          {move}
        </div>
      </EdgeLabelRenderer>
    </>
  );
};
