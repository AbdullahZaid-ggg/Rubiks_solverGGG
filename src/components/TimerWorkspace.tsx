import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bluetooth,
  BluetoothConnected,
  Cable,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  HelpCircle,
  Keyboard,
  Mic,
  Plus,
  RefreshCw,
  Timer as TimerIcon,
  Trash2,
  Volume2,
  Zap,
} from 'lucide-react';
import { SOLVED_FACELETS, applyMoves, parseMoveSequence, type Move } from '../cube';
import { PUZZLES, PUZZLE_MAP, formatTimeMs, type PuzzleType } from '../speedcube/puzzles';
import {
  computeSessionStats,
  computeWcaAverage,
  getEffectiveTimeMs,
  type CfopSplits,
  type Penalty,
  type SolveRecord,
} from '../speedcube/stats';
import { useSpeedcubeStore } from '../store/useSpeedcubeStore';
import { useCubeGraphStore } from '../store/useCubeGraphStore';
import {
  StackmatAudioDriver,
  type ClassifiedAudioInput,
  type StackmatPacket,
  type StackmatTelemetry,
} from '../hardware/stackmatAudio';
import {
  playDnfAlert,
  playEightSecondsAlert,
  playInspectionStartSound,
  playPlusTwoAlert,
  playTwelveSecondsAlert,
} from '../hardware/inspectionAudio';
import {
  BluetoothCubeDriver,
  type SmartCubeConnectionInfo,
} from '../hardware/bluetoothCube';
import { CubeMiniSvg } from './CubeMiniSvg';

type TimerPhase = 'idle' | 'inspecting' | 'holding' | 'ready' | 'running';

export const TimerWorkspace: React.FC = () => {
  const sessions = useSpeedcubeStore((s) => s.sessions);
  const activeSessionId = useSpeedcubeStore((s) => s.activeSessionId);
  const currentScramble = useSpeedcubeStore((s) => s.currentScramble);
  const useWcaInspection = useSpeedcubeStore((s) => s.useWcaInspection);
  const holdDelayMs = useSpeedcubeStore((s) => s.holdDelayMs);
  const timerInputMode = useSpeedcubeStore((s) => s.timerInputMode);
  const preferredStackmatDeviceId = useSpeedcubeStore((s) => s.preferredStackmatDeviceId);

  const nextScramble = useSpeedcubeStore((s) => s.nextScramble);
  const setUseWcaInspection = useSpeedcubeStore((s) => s.setUseWcaInspection);
  const setHoldDelayMs = useSpeedcubeStore((s) => s.setHoldDelayMs);
  const setTimerInputMode = useSpeedcubeStore((s) => s.setTimerInputMode);
  const setPreferredStackmatDeviceId = useSpeedcubeStore((s) => s.setPreferredStackmatDeviceId);
  const createSession = useSpeedcubeStore((s) => s.createSession);
  const selectSession = useSpeedcubeStore((s) => s.selectSession);
  const changeActiveSessionPuzzle = useSpeedcubeStore((s) => s.changeActiveSessionPuzzle);
  const addSolve = useSpeedcubeStore((s) => s.addSolve);
  const toggleSolvePenalty = useSpeedcubeStore((s) => s.toggleSolvePenalty);
  const deleteSolve = useSpeedcubeStore((s) => s.deleteSolve);
  const clearActiveSession = useSpeedcubeStore((s) => s.clearActiveSession);
  const setActiveView = useSpeedcubeStore((s) => s.setActiveView);

  const resetGraph = useCubeGraphStore((s) => s.resetGraph);
  const applyMoveFromActive = useCubeGraphStore((s) => s.applyMoveFromActive);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) ?? sessions[0],
    [sessions, activeSessionId]
  );
  const solves = activeSession?.solves ?? [];
  const stats = useMemo(() => computeSessionStats(solves), [solves]);

  // Timer runtime state
  const [phase, setPhase] = useState<TimerPhase>('idle');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [inspectionLeftSec, setInspectionLeftSec] = useState(15);
  const [multiPhaseMode, setMultiPhaseMode] = useState(false);
  const [phaseTimestamps, setPhaseTimestamps] = useState<number[]>([]);
  const [newSessionName, setNewSessionName] = useState('');
  const [showNewSession, setShowNewSession] = useState(false);
  const [selectedSolveId, setSelectedSolveId] = useState<string | null>(null);

  const phaseRef = useRef<TimerPhase>('idle');
  const startTimeRef = useRef(0);
  const holdTimeoutRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const inspectionStartRef = useRef(0);
  const inspectionPenaltyRef = useRef<Penalty>('OK');
  const multiPhaseRef = useRef(false);
  const phaseMarksRef = useRef<number[]>([]);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    multiPhaseRef.current = multiPhaseMode;
  }, [multiPhaseMode]);

  // --- Stackmat Audio State ---
  const stackmatDriverRef = useRef<StackmatAudioDriver | null>(null);
  const [audioDevices, setAudioDevices] = useState<ClassifiedAudioInput[]>([]);
  const [selectedAudioId, setSelectedAudioId] = useState<string>(preferredStackmatDeviceId);
  const [stackmatTelemetry, setStackmatTelemetry] = useState<StackmatTelemetry>({
    state: 'disconnected',
    rms: 0,
    packetsPerSec: 0,
    latencyMs: 0,
    activeDeviceLabel: '',
    activeDeviceRole: 'unknown',
  });
  const [stackmatPacket, setStackmatPacket] = useState<StackmatPacket | null>(null);
  const [showCableGuide, setShowCableGuide] = useState(false);
  const [hardwareError, setHardwareError] = useState<string | null>(null);
  const [resetTapCount, setResetTapCount] = useState(0);
  const prevStackmatRunningRef = useRef(false);
  const prevStackmatStatusRef = useRef<string>('');
  const lastStackmatPacketAtRef = useRef<number>(0);
  const resetTapTimesRef = useRef<number[]>([]);
  const selectedAudioIdRef = useRef<string>(preferredStackmatDeviceId);

  useEffect(() => {
    selectedAudioIdRef.current = selectedAudioId;
  }, [selectedAudioId]);

  // --- Bluetooth Smart Cube State ---
  const bleDriverRef = useRef<BluetoothCubeDriver | null>(null);
  const [bleInfo, setBleInfo] = useState<SmartCubeConnectionInfo>({
    connected: false,
    name: '',
    brand: 'Generic BLE Cube',
  });
  const [bleMoves, setBleMoves] = useState<Move[]>([]);
  const bleMovesRef = useRef<Move[]>([]);

  // Cleanup hardware on unmount
  useEffect(() => {
    return () => {
      stackmatDriverRef.current?.disconnect();
      bleDriverRef.current?.disconnect();
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (holdTimeoutRef.current) clearTimeout(holdTimeoutRef.current);
    };
  }, []);

  const stopTimerLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const startTimerRun = useCallback(() => {
    stopTimerLoop();
    startTimeRef.current = performance.now();
    phaseMarksRef.current = [];
    setPhaseTimestamps([]);
    setPhase('running');
    phaseRef.current = 'running';

    const tick = () => {
      if (phaseRef.current !== 'running') return;
      setElapsedMs(performance.now() - startTimeRef.current);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [stopTimerLoop]);

  const finishSolve = useCallback(
    (finalMs: number, source: 'keyboard' | 'stackmat' | 'bluetooth', splits?: CfopSplits, moves?: Move[]) => {
      stopTimerLoop();
      setElapsedMs(finalMs);
      setPhase('idle');
      phaseRef.current = 'idle';

      const tps =
        moves && moves.length > 0 && finalMs > 0
          ? Number((moves.length / (finalMs / 1000)).toFixed(2))
          : undefined;

      const saved = addSolve({
        timeMs: finalMs,
        penalty: inspectionPenaltyRef.current,
        source,
        splits,
        recordedMoves: moves,
        tps,
      });
      inspectionPenaltyRef.current = 'OK';
      setSelectedSolveId(saved.id);
    },
    [addSolve, stopTimerLoop]
  );

  // Inspection loop with 8s & 12s voice+beep alerts, +2 (15–17s), and DNF (>17s)
  useEffect(() => {
    if (phase !== 'inspecting') return;
    inspectionStartRef.current = performance.now();
    inspectionPenaltyRef.current = 'OK';
    setInspectionLeftSec(15);

    let fired8 = false;
    let fired12 = false;
    let fired15 = false;
    let fired17 = false;

    const interval = window.setInterval(() => {
      const elapsedSec = (performance.now() - inspectionStartRef.current) / 1000;
      const left = Math.ceil(15 - elapsedSec);
      setInspectionLeftSec(left);

      if (!fired8 && elapsedSec >= 8) {
        fired8 = true;
        playEightSecondsAlert();
      }
      if (!fired12 && elapsedSec >= 12) {
        fired12 = true;
        playTwelveSecondsAlert();
      }
      if (!fired15 && elapsedSec >= 15) {
        fired15 = true;
        inspectionPenaltyRef.current = '+2';
        playPlusTwoAlert();
      }
      if (!fired17 && elapsedSec >= 17) {
        fired17 = true;
        inspectionPenaltyRef.current = 'DNF';
        playDnfAlert();
      }
    }, 60);

    return () => clearInterval(interval);
  }, [phase]);

  const startInspectionCountdown = useCallback(() => {
    inspectionPenaltyRef.current = 'OK';
    setInspectionLeftSec(15);
    setPhase('inspecting');
    phaseRef.current = 'inspecting';
    resetTapTimesRef.current = [];
    setResetTapCount(0);
    playInspectionStartSound();
  }, []);

  // Keyboard csTimer Spacebar logic
  useEffect(() => {
    if (timerInputMode !== 'keyboard') return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }

      if (phaseRef.current === 'running') {
        e.preventDefault();
        const nowElapsed = performance.now() - startTimeRef.current;

        if (multiPhaseRef.current && phaseMarksRef.current.length < 3) {
          phaseMarksRef.current = [...phaseMarksRef.current, nowElapsed];
          setPhaseTimestamps([...phaseMarksRef.current]);
          return;
        }

        let splits: CfopSplits | undefined;
        if (multiPhaseRef.current && phaseMarksRef.current.length === 3) {
          const [m1, m2, m3] = phaseMarksRef.current;
          splits = {
            crossMs: Math.round(m1),
            f2lMs: Math.round(m2 - m1),
            ollMs: Math.round(m3 - m2),
            pllMs: Math.round(Math.max(10, nowElapsed - m3)),
          };
        }

        finishSolve(nowElapsed, 'keyboard', splits);
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        if (e.repeat) return;

        if (phaseRef.current === 'idle') {
          if (useWcaInspection) {
            setInspectionLeftSec(15);
            setPhase('inspecting');
            phaseRef.current = 'inspecting';
            return;
          }
          setPhase('holding');
          phaseRef.current = 'holding';
          holdTimeoutRef.current = window.setTimeout(() => {
            if (phaseRef.current === 'holding') {
              setPhase('ready');
              phaseRef.current = 'ready';
            }
          }, holdDelayMs);
        } else if (phaseRef.current === 'inspecting') {
          setPhase('holding');
          phaseRef.current = 'holding';
          holdTimeoutRef.current = window.setTimeout(() => {
            if (phaseRef.current === 'holding') {
              setPhase('ready');
              phaseRef.current = 'ready';
            }
          }, Math.min(holdDelayMs, 220));
        }
      } else if (e.code === 'Escape' && phaseRef.current === 'inspecting') {
        setPhase('idle');
        phaseRef.current = 'idle';
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      if (holdTimeoutRef.current !== null) {
        clearTimeout(holdTimeoutRef.current);
        holdTimeoutRef.current = null;
      }

      if (phaseRef.current === 'ready') {
        startTimerRun();
      } else if (phaseRef.current === 'holding') {
        setPhase(useWcaInspection ? 'inspecting' : 'idle');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [timerInputMode, useWcaInspection, holdDelayMs, finishSolve, startTimerRun]);

  // --- Stackmat Audio Handlers ---
  const ensureStackmatDriver = () => {
    if (!stackmatDriverRef.current) {
      stackmatDriverRef.current = new StackmatAudioDriver({
        onPacket: (pkt) => {
          const now = Date.now();
          const gapMs = lastStackmatPacketAtRef.current > 0 ? now - lastStackmatPacketAtRef.current : 0;
          lastStackmatPacketAtRef.current = now;

          const prevStatus = prevStackmatStatusRef.current;
          prevStackmatStatusRef.current = pkt.status;

          setStackmatPacket(pkt);

          // Persist working Stackmat device automatically
          if (selectedAudioIdRef.current) {
            setPreferredStackmatDeviceId(selectedAudioIdRef.current);
          }

          if (pkt.running) {
            setElapsedMs(pkt.timeMs);
            setPhase('running');
            phaseRef.current = 'running';
            prevStackmatRunningRef.current = true;
            resetTapTimesRef.current = [];
            setResetTapCount(0);
            return;
          }

          if (pkt.ready) {
            // Keep inspection visible if inspecting until hands lift, or highlight ready
            if (phaseRef.current !== 'inspecting') {
              setElapsedMs(pkt.timeMs);
              setPhase('ready');
              phaseRef.current = 'ready';
            }
            return;
          }

          if (pkt.status === 'S' && prevStackmatRunningRef.current && pkt.timeMs > 50) {
            prevStackmatRunningRef.current = false;
            finishSolve(pkt.timeMs, 'stackmat');
            return;
          }

          if (pkt.status === 'I' && pkt.timeMs === 0) {
            prevStackmatRunningRef.current = false;

            // Detect physical Reset presses (either transitioning into 'I' from S/C/L/R, OR a >155ms reset pulse gap)
            const isResetPress =
              (prevStatus !== '' && prevStatus !== 'I') || gapMs > 155;

            if (isResetPress && phaseRef.current !== 'inspecting') {
              const recent = resetTapTimesRef.current.filter((t) => now - t < 3000);
              recent.push(now);
              resetTapTimesRef.current = recent;
              setResetTapCount(recent.length);

              if (recent.length >= 2) {
                startInspectionCountdown();
                return;
              }
            }

            if (phaseRef.current !== 'inspecting') {
              setElapsedMs(0);
              setPhase('idle');
              phaseRef.current = 'idle';
            }
          } else if (phaseRef.current !== 'inspecting') {
            setElapsedMs(pkt.timeMs);
          }
        },
        onTelemetry: (telemetry) => {
          setStackmatTelemetry(telemetry);
        },
        onDevicesChanged: (devices) => {
          setAudioDevices(devices);
        },
        onError: (msg) => setHardwareError(msg),
      });
    }
    return stackmatDriverRef.current;
  };

  const handleConnectStackmat = async (overrideDeviceId?: string) => {
    setHardwareError(null);
    const driver = ensureStackmatDriver();
    let targetId =
      overrideDeviceId !== undefined
        ? overrideDeviceId
        : selectedAudioId || preferredStackmatDeviceId;

    await driver.connect(targetId || undefined);
    const devices = await driver.listInputDevices();
    setAudioDevices(devices);

    // If no device was explicitly saved yet, auto-prefer 3.5mm External Microphone (e.g. Microphone (Realtek(R) Audio))
    if (!targetId) {
      const extMic = devices.find((d) => d.role === 'external_cable');
      if (extMic) {
        targetId = extMic.deviceId;
        setSelectedAudioId(extMic.deviceId);
        setPreferredStackmatDeviceId(extMic.deviceId);
        await driver.connect(extMic.deviceId);
      }
    } else {
      setSelectedAudioId(targetId);
      setPreferredStackmatDeviceId(targetId);
    }
  };

  const handleSimulateStackmat = () => {
    setHardwareError(null);
    const driver = ensureStackmatDriver();
    driver.startSimulation();
  };

  const handleDisconnectStackmat = () => {
    stackmatDriverRef.current?.disconnect();
    setStackmatPacket(null);
  };

  // --- Bluetooth Smart Cube Handlers ---
  const handleConnectBluetooth = async () => {
    setHardwareError(null);
    if (!bleDriverRef.current) {
      bleDriverRef.current = new BluetoothCubeDriver({
        onMove: (move) => {
          bleMovesRef.current = [...bleMovesRef.current, move];
          setBleMoves([...bleMovesRef.current]);
          applyMoveFromActive(move, { animate: true, durationMs: 110 });

          if (phaseRef.current !== 'running') {
            startTimerRun();
          }
        },
        onStatusChange: (info) => setBleInfo(info),
        onError: (msg) => setHardwareError(msg),
      });
    }
    await bleDriverRef.current.connect();
  };

  const handleFinishBleSolve = () => {
    if (phaseRef.current === 'running') {
      const elapsed = performance.now() - startTimeRef.current;
      finishSolve(elapsed, 'bluetooth', undefined, bleMovesRef.current);
      bleMovesRef.current = [];
      setBleMoves([]);
    }
  };

  // --- Cross-App Sync: Load any 3x3 scramble straight into 3D Cube + State-Space Graph ---
  const handleOpenInGraph = (scrambleStr: string) => {
    const parsed = parseMoveSequence(scrambleStr);
    if (parsed.moves.length === 0) return;
    resetGraph();
    for (const m of parsed.moves) {
      applyMoveFromActive(m, { animate: false });
    }
    setActiveView('graph');
  };

  // Export csTimer-compatible JSON
  const handleExportSession = () => {
    const payload = {
      sessionName: activeSession.name,
      puzzle: activeSession.puzzle,
      exportedAt: new Date().toISOString(),
      solves,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cayleycube-${activeSession.name.toLowerCase().replace(/\s+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // 3x3 Scramble visual preview state
  const scramblePreviewState = useMemo(() => {
    if (!PUZZLE_MAP[activeSession.puzzle].supports3D) return null;
    const parsed = parseMoveSequence(currentScramble);
    if (parsed.moves.length === 0) return null;
    return applyMoves(SOLVED_FACELETS, parsed.moves);
  }, [activeSession.puzzle, currentScramble]);

  // Trend chart data (last 40 valid solves)
  const chartData = useMemo(() => {
    const validTimes = solves
      .map((s) => getEffectiveTimeMs(s))
      .filter((t) => t > 0);
    const recent = validTimes.slice(-40);
    if (recent.length < 2) return null;

    const minT = Math.min(...recent);
    const maxT = Math.max(...recent);
    const range = Math.max(500, maxT - minT);

    const pts = recent.map((t, idx) => {
      const x = (idx / (recent.length - 1)) * 100;
      const y = 92 - ((t - minT) / range) * 80;
      return { x, y, t };
    });

    const ao5Pts: { x: number; y: number }[] = [];
    for (let i = 4; i < recent.length; i++) {
      const avg = computeWcaAverage(recent.slice(0, i + 1), 5);
      if (avg && avg > 0) {
        const x = (i / (recent.length - 1)) * 100;
        const y = 92 - ((avg - minT) / range) * 80;
        ao5Pts.push({ x, y });
      }
    }

    return {
      minT,
      maxT,
      linePath: pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '),
      ao5Path: ao5Pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '),
    };
  }, [solves]);

  const selectedSolve: SolveRecord | undefined = useMemo(
    () => solves.find((s) => s.id === selectedSolveId) ?? solves[solves.length - 1],
    [solves, selectedSolveId]
  );

  const timerColorClass =
    phase === 'ready'
      ? 'text-emerald-400 drop-shadow-[0_0_24px_rgba(52,211,153,0.5)]'
      : phase === 'holding'
        ? 'text-rose-400'
        : phase === 'inspecting'
          ? inspectionLeftSec <= 3
            ? 'text-rose-400'
            : inspectionLeftSec <= 7
              ? 'text-amber-300'
              : 'text-cyan-300'
          : 'text-slate-100';

  const phaseLabels = ['Cross', 'F2L', 'OLL', 'PLL'];

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#060a13] lg:flex-row">
      {/* Left Sidebar: csTimer Sessions, Stats Table & Solve History */}
      <aside className="flex h-[38%] w-full shrink-0 flex-col border-b border-slate-800/90 bg-[#090e1a] lg:h-full lg:w-[320px] lg:border-b-0 lg:border-r">
        {/* Session Controls */}
        <div className="flex flex-col gap-2 border-b border-slate-800/90 p-3">
          <div className="flex items-center gap-1.5">
            <select
              value={activeSession.id}
              onChange={(e) => selectSession(e.target.value)}
              className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-semibold text-slate-100 focus:border-cyan-400 focus:outline-none"
            >
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.solves.length})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setShowNewSession((v) => !v)}
              title="Create new session"
              className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:border-cyan-400 hover:text-cyan-200"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleExportSession}
              title="Export session JSON"
              className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:border-slate-500 hover:text-white"
            >
              <Download className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={clearActiveSession}
              title="Clear all solves in this session"
              className="rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-rose-400/80 hover:border-rose-500/40 hover:bg-rose-500/10"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>

          {showNewSession && (
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={newSessionName}
                onChange={(e) => setNewSessionName(e.target.value)}
                placeholder="Session name..."
                className="flex-1 rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  createSession(newSessionName || `${activeSession.puzzle} Session`, activeSession.puzzle);
                  setNewSessionName('');
                  setShowNewSession(false);
                }}
                className="rounded-md bg-cyan-500 px-2.5 py-1 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
              >
                Add
              </button>
            </div>
          )}
        </div>

        {/* csTimer-style Summary Stats Matrix */}
        <div className="border-b border-slate-800/90 bg-slate-950/50 p-3">
          <div className="grid grid-cols-3 gap-1 border-b border-slate-800 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            <span>Metric</span>
            <span className="text-right">Current</span>
            <span className="text-right">Best</span>
          </div>
          <div className="mt-1.5 space-y-1 font-mono text-xs">
            {[
              { label: 'Single', cur: solves.length ? getEffectiveTimeMs(solves[solves.length - 1]) : null, best: stats.bestSingle },
              { label: 'mo3', cur: stats.mo3, best: stats.bestMo3 },
              { label: 'ao5', cur: stats.ao5, best: stats.bestAo5 },
              { label: 'ao12', cur: stats.ao12, best: stats.bestAo12 },
              { label: 'ao50', cur: stats.ao50, best: null },
              { label: 'Mean', cur: stats.sessionMean, best: null },
            ].map((row) => (
              <div key={row.label} className="grid grid-cols-3 items-center">
                <span className="text-[11px] text-slate-400">{row.label}</span>
                <span className="text-right font-semibold text-slate-100">
                  {formatTimeMs(row.cur)}
                </span>
                <span className="text-right font-semibold text-emerald-300">
                  {formatTimeMs(row.best)}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Solve History List */}
        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          {solves.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center p-4 text-center text-xs text-slate-500">
              <TimerIcon className="mb-2 h-6 w-6 opacity-40" />
              <p>No solves in this session yet.</p>
              <p className="mt-1 text-[11px] text-slate-600">
                Hold Spacebar, connect a Stackmat cable, or pair a Bluetooth cube.
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              {[...solves].reverse().map((sv, revIdx) => {
                const index = solves.length - revIdx;
                const eff = getEffectiveTimeMs(sv);
                const isSelected = selectedSolve?.id === sv.id;

                return (
                  <div
                    key={sv.id}
                    onClick={() => setSelectedSolveId(sv.id)}
                    className={`group flex cursor-pointer items-center justify-between rounded-lg border px-2 py-1.5 text-xs transition ${
                      isSelected
                        ? 'border-cyan-500/50 bg-cyan-500/10'
                        : 'border-slate-800/70 bg-slate-900/50 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-mono">
                      <span className="w-6 text-[10px] text-slate-500">#{index}</span>
                      <span
                        className={`font-bold ${
                          sv.penalty === 'DNF'
                            ? 'text-rose-400'
                            : sv.penalty === '+2'
                              ? 'text-amber-300'
                              : 'text-slate-100'
                        }`}
                      >
                        {formatTimeMs(eff)}
                        {sv.penalty === '+2' ? '+' : ''}
                      </span>
                      {sv.splits && (
                        <span className="rounded bg-indigo-500/20 px-1 text-[9px] text-indigo-300">
                          CFOP
                        </span>
                      )}
                      {sv.source === 'stackmat' && (
                        <Cable className="h-3 w-3 text-emerald-400" />
                      )}
                      {sv.source === 'bluetooth' && (
                        <Bluetooth className="h-3 w-3 text-cyan-400" />
                      )}
                    </div>

                    <div className="flex items-center gap-1 opacity-80 group-hover:opacity-100">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSolvePenalty(sv.id, '+2');
                        }}
                        className={`rounded px-1 py-0.5 font-mono text-[9px] font-bold ${
                          sv.penalty === '+2'
                            ? 'bg-amber-500/30 text-amber-200'
                            : 'bg-slate-800 text-slate-400 hover:text-amber-200'
                        }`}
                      >
                        +2
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSolvePenalty(sv.id, 'DNF');
                        }}
                        className={`rounded px-1 py-0.5 font-mono text-[9px] font-bold ${
                          sv.penalty === 'DNF'
                            ? 'bg-rose-500/30 text-rose-200'
                            : 'bg-slate-800 text-slate-400 hover:text-rose-200'
                        }`}
                      >
                        DNF
                      </button>
                      {PUZZLE_MAP[sv.puzzle].supports3D && (
                        <button
                          type="button"
                          title="Open scramble in 3D State-Space Graph"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenInGraph(sv.scramble);
                          }}
                          className="rounded bg-slate-800 p-1 text-cyan-300 hover:bg-cyan-500/20"
                        >
                          <ExternalLink className="h-2.5 w-2.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteSolve(sv.id);
                        }}
                        className="rounded p-1 text-slate-500 hover:text-rose-400"
                      >
                        <Trash2 className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </aside>

      {/* Main Center/Right csTimer Stage */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        {/* Top Scramble & Puzzle Bar */}
        <div className="flex flex-col gap-2 border-b border-slate-800/90 bg-[#080d18] px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Multi-Puzzle Pills */}
            <div className="flex flex-wrap items-center gap-1">
              {PUZZLES.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => changeActiveSessionPuzzle(p.id as PuzzleType)}
                  className={`rounded-md px-2 py-1 font-mono text-[11px] font-semibold transition ${
                    activeSession.puzzle === p.id
                      ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/50'
                      : 'bg-slate-900/80 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                  }`}
                >
                  {p.shortName}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setUseWcaInspection(!useWcaInspection)}
                className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                  useWcaInspection
                    ? 'border-amber-500/50 bg-amber-500/15 text-amber-200'
                    : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Clock className="h-3 w-3" />
                15s WCA
              </button>
              <button
                type="button"
                onClick={() => setMultiPhaseMode((v) => !v)}
                title="Tap Spacebar 4 times during solve to auto-split Cross / F2L / OLL / PLL"
                className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                  multiPhaseMode
                    ? 'border-indigo-400/60 bg-indigo-500/20 text-indigo-200'
                    : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Zap className="h-3 w-3" />
                CFOP Splits
              </button>
              <button
                type="button"
                onClick={nextScramble}
                className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-cyan-400 hover:text-cyan-200"
              >
                <RefreshCw className="h-3 w-3" />
                New
              </button>
              {PUZZLE_MAP[activeSession.puzzle].supports3D && (
                <button
                  type="button"
                  onClick={() => handleOpenInGraph(currentScramble)}
                  className="flex items-center gap-1 rounded-md border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/25"
                >
                  <ExternalLink className="h-3 w-3" />
                  3D Graph
                </button>
              )}
            </div>
          </div>

          {/* Scramble Text + 3x3 Preview */}
          <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-800/80 bg-slate-950/80 px-4 py-2.5">
            <div className="flex-1 whitespace-pre-wrap font-mono text-sm font-semibold tracking-wide text-slate-100 sm:text-base">
              {currentScramble}
            </div>
            {scramblePreviewState && (
              <div className="hidden shrink-0 sm:block" title="3x3 Scramble State Preview">
                <CubeMiniSvg state={scramblePreviewState} size={52} />
              </div>
            )}
          </div>
        </div>

        {/* Hardware & Input Mode Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/70 bg-slate-950/60 px-4 py-2">
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Input:
            </span>
            <button
              type="button"
              onClick={() => setTimerInputMode('keyboard')}
              className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                timerInputMode === 'keyboard'
                  ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/40'
                  : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
              }`}
            >
              <Keyboard className="h-3.5 w-3.5" />
              Spacebar / Touch
            </button>
            <button
              type="button"
              onClick={() => setTimerInputMode('stackmat')}
              className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                timerInputMode === 'stackmat'
                  ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/40'
                  : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
              }`}
            >
              <Cable className="h-3.5 w-3.5" />
              Stackmat Audio Cable
            </button>
            <button
              type="button"
              onClick={() => setTimerInputMode('bluetooth')}
              className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                timerInputMode === 'bluetooth'
                  ? 'bg-indigo-500/20 text-indigo-200 ring-1 ring-indigo-400/40'
                  : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
              }`}
            >
              <Bluetooth className="h-3.5 w-3.5" />
              Bluetooth Smart Cube
            </button>
          </div>

          <div className="flex items-center gap-2">
            {timerInputMode === 'keyboard' && (
              <div className="flex items-center gap-1 rounded-md border border-slate-800 bg-slate-900/90 px-2 py-0.5 text-[11px]">
                <span className="text-slate-500">Hold:</span>
                {[0, 100, 200, 300].map((ms) => (
                  <button
                    key={ms}
                    type="button"
                    onClick={() => setHoldDelayMs(ms)}
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold transition ${
                      holdDelayMs === ms
                        ? 'bg-cyan-500/25 text-cyan-200'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {ms === 0 ? '0ms' : `${ms}ms`}
                  </button>
                ))}
              </div>
            )}
            {hardwareError && (
              <span className="text-[11px] font-medium text-rose-300">{hardwareError}</span>
            )}
          </div>
        </div>

        {/* Hardware Connection Drawer (when Stackmat or Bluetooth selected) */}
        {timerInputMode === 'stackmat' && (
          <div className="flex flex-col gap-2 border-b border-emerald-500/20 bg-emerald-950/15 px-4 py-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {/* Live Cable Lock Status Badge */}
              <div className="flex flex-wrap items-center gap-2">
                {stackmatTelemetry.state === 'cable_locked' ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/50 bg-emerald-500/20 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-200 shadow-[0_0_12px_rgba(16,185,129,0.25)]">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    CABLE LOCKED ({stackmatTelemetry.generation ?? 'Gen3/4'} • {stackmatTelemetry.latencyMs}ms • {stackmatTelemetry.packetsPerSec} Hz)
                  </span>
                ) : stackmatTelemetry.state === 'listening_no_signal' ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-amber-500/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-amber-200">
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                    LISTENING — NO STACKMAT CABLE SIGNAL ({stackmatTelemetry.latencyMs}ms)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-900 px-2.5 py-0.5 font-mono text-[11px] text-slate-400">
                    <Mic className="h-3.5 w-3.5" />
                    DISCONNECTED
                  </span>
                )}

                {/* Active Input Role Pill */}
                {stackmatTelemetry.state !== 'disconnected' && stackmatTelemetry.activeDeviceLabel && (
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                      stackmatTelemetry.activeDeviceRole === 'external_cable' ||
                      stackmatTelemetry.activeDeviceRole === 'stereo_mix'
                        ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200'
                        : stackmatTelemetry.activeDeviceRole === 'main_mic'
                          ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                          : 'border-slate-700 bg-slate-900 text-slate-300'
                    }`}
                  >
                    {stackmatTelemetry.activeDeviceRole === 'stereo_mix'
                      ? 'Stereo Mix: '
                      : stackmatTelemetry.activeDeviceRole === 'main_mic'
                        ? 'Laptop Main Mic: '
                        : stackmatTelemetry.activeDeviceRole === 'external_cable'
                          ? 'External Cable: '
                          : 'Input: '}
                    {stackmatTelemetry.activeDeviceLabel}
                  </span>
                )}
              </div>

              {/* Controls & VU Meter */}
              <div className="flex flex-wrap items-center gap-2">
                {/* Start 15s Inspection manually or via 2x Stackmat Reset */}
                {stackmatTelemetry.state === 'cable_locked' && (
                  <button
                    type="button"
                    onClick={() => {
                      if (phase === 'inspecting') {
                        setPhase('idle');
                        phaseRef.current = 'idle';
                      } else {
                        startInspectionCountdown();
                      }
                    }}
                    className={`rounded-md border px-2.5 py-1 text-[11px] font-bold transition ${
                      phase === 'inspecting'
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25'
                    }`}
                  >
                    {phase === 'inspecting' ? 'Cancel Inspection' : 'Start 15s Insp (or 2× Reset)'}
                  </button>
                )}

                {resetTapCount === 1 && phase !== 'inspecting' && (
                  <span className="rounded bg-amber-500/20 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-300">
                    Reset 1/2 — press Reset again for 15s
                  </span>
                )}

                {audioDevices.length > 0 && (
                  <select
                    value={selectedAudioId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setSelectedAudioId(id);
                      if (stackmatTelemetry.state !== 'disconnected') {
                        void handleConnectStackmat(id);
                      }
                    }}
                    className="max-w-[260px] rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-200"
                  >
                    <option value="">Default System Input</option>
                    {audioDevices.map((d) => (
                      <option key={d.deviceId} value={d.deviceId}>
                        [{d.tag}] {d.label}
                      </option>
                    ))}
                  </select>
                )}

                <div className="flex items-center gap-1.5" title="Live audio input level">
                  <Volume2 className="h-3.5 w-3.5 text-slate-400" />
                  <div className="h-2 w-16 overflow-hidden rounded-full bg-slate-900">
                    <div
                      className={`h-full transition-all duration-75 ${
                        stackmatTelemetry.state === 'cable_locked'
                          ? 'bg-emerald-400'
                          : 'bg-amber-400'
                      }`}
                      style={{ width: `${Math.round(stackmatTelemetry.rms * 100)}%` }}
                    />
                  </div>
                </div>

                {stackmatPacket && stackmatTelemetry.state === 'cable_locked' && (
                  <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                    Pads: {stackmatPacket.leftHand ? 'L' : '·'}
                    {stackmatPacket.rightHand ? 'R' : '·'} [{stackmatPacket.polarity}]
                  </span>
                )}

                {stackmatTelemetry.state !== 'disconnected' ? (
                  <button
                    type="button"
                    onClick={handleDisconnectStackmat}
                    className="rounded-md border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-[11px] font-semibold text-rose-200"
                  >
                    Disconnect
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleConnectStackmat()}
                      className="rounded-md bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-emerald-400"
                    >
                      Listen on Audio Jack
                    </button>
                    <button
                      type="button"
                      onClick={handleSimulateStackmat}
                      className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-300 hover:text-white"
                    >
                      Test Signal
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setShowCableGuide((v) => !v)}
                  className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-cyan-300 hover:border-cyan-400"
                >
                  <HelpCircle className="h-3 w-3" />
                  Combo Port / 2-Ring Guide
                </button>
              </div>
            </div>

            {/* Automatic Warning if listening on Laptop Main Mic or no packets received */}
            {(showCableGuide ||
              (stackmatTelemetry.state === 'listening_no_signal' &&
                stackmatTelemetry.activeDeviceRole === 'main_mic')) && (
              <div className="rounded-lg border border-amber-500/35 bg-amber-950/35 px-3 py-2 text-[11px] leading-relaxed text-amber-100">
                <div className="font-bold text-amber-300">
                  Single Combo Port (Headphone+Mic) + 2-Ring (TRS) Cable Notice:
                </div>
                <p className="mt-0.5 text-amber-100/90">
                  A single laptop combo port expects a <strong>3-ring (TRRS)</strong> plug where the
                  extra ring carries the Mic signal. Plugging a <strong>2-ring (TRS)</strong> cable
                  directly into a combo port shorts the Mic pin to Ground, so Windows keeps using
                  your <strong>Laptop Main Mic</strong> instead of the Stackmat cable.
                </p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-amber-200/90">
                  <li>
                    <strong>Fix 1 (Check Realtek Audio Console first):</strong> When you plug the
                    cable in, if a popup asks &ldquo;Which device did you plug in?&rdquo;, choose{' '}
                    <strong>Mic In</strong> (not Headphones).
                  </li>
                  <li>
                    <strong>Fix 2 (Guaranteed Hardware Fix, ~$3):</strong> Plug a{' '}
                    <strong>3-ring TRRS Headset Splitter</strong> (splits 1 combo port → Pink Mic +
                    Green Headphone) into your laptop, then plug your 2-ring Stackmat cable into the{' '}
                    <strong>Pink Mic</strong> jack!
                  </li>
                  <li>
                    <strong>Auto-Polarity:</strong> Polarity is auto-detected simultaneously — as
                    soon as the Stackmat signal reaches the mic input, the badge above turns{' '}
                    <strong className="text-emerald-300">CABLE LOCKED</strong> (~5.8ms latency).
                  </li>
                </ul>
              </div>
            )}
          </div>
        )}

        {timerInputMode === 'bluetooth' && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-indigo-500/20 bg-indigo-950/20 px-4 py-2.5 text-xs">
            <div className="flex items-center gap-2">
              {bleInfo.connected ? (
                <BluetoothConnected className="h-4 w-4 text-cyan-400" />
              ) : (
                <Bluetooth className="h-4 w-4 text-indigo-400" />
              )}
              <span className="font-semibold text-indigo-200">
                {bleInfo.connected
                  ? `Connected: ${bleInfo.name} (${bleInfo.brand})`
                  : 'Web Bluetooth Smart Cube (GAN • Giiker/Xiaomi • GoCube • MoYu)'}
              </span>
              {bleMoves.length > 0 && (
                <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-[10px] text-cyan-300">
                  {bleMoves.length} moves ({bleMoves.slice(-6).join(' ')})
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {bleInfo.connected ? (
                <>
                  {phase === 'running' && (
                    <button
                      type="button"
                      onClick={handleFinishBleSolve}
                      className="rounded-md bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-slate-950"
                    >
                      Mark Solved &amp; Save
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => bleDriverRef.current?.disconnect()}
                    className="rounded-md border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-[11px] font-semibold text-rose-200"
                  >
                    Disconnect
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleConnectBluetooth()}
                  className="rounded-md bg-indigo-500 px-3 py-1 text-[11px] font-bold text-white hover:bg-indigo-400"
                >
                  Pair Smart Cube
                </button>
              )}
            </div>
          </div>
        )}

        {/* Huge Interactive Timer Display */}
        <div
          onMouseDown={() => {
            if (timerInputMode !== 'keyboard') return;
            if (phase === 'running') {
              finishSolve(performance.now() - startTimeRef.current, 'keyboard');
            } else {
              setPhase('ready');
            }
          }}
          onMouseUp={() => {
            if (timerInputMode !== 'keyboard') return;
            if (phase === 'ready') startTimerRun();
          }}
          className="flex min-h-[230px] flex-1 cursor-pointer select-none flex-col items-center justify-center px-6 py-8"
        >
          <div className={`font-mono text-7xl font-bold tracking-tight transition-colors sm:text-8xl ${timerColorClass}`}>
            {phase === 'inspecting'
              ? inspectionLeftSec > 0
                ? `${inspectionLeftSec}`
                : inspectionLeftSec > -2
                  ? '+2'
                  : 'DNF'
              : formatTimeMs(elapsedMs)}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-center gap-3 text-xs text-slate-400">
            {phase === 'idle' && (
              <span>
                {timerInputMode === 'keyboard'
                  ? useWcaInspection
                    ? 'Press Spacebar to start 15s WCA Inspection'
                    : 'Hold Spacebar (or click & hold) until green, release to start'
                  : timerInputMode === 'stackmat'
                    ? 'Place both hands on Stackmat pads to arm timer'
                    : 'Turn your Bluetooth Smart Cube to start automatically'}
              </span>
            )}
            {phase === 'holding' && <span className="text-rose-300">Keep holding...</span>}
            {phase === 'ready' && <span className="font-semibold text-emerald-300">Release to start!</span>}
            {phase === 'running' && multiPhaseMode && (
              <span className="font-mono text-indigo-300">
                Phase {phaseTimestamps.length + 1}/4 ({phaseLabels[phaseTimestamps.length]}) — Tap Spacebar for next split
              </span>
            )}
          </div>

          {/* Live Quick ao5 / ao12 under timer (classic csTimer feel) */}
          <div className="mt-5 flex items-center gap-6 font-mono text-sm">
            <div className="text-slate-400">
              ao5:{' '}
              <strong className="text-cyan-300">{formatTimeMs(stats.ao5)}</strong>
            </div>
            <div className="text-slate-400">
              ao12:{' '}
              <strong className="text-emerald-300">{formatTimeMs(stats.ao12)}</strong>
            </div>
            {stats.stdDevMs !== null && (
              <div className="text-slate-500">
                σ: <strong className="text-slate-300">{(stats.stdDevMs / 1000).toFixed(2)}s</strong>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Panel: Rolling Trend Chart + Selected Solve Quick Inspect */}
        <div className="grid grid-cols-1 gap-3 border-t border-slate-800/90 bg-[#080d18] p-3.5 md:grid-cols-2">
          {/* Trend Chart SVG */}
          <div className="flex flex-col gap-1.5 rounded-xl border border-slate-800/80 bg-slate-950/70 p-3">
            <div className="flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1.5 font-semibold text-slate-300">
                <Activity className="h-3.5 w-3.5 text-cyan-400" />
                Session Trend (Last 40 Solves)
              </span>
              <div className="flex items-center gap-2 font-mono text-[10px]">
                <span className="text-slate-400">— Single</span>
                <span className="text-emerald-400">— ao5</span>
              </div>
            </div>

            {chartData ? (
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-24 w-full">
                <path
                  d={chartData.linePath}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="1.4"
                  vectorEffect="non-scaling-stroke"
                  opacity="0.7"
                />
                {chartData.ao5Path && (
                  <path
                    d={chartData.ao5Path}
                    fill="none"
                    stroke="#34d399"
                    strokeWidth="2.2"
                    vectorEffect="non-scaling-stroke"
                  />
                )}
              </svg>
            ) : (
              <div className="flex h-24 items-center justify-center text-xs text-slate-600">
                Complete at least 2 solves to plot trend &amp; rolling ao5
              </div>
            )}
          </div>

          {/* Selected Solve Detail & Sync */}
          <div className="flex flex-col justify-between gap-2 rounded-xl border border-slate-800/80 bg-slate-950/70 p-3">
            {selectedSolve ? (
              <>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-base font-bold text-slate-100">
                      {formatTimeMs(getEffectiveTimeMs(selectedSolve))}
                      {selectedSolve.penalty === '+2' ? '+' : ''}
                    </span>
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                      {selectedSolve.puzzle} • {selectedSolve.source}
                    </span>
                    {selectedSolve.tps && (
                      <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
                        {selectedSolve.tps} TPS
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveView('analytics')}
                    className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 text-[10px] font-semibold text-emerald-200 hover:bg-emerald-500/25"
                  >
                    Analyze in Coach →
                  </button>
                </div>

                <div className="truncate font-mono text-[11px] text-slate-400" title={selectedSolve.scramble}>
                  {selectedSolve.scramble}
                </div>

                {selectedSolve.splits && (
                  <div className="grid grid-cols-4 gap-1 font-mono text-[10px]">
                    <div className="rounded bg-slate-900 px-1.5 py-1 text-center">
                      <div className="text-slate-500">Cross</div>
                      <div className="font-bold text-cyan-300">{formatTimeMs(selectedSolve.splits.crossMs)}</div>
                    </div>
                    <div className="rounded bg-slate-900 px-1.5 py-1 text-center">
                      <div className="text-slate-500">F2L</div>
                      <div className="font-bold text-indigo-300">{formatTimeMs(selectedSolve.splits.f2lMs)}</div>
                    </div>
                    <div className="rounded bg-slate-900 px-1.5 py-1 text-center">
                      <div className="text-slate-500">OLL</div>
                      <div className="font-bold text-amber-300">{formatTimeMs(selectedSolve.splits.ollMs)}</div>
                    </div>
                    <div className="rounded bg-slate-900 px-1.5 py-1 text-center">
                      <div className="text-slate-500">PLL</div>
                      <div className="font-bold text-emerald-300">{formatTimeMs(selectedSolve.splits.pllMs)}</div>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-600">
                Select any solve from the session list to inspect splits or sync to 3D Graph
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
