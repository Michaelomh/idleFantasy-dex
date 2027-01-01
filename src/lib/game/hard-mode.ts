// Trials (Hard Mode) progress, Tempering and boss gems. Hand-copied from the game's HardMode.kt,
// Tempering.kt and GameDataRepository.syncEnchants (game 2.5.0, a89b4ba), not the vendored JSON:
// re-check on every game-data sync.
import { parseEnchantments, parseHardMode } from '@/lib/save-source';
import type { PlayerState } from '@/lib/save-source/types';
import type { EquipmentEntry } from '@/lib/progress/game-data';
import { humanize } from '@/lib/utils/humanize';
import { applyToItem, canEnchant, TOOL_SKILL, VITALITY_SLOTS } from './enchanting';

/** Rungs on the Trials ladder (HardMode.LADDER), each with one Conqueror's Mark. */
export const TRIALS_RUNG_COUNT = 12;
/** HardMode.MARK_CLEARS: clears of a rung that earn its Mark and open the next one. */
export const TRIALS_MARK_CLEARS = 30;

/** Titles earned in the Trials (HardMode.TITLE_UNBROKEN and TITLE_AWAKENED_GODSLAYER). */
export const TRIALS_TITLE_IDS = new Set<string>(['unbroken', 'awakened_godslayer']);

/** HardMode.AWAKENED boss keys, as they appear in `flags.enemy_kills`. */
export const AWAKENED_BOSS_IDS = [
  'awakened_king_black_dragon',
  'awakened_demon_lord',
  'awakened_kraken',
  'awakened_the_vault_guardian',
  'awakened_balrog',
  'awakened_void_sovereign',
];

/** Names that don't follow from the key, from the game's strings_enemies.xml. */
const TRIALS_NAME_OVERRIDES: Record<string, string> = {
  hard_restless_wight_risen: 'Risen Wight',
  hard_grave_knight_risen: 'Risen Grave Knight',
};

/** Trials dungeon and enemy names match their key without the prefix (hard_blink_imp -> Blink Imp). */
export const trialsName = (key: string) => TRIALS_NAME_OVERRIDES[key] ?? humanize(key.replace(/^hard_/, ''));

/** Each Trial's twist by affix type, in the game's wording (hard_affix_* in strings.xml). */
export const TRIAL_TWISTS: Record<string, { name: string; description: string }> = {
  stampede: {
    name: 'Stampede',
    description: 'Enemies come in pairs, so every attack turn brings two hits.',
  },
  hexfire: {
    name: 'Hexfire',
    description: 'Imps blink away from half of all melee and ranged hits. Magic always lands.',
  },
  ambush: {
    name: 'Ambush',
    description: 'Each enemy’s first 3 attacks deal double damage.',
  },
  venom: {
    name: 'Venom',
    description: 'Food heals half as much.',
  },
  cutpurse: {
    name: 'Cutpurse',
    description: 'Each hit you take can steal an item from that minute’s loot.',
  },
  restless: {
    name: 'Restless',
    description: 'Enemies rise again once unless the killing blow was magic or a big overkill.',
  },
  shield_wall: {
    name: 'Shield Wall',
    description: 'Enemies have huge melee defense. Arrows and spells get through.',
  },
  bloodrage: {
    name: 'Bloodrage',
    description: 'Enemies hit harder as their health drops. Finish them fast.',
  },
  scorched: {
    name: 'Scorched Ground',
    description: 'The ground burns you constantly. Max HP and good food matter.',
  },
  dragonfire: {
    name: 'Dragonfire',
    description: 'Every 6th enemy attack is a breath that hits for 2.5 times as much. Eat early.',
  },
  hellforged: {
    name: 'Hellforged',
    description: 'One combat style deals no damage. It changes every day.',
  },
  warded: {
    name: 'Warded',
    description: 'Misses and glancing blows let the ward strike you. Land solid hits.',
  },
};

const STYLE_FAMILIES = ['melee', 'ranged', 'magic'];

/** DungeonAffix.hellforgedStyleFor: the style Infernal Stronghold blocks on a game day (see gameDay). */
export const hellforgedStyleFor = (day: number) => STYLE_FAMILIES[day % STYLE_FAMILIES.length];

export const MAX_TEMPER_TIER = 3;
/** Tempering pushes ranged strength and magic damage by its own share of each +10% tier. */
const TEMPER_RANGED_DAMAGE_SCALE = 0.46;
const TEMPER_MAGIC_DAMAGE_SCALE = 2.63;

/** HardMode.GEMS: the flat bonus each boss gem adds; Opal's is Hitpoints levels, counted when worn. */
const GEMS: Record<string, { field: keyof EquipmentEntry | 'hp'; amount: number; label: string }> = {
  jade: { field: 'attack_bonus', amount: 6, label: 'Jade +6 attack' },
  sunstone: { field: 'strength_bonus', amount: 6, label: 'Sunstone +6 strength' },
  tanzanite: { field: 'defense_bonus', amount: 15, label: 'Tanzanite +15 defense' },
  ammolite: { field: 'ranged_strength_bonus', amount: 6, label: 'Ammolite +6 ranged strength' },
  abyssal_pearl: { field: 'magic_damage_bonus', amount: 3, label: 'Abyssal Pearl +3 magic damage' },
  opal: { field: 'hp', amount: 2, label: 'Opal +20 HP' },
};

/** Tempering.canTemper: whatever can be enchanted, minus tools. */
function canTemper(key: string, item: EquipmentEntry): boolean {
  return canEnchant(key, item) && !((item.slot ?? '') in TOOL_SKILL);
}

/** Tempering.applyToItem: +10% per tier on the item's own combat bonuses. */
function temperItem(item: EquipmentEntry, tier: number): EquipmentEntry {
  const f = 1 + (10 * Math.min(MAX_TEMPER_TIER, Math.max(0, tier))) / 100;
  if (f === 1) return item;
  const out: EquipmentEntry = { ...item };
  const x = (field: keyof EquipmentEntry, scale = 1) => {
    const v = item[field];
    if (typeof v === 'number') out[field] = Math.round(v * (scale === 1 ? f : 1 + (f - 1) * scale));
  };
  x('attack_bonus');
  x('ranged_attack_bonus');
  x('magic_attack_bonus');
  x('strength_bonus');
  x('ranged_strength_bonus', TEMPER_RANGED_DAMAGE_SCALE);
  x('magic_damage_bonus', TEMPER_MAGIC_DAMAGE_SCALE);
  x('defense_bonus');
  return out;
}

/** [item] as [ps] owns it: Tempering first, then enchants on the Tempered stats, then the flat gem. */
export function upgradedItem(ps: PlayerState, key: string, item: EquipmentEntry): EquipmentEntry {
  const { tempers, sockets } = parseHardMode(ps.raw.featureState);
  const lines = parseEnchantments(ps.raw.flags.enchantments)[key];
  let out = tempers[key] && canTemper(key, item) ? temperItem(item, tempers[key]) : item;
  if (lines?.length && canEnchant(key, item)) out = applyToItem(out, lines);
  const gem = GEMS[sockets[key]];
  if (gem && gem.field !== 'hp') out = { ...out, [gem.field]: Number(out[gem.field] ?? 0) + gem.amount };
  return out;
}

/** Hitpoints levels from Opals in worn armour; an item worn in two slots counts once. */
export function opalHpLevels(ps: PlayerState, equipped: Record<string, string | null | undefined>): number {
  const { sockets } = parseHardMode(ps.raw.featureState);
  const worn = new Set(
    Object.entries(equipped)
      .filter(([slot]) => VITALITY_SLOTS.has(slot))
      .map(([, key]) => key),
  );
  return [...worn].filter((key) => key && sockets[key] === 'opal').length * GEMS.opal.amount;
}

/** "Tempered III" and "Opal +20 HP" for a gear row. */
export function temperLabels(ps: PlayerState, key: string, item: EquipmentEntry | undefined): string[] {
  const { tempers, sockets } = parseHardMode(ps.raw.featureState);
  const tier = item && canTemper(key, item) ? Math.min(MAX_TEMPER_TIER, tempers[key] ?? 0) : 0;
  return [tier > 0 && `Tempered ${'I'.repeat(tier)}`, GEMS[sockets[key]]?.label].filter((s): s is string => !!s);
}
