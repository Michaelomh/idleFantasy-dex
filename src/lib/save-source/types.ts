// Known values as of game version 1.14.12
export const CHARACTER_RACES = ['human', 'elf', 'dwarf', 'orc', 'halfling', 'gnome'] as const;
export type CharacterRace = (typeof CHARACTER_RACES)[number] | (string & {});

// Known values as of game version 2.5.0 (arena_champion, awakened_godslayer, bane_of_kurzul, duster,
// first_beast_slayer, master_enchanter, unbroken and the siege_* and tower_* titles taken from the game
// source, not yet confirmed against a real save)
export const CHARACTER_TITLES = [
  'master_smith',
  'head_chef',
  'master_miner',
  'master_angler',
  'master_woodcutter',
  'master_fletcher',
  'master_artisan',
  'runemaster',
  'master_herbalist',
  'master_builder',
  'devout',
  'master_thief',
  'flamekeeper',
  'slayer',
  'godslayer',
  'unbroken',
  'awakened_godslayer',
  'patron_of_the_realm',
  'warlord',
  'marksman',
  'archmage',
  'merchant_prince',
  'pathfinder',
  'master_farmer',
  'isle_champion',
  'duster',
  'bane_of_kurzul',
  'arena_champion',
  'first_beast_slayer',
  'siege_watchman',
  'siege_warden',
  'siege_bulwark',
  'siege_lord_protector',
  'master_enchanter',
  'tower_skybound',
  'tower_sovereign',
] as const;
export type CharacterTitle = (typeof CHARACTER_TITLES)[number] | (string & {});

// Known values as of game version 2.3.8, from EnchantTier / EnchantEffect in Enchanting.kt
// (taken from the game source, not yet confirmed against a real save)
export const ENCHANT_TIERS = ['minor', 'lesser', 'greater', 'grand', 'mythic', 'legendary'] as const;
export type EnchantTier = (typeof ENCHANT_TIERS)[number] | (string & {});
export const ENCHANT_EFFECTS = [
  'accuracy',
  'power',
  'defense',
  'vitality',
  'conservation',
  'efficiency',
  'wisdom',
  'empowered',
] as const;
export type EnchantEffect = (typeof ENCHANT_EFFECTS)[number] | (string & {});

/** One enchant on an item (`flags.enchantments`); quality is where the roll landed in its range, 0 to 1. */
export type EnchantLine = { effect: EnchantEffect; tier: EnchantTier; value: number; quality: number };

/**
 * Trials progress (`feature_state.hard_mode`, 2.4.0+), from HardModeState in HardMode.kt. Marks and
 * tempers are confirmed against a real save; the rest is from the game source. Only the fields we use.
 */
export type HardModeState = {
  /** Trials dungeon key -> clears (survived and reached the kill target). */
  clears: Record<string, number>;
  /** Trials dungeon key -> most kills in one run. */
  bestKills: Record<string, number>;
  /** Trials dungeon keys whose Conqueror's Mark is earned. */
  marks: string[];
  /** Item key -> Tempering tier, 1 to 3. */
  tempers: Record<string, number>;
  /** Item key -> boss gem socketed in it. */
  sockets: Record<string, string>;
  /** Awakened item keys ever crafted. */
  awakened: string[];
};

/** Pet Arena progress (`flags.pet_*`, 2.1.0+, from PlayerModels.kt; not yet confirmed against a real save). */
export type PetArenaState = {
  /** Up to 3 pet IDs, for wild zones and trainers. */
  squad: string[];
  /** Up to 8 pet IDs, for the Ultimate Challenge. */
  challengeTeam: string[];
  /** Trainer IDs beaten. */
  badges: string[];
  /** Treat item keys auto-feed is told to leave alone. */
  skippedTreats: string[];
};

/** A named gear loadout saved in the game (`flags.gear_presets`, GearPreset in PlayerModels.kt). */
export type GearPreset = {
  name: string;
  /** Slot -> item key. A null slot is saved as empty; a missing one is left alone. */
  equipped: Record<string, string | null>;
  weaponSlot: string | null;
  arrow: string | null;
  spell: string | null;
};

export type QuestProgressEntry = {
  questId: string;
  completed: boolean;
  progress?: number;
  [key: string]: unknown;
};

export type PlayerStateRaw = {
  skillLevels: Record<string, number>;
  skillXp: Record<string, number>;
  inventory: Record<string, number>;
  equipped: Record<string, string | null>;
  pets: { id: string; boostPercent?: number; xp?: number; ascension?: number }[];
  questProgress: QuestProgressEntry[];
  flags: Record<string, unknown>;
  /** The save's `feature_state`, one key per feature. Missing before 2.4.0 and on saves cached before we read it. */
  featureState?: Record<string, unknown>;
};

export type PlayerState = {
  exportedAt: number | null;
  character: string | null;
  title: CharacterTitle | null;
  race: CharacterRace | null;
  gender: string | null;
  combatLevel: number | null;
  totalLevel: number | null;
  skills: number;
  questsCompleted: number;
  questRows: number;
  enemiesKilled: number;
  seenItems: number;
  sessions: number;
  coins: number | null;
  carnivalTickets: number | null;
  slayerPoints: number | null;
  ironman: boolean;
  flagsNote: string | null;
  raw: PlayerStateRaw;
};

export type SaveSourceKind = 'file' | 'directory';

export type Arrival = {
  source: SaveSourceKind;
  fileName: string;
  fileType: string;
  at: number;
};

export type StalenessType = 'fresh' | 'aging' | 'stale' | 'future' | 'unknown';

export type Staleness = {
  type: StalenessType;
  label: string;
  ageMs: number | null;
};

export type ValidationSuccess = {
  ok: true;
  presentKeys: string[];
  filenameHint: string | null;
  playerState: PlayerState;
};

export type ValidationFailure = {
  ok: false;
  reason: string;
  presentKeys?: string[];
};

export type ValidationResult = ValidationSuccess | ValidationFailure;

export type CachedSave = {
  playerState: PlayerState;
  arrival: Arrival;
  presentKeys: string[];
  filenameHint: string | null;
  ingestedAt: number;
  // Original file contents, kept so the save can be exported. Missing on saves cached before this field existed.
  text?: string;
};

export type IngestOutcome =
  | { kind: 'accepted'; identity: string; cached: CachedSave }
  | { kind: 'rejected'; reason: string; arrival: Arrival }
  | { kind: 'kept-cached'; identity: string; reason: string; arrival: Arrival };
