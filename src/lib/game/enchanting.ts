// Enchanting rules, ported from the game's data/model/Enchanting.kt and the enchant parts of
// BoostRepository.kt (game 2.3.8, 2a74b45). Hand-copied from Kotlin, not the vendored JSON:
// re-check on every game-data sync.
import type { PlayerState } from '@/lib/save-source/types';
import { parseEnchantments, type EnchantLine } from '@/lib/save-source';
import type { EquipmentEntry, PrestigeSkillPaths } from '@/lib/progress/game-data';
import { activeNodesForSkill, effectTotal } from '@/lib/bonuses/prestige';

/** Scroll tiers weakest first; the index picks the roll range. */
const TIERS = ['minor', 'lesser', 'greater', 'grand', 'mythic', 'legendary'];

/** Session minutes one scroll takes to scribe (Enchanting.SCRIBE_MINUTES_PER_SCROLL). */
export const SCRIBE_MINUTES_PER_SCROLL = 3;

type Range = [number, number];
const PCT_RANGES: Range[] = [
  [2, 4],
  [4, 7],
  [7, 10],
  [10, 14],
  [14, 18],
  [18, 22],
];
const VITALITY_RANGES: Range[] = [
  [10, 10],
  [10, 20],
  [20, 30],
  [30, 50],
  [50, 70],
  [70, 100],
];
const CONSERVATION_RANGES: Range[] = [
  [3, 5],
  [5, 8],
  [8, 12],
  [12, 16],
  [16, 20],
  [20, 25],
];
const WISDOM_RANGES: Range[] = [
  [1, 2],
  [2, 3],
  [3, 5],
  [5, 7],
  [7, 9],
  [9, 12],
];
const EMPOWERED_RANGE: Range = [25, 40];

const TOOL_SKILL: Record<string, string> = {
  pickaxe: 'mining',
  axe: 'woodcutting',
  fishing_rod: 'fishing',
  hoe: 'farming',
  hammer: 'smithing',
  tinderbox: 'firemaking',
  grappling_hook: 'agility',
  frying_pan: 'cooking',
  lockpick: 'thieving',
};
const ARMOR_CATEGORY_SLOTS = new Set(['head', 'body', 'legs', 'boots', 'cape', 'ring', 'necklace', 'shield']);
/** EquipSlot.ARMOR_SLOTS: where Vitality counts (includes the isle signet). */
const VITALITY_SLOTS = new Set([...ARMOR_CATEGORY_SLOTS, 'signet']);

/** Heirlooms, the Elder set and non-gear slots (e.g. the isle signet) can never be enchanted. */
export function canEnchant(key: string, item: EquipmentEntry | undefined): boolean {
  if (!item || item.heirloom_skill || key.startsWith('elder_')) return false;
  const slot = item.slot ?? '';
  return slot === 'weapon' || slot in TOOL_SKILL || ARMOR_CATEGORY_SLOTS.has(slot);
}

function range(effect: string, tier: string): Range | null {
  const i = TIERS.indexOf(tier);
  if (i < 0) return null;
  if (effect === 'empowered') return EMPOWERED_RANGE;
  if (effect === 'vitality') return VITALITY_RANGES[i];
  if (effect === 'conservation') return CONSERVATION_RANGES[i];
  if (effect === 'wisdom') return WISDOM_RANGES[i];
  if (['accuracy', 'power', 'defense', 'efficiency'].includes(effect)) return PCT_RANGES[i];
  return null;
}

/** Enchanting.scaledRange: the tier's range at the Mastery multiplier, rounded like rolls are. */
function scaledRange(effect: string, tier: string, mult: number): Range | null {
  const r = range(effect, tier);
  if (!r || mult === 1) return r;
  const s = (v: number) => {
    const x = Math.round(v * mult);
    return effect === 'vitality' ? Math.max(10, Math.trunc((x + 5) / 10) * 10) : x;
  };
  return [s(r[0]), s(r[1])];
}

/** BoostRepository.enchantStrengthMult: 1 + the Mastery path's enchant_strength_pct. */
export function enchantStrengthMult(ps: PlayerState, tree: PrestigeSkillPaths | undefined): number {
  return 1 + effectTotal(activeNodesForSkill(ps, tree), 'enchant_strength_pct') / 100;
}

/**
 * EnchantQuality PERFECT, either grading: the raw roll at 0.95+, or the value at the top of its
 * range at [mult] (rounding, e.g. Vitality to tens, can lift a sub-Perfect roll to the top value).
 */
export function isPerfect(line: EnchantLine, mult: number): boolean {
  if (line.quality >= 0.95) return true;
  const r = scaledRange(line.effect, line.tier, mult);
  return !!r && line.value >= r[1];
}

/** Enchanting.applyToItem: [item] with its own bonuses raised by [lines]. */
export function applyToItem(item: EquipmentEntry, lines: EnchantLine[]): EquipmentEntry {
  let atk = 1;
  let str = 1;
  let def = 1;
  let eff = 1;
  let cape = 1;
  for (const line of lines) {
    const m = line.value / 100;
    if (line.effect === 'accuracy') atk += m;
    else if (line.effect === 'power') str += m;
    else if (line.effect === 'defense') def += m;
    else if (line.effect === 'efficiency') eff += m;
    else if (line.effect === 'empowered') {
      atk += m;
      str += m;
      def += m;
      eff += m;
      cape += m;
    }
  }
  if (atk === 1 && str === 1 && def === 1 && eff === 1 && cape === 1) return item;
  const out: EquipmentEntry = { ...item };
  const x = (field: string, f: number, always = false) => {
    const v = item[field];
    if (typeof v === 'number') out[field] = Math.round(v * f);
    else if (always) out[field] = 0;
  };
  x('attack_bonus', atk, true);
  x('ranged_attack_bonus', atk);
  x('magic_attack_bonus', atk);
  x('strength_bonus', str, true);
  x('ranged_strength_bonus', str);
  x('magic_damage_bonus', str);
  x('defense_bonus', def, true);
  for (const skill of Object.values(TOOL_SKILL)) {
    const v = item[`${skill}_efficiency`];
    if (typeof v === 'number') out[`${skill}_efficiency`] = Math.fround(v * eff);
  }
  // Empowered capes raise their skill XP bonus too, worn or on the Cape Rack.
  if (typeof item.cape_bonus === 'number') out.cape_bonus = Math.fround(item.cape_bonus * cape);
  return out;
}

/** [item] as enchanted in [ps]'s save, or unchanged when it has no enchant or can't take one. */
export function enchantedItem(ps: PlayerState, key: string, item: EquipmentEntry): EquipmentEntry {
  const lines = parseEnchantments(ps.raw.flags.enchantments)[key];
  return lines?.length && canEnchant(key, item) ? applyToItem(item, lines) : item;
}

/** Enchanting.applyAll: every enchanted item in [equipment] replaced by its enchanted copy. */
export function withEnchants(
  ps: PlayerState,
  equipment: Record<string, EquipmentEntry>,
): Record<string, EquipmentEntry> {
  const enchantments = parseEnchantments(ps.raw.flags.enchantments);
  const keys = Object.keys(enchantments).filter((k) => enchantments[k].length > 0 && canEnchant(k, equipment[k]));
  if (keys.length === 0) return equipment;
  const out = { ...equipment };
  for (const k of keys) out[k] = applyToItem(equipment[k], enchantments[k]);
  return out;
}

export type ActiveEnchantBonuses = {
  /** Max HP from worn armour, in Hitpoints levels (HP / 10). */
  hpLevels: number;
  /** Arrow save from the equipped ranged weapon, as a fraction. */
  arrowSave: number;
  /** Rune save from the equipped magic weapon, as a fraction. */
  runeSave: number;
  /** Skill XP percent from equipped tools, by skill. */
  xpPctBySkill: Record<string, number>;
};

/** Enchanting.activeBonuses: the effects that depend on what's worn rather than on item stats. */
export function activeEnchantBonuses(
  ps: PlayerState,
  equipped: Record<string, string | null | undefined>,
  equipment: Record<string, EquipmentEntry>,
): ActiveEnchantBonuses {
  const enchantments = parseEnchantments(ps.raw.flags.enchantments);
  let hp = 0;
  let arrow = 0;
  let rune = 0;
  const xp: Record<string, number> = {};
  for (const [slot, key] of Object.entries(equipped)) {
    if (!key || !canEnchant(key, equipment[key])) continue;
    const item = equipment[key];
    for (const line of enchantments[key] ?? []) {
      if (line.effect === 'vitality' && VITALITY_SLOTS.has(slot)) hp += line.value;
      else if (line.effect === 'conservation' && slot === 'weapon_ranged') arrow += line.value;
      else if (line.effect === 'conservation' && slot === 'weapon_magic') rune += line.value;
      else if (line.effect === 'wisdom' && slot === item.slot && TOOL_SKILL[slot]) {
        xp[TOOL_SKILL[slot]] = (xp[TOOL_SKILL[slot]] ?? 0) + line.value;
      }
    }
  }
  return { hpLevels: Math.trunc(hp / 10), arrowSave: arrow / 100, runeSave: rune / 100, xpPctBySkill: xp };
}

/** "Empowered 52%" / "Vitality +70 HP" for a gear row. */
export function enchantLineLabel(line: EnchantLine): string {
  const name = line.effect.charAt(0).toUpperCase() + line.effect.slice(1);
  return line.effect === 'vitality' ? `${name} +${line.value} HP` : `${name} ${line.value}%`;
}
