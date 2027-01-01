import { useEffect, useMemo, useState } from 'react';
import { useSessionStorage } from '@/lib/hooks/use-session-storage';
import { usePlayerState } from '@/lib/player/use-player-state';
import {
  defaultSelections,
  displayNames,
  loadSimData,
  resolveCombat,
  type Selections,
  type SimData,
} from '@/lib/simulator/resolve-inputs';

/** The save, game data and setup choices every fight page needs. Null while loading. */
export function useFightSetup(storageKey: string, isle = false) {
  const playerState = usePlayerState();
  const [data, setData] = useState<SimData | null>(null);
  const [edited, setSel] = useSessionStorage<Selections | null>(storageKey, null);

  useEffect(() => {
    void loadSimData().then(setData);
  }, []);

  const defaults = useMemo(
    () => (playerState && data ? defaultSelections(playerState, data, isle) : null),
    [playerState, data, isle],
  );
  const names = useMemo(() => (data ? displayNames(data) : {}), [data]);

  if (!playerState || !data || !defaults) return null;
  // Merge over the defaults so a stored object from an older Selections shape still has every field.
  const sel = { ...defaults, ...edited };
  return {
    storageKey,
    playerState,
    data,
    defaults,
    sel,
    setSel,
    isle,
    names,
    resolved: resolveCombat(playerState, data, sel, isle),
  };
}

export type FightSetup = NonNullable<ReturnType<typeof useFightSetup>>;
