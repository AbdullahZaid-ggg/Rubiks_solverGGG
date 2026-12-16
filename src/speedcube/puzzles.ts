import { generateRandomScramble } from '../cube';

export type PuzzleType =
  | '3x3'
  | '2x2'
  | '4x4'
  | '5x5'
  | '3x3oh'
  | '3x3bld'
  | 'pyraminx'
  | 'skewb'
  | 'megaminx';

export interface PuzzleMeta {
  id: PuzzleType;
  name: string;
  shortName: string;
  defaultLength: number;
  supports3D: boolean;
  wcaEvent: string;
}

export const PUZZLES: readonly PuzzleMeta[] = [
  { id: '3x3', name: '3x3x3 Cube', shortName: '3x3', defaultLength: 20, supports3D: true, wcaEvent: '333' },
  { id: '2x2', name: '2x2x2 Cube', shortName: '2x2', defaultLength: 10, supports3D: false, wcaEvent: '222' },
  { id: '4x4', name: '4x4x4 Cube', shortName: '4x4', defaultLength: 40, supports3D: false, wcaEvent: '444' },
  { id: '5x5', name: '5x5x5 Cube', shortName: '5x5', defaultLength: 60, supports3D: false, wcaEvent: '555' },
  { id: '3x3oh', name: '3x3 One-Handed', shortName: '3x3 OH', defaultLength: 20, supports3D: true, wcaEvent: '333oh' },
  { id: '3x3bld', name: '3x3 Blindfolded', shortName: '3x3 BLD', defaultLength: 20, supports3D: true, wcaEvent: '333bf' },
  { id: 'pyraminx', name: 'Pyraminx', shortName: 'Pyra', defaultLength: 11, supports3D: false, wcaEvent: 'pyram' },
  { id: 'skewb', name: 'Skewb', shortName: 'Skewb', defaultLength: 11, supports3D: false, wcaEvent: 'skewb' },
  { id: 'megaminx', name: 'Megaminx', shortName: 'Mega', defaultLength: 70, supports3D: false, wcaEvent: 'minx' },
] as const;

export const PUZZLE_MAP: Record<PuzzleType, PuzzleMeta> = Object.fromEntries(
  PUZZLES.map((p) => [p.id, p])
) as Record<PuzzleType, PuzzleMeta>;

function randomPick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function generateNxNScramble(
  faces: readonly string[],
  axes: readonly number[],
  length: number
): string {
  const mods = ['', "'", '2'];
  const out: string[] = [];
  let prevFace = -1;
  let prevAxis = -1;
  let prevPrevAxis = -1;

  for (let i = 0; i < length; i++) {
    let idx: number;
    while (true) {
      idx = Math.floor(Math.random() * faces.length);
      if (idx === prevFace) continue;
      const axis = axes[idx];
      if (axis === prevAxis && axis === prevPrevAxis) continue;
      break;
    }
    out.push(`${faces[idx]}${randomPick(mods)}`);
    prevPrevAxis = prevAxis;
    prevAxis = axes[idx];
    prevFace = idx;
  }
  return out.join(' ');
}

export function generatePuzzleScramble(puzzle: PuzzleType): string {
  switch (puzzle) {
    case '3x3':
    case '3x3oh':
      return generateRandomScramble(20).join(' ');

    case '3x3bld': {
      const base = generateRandomScramble(20);
      const wideSuffix = randomPick(['', ' Rw', " Rw'", ' Rw2', ' Fw', " Fw'"]);
      const uSuffix = randomPick(['', ' Uw', " Uw'", ' Uw2']);
      return `${base.join(' ')}${wideSuffix}${uSuffix}`.trim();
    }

    case '2x2':
      return generateNxNScramble(['U', 'R', 'F'], [0, 1, 2], 10);

    case '4x4':
      return generateNxNScramble(
        ['U', 'R', 'F', 'D', 'L', 'B', 'Uw', 'Rw', 'Fw'],
        [0, 1, 2, 0, 1, 2, 0, 1, 2],
        40
      );

    case '5x5':
      return generateNxNScramble(
        ['U', 'R', 'F', 'D', 'L', 'B', 'Uw', 'Rw', 'Fw', 'Dw', 'Lw', 'Bw'],
        [0, 1, 2, 0, 1, 2, 0, 1, 2, 0, 1, 2],
        60
      );

    case 'pyraminx': {
      const faces = ['U', 'L', 'R', 'B'];
      const mods = ['', "'"];
      const moves: string[] = [];
      let prev = -1;
      for (let i = 0; i < 11; i++) {
        let idx = Math.floor(Math.random() * 4);
        while (idx === prev) idx = Math.floor(Math.random() * 4);
        moves.push(`${faces[idx]}${randomPick(mods)}`);
        prev = idx;
      }
      const tips = ['u', 'l', 'r', 'b'];
      for (const tip of tips) {
        const r = Math.floor(Math.random() * 3);
        if (r === 1) moves.push(tip);
        else if (r === 2) moves.push(`${tip}'`);
      }
      return moves.join(' ');
    }

    case 'skewb': {
      const faces = ['U', 'L', 'R', 'B'];
      const mods = ['', "'"];
      const moves: string[] = [];
      let prev = -1;
      for (let i = 0; i < 11; i++) {
        let idx = Math.floor(Math.random() * 4);
        while (idx === prev) idx = Math.floor(Math.random() * 4);
        moves.push(`${faces[idx]}${randomPick(mods)}`);
        prev = idx;
      }
      return moves.join(' ');
    }

    case 'megaminx': {
      // Standard Pochmann WCA Megaminx notation (7 lines x 10 R/D moves + U/U')
      const lines: string[] = [];
      for (let line = 0; line < 7; line++) {
        const seq: string[] = [];
        for (let i = 0; i < 5; i++) {
          seq.push(Math.random() < 0.5 ? 'R++' : 'R--');
          seq.push(Math.random() < 0.5 ? 'D++' : 'D--');
        }
        seq.push(Math.random() < 0.5 ? 'U' : "U'");
        lines.push(seq.join(' '));
      }
      return lines.join('\n');
    }
  }
}

export function formatTimeMs(ms: number | null | undefined, compact = false): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '—';
  if (ms < 0) return 'DNF';
  const totalSec = ms / 1000;
  if (totalSec < 60) {
    return totalSec.toFixed(compact ? 2 : 2);
  }
  const mins = Math.floor(totalSec / 60);
  const remSec = totalSec - mins * 60;
  return `${mins}:${remSec < 10 ? '0' : ''}${remSec.toFixed(2)}`;
}
