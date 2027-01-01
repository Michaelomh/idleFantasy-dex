import type { PlayerState } from '@/lib/save-source/types';
import type { PetEntry } from '@/lib/progress/game-data';
import { levelForXp } from '@/lib/utils/xp-table';

// Pet boost rules hand-copied from the game's PetBattle.kt / PlayerRepository.kt (game 2.2.2, 5d13636).
// Elder Isle sessions skip every pet boost; that's handled in src/lib/calculator/elder-isle.ts.

/** The one pet whose boost ironmen keep (PetBattle.AETHER_PET). */
const AETHER_PET_ID = 'aether_hatchling';

/** PetBattle.boostPercent: the base at level 1, double at 99, rounded down. */
export function scaledPetBoost(base: number, xp = 0): number {
  return base <= 0 ? base : Math.floor((base * (97 + levelForXp(xp))) / 98);
}

/** PetBattle.boostingPets: ironmen only keep the Aether Hatchling's boost. */
export function boostingPets(playerState: PlayerState) {
  return playerState.ironman ? playerState.raw.pets.filter((p) => p.id === AETHER_PET_ID) : playerState.raw.pets;
}

export function petXpPctForSkill(playerState: PlayerState, skillId: string, pets: Record<string, PetEntry>): number {
  return boostingPets(playerState).reduce((total, owned) => {
    const pet = pets[owned.id];
    if (!pet || pet.effect_type !== 'xp_boost' || !pet.boost_percent) return total;
    const applies = pet.boosted_skill === 'all' || pet.boosted_skill === skillId;
    return applies ? total + scaledPetBoost(pet.boost_percent, owned.xp) : total;
  }, 0);
}

/** PlayerRepository.gooseCoinMultiplier, as a percent: scales every collected coin. Not for ironmen. */
export function goldenGooseCoinPct(playerState: PlayerState, pets: Record<string, PetEntry>): number {
  if (playerState.ironman) return 0;
  const goose = playerState.raw.pets.find((p) => p.id === 'golden_goose');
  return goose ? scaledPetBoost(goose.boostPercent ?? pets.golden_goose?.boost_percent ?? 0, goose.xp) : 0;
}

/** SkillSimulator.MAX_FLOOR_REDUCTION_MIN: up to 10 from the Agility prestige floor, 2 from Nullwing (game 2.5.0). */
export const MAX_FLOOR_REDUCTION_MIN = 12;

/** Minutes Nullwing takes off the level-99 session floor: 1, growing to 2 at pet level 99. Not for ironmen. */
export function nullwingMinutes(playerState: PlayerState): number {
  const pet = playerState.ironman ? undefined : playerState.raw.pets.find((p) => p.id === 'nullwing');
  return pet ? scaledPetBoost(100, pet.xp) / 100 : 0;
}

/** PetBattle.RARITY_LADDER: duplicate drops climb one tier each. Mythic sits above it and never ascends. */
const RARITY_LADDER = ['common', 'uncommon', 'rare', 'epic', 'legendary'];

/** PetBattle.maxAscension: tiers left between the pet's rarity and legendary (0 for single-source pets). */
export function maxAscension(pet: PetEntry): number {
  const i = RARITY_LADDER.indexOf(pet.rarity ?? '');
  return i < 0 || pet.single_source ? 0 : RARITY_LADDER.length - 1 - i;
}
