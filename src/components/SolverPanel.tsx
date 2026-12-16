import React, { useEffect, useState } from 'react';
import {
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Loader2,
  Pause,
  Play,
  Sparkles,
  X,
} from 'lucide-react';
import { isSolved } from '../cube';
import type { SolverStrategy } from '../solver';
import { useCubeGraphStore } from '../store/useCubeGraphStore';

const STRATEGIES: { value: SolverStrategy; label: string; desc: string }[] = [
  {
    value: 'auto',
    label: 'Auto (Recommended)',
    desc: 'Optimal Bidirectional BFS (≤6) → Kociemba Two-Phase IDA* (≤20)',
  },
  {
    value: 'bfs',
    label: 'Bidirectional BFS',
    desc: 'Exact shortest path guarantee for nearby states (depth ≤6)',
  },
  {
    value: 'two-phase',
    label: 'Kociemba Two-Phase',
    desc: 'IDA* with coset pruning tables targeting ≤20 HTM moves',
  },
];

export const SolverPanel: React.FC = () => {
  const activeNodeId = useCubeGraphStore((s) => s.activeNodeId);
  const solverStrategy = useCubeGraphStore((s) => s.solverStrategy);
  const setSolverStrategy = useCubeGraphStore((s) => s.setSolverStrategy);
  const isSolving = useCubeGraphStore((s) => s.isSolving);
  const solution = useCubeGraphStore((s) => s.solution);
  const solverError = useCubeGraphStore((s) => s.solverError);
  const findShortestPathToSolved = useCubeGraphStore((s) => s.findShortestPathToSolved);
  const stepSolution = useCubeGraphStore((s) => s.stepSolution);
  const clearSolution = useCubeGraphStore((s) => s.clearSolution);

  const [isPlaying, setIsPlaying] = useState(false);
  const alreadySolved = isSolved(activeNodeId);

  // Stop auto-playback when reaching the end or clearing solution
  useEffect(() => {
    if (!isPlaying || !solution) return;
    if (solution.currentStep >= solution.moves.length) {
      setIsPlaying(false);
      return;
    }

    const timer = setTimeout(() => {
      stepSolution(solution.currentStep + 1);
    }, 380);
    return () => clearTimeout(timer);
  }, [isPlaying, solution, stepSolution]);

  useEffect(() => {
    if (!solution) setIsPlaying(false);
  }, [solution]);

  return (
    <div className="flex flex-col gap-3">
      {/* Strategy Selector */}
      <div className="flex flex-col gap-1.5">
        <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          <Cpu className="h-3 w-3 text-cyan-400" />
          Solver Engine Strategy
        </span>
        <div className="grid grid-cols-3 gap-1.5">
          {STRATEGIES.map((s) => {
            const active = solverStrategy === s.value;
            return (
              <button
                key={s.value}
                type="button"
                onClick={() => setSolverStrategy(s.value)}
                title={s.desc}
                className={`rounded-lg border px-2 py-1.5 text-left transition ${
                  active
                    ? 'border-cyan-400/70 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                <div className="text-[11px] font-semibold leading-tight">{s.label.split(' ')[0]}</div>
                <div className="mt-0.5 truncate text-[9px] opacity-75">
                  {s.value === 'auto'
                    ? 'BFS → IDA*'
                    : s.value === 'bfs'
                      ? 'Exact ≤6'
                      : '≤20 moves'}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Primary Solve CTA */}
      <button
        type="button"
        disabled={isSolving || alreadySolved}
        onClick={() => {
          setIsPlaying(false);
          void findShortestPathToSolved();
        }}
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-emerald-500 to-cyan-500 px-3 py-2 text-xs font-bold text-slate-950 shadow-[0_0_22px_rgba(16,185,129,0.28)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
      >
        {isSolving ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Searching State-Space...
          </>
        ) : alreadySolved ? (
          <>
            <Sparkles className="h-4 w-4" />
            Already at Solved Identity State
          </>
        ) : (
          <>
            <Sparkles className="h-4 w-4" />
            Find Shortest Path to Solved
          </>
        )}
      </button>

      {solverError && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-2.5 py-2 text-[11px] text-rose-200">
          {solverError}
        </div>
      )}

      {/* Solution Telemetry & Stepper */}
      {solution && solution.moves.length > 0 && (
        <div className="flex flex-col gap-2.5 rounded-xl border border-emerald-500/35 bg-slate-900/80 p-2.5">
          <div className="flex items-center justify-between">
            <div className="flex flex-col">
              <span className="text-xs font-bold text-emerald-300">
                {solution.moves.length}-Move Path Highlighted
              </span>
              <span className="font-mono text-[10px] text-slate-400">
                {solution.algorithmUsed} • {solution.nodesExplored.toLocaleString()} states •{' '}
                {solution.durationMs.toFixed(1)}ms
              </span>
            </div>
            <button
              type="button"
              onClick={clearSolution}
              title="Clear highlighted solution"
              className="rounded p-1 text-slate-400 transition hover:bg-slate-800 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Clickable move chips */}
          <div className="flex flex-wrap gap-1">
            {solution.moves.map((move, idx) => {
              const isCompleted = idx < solution.currentStep;
              const isNext = idx === solution.currentStep;
              return (
                <button
                  key={`${move}-${idx}`}
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    stepSolution(idx + 1);
                  }}
                  className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-bold transition ${
                    isNext
                      ? 'border border-cyan-400 bg-cyan-500/25 text-cyan-200 shadow-[0_0_8px_rgba(34,211,238,0.4)]'
                      : isCompleted
                        ? 'border border-emerald-500/40 bg-emerald-500/20 text-emerald-300'
                        : 'border border-slate-700/80 bg-slate-950 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {move}
                </button>
              );
            })}
          </div>

          {/* Stepper Playback Controls */}
          <div className="flex items-center justify-between gap-1 border-t border-slate-800 pt-2">
            <span className="font-mono text-[11px] text-slate-400">
              Step{' '}
              <strong className="text-slate-100">{solution.currentStep}</strong> /{' '}
              {solution.moves.length}
            </span>

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={solution.currentStep === 0}
                onClick={() => {
                  setIsPlaying(false);
                  stepSolution(0);
                }}
                title="Jump to start of solution"
                className="rounded-md border border-slate-800 bg-slate-950 p-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-white disabled:opacity-35"
              >
                <ChevronFirst className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={solution.currentStep === 0}
                onClick={() => {
                  setIsPlaying(false);
                  stepSolution(solution.currentStep - 1);
                }}
                title="Previous step"
                className="rounded-md border border-slate-800 bg-slate-950 p-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-white disabled:opacity-35"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (solution.currentStep >= solution.moves.length) {
                    stepSolution(0);
                    setIsPlaying(true);
                  } else {
                    setIsPlaying((p) => !p);
                  }
                }}
                className="flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 transition hover:bg-emerald-500/25"
              >
                {isPlaying ? (
                  <>
                    <Pause className="h-3 w-3" /> Pause
                  </>
                ) : (
                  <>
                    <Play className="h-3 w-3 fill-current" /> Play
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={solution.currentStep >= solution.moves.length}
                onClick={() => {
                  setIsPlaying(false);
                  stepSolution(solution.currentStep + 1);
                }}
                title="Next step"
                className="rounded-md border border-slate-800 bg-slate-950 p-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-white disabled:opacity-35"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={solution.currentStep >= solution.moves.length}
                onClick={() => {
                  setIsPlaying(false);
                  stepSolution(solution.moves.length);
                }}
                title="Jump to Solved state"
                className="rounded-md border border-slate-800 bg-slate-950 p-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-white disabled:opacity-35"
              >
                <ChevronLast className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
