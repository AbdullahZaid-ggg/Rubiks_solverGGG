import React, { useMemo, useRef, useState } from 'react';
import { Dices, Play, Square, AlertCircle } from 'lucide-react';
import {
  PRESET_ALGORITHMS,
  generateRandomScramble,
  parseMoveSequence,
  type Move,
} from '../cube';
import { useCubeGraphStore } from '../store/useCubeGraphStore';

type PlaybackSpeed = 'normal' | 'fast' | 'instant';

const SPEED_CONFIG: Record<PlaybackSpeed, { label: string; delayMs: number; animMs: number }> = {
  normal: { label: 'Smooth', delayMs: 280, animMs: 210 },
  fast: { label: 'Fast', delayMs: 130, animMs: 95 },
  instant: { label: 'Instant', delayMs: 0, animMs: 0 },
};

export const ScramblePanel: React.FC = () => {
  const applyMoveFromActive = useCubeGraphStore((s) => s.applyMoveFromActive);
  const isAnimatingSequence = useCubeGraphStore((s) => s.isAnimatingSequence);
  const setIsAnimatingSequence = useCubeGraphStore((s) => s.setIsAnimatingSequence);
  const showToast = useCubeGraphStore((s) => s.showToast);

  const [input, setInput] = useState("R U R' U' F2");
  const [speed, setSpeed] = useState<PlaybackSpeed>('normal');
  const [stepProgress, setStepProgress] = useState<{ current: number; total: number } | null>(null);
  const cancelRef = useRef(false);

  const parsed = useMemo(() => parseMoveSequence(input), [input]);

  const executeSequence = async (moves: Move[]) => {
    if (moves.length === 0) return;

    const cfg = SPEED_CONFIG[speed];
    if (cfg.delayMs === 0) {
      for (const m of moves) {
        applyMoveFromActive(m, { animate: false });
      }
      showToast(`Generated ${moves.length}-move path in graph`, 'success');
      return;
    }

    cancelRef.current = false;
    setIsAnimatingSequence(true);
    setStepProgress({ current: 0, total: moves.length });

    for (let i = 0; i < moves.length; i++) {
      if (cancelRef.current) break;
      setStepProgress({ current: i + 1, total: moves.length });
      applyMoveFromActive(moves[i], { animate: true, durationMs: cfg.animMs });
      await new Promise((r) => setTimeout(r, cfg.delayMs));
    }

    setIsAnimatingSequence(false);
    setStepProgress(null);
  };

  const handleStop = () => {
    cancelRef.current = true;
    setIsAnimatingSequence(false);
    setStepProgress(null);
  };

  const handleGenerateRandom = (len: number) => {
    const seq = generateRandomScramble(len);
    setInput(seq.join(' '));
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <label
            htmlFor="scramble-input"
            className="text-[11px] font-semibold uppercase tracking-wider text-slate-400"
          >
            WCA Algorithm / Scramble
          </label>
          <div className="flex items-center gap-1">
            <span className="text-[10px] text-slate-500">Random:</span>
            {[6, 12, 20].map((len) => (
              <button
                key={len}
                type="button"
                disabled={isAnimatingSequence}
                onClick={() => handleGenerateRandom(len)}
                className="flex items-center gap-0.5 rounded border border-slate-800 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-slate-300 transition hover:border-cyan-500/40 hover:text-cyan-200 disabled:opacity-40"
              >
                <Dices className="h-2.5 w-2.5" />
                {len}
              </button>
            ))}
          </div>
        </div>

        <input
          id="scramble-input"
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="e.g. R U R' U' F2 D' L2 B"
          spellCheck={false}
          className="w-full rounded-lg border border-slate-700/90 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-cyan-400 focus:outline-none focus:ring-1 focus:ring-cyan-400/40"
        />

        {parsed.error && (
          <div className="flex items-start gap-1.5 rounded-md border border-rose-500/30 bg-rose-950/40 px-2.5 py-1.5 text-[11px] text-rose-300">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{parsed.error}</span>
          </div>
        )}
      </div>

      {/* Speed selector + Run button */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center overflow-hidden rounded-lg border border-slate-800 bg-slate-950">
          {(['normal', 'fast', 'instant'] as PlaybackSpeed[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setSpeed(mode)}
              className={`px-2.5 py-1.5 text-[11px] font-medium transition ${
                speed === mode
                  ? 'bg-cyan-500/20 text-cyan-200'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {SPEED_CONFIG[mode].label}
            </button>
          ))}
        </div>

        {isAnimatingSequence ? (
          <button
            type="button"
            onClick={handleStop}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-rose-500/50 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/25"
          >
            <Square className="h-3.5 w-3.5 fill-current" />
            Stop ({stepProgress?.current}/{stepProgress?.total})
          </button>
        ) : (
          <button
            type="button"
            disabled={Boolean(parsed.error) || parsed.moves.length === 0}
            onClick={() => executeSequence(parsed.moves)}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 shadow-[0_0_18px_rgba(6,182,212,0.3)] transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            Animate Path ({parsed.moves.length} moves)
          </button>
        )}
      </div>

      {/* Preset Algorithms */}
      <div className="flex flex-col gap-1.5">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Group-Theory Presets
        </span>
        <div className="grid grid-cols-2 gap-1.5">
          {PRESET_ALGORITHMS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              disabled={isAnimatingSequence}
              onClick={() => setInput(preset.moves)}
              title={`${preset.description}\n${preset.moves}`}
              className="flex flex-col items-start rounded-lg border border-slate-800/90 bg-slate-900/60 px-2.5 py-1.5 text-left transition hover:border-cyan-500/40 hover:bg-slate-900 disabled:opacity-40"
            >
              <span className="text-[11px] font-semibold text-slate-200">{preset.label}</span>
              <span className="w-full truncate font-mono text-[10px] text-slate-500">
                {preset.moves}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
