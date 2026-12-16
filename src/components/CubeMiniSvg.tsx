import React, { useMemo } from 'react';
import { FACE_HEX, type Face, type FaceletState } from '../cube';

interface CubeMiniSvgProps {
  state: FaceletState;
  size?: number;
}

const CX = 32;
const CY = 33;
const LX = -8.8;
const LY = -5.1;
const RX = 8.8;
const RY = -5.1;
const DX = 0;
const DY = 10.1;

function quadPoints(
  x0: number,
  y0: number,
  ux: number,
  uy: number,
  vx: number,
  vy: number,
  inset = 0.08
): string {
  const s = inset;
  const e = 1 - inset;
  const p = (a: number, b: number) =>
    `${(x0 + a * ux + b * vx).toFixed(1)},${(y0 + a * uy + b * vy).toFixed(1)}`;
  return `${p(s, s)} ${p(e, s)} ${p(e, e)} ${p(s, e)}`;
}

/**
 * Crisp isometric 3-face (U, F, R) SVG thumbnail of a Rubik's Cube state.
 */
export const CubeMiniSvg: React.FC<CubeMiniSvgProps> = React.memo(({ state, size = 48 }) => {
  const polygons = useMemo(() => {
    const items: { key: string; points: string; fill: string }[] = [];

    // U face (indices 0..8)
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) {
        const idx = row * 3 + col;
        const x0 = CX + (3 - col) * LX + (3 - row) * RX;
        const y0 = CY + (3 - col) * LY + (3 - row) * RY;
        items.push({
          key: `U${idx}`,
          points: quadPoints(x0, y0, -LX, -LY, -RX, -RY),
          fill: FACE_HEX[state[idx] as Face] ?? '#334155',
        });
      }
    }

    // F face (indices 18..26) - left-front face
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) {
        const idx = 18 + row * 3 + col;
        const x0 = CX + (3 - col) * LX + row * DX;
        const y0 = CY + (3 - col) * LY + row * DY;
        items.push({
          key: `F${idx}`,
          points: quadPoints(x0, y0, -LX, -LY, DX, DY),
          fill: FACE_HEX[state[idx] as Face] ?? '#334155',
        });
      }
    }

    // R face (indices 9..17) - right-front face
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) {
        const idx = 9 + row * 3 + col;
        const x0 = CX + col * RX + row * DX;
        const y0 = CY + col * RY + row * DY;
        items.push({
          key: `R${idx}`,
          points: quadPoints(x0, y0, RX, RY, DX, DY),
          fill: FACE_HEX[state[idx] as Face] ?? '#334155',
        });
      }
    }

    return items;
  }, [state]);

  // Outer silhouette hexagon for dark plastic backing
  const hexBack = `${(CX + 3 * LX + 3 * RX).toFixed(1)},${(CY + 3 * LY + 3 * RY).toFixed(1)} ${(CX + 3 * RX).toFixed(1)},${(CY + 3 * RY).toFixed(1)} ${(CX + 3 * RX + 3 * DX).toFixed(1)},${(CY + 3 * RY + 3 * DY).toFixed(1)} ${(CX + 3 * DX).toFixed(1)},${(CY + 3 * DY).toFixed(1)} ${(CX + 3 * LX + 3 * DX).toFixed(1)},${(CY + 3 * LY + 3 * DY).toFixed(1)} ${(CX + 3 * LX).toFixed(1)},${(CY + 3 * LY).toFixed(1)}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 66"
      className="shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.6)]"
    >
      <polygon points={hexBack} fill="#0b1120" stroke="#1e293b" strokeWidth="1.5" strokeLinejoin="round" />
      {polygons.map((p) => (
        <polygon key={p.key} points={p.points} fill={p.fill} />
      ))}
    </svg>
  );
});

CubeMiniSvg.displayName = 'CubeMiniSvg';
