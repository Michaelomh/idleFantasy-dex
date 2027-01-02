import { useEffect, useState } from 'react';
import type { PetJob, Ranking, UltimateSummary } from '@/lib/simulator/pet-arena';
import { useWorkerRun } from './use-simulation';

const createPetWorker = () =>
  new Worker(new URL('../simulator/pet-arena.worker.ts', import.meta.url), { type: 'module' });

export const useUltimateSimulation = (storageKey: string) =>
  useWorkerRun<Extract<PetJob, { kind: 'ultimate' }>, UltimateSummary>(storageKey, createPetWorker);

type Outcome = { key: string; ranking?: Ranking; error?: string };

/**
 * Ranks fights on its own whenever [job] changes. The last ranking stays up, marked as stale, until
 * the new one is ready.
 */
export function useFightRanking(job: Extract<PetJob, { kind: 'ranking' }>) {
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const key = JSON.stringify(job);

  useEffect(() => {
    const current = JSON.parse(key) as typeof job;
    if (current.squad.length === 0) return;
    const worker = createPetWorker();
    worker.onmessage = (e: MessageEvent<Ranking>) => setOutcome({ key, ranking: e.data });
    worker.onerror = (e) => {
      console.error('[simulator] pet ranking worker failed', e);
      setOutcome({ key, error: e.message || 'Something went wrong while simulating.' });
    };
    worker.postMessage(current);
    return () => worker.terminate();
  }, [key]);

  return { ranking: outcome?.ranking ?? null, error: outcome?.error ?? null, isStale: outcome?.key !== key };
}
