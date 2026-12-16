import type { FaceletState } from '../cube';
import { initKociembaTables } from './kociemba';
import { solveCubeSync } from './solveSync';
import type { SolveOptions, SolveResult } from './types';

export interface SolverWorkerRequest {
  id: number;
  type: 'solve' | 'warmup';
  state?: FaceletState;
  options?: SolveOptions;
}

export interface SolverWorkerResponse {
  id: number;
  type: 'result' | 'warmed';
  result?: SolveResult;
}

self.onmessage = (event: MessageEvent<SolverWorkerRequest>) => {
  const msg = event.data;

  if (msg.type === 'warmup') {
    initKociembaTables();
    const res: SolverWorkerResponse = { id: msg.id, type: 'warmed' };
    self.postMessage(res);
    return;
  }

  if (msg.type === 'solve' && msg.state) {
    const result = solveCubeSync(msg.state, msg.options);
    const res: SolverWorkerResponse = { id: msg.id, type: 'result', result };
    self.postMessage(res);
  }
};
