// Cosmetic hats, hand-copied from the game's data/model/Hats.kt (game 2.5.0, a89b4ba), not the
// vendored JSON: re-check on every game-data sync. Found crowns are saved in `feature_state.hats`.
import type { PlayerState } from '@/lib/save-source';
import { warnOnDrift } from '@/lib/utils/warn-on-drift';

export const SANTA_HAT_ID = 'santa_hat';
export const TOWER_CROWN_ID = 'tower_crown';

/** Bosses whose wins can drop their crown (Hats.CROWN_BOSSES). The Last Elder has none: it's a one-off fight. */
export const CROWN_BOSS_IDS = [
  'king_black_dragon',
  'demon_lord',
  'kraken',
  'balrog',
  'void_sovereign',
  'sol_invictus',
  'the_hollow_king',
  'the_vault_guardian',
  'obsidian_colossus',
  'brood_empress',
  'the_world_ender',
  'sea_serpent',
  'the_rime_wyrm',
  'the_thorn_queen',
  'kurzul',
];

export const BOSS_CROWN_CHANCE = 1 / 5_000;
export const AWAKENED_CROWN_CHANCE = 1 / 10_000;

export const crownId = (bossId: string) => `crown_${bossId}`;
export const crownBossId = (hatId: string) => hatId.replace(/^crown_/, '');

/** Crowns found. The game never stores the Santa Hat or Tower Crown here. */
export function ownedCrowns(ps: PlayerState, knownIds: string[]): Set<string> {
  const hats = ps.raw.featureState?.hats as { owned?: unknown } | null | undefined;
  const owned = Array.isArray(hats?.owned) ? hats.owned.filter((id): id is string => typeof id === 'string') : [];
  for (const id of owned) warnOnDrift('hat', id, knownIds);
  return new Set(owned);
}
