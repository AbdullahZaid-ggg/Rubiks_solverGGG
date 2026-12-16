import React, { useMemo } from 'react';
import {
  Award,
  BarChart3,
  CheckCircle2,
  Circle,
  Compass,
  Flame,
  Gauge,
  GraduationCap,
  Sparkles,
  Target,
  Timer,
  TrendingUp,
} from 'lucide-react';
import { ALL_ALGS, F2L_ALGS, OLL_ALGS, PLL_ALGS } from '../algs';
import { formatTimeMs } from '../speedcube/puzzles';
import {
  IDEAL_CFOP_RATIOS,
  analyzeSpeedcubePerformance,
  computeSessionStats,
} from '../speedcube/stats';
import { useSpeedcubeStore, type TrainingGoal } from '../store/useSpeedcubeStore';

interface TrainingDrill {
  id: string;
  phase: 'Cross' | 'F2L' | 'OLL' | 'PLL' | 'Look-Ahead' | 'TPS' | 'Timed';
  title: string;
  durationMin: number;
  description: string;
  actionView: 'timer' | 'academy' | 'graph';
  actionLabel: string;
}

const GOALS: TrainingGoal[] = ['Sub-30', 'Sub-20', 'Sub-15', 'Sub-12', 'Sub-10', 'Sub-8'];

function buildPersonalizedPlan(
  goal: TrainingGoal,
  weakestPhase: 'Cross' | 'F2L' | 'OLL' | 'PLL' | null
): TrainingDrill[] {
  const bpmTarget =
    goal === 'Sub-30'
      ? 100
      : goal === 'Sub-20'
        ? 125
        : goal === 'Sub-15'
          ? 150
          : goal === 'Sub-12'
            ? 175
            : goal === 'Sub-10'
              ? 195
              : 215;

  const algFocus =
    goal === 'Sub-30'
      ? '2-Look OLL (7 Cross cases) & 2-Look PLL (Ua, Ub, H, Z, Aa, E)'
      : goal === 'Sub-20'
        ? 'Full 21 PLL (T, Jb, Y, F, R, G-Perms) + Intuitive Rotationless F2L'
        : goal === 'Sub-15'
          ? 'Full 57 OLL + Back-Slot F2L & 2-Sided PLL Recognition'
          : goal === 'Sub-12'
            ? 'Zero-Regrip F2L Inserts + RUD G-Perms + First COLL Subsets (U/T/H)'
            : 'Full COLL + High-Frequency T/U/H ZBLL + Cross+1 Inspection';

  const plan: TrainingDrill[] = [
    {
      id: `drill-cross-${goal}`,
      phase: 'Cross',
      title: goal === 'Sub-10' || goal === 'Sub-8' ? 'Blind Cross + 1st Pair Planning' : 'Blind 8-Move Bottom Cross',
      durationMin: 10,
      description:
        goal === 'Sub-10' || goal === 'Sub-8'
          ? 'Use unlimited inspection to trace all 4 Cross edges + your 1st F2L corner/edge, then execute blind.'
          : 'Plan the entire White Cross on D in ≤8 moves during 15s inspection and execute with eyes closed (10 reps).',
      actionView: 'timer',
      actionLabel: 'Practice in Timer',
    },
    {
      id: `drill-lookahead-${goal}`,
      phase: 'Look-Ahead',
      title: `Metronome Zero-Pause F2L (${bpmTarget} BPM)`,
      durationMin: 15,
      description: `Turn strictly at 1 move per beat (${bpmTarget} BPM) with ZERO pauses between F2L pairs. Never watch the pair you are inserting!`,
      actionView: 'academy',
      actionLabel: 'Open Metronome Lab',
    },
    {
      id: `drill-algs-${goal}`,
      phase: weakestPhase === 'OLL' ? 'OLL' : 'PLL',
      title: `Algorithm Mastery: ${algFocus}`,
      durationMin: 15,
      description:
        'Learn 2 new cases or drill 5 existing cases in the 3D Fingertrick Workbench until 0 regrips and instant recognition.',
      actionView: 'academy',
      actionLabel: 'Open CFOP Academy',
    },
    {
      id: `drill-tps-${goal}`,
      phase: 'TPS',
      title: 'Zero-Regrip Fingertrick & TPS Bursts',
      durationMin: 10,
      description:
        'Drill Sexy×6, Sune, T-Perm, and Jb-Perm focusing on U2 double-flicks, thumb F′, and ring-finger D/M moves without dropping Home Grip.',
      actionView: 'academy',
      actionLabel: 'Drill Fingertricks',
    },
    {
      id: `drill-ao12-${goal}`,
      phase: 'Timed',
      title: 'Focused CFOP Split Ao12 Session',
      durationMin: 15,
      description:
        'Run a 12-solve session with CFOP Splits enabled in the Timer so the Analyzer measures your exact Cross/F2L/OLL/PLL bottlenecks.',
      actionView: 'timer',
      actionLabel: 'Start Split Ao12',
    },
  ];

  // Prioritize weakest phase drill to the top if detected!
  if (weakestPhase) {
    plan.sort((a, b) => {
      if (a.phase === weakestPhase && b.phase !== weakestPhase) return -1;
      if (b.phase === weakestPhase && a.phase !== weakestPhase) return 1;
      return 0;
    });
  }

  return plan;
}

export const AnalyticsAndPlanner: React.FC = () => {
  const sessions = useSpeedcubeStore((s) => s.sessions);
  const activeSessionId = useSpeedcubeStore((s) => s.activeSessionId);
  const algMastery = useSpeedcubeStore((s) => s.algMastery);
  const trainingGoal = useSpeedcubeStore((s) => s.trainingGoal);
  const setTrainingGoal = useSpeedcubeStore((s) => s.setTrainingGoal);
  const completedDrillsByDate = useSpeedcubeStore((s) => s.completedDrillsByDate);
  const toggleDrillCompletion = useSpeedcubeStore((s) => s.toggleDrillCompletion);
  const setActiveView = useSpeedcubeStore((s) => s.setActiveView);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) ?? sessions[0],
    [sessions, activeSessionId]
  );

  const solves = activeSession?.solves ?? [];
  const stats = useMemo(() => computeSessionStats(solves), [solves]);
  const diagnosis = useMemo(() => analyzeSpeedcubePerformance(solves), [solves]);

  const todayKey = new Date().toISOString().slice(0, 10);
  const completedToday = completedDrillsByDate[todayKey] ?? [];

  const plan = useMemo(
    () => buildPersonalizedPlan(trainingGoal, diagnosis?.weakestPhase ?? null),
    [trainingGoal, diagnosis?.weakestPhase]
  );

  const masteryCounts = useMemo(() => {
    const countMastered = (list: readonly { id: string }[]) =>
      list.filter((a) => algMastery[a.id] === 'mastered').length;
    return {
      f2l: { done: countMastered(F2L_ALGS), total: F2L_ALGS.length },
      oll: { done: countMastered(OLL_ALGS), total: OLL_ALGS.length },
      pll: { done: countMastered(PLL_ALGS), total: PLL_ALGS.length },
      all: { done: countMastered(ALL_ALGS), total: ALL_ALGS.length },
    };
  }, [algMastery]);

  const totalPlanMin = plan.reduce((acc, d) => acc + d.durationMin, 0);
  const completedCount = plan.filter((d) => completedToday.includes(d.id)).length;

  return (
    <div className="h-full w-full overflow-y-auto bg-[#060a13] p-5">
      <div className="mx-auto flex max-w-6xl flex-col gap-5">
        {/* Top Hero Banner */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800/90 bg-gradient-to-r from-[#0b1326] via-[#0a1120] to-[#081520] p-5">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-cyan-400" />
              <span className="font-mono text-xs font-semibold uppercase tracking-wider text-cyan-300">
                Synced Solve Analyzer &amp; Speedcubing Coach
              </span>
            </div>
            <h2 className="mt-1 text-xl font-bold text-white">
              Session: {activeSession?.name} ({solves.length} solves)
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Live telemetry synced from your Timer sessions, CFOP phase splits, and Algorithm Academy progress.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-semibold text-slate-400">Target Goal:</span>
            {GOALS.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setTrainingGoal(g)}
                className={`rounded-lg px-2.5 py-1.5 font-mono text-xs font-bold transition ${
                  trainingGoal === g
                    ? 'bg-emerald-500 text-slate-950 shadow-[0_0_14px_rgba(16,185,129,0.35)]'
                    : 'border border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>

        {/* KPI Cards Row */}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <Timer className="h-3.5 w-3.5 text-cyan-400" />
              Session Mean / ao12
            </div>
            <div className="mt-1.5 font-mono text-2xl font-bold text-white">
              {formatTimeMs(stats.sessionMean)}
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-emerald-300">
              Best ao12: {formatTimeMs(stats.bestAo12)}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <Gauge className="h-3.5 w-3.5 text-indigo-400" />
              Estimated TPS
            </div>
            <div className="mt-1.5 font-mono text-2xl font-bold text-cyan-300">
              {diagnosis ? `${diagnosis.estimatedTps.toFixed(2)}` : '—'}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-400">
              {diagnosis ? diagnosis.currentTier : 'Complete solves to measure'}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
              Consistency Index
            </div>
            <div className="mt-1.5 font-mono text-2xl font-bold text-emerald-300">
              {diagnosis ? `${diagnosis.consistencyPct}%` : '—'}
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-slate-400">
              Std Dev: {stats.stdDevMs ? `${(stats.stdDevMs / 1000).toFixed(2)}s` : '—'}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <GraduationCap className="h-3.5 w-3.5 text-amber-400" />
              Academy Mastery
            </div>
            <div className="mt-1.5 font-mono text-2xl font-bold text-amber-300">
              {masteryCounts.all.done}
              <span className="text-sm text-slate-500">/{masteryCounts.all.total}</span>
            </div>
            <div className="mt-0.5 font-mono text-[10px] text-slate-400">
              F2L {masteryCounts.f2l.done}/41 • OLL {masteryCounts.oll.done}/57 • PLL {masteryCounts.pll.done}/21
            </div>
          </div>
        </div>

        {/* Main 2-Column Content: CFOP Split Analyzer + Personalized Daily Training Plan */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left 5 cols: CFOP Phase Breakdown & AI Coach Insights */}
          <div className="flex flex-col gap-4 lg:col-span-5">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                  <BarChart3 className="h-4 w-4 text-cyan-400" />
                  CFOP Split Ratio vs. Ideal Benchmark
                </h3>
                {diagnosis && (
                  <span className="rounded bg-rose-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-rose-300">
                    Focus: {diagnosis.weakestPhase}
                  </span>
                )}
              </div>

              {diagnosis ? (
                <div className="mt-4 space-y-3.5">
                  {[
                    {
                      label: 'Cross',
                      actual: diagnosis.actualRatios.cross,
                      ideal: IDEAL_CFOP_RATIOS.cross,
                      ms: diagnosis.avgSplitMs.crossMs,
                      color: 'bg-cyan-400',
                    },
                    {
                      label: 'F2L (4 Pairs)',
                      actual: diagnosis.actualRatios.f2l,
                      ideal: IDEAL_CFOP_RATIOS.f2l,
                      ms: diagnosis.avgSplitMs.f2lMs,
                      color: 'bg-indigo-400',
                    },
                    {
                      label: 'OLL',
                      actual: diagnosis.actualRatios.oll,
                      ideal: IDEAL_CFOP_RATIOS.oll,
                      ms: diagnosis.avgSplitMs.ollMs,
                      color: 'bg-amber-400',
                    },
                    {
                      label: 'PLL',
                      actual: diagnosis.actualRatios.pll,
                      ideal: IDEAL_CFOP_RATIOS.pll,
                      ms: diagnosis.avgSplitMs.pllMs,
                      color: 'bg-emerald-400',
                    },
                  ].map((row) => (
                    <div key={row.label}>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-200">{row.label}</span>
                        <span className="font-mono text-[11px] text-slate-300">
                          {formatTimeMs(row.ms)}s{' '}
                          <span className="text-slate-500">
                            ({(row.actual * 100).toFixed(1)}% vs ideal {(row.ideal * 100).toFixed(0)}%)
                          </span>
                        </span>
                      </div>
                      <div className="relative mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-950">
                        <div
                          className={`h-full rounded-full ${row.color}`}
                          style={{ width: `${Math.min(100, row.actual * 100)}%` }}
                        />
                        {/* Ideal marker line */}
                        <div
                          title={`Ideal: ${(row.ideal * 100).toFixed(1)}%`}
                          className="absolute top-0 h-full w-0.5 bg-white/80"
                          style={{ left: `${row.ideal * 100}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="mt-4 rounded-xl border border-dashed border-slate-800 p-6 text-center text-xs text-slate-500">
                  <p>Record solves in the csTimer tab (enable &ldquo;CFOP Splits&rdquo; for exact phase timing) to unlock your live split diagnosis.</p>
                  <button
                    type="button"
                    onClick={() => setActiveView('timer')}
                    className="mt-3 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-cyan-400"
                  >
                    Go to csTimer Workspace
                  </button>
                </div>
              )}
            </div>

            {/* Coach Diagnostic Insights */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
              <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                <Compass className="h-4 w-4 text-emerald-400" />
                Actionable Improvement Diagnostics
              </h3>
              <ul className="mt-3 space-y-2 text-xs text-slate-300">
                {(
                  diagnosis?.insights ?? [
                    'Start by logging an Ao5 or Ao12 in the Timer tab — or turn on CFOP Splits to pinpoint your exact weakest phase.',
                    'Use the CFOP Academy to master 0-regrip Home Grip fingertricks and trigger chunking.',
                    'Push tricky scrambles into the 3D State-Space Graph to inspect Kociemba shortest-path solutions.',
                  ]
                ).map((tip, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2 rounded-lg border border-slate-800/80 bg-slate-950/70 p-2.5"
                  >
                    <Flame className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                    <span className="leading-relaxed">{tip}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Right 7 cols: Personalized Daily Training Plan */}
          <div className="flex flex-col gap-4 lg:col-span-7">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                    <Target className="h-4 w-4 text-emerald-400" />
                    Personalized Daily Plan — Road to {trainingGoal}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {totalPlanMin} min structured workout • Automatically prioritized for your weakest phase
                  </p>
                </div>

                <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-950/30 px-2.5 py-1 font-mono text-xs text-emerald-300">
                  <Award className="h-3.5 w-3.5" />
                  <span>
                    {completedCount}/{plan.length} Done Today
                  </span>
                </div>
              </div>

              <div className="mt-4 space-y-2.5">
                {plan.map((drill) => {
                  const done = completedToday.includes(drill.id);
                  return (
                    <div
                      key={drill.id}
                      className={`flex items-start justify-between gap-3 rounded-xl border p-3 transition ${
                        done
                          ? 'border-emerald-500/40 bg-emerald-950/20'
                          : 'border-slate-800 bg-slate-950/75 hover:border-slate-700'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleDrillCompletion(drill.id)}
                        className="mt-0.5 shrink-0 text-slate-400 hover:text-emerald-400"
                      >
                        {done ? (
                          <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                        ) : (
                          <Circle className="h-5 w-5" />
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-xs font-bold ${
                              done ? 'text-emerald-300 line-through opacity-80' : 'text-white'
                            }`}
                          >
                            {drill.title}
                          </span>
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
                            {drill.phase}
                          </span>
                          <span className="font-mono text-[10px] text-slate-500">
                            {drill.durationMin} min
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-400">
                          {drill.description}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => setActiveView(drill.actionView)}
                        className="shrink-0 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 transition hover:border-cyan-400 hover:text-cyan-200"
                      >
                        {drill.actionLabel}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
