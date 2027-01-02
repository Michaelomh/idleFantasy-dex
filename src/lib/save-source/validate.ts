import {
  CHARACTER_RACES,
  CHARACTER_TITLES,
  ENCHANT_EFFECTS,
  ENCHANT_TIERS,
  type CharacterRace,
  type CharacterTitle,
  type EnchantLine,
  type GearPreset,
  type HardModeState,
  type PetArenaState,
  type PlayerState,
  type ValidationResult,
} from './types';
import { warnOnDrift } from '@/lib/utils/warn-on-drift';

const ENVELOPE_KEYS = [
  'skillLevels',
  'skillXp',
  'inventory',
  'equipped',
  'flags',
  'pets',
  'coins',
  'feature_state',
  'questProgress',
  'farmingPatches',
  'sessions',
  'exported_at',
  'sig',
];
const REQUIRED_KEYS = ['skillLevels', 'inventory', 'flags', 'questProgress', 'exported_at'];

const FILENAME_HINT_RE = /^fantasyidler_(auto|save)_/;

export function validate(text: string, fileName: string): ValidationResult {
  let doc: unknown;
  try {
    doc = JSON.parse(text);
  } catch (err) {
    return { ok: false, reason: 'Not JSON at all - ' + (err as Error).message };
  }
  if (doc === null || typeof doc !== 'object' || Array.isArray(doc)) {
    return { ok: false, reason: 'JSON, but not an object' };
  }

  const record = doc as Record<string, unknown>;
  const present = ENVELOPE_KEYS.filter((k) => k in record);
  const missing = REQUIRED_KEYS.filter((k) => !(k in record));
  if (missing.length) {
    return {
      ok: false,
      reason: 'JSON object, but not an Idle Fantasy save - missing ' + missing.join(', '),
      presentKeys: present,
    };
  }

  let flags: Record<string, unknown> = {};
  let flagsNote: string | null = null;
  try {
    flags =
      typeof record.flags === 'string'
        ? (JSON.parse(record.flags) as Record<string, unknown>)
        : ((record.flags as Record<string, unknown>) ?? {});
  } catch (err) {
    flagsNote = 'flags present but did not parse: ' + (err as Error).message;
  }

  const questProgress = Array.isArray(record.questProgress) ? record.questProgress : [];
  const skillLevels = (parseMaybeString(record.skillLevels) ?? {}) as Record<string, unknown>;
  const skillXp = (parseMaybeString(record.skillXp) ?? {}) as Record<string, unknown>;
  const inventory = (parseMaybeString(record.inventory) ?? {}) as Record<string, unknown>;
  const equipped = (parseMaybeString(record.equipped) ?? {}) as Record<string, unknown>;
  const petsRaw = (parseMaybeString(record.pets) ?? []) as unknown[];
  const enemyKills = (flags.enemy_kills ?? {}) as Record<string, unknown>;
  const seenItems = (flags.seen_item_keys ?? []) as unknown[];

  const playerState: PlayerState = {
    exportedAt: normaliseEpoch(record.exported_at),
    character: (flags.character_name as string) || (flags.characterName as string) || null,
    title: warnOnDrift('character title', flags.equipped_title as CharacterTitle, CHARACTER_TITLES),
    race: warnOnDrift('character race', flags.character_race as CharacterRace, CHARACTER_RACES),
    gender: (flags.character_gender as string) || null,
    combatLevel: combatLevel(skillLevels),
    totalLevel: totalLevel(skillLevels),
    skills: Object.keys(skillLevels).length,
    questsCompleted: questProgress.filter((q) => q && typeof q === 'object' && (q as Record<string, unknown>).completed)
      .length,
    questRows: questProgress.length,
    enemiesKilled: Object.keys(enemyKills).length,
    seenItems: seenItems.length,
    sessions: Array.isArray(record.sessions) ? record.sessions.length : 0,
    coins: typeof record.coins === 'number' ? record.coins : null,
    carnivalTickets: typeof inventory.carnival_ticket === 'number' ? inventory.carnival_ticket : null,
    slayerPoints: typeof flags.slayer_points === 'number' ? flags.slayer_points : null,
    ironman: flags.ironman === true,
    flagsNote,
    raw: {
      skillLevels: numberRecord(skillLevels),
      skillXp: numberRecord(skillXp),
      inventory: numberRecord(inventory),
      equipped: stringOrNullRecord(equipped),
      pets: petsRaw
        .filter((p): p is Record<string, unknown> => !!p && typeof p === 'object')
        .map((p) => ({
          id: String(p.id ?? ''),
          boostPercent: typeof p.boost_percent === 'number' ? p.boost_percent : undefined,
          xp: typeof p.xp === 'number' ? p.xp : undefined,
          ascension: typeof p.ascension === 'number' ? p.ascension : undefined,
        })),
      questProgress: questProgress
        .filter((q): q is Record<string, unknown> => !!q && typeof q === 'object')
        .map((q) => ({ ...q, questId: String(q.questId ?? ''), completed: !!q.completed })),
      flags,
      featureState: asRecord(parseMaybeString(record.feature_state)),
    },
  };

  return {
    ok: true,
    presentKeys: present,
    filenameHint: FILENAME_HINT_RE.test(fileName || '') ? fileName : null,
    playerState,
  };
}

function numberRecord(v: Record<string, unknown>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, val] of Object.entries(v)) if (typeof val === 'number') out[k] = val;
  return out;
}

/**
 * `flags.enchantments` (item key -> enchant lines). Parsed on read rather than stored on
 * PlayerState, so characters cached before 2.3.0 support still work without a re-import.
 */
export function parseEnchantments(v: unknown): Record<string, EnchantLine[]> {
  const out: Record<string, EnchantLine[]> = {};
  if (!v || typeof v !== 'object') return out;
  for (const [item, lines] of Object.entries(v as Record<string, unknown>)) {
    if (!Array.isArray(lines)) continue;
    out[item] = lines
      .filter((l): l is Record<string, unknown> => !!l && typeof l === 'object')
      .map((l) => ({
        effect: warnOnDrift('enchant effect', String(l.effect ?? ''), ENCHANT_EFFECTS) ?? '',
        tier: warnOnDrift('enchant tier', String(l.tier ?? ''), ENCHANT_TIERS) ?? '',
        value: Number(l.value ?? 0),
        quality: Number(l.quality ?? 0),
      }));
  }
  return out;
}

export function parseGearPresets(v: unknown): GearPreset[] {
  const text = (x: unknown) => (typeof x === 'string' ? x : null);
  return (Array.isArray(v) ? v : []).flatMap((p) => {
    const preset = asRecord(p);
    if (!preset) return [];
    return {
      name: text(preset.name) ?? '',
      equipped: stringOrNullRecord(asRecord(preset.equipped) ?? {}),
      weaponSlot: text(preset.weapon_slot),
      arrow: text(preset.arrow),
      spell: text(preset.spell),
    };
  });
}

/** `feature_state.hard_mode`, with empty defaults for saves that don't have it. */
export function parseHardMode(featureState: Record<string, unknown> | undefined): HardModeState {
  const hard = asRecord(featureState?.hard_mode) ?? {};
  const sockets = Object.entries(asRecord(hard.sockets) ?? {});
  return {
    clears: numberRecord(asRecord(hard.clears) ?? {}),
    bestKills: numberRecord(asRecord(hard.best_kills) ?? {}),
    marks: strings(hard.marks),
    tempers: numberRecord(asRecord(hard.tempers) ?? {}),
    sockets: Object.fromEntries(sockets.filter((e): e is [string, string] => typeof e[1] === 'string')),
    awakened: strings(hard.awakened),
  };
}

export function parsePetArena(flags: Record<string, unknown>): PetArenaState {
  return {
    squad: strings(flags.pet_team),
    challengeTeam: strings(flags.pet_challenge_team),
    badges: strings(flags.pet_badges),
    skippedTreats: strings(flags.pet_treats_excluded),
  };
}

function strings(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
}

function asRecord(v: unknown): Record<string, unknown> | undefined {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined;
}

function stringOrNullRecord(v: Record<string, unknown>): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (const [k, val] of Object.entries(v)) if (typeof val === 'string' || val === null) out[k] = val;
  return out;
}

function parseMaybeString(v: unknown): unknown {
  if (typeof v !== 'string') return v;
  try {
    return JSON.parse(v);
  } catch {
    return null;
  }
}

function level(skillLevels: Record<string, unknown>, skill: string): number {
  const v = skillLevels[skill];
  return typeof v === 'number' ? v : 0;
}

function totalLevel(skillLevels: Record<string, unknown>): number | null {
  if (Object.keys(skillLevels).length === 0) return null;
  return Object.values(skillLevels).reduce((sum: number, v) => sum + (typeof v === 'number' ? v : 0), 0);
}

// Ported from combatLevelFrom() in IdleFantasy's HomeViewModel.kt (tristinbaker/IdleFantasy,
// app/src/main/kotlin/com/fantasyidler/ui/viewmodel/HomeViewModel.kt). Prayer is not a combat
// input in the source game; a missing skill defaults to level 1, not 0.
function combatLevel(skillLevels: Record<string, unknown>): number | null {
  if (Object.keys(skillLevels).length === 0) return null;
  const skill = (name: string) => Math.max(level(skillLevels, name), 1);
  const attack = skill('attack');
  const strength = skill('strength');
  const defense = skill('defense');
  const ranged = skill('ranged');
  const magic = skill('magic');
  const hitpoints = skill('hitpoints');

  const melee = (attack + strength) / 2;
  const combat = Math.trunc(0.65 * Math.max(melee, ranged, magic) + 0.25 * (defense + hitpoints));
  return Math.max(combat, 1);
}

function normaliseEpoch(v: unknown): number | null {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n < 1e11 ? n * 1000 : n;
}
