import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Box,
  Compass,
  GraduationCap,
  Grid3x3,
  Loader2,
  Network,
  Palette,
  Route,
  Sparkles,
  Terminal,
  Timer,
} from 'lucide-react';
import { isSolved } from './cube';
import { warmupSolverWorker } from './solver';
import { useCubeGraphStore } from './store/useCubeGraphStore';
import { useSpeedcubeStore, type AppView } from './store/useSpeedcubeStore';
import { Cube3DViewport } from './components/Cube3D';
import { StateGraph } from './components/StateGraph';
import { MoveControls } from './components/MoveControls';
import { ScramblePanel } from './components/ScramblePanel';
import { ColorNetEditor } from './components/ColorNetEditor';
import { SolverPanel } from './components/SolverPanel';
import { TimerWorkspace } from './components/TimerWorkspace';
import { CfopAcademy } from './components/CfopAcademy';
import { AnalyticsAndPlanner } from './components/AnalyticsAndPlanner';
import { AiCoachDrawer, AiCoachTriggerButton } from './components/AiCoachDrawer';

type ControlTab = 'moves' | 'scramble' | 'editor' | 'solver';

const GRAPH_TABS: { id: ControlTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'moves', label: 'Moves', icon: Grid3x3 },
  { id: 'scramble', label: 'Scramble', icon: Terminal },
  { id: 'editor', label: 'Color Net', icon: Palette },
  { id: 'solver', label: 'Solver', icon: Route },
];

const NAV_VIEWS: { id: AppView; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'graph', label: '3D Graph & Solver', icon: Network },
  { id: 'timer', label: 'csTimer Pro', icon: Timer },
  { id: 'academy', label: 'CFOP Academy', icon: GraduationCap },
  { id: 'analytics', label: 'Coach & Plan', icon: BarChart3 },
];

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ControlTab>('moves');
  const [aiOpen, setAiOpen] = useState(false);

  const activeView = useSpeedcubeStore((s) => s.activeView);
  const setActiveView = useSpeedcubeStore((s) => s.setActiveView);

  const activeNodeId = useCubeGraphStore((s) => s.activeNodeId);
  const isSolving = useCubeGraphStore((s) => s.isSolving);
  const findShortestPathToSolved = useCubeGraphStore((s) => s.findShortestPathToSolved);
  const toast = useCubeGraphStore((s) => s.toast);
  const dismissToast = useCubeGraphStore((s) => s.dismissToast);

  // Pre-warm Kociemba pruning tables quietly in the background Web Worker
  useEffect(() => {
    const t = setTimeout(() => warmupSolverWorker(), 400);
    return () => clearTimeout(t);
  }, []);

  // Auto-dismiss transient toast notifications
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => dismissToast(), 4200);
    return () => clearTimeout(t);
  }, [toast?.id, dismissToast]);

  const solved = isSolved(activeNodeId);

  const handleQuickSolve = async () => {
    setActiveView('graph');
    setActiveTab('solver');
    await findShortestPathToSolved();
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#070b14] text-slate-100">
      {/* Top Unified Navigation Header */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-slate-800/90 bg-[#090e1a] px-3 sm:px-4">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-cyan-500/40 bg-cyan-500/15 text-cyan-300 shadow-[0_0_12px_rgba(34,211,238,0.22)]">
              <Box className="h-4 w-4" />
            </div>
            <h1 className="hidden text-sm font-bold tracking-tight text-slate-100 md:block">
              CayleyCube
            </h1>
          </div>

          {/* Primary Workspace Switcher */}
          <nav className="flex items-center gap-1 rounded-lg border border-slate-800/90 bg-slate-950/80 p-0.5">
            {NAV_VIEWS.map(({ id, label, icon: Icon }) => {
              const active = activeView === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveView(id)}
                  className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                    active
                      ? 'bg-cyan-500/20 text-cyan-200 shadow-sm ring-1 ring-cyan-400/40'
                      : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          {/* Live Toast Banner (Graph view) */}
          {activeView === 'graph' && toast && (
            <div
              className={`hidden max-w-sm items-center gap-1.5 truncate rounded-full border px-3 py-1 font-mono text-[11px] xl:flex ${
                toast.tone === 'cycle'
                  ? 'border-amber-500/40 bg-amber-950/60 text-amber-200'
                  : toast.tone === 'success'
                    ? 'border-emerald-500/40 bg-emerald-950/60 text-emerald-200'
                    : toast.tone === 'error'
                      ? 'border-rose-500/40 bg-rose-950/60 text-rose-200'
                      : 'border-slate-700 bg-slate-900/80 text-slate-300'
              }`}
            >
              <Compass className="h-3 w-3 shrink-0" />
              <span className="truncate">{toast.message}</span>
            </div>
          )}

          {activeView === 'graph' && (
            <button
              type="button"
              disabled={isSolving || solved}
              onClick={() => void handleQuickSolve()}
              className="flex items-center gap-1.5 rounded-lg border border-emerald-500/45 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isSolving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
              )}
              <span className="hidden md:inline">Find Shortest Path to Solved</span>
              <span className="md:hidden">Solve</span>
            </button>
          )}

          <AiCoachTriggerButton onClick={() => setAiOpen(true)} />
        </div>
      </header>

      {/* Active Workspace Body */}
      <main className="flex min-h-0 flex-1 overflow-hidden">
        {activeView === 'graph' && (
          <div className="flex h-full w-full flex-col lg:flex-row">
            {/* Left Pane: 3D Cube Viewport + Tabbed Control Deck */}
            <section className="flex h-[52%] w-full shrink-0 flex-col border-b border-slate-800/90 bg-[#090e1a] lg:h-full lg:w-[440px] lg:border-b-0 lg:border-r xl:w-[470px]">
              <div className="relative h-[46%] min-h-[220px] w-full shrink-0 border-b border-slate-800/90 lg:h-[47%]">
                <Cube3DViewport />
              </div>

              <div className="grid shrink-0 grid-cols-4 border-b border-slate-800/90 bg-slate-950/80">
                {GRAPH_TABS.map(({ id, label, icon: Icon }) => {
                  const active = activeTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setActiveTab(id)}
                      className={`flex items-center justify-center gap-1.5 border-b-2 py-2.5 text-xs font-semibold transition ${
                        active
                          ? 'border-cyan-400 bg-slate-900/80 text-cyan-200'
                          : 'border-transparent text-slate-400 hover:bg-slate-900/40 hover:text-slate-200'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto p-3.5">
                {activeTab === 'moves' && <MoveControls />}
                {activeTab === 'scramble' && <ScramblePanel />}
                {activeTab === 'editor' && <ColorNetEditor />}
                {activeTab === 'solver' && <SolverPanel />}
              </div>
            </section>

            {/* Right Pane: Interactive State-Space Graph Canvas */}
            <section className="relative min-h-0 flex-1">
              <StateGraph />
            </section>
          </div>
        )}

        {activeView === 'timer' && <TimerWorkspace />}
        {activeView === 'academy' && <CfopAcademy />}
        {activeView === 'analytics' && <AnalyticsAndPlanner />}
      </main>

      <AiCoachDrawer open={aiOpen} onClose={() => setAiOpen(false)} />
    </div>
  );
};

export default App;
