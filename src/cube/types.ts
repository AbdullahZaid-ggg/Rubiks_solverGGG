export type Face = 'U' | 'R' | 'F' | 'D' | 'L' | 'B';

export type FaceColor = Face;

export type Move =
  | 'U' | "U'" | 'U2'
  | 'R' | "R'" | 'R2'
  | 'F' | "F'" | 'F2'
  | 'D' | "D'" | 'D2'
  | 'L' | "L'" | 'L2'
  | 'B' | "B'" | 'B2';

/**
 * 54-character facelet string in standard Kociemba URFDLB order:
 * U: 0..8, R: 9..17, F: 18..26, D: 27..35, L: 36..44, B: 45..53
 */
export type FaceletState = string;

/**
 * Cubie-level mathematical representation of the Rubik's Cube group.
 */
export interface CubieState {
  /** Corner permutation (length 8, values 0..7) */
  cp: Uint8Array;
  /** Corner orientation (length 8, values 0..2) */
  co: Uint8Array;
  /** Edge permutation (length 12, values 0..11) */
  ep: Uint8Array;
  /** Edge orientation (length 12, values 0..1) */
  eo: Uint8Array;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  cubie?: CubieState;
}
