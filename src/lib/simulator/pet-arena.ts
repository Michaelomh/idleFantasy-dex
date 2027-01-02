import { maxAscension } from '@/lib/bonuses/pets';
import type { ArenaTreat, PetArenaData, PetEntry } from '@/lib/progress/game-data';
import type { PlayerState } from '@/lib/save-source/types';
import { levelForXp } from '@/lib/utils/xp-table';
import {
  battleRarity,
  petFighter,
  simulateTrainer,
  simulateUltimate,
  simulateZone,
  type BattlePet,
  type Fighter,
  type FightResult,
} from './pet-battle';
import { seededRng, type Rng } from './rng';

/** PetBattle.REST_FULL_MS: a knocked-out pet rests back to full HP in this long. */
const FULL_REST_SECONDS = 2 * 3600;
const SEED = 1;

export type OwnedPet = BattlePet & { name: string; ascension: number; maxAscension: number };
export type FightKind = 'zones' | 'trainers';

/** Everything the two pet simulations need, as plain data so it can be posted to a worker. */
export type PetJob =
  | {
      kind: 'ranking';
      arena: PetArenaData;
      squad: BattlePet[];
      treat: ArenaTreat | null;
      badges: number;
      runs: Record<FightKind, number>;
    }
  | { kind: 'ultimate'; arena: PetArenaData; team: BattlePet[]; runs: number };

/** [xpPerHour] is for each pet, [treatsPerHour] for the whole squad. */
export type RankedFight = { id: string; xpPerHour: number; winRate: number; treatsPerHour: number };
export type Ranking = Record<FightKind, RankedFight[]>;
export type UltimateSummary = { winRate: number; seconds: number; bossHp: number };

/** The save's pets, highest level first. */
export function ownedPets(playerState: PlayerState, pets: Record<string, PetEntry>): OwnedPet[] {
  return playerState.raw.pets
    .flatMap(({ id, xp = 0, ascension = 0 }) => {
      const pet = pets[id];
      if (!pet?.battle_type) return [];
      const most = maxAscension(pet);
      return {
        id,
        name: pet.display_name,
        level: levelForXp(xp),
        tier: battleRarity(pet, ascension),
        ascension: Math.min(ascension, most),
        maxAscension: most,
        stats: {
          type: pet.battle_type,
          attack: pet.base_attack ?? 64,
          defense: pet.base_defense ?? 64,
          hp: pet.base_hp ?? 64,
        },
      };
    })
    .sort((a, b) => b.level - a.level || a.name.localeCompare(b.name));
}

/** Badges a fight needs: trainers open one at a time, in order. */
export function badgesNeeded(arena: PetArenaData, kind: FightKind): { id: string; badges: number }[] {
  return kind === 'zones'
    ? arena.zones.map((z) => ({ id: z.id, badges: z.badges_required }))
    : arena.trainers.map((t, i) => ({ id: t.id, badges: i }));
}

/**
 * The same fight over and over. With a treat, hurt pets eat to full between fights and start the next
 * one Well Fed. Without one, wounds carry over, knocked-out pets sit out while they rest, and a squad
 * with nobody standing waits until it's fully rested.
 */
function repeatFight(
  squad: BattlePet[],
  treat: ArenaTreat | null,
  runs: number,
  fight: (team: Fighter[], hp: number[]) => FightResult,
): Omit<RankedFight, 'id'> {
  let health = squad.map(() => 1);
  let seconds = 0;
  let xp = 0;
  let wins = 0;
  let eaten = 0;

  for (let run = 0; run < runs; run++) {
    let wellFed = squad.map(() => 0);
    if (treat) {
      for (const h of health) if (h < 1) eaten += Math.max(1, Math.ceil((1 - h) / treat.heal - 1e-9));
      wellFed = health.map((h) => (h < 1 ? treat.well_fed : 0));
      health = squad.map(() => 1);
    }
    const team = squad.map((pet, i) => petFighter(pet, wellFed[i]));
    let hp = team.map((f, i) => Math.trunc(health[i] * f.maxHp));
    if (!hp.some((v) => v > 0)) {
      seconds += FULL_REST_SECONDS;
      hp = team.map((f) => f.maxHp);
    }
    const inFight = squad.map((_, i) => i).filter((i) => hp[i] > 0);
    const result = fight(
      inFight.map((i) => team[i]),
      inFight.map((i) => hp[i]),
    );
    seconds += result.seconds;
    xp += result.xpEach * inFight.length;
    if (result.won) wins++;
    health = health.map((h) => Math.min(1, h + result.seconds / FULL_REST_SECONDS));
    inFight.forEach((pet, i) => (health[pet] = result.hp[i] / team[pet].maxHp));
  }

  const hours = seconds / 3600;
  return { xpPerHour: xp / squad.length / hours, winRate: wins / runs, treatsPerHour: eaten / hours };
}

/** Every unlocked fight for this squad, most XP per hour first. */
function rankFights({ arena, squad, treat, badges, runs }: Extract<PetJob, { kind: 'ranking' }>): Ranking {
  const rank = (kind: FightKind, fight: (index: number, team: Fighter[], hp: number[], rng: Rng) => FightResult) =>
    badgesNeeded(arena, kind)
      .flatMap((f, index) => {
        if (f.badges > badges) return [];
        const rng = seededRng(SEED);
        return {
          id: f.id,
          ...repeatFight(squad, treat, runs[kind], (team, hp) => fight(index, team, hp, rng)),
        };
      })
      .sort((a, b) => b.xpPerHour - a.xpPerHour);
  return {
    zones: rank('zones', (i, team, hp, rng) => simulateZone(team, hp, arena.zones[i], arena.creatures, rng)),
    trainers: rank('trainers', (i, team, hp, rng) =>
      simulateTrainer(team, hp, arena.trainers[i], arena.creatures, rng),
    ),
  };
}

/** Well Fed doesn't count here: Aetherion cancels it. */
function runUltimate({ arena, team, runs }: Extract<PetJob, { kind: 'ultimate' }>): UltimateSummary {
  const rng = seededRng(SEED);
  const fighters = team.map((pet) => petFighter(pet));
  let wins = 0;
  let seconds = 0;
  let bossHp = 0;
  for (let run = 0; run < runs; run++) {
    const r = simulateUltimate(fighters, arena.ultimate, rng);
    if (r.won) wins++;
    seconds += r.seconds;
    bossHp += r.bossHp;
  }
  return { winRate: wins / runs, seconds: seconds / runs, bossHp: bossHp / runs };
}

export const runPetJob = (job: PetJob): Ranking | UltimateSummary =>
  job.kind === 'ranking' ? rankFights(job) : runUltimate(job);
