import type { Face, Move } from './types';

export const FACES: readonly Face[] = ['U', 'R', 'F', 'D', 'L', 'B'] as const;

export const FACE_INDEX: Record<Face, number> = {
  U: 0,
  R: 1,
  F: 2,
  D: 3,
  L: 4,
  B: 5,
};

export const FACE_NAMES: Record<Face, string> = {
  U: 'Up (White)',
  R: 'Right (Red)',
  F: 'Front (Green)',
  D: 'Down (Yellow)',
  L: 'Left (Orange)',
  B: 'Back (Blue)',
};

export const FACE_HEX: Record<Face, string> = {
  U: '#f8fafc', // crisp white
  R: '#ef4444', // vivid red
  F: '#22c55e', // vivid green
  D: '#facc15', // bright yellow
  L: '#f97316', // bright orange
  B: '#3b82f6', // royal blue
};

export const FACE_DARK_HEX: Record<Face, string> = {
  U: '#cbd5e1',
  R: '#b91c1c',
  F: '#15803d',
  D: '#ca8a04',
  L: '#c2410c',
  B: '#1d4ed8',
};

export const ALL_MOVES: readonly Move[] = [
  'U', 'U2', "U'",
  'R', 'R2', "R'",
  'F', 'F2', "F'",
  'D', 'D2', "D'",
  'L', 'L2', "L'",
  'B', 'B2', "B'",
] as const;

export const UI_MOVES_BY_FACE: Record<Face, readonly [Move, Move, Move]> = {
  U: ['U', "U'", 'U2'],
  R: ['R', "R'", 'R2'],
  F: ['F', "F'", 'F2'],
  D: ['D', "D'", 'D2'],
  L: ['L', "L'", 'L2'],
  B: ['B', "B'", 'B2'],
};

export const BASIC_MOVES: readonly Move[] = ['U', 'R', 'F', 'D', 'L', 'B'] as const;
export const QTM_MOVES: readonly Move[] = [
  'U', "U'", 'R', "R'", 'F', "F'", 'D', "D'", 'L', "L'", 'B', "B'",
] as const;

export const SOLVED_FACELETS =
  'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB';

export const CENTER_INDICES: Record<Face, number> = {
  U: 4,
  R: 13,
  F: 22,
  D: 31,
  L: 40,
  B: 49,
};

/**
 * Corner facelet positions in Kociemba URFDLB indexing (clockwise from U/D sticker).
 * Order: URF(0), UFL(1), ULB(2), UBR(3), DFR(4), DLF(5), DBL(6), DRB(7)
 */
export const CORNER_FACELETS: readonly (readonly [number, number, number])[] = [
  [8, 9, 20],   // URF: U8, R0, F2
  [6, 18, 38],  // UFL: U6, F0, L2
  [0, 36, 47],  // ULB: U0, L0, B2
  [2, 45, 11],  // UBR: U2, B0, R2
  [29, 26, 15], // DFR: D2, F8, R6
  [27, 44, 24], // DLF: D0, L8, F6
  [33, 53, 42], // DBL: D6, B8, L6
  [35, 17, 51], // DRB: D8, R8, B6
];

export const CORNER_COLORS: readonly (readonly [Face, Face, Face])[] = [
  ['U', 'R', 'F'],
  ['U', 'F', 'L'],
  ['U', 'L', 'B'],
  ['U', 'B', 'R'],
  ['D', 'F', 'R'],
  ['D', 'L', 'F'],
  ['D', 'B', 'L'],
  ['D', 'R', 'B'],
];

/**
 * Edge facelet positions in Kociemba URFDLB indexing.
 * Order: UR(0), UF(1), UL(2), UB(3), DR(4), DF(5), DL(6), DB(7), FR(8), FL(9), BL(10), BR(11)
 */
export const EDGE_FACELETS: readonly (readonly [number, number])[] = [
  [5, 10],  // UR: U5, R1
  [7, 19],  // UF: U7, F1
  [3, 37],  // UL: U3, L1
  [1, 46],  // UB: U1, B1
  [32, 16], // DR: D5, R7
  [28, 25], // DF: D1, F7
  [30, 43], // DL: D3, L7
  [34, 52], // DB: D7, B7
  [23, 12], // FR: F5, R3
  [21, 41], // FL: F3, L5
  [50, 39], // BL: B5, L3
  [48, 14], // BR: B3, R5
];

export const EDGE_COLORS: readonly (readonly [Face, Face])[] = [
  ['U', 'R'],
  ['U', 'F'],
  ['U', 'L'],
  ['U', 'B'],
  ['D', 'R'],
  ['D', 'F'],
  ['D', 'L'],
  ['D', 'B'],
  ['F', 'R'],
  ['F', 'L'],
  ['B', 'L'],
  ['B', 'R'],
];

export interface MoveDefinition {
  move: Move;
  face: Face;
  faceIndex: number;
  /** 1 = 90° CW, 2 = 180°, 3 = 90° CCW */
  turns: 1 | 2 | 3;
  inverse: Move;
  /** 3D rotation axis for Three.js */
  axis: 'x' | 'y' | 'z';
  /** Coordinate slice (+1 or -1) on that axis */
  layer: 1 | -1;
  /** Signed angle in radians for Three.js right-handed rotation */
  angle: number;
}

const HALF_PI = Math.PI / 2;

export const MOVE_META: Record<Move, MoveDefinition> = {
  U:    { move: 'U',    face: 'U', faceIndex: 0, turns: 1, inverse: "U'", axis: 'y', layer:  1, angle: -HALF_PI },
  U2:   { move: 'U2',   face: 'U', faceIndex: 0, turns: 2, inverse: 'U2', axis: 'y', layer:  1, angle: -Math.PI },
  "U'": { move: "U'",   face: 'U', faceIndex: 0, turns: 3, inverse: 'U',  axis: 'y', layer:  1, angle:  HALF_PI },

  R:    { move: 'R',    face: 'R', faceIndex: 1, turns: 1, inverse: "R'", axis: 'x', layer:  1, angle: -HALF_PI },
  R2:   { move: 'R2',   face: 'R', faceIndex: 1, turns: 2, inverse: 'R2', axis: 'x', layer:  1, angle: -Math.PI },
  "R'": { move: "R'",   face: 'R', faceIndex: 1, turns: 3, inverse: 'R',  axis: 'x', layer:  1, angle:  HALF_PI },

  F:    { move: 'F',    face: 'F', faceIndex: 2, turns: 1, inverse: "F'", axis: 'z', layer:  1, angle: -HALF_PI },
  F2:   { move: 'F2',   face: 'F', faceIndex: 2, turns: 2, inverse: 'F2', axis: 'z', layer:  1, angle: -Math.PI },
  "F'": { move: "F'",   face: 'F', faceIndex: 2, turns: 3, inverse: 'F',  axis: 'z', layer:  1, angle:  HALF_PI },

  D:    { move: 'D',    face: 'D', faceIndex: 3, turns: 1, inverse: "D'", axis: 'y', layer: -1, angle:  HALF_PI },
  D2:   { move: 'D2',   face: 'D', faceIndex: 3, turns: 2, inverse: 'D2', axis: 'y', layer: -1, angle:  Math.PI },
  "D'": { move: "D'",   face: 'D', faceIndex: 3, turns: 3, inverse: 'D',  axis: 'y', layer: -1, angle: -HALF_PI },

  L:    { move: 'L',    face: 'L', faceIndex: 4, turns: 1, inverse: "L'", axis: 'x', layer: -1, angle:  HALF_PI },
  L2:   { move: 'L2',   face: 'L', faceIndex: 4, turns: 2, inverse: 'L2', axis: 'x', layer: -1, angle:  Math.PI },
  "L'": { move: "L'",   face: 'L', faceIndex: 4, turns: 3, inverse: 'L',  axis: 'x', layer: -1, angle: -HALF_PI },

  B:    { move: 'B',    face: 'B', faceIndex: 5, turns: 1, inverse: "B'", axis: 'z', layer: -1, angle:  HALF_PI },
  B2:   { move: 'B2',   face: 'B', faceIndex: 5, turns: 2, inverse: 'B2', axis: 'z', layer: -1, angle:  Math.PI },
  "B'": { move: "B'",   face: 'B', faceIndex: 5, turns: 3, inverse: 'B',  axis: 'z', layer: -1, angle: -HALF_PI },
};

export const PRESET_ALGORITHMS: readonly { name: string; label: string; moves: string; description: string }[] = [
  {
    name: 'sexy',
    label: 'Sexy Move',
    moves: "R U R' U'",
    description: 'Fundamental commutator trigger (order 6)',
  },
  {
    name: 'sune',
    label: 'Sune (OLL)',
    moves: "R U R' U R U2 R'",
    description: 'Classic 7-move corner orientation algorithm',
  },
  {
    name: 'tperm',
    label: 'T-Perm (PLL)',
    moves: "R U R' U' R' F R2 U' R' U' R U R' F'",
    description: '14-move PLL swapping 2 corners and 2 edges',
  },
  {
    name: 'checkerboard',
    label: 'Checkerboard',
    moves: 'R2 L2 U2 D2 F2 B2',
    description: '6-move antipodal symmetric pattern',
  },
  {
    name: 'cube-in-cube',
    label: 'Cube in a Cube',
    moves: "F L F U' R U F2 L2 U' L' B D' B' L2 U",
    description: '15-move nested cube optical illusion',
  },
  {
    name: 'superflip',
    label: 'Superflip (20f*)',
    moves: "U R2 F B R B2 R U2 L B2 R U' D' R2 F R' L B2 U2 F2",
    description: 'Distance-20 antipode: all 12 edges flipped in place',
  },
];
