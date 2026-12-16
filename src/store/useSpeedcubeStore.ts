import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { generatePuzzleScramble, type PuzzleType } from '../speedcube/puzzles';
import type {
  CfopSplits,
  InputSource,
  Penalty,
  SolveRecord,
  TimerSession,
} from '../speedcube/stats';
import type { Move } from '../cube';

export type AppView = 'graph' | 'timer' | 'academy' | 'analytics';
export type AlgMasteryStatus = 'unlearned' | 'learning' | 'mastered';
export type TrainingGoal = 'Sub-30' | 'Sub-20' | 'Sub-15' | 'Sub-12' | 'Sub-10' | 'Sub-8';

interface SpeedcubeStoreState {
  activeView: AppView;
  setActiveView: (view: AppView) => void;

  // csTimer Sessions
  sessions: TimerSession[];
  activeSessionId: string;
  currentScramble: string;
  useWcaInspection: boolean;
  holdDelayMs: number;
  timerInputMode: InputSource;
  preferredStackmatDeviceId: string;

  // Actions: Timer & Sessions
  nextScramble: () => void;
  setCustomScramble: (scramble: string) => void;
  setUseWcaInspection: (val: boolean) => void;
  setHoldDelayMs: (ms: number) => void;
  setTimerInputMode: (mode: InputSource) => void;
  setPreferredStackmatDeviceId: (deviceId: string) => void;
  createSession: (name: string, puzzle: PuzzleType) => void;
  selectSession: (sessionId: string) => void;
  deleteSession: (sessionId: string) => void;
  changeActiveSessionPuzzle: (puzzle: PuzzleType) => void;
  addSolve: (params: {
    timeMs: number;
    penalty?: Penalty;
    source?: InputSource;
    splits?: CfopSplits;
    recordedMoves?: Move[];
    tps?: number;
    comment?: string;
  }) => SolveRecord;
  toggleSolvePenalty: (solveId: string, penalty: Penalty) => void;
  updateSolveSplits: (solveId: string, splits: CfopSplits) => void;
  updateSolveComment: (solveId: string, comment: string) => void;
  deleteSolve: (solveId: string) => void;
  clearActiveSession: () => void;

  // CFOP Academy Mastery
  algMastery: Record<string, AlgMasteryStatus>;
  setAlgMastery: (algId: string, status: AlgMasteryStatus) => void;
  cycleAlgMastery: (algId: string) => void;

  // Personalized Training Plan
  trainingGoal: TrainingGoal;
  setTrainingGoal: (goal: TrainingGoal) => void;
  completedDrillsByDate: Record<string, string[]>;
  toggleDrillCompletion: (drillId: string) => void;
}

function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

const DEFAULT_SESSION_ID = 'session-3x3-main';

function createDefaultSessions(): TimerSession[] {
  return [
    {
      id: DEFAULT_SESSION_ID,
      name: '3x3 Main',
      puzzle: '3x3',
      solves: [],
      createdAt: Date.now(),
    },
    {
      id: 'session-3x3-oh',
      name: '3x3 One-Handed',
      puzzle: '3x3oh',
      solves: [],
      createdAt: Date.now(),
    },
    {
      id: 'session-2x2',
      name: '2x2 Speed',
      puzzle: '2x2',
      solves: [],
      createdAt: Date.now(),
    },
    {
      id: 'session-4x4',
      name: '4x4 Main',
      puzzle: '4x4',
      solves: [],
      createdAt: Date.now(),
    },
  ];
}

export const useSpeedcubeStore = create<SpeedcubeStoreState>()(
  persist(
    (set, get) => ({
      activeView: 'graph',
      setActiveView: (activeView) => set({ activeView }),

      sessions: createDefaultSessions(),
      activeSessionId: DEFAULT_SESSION_ID,
      currentScramble: generatePuzzleScramble('3x3'),
      useWcaInspection: true,
      holdDelayMs: 100,
      timerInputMode: 'keyboard',
      preferredStackmatDeviceId: '',

      nextScramble: () => {
        const state = get();
        const session = state.sessions.find((s) => s.id === state.activeSessionId) ?? state.sessions[0];
        const puzzle = session?.puzzle ?? '3x3';
        set({ currentScramble: generatePuzzleScramble(puzzle) });
      },

      setCustomScramble: (currentScramble) => set({ currentScramble }),
      setUseWcaInspection: (useWcaInspection) => set({ useWcaInspection }),
      setHoldDelayMs: (holdDelayMs) => set({ holdDelayMs }),
      setTimerInputMode: (timerInputMode) => set({ timerInputMode }),
      setPreferredStackmatDeviceId: (preferredStackmatDeviceId) => set({ preferredStackmatDeviceId }),

      createSession: (name, puzzle) => {
        const id = `session-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const newSession: TimerSession = {
          id,
          name: name.trim() || `${puzzle.toUpperCase()} Session`,
          puzzle,
          solves: [],
          createdAt: Date.now(),
        };
        set((s) => ({
          sessions: [...s.sessions, newSession],
          activeSessionId: id,
          currentScramble: generatePuzzleScramble(puzzle),
        }));
      },

      selectSession: (sessionId) => {
        const session = get().sessions.find((s) => s.id === sessionId);
        if (!session) return;
        set({
          activeSessionId: sessionId,
          currentScramble: generatePuzzleScramble(session.puzzle),
        });
      },

      deleteSession: (sessionId) => {
        const state = get();
        if (state.sessions.length <= 1) return;
        const remaining = state.sessions.filter((s) => s.id !== sessionId);
        const nextActive =
          state.activeSessionId === sessionId ? remaining[0] : remaining.find((s) => s.id === state.activeSessionId) ?? remaining[0];
        set({
          sessions: remaining,
          activeSessionId: nextActive.id,
          currentScramble: generatePuzzleScramble(nextActive.puzzle),
        });
      },

      changeActiveSessionPuzzle: (puzzle) => {
        const state = get();
        set({
          sessions: state.sessions.map((s) =>
            s.id === state.activeSessionId ? { ...s, puzzle } : s
          ),
          currentScramble: generatePuzzleScramble(puzzle),
        });
      },

      addSolve: ({ timeMs, penalty = 'OK', source, splits, recordedMoves, tps, comment }) => {
        const state = get();
        const session = state.sessions.find((s) => s.id === state.activeSessionId) ?? state.sessions[0];
        const record: SolveRecord = {
          id: `solve-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timeMs: Math.max(10, Math.round(timeMs)),
          penalty,
          scramble: state.currentScramble,
          puzzle: session.puzzle,
          timestamp: Date.now(),
          source: source ?? state.timerInputMode,
          splits,
          recordedMoves,
          tps,
          comment,
        };

        set({
          sessions: state.sessions.map((s) =>
            s.id === session.id ? { ...s, solves: [...s.solves, record] } : s
          ),
          currentScramble: generatePuzzleScramble(session.puzzle),
        });

        return record;
      },

      toggleSolvePenalty: (solveId, penalty) => {
        const state = get();
        set({
          sessions: state.sessions.map((s) =>
            s.id !== state.activeSessionId
              ? s
              : {
                  ...s,
                  solves: s.solves.map((sv) =>
                    sv.id === solveId
                      ? { ...sv, penalty: sv.penalty === penalty ? 'OK' : penalty }
                      : sv
                  ),
                }
          ),
        });
      },

      updateSolveSplits: (solveId, splits) => {
        const state = get();
        set({
          sessions: state.sessions.map((s) =>
            s.id !== state.activeSessionId
              ? s
              : {
                  ...s,
                  solves: s.solves.map((sv) => (sv.id === solveId ? { ...sv, splits } : sv)),
                }
          ),
        });
      },

      updateSolveComment: (solveId, comment) => {
        const state = get();
        set({
          sessions: state.sessions.map((s) =>
            s.id !== state.activeSessionId
              ? s
              : {
                  ...s,
                  solves: s.solves.map((sv) => (sv.id === solveId ? { ...sv, comment } : sv)),
                }
          ),
        });
      },

      deleteSolve: (solveId) => {
        const state = get();
        set({
          sessions: state.sessions.map((s) =>
            s.id !== state.activeSessionId
              ? s
              : { ...s, solves: s.solves.filter((sv) => sv.id !== solveId) }
          ),
        });
      },

      clearActiveSession: () => {
        const state = get();
        set({
          sessions: state.sessions.map((s) =>
            s.id === state.activeSessionId ? { ...s, solves: [] } : s
          ),
        });
      },

      algMastery: {},
      setAlgMastery: (algId, status) =>
        set((s) => ({ algMastery: { ...s.algMastery, [algId]: status } })),

      cycleAlgMastery: (algId) =>
        set((s) => {
          const cur = s.algMastery[algId] ?? 'unlearned';
          const next: AlgMasteryStatus =
            cur === 'unlearned' ? 'learning' : cur === 'learning' ? 'mastered' : 'unlearned';
          return { algMastery: { ...s.algMastery, [algId]: next } };
        }),

      trainingGoal: 'Sub-15',
      setTrainingGoal: (trainingGoal) => set({ trainingGoal }),
      completedDrillsByDate: {},
      toggleDrillCompletion: (drillId) =>
        set((s) => {
          const today = getTodayKey();
          const current = s.completedDrillsByDate[today] ?? [];
          const exists = current.includes(drillId);
          const next = exists ? current.filter((d) => d !== drillId) : [...current, drillId];
          return {
            completedDrillsByDate: { ...s.completedDrillsByDate, [today]: next },
          };
        }),
    }),
    {
      name: 'cayleycube-speedcube-v1',
      partialize: (state) => ({
        sessions: state.sessions,
        activeSessionId: state.activeSessionId,
        useWcaInspection: state.useWcaInspection,
        holdDelayMs: state.holdDelayMs,
        preferredStackmatDeviceId: state.preferredStackmatDeviceId,
        algMastery: state.algMastery,
        trainingGoal: state.trainingGoal,
        completedDrillsByDate: state.completedDrillsByDate,
      }),
    }
  )
);
