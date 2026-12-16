import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, OrbitControls, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import {
  FACE_HEX,
  MOVE_META,
  countSolvedStickers,
  type Face,
  type FaceletState,
} from '../cube';
import { useCubeGraphStore, type CubeAnimation } from '../store/useCubeGraphStore';
import { RotateCcw, Tag } from 'lucide-react';

interface CubieCoord {
  x: -1 | 0 | 1;
  y: -1 | 0 | 1;
  z: -1 | 0 | 1;
  key: string;
}

const CUBIES: CubieCoord[] = [];
for (let x = -1; x <= 1; x++) {
  for (let y = -1; y <= 1; y++) {
    for (let z = -1; z <= 1; z++) {
      if (x === 0 && y === 0 && z === 0) continue;
      CUBIES.push({
        x: x as -1 | 0 | 1,
        y: y as -1 | 0 | 1,
        z: z as -1 | 0 | 1,
        key: `${x}_${y}_${z}`,
      });
    }
  }
}

/**
 * Resolve exact Kociemba 54-char facelet colors for the visible faces of a cubie at (x, y, z).
 */
function getCubieStickers(
  state: FaceletState,
  x: number,
  y: number,
  z: number
): Partial<Record<Face, Face>> {
  const stickers: Partial<Record<Face, Face>> = {};

  if (y === 1) {
    const row = z + 1;
    const col = x + 1;
    stickers.U = state[row * 3 + col] as Face;
  }
  if (x === 1) {
    const row = 1 - y;
    const col = 1 - z;
    stickers.R = state[9 + row * 3 + col] as Face;
  }
  if (z === 1) {
    const row = 1 - y;
    const col = x + 1;
    stickers.F = state[18 + row * 3 + col] as Face;
  }
  if (y === -1) {
    const row = 1 - z;
    const col = x + 1;
    stickers.D = state[27 + row * 3 + col] as Face;
  }
  if (x === -1) {
    const row = 1 - y;
    const col = z + 1;
    stickers.L = state[36 + row * 3 + col] as Face;
  }
  if (z === -1) {
    const row = 1 - y;
    const col = 1 - x;
    stickers.B = state[45 + row * 3 + col] as Face;
  }

  return stickers;
}

const CUBIE_SIZE = 0.94;
const SPACING = 1.0;
const STICKER_SIZE = 0.78;
const STICKER_OFFSET = CUBIE_SIZE / 2 + 0.008;

const stickerGeom = new THREE.PlaneGeometry(STICKER_SIZE, STICKER_SIZE);

interface CubieMeshProps {
  coord: CubieCoord;
  facelets: FaceletState;
}

const CubieMesh: React.FC<CubieMeshProps> = React.memo(({ coord, facelets }) => {
  const stickers = useMemo(
    () => getCubieStickers(facelets, coord.x, coord.y, coord.z),
    [facelets, coord.x, coord.y, coord.z]
  );

  return (
    <group position={[coord.x * SPACING, coord.y * SPACING, coord.z * SPACING]}>
      <RoundedBox args={[CUBIE_SIZE, CUBIE_SIZE, CUBIE_SIZE]} radius={0.085} smoothness={3}>
        <meshStandardMaterial color="#111827" roughness={0.35} metalness={0.22} />
      </RoundedBox>

      {stickers.U && (
        <mesh
          geometry={stickerGeom}
          position={[0, STICKER_OFFSET, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <meshStandardMaterial color={FACE_HEX[stickers.U]} roughness={0.22} metalness={0.05} />
        </mesh>
      )}
      {stickers.D && (
        <mesh
          geometry={stickerGeom}
          position={[0, -STICKER_OFFSET, 0]}
          rotation={[Math.PI / 2, 0, 0]}
        >
          <meshStandardMaterial color={FACE_HEX[stickers.D]} roughness={0.22} metalness={0.05} />
        </mesh>
      )}
      {stickers.F && (
        <mesh geometry={stickerGeom} position={[0, 0, STICKER_OFFSET]}>
          <meshStandardMaterial color={FACE_HEX[stickers.F]} roughness={0.22} metalness={0.05} />
        </mesh>
      )}
      {stickers.B && (
        <mesh
          geometry={stickerGeom}
          position={[0, 0, -STICKER_OFFSET]}
          rotation={[0, Math.PI, 0]}
        >
          <meshStandardMaterial color={FACE_HEX[stickers.B]} roughness={0.22} metalness={0.05} />
        </mesh>
      )}
      {stickers.R && (
        <mesh
          geometry={stickerGeom}
          position={[STICKER_OFFSET, 0, 0]}
          rotation={[0, Math.PI / 2, 0]}
        >
          <meshStandardMaterial color={FACE_HEX[stickers.R]} roughness={0.22} metalness={0.05} />
        </mesh>
      )}
      {stickers.L && (
        <mesh
          geometry={stickerGeom}
          position={[-STICKER_OFFSET, 0, 0]}
          rotation={[0, -Math.PI / 2, 0]}
        >
          <meshStandardMaterial color={FACE_HEX[stickers.L]} roughness={0.22} metalness={0.05} />
        </mesh>
      )}
    </group>
  );
});

CubieMesh.displayName = 'CubieMesh';

interface RubiksCubeSceneProps {
  activeState: FaceletState;
  animation: CubeAnimation | null;
  onAnimationComplete: (id: number) => void;
  showFaceLabels: boolean;
}

const FACE_LABEL_POSITIONS: { face: Face; pos: [number, number, number]; color: string }[] = [
  { face: 'U', pos: [0, 2.05, 0], color: '#f8fafc' },
  { face: 'D', pos: [0, -2.05, 0], color: '#facc15' },
  { face: 'F', pos: [0, 0, 2.05], color: '#22c55e' },
  { face: 'B', pos: [0, 0, -2.05], color: '#60a5fa' },
  { face: 'R', pos: [2.05, 0, 0], color: '#f87171' },
  { face: 'L', pos: [-2.05, 0, 0], color: '#fb923c' },
];

const RubiksCubeScene: React.FC<RubiksCubeSceneProps> = ({
  activeState,
  animation,
  onAnimationComplete,
  showFaceLabels,
}) => {
  const pivotRef = useRef<THREE.Group>(null);
  const progressRef = useRef(0);
  const animIdRef = useRef<number | null>(null);

  // Reset progress whenever a new animation starts
  if (animation && animIdRef.current !== animation.id) {
    animIdRef.current = animation.id;
    progressRef.current = 0;
  } else if (!animation && animIdRef.current !== null) {
    animIdRef.current = null;
    progressRef.current = 0;
  }

  useEffect(() => {
    if (pivotRef.current) {
      pivotRef.current.rotation.set(0, 0, 0);
    }
  }, [animation?.id, activeState]);

  useFrame((_, delta) => {
    if (!animation || !pivotRef.current) return;

    const meta = MOVE_META[animation.move];
    const durationSec = Math.max(0.08, animation.durationMs / 1000);
    progressRef.current = Math.min(1, progressRef.current + delta / durationSec);

    // Smooth ease-out cubic
    const t = 1 - Math.pow(1 - progressRef.current, 3);
    const angle = meta.angle * t;

    pivotRef.current.rotation.set(
      meta.axis === 'x' ? angle : 0,
      meta.axis === 'y' ? angle : 0,
      meta.axis === 'z' ? angle : 0
    );

    if (progressRef.current >= 1) {
      pivotRef.current.rotation.set(0, 0, 0);
      onAnimationComplete(animation.id);
    }
  });

  const displayState = animation ? animation.fromState : activeState;
  const meta = animation ? MOVE_META[animation.move] : null;

  const { rotatingCubies, staticCubies } = useMemo(() => {
    if (!meta) {
      return { rotatingCubies: [] as CubieCoord[], staticCubies: CUBIES };
    }
    const rot: CubieCoord[] = [];
    const stat: CubieCoord[] = [];
    for (const c of CUBIES) {
      if (c[meta.axis] === meta.layer) {
        rot.push(c);
      } else {
        stat.push(c);
      }
    }
    return { rotatingCubies: rot, staticCubies: stat };
  }, [meta]);

  return (
    <group>
      {/* Inner core sphere to avoid seeing through gaps during mid-turn */}
      <mesh>
        <sphereGeometry args={[1.25, 16, 16]} />
        <meshStandardMaterial color="#090d16" roughness={0.8} />
      </mesh>

      {staticCubies.map((c) => (
        <CubieMesh key={c.key} coord={c} facelets={displayState} />
      ))}

      <group ref={pivotRef}>
        {rotatingCubies.map((c) => (
          <CubieMesh key={c.key} coord={c} facelets={displayState} />
        ))}
      </group>

      {showFaceLabels &&
        FACE_LABEL_POSITIONS.map(({ face, pos, color }) => (
          <Html key={face} position={pos} center distanceFactor={8} zIndexRange={[5, 0]}>
            <div
              className="pointer-events-none select-none rounded-full border border-slate-700/80 bg-slate-950/85 px-1.5 py-0.5 font-mono text-[10px] font-bold shadow-md backdrop-blur-sm"
              style={{ color }}
            >
              {face}
            </div>
          </Html>
        ))}
    </group>
  );
};

const DEFAULT_CAM_POS: [number, number, number] = [4.6, 3.8, 5.1];

export const Cube3DViewport: React.FC = () => {
  const activeNodeId = useCubeGraphStore((s) => s.activeNodeId);
  const activeNode = useCubeGraphStore((s) => s.nodes[s.activeNodeId]);
  const animation = useCubeGraphStore((s) => s.animation);
  const clearAnimation = useCubeGraphStore((s) => s.clearAnimation);

  const controlsRef = useRef<OrbitControlsImpl>(null);
  const [showLabels, setShowLabels] = useState(true);

  const solvedStickers = useMemo(() => countSolvedStickers(activeNodeId), [activeNodeId]);

  const handleResetCamera = () => {
    if (!controlsRef.current) return;
    controlsRef.current.object.position.set(...DEFAULT_CAM_POS);
    controlsRef.current.target.set(0, 0, 0);
    controlsRef.current.update();
  };

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-gradient-to-b from-[#0b1120] via-[#090f1d] to-[#070b14]">
      {/* Subtle radial glow behind cube */}
      <div
        className="pointer-events-none absolute inset-0 opacity-40"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(56, 189, 248, 0.16), transparent 62%)',
        }}
      />

      {/* Top HUD Overlay */}
      <div className="pointer-events-none absolute inset-x-3 top-3 z-10 flex items-center justify-between gap-2">
        <div className="pointer-events-auto flex items-center gap-2 rounded-lg border border-slate-800/90 bg-slate-950/80 px-2.5 py-1.5 backdrop-blur-md">
          <span
            className={`h-2 w-2 rounded-full ${
              activeNode?.isSolved
                ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]'
                : 'bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.85)]'
            }`}
          />
          <span className="font-mono text-xs font-semibold tracking-wide text-slate-100">
            {activeNode?.shortId ?? 'STATE'}
          </span>
          <span className="h-3 w-px bg-slate-800" />
          <span className="font-mono text-[11px] text-slate-400">
            {solvedStickers}/48 aligned
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowLabels((v) => !v)}
            title="Toggle U/R/F/D/L/B Face Labels"
            className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition ${
              showLabels
                ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300'
                : 'border-slate-800 bg-slate-950/75 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Tag className="h-3 w-3" />
            Faces
          </button>
          <button
            type="button"
            onClick={handleResetCamera}
            title="Reset 3D Camera Angle"
            className="flex items-center gap-1 rounded-md border border-slate-800 bg-slate-950/75 px-2 py-1 text-[11px] font-medium text-slate-300 transition hover:border-slate-700 hover:bg-slate-900 hover:text-white"
          >
            <RotateCcw className="h-3 w-3" />
            Reset View
          </button>
        </div>
      </div>

      {/* Three.js Canvas */}
      <div className="h-full w-full cursor-grab active:cursor-grabbing">
        <Canvas
          dpr={[1, 2]}
          camera={{ position: DEFAULT_CAM_POS, fov: 36, near: 0.1, far: 100 }}
        >
          <ambientLight intensity={0.75} />
          <directionalLight position={[8, 12, 10]} intensity={1.35} />
          <directionalLight position={[-10, -8, -8]} intensity={0.55} color="#93c5fd" />
          <pointLight position={[0, -6, 6]} intensity={0.35} color="#38bdf8" />

          <RubiksCubeScene
            activeState={activeNodeId}
            animation={animation}
            onAnimationComplete={clearAnimation}
            showFaceLabels={showLabels}
          />

          <OrbitControls
            ref={controlsRef}
            enablePan={false}
            enableDamping
            dampingFactor={0.08}
            minDistance={5.2}
            maxDistance={12}
          />
        </Canvas>
      </div>

      {/* Bottom 54-char State String Ticker */}
      <div className="pointer-events-none absolute inset-x-3 bottom-2.5 z-10 flex items-center justify-between gap-2">
        <div
          className="pointer-events-auto max-w-full truncate rounded border border-slate-800/80 bg-slate-950/80 px-2 py-0.5 font-mono text-[10px] text-slate-400 backdrop-blur-sm"
          title={`54-char Kociemba URFDLB State: ${activeNodeId}`}
        >
          <span className="mr-1.5 text-slate-500">URFDLB</span>
          {activeNodeId}
        </div>
      </div>
    </div>
  );
};
