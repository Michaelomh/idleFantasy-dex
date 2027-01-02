import { useCallback, useEffect, useRef, useState } from 'react';
import type { SimulationJob, SimulationSummary } from '@/lib/simulator/run-simulation';
import { useSessionStorage } from './use-session-storage';

const createSimulationWorker = () =>
  new Worker(new URL('../simulator/simulation.worker.ts', import.meta.url), { type: 'module' });

export const useSimulation = (storageKey: string) =>
  useWorkerRun<SimulationJob, SimulationSummary>(storageKey, createSimulationWorker);

/** Runs a job in the background when asked, and keeps its result for the session. [createWorker] must be stable. */
export function useWorkerRun<Job, Summary>(storageKey: string, createWorker: () => Worker) {
  const workerRef = useRef<Worker | null>(null);
  const [summary, setSummary] = useSessionStorage<Summary | null>(storageKey, null);
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stop = useCallback(() => {
    workerRef.current?.terminate();
    workerRef.current = null;
  }, []);

  useEffect(() => stop, [stop]);

  const run = useCallback(
    (job: Job) => {
      stop();
      const worker = createWorker();
      workerRef.current = worker;
      setIsRunning(true);
      setError(null);
      worker.onmessage = (e: MessageEvent<Summary>) => {
        setSummary(e.data);
        setIsRunning(false);
        stop();
      };
      worker.onerror = (e) => {
        console.error('[simulator] simulation worker failed', e);
        setError(e.message || 'Something went wrong while simulating.');
        setIsRunning(false);
        stop();
      };
      worker.postMessage(job);
    },
    [stop, setSummary, createWorker],
  );

  return { summary, isRunning, error, run, clear: () => setSummary(null) };
}
