import type { PlayerState } from './types';

// Rebuilds a game-importable save from the parsed cache, for saves cached before the original text was kept.
// Lost: farming patches, active sessions, pet HP / Well Fed, and the sig (an ironman save imports as non-ironman).
export function rebuildSaveText({ raw, coins, exportedAt }: PlayerState): string {
  return JSON.stringify({
    skillLevels: JSON.stringify(raw.skillLevels),
    skillXp: JSON.stringify(raw.skillXp),
    inventory: JSON.stringify(raw.inventory),
    equipped: JSON.stringify(raw.equipped),
    flags: JSON.stringify(raw.flags),
    pets: JSON.stringify(raw.pets.map(({ boostPercent, ...pet }) => ({ ...pet, boost_percent: boostPercent }))),
    feature_state: raw.featureState && JSON.stringify(raw.featureState),
    coins: coins ?? 0,
    questProgress: raw.questProgress,
    exported_at: exportedAt ?? Date.now(),
  });
}
