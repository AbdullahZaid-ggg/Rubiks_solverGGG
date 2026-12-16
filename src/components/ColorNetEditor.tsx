import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CopyCheck,
  Lock,
  Paintbrush,
  RotateCcw,
} from 'lucide-react';
import {
  FACES,
  FACE_HEX,
  SOLVED_FACELETS,
  validateAndParseFacelets,
  type Face,
} from '../cube';
import { useCubeGraphStore } from '../store/useCubeGraphStore';

interface FaceGridProps {
  face: Face;
  offset: number;
  stickers: Face[];
  onPaint: (index: number) => void;
  isPainting: boolean;
}

const FaceGrid: React.FC<FaceGridProps> = ({
  face,
  offset,
  stickers,
  onPaint,
  isPainting,
}) => {
  return (
    <div className="flex flex-col items-center">
      <div className="grid grid-cols-3 gap-[2px] rounded border border-slate-800 bg-slate-950 p-[2px]">
        {Array.from({ length: 9 }, (_, i) => {
          const idx = offset + i;
          const isCenter = i === 4;
          const col = stickers[idx];

          return (
            <button
              key={idx}
              type="button"
              disabled={isCenter}
              onMouseDown={() => !isCenter && onPaint(idx)}
              onMouseEnter={() => isPainting && !isCenter && onPaint(idx)}
              title={
                isCenter
                  ? `${face} Center (fixed reference frame)`
                  : `${face}${i} — click or drag to paint`
              }
              style={{ backgroundColor: FACE_HEX[col] }}
              className={`relative flex h-5 w-5 items-center justify-center rounded-[3px] transition-transform ${
                isCenter
                  ? 'cursor-default ring-1 ring-black/40'
                  : 'cursor-crosshair hover:scale-105 hover:ring-1 hover:ring-white'
              }`}
            >
              {isCenter && (
                <Lock className="h-2.5 w-2.5 text-slate-950/70 drop-shadow-[0_1px_1px_rgba(255,255,255,0.6)]" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export const ColorNetEditor: React.FC = () => {
  const activeNodeId = useCubeGraphStore((s) => s.activeNodeId);
  const setCustomState = useCubeGraphStore((s) => s.setCustomState);

  const [stickers, setStickers] = useState<Face[]>(() => activeNodeId.split('') as Face[]);
  const [brush, setBrush] = useState<Face>('R');
  const [isMouseDown, setIsMouseDown] = useState(false);

  const faceletString = useMemo(() => stickers.join(''), [stickers]);
  const validation = useMemo(() => validateAndParseFacelets(faceletString), [faceletString]);

  const counts = useMemo(() => {
    const c: Record<Face, number> = { U: 0, R: 0, F: 0, D: 0, L: 0, B: 0 };
    for (const s of stickers) c[s]++;
    return c;
  }, [stickers]);

  const handlePaint = (idx: number) => {
    if (idx % 9 === 4) return;
    setStickers((prev) => {
      if (prev[idx] === brush) return prev;
      const next = [...prev];
      next[idx] = brush;
      return next;
    });
  };

  const handleApplyToGraph = () => {
    if (!validation.valid) return;
    setCustomState(faceletString);
  };

  return (
    <div
      className="flex flex-col gap-2.5 select-none"
      onMouseDown={() => setIsMouseDown(true)}
      onMouseUp={() => setIsMouseDown(false)}
      onMouseLeave={() => setIsMouseDown(false)}
    >
      {/* Palette Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Paintbrush className="mr-1 h-3.5 w-3.5 text-slate-400" />
          {FACES.map((face) => {
            const count = counts[face];
            const isSelected = brush === face;
            const countOk = count === 9;
            return (
              <button
                key={face}
                type="button"
                onClick={() => setBrush(face)}
                className={`flex items-center gap-1 rounded-md border px-1.5 py-1 font-mono text-[10px] font-bold transition ${
                  isSelected
                    ? 'border-cyan-400 bg-slate-800 text-white ring-1 ring-cyan-400/50'
                    : 'border-slate-800 bg-slate-900/80 text-slate-300 hover:border-slate-700'
                }`}
              >
                <span
                  className="h-3 w-3 rounded-[3px] border border-black/30"
                  style={{ backgroundColor: FACE_HEX[face] }}
                />
                <span className={countOk ? 'text-slate-300' : 'text-amber-300'}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setStickers(activeNodeId.split('') as Face[])}
            title="Copy current 3D cube state into editor"
            className="rounded border border-slate-800 bg-slate-900 px-1.5 py-1 text-[10px] font-medium text-slate-300 transition hover:border-slate-700 hover:text-white"
          >
            Sync Active
          </button>
          <button
            type="button"
            onClick={() => setStickers(SOLVED_FACELETS.split('') as Face[])}
            title="Reset net to Solved state"
            className="flex items-center gap-0.5 rounded border border-slate-800 bg-slate-900 px-1.5 py-1 text-[10px] font-medium text-slate-300 transition hover:border-slate-700 hover:text-white"
          >
            <RotateCcw className="h-2.5 w-2.5" />
            Solved
          </button>
        </div>
      </div>

      {/* 2D Unfolded Cube Net */}
      <div className="flex items-center justify-center rounded-lg border border-slate-800/80 bg-slate-950/70 py-2.5">
        <div className="grid grid-cols-4 gap-1.5">
          {/* Row 1: _ U _ _ */}
          <div />
          <FaceGrid face="U" offset={0} stickers={stickers} onPaint={handlePaint} isPainting={isMouseDown} />
          <div />
          <div />

          {/* Row 2: L F R B */}
          <FaceGrid face="L" offset={36} stickers={stickers} onPaint={handlePaint} isPainting={isMouseDown} />
          <FaceGrid face="F" offset={18} stickers={stickers} onPaint={handlePaint} isPainting={isMouseDown} />
          <FaceGrid face="R" offset={9} stickers={stickers} onPaint={handlePaint} isPainting={isMouseDown} />
          <FaceGrid face="B" offset={45} stickers={stickers} onPaint={handlePaint} isPainting={isMouseDown} />

          {/* Row 3: _ D _ _ */}
          <div />
          <FaceGrid face="D" offset={27} stickers={stickers} onPaint={handlePaint} isPainting={isMouseDown} />
          <div />
          <div />
        </div>
      </div>

      {/* Real-time Solvability Validation & Action */}
      <div className="flex flex-col gap-2">
        {validation.valid ? (
          <div className="flex items-center gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-950/35 px-2.5 py-1.5 text-[11px] text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span>Solvable state verified (twist, flip &amp; parity invariants satisfied).</span>
          </div>
        ) : (
          <div className="flex flex-col gap-0.5 rounded-md border border-amber-500/35 bg-amber-950/35 px-2.5 py-1.5 text-[11px] text-amber-200">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
              <span>Unsolvable Configuration</span>
            </div>
            <ul className="ml-5 list-disc space-y-0.5 text-[10px] text-amber-200/90">
              {validation.errors.slice(0, 3).map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        <button
          type="button"
          disabled={!validation.valid}
          onClick={handleApplyToGraph}
          className="flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 shadow-[0_0_16px_rgba(16,185,129,0.28)] transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <CopyCheck className="h-3.5 w-3.5" />
          Set as Custom Graph Node
        </button>
      </div>
    </div>
  );
};
