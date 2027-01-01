import type { PlayerState } from '@/lib/save-source';
import { SKILL_IDS } from '@/lib/game/skills';
import { activeNodesForSkill } from '@/lib/bonuses/prestige';
import { getPrestigePaths, getBuildings, getPets } from './game-data';
import { maxAscension } from '@/lib/bonuses/pets';
import type { ProgressCategory } from './types';
import { levelForXp } from '@/lib/utils/xp-table';
import { warnOnDrift } from '@/lib/utils/warn-on-drift';
import { parseEnchantments, parseHardMode } from '@/lib/save-source';
import { enchantStrengthMult, isPerfect } from '@/lib/game/enchanting';
import { includeTrials } from '@/lib/app/preferences';
import { AWAKENED_BOSS_IDS, MAX_TEMPER_TIER, TRIALS_RUNG_COUNT } from '@/lib/game/hard-mode';

/** Achievement display names, copied from the game's strings.xml (achievement_<id>_name). */
const ACHIEVEMENT_NAMES: Record<string, string> = {
  total_50: 'Adventurer',
  total_100: 'Journeyman',
  total_250: 'Seasoned',
  total_500: 'Veteran',
  total_750: 'Master',
  total_1000: 'Legend',
  total_1500: 'Champion',
  skill_99: 'First Mastery',
  all_99: 'Completionist',
  combat_10: 'Fighter',
  combat_30: 'Warrior',
  combat_50: 'Champion',
  combat_75: 'Elite',
  combat_99: 'Hero',
  combat_113: 'Max Combat',
  quest_1: 'Quester',
  quest_5: 'Dedicated',
  quest_25: 'Quest Hound',
  quest_50: 'Quest Master',
  quest_all: 'Quest Champion',
  pet_first: 'Animal Friend',
  pet_all: 'Menagerie',
  prestige_first: 'First Reset',
  prestige_node_first: 'Branching Out',
  prestige_path_complete: 'End of the Line',
  prestige_tree_one: 'Mastered',
  prestige_all_1: 'Clean Slate',
  prestige_all_3: 'True Prestige',
  town_first_upgrade: 'First Renovation',
  town_all_tier1: 'Town Improver',
  town_one_maxed: 'Master Builder',
  town_all_maxed: 'Town of Legend',
  tower_first_floor: 'First Step',
  tower_floor_10: 'Tower Initiate',
  tower_floor_50: 'Climbing Higher',
  tower_floor_100: 'Century Climber',
  tower_floor_250: 'Void Conqueror',
  tower_all_milestones: 'Tower Legend',
  arena_first_win: 'First Victory',
  arena_evolution: 'Something Is Happening',
  arena_pet_99: 'Best Friends',
  arena_all_badges: 'Arena Champion',
  arena_ultimate: 'The First Beast',
  arena_ascend: 'Seeing Double',
  arena_ascend_max: 'Peak Form',
  siege_first: 'Hold the Line',
  siege_steady: 'Not a Scratch',
  siege_warlord: 'Warlord’s End',
  siege_threat_25: 'Unbroken',
  siege_threat_50: 'The Last Bastion',
  siege_guardian: 'Guardian of the Realm',
  enchant_first: 'Spark of Magic',
  enchant_perfect: 'Flawless',
  enchant_full_armor: 'Woven in Light',
  enchant_legendary: 'Legend in Ink',
  enchant_second_line: 'Twice Blessed',
  enchant_99: 'Grand Enchanter',
  trials_first_mark: 'First Mark',
  trials_unbroken: 'Unbroken',
  trials_tempered: 'Tempered Steel',
  trials_forged_anew: 'Forged Anew',
  trials_awakened: 'Awakened',
  trials_awakened_godslayer: 'Awakened Godslayer',
  trials_voidbreaker: 'Voidbreaker',
  trials_set_in_stone: 'Set in Stone',
};

// Pet Arena trainer count, from the game's assets/data/pet_arena.json (game 2.5.0, a89b4ba).
const ARENA_TRAINER_COUNT = 8;

/** AchievementRules.TRIALS_FULL_SET: 8 armour slots plus the 4 weapon slots. */
const TRIALS_FULL_SET = 12;

/**
 * Hidden achievements (game 2.5.0, a89b4ba): ids from repository/HiddenAchievements.kt, names and
 * descriptions from strings.xml (achievement_hidden_<id>_name / _desc). The game stores unlocks in
 * `flags.hidden_achievements` (id -> unlock time) and never counts them toward completion.
 * Since 2.3.6 it also saves regular achievement ids there once earned, so they stay unlocked.
 */
export const HIDDEN_ACHIEVEMENTS = [
  { id: 'cursed', name: 'Cursed', desc: 'Reach 1/1 Dwarven odds on your daily quests' },
  {
    id: 'divine_denied',
    name: 'Divine Intervention Denied',
    desc: 'Miss the weekly Divine roll until a drop is guaranteed',
  },
  { id: 'pet_hater', name: 'Pet Hater', desc: 'Go 100 sessions in one skill without its pet dropping' },
  { id: 'bone_dry', name: 'Bone Dry', desc: 'Win 500 fights in a row against one boss without its pet dropping' },
  {
    id: 'void_stares_back',
    name: 'Void Stares Back',
    desc: 'Defeat the Void Sovereign 1,000 times without its pet dropping',
  },
  {
    id: 'green_thumb_of_fate',
    name: 'Green Thumb of Fate',
    desc: 'Harvest 3,000 times without the farming pet dropping',
  },
  { id: 'deja_vu', name: 'Deja Vu', desc: 'Have the same skilling or farming pet drop twice within 10 rolls' },
  { id: 'back_to_back', name: 'Back to Back', desc: 'Have a raid pet drop within 10 kills of its last drop' },
  {
    id: 'twice_blessed',
    name: 'Twice Blessed',
    desc: 'Get a Dwarven or Divine drop on the first daily quest after a drop',
  },
  { id: 'exterminator', name: 'Exterminator', desc: 'Kill 250,000 of a single enemy type' },
  { id: 'regular', name: 'Regular', desc: 'Clear the same dungeon 5,000 times' },
  { id: 'sky_500', name: 'Sky Is Not the Limit', desc: 'Reach floor 500 in the Infinite Tower' },
  { id: 'sky_1000', name: 'Sky Is Not the Limit II', desc: 'Reach floor 1,000 in the Infinite Tower' },
  { id: 'seen_it_all', name: 'Seen It All', desc: 'Discover every piece in the Armory' },
  { id: 'title_collector', name: 'Title Collector', desc: 'Unlock every title' },
  { id: 'veteran', name: 'Committed', desc: 'Play the same character for 365 days' },
  { id: 'ossuary', name: 'Ossuary', desc: 'Bury 1,000,000 bones' },
  { id: 'hoarder', name: 'Hoarder', desc: 'Hold 1,000,000 of a single item' },
  { id: 'scrooge', name: 'Scrooge', desc: 'Hold 1,000,000,000 coins at once' },
  {
    id: 'naked_and_afraid',
    name: 'Naked and Afraid',
    desc: 'Survive a full session in a level 60+ dungeon with nothing equipped',
  },
  { id: 'bronze_age', name: 'Bronze Age', desc: 'Defeat Kur’zul wearing only bronze gear, with no mercenaries' },
  { id: 'iron_will', name: 'Iron Will', desc: 'Finish the main story on an ironman' },
  { id: 'professional_corpse', name: 'Professional Corpse', desc: 'Die 100 times in combat' },
  { id: 'speedrun_any', name: 'Speedrun Any%', desc: 'Die in the first minute of a fight' },
  { id: 'buyers_remorse', name: 'Buyer’s Remorse', desc: 'Sell a Dwarven or Divine piece to the shop' },
  { id: 'indecisive', name: 'Indecisive', desc: 'Respec your prestige nodes 25 times' },
  { id: 'junk_dealer', name: 'Junk Dealer', desc: 'Bulk-sell 1,000,000 items' },
  { id: 'festival_goer', name: 'Festival Goer', desc: 'Earn a banner from every seasonal event' },
  { id: 'devoted', name: 'Devoted', desc: 'Claim every daily quest for 90 days in a row' },
  { id: 'elder_obsession', name: 'Elder Obsession', desc: 'Own every Elder Isle pet' },
  {
    id: 'poetic_justice',
    name: 'Poetic Justice',
    desc: 'Defeat an Awakened boss while wearing the item its Core awakens',
  },
  { id: 'by_a_thread', name: 'By a Thread', desc: 'Win an Awakened fight with less than 5% of your HP left' },
  {
    id: 'untouchable',
    name: 'Untouchable',
    desc: 'Clear the Hard Bandit Camp losing 120 items or fewer to Cutpurse',
  },
  {
    id: 'rest_in_pieces',
    name: 'Rest in Pieces',
    desc: 'Clear the Hard Undead Crypt without letting any enemy rise again',
  },
  { id: 'iron_stomach', name: 'Iron Stomach', desc: 'Clear a Hard rung eating 225 food or fewer' },
];
/** Under "Hard Mode (Trials)" in HiddenAchievements.kt. */
const TRIALS_HIDDEN_IDS = new Set(['poetic_justice', 'by_a_thread', 'untouchable', 'rest_in_pieces', 'iron_stomach']);
const HIDDEN_ACHIEVEMENT_IDS = HIDDEN_ACHIEVEMENTS.map((a) => a.id);

export async function computeAchievements(
  playerState: PlayerState,
  questsCompleted: number,
  totalQuests: number,
  /** Pets that count towards Menagerie - excludes seasonal pets when they're toggled off. */
  countedPetIds: Set<string>,
): Promise<ProgressCategory> {
  const { raw, totalLevel, combatLevel } = playerState;
  const levels = raw.skillLevels;
  const prestige = (raw.flags.skill_prestige ?? {}) as Record<string, number>;
  const petsOwned = raw.pets.length;
  const countedPetsOwned = raw.pets.filter((p) => countedPetIds.has(p.id)).length;
  const townTiers = (raw.flags.town_building_tiers ?? {}) as Record<string, number>;
  const towerBestFloor = Number(raw.flags.tower_best_floor ?? 0);
  const towerMilestones = (raw.flags.tower_milestones as unknown[] | undefined) ?? [];
  const prestigeNodes = (raw.flags.prestige_nodes ?? {}) as Record<string, string[]>;
  const anyNodeOwned = Object.values(prestigeNodes).some((v) => v.length > 0);
  // The siege defenses are optional, so only the town's own buildings count (AchievementsViewModel).
  const buildings = Object.values(await getBuildings()).filter((b) => b.category !== 'defense');
  const arenaWins = Number(raw.flags.pet_arena_wins ?? 0);
  const arenaBadges = ((raw.flags.pet_badges as string[] | undefined) ?? []).length;
  const arenaUltimateWins = Number(raw.flags.pet_ultimate_wins ?? 0);
  const bestPetLevel = Math.max(0, ...raw.pets.map((p) => levelForXp(p.xp ?? 0)));
  const petData = await getPets();
  // Town Sieges (2.2.0+), flag keys from PlayerModels.kt (not yet confirmed against a real save).
  const siegeWins = Number(raw.flags.siege_wins ?? 0);
  const siegeSteadyHolds = Number(raw.flags.siege_steady_holds ?? 0);
  const siegeWarlordsSlain = Number(raw.flags.siege_warlords_slain ?? 0);
  const siegeBestThreat = Number(raw.flags.siege_best_threat ?? 0);
  const siegeGuardianEarned = raw.flags.siege_guardian_earned === true;
  const anyAscended = raw.pets.some((p) => (p.ascension ?? 0) > 0);
  // AchievementsViewModel arena_ascend_max: a pet that could ascend, at its max (single-source pets never count).
  const anyFullyAscended = raw.pets.some((p) => {
    const max = petData[p.id] ? maxAscension(petData[p.id]) : 0;
    return max > 0 && (p.ascension ?? 0) >= max;
  });
  const savedUnlocked = Object.keys((raw.flags.hidden_achievements ?? {}) as Record<string, number>);
  // AchievementRules.kt (2.3.8): enchant lines live in flags.enchantments, keyed by item.
  const enchantments = parseEnchantments(raw.flags.enchantments);
  const enchantLines = Object.values(enchantments).flat();
  const enchantedItems = Object.values(enchantments).filter((lines) => lines.length > 0).length;
  const enchantedArmor = ['head', 'body', 'legs', 'boots'].filter((slot) => {
    const item = raw.equipped[slot];
    return !!item && (enchantments[item]?.length ?? 0) > 0;
  }).length;
  const enchantingLevel = levels.enchanting ?? 1;
  const hard = parseHardMode(raw.featureState);
  const fullyTempered = Object.values(hard.tempers).filter((tier) => tier >= MAX_TEMPER_TIER).length;
  const socketed = Object.keys(hard.sockets).length;
  const enemyKills = (raw.flags.enemy_kills ?? {}) as Record<string, number>;
  const awakenedDefeated = AWAKENED_BOSS_IDS.filter((id) => (enemyKills[id] ?? 0) > 0).length;

  const bestSkillLevel = Math.max(0, ...SKILL_IDS.map((s) => levels[s] ?? 1));
  const skillsAt99 = SKILL_IDS.filter((s) => (levels[s] ?? 1) >= 99).length;
  const skillsPrestigedOnce = SKILL_IDS.filter((s) => (prestige[s] ?? 0) >= 1).length;
  const skillsPrestiged3x = SKILL_IDS.filter((s) => (prestige[s] ?? 0) >= 3).length;
  const nodesOwned = Object.values(prestigeNodes).reduce((sum, v) => sum + v.length, 0);
  const townsUpgraded = buildings.filter((b) => (townTiers[b.key] ?? 0) >= 1).length;
  const townsMaxed = buildings.filter((b) => (townTiers[b.key] ?? 0) >= b.tiers.length).length;

  const prestigeTrees = await getPrestigePaths();
  const enchantMult = enchantStrengthMult(
    playerState,
    prestigeTrees.find((t) => t.skill === 'enchanting'),
  );
  const isEligiblePath = (pathKey: string) => !pathKey.startsWith('race_') || pathKey === `race_${playerState.race}`;
  const treeProgress = prestigeTrees.map((tree) => {
    const owned = activeNodesForSkill(playerState, tree);
    const ownedByPath = new Map<string, number>();
    for (const { pathKey } of owned) ownedByPath.set(pathKey, (ownedByPath.get(pathKey) ?? 0) + 1);
    const eligiblePaths = tree.paths.filter((p) => isEligiblePath(p.key) && p.nodes.length > 0);
    // The game ignores the auto (xp) path here: it fills in from prestiges, it isn't a chosen path.
    const pathsCompleted = eligiblePaths.filter(
      (p) => !p.auto && (ownedByPath.get(p.key) ?? 0) >= p.nodes.length,
    ).length;
    const totalNodes = eligiblePaths.reduce((sum, p) => sum + p.nodes.length, 0);
    const ownedNodes = eligiblePaths.reduce((sum, p) => sum + (ownedByPath.get(p.key) ?? 0), 0);
    return {
      skill: tree.skill,
      pathsCompleted,
      totalNodes,
      ownedNodes,
      treeMaxed: totalNodes > 0 && ownedNodes >= totalNodes,
    };
  });
  const pathsCompletedTotal = treeProgress.reduce((sum, t) => sum + t.pathsCompleted, 0);
  const treesMaxed = treeProgress.filter((t) => t.treeMaxed).length;

  const allAchievements: { id: string; label: string; done: boolean; detail?: string }[] = [
    { id: 'total_50', label: 'Reach total level 50', done: (totalLevel ?? 0) >= 50, detail: `${totalLevel ?? 0} / 50` },
    {
      id: 'total_100',
      label: 'Reach total level 100',
      done: (totalLevel ?? 0) >= 100,
      detail: `${totalLevel ?? 0} / 100`,
    },
    {
      id: 'total_250',
      label: 'Reach total level 250',
      done: (totalLevel ?? 0) >= 250,
      detail: `${totalLevel ?? 0} / 250`,
    },
    {
      id: 'total_500',
      label: 'Reach total level 500',
      done: (totalLevel ?? 0) >= 500,
      detail: `${totalLevel ?? 0} / 500`,
    },
    {
      id: 'total_750',
      label: 'Reach total level 750',
      done: (totalLevel ?? 0) >= 750,
      detail: `${totalLevel ?? 0} / 750`,
    },
    {
      id: 'total_1000',
      label: 'Reach total level 1000',
      done: (totalLevel ?? 0) >= 1000,
      detail: `${totalLevel ?? 0} / 1000`,
    },
    {
      id: 'total_1500',
      label: 'Reach total level 1500',
      done: (totalLevel ?? 0) >= 1500,
      detail: `${totalLevel ?? 0} / 1500`,
    },
    {
      id: 'skill_99',
      label: 'Reach level 99 in a skill',
      done: bestSkillLevel >= 99 || Object.values(prestige).some((p) => p >= 1),
      detail: `${bestSkillLevel} / 99`,
    },
    {
      id: 'all_99',
      label: 'Reach level 99 in every skill',
      done: skillsAt99 >= SKILL_IDS.length,
      detail: `${skillsAt99} / ${SKILL_IDS.length}`,
    },
    {
      id: 'combat_10',
      label: 'Reach combat level 10',
      done: (combatLevel ?? 0) >= 10,
      detail: `${combatLevel ?? 0} / 10`,
    },
    {
      id: 'combat_30',
      label: 'Reach combat level 30',
      done: (combatLevel ?? 0) >= 30,
      detail: `${combatLevel ?? 0} / 30`,
    },
    {
      id: 'combat_50',
      label: 'Reach combat level 50',
      done: (combatLevel ?? 0) >= 50,
      detail: `${combatLevel ?? 0} / 50`,
    },
    {
      id: 'combat_75',
      label: 'Reach combat level 75',
      done: (combatLevel ?? 0) >= 75,
      detail: `${combatLevel ?? 0} / 75`,
    },
    {
      id: 'combat_99',
      label: 'Reach combat level 99',
      done: (combatLevel ?? 0) >= 99,
      detail: `${combatLevel ?? 0} / 99`,
    },
    {
      id: 'combat_113',
      label: 'Reach combat level 113',
      done: (combatLevel ?? 0) >= 113,
      detail: `${combatLevel ?? 0} / 113`,
    },
    { id: 'quest_1', label: 'Complete 1 quest', done: questsCompleted >= 1, detail: `${questsCompleted} / 1` },
    { id: 'quest_5', label: 'Complete 5 quests', done: questsCompleted >= 5, detail: `${questsCompleted} / 5` },
    { id: 'quest_25', label: 'Complete 25 quests', done: questsCompleted >= 25, detail: `${questsCompleted} / 25` },
    { id: 'quest_50', label: 'Complete 50 quests', done: questsCompleted >= 50, detail: `${questsCompleted} / 50` },
    {
      id: 'quest_all',
      label: 'Complete every quest',
      done: questsCompleted >= totalQuests,
      detail: `${questsCompleted} / ${totalQuests}`,
    },
    { id: 'pet_first', label: 'Obtain your first pet', done: petsOwned > 0, detail: `${petsOwned} / 1` },
    {
      id: 'pet_all',
      label: 'Obtain every pet',
      done: countedPetsOwned >= countedPetIds.size,
      detail: `${countedPetsOwned} / ${countedPetIds.size}`,
    },
    {
      id: 'prestige_first',
      label: 'Prestige a skill for the first time',
      done: skillsPrestigedOnce >= 1,
      detail: `${skillsPrestigedOnce} skill(s) prestiged`,
    },
    {
      id: 'prestige_node_first',
      label: 'Purchase your first prestige node',
      done: anyNodeOwned,
      detail: `${nodesOwned} node(s) purchased`,
    },
    {
      id: 'prestige_path_complete',
      label: 'Complete a prestige path',
      done: pathsCompletedTotal >= 1,
      detail: `${pathsCompletedTotal} path(s) completed`,
    },
    {
      id: 'prestige_all_1',
      label: 'Prestige every skill at least once',
      done: skillsPrestigedOnce >= SKILL_IDS.length,
      detail: `${skillsPrestigedOnce} / ${SKILL_IDS.length}`,
    },
    {
      id: 'prestige_tree_one',
      label: 'Max a skill’s prestige tree',
      done: treesMaxed >= 1,
      detail: `${treesMaxed} / ${SKILL_IDS.length} tree(s) maxed`,
    },
    {
      id: 'prestige_all_3',
      label: 'Prestige every skill 3 times',
      done: skillsPrestiged3x >= SKILL_IDS.length,
      detail: `${skillsPrestiged3x} / ${SKILL_IDS.length}`,
    },
    {
      id: 'town_first_upgrade',
      label: 'Upgrade a town building',
      done: townsUpgraded >= 1,
      detail: `${townsUpgraded} building(s) upgraded`,
    },
    {
      id: 'town_all_tier1',
      label: 'Upgrade every town building at least once',
      done: townsUpgraded >= buildings.length,
      detail: `${townsUpgraded} / ${buildings.length}`,
    },
    {
      id: 'town_one_maxed',
      label: 'Max a town building',
      done: townsMaxed >= 1,
      detail: `${townsMaxed} building(s) maxed`,
    },
    {
      id: 'town_all_maxed',
      label: 'Max every town building',
      done: townsMaxed >= buildings.length,
      detail: `${townsMaxed} / ${buildings.length}`,
    },
    {
      id: 'tower_first_floor',
      label: 'Reach Infinity Tower floor 1',
      done: towerBestFloor >= 1,
      detail: `${towerBestFloor} / 1`,
    },
    {
      id: 'tower_floor_10',
      label: 'Reach Infinity Tower floor 10',
      done: towerBestFloor >= 10,
      detail: `${towerBestFloor} / 10`,
    },
    {
      id: 'tower_floor_50',
      label: 'Reach Infinity Tower floor 50',
      done: towerBestFloor >= 50,
      detail: `${towerBestFloor} / 50`,
    },
    {
      id: 'tower_floor_100',
      label: 'Reach Infinity Tower floor 100',
      done: towerBestFloor >= 100,
      detail: `${towerBestFloor} / 100`,
    },
    {
      id: 'tower_floor_250',
      label: 'Reach Infinity Tower floor 250',
      done: towerBestFloor >= 250,
      detail: `${towerBestFloor} / 250`,
    },
    {
      id: 'tower_all_milestones',
      label: 'Claim every Infinity Tower milestone',
      done: towerMilestones.length >= 25,
      detail: `${towerMilestones.length} / 25`,
    },
    {
      id: 'arena_first_win',
      label: 'Win your first Pet Arena battle',
      done: arenaWins >= 1,
      detail: `${arenaWins} / 1`,
    },
    {
      id: 'arena_evolution',
      label: 'Evolve a pet by reaching level 30',
      done: bestPetLevel >= 30,
      detail: `Best pet level ${bestPetLevel} / 30`,
    },
    {
      id: 'arena_pet_99',
      label: 'Train a pet to level 99',
      done: bestPetLevel >= 99,
      detail: `Best pet level ${bestPetLevel} / 99`,
    },
    {
      id: 'arena_all_badges',
      label: 'Earn all 8 Pet Arena badges',
      done: arenaBadges >= ARENA_TRAINER_COUNT,
      detail: `${arenaBadges} / ${ARENA_TRAINER_COUNT}`,
    },
    {
      id: 'arena_ultimate',
      label: 'Defeat Aetherion in the Ultimate Challenge',
      done: arenaUltimateWins > 0,
      detail: `${arenaUltimateWins} / 1`,
    },
    {
      id: 'arena_ascend',
      label: 'Ascend a pet with a duplicate drop',
      done: anyAscended,
    },
    {
      id: 'arena_ascend_max',
      label: 'Fully ascend a pet to Legendary strength',
      done: anyFullyAscended,
    },
    {
      id: 'siege_first',
      label: 'Hold the town walls in a siege',
      done: siegeWins >= 1,
      detail: `${siegeWins} / 1`,
    },
    {
      id: 'siege_steady',
      label: 'Hold a siege with the wall at half its HP or more',
      done: siegeSteadyHolds >= 1,
      detail: `${siegeSteadyHolds} / 1`,
    },
    {
      id: 'siege_warlord',
      label: 'Slay a warlord leading a siege',
      done: siegeWarlordsSlain >= 1,
      detail: `${siegeWarlordsSlain} / 1`,
    },
    {
      id: 'siege_threat_25',
      label: 'Hold the walls against a threat 25 warband',
      done: siegeBestThreat >= 25,
      detail: `${siegeBestThreat} / 25`,
    },
    {
      id: 'siege_threat_50',
      label: 'Hold the walls against a threat 50 warband',
      done: siegeBestThreat >= 50,
      detail: `${siegeBestThreat} / 50`,
    },
    {
      id: 'siege_guardian',
      label: 'Slay the Void Herald and earn the Guardian armor set',
      done: siegeGuardianEarned,
    },
    {
      id: 'enchant_first',
      label: 'Enchant a piece of gear',
      done: enchantLines.length > 0,
      detail: `${enchantedItems} item(s) enchanted`,
    },
    {
      id: 'enchant_perfect',
      label: 'Hold a Perfect enchant',
      // Either grading, like the game: the raw roll, or the value at the top of its Mastery-scaled range.
      done: enchantLines.some((l) => isPerfect(l, enchantMult)),
    },
    {
      id: 'enchant_full_armor',
      label: 'Wear enchanted head, body, legs and boots',
      done: enchantedArmor >= 4,
      detail: `${enchantedArmor} / 4`,
    },
    {
      id: 'enchant_legendary',
      label: 'Hold a Legendary enchant',
      done: enchantLines.some((l) => l.tier === 'legendary'),
    },
    {
      id: 'enchant_second_line',
      label: 'Give an item a second enchant line',
      done: Object.values(enchantments).some((lines) => lines.length >= 2),
    },
    {
      id: 'enchant_99',
      label: 'Reach level 99 Enchanting',
      done: enchantingLevel >= 99 || (prestige.enchanting ?? 0) >= 1,
      detail: `${enchantingLevel} / 99`,
    },
    {
      id: 'trials_first_mark',
      label: 'Earn a Conqueror’s Mark in the Trials',
      done: hard.marks.length >= 1,
      detail: `${hard.marks.length} / 1`,
    },
    {
      id: 'trials_unbroken',
      label: 'Earn all 12 Conqueror’s Marks',
      done: hard.marks.length >= TRIALS_RUNG_COUNT,
      detail: `${hard.marks.length} / ${TRIALS_RUNG_COUNT}`,
    },
    {
      id: 'trials_tempered',
      label: 'Temper a piece of gear to Tempered III',
      done: fullyTempered >= 1,
      detail: `${fullyTempered} / 1`,
    },
    {
      id: 'trials_forged_anew',
      label: 'Have 12 pieces of gear at Tempered III',
      done: fullyTempered >= TRIALS_FULL_SET,
      detail: `${fullyTempered} / ${TRIALS_FULL_SET}`,
    },
    {
      id: 'trials_awakened',
      label: 'Awaken an item with a boss Core',
      done: hard.awakened.length >= 1,
      detail: `${hard.awakened.length} / 1`,
    },
    {
      id: 'trials_awakened_godslayer',
      label: 'Defeat all six Awakened bosses',
      done: awakenedDefeated >= AWAKENED_BOSS_IDS.length,
      detail: `${awakenedDefeated} / ${AWAKENED_BOSS_IDS.length}`,
    },
    {
      id: 'trials_voidbreaker',
      label: 'Defeat the Awakened Void Sovereign',
      done: (enemyKills.awakened_void_sovereign ?? 0) > 0,
      detail: `${enemyKills.awakened_void_sovereign ?? 0} / 1`,
    },
    {
      id: 'trials_set_in_stone',
      label: 'Fill 12 gem sockets',
      done: socketed >= TRIALS_FULL_SET,
      detail: `${socketed} / ${TRIALS_FULL_SET}`,
    },
  ].map((a) => ({ ...a, done: a.done || savedUnlocked.includes(a.id) }));

  const standardIds = allAchievements.map((a) => a.id);
  // The game's own id prefix for everything earned in the Trials.
  const achievements = allAchievements.filter((a) => includeTrials.get() || !a.id.startsWith('trials_'));
  for (const id of savedUnlocked) {
    if (!standardIds.includes(id)) warnOnDrift('hidden achievement', id, HIDDEN_ACHIEVEMENT_IDS);
  }

  return {
    id: 'achievements',
    label: 'Achievements',
    points: achievements.filter((i) => i.done).length,
    max: achievements.length,
    hasDrilldown: true,
    items: [
      ...achievements.map((a) => ({
        id: a.id,
        label: ACHIEVEMENT_NAMES[a.id] ?? a.label,
        done: a.done,
        detail: a.label,
        group: 'standard',
      })),
      // Shown for visibility, excluded from points and max like the game does.
      ...HIDDEN_ACHIEVEMENTS.filter((a) => includeTrials.get() || !TRIALS_HIDDEN_IDS.has(a.id)).map((a) => ({
        id: `hidden_${a.id}`,
        label: a.name,
        done: savedUnlocked.includes(a.id),
        detail: a.desc,
        group: 'hidden',
      })),
    ],
  };
}
