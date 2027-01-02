import { CHARACTER_TITLES, type PlayerState } from '@/lib/save-source/types';
import { parseHardMode } from '@/lib/save-source';
import {
  ALL_GUILDS,
  CATEGORY_ORDER,
  GUILD_DAILIES_REQUIRED_PER_TIER,
  GUILD_MAX_LEVEL,
  guildLabel,
  SKILL_IDS,
  SKILLS,
} from '@/lib/game/skills';
import { skillIcon } from '@/lib/game/skill-icons';
import { humanize } from '@/lib/utils/humanize';
import { formatNumber } from '@/lib/utils/format-number';
import { warnOnDrift } from '@/lib/utils/warn-on-drift';
import {
  ELDER_ISLE_BOSS_IDS,
  ELDER_ISLE_DUNGEON_IDS,
  ELDER_ISLE_ENEMY_IDS,
  ELDER_ISLE_IDS,
  ELDER_ISLE_PET_IDS,
  ELDER_QUEST_CHAIN,
  ELDER_LORE_FRAGMENTS,
  ELDER_SKILL_IDS,
} from '@/lib/game/elder-isle';
import { MAIN_STORY_CHAPTERS } from '@/lib/game/main-story';
import {
  getIncludeElderIsle,
  getIncludeSeasonalEvents,
  includeDwarvenDivine,
  includeHats,
  includeTrials,
  petsNeedMaxLevel,
} from '@/lib/app/preferences';
import {
  AWAKENED_CROWN_CHANCE,
  BOSS_CROWN_CHANCE,
  CROWN_BOSS_IDS,
  crownId,
  ownedCrowns,
  SANTA_HAT_ID,
  TOWER_CROWN_ID,
} from '@/lib/game/hats';
import { TRIALS_MARK_CLEARS, TRIALS_TITLE_IDS, trialsName } from '@/lib/game/hard-mode';
import { TOWER_SUMMIT_FLOOR } from '@/lib/simulator/tower';
import { getSeasonalIds, isSeasonalItem } from '@/lib/game/seasonal-events';
import { getFishingSkillData, getRecipes, getThievingNpcs } from '@/lib/calculator/game-data';
import { computeAchievements } from './achievements';
import { computeSkillTrees, isReachable } from './skill-trees';
import {
  getBones,
  getBosses,
  sortBossesForDisplay,
  getBuildings,
  getCrops,
  getDungeons,
  getEnemies,
  getAwakenedBosses,
  getEquipment,
  getTrialsDungeons,
  getFish,
  getGems,
  getGuildQuests,
  getLogs,
  getMarketplace,
  getOres,
  getPets,
  PET_SOURCE_OVERRIDES,
  getPrestigePaths,
  getQuests,
  getRunes,
  getSeasonalEvents,
  type DungeonEntry,
  type EquipmentEntry,
} from './game-data';
import { EXPEDITION_KEYS } from './expeditions-data.generated';
import type { ProgressCategory, ProgressDrop, ProgressItem } from './types';
import { levelForXp, MAX_ITEM_LEVEL_XP } from '@/lib/utils/xp-table';
import { maxAscension } from '@/lib/bonuses/pets';

function pct(points: number, max: number) {
  return max > 0 ? Math.min(1, points / max) : 0;
}

function elderQuestsCompleted(ps: PlayerState): Set<string> {
  return new Set((ps.raw.flags.elder_quests_completed as string[] | undefined) ?? []);
}

function elderQuestItems(ps: PlayerState): ProgressItem[] {
  const completed = elderQuestsCompleted(ps);
  return ELDER_QUEST_CHAIN.map((q) => ({ id: q.id, label: q.title, done: completed.has(q.id), detail: q.act }));
}

function storyItems(ps: PlayerState): ProgressItem[] {
  const started = ps.raw.flags.story_started === true;
  const chapter = Number(ps.raw.flags.story_chapter ?? 0);
  if (import.meta.env.DEV && chapter > MAIN_STORY_CHAPTERS.length) {
    console.warn(
      `[game-data-drift] story_chapter ${chapter} is past the ${MAIN_STORY_CHAPTERS.length} known chapters.`,
    );
  }
  return MAIN_STORY_CHAPTERS.map((c, i) => ({
    id: `story_${c.id}`,
    label: c.title,
    done: started && chapter > i,
    detail: `Main Story · ${c.objective}`,
  }));
}

async function computeQuests(ps: PlayerState): Promise<ProgressCategory> {
  const quests = await getQuests();
  const completedIds = new Set(ps.raw.questProgress.filter((q) => q.completed).map((q) => q.questId));
  const items: ProgressItem[] = [...storyItems(ps)];
  const questItems: ProgressItem[] = Object.values(quests)
    .filter((q) => !q.requires_previous || completedIds.has(q.requires_previous) || completedIds.has(q.id))
    .map((q) => ({
      id: q.id,
      label: q.name,
      done: completedIds.has(q.id),
      detail: q.description,
    }));
  items.push(...questItems);
  if (getIncludeElderIsle()) items.push(...elderQuestItems(ps));
  return {
    id: 'quests',
    label: 'Quests',
    points: items.filter((i) => i.done).length,
    max: items.length,
    hasDrilldown: true,
    items,
  };
}

const GUILD_CATEGORY_OVERRIDES: Record<string, (typeof CATEGORY_ORDER)[number]> = {
  warriors: 'Combat',
  archers: 'Combat',
  mages: 'Combat',
};

async function computeGuilds(ps: PlayerState): Promise<ProgressCategory> {
  const guildQuests = await getGuildQuests();
  const tierCounts = (ps.raw.flags.guild_daily_tier_counts ?? {}) as Record<string, number>;
  const completedQuestIds = new Set(ps.raw.questProgress.filter((q) => q.completed).map((q) => q.questId));
  const stepQuestByGuildTier = new Map<string, string>();
  for (const gq of Object.values(guildQuests))
    stepQuestByGuildTier.set(`${gq.guild}:${gq.guild_level_required}`, gq.id);

  const levelByGuild = new Map<string, number>();
  const items: ProgressItem[] = ALL_GUILDS.map((guild) => {
    let level = 0;
    for (let tier = 0; tier < GUILD_MAX_LEVEL; tier++) {
      const dailiesOk = (tierCounts[`${guild}:${tier}`] ?? 0) >= GUILD_DAILIES_REQUIRED_PER_TIER[tier];
      const stepQuestId = stepQuestByGuildTier.get(`${guild}:${tier}`);
      const questOk = !!stepQuestId && completedQuestIds.has(stepQuestId);
      if (!dailiesOk || !questOk) break;
      level = tier + 1;
    }
    levelByGuild.set(guild, level);
    const done = level >= GUILD_MAX_LEVEL;
    return {
      id: guild,
      label: guildLabel(guild),
      done,
      detail: `${level}/${GUILD_MAX_LEVEL}${done ? ' (Max)' : ''}`,
      section: GUILD_CATEGORY_OVERRIDES[guild] ?? SKILLS.find((s) => s.id === guild)?.category ?? 'Other',
      icon: skillIcon(guild),
      level,
      current: level,
      cap: GUILD_MAX_LEVEL,
    };
  }).sort(
    (a, b) =>
      CATEGORY_ORDER.indexOf(a.section as (typeof CATEGORY_ORDER)[number]) -
      CATEGORY_ORDER.indexOf(b.section as (typeof CATEGORY_ORDER)[number]),
  );

  const points = [...levelByGuild.values()].reduce((sum, level) => sum + level, 0);
  return {
    id: 'guilds',
    label: 'Guilds',
    points,
    max: ALL_GUILDS.length * GUILD_MAX_LEVEL,
    hasDrilldown: true,
    items,
  };
}

const excludedSeasonalIds = async () => (getIncludeSeasonalEvents() ? null : getSeasonalIds());

/** Dwarven (daily quest) and Divine (weekly quest) gear. */
/** What the Trials added that other categories count too, or null while they're included. */
async function excludedTrialsIds(): Promise<{ items: Set<string>; pets: Set<string> } | null> {
  if (includeTrials.get()) return null;
  const [equipment, gems, awakened, trials] = await Promise.all([
    getEquipment(),
    getGems(),
    getAwakenedBosses(),
    getTrialsDungeons(),
  ]);
  const bosses = Object.values(awakened);
  return {
    items: new Set([
      ...Object.keys(equipment).filter((key) => key.startsWith('awakened_')),
      ...bosses.flatMap((b) => (b.rare_drops ?? []).map((d) => d.item)),
      // Trials also drop plain rubies and diamonds.
      ...Object.values(trials)
        .flatMap((t) => (t.rare_drops ?? []).map((d) => d.item))
        .filter((item) => !(item in gems)),
      ...TRIALS_INVENTORY_IDS,
    ]),
    pets: new Set(bosses.flatMap((b) => (b.pet ? [b.pet.id] : []))),
  };
}

const isExcludedGear = (key: string) => !includeDwarvenDivine.get() && /^(dwarven|divine)_/.test(key);

const BOSS_SECTIONS = ['Solo', 'Raid', 'Awakened'];

const formatOneIn = (chance?: number) => (chance ? `1/${formatNumber(Math.round(1 / chance))}` : '-');

async function computeBosses(ps: PlayerState): Promise<ProgressCategory> {
  const [bosses, awakened] = await Promise.all([getBosses(), getAwakenedBosses()]);
  const enemyKills = (ps.raw.flags.enemy_kills ?? {}) as Record<string, number>;
  const seenItems = new Set((ps.raw.flags.seen_item_keys as string[] | undefined) ?? []);
  const ownedPets = new Set(ps.raw.pets.map((p) => p.id));
  const crowns = ownedCrowns(ps, [...CROWN_BOSS_IDS, ...Object.keys(awakened)].map(crownId));
  const includeElderIsle = getIncludeElderIsle();
  const seasonal = await excludedSeasonalIds();

  let points = 0;
  let max = 0;
  const items: ProgressItem[] = [
    ...sortBossesForDisplay(Object.values(bosses)),
    ...(includeTrials.get() ? Object.values(awakened) : []),
  ]
    .filter((boss) => includeElderIsle || !ELDER_ISLE_BOSS_IDS.has(boss.id))
    .filter((boss) => !seasonal?.bosses.has(boss.id))
    .map((boss) => {
      const kills = enemyKills[boss.id] ?? 0;
      const drops: ProgressDrop[] = [
        ...(boss.rare_drops ?? []).map((d) => ({
          id: d.item,
          label: humanize(d.item),
          chance: formatOneIn(d.chance),
          obtained: seenItems.has(d.item),
        })),
        ...(boss.pet
          ? [
              {
                id: boss.pet.id,
                label: boss.pet.display_name,
                chance: formatOneIn(boss.pet.chance),
                obtained: ownedPets.has(boss.pet.id),
              },
            ]
          : []),
        ...(includeHats.get() && (boss.awakened || CROWN_BOSS_IDS.includes(boss.id))
          ? [
              {
                id: crownId(boss.id),
                label: `${boss.display_name} Crown`,
                chance: formatOneIn(boss.awakened ? AWAKENED_CROWN_CHANCE : BOSS_CROWN_CHANCE),
                obtained: crowns.has(crownId(boss.id)),
              },
            ]
          : []),
      ];
      const dropsOwned = drops.filter((d) => d.obtained).length;
      const dropsTotal = drops.length;
      max += 1 + dropsTotal;
      points += (kills > 0 ? 1 : 0) + dropsOwned;
      return {
        id: boss.id,
        label: boss.display_name,
        done: kills > 0 && dropsOwned >= dropsTotal,
        detail: `${formatNumber(kills)} kills`,
        section: boss.awakened ? 'Awakened' : boss.raid ? 'Raid' : 'Solo',
        kills,
        current: dropsOwned,
        cap: dropsTotal,
        drops,
      };
    })
    .sort((a, b) => BOSS_SECTIONS.indexOf(a.section) - BOSS_SECTIONS.indexOf(b.section));

  return { id: 'bosses', label: 'Bosses', points, max, hasDrilldown: true, items };
}

const ARMOURY_GROUPS: Record<string, string[]> = {
  Weapons: ['attack', 'strength', 'ranged', 'magic'],
  Armour: ['head', 'body', 'legs', 'boots', 'shield'],
  Accessories: ['cape', 'necklace', 'ring', 'signet'],
  Tools: ['pickaxe', 'axe', 'fishing_rod', 'hoe', 'hammer', 'tinderbox', 'frying_pan', 'grappling_hook', 'lockpick'],
};
const ARMOURY_GROUP_ORDER = Object.keys(ARMOURY_GROUPS);

function armouryPlacement(eq: EquipmentEntry): { group: string; sectionKey: string } {
  const sectionKey = eq.slot === 'weapon' ? (eq.combat_style ?? 'weapon') : (eq.slot ?? 'other');
  const group = ARMOURY_GROUP_ORDER.find((g) => ARMOURY_GROUPS[g].includes(sectionKey)) ?? 'Tools';
  return { group, sectionKey };
}
const ARMOURY_STAT_LABELS: [keyof EquipmentEntry, string][] = [
  ['attack_bonus', 'ATK'],
  ['strength_bonus', 'STR'],
  ['defense_bonus', 'DEF'],
  ['ranged_attack_bonus', 'R.ATK'],
  ['ranged_strength_bonus', 'R.STR'],
  ['magic_attack_bonus', 'M.ATK'],
  ['magic_damage_bonus', 'M.DMG'],
];

function armouryStats(eq: EquipmentEntry): string | undefined {
  const parts = ARMOURY_STAT_LABELS.filter(([key]) => Number(eq[key] ?? 0) !== 0).map(
    ([key, label]) => `${label} +${eq[key]}`,
  );
  return parts.length > 0 ? parts.join(' · ') : undefined;
}

async function computeArmoury(ps: PlayerState): Promise<ProgressCategory> {
  const equipment = await getEquipment();
  // The game counts held items too; `seen_item_keys` alone misses some owned ones.
  const seenItems = new Set([
    ...((ps.raw.flags.seen_item_keys as string[] | undefined) ?? []),
    ...Object.entries(ps.raw.inventory)
      .filter(([, qty]) => qty > 0)
      .map(([key]) => key),
    ...Object.values(ps.raw.equipped ?? {}).filter((v): v is string => typeof v === 'string'),
  ]);
  const includeElderIsle = getIncludeElderIsle();
  const seasonal = await excludedSeasonalIds();
  const trialsIds = await excludedTrialsIds();
  const items: ProgressItem[] = Object.entries(equipment)
    .filter(([key]) => includeElderIsle || !ELDER_ISLE_IDS.has(key))
    .filter(([key]) => !seasonal?.items.has(key) && !trialsIds?.items.has(key) && !isExcludedGear(key))
    .map(([key, eq]) => {
      const { group, sectionKey } = armouryPlacement(eq);
      return {
        item: {
          id: key,
          label: eq.display_name ?? humanize(key),
          done: seenItems.has(key),
          detail: armouryStats(eq),
          group,
          section: humanize(sectionKey),
        } satisfies ProgressItem,
        order: ARMOURY_GROUP_ORDER.indexOf(group) * 100 + Math.max(0, ARMOURY_GROUPS[group].indexOf(sectionKey)),
      };
    })
    .sort((a, b) => a.order - b.order)
    .map(({ item }) => item);
  return {
    id: 'armoury',
    label: 'Armoury',
    points: items.filter((i) => i.done).length,
    max: items.length,
    hasDrilldown: true,
    items,
  };
}

async function computeLevelsAndPrestige(ps: PlayerState): Promise<ProgressCategory> {
  const [paths, skillTrees] = await Promise.all([getPrestigePaths(), computeSkillTrees(ps)]);
  const prestige = (ps.raw.flags.skill_prestige ?? {}) as Record<string, number>;
  const orderedPaths = [...paths].sort((a, b) => SKILL_IDS.indexOf(a.skill) - SKILL_IDS.indexOf(b.skill));

  let points = 0;
  let max = 0;

  const mainlandItems: ProgressItem[] = orderedPaths
    .map((skillPaths) => {
      const nonXpCost = skillPaths.paths
        .filter((p) => !p.auto)
        .flatMap((p) => p.nodes)
        .filter((n) => isReachable(n, ps))
        .reduce((sum, n) => sum + n.cost, 0);
      const cap = Math.ceil(nonXpCost / 3);
      const owned = Math.min(prestige[skillPaths.skill] ?? 0, cap);
      const level = ps.raw.skillLevels[skillPaths.skill] ?? 1;
      points += owned;
      max += cap;
      return {
        id: skillPaths.skill,
        label: humanize(skillPaths.skill),
        done: owned >= cap && cap > 0,
        detail: `${owned} / ${cap} prestiges · level ${level}`,
        section: SKILLS.find((s) => s.id === skillPaths.skill)?.category ?? 'Other',
        icon: skillIcon(skillPaths.skill),
        realm: 'mainland' as const,
        level,
        current: owned,
        cap,
      };
    })
    .sort(
      (a, b) =>
        CATEGORY_ORDER.indexOf(a.section as (typeof CATEGORY_ORDER)[number]) -
        CATEGORY_ORDER.indexOf(b.section as (typeof CATEGORY_ORDER)[number]),
    );

  const items = [...mainlandItems];
  if (getIncludeElderIsle()) {
    const elderLevels = (ps.raw.flags.elder_skill_levels ?? {}) as Record<string, number>;
    const elderItems: ProgressItem[] = ELDER_SKILL_IDS.map((skillId) => {
      const level = elderLevels[skillId] ?? 1;
      const maxed = level >= 99;
      points += maxed ? 1 : 0;
      max += 1;
      return {
        id: `elder_${skillId}`,
        label: SKILLS.find((s) => s.id === skillId)?.label ?? humanize(skillId),
        done: maxed,
        detail: `Level ${level}`,
        section: SKILLS.find((s) => s.id === skillId)?.category ?? 'Other',
        icon: skillIcon(skillId),
        realm: 'elder' as const,
        level,
        current: level,
        cap: 99,
      };
    }).sort(
      (a, b) =>
        CATEGORY_ORDER.indexOf(a.section as (typeof CATEGORY_ORDER)[number]) -
        CATEGORY_ORDER.indexOf(b.section as (typeof CATEGORY_ORDER)[number]),
    );
    items.push(...elderItems);
  }

  return {
    id: 'levels',
    label: 'Levels & Prestige',
    points: points + skillTrees.points,
    max: max + skillTrees.max,
    hasDrilldown: true,
    items,
  };
}

async function computePets(ps: PlayerState): Promise<ProgressCategory> {
  const pets = await getPets();
  // Pet Arena XP (2.1.0+) is stored per owned pet; level uses the skill XP table, capped at 99.
  const owned = new Map(ps.raw.pets.map((p) => [p.id, p]));
  const needMaxLevel = petsNeedMaxLevel.get();
  const includeElderIsle = getIncludeElderIsle();
  const seasonal = await excludedSeasonalIds();
  const trialsIds = await excludedTrialsIds();
  const items: ProgressItem[] = Object.values(pets)
    .filter((pet) => includeElderIsle || !ELDER_ISLE_PET_IDS.has(pet.id))
    .filter((pet) => !seasonal?.pets.has(pet.id) && !trialsIds?.pets.has(pet.id))
    .map((pet) => {
      const mine = owned.get(pet.id);
      const level = mine ? levelForXp(mine.xp ?? 0) : 0;
      const cap = maxAscension(pet);
      const current = Math.min(mine?.ascension ?? 0, cap);
      // level = arena level (0 = not owned); current/cap = ascensions from duplicate drops (2.2.0+).
      return {
        id: pet.id,
        label: pet.display_name,
        done: level >= (needMaxLevel ? 99 : 1) && current >= cap,
        detail: pet.source || PET_SOURCE_OVERRIDES[pet.id],
        level,
        current,
        cap,
      };
    });
  return {
    id: 'pets',
    label: 'Pets',
    // One point for owning each pet, one for reaching level 99 (if switched on), one per ascension.
    points: items.reduce(
      (sum, i) =>
        sum + ((i.level ?? 0) > 0 ? 1 : 0) + (needMaxLevel && (i.level ?? 0) >= 99 ? 1 : 0) + (i.current ?? 0),
      0,
    ),
    max: items.reduce((sum, i) => sum + (needMaxLevel ? 2 : 1) + (i.cap ?? 0), 0),
    hasDrilldown: true,
    items,
  };
}

async function computeHats(ps: PlayerState): Promise<ProgressCategory> {
  const [bosses, awakened, seasonal] = await Promise.all([getBosses(), getAwakenedBosses(), excludedSeasonalIds()]);
  const includeElderIsle = getIncludeElderIsle();
  const bossIds = [...CROWN_BOSS_IDS, ...Object.keys(awakened)];
  const owned = ownedCrowns(ps, bossIds.map(crownId));
  const crowns: ProgressItem[] = bossIds
    .filter((id) => includeElderIsle || !ELDER_ISLE_BOSS_IDS.has(id))
    .filter((id) => !seasonal?.bosses.has(id) && (includeTrials.get() || !(id in awakened)))
    .map((id) => {
      const name = (bosses[id] ?? awakened[id])?.display_name ?? humanize(id);
      const chance = id in awakened ? AWAKENED_CROWN_CHANCE : BOSS_CROWN_CHANCE;
      return {
        id: crownId(id),
        label: `${name} Crown`,
        done: owned.has(crownId(id)),
        detail: `1 in ${Math.round(1 / chance).toLocaleString()} per win`,
      };
    });
  const items: ProgressItem[] = [
    { id: SANTA_HAT_ID, label: 'Santa Hat', done: true, detail: 'Everyone has this' },
    {
      id: TOWER_CROWN_ID,
      label: 'Tower Crown',
      done: Number(ps.raw.flags.tower_best_floor ?? 0) >= TOWER_SUMMIT_FLOOR,
      detail: `Reach floor ${TOWER_SUMMIT_FLOOR.toLocaleString()} of the Infinite Tower`,
    },
    ...crowns,
  ];
  return {
    id: 'hats',
    label: 'Hats',
    points: items.filter((i) => i.done).length,
    max: items.length,
    hasDrilldown: true,
    items,
  };
}

// Names and unlock requirements copied from the game's res/values/strings.xml
// (title_<id>_name / title_<id>_requirement).
const TITLE_INFO: Record<(typeof CHARACTER_TITLES)[number], { name: string; requirement: string }> = {
  master_smith: { name: 'Master Smith', requirement: 'Complete all Smithing quests' },
  head_chef: { name: 'Head Chef', requirement: 'Complete all Cooking quests' },
  master_miner: { name: 'Master Miner', requirement: 'Complete all Mining quests' },
  master_angler: { name: 'Master Angler', requirement: 'Complete all Fishing quests' },
  master_woodcutter: { name: 'Master Woodcutter', requirement: 'Complete all Woodcutting quests' },
  master_fletcher: { name: 'Master Fletcher', requirement: 'Complete all Fletching quests' },
  master_artisan: { name: 'Master Artisan', requirement: 'Complete all Crafting quests' },
  runemaster: { name: 'Runemaster', requirement: 'Complete all Runecrafting quests' },
  master_herbalist: { name: 'Master Herbalist', requirement: 'Complete all Herblore quests' },
  master_builder: { name: 'Master Builder', requirement: 'Complete all Construction quests' },
  devout: { name: 'Devout', requirement: 'Complete all Prayer quests' },
  master_thief: { name: 'Master Thief', requirement: 'Complete all Thieving quests' },
  flamekeeper: { name: 'Flamekeeper', requirement: 'Complete all Firemaking quests' },
  slayer: { name: 'Slayer', requirement: 'Complete all Slayer quests' },
  godslayer: { name: 'Godslayer', requirement: 'Defeat every boss at least once' },
  unbroken: { name: 'Unbroken', requirement: 'Earn every Conqueror’s Mark in the Trials' },
  awakened_godslayer: { name: 'Awakened Godslayer', requirement: 'Defeat all six Awakened bosses' },
  patron_of_the_realm: { name: 'Patron of the Realm', requirement: 'Complete the Grand Monument' },
  warlord: { name: 'Warlord', requirement: 'Reach max level in the Warriors Guild' },
  marksman: { name: 'Marksman', requirement: 'Reach max level in the Archers Guild' },
  archmage: { name: 'Archmage', requirement: 'Reach max level in the Mages Guild' },
  merchant_prince: { name: 'Merchant Prince', requirement: 'Reach max level in the Mercantile Guild' },
  pathfinder: { name: 'Pathfinder', requirement: 'Reach max level in the Agility Guild' },
  master_farmer: { name: 'Master Farmer', requirement: 'Reach max level in the Farming Guild' },
  isle_champion: { name: 'Champion of the Elder Isle', requirement: 'Defeat the Last Elder on Elder Isle' },
  duster: { name: 'Duster', requirement: 'Finish Landfall in the main story' },
  bane_of_kurzul: { name: 'Bane of Kur’zul', requirement: 'Finish the main story' },
  arena_champion: { name: 'Arena Champion', requirement: 'Earn all 8 Pet Arena badges' },
  first_beast_slayer: {
    name: 'Slayer of the First Beast',
    requirement: 'Defeat Aetherion in the Pet Arena’s Ultimate Challenge',
  },
  siege_watchman: { name: 'Watchman', requirement: 'Hold the town walls against a threat 10 warband' },
  siege_warden: { name: 'Warden', requirement: 'Hold the town walls against a threat 25 warband' },
  siege_bulwark: { name: 'Bulwark', requirement: 'Hold the town walls against a threat 50 warband' },
  siege_lord_protector: { name: 'Lord Protector', requirement: 'Hold the town walls against a threat 90 warband' },
  master_enchanter: { name: 'Master Enchanter', requirement: 'Complete all Enchanting quests' },
  tower_skybound: { name: 'Skybound', requirement: 'Reach floor 500 of the Infinite Tower' },
  tower_sovereign: { name: 'Sovereign of the Spire', requirement: 'Reach floor 1,000 of the Infinite Tower' },
};

async function computeTitles(ps: PlayerState): Promise<ProgressCategory> {
  const events = await getSeasonalEvents();
  const unlocked = (ps.raw.flags.unlocked_titles as string[] | undefined) ?? [];
  for (const id of unlocked) {
    if (!id.startsWith('seasonal_')) warnOnDrift('unlocked title', id, CHARACTER_TITLES);
  }
  const unlockedSet = new Set(unlocked);
  const includeElderIsle = getIncludeElderIsle();
  const knownTitles = CHARACTER_TITLES.filter(
    (id) => (includeElderIsle || id !== 'isle_champion') && (includeTrials.get() || !TRIALS_TITLE_IDS.has(id)),
  );
  const items: ProgressItem[] = knownTitles.map((id) => ({
    id,
    label: TITLE_INFO[id].name,
    done: unlockedSet.has(id),
    detail: TITLE_INFO[id].requirement,
  }));

  // Seasonal-event titles are one per yearly run ("seasonal_gloomharvest_2026"). Like the game's
  // Title Collector (HiddenAchievements.kt), one title per series counts: a series is the event id
  // without its "_YYYY" suffix (SeasonalCalendar.seriesOf), i.e. a seasonal_events.json key.
  if (getIncludeSeasonalEvents()) {
    const banners = (ps.raw.flags.seasonal_banners_earned as { event_id: string }[] | undefined) ?? [];
    const earnedEventIds = [
      ...unlocked.filter((id) => id.startsWith('seasonal_')).map((id) => id.slice('seasonal_'.length)),
      ...banners.map((b) => b.event_id),
    ];
    const seriesOf = (eventId: string) => eventId.replace(/_\d{4}$/, '');
    // Known series first; an earned series the vendored data doesn't know yet still gets a row.
    const series = [...new Set([...Object.keys(events), ...earnedEventIds.map(seriesOf)])];
    for (const key of series) {
      const name = events[key]?.display_name ?? humanize(key);
      const years = [
        ...new Set(earnedEventIds.filter((id) => seriesOf(id) === key).map((id) => id.match(/_(\d{4})$/)?.[1] ?? '')),
      ]
        .filter(Boolean)
        .sort();
      const earned = earnedEventIds.some((id) => seriesOf(id) === key);
      items.push({
        id: `seasonal_${key}`,
        label: `Champion of ${name}`,
        done: earned,
        detail: earned && years.length > 0 ? `Earned ${years.join(', ')}` : `Complete the ${name} Seasonal Event`,
        seasonal: true,
      });
    }
  }

  return {
    id: 'titles',
    label: 'Titles',
    points: items.filter((i) => i.done).length,
    max: items.length,
    hasDrilldown: true,
    items,
  };
}

async function computeSeasonalEvents(ps: PlayerState): Promise<ProgressCategory> {
  const events = await getSeasonalEvents();
  const earned = (ps.raw.flags.seasonal_banners_earned as { event_id: string; event_display_name: string }[]) ?? [];
  const max = Math.max(Object.keys(events).length, earned.length);
  return {
    id: 'seasonal-events',
    label: 'Seasonal Events',
    points: earned.length,
    max,
    hasDrilldown: false,
    items: [],
  };
}

/** Names humanize() gets wrong, from the game's strings.xml (town_building_<key>_name). */
const BUILDING_NAMES: Record<string, string> = {
  artisans_workshop: 'Artisan’s Workshop',
  siege_walls: 'Town Walls',
  siege_barracks: 'Barracks',
  siege_archer_tower: 'Archer Tower',
  siege_oil_cauldron: 'Oil Cauldron',
  siege_spike_pit: 'Spike Pit',
  siege_mage_tower: 'Mage Tower',
};

async function computeBuilderWorkshop(ps: PlayerState): Promise<ProgressCategory> {
  const buildings = await getBuildings();
  const tiers = (ps.raw.flags.town_building_tiers ?? {}) as Record<string, number>;
  // Town buildings first, then the siege defenses (2.2.0+) in their own section.
  const items: ProgressItem[] = Object.values(buildings)
    .sort((a, b) => Number(a.category === 'defense') - Number(b.category === 'defense'))
    .map((b) => {
      const current = Math.min(tiers[b.key] ?? 0, b.tiers.length);
      return {
        id: b.key,
        label: BUILDING_NAMES[b.key] ?? humanize(b.key),
        done: current >= b.tiers.length,
        section: b.category === 'defense' ? 'Siege Defenses' : 'Town',
        current,
        cap: b.tiers.length,
      };
    });
  return {
    id: 'builders-workshop',
    label: 'Builder’s Workshop',
    points: items.reduce((sum, i) => sum + (i.current ?? 0), 0),
    max: items.reduce((sum, i) => sum + (i.cap ?? 0), 0),
    hasDrilldown: true,
    items,
  };
}

function computeGrandMonument(ps: PlayerState): ProgressCategory {
  const tier = Number(ps.raw.flags.monument_tier ?? 0);
  const fund = Number(ps.raw.flags.monument_fund ?? 0);
  const FLAME_GOAL = 1_000_000_000;
  const points = tier <= 3 ? tier : tier === 4 ? 4 + Math.min(fund / FLAME_GOAL, 1) : 5;
  return {
    id: 'grand-monument',
    label: 'Grand Monument',
    points,
    max: 5,
    hasDrilldown: false,
    items: [],
    progressLabel:
      tier === 4 ? `${formatNumber(fund)} / 1,000M (${((fund / FLAME_GOAL) * 100).toFixed(1)}%)` : undefined,
  };
}

const EXPEDITION_NOTE_THRESHOLD = 5;

function computeExpeditions(ps: PlayerState): ProgressCategory {
  const notes = (ps.raw.flags.skilling_dungeon_notes ?? {}) as Record<string, number>;
  const items: ProgressItem[] = EXPEDITION_KEYS.map((key) => {
    const found = notes[key] ?? 0;
    return {
      id: key,
      label: humanize(key),
      done: found >= EXPEDITION_NOTE_THRESHOLD,
      current: Math.min(found, EXPEDITION_NOTE_THRESHOLD),
      cap: EXPEDITION_NOTE_THRESHOLD,
    };
  });
  const includeElderIsle = getIncludeElderIsle();
  if (includeElderIsle) {
    const completed = elderQuestsCompleted(ps);
    const discovered = ELDER_LORE_FRAGMENTS.filter(
      (f) => f.unlockedByQuest === null || completed.has(f.unlockedByQuest),
    ).length;
    items.push({
      id: 'elder_isle_lore',
      label: 'Elder Isle Lore',
      done: discovered >= ELDER_LORE_FRAGMENTS.length,
      current: discovered,
      cap: ELDER_LORE_FRAGMENTS.length,
    });
  }
  return {
    id: 'expeditions',
    label: includeElderIsle ? 'Expeditions & Lore' : 'Expeditions',
    points: items.reduce((sum, i) => sum + (i.current ?? 0), 0),
    max: items.reduce((sum, i) => sum + (i.cap ?? 0), 0),
    hasDrilldown: true,
    items,
  };
}

function enemyDungeonNames(dungeons: Record<string, DungeonEntry>): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const dungeon of Object.values(dungeons)) {
    for (const spawn of dungeon.enemy_spawns) {
      const names = map.get(spawn.enemy) ?? [];
      names.push(dungeon.display_name);
      map.set(spawn.enemy, names);
    }
  }
  for (const names of map.values()) names.sort();
  return map;
}

async function computeTrials(ps: PlayerState): Promise<ProgressCategory> {
  const { clears, bestKills, marks } = parseHardMode(ps.raw.featureState);
  // The ladder's order is the dungeons' recommended level, lowest first.
  const rungs = Object.values(await getTrialsDungeons()).sort((a, b) => a.recommended_level - b.recommended_level);
  const items: ProgressItem[] = rungs.map(({ name, clear_kills }, i) => {
    const done = marks.includes(name);
    return {
      id: name,
      label: trialsName(name),
      done,
      detail: `Rung ${i + 1} · Best run ${bestKills[name] ?? 0}/${clear_kills} kills`,
      current: done ? TRIALS_MARK_CLEARS : Math.min(clears[name] ?? 0, TRIALS_MARK_CLEARS),
      cap: TRIALS_MARK_CLEARS,
    };
  });
  return {
    id: 'trials',
    label: 'Trials',
    points: items.filter((i) => i.done).length,
    max: items.length,
    info: 'Clear a dungeon 30 times to earn its Conqueror’s Mark. A clear means surviving and reaching the kill target.',
    hasDrilldown: true,
    items,
  };
}

async function computeBestiary(ps: PlayerState): Promise<ProgressCategory> {
  const [enemies, dungeons, trials] = await Promise.all([getEnemies(), getDungeons(), getTrialsDungeons()]);
  const includeElderIsle = getIncludeElderIsle();
  const dungeonsByEnemy = enemyDungeonNames(
    includeElderIsle
      ? dungeons
      : Object.fromEntries(Object.entries(dungeons).filter(([key]) => !ELDER_ISLE_DUNGEON_IDS.has(key))),
  );
  const seasonal = await excludedSeasonalIds();
  const kills = (ps.raw.flags.enemy_kills ?? {}) as Record<string, number>;
  const items: ProgressItem[] = Object.values(enemies)
    .filter((e) => includeElderIsle || !ELDER_ISLE_ENEMY_IDS.has(e.name))
    .filter((e) => !seasonal?.enemies.has(e.name))
    .map((e) => {
      const locations = dungeonsByEnemy.get(e.name);
      if (!locations && import.meta.env.DEV) {
        console.warn(`[game-data-drift] enemy "${e.name}" isn't spawned by any known dungeon.`);
      }
      return {
        id: e.name,
        label: e.display_name,
        done: (kills[e.name] ?? 0) > 0,
        detail: `${formatNumber(kills[e.name] ?? 0)} kills · ${locations?.join(', ') ?? 'Unknown location'}`,
      };
    });
  for (const dungeon of includeTrials.get() ? Object.values(trials) : []) {
    for (const { enemy } of dungeon.enemy_spawns) {
      // Some Trials enemies get up once as a "_risen" form, which the game counts separately.
      const count = (kills[enemy] ?? 0) + (kills[`${enemy}_risen`] ?? 0);
      items.push({
        id: enemy,
        label: trialsName(enemy),
        done: count > 0,
        detail: `${formatNumber(count)} kills · ${trialsName(dungeon.name)} (Hard)`,
      });
    }
  }
  return {
    id: 'bestiary',
    label: 'Bestiary',
    points: items.filter((i) => i.done).length,
    max: items.length,
    hasDrilldown: true,
    items,
  };
}

/** Effigies drop from every kill of their boss, Wyrmfang arrows from the last four Trials' enemies. */
const TRIALS_INVENTORY_IDS = [
  'dragon_effigy',
  'demon_effigy',
  'kraken_effigy',
  'vault_effigy',
  'balrog_effigy',
  'void_effigy',
  'wyrmfang_arrow',
];

/** Obtainable items with no source in our vendored game data (expeditions, boss drops, the Elder Isle shop, Trials). */
const HARDCODED_INVENTORY_IDS = [
  'bird_nest',
  'teak_log',
  'tree_seed',
  'race_change_token',
  'elder_amethyst',
  'elder_emerald',
  'elder_topaz',
  ...TRIALS_INVENTORY_IDS,
];

/** Items whose in-game name doesn't match their id. */
const INVENTORY_LABEL_OVERRIDES: Record<string, string> = { balrog_effigy: 'Ember Effigy' };

async function computeInventory(ps: PlayerState): Promise<ProgressCategory> {
  const [
    equipment,
    enemies,
    marketplace,
    gems,
    ores,
    logs,
    crops,
    bones,
    runes,
    pets,
    fish,
    thieving,
    fishing,
    awakened,
    trials,
    recipes,
  ] = await Promise.all([
    getEquipment(),
    getEnemies(),
    getMarketplace(),
    getGems(),
    getOres(),
    getLogs(),
    getCrops(),
    getBones(),
    getRunes(),
    getPets(),
    getFish(),
    getThievingNpcs(),
    getFishingSkillData(),
    getAwakenedBosses(),
    getTrialsDungeons(),
    Promise.all(
      (['smithing', 'cooking', 'fletching', 'crafting', 'herblore', 'construction', 'enchanting'] as const).map(
        getRecipes,
      ),
    ),
  ]);
  const includeElderIsle = getIncludeElderIsle();
  const seasonal = await excludedSeasonalIds();
  const isElderIsleId = (k: string) => ELDER_ISLE_IDS.has(k) || ELDER_ISLE_ENEMY_IDS.has(k);
  const trialsIds = await excludedTrialsIds();
  const isHidden = (k: string) =>
    (!includeElderIsle && isElderIsleId(k)) ||
    !!seasonal?.items.has(k) ||
    !!trialsIds?.items.has(k) ||
    isExcludedGear(k);

  const universe = new Set<string>(Object.keys(equipment).filter((k) => !isHidden(k)));
  for (const e of Object.values(enemies)) {
    if (!includeElderIsle && ELDER_ISLE_ENEMY_IDS.has(e.name)) continue;
    if (seasonal?.enemies.has(e.name)) continue;
    for (const d of e.drop_table ?? []) universe.add(d.item);
    for (const d of e.always_drops ?? []) universe.add(d.item);
  }
  for (const category of Object.values(marketplace)) for (const key of Object.keys(category.items)) universe.add(key);
  const craftedAndGathered = [
    ...[gems, ores, logs, crops, bones, runes, fish].flatMap((resource) => Object.keys(resource)),
    // A recipe's key is usually its output, but cooking keys aren't item IDs (rat_meat -> cooked_rat_meat).
    ...recipes.flatMap((book) =>
      Object.entries(book).flatMap(([key, r]) => [
        r.cooked_item ?? r.item_name ?? key,
        ...(r.raw_item ? [r.raw_item] : []),
        ...Object.keys(r.materials ?? {}),
      ]),
    ),
    ...thieving.flatMap((npc) => npc.loot_table.map((d) => d.item)),
    ...Object.values(fishing.drop_tables).flatMap((rows) => rows.map((d) => d.item)),
    // Cores and boss gems, then whetstones.
    ...Object.values(awakened).flatMap((b) => (b.rare_drops ?? []).map((d) => d.item)),
    ...Object.values(trials).flatMap((dungeon) => (dungeon.rare_drops ?? []).map((d) => d.item)),
    ...HARDCODED_INVENTORY_IDS,
  ];
  for (const key of craftedAndGathered) if (!isHidden(key)) universe.add(key);
  const seen = new Set<string>(
    [...((ps.raw.flags.seen_item_keys as string[] | undefined) ?? []), ...Object.keys(ps.raw.inventory)].filter(
      (k) => !isHidden(k),
    ),
  );
  for (const k of seen) universe.add(k);
  // Elder Isle pets are listed in enemy drop tables, but they're tracked under Pets.
  for (const k of Object.keys(pets)) universe.delete(k);
  universe.delete('coins');
  const owned = [...universe].filter((k) => seen.has(k));
  return {
    id: 'inventory',
    label: 'Inventory',
    points: owned.length,
    max: universe.size,
    info: 'Built from game data and your own save - not an official item list, and not fully accurate.',
    hasDrilldown: true,
    items: [...universe]
      .map((k) => ({ id: k, label: INVENTORY_LABEL_OVERRIDES[k] ?? humanize(k), done: seen.has(k) }))
      .sort((a, b) => a.label.localeCompare(b.label)),
  };
}

async function computeHeirloomTools(ps: PlayerState): Promise<ProgressCategory> {
  const equipment = await getEquipment();
  const seen = new Set((ps.raw.flags.seen_item_keys as string[] | undefined) ?? []);
  const heirloomXp = (ps.raw.flags.heirloom_xp ?? {}) as Record<string, number>;
  const heirlooms = Object.entries(equipment).filter(([, eq]) => !!eq.heirloom_skill);

  const items: ProgressItem[] = [];
  let points = 0;
  for (const [key, eq] of heirlooms) {
    const owned = seen.has(key);
    const level = levelForXp(heirloomXp[key] ?? 0);
    const maxed = (heirloomXp[key] ?? 0) >= MAX_ITEM_LEVEL_XP;
    points += (owned ? 1 : 0) + (maxed ? 1 : 0);
    items.push({
      id: key,
      label: eq.display_name ?? humanize(key),
      done: owned && maxed,
      detail: owned ? 'Obtained' : 'Not obtained',
      current: owned ? level : 0,
      cap: 99,
    });
  }

  return {
    id: 'heirloom-tools',
    label: 'Heirloom Tools',
    points,
    max: heirlooms.length * 2,
    hasDrilldown: true,
    items,
  };
}

function computeInfinityTower(ps: PlayerState): ProgressCategory {
  const best = Number(ps.raw.flags.tower_best_floor ?? 0);
  const CAP = 250;
  return {
    id: 'infinity-tower',
    label: 'Infinity Tower',
    points: Math.min(best, CAP),
    max: CAP,
    hasDrilldown: false,
    items: [],
  };
}

export const CATEGORY_IDS = [
  'quests',
  'guilds',
  'bosses',
  'armoury',
  'levels',
  'pets',
  'titles',
  'seasonal-events',
  'builders-workshop',
  'grand-monument',
  'expeditions',
  'achievements',
  'bestiary',
  'infinity-tower',
  'inventory',
  'heirloom-tools',
  'hats',
  'trials',
] as const;

export const PROGRESS_SECTIONS: { label: string; categoryIds: (typeof CATEGORY_IDS)[number][] }[] = [
  { label: 'Skilling', categoryIds: ['levels', 'guilds'] },
  { label: 'Combat', categoryIds: ['bosses', 'bestiary', 'infinity-tower'] },
  { label: 'Collection', categoryIds: ['armoury', 'inventory', 'pets', 'hats', 'heirloom-tools', 'expeditions'] },
  { label: 'Awards', categoryIds: ['quests', 'achievements', 'titles'] },
  { label: 'Others', categoryIds: ['builders-workshop', 'grand-monument', 'trials', 'seasonal-events'] },
];

export async function computeAllCategories(ps: PlayerState): Promise<ProgressCategory[]> {
  const [quests, pets] = await Promise.all([getQuests(), getPets()]);
  const totalQuests = Object.keys(quests).length;
  // Save rows also include guild quests; the game only counts ones in quests.json.
  const questsCompleted = ps.raw.questProgress.filter((q) => q.completed && q.questId in quests).length;
  const seasonal = await getSeasonalIds();
  const includeSeasonal = getIncludeSeasonalEvents();
  const trialsIds = await excludedTrialsIds();
  const countedPetIds = new Set(
    Object.keys(pets).filter((id) => (includeSeasonal || !seasonal.pets.has(id)) && !trialsIds?.pets.has(id)),
  );

  const results = await Promise.all([
    computeQuests(ps),
    computeGuilds(ps),
    computeBosses(ps),
    computeArmoury(ps),
    computeLevelsAndPrestige(ps),
    computePets(ps),
    computeTitles(ps),
    computeSeasonalEvents(ps),
    computeBuilderWorkshop(ps),
    Promise.resolve(computeGrandMonument(ps)),
    Promise.resolve(computeExpeditions(ps)),
    computeAchievements(ps, questsCompleted, totalQuests, countedPetIds),
    computeBestiary(ps),
    Promise.resolve(computeInfinityTower(ps)),
    computeInventory(ps),
    computeHeirloomTools(ps),
    computeHats(ps),
    computeTrials(ps),
  ]);
  for (const c of results) for (const i of c.items) if (isSeasonalItem(seasonal, c.id, i.id)) i.seasonal = true;
  return results.filter(
    (c) =>
      (includeSeasonal || c.id !== 'seasonal-events') &&
      (includeHats.get() || c.id !== 'hats') &&
      (includeTrials.get() || c.id !== 'trials'),
  );
}

export async function computeCategory(id: string, ps: PlayerState): Promise<ProgressCategory | undefined> {
  // Still open from a direct link when switched off, instead of loading forever.
  if (id === 'hats' && !includeHats.get()) return computeHats(ps);
  if (id === 'trials' && !includeTrials.get()) return computeTrials(ps);
  const all = await computeAllCategories(ps);
  return all.find((c) => c.id === id);
}

export function rollUp(categories: ProgressCategory[]): number {
  if (categories.length === 0) return 0;
  return categories.reduce((sum, c) => sum + pct(c.points, c.max), 0) / categories.length;
}
