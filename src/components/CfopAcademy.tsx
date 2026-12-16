import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Circle,
  Clock,
  ExternalLink,
  Eye,
  Flame,
  GraduationCap,
  Hand,
  Lightbulb,
  Play,
  RotateCcw,
  Search,
  Shuffle,
  SkipForward,
  Square,
  Volume2,
  Zap,
} from 'lucide-react';
import {
  ALG_CATEGORIES,
  ALL_ALGS,
  CFOP_LESSONS,
  algToPlayableMoves,
  analyzeAlgorithm,
  getSetupMovesForAlg,
  type AlgCategory,
  type AlgEntry,
  type SkillLevel,
} from '../algs';
import { SOLVED_FACELETS, applyMoves } from '../cube';
import { useCubeGraphStore } from '../store/useCubeGraphStore';
import { useSpeedcubeStore, type AlgMasteryStatus } from '../store/useSpeedcubeStore';
import { Cube3DViewport } from './Cube3D';

type AcademyTab = 'library' | 'curriculum' | 'lab';

export const CfopAcademy: React.FC = () => {
  const [subTab, setSubTab] = useState<AcademyTab>('library');
  const [category, setCategory] = useState<AlgCategory>('PLL');
  const [levelFilter, setLevelFilter] = useState<SkillLevel | 'All'>('All');
  const [search, setSearch] = useState('');
  const [selectedAlgId, setSelectedAlgId] = useState<string>('PLL-T');

  // 3D Playback state
  const [stepIdx, setStepIdx] = useState(0);
  const [isPlayingAlg, setIsPlayingAlg] = useState(false);
  const cancelPlayRef = useRef(false);

  // Look-Ahead Metronome Lab state
  const [bpm, setBpm] = useState(120);
  const [metronomeOn, setMetronomeOn] = useState(false);
  const [beatPulse, setBeatPulse] = useState(false);
  const [drillCase, setDrillCase] = useState<AlgEntry>(ALL_ALGS[0]);
  const [drillRevealed, setDrillRevealed] = useState(false);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const algMastery = useSpeedcubeStore((s) => s.algMastery);
  const cycleAlgMastery = useSpeedcubeStore((s) => s.cycleAlgMastery);
  const setActiveView = useSpeedcubeStore((s) => s.setActiveView);

  const resetGraph = useCubeGraphStore((s) => s.resetGraph);
  const setCustomState = useCubeGraphStore((s) => s.setCustomState);
  const applyMoveFromActive = useCubeGraphStore((s) => s.applyMoveFromActive);

  const filteredAlgs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ALL_ALGS.filter((a) => {
      if (a.category !== category) return false;
      if (levelFilter !== 'All' && a.level !== levelFilter) return false;
      if (q) {
        return (
          a.name.toLowerCase().includes(q) ||
          a.subset.toLowerCase().includes(q) ||
          a.alg.toLowerCase().includes(q) ||
          a.memoTip.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [category, levelFilter, search]);

  const selectedAlg: AlgEntry = useMemo(() => {
    return (
      ALL_ALGS.find((a) => a.id === selectedAlgId) ??
      filteredAlgs[0] ??
      ALL_ALGS[0]
    );
  }, [selectedAlgId, filteredAlgs]);

  const analysis = useMemo(() => analyzeAlgorithm(selectedAlg.alg), [selectedAlg.alg]);
  const playableMoves = useMemo(() => algToPlayableMoves(selectedAlg.alg), [selectedAlg.alg]);

  // Setup the 3D cube to show the exact pre-algorithm case whenever selectedAlg changes
  const loadCaseIntoCube = (alg: AlgEntry) => {
    cancelPlayRef.current = true;
    setIsPlayingAlg(false);
    setStepIdx(0);
    const setupMoves = getSetupMovesForAlg(alg.alg);
    const setupState = applyMoves(SOLVED_FACELETS, setupMoves);
    setCustomState(setupState);
  };

  useEffect(() => {
    if (subTab === 'library') {
      loadCaseIntoCube(selectedAlg);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedAlg.id, subTab]);

  // Metronome Web Audio ticker
  useEffect(() => {
    if (!metronomeOn) return;
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioContext();
    }
    const ctx = audioCtxRef.current;
    const intervalMs = Math.round(60000 / bpm);

    const playClick = () => {
      if (ctx.state === 'suspended') void ctx.resume();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(220, ctx.currentTime + 0.045);
      gain.gain.setValueAtTime(0.28, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.055);
      setBeatPulse(true);
      setTimeout(() => setBeatPulse(false), 90);
    };

    playClick();
    const id = window.setInterval(playClick, intervalMs);
    return () => window.clearInterval(id);
  }, [metronomeOn, bpm]);

  const handlePlayAlg = async () => {
    if (playableMoves.length === 0) return;
    loadCaseIntoCube(selectedAlg);
    await new Promise((r) => setTimeout(r, 80));

    cancelPlayRef.current = false;
    setIsPlayingAlg(true);

    for (let i = 0; i < playableMoves.length; i++) {
      if (cancelPlayRef.current) break;
      setStepIdx(i + 1);
      applyMoveFromActive(playableMoves[i], { animate: true, durationMs: 220 });
      await new Promise((r) => setTimeout(r, 310));
    }

    setIsPlayingAlg(false);
  };

  const handleStepNext = () => {
    if (stepIdx >= playableMoves.length) {
      loadCaseIntoCube(selectedAlg);
      return;
    }
    applyMoveFromActive(playableMoves[stepIdx], { animate: true, durationMs: 210 });
    setStepIdx((s) => s + 1);
  };

  const handlePushAlgToGraph = () => {
    const setupMoves = getSetupMovesForAlg(selectedAlg.alg);
    const setupState = applyMoves(SOLVED_FACELETS, setupMoves);
    resetGraph();
    setCustomState(setupState);
    for (const m of playableMoves) {
      applyMoveFromActive(m, { animate: false });
    }
    setActiveView('graph');
  };

  const handleNextDrill = () => {
    const pool = ALL_ALGS.filter((a) => a.category === category);
    const next = pool[Math.floor(Math.random() * pool.length)] ?? ALL_ALGS[0];
    setDrillCase(next);
    setDrillRevealed(false);
    loadCaseIntoCube(next);
  };

  const categoryMasteredCount = useMemo(() => {
    const inCat = ALL_ALGS.filter((a) => a.category === category);
    const mastered = inCat.filter((a) => algMastery[a.id] === 'mastered').length;
    const learning = inCat.filter((a) => algMastery[a.id] === 'learning').length;
    return { total: inCat.length, mastered, learning };
  }, [category, algMastery]);

  const masteryBadge = (status: AlgMasteryStatus | undefined) => {
    if (status === 'mastered') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
          <CheckCircle2 className="h-3 w-3" /> Mastered
        </span>
      );
    }
    if (status === 'learning') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
          <Flame className="h-3 w-3" /> Learning
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-400">
        <Circle className="h-3 w-3" /> New
      </span>
    );
  };

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#060a13]">
      {/* Academy Sub-Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/90 bg-[#090e1a] px-4 py-2.5">
        <div className="flex items-center gap-1.5">
          {[
            { id: 'library', label: 'Alg Library (F2L • OLL • PLL • COLL • ZBLL)', icon: GraduationCap },
            { id: 'curriculum', label: 'CFOP Beginner → Pro Guide', icon: BookOpen },
            { id: 'lab', label: 'Look-Ahead & TPS Lab', icon: Eye },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id as AcademyTab)}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                subTab === id
                  ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/50'
                  : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 font-mono text-[11px] text-slate-400">
          <span>
            {category}:{' '}
            <strong className="text-emerald-300">{categoryMasteredCount.mastered}</strong>/
            {categoryMasteredCount.total} mastered
          </span>
        </div>
      </div>

      {/* SUB-TAB 1: ALGORITHM LIBRARY & 3D COACH */}
      {subTab === 'library' && (
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          {/* Left: Category & Algorithm Browser */}
          <div className="flex h-[48%] w-full flex-col border-b border-slate-800/90 bg-[#080d18] lg:h-full lg:w-[440px] lg:border-b-0 lg:border-r xl:w-[480px]">
            {/* Category Pills */}
            <div className="flex flex-wrap gap-1 border-b border-slate-800/80 p-2.5">
              {ALG_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setCategory(cat.id);
                    const first = ALL_ALGS.find((a) => a.category === cat.id);
                    if (first) setSelectedAlgId(first.id);
                  }}
                  className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition ${
                    category === cat.id
                      ? 'bg-cyan-500 text-slate-950'
                      : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <span>{cat.label}</span>
                  <span
                    className={`rounded px-1 font-mono text-[9px] ${
                      category === cat.id ? 'bg-slate-950/20 text-slate-950' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {cat.count}
                  </span>
                </button>
              ))}
            </div>

            {/* Search & Skill Level Filter */}
            <div className="flex items-center gap-2 border-b border-slate-800/80 px-2.5 py-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search alg, shape, trigger (Sexy, Sune...)"
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 py-1.5 pl-8 pr-2.5 text-xs text-slate-100 placeholder:text-slate-600 focus:border-cyan-400 focus:outline-none"
                />
              </div>
              <select
                value={levelFilter}
                onChange={(e) => setLevelFilter(e.target.value as SkillLevel | 'All')}
                className="rounded-lg border border-slate-800 bg-slate-950 px-2 py-1.5 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
              >
                <option value="All">All Levels</option>
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
                <option value="Elite">Elite</option>
              </select>
            </div>

            {/* Scrollable Algorithm List */}
            <div className="min-h-0 flex-1 overflow-y-auto p-2">
              <div className="space-y-1.5">
                {filteredAlgs.map((alg) => {
                  const active = selectedAlg.id === alg.id;
                  const status = algMastery[alg.id];
                  return (
                    <div
                      key={alg.id}
                      onClick={() => setSelectedAlgId(alg.id)}
                      className={`cursor-pointer rounded-xl border p-2.5 transition ${
                        active
                          ? 'border-cyan-400/70 bg-cyan-500/10 shadow-[0_0_15px_rgba(34,211,238,0.12)]'
                          : 'border-slate-800/80 bg-slate-900/50 hover:border-slate-700 hover:bg-slate-900'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-xs font-bold text-slate-100">
                              {alg.name}
                            </span>
                            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-medium text-slate-400">
                              {alg.level}
                            </span>
                          </div>
                          <div className="mt-0.5 truncate font-mono text-[11px] text-cyan-300">
                            {alg.alg}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            cycleAlgMastery(alg.id);
                          }}
                          title="Click to cycle: New → Learning → Mastered"
                        >
                          {masteryBadge(status)}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right: 3D Algorithm Workbench + Grip/Fingertrick/Memo Breakdown */}
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
            {/* Top: Live 3D Cube Visualizer + Playback Bar */}
            <div className="relative h-[260px] shrink-0 border-b border-slate-800/90 lg:h-[300px]">
              <Cube3DViewport />

              {/* Floating Playback Bar */}
              <div className="absolute bottom-3 right-3 z-20 flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950/90 p-1.5 shadow-xl backdrop-blur-md">
                <button
                  type="button"
                  onClick={() => loadCaseIntoCube(selectedAlg)}
                  className="flex items-center gap-1 rounded-md border border-slate-800 bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-300 hover:text-white"
                >
                  <RotateCcw className="h-3 w-3" /> Setup
                </button>
                <button
                  type="button"
                  onClick={handleStepNext}
                  disabled={isPlayingAlg}
                  className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-200 hover:border-cyan-400 disabled:opacity-40"
                >
                  <SkipForward className="h-3 w-3" /> Step ({stepIdx}/{playableMoves.length})
                </button>
                <button
                  type="button"
                  onClick={() => void handlePlayAlg()}
                  disabled={isPlayingAlg}
                  className="flex items-center gap-1 rounded-md bg-cyan-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
                >
                  <Play className="h-3 w-3 fill-current" /> Play 3D
                </button>
                <button
                  type="button"
                  onClick={handlePushAlgToGraph}
                  title="Trace this algorithm as a path in the State-Space Graph"
                  className="flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25"
                >
                  <ExternalLink className="h-3 w-3" /> Graph
                </button>
              </div>
            </div>

            {/* Bottom: Deep Coaching Cards (Grip, Fingertricks, Memo, TPS) */}
            <div className="flex flex-col gap-3 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold text-white">{selectedAlg.name}</h2>
                    <span className="rounded bg-cyan-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-cyan-300">
                      {selectedAlg.subset}
                    </span>
                    <span className="rounded bg-emerald-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                      Grade {analysis.ergonomicGrade} • {analysis.htmCount} HTM
                    </span>
                  </div>
                  <div className="mt-1.5 rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 font-mono text-sm font-bold text-cyan-200">
                    {selectedAlg.alg}
                  </div>
                  {selectedAlg.altAlg && (
                    <div className="mt-1 font-mono text-[11px] text-slate-400">
                      Alt / OH / Regripless: <span className="text-slate-200">{selectedAlg.altAlg}</span>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => cycleAlgMastery(selectedAlg.id)}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-cyan-400"
                >
                  Status: {algMastery[selectedAlg.id] ?? 'New'} (Click to update)
                </button>
              </div>

              {/* Grip, Recognition, Memo & TPS Grid */}
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                <div className="rounded-xl border border-slate-800/90 bg-slate-900/60 p-3">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-cyan-300">
                    <Hand className="h-3.5 w-3.5" />
                    Grip &amp; Regrip Profile
                  </div>
                  <p className="mt-1 text-xs text-slate-200">{selectedAlg.grip}</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5 font-mono text-[10px]">
                    <span className="rounded bg-slate-950 px-1.5 py-0.5 text-emerald-300">
                      Regrips: {selectedAlg.regrips}
                    </span>
                    {analysis.is2Gen && (
                      <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-cyan-200">
                        2-Gen RU Speedster
                      </span>
                    )}
                    {analysis.triggers.map((t) => (
                      <span key={t} className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-indigo-200">
                        Trigger: {t}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800/90 bg-slate-900/60 p-3">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                    <Eye className="h-3.5 w-3.5" />
                    Instant Recognition
                  </div>
                  <p className="mt-1 text-xs text-slate-300">{selectedAlg.recognition}</p>
                </div>

                <div className="rounded-xl border border-slate-800/90 bg-slate-900/60 p-3">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-300">
                    <Lightbulb className="h-3.5 w-3.5" />
                    Memorization &amp; Chunking
                  </div>
                  <p className="mt-1 text-xs text-slate-300">{selectedAlg.memoTip}</p>
                </div>

                <div className="rounded-xl border border-slate-800/90 bg-slate-900/60 p-3">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                    <Zap className="h-3.5 w-3.5" />
                    TPS &amp; Look-Ahead Tip
                  </div>
                  <p className="mt-1 text-xs text-slate-300">{selectedAlg.tpsTip}</p>
                </div>
              </div>

              {/* Move-by-Move Fingertrick Breakdown */}
              <div className="rounded-xl border border-slate-800/90 bg-slate-950/70 p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-200">
                    Move-by-Move Fingertrick Breakdown
                  </span>
                  <div className="flex items-center gap-3 text-[10px]">
                    <span className="text-cyan-300">● Right Hand</span>
                    <span className="text-amber-300">● Left Hand</span>
                    <span className="text-indigo-300">● Both</span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {analysis.steps.map((st, idx) => (
                    <div
                      key={`${st.token}-${idx}`}
                      className={`flex flex-col rounded-lg border px-2 py-1 ${
                        idx === stepIdx - 1
                          ? 'border-cyan-400 bg-cyan-500/20'
                          : st.hand === 'R'
                            ? 'border-cyan-500/25 bg-slate-900'
                            : st.hand === 'L'
                              ? 'border-amber-500/25 bg-slate-900'
                              : 'border-indigo-500/25 bg-slate-900'
                      }`}
                    >
                      <span
                        className={`font-mono text-xs font-bold ${
                          st.hand === 'R'
                            ? 'text-cyan-300'
                            : st.hand === 'L'
                              ? 'text-amber-300'
                              : 'text-indigo-300'
                        }`}
                      >
                        {st.token}
                      </span>
                      <span className="text-[9px] text-slate-400">{st.finger}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: CFOP BEGINNER → PRO CURRICULUM */}
      {subTab === 'curriculum' && (
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          <div className="mx-auto max-w-5xl space-y-4">
            <div className="rounded-xl border border-cyan-500/30 bg-gradient-to-r from-cyan-950/40 to-slate-900 p-4">
              <h2 className="text-lg font-bold text-white">
                Complete CFOP Roadmap: From First Sub-60 to Sub-10
              </h2>
              <p className="mt-1 text-xs text-slate-300">
                Master Cross efficiency, rotationless F2L, 2-Look → Full OLL (57) &amp; PLL (21),
                Zero-Regrip Fingertricks, and Pause-Free Look-Ahead in structured stages.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {CFOP_LESSONS.map((lesson) => (
                <div
                  key={lesson.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded bg-cyan-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-cyan-300">
                        {lesson.stage}
                      </span>
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] text-slate-400">
                        {lesson.level}
                      </span>
                    </div>
                    <h3 className="mt-2 text-sm font-bold text-white">{lesson.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-300">
                      {lesson.summary}
                    </p>
                    <ul className="mt-2.5 space-y-1.5 text-xs text-slate-300">
                      {lesson.keyRules.map((r, i) => (
                        <li key={i} className="flex items-start gap-1.5">
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                          <span>{r}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-lg border border-amber-500/25 bg-amber-950/20 p-2.5 text-xs text-amber-200">
                    <strong className="font-semibold text-amber-300">Recommended Drill: </strong>
                    {lesson.drill}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: LOOK-AHEAD METRONOME & FLASHCARD DRILL LAB */}
      {subTab === 'lab' && (
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto p-5 lg:grid-cols-2">
          {/* Metronome Slow-Turn Look-Ahead Trainer */}
          <div className="flex flex-col gap-4 rounded-xl border border-slate-800 bg-slate-900/70 p-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="flex items-center gap-2 text-base font-bold text-white">
                  <Volume2 className="h-4 w-4 text-cyan-400" />
                  Look-Ahead Metronome Lab
                </h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  Make exactly ONE turn per beat with ZERO pauses to train continuous F2L look-ahead.
                </p>
              </div>
              <div
                className={`h-4 w-4 rounded-full transition-transform duration-75 ${
                  beatPulse
                    ? 'scale-125 bg-cyan-400 shadow-[0_0_16px_rgba(34,211,238,0.9)]'
                    : 'bg-slate-700'
                }`}
              />
            </div>

            <div className="flex flex-col items-center justify-center rounded-xl border border-slate-800 bg-slate-950 py-6">
              <div className="font-mono text-5xl font-bold text-cyan-300">{bpm}</div>
              <div className="mt-1 font-mono text-xs text-slate-400">
                BPM ({(bpm / 60).toFixed(2)} TPS continuous)
              </div>

              <input
                type="range"
                min={60}
                max={240}
                step={5}
                value={bpm}
                onChange={(e) => setBpm(Number(e.target.value))}
                className="mt-4 w-64 accent-cyan-400"
              />

              <div className="mt-3 flex flex-wrap justify-center gap-1.5">
                {[
                  { label: '90 BPM (Beginner)', val: 90 },
                  { label: '120 BPM (Sub-20)', val: 120 },
                  { label: '150 BPM (Sub-15)', val: 150 },
                  { label: '180 BPM (Sub-12)', val: 180 },
                  { label: '210 BPM (Sub-10)', val: 210 },
                ].map((p) => (
                  <button
                    key={p.val}
                    type="button"
                    onClick={() => setBpm(p.val)}
                    className={`rounded-md px-2 py-1 font-mono text-[10px] font-semibold ${
                      bpm === p.val
                        ? 'bg-cyan-500/25 text-cyan-200'
                        : 'bg-slate-900 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setMetronomeOn((v) => !v)}
                className={`mt-5 flex items-center gap-2 rounded-lg px-5 py-2 text-xs font-bold transition ${
                  metronomeOn
                    ? 'bg-rose-500/20 text-rose-200 ring-1 ring-rose-500/50 hover:bg-rose-500/30'
                    : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                }`}
              >
                {metronomeOn ? (
                  <>
                    <Square className="h-3.5 w-3.5 fill-current" /> Stop Metronome
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5 fill-current" /> Start Look-Ahead Metronome
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Interactive 3D Alg Recognition Flashcard Trainer */}
          <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="flex items-center gap-2 text-base font-bold text-white">
                  <Clock className="h-4 w-4 text-emerald-400" />
                  3D Recognition Flashcard Drill ({category})
                </h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  Recognize the 3D case in &lt; 0.4s without rotating, then reveal the optimal alg &amp; grip.
                </p>
              </div>
              <button
                type="button"
                onClick={handleNextDrill}
                className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
              >
                <Shuffle className="h-3.5 w-3.5" /> Next Case
              </button>
            </div>

            <div className="h-[230px] overflow-hidden rounded-xl border border-slate-800">
              <Cube3DViewport />
            </div>

            {drillRevealed ? (
              <div className="rounded-xl border border-emerald-500/30 bg-slate-950 p-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-emerald-300">{drillCase.name}</span>
                  <button
                    type="button"
                    onClick={() => cycleAlgMastery(drillCase.id)}
                  >
                    {masteryBadge(algMastery[drillCase.id])}
                  </button>
                </div>
                <div className="mt-1 font-mono text-xs font-bold text-cyan-200">{drillCase.alg}</div>
                <div className="mt-1 text-[11px] text-slate-400">
                  <strong>Grip:</strong> {drillCase.grip} • <strong>Cue:</strong> {drillCase.recognition}
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setDrillRevealed(true)}
                className="rounded-lg border border-cyan-500/40 bg-cyan-500/15 py-2.5 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25"
              >
                Reveal Case Name, Algorithm &amp; Grip
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
