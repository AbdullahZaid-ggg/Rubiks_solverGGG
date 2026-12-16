import { ALL_ALGS, F2L_ALGS, OLL_ALGS, PLL_ALGS } from '../algs';
import { isSolved } from '../cube';
import { formatTimeMs } from '../speedcube/puzzles';
import { analyzeSpeedcubePerformance, computeSessionStats, getEffectiveTimeMs } from '../speedcube/stats';
import { useCubeGraphStore } from '../store/useCubeGraphStore';
import { useSpeedcubeStore } from '../store/useSpeedcubeStore';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: number;
  modelUsed?: string;
}

const STORAGE_KEY = 'cayleycube-ai-api-key';

export function getSavedApiKey(): string {
  if (typeof window !== 'undefined') {
    const local = window.localStorage.getItem(STORAGE_KEY);
    if (local && local.trim()) return local.trim();
  }
  const envKey = import.meta.env.VITE_GEMINI_API_KEY as string | undefined;
  return envKey?.trim() ?? '';
}

export function saveApiKey(key: string): void {
  if (typeof window === 'undefined') return;
  const trimmed = key.trim();
  if (trimmed) {
    window.localStorage.setItem(STORAGE_KEY, trimmed);
  } else {
    window.localStorage.removeItem(STORAGE_KEY);
  }
}

/**
 * Builds a rich, real-time system instruction grounding the AI in CayleyCube's
 * live 3D cube state, Cayley graph, csTimer session stats, CFOP splits, and Alg Mastery.
 */
function buildSystemContext(): string {
  const speed = useSpeedcubeStore.getState();
  const graph = useCubeGraphStore.getState();

  const session =
    speed.sessions.find((s) => s.id === speed.activeSessionId) ?? speed.sessions[0];
  const solves = session?.solves ?? [];
  const stats = computeSessionStats(solves);
  const diag = analyzeSpeedcubePerformance(solves);

  const countMastered = (list: readonly { id: string }[]) =>
    list.filter((a) => speed.algMastery[a.id] === 'mastered').length;
  const learningAlgs = ALL_ALGS.filter((a) => speed.algMastery[a.id] === 'learning')
    .slice(0, 10)
    .map((a) => `${a.name} (${a.alg})`);

  const recentSolves = solves
    .slice(-8)
    .map((s, idx) => {
      const eff = formatTimeMs(getEffectiveTimeMs(s));
      const sp = s.splits
        ? ` [Cross:${formatTimeMs(s.splits.crossMs)} F2L:${formatTimeMs(s.splits.f2lMs)} OLL:${formatTimeMs(s.splits.ollMs)} PLL:${formatTimeMs(s.splits.pllMs)}]`
        : '';
      return `#${solves.length - Math.min(8, solves.length) + idx + 1}: ${eff}${s.penalty === '+2' ? '+' : ''} (${s.source})${sp} | ${s.scramble}`;
    })
    .join('\n');

  const graphNodesCount = Object.keys(graph.nodes).length;
  const graphEdgesCount = Object.keys(graph.edges).length;

  return `You are **CayleyCube AI**, an elite world-class Rubik's Cube Speedcubing Coach, CFOP/Roux/ZBLL Grandmaster, and Group-Theory Assistant built directly into the **CayleyCube** web application.

=== APP CAPABILITIES YOU KNOW ===
1. **3D Graph & Solver**: Interactive 3D cube + Cayley state-space graph, WCA scramble runner, 2D Color Net Editor with solvability parity checks, and Bidirectional BFS + Kociemba Two-Phase (≤20 moves) solver.
2. **csTimer Pro**: Multi-puzzle timer (2x2–5x5, OH, BLD, Pyra, Skewb, Megaminx), 15s WCA inspection (8s/12s chimes, +2/DNF), Stackmat 3.5mm Audio Jack decoder (~2.7ms AudioWorklet), Web Bluetooth Smart Cube, and 4-phase CFOP split tracking.
3. **CFOP Academy**: Complete F2L (41), OLL (57), PLL (21), COLL, ZBLL, WV, and CMLL with 3D playback, Home Grip & regrip analysis, move-by-move fingertricks, memorization trigger chunking, and a 60–240 BPM Look-Ahead Metronome Lab.
4. **Coach & Plan**: Automated CFOP bottleneck diagnosis & personalized daily Road-to-Sub-X training plans.

=== LIVE USER TELEMETRY (SYNCED RIGHT NOW) ===
- Current Workspace Tab: ${speed.activeView}
- Target Speedcubing Goal: ${speed.trainingGoal}
- Active Timer Session: "${session?.name ?? 'None'}" (${session?.puzzle ?? '3x3'}, ${solves.length} solves)
- Timer Stats: Best Single=${formatTimeMs(stats.bestSingle)}, Mean=${formatTimeMs(stats.sessionMean)}, ao5=${formatTimeMs(stats.ao5)}, Best ao5=${formatTimeMs(stats.bestAo5)}, ao12=${formatTimeMs(stats.ao12)}, Best ao12=${formatTimeMs(stats.bestAo12)}, StdDev=${stats.stdDevMs ? (stats.stdDevMs / 1000).toFixed(2) + 's' : 'N/A'}
- CFOP Diagnosis: ${
    diag
      ? `Tier=${diag.currentTier}, Weakest Phase=${diag.weakestPhase}, Est TPS=${diag.estimatedTps.toFixed(2)}, Consistency=${diag.consistencyPct}%, Splits(Cross=${(diag.actualRatios.cross * 100).toFixed(1)}%, F2L=${(diag.actualRatios.f2l * 100).toFixed(1)}%, OLL=${(diag.actualRatios.oll * 100).toFixed(1)}%, PLL=${(diag.actualRatios.pll * 100).toFixed(1)}%)`
      : 'No solves recorded in active session yet'
  }
- Academy Alg Mastery: F2L ${countMastered(F2L_ALGS)}/41, OLL ${countMastered(OLL_ALGS)}/57, PLL ${countMastered(PLL_ALGS)}/21, Total ${countMastered(ALL_ALGS)}/${ALL_ALGS.length}
- Currently Learning Algs: ${learningAlgs.length > 0 ? learningAlgs.join('; ') : 'None marked yet'}
- 3D Cube State: ${isSolved(graph.activeNodeId) ? 'SOLVED' : graph.activeNodeId} (Graph V=${graphNodesCount}, E=${graphEdgesCount}, Cycles=${graph.cyclesMerged})
- Active Solver Path: ${graph.solution ? `${graph.solution.moves.length} moves (${graph.solution.moves.join(' ')})` : 'None'}
- Recent Solves:
${recentSolves || '(No solves yet)'}

=== COACHING STYLE RULES ===
- Always give concrete, practical speedcubing advice: exact WCA notation, starting grip (Home Grip, thumb on F/D), exact fingertricks (R-index U, L-index U', U2 double-flick, thumb F', R-ring M'), trigger chunking for memorization, and look-ahead drills.
- Reference the user's real live stats/splits above whenever relevant.
- Keep answers structured, concise, scannable, and motivating.`;
}

function getEndpointCandidates(apiKey: string): { url: string; model: string }[] {
  const encodedKey = encodeURIComponent(apiKey);
  const isVertexExpress = apiKey.startsWith('AQ.');

  if (isVertexExpress) {
    return [
      {
        model: 'gemini-2.5-flash',
        url: `https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.5-flash:generateContent?key=${encodedKey}`,
      },
      {
        model: 'gemini-2.0-flash',
        url: `https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.0-flash:generateContent?key=${encodedKey}`,
      },
      {
        model: 'gemini-2.5-flash',
        url: `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodedKey}`,
      },
    ];
  }

  return [
    {
      model: 'gemini-2.5-flash',
      url: `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodedKey}`,
    },
    {
      model: 'gemini-2.0-flash',
      url: `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodedKey}`,
    },
  ];
}

export async function askGeminiCoach(
  history: readonly ChatMessage[],
  userPrompt: string,
  overrideApiKey?: string
): Promise<{ reply: string; modelUsed: string }> {
  const apiKey = (overrideApiKey ?? getSavedApiKey()).trim();
  if (!apiKey) {
    throw new Error('No Gemini API key configured. Open AI Settings to add your key.');
  }

  const systemText = buildSystemContext();
  const contents = [
    ...history.slice(-10).map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.text }],
    })),
    {
      role: 'user',
      parts: [{ text: userPrompt }],
    },
  ];

  const body = JSON.stringify({
    systemInstruction: {
      role: 'system',
      parts: [{ text: systemText }],
    },
    contents,
    generationConfig: {
      temperature: 0.7,
      maxOutputTokens: 1200,
    },
  });

  const candidates = getEndpointCandidates(apiKey);
  let lastError = 'Failed to reach Gemini AI endpoint.';

  for (const candidate of candidates) {
    try {
      const res = await fetch(candidate.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        lastError = `HTTP ${res.status}: ${errText.slice(0, 180)}`;
        continue;
      }

      const json = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      const text =
        json.candidates?.[0]?.content?.parts
          ?.map((p) => p.text ?? '')
          .join('')
          .trim() ?? '';

      if (text) {
        return { reply: text, modelUsed: candidate.model };
      }
      lastError = 'Model returned an empty response.';
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Network error calling Gemini API.';
    }
  }

  throw new Error(lastError);
}
