import React, { useEffect } from 'react';
import { Undo2, Shuffle, Keyboard } from 'lucide-react';
import {
  FACES,
  FACE_HEX,
  UI_MOVES_BY_FACE,
  generateRandomScramble,
  type Face,
  type Move,
} from '../cube';
import { useCubeGraphStore } from '../store/useCubeGraphStore';

export const MoveControls: React.FC = () => {
  const applyMoveFromActive = useCubeGraphStore((s) => s.applyMoveFromActive);
  const undoLastMove = useCubeGraphStore((s) => s.undoLastMove);
  const historyLen = useCubeGraphStore((s) => s.history.length);
  const isAnimatingSequence = useCubeGraphStore((s) => s.isAnimatingSequence);

  // Keyboard shortcuts: U, R, F, D, L, B (Shift for prime ')
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      const key = e.key.toUpperCase();
      if (['U', 'R', 'F', 'D', 'L', 'B'].includes(key)) {
        e.preventDefault();
        const move = (e.shiftKey ? `${key}'` : key) as Move;
        applyMoveFromActive(move);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [applyMoveFromActive]);

  const handleQuickScramble = () => {
    const moves = generateRandomScramble(6);
    for (const m of moves) {
      applyMoveFromActive(m, { animate: false });
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
          <Keyboard className="h-3.5 w-3.5 text-slate-500" />
          <span>
            Keys <kbd className="rounded bg-slate-800 px-1 font-mono text-[10px] text-slate-200">U R F D L B</kbd>{' '}
            (+<kbd className="rounded bg-slate-800 px-1 font-mono text-[10px] text-slate-200">Shift</kbd> for ′)
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={historyLen === 0 || isAnimatingSequence}
            onClick={undoLastMove}
            className="flex items-center gap-1 rounded-md border border-slate-800 bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-300 transition hover:border-slate-700 hover:bg-slate-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Undo2 className="h-3 w-3" />
            Undo
          </button>
          <button
            type="button"
            disabled={isAnimatingSequence}
            onClick={handleQuickScramble}
            className="flex items-center gap-1 rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2 py-1 text-[11px] font-medium text-cyan-300 transition hover:border-cyan-400/50 hover:bg-cyan-500/20 disabled:opacity-40"
          >
            <Shuffle className="h-3 w-3" />
            +6 Random
          </button>
        </div>
      </div>

      {/* 18-Move HTM Grid (6 Faces x 3 Turns) */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {FACES.map((face: Face) => {
          const moves = UI_MOVES_BY_FACE[face];
          return (
            <div
              key={face}
              className="flex flex-col gap-1.5 rounded-lg border border-slate-800/90 bg-slate-900/60 p-2"
            >
              <div className="flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-sm border border-black/30"
                  style={{ backgroundColor: FACE_HEX[face] }}
                />
                <span className="font-mono text-[11px] font-semibold text-slate-300">
                  {face} Face
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1">
                {moves.map((m) => (
                  <button
                    key={m}
                    type="button"
                    disabled={isAnimatingSequence}
                    onClick={() => applyMoveFromActive(m)}
                    className="rounded-md border border-slate-700/80 bg-slate-950/90 py-1.5 font-mono text-xs font-bold text-slate-100 transition hover:border-cyan-400/60 hover:bg-cyan-500/15 hover:text-cyan-200 active:scale-95 disabled:opacity-40"
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
