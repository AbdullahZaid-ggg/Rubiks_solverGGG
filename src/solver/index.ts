import type { FaceletState } from '../cube';
import { solveCubeSync } from './solveSync';
import type { SolverWorkerRequest, SolverWorkerResponse } from './solver.worker';
import type { SolveOptions, SolveResult } from './types';

export * from './types';
export { solveBidirectionalBfs } from './bidirectionalBfs';
export { solveKociemba, initKociembaTables } from './kociemba';
export { solveCubeSync } from './solveSync';

let workerInstance: Worker | null = null;
let requestCounter = 0;
const pending = new Map<number, (result: SolveResult) => void>();

function getWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null;
  if (!workerInstance) {
    workerInstance = new Worker(new URL('./solver.worker.ts', import.meta.url), {
      type: 'module',
    });
    workerInstance.onmessage = (e: MessageEvent<SolverWorkerResponse>) => {
      const msg = e.data;
      if (msg.type === 'result' && msg.result) {
        const resolve = pending.get(msg.id);
        if (resolve) {
          pending.delete(msg.id);
          resolve(msg.result);
        }
      }
    };
  }
  return workerInstance;
}

/**
 * Lazily pre-warms Kociemba pruning tables in the background Web Worker
 * so subsequent solves feel instantaneous.
 */
export function warmupSolverWorker(): void {
  const worker = getWorker();
  if (!worker) return;
  const req: SolverWorkerRequest = { id: ++requestCounter, type: 'warmup' };
  worker.postMessage(req);
}

/**
 * Asynchronous non-blocking solver executed in a dedicated Web Worker
 * (with automatic synchronous fallback if Workers are unavailable).
 */
export function solveCubeAsync(
  state: FaceletState,
  options: SolveOptions = {}
): Promise<SolveResult> {
  const worker = getWorker();
  if (!worker) {
    return Promise.resolve(solveCubeSync(state, options));
  }

  return new Promise<SolveResult>((resolve) => {
    const id = ++requestCounter;
    pending.set(id, resolve);
    const req: SolverWorkerRequest = { id, type: 'solve', state, options };
    worker.postMessage(req);
  });
}
