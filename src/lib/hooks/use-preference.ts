import { useSyncExternalStore } from 'react';
import type { BooleanPreference } from '@/lib/app/preferences';

export function usePreference(preference: BooleanPreference) {
  const value = useSyncExternalStore(preference.subscribe, preference.get);
  return [value, preference.set] as const;
}
