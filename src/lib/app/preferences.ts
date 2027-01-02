import {
  ChartNoAxesColumnIncreasing,
  CircleCheck,
  CircleDashed,
  ListChecks,
  Network,
  TreePine,
  Waves,
  type LucideIcon,
} from 'lucide-react';

export type Filter = 'all' | 'done' | 'missing';

export const FILTER_OPTIONS: { value: Filter; label: string; icon: LucideIcon }[] = [
  { value: 'all', label: 'All', icon: ListChecks },
  { value: 'done', label: 'Done', icon: CircleCheck },
  { value: 'missing', label: 'Missing', icon: CircleDashed },
];

export type Region = 'mainland' | 'elder';

export const REGION_OPTIONS: { value: Region; label: string; icon: LucideIcon }[] = [
  { value: 'mainland', label: 'Mainland', icon: TreePine },
  { value: 'elder', label: 'Elder Isle', icon: Waves },
];

export type LevelsView = 'levels' | 'skill-trees';

export const LEVELS_VIEW_OPTIONS: { value: LevelsView; label: string; icon: LucideIcon }[] = [
  { value: 'levels', label: 'Levels', icon: ChartNoAxesColumnIncreasing },
  { value: 'skill-trees', label: 'Skill Trees', icon: Network },
];

const DEFAULT_FILTER_KEY = 'idlefantasy-dex:default-filter';

export function getDefaultFilter(): Filter {
  try {
    const value = window.localStorage.getItem(DEFAULT_FILTER_KEY);
    return value === 'done' || value === 'missing' ? value : 'all';
  } catch {
    return 'all';
  }
}

export function setDefaultFilter(filter: Filter) {
  try {
    if (filter === 'all') window.localStorage.removeItem(DEFAULT_FILTER_KEY);
    else window.localStorage.setItem(DEFAULT_FILTER_KEY, filter);
  } catch {
    /* localStorage unavailable (private mode, etc.) - falls back to "all" next load */
  }
}

const SHOW_EXPERIMENTAL_KEY = 'idlefantasy-dex:show-experimental';
const showExperimentalListeners = new Set<() => void>();

export function getShowExperimental(): boolean {
  try {
    return window.localStorage.getItem(SHOW_EXPERIMENTAL_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setShowExperimental(show: boolean) {
  try {
    if (show) window.localStorage.setItem(SHOW_EXPERIMENTAL_KEY, 'true');
    else window.localStorage.removeItem(SHOW_EXPERIMENTAL_KEY);
  } catch {
    /* localStorage unavailable (private mode, etc.) - falls back to "hidden" next load */
  }
  showExperimentalListeners.forEach((listener) => listener());
}

export function subscribeShowExperimental(listener: () => void): () => void {
  showExperimentalListeners.add(listener);
  return () => showExperimentalListeners.delete(listener);
}

const INCLUDE_ELDER_ISLE_KEY = 'idlefantasy-dex:include-elder-isle';
const includeElderIsleListeners = new Set<() => void>();

export function getIncludeElderIsle(): boolean {
  try {
    return window.localStorage.getItem(INCLUDE_ELDER_ISLE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setIncludeElderIsle(include: boolean) {
  try {
    if (include) window.localStorage.setItem(INCLUDE_ELDER_ISLE_KEY, 'true');
    else window.localStorage.removeItem(INCLUDE_ELDER_ISLE_KEY);
  } catch {
    /* localStorage unavailable (private mode, etc.) - falls back to "excluded" next load */
  }
  includeElderIsleListeners.forEach((listener) => listener());
}

export function subscribeIncludeElderIsle(listener: () => void): () => void {
  includeElderIsleListeners.add(listener);
  return () => includeElderIsleListeners.delete(listener);
}

// Defaults to included (unlike Elder Isle), so only the opt-out is stored.
const INCLUDE_SEASONAL_EVENTS_KEY = 'idlefantasy-dex:include-seasonal-events';
const includeSeasonalEventsListeners = new Set<() => void>();

export function getIncludeSeasonalEvents(): boolean {
  try {
    return window.localStorage.getItem(INCLUDE_SEASONAL_EVENTS_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function setIncludeSeasonalEvents(include: boolean) {
  try {
    if (include) window.localStorage.removeItem(INCLUDE_SEASONAL_EVENTS_KEY);
    else window.localStorage.setItem(INCLUDE_SEASONAL_EVENTS_KEY, 'false');
  } catch {
    /* localStorage unavailable (private mode, etc.) - falls back to "included" next load */
  }
  includeSeasonalEventsListeners.forEach((listener) => listener());
}

export function subscribeIncludeSeasonalEvents(listener: () => void): () => void {
  includeSeasonalEventsListeners.add(listener);
  return () => includeSeasonalEventsListeners.delete(listener);
}

export type Preference<T> = {
  get: () => T;
  set: (value: T) => void;
  subscribe: (listener: () => void) => () => void;
};

/** Only a choice that differs from [defaultValue] is stored. */
function preference<T>(key: string, defaultValue: T, parse: (stored: string) => T): Preference<T> {
  const listeners = new Set<() => void>();
  return {
    get() {
      try {
        const stored = window.localStorage.getItem(key);
        return stored === null ? defaultValue : parse(stored);
      } catch {
        return defaultValue;
      }
    },
    set(value) {
      try {
        if (value === defaultValue) window.localStorage.removeItem(key);
        else window.localStorage.setItem(key, String(value));
      } catch {
        /* localStorage unavailable (private mode, etc.) - falls back to the default next load */
      }
      listeners.forEach((listener) => listener());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** An on/off switch. */
const booleanPreference = (key: string, defaultValue: boolean) =>
  preference(key, defaultValue, (stored) => stored === 'true');

/** One of a few run counts, starting on the middle one. */
function runsPreference(key: string, options: [number, number, number]) {
  const parse = (stored: string) => options.find((n) => String(n) === stored) ?? options[1];
  return { ...preference(key, options[1], parse), options };
}

/** Count Dwarven and Divine gear in Armoury and Inventory. */
export const includeDwarvenDivine = booleanPreference('idlefantasy-dex:include-dwarven-divine', true);
/** Pets need level 99 to count as done, and reaching it is worth a point. */
export const petsNeedMaxLevel = booleanPreference('idlefantasy-dex:pets-need-max-level', false);
/** Show the Hats page and count it in Progress. */
export const includeHats = booleanPreference('idlefantasy-dex:include-hats', true);
/** Show everything that came with the Trials, Awakened bosses included, in Progress and the Simulator. */
export const includeTrials = booleanPreference('idlefantasy-dex:include-trials', true);
/** Runs for each fight in the Pets simulator: hours for wild zones, single fights for the rest. */
export const petRuns = {
  zones: runsPreference('idlefantasy-dex:pet-runs-zones', [30, 50, 100]),
  trainers: runsPreference('idlefantasy-dex:pet-runs-trainers', [100, 200, 300]),
  ultimate: runsPreference('idlefantasy-dex:pet-runs-ultimate', [500, 2000, 5000]),
};
