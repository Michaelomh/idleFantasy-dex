import { loadJson as load } from '@/lib/utils/fetch-json-cache';

export type EquipmentEntry = {
  id?: string;
  name?: string;
  display_name?: string;
  slot?: string;
  description?: string;
  heirloom_skill?: string | null;
  two_handed?: boolean;
  requirements?: Record<string, number>;
  cape_skill?: string;
  cape_bonus?: number;
  combat_style?: 'attack' | 'strength' | 'ranged' | 'magic' | null;
  attack_bonus?: number;
  strength_bonus?: number;
  defense_bonus?: number;
  ranged_attack_bonus?: number;
  ranged_strength_bonus?: number;
  magic_attack_bonus?: number;
  magic_damage_bonus?: number;
  attack_speed?: number;
  infinite_runes?: string;
  heirloom_base?: Record<string, number>;
  [key: string]: unknown;
};
export const getEquipment = () => load<Record<string, EquipmentEntry>>('equipment.json');

export type QuestEntry = {
  id: string;
  name: string;
  skill?: string;
  tier?: number;
  requires_previous?: string | null;
  description?: string;
  amount?: number;
};
export const getQuests = () => load<Record<string, QuestEntry>>('quests.json');

/** An Awakened boss's extra rules (BossData.kt). A missing field turns that rule off. */
export type AwakenedMechanics = {
  /** From this 1-based minute on, boss damage grows by enrage_step of its max hit per minute. */
  enrage_minute?: number;
  enrage_step?: number;
  add_every_minutes?: number;
  add_hp?: number;
  add_heal_per_tick?: number;
  burst_every_attacks?: number;
  burst_mult?: number;
  /** HP thresholds where the boss starts resisting a style; the lowest one reached applies. */
  phases?: { below_hp_pct: number; resist_style: string; resist_mult?: number }[];
  weak_style?: string;
  weak_mult?: number;
};

export type BossEntry = {
  id: string;
  display_name: string;
  emoji?: string;
  raid?: boolean;
  description?: string;
  combat_level_required?: number;
  duration_minutes?: number;
  hp?: number;
  combat_stats?: Record<string, number>;
  defensive_stats?: Record<string, number>;
  xp_rewards?: Record<string, number>;
  rare_drops?: { item: string; chance?: number; comment?: string }[];
  pet?: { id: string; display_name: string; chance?: number };
  common_loot?: { coins_min?: number; coins_max?: number; items?: Record<string, { min: number; max: number }> };
  /** Fight rules, only on Awakened bosses. */
  awakened?: AwakenedMechanics;
  requires_monument?: boolean;
  requires_dock?: boolean;
  total_level_required?: number;
  event_key?: string;
};
export const getBosses = () => load<Record<string, BossEntry>>('raid_bosses.json');
/** The Trials' Awakened bosses. Separate from getBosses, like in the game. */
export const getAwakenedBosses = () => load<Record<string, BossEntry>>('raid_bosses_awakened.json');

/**
 * Upstream's raid_bosses.json lists sea_serpent last (it was appended when Elder Isle
 * shipped), but display-wise it belongs right after Kraken and before Gothic Ember - it's
 * the mainland gatekeeper boss guarding the passage to the isle. Reorder for display only;
 * the vendored file itself must stay byte-identical to upstream, so don't hand-edit it there
 * - it'll just get overwritten on the next sync.
 */
export function sortBossesForDisplay<T extends { id: string }>(bosses: T[]): T[] {
  const sorted = [...bosses];
  const seaSerpentIndex = sorted.findIndex((b) => b.id === 'sea_serpent');
  if (seaSerpentIndex === -1) return sorted;
  const [seaSerpent] = sorted.splice(seaSerpentIndex, 1);
  const krakenIndex = sorted.findIndex((b) => b.id === 'kraken');
  sorted.splice(krakenIndex + 1, 0, seaSerpent);
  return sorted;
}

export type MercenaryEntry = {
  id: string;
  display_name: string;
  emoji?: string;
  tier: 'cheap' | 'seasoned' | 'elite';
  combat_style: 'melee' | 'ranged' | 'magic';
  attack_level: number;
  strength_level: number;
  defense_level: number;
  hp: number;
  attack_bonus: number;
  strength_bonus: number;
  hire_cost: number;
};
export const getMercenaries = () => load<MercenaryEntry[]>('mercenaries.json');

export type PrestigePathNode = { id: string; cost: number; effect?: string; value?: number; races?: string[] };
export type PrestigePath = { key: string; auto: boolean; nodes: PrestigePathNode[] };
export type PrestigeSkillPaths = { skill: string; paths: PrestigePath[] };
export const getPrestigePaths = () => load<PrestigeSkillPaths[]>('prestige_paths.json');

export type GuildQuestEntry = { id: string; guild: string; guild_level_required: number; name: string };
export const getGuildQuests = () => load<Record<string, GuildQuestEntry>>('guild_quests.json');

export type PetEntry = {
  id: string;
  display_name: string;
  emoji?: string;
  source?: string;
  description?: string;
  effect_type?: string;
  boosted_skill?: string;
  boost_percent?: number;
  rarity?: string;
  single_source?: boolean;
  battle_type?: string;
  base_attack?: number;
  base_defense?: number;
  base_hp?: number;
};
/** Sources the game moved out of pets.json into strings.xml (pet_<id>_source), leaving the JSON blank. */
export const PET_SOURCE_OVERRIDES: Record<string, string> = {
  nullwing: 'Awakened Void Sovereign (1/1000 per win)',
};
export const getPets = () => load<Record<string, PetEntry>>('pets.json');

export type ArenaCreature = {
  battle_type: string;
  base_attack: number;
  base_defense: number;
  base_hp: number;
};
export type ArenaZone = {
  id: string;
  level_min: number;
  level_max: number;
  badges_required: number;
  creatures: string[];
  strength?: number;
};
/** Trainers are in ladder order: each one opens once every trainer before it is beaten. */
export type ArenaTrainer = { id: string; level: number; team: string[] };
/** [heal] is a share of max HP, [well_fed] a percent added to attack and defence for the next fight. */
export type ArenaTreat = { heal: number; well_fed: number };
export type ArenaUltimate = {
  level: number;
  attack: number;
  defense: number;
  max_hp: number;
  phases: string[];
  phase_turns: number;
  attacks_per_turn: number;
  area_every: number;
  area_factor: number;
  enrage_turn: number;
  enrage_multiplier: number;
  team_size: number;
  xp_each: number;
};
export type PetArenaData = {
  creatures: Record<string, ArenaCreature>;
  zones: ArenaZone[];
  trainers: ArenaTrainer[];
  treats: Record<string, ArenaTreat>;
  ultimate: ArenaUltimate;
};
export const getPetArena = () => load<PetArenaData>('pet_arena.json');

export type BuildingTier = {
  construction_level_required?: number;
  coin_cost?: number;
  bonuses?: Record<string, number>;
};
/** category: absent for the town's own buildings, "defense" for the siege defenses (2.2.0+). */
export type BuildingEntry = { key: string; tiers: BuildingTier[]; category?: string };
export const getBuildings = () => load<Record<string, BuildingEntry>>('buildings.json');

type SeasonalReward = { items?: Record<string, number>; pet_id?: string };
export type SeasonalEventEntry = {
  id?: string;
  display_name?: string;
  reward_tiers?: SeasonalReward[];
  night_market?: SeasonalReward[];
  [key: string]: unknown;
};
export const getSeasonalEvents = () => load<Record<string, SeasonalEventEntry>>('seasonal_events.json');

export type BlessingEntry = {
  key: string;
  prayer_level_required: number;
  type: 'XP' | 'DEFENSE' | 'COINS';
  magnitude: number;
};
export const getBlessings = () => load<BlessingEntry[]>('blessings.json');

export type EnemyEntry = {
  name: string;
  display_name: string;
  hp: number;
  combat_stats: { attack_level: number; strength_level: number; attack_bonus: number; strength_bonus: number };
  defensive_stats: { attack_defense: number; strength_defense: number; ranged_defense: number; magic_defense: number };
  xp_drops: Record<string, number>;
  drop_table?: { item: string; chance: number; quantity_min: number; quantity_max: number }[];
  always_drops?: { item: string; quantity: number }[];
};
export const getEnemies = () => load<Record<string, EnemyEntry>>('enemies.json');
/** Trials enemies. Separate from getEnemies, like in the game, so Bestiary totals don't count them twice. */
export const getTrialsEnemies = () => load<Record<string, EnemyEntry>>('enemies_hard.json');

/** A Trial's twist (DungeonData.kt). What magnitude and period mean depends on the type. */
export type DungeonAffix = {
  type: string;
  magnitude?: number;
  period?: number;
  /** Hellforged only: today's blocked style, filled in when the fight is set up. */
  immune_style?: string;
};

export type DungeonEntry = {
  name: string;
  display_name: string;
  description?: string;
  recommended_level: number;
  encounter_rate?: number;
  lore_unlock_only?: boolean;
  lore_hint?: string;
  event_key?: string;
  safe_zone?: boolean;
  enemy_spawns: { enemy: string; weight: number }[];
  rare_drops?: { item: string; chance: number }[];
  /** Trials only: kills a run needs, on top of surviving, to count as a clear. */
  clear_kills?: number;
  affix?: DungeonAffix;
};
export const getDungeons = () => load<Record<string, DungeonEntry>>('dungeons.json');
/** The 12 Trials dungeons. Names in this file are raw keys; the game's real ones are in strings.xml. */
export const getTrialsDungeons = () => load<Record<string, DungeonEntry>>('dungeons_hard.json');

export type SpellEntry = {
  display_name: string;
  rune_type: string;
  magic_level_required: number;
  max_hit: number;
  rune_cost: number;
  description?: string;
};
export const getSpells = () => load<Record<string, SpellEntry>>('spells.json');

export type FishEntry = { id?: string; display_name?: string; [key: string]: unknown };
export const getFish = () => load<Record<string, FishEntry>>('fish.json');

export type MarketplaceCategory = {
  category_name?: string;
  description?: string;
  items: Record<string, { display_name?: string; description?: string; price?: number; stock?: string | number }>;
};
export const getMarketplace = () => load<Record<string, MarketplaceCategory>>('marketplace.json');

export type ResourceEntry = { display_name?: string; [key: string]: unknown };
export const getGems = () => load<Record<string, ResourceEntry>>('gems.json');
export const getOres = () => load<Record<string, ResourceEntry>>('ores.json');
export const getLogs = () => load<Record<string, ResourceEntry>>('logs.json');
export const getCrops = () => load<Record<string, ResourceEntry>>('crops.json');
export const getBones = () => load<Record<string, ResourceEntry>>('bones.json');
export const getRunes = () => load<Record<string, ResourceEntry>>('runes.json');
