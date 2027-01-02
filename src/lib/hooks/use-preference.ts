import { useSyncExternalStore } from 'react';
import type { Preference } from '@/lib/app/preferences';

export function usePreference<T>(preference: Preference<T>) {
  const value = useSyncExternalStore(preference.subscribe, preference.get);
  return [value, preference.set] as const;
}
