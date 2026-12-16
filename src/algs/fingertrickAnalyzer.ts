import { ALL_MOVES, invertMoves, type Move } from '../cube';
import type { AlgAnalysis, FingertrickStep } from './types';

const VALID_HTM = new Set<string>(ALL_MOVES);

const FINGER_MAP: Record<string, { finger: string; hand: 'R' | 'L' | 'Both'; note?: string }> = {
  R:   { finger: 'R Wrist CW', hand: 'R' },
  "R'": { finger: 'R Wrist CCW', hand: 'R' },
  R2:  { finger: 'R Wrist 180°', hand: 'R' },
  L:   { finger: 'L Wrist CW', hand: 'L' },
  "L'": { finger: 'L Wrist CCW', hand: 'L' },
  L2:  { finger: 'L Wrist 180°', hand: 'L' },
  U:   { finger: 'R Index Flick', hand: 'R' },
  "U'": { finger: 'L Index Flick', hand: 'L' },
  U2:  { finger: 'R Index→Middle Double', hand: 'R', note: 'No regrip double-flick' },
  D:   { finger: 'L Ring Push', hand: 'L' },
  "D'": { finger: 'R Ring Push', hand: 'R' },
  D2:  { finger: 'R Ring→Pinky Double', hand: 'R' },
  F:   { finger: 'R Index Down', hand: 'R' },
  "F'": { finger: 'R Thumb Up / L Index', hand: 'R', note: 'Thumb push avoids regrip' },
  F2:  { finger: 'R Index→Middle Down', hand: 'R' },
  B:   { finger: 'R Index Back-Push', hand: 'R' },
  "B'": { finger: 'L Index Back-Push', hand: 'L' },
  B2:  { finger: 'R Index+Middle Back', hand: 'R' },
  r:   { finger: 'R Wide Wrist CW', hand: 'R' },
  "r'": { finger: 'R Wide Wrist CCW', hand: 'R' },
  r2:  { finger: 'R Wide 180°', hand: 'R' },
  l:   { finger: 'L Wide Wrist CW', hand: 'L' },
  "l'": { finger: 'L Wide Wrist CCW', hand: 'L' },
  f:   { finger: 'R Index Wide F', hand: 'R' },
  "f'": { finger: 'R Thumb Wide F′', hand: 'R' },
  M:   { finger: 'L Ring Push (Back-Down)', hand: 'L' },
  "M'": { finger: 'R Ring Flick (Bottom-Back)', hand: 'R', note: 'Key for H/Z/U-Perms' },
  M2:  { finger: 'R Ring→Middle Double', hand: 'R', note: 'Fastest M2 execution' },
  S:   { finger: 'R Index S-Push', hand: 'R' },
  "S'": { finger: 'L Index S′-Push', hand: 'L' },
  x:   { finger: 'Cube Rotation x (R dir)', hand: 'Both' },
  "x'": { finger: 'Cube Rotation x′ (R′ dir)', hand: 'Both' },
  y:   { finger: 'Cube Rotation y (U dir)', hand: 'Both' },
  "y'": { finger: 'Cube Rotation y′ (U′ dir)', hand: 'Both' },
  y2:  { finger: 'Cube Rotation y2', hand: 'Both' },
};

const KNOWN_TRIGGERS: { name: string; pattern: string }[] = [
  { name: 'Sexy Move', pattern: "R U R' U'" },
  { name: 'Inverse Sexy', pattern: "U R U' R'" },
  { name: 'Left Sexy', pattern: "L' U' L U" },
  { name: 'Sledgehammer', pattern: "R' F R F'" },
  { name: 'Hedgeslammer', pattern: "F R' F' R" },
  { name: 'Sune', pattern: "R U R' U R U2 R'" },
  { name: 'Antisune', pattern: "R U2 R' U' R U' R'" },
  { name: 'Fat Sune', pattern: "r U R' U R U2 r'" },
  { name: 'T-OLL Trigger', pattern: "F R U R' U' F'" },
  { name: 'Niklas', pattern: "R U' L' U R' U' L" },
];

export function tokenizeAlg(alg: string): string[] {
  return alg
    .replace(/[()[\]]/g, ' ')
    .replace(/[’`´]/g, "'")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

/**
 * Convert an algorithm string into pure outer-layer HTM moves that our 3x3 facelet engine
 * can execute directly for 3D visualization & State-Space Graph projection.
 * Wide moves (r, l, f, u, d, b) and M-slices are translated into their equivalent outer moves
 * (preserving relative piece positions accurately for outer-layer algs, or best-effort for slices).
 */
export function algToPlayableMoves(alg: string): Move[] {
  const tokens = tokenizeAlg(alg);
  const out: Move[] = [];

  for (const raw of tokens) {
    if (VALID_HTM.has(raw)) {
      out.push(raw as Move);
      continue;
    }
    // Expand common slice/wide tokens into pure outer-layer equivalents (ignoring whole-cube orientation shift)
    switch (raw) {
      case 'M':
        out.push("R'", 'L');
        break;
      case "M'":
        out.push('R', "L'");
        break;
      case 'M2':
        out.push('R2', 'L2');
        break;
      case 'r':
      case 'Rw':
        out.push('L');
        break;
      case "r'":
      case "Rw'":
        out.push("L'");
        break;
      case 'r2':
      case 'Rw2':
        out.push('L2');
        break;
      case 'l':
      case 'Lw':
        out.push('R');
        break;
      case "l'":
      case "Lw'":
        out.push("R'");
        break;
      case 'f':
      case 'Fw':
        out.push('B');
        break;
      case "f'":
      case "Fw'":
        out.push("B'");
        break;
      case 'u':
      case 'Uw':
        out.push('D');
        break;
      case "u'":
      case "Uw'":
        out.push("D'");
        break;
      default:
        // Skip pure cube rotations (x, y, z) in fixed-center frame
        break;
    }
  }
  return out;
}

export function getSetupMovesForAlg(alg: string): Move[] {
  return invertMoves(algToPlayableMoves(alg));
}

export function analyzeAlgorithm(alg: string): AlgAnalysis {
  const tokens = tokenizeAlg(alg);
  const normalized = tokens.join(' ');

  const triggers: string[] = [];
  for (const t of KNOWN_TRIGGERS) {
    if (normalized.includes(t.pattern)) {
      triggers.push(t.name);
    }
  }

  const steps: FingertrickStep[] = tokens.map((token) => {
    const info = FINGER_MAP[token];
    if (info) {
      return { token, finger: info.finger, hand: info.hand, note: info.note };
    }
    return { token, finger: 'Standard Turn', hand: 'Both' };
  });

  const facesUsed = new Set(
    tokens
      .filter((t) => !['x', "x'", 'x2', 'y', "y'", 'y2', 'z', "z'", 'z2'].includes(t))
      .map((t) => t[0].toUpperCase())
  );
  const is2Gen = facesUsed.size <= 2 && facesUsed.has('R') && facesUsed.has('U');
  const isRUF = Array.from(facesUsed).every((f) => ['R', 'U', 'F', 'M', 'D'].includes(f));
  const hasRotations = tokens.some((t) => ['x', "x'", 'y', "y'", 'z', "z'"].includes(t));

  let ergonomicGrade: 'S' | 'A' | 'B' | 'C' = 'A';
  if (is2Gen && !hasRotations) ergonomicGrade = 'S';
  else if (isRUF && !hasRotations) ergonomicGrade = 'A';
  else if (hasRotations || facesUsed.has('B')) ergonomicGrade = 'B';
  else ergonomicGrade = 'A';

  return {
    tokens,
    htmCount: tokens.filter((t) => !['x', "x'", 'x2', 'y', "y'", 'y2', 'z', "z'", 'z2'].includes(t)).length,
    triggers,
    steps,
    ergonomicGrade,
    is2Gen,
    isRUF,
  };
}
