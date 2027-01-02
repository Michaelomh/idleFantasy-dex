import type { ArenaCreature, ArenaTrainer, ArenaUltimate, ArenaZone, PetEntry } from '@/lib/progress/game-data';
import { rollInt, rollRange, type Rng } from './rng';

// Ported from the game's PetBattle.kt (game 2.5.0, a89b4ba). Loot and the replay events are left out.

/** A turn is one 2.4 s tick, as in player combat. */
const SECONDS_PER_TURN = 2.4;
const TURNS_PER_MINUTE = 25;
const TURNS_PER_HOUR = 60 * TURNS_PER_MINUTE;
export const MAX_SQUAD = 3;

const SPECIAL_CHANCE = 0.25;
const CRIT_CHANCE = 1 / 16;
const BURN_TURNS = 3;

const ALPHA_CHANCE = 1 / 20;
const ALPHA_LEVELS_ABOVE = 5;
const ALPHA_STRENGTH = 1.4;
const ALPHA_XP_MULT = 2;
const WILD_STRENGTH = 0.82;
const WILD_LEVEL_SPREAD = 0.08;
const RECOVER_AFTER_WIN = 0.5;
const XP_PER_OPPONENT_LEVEL = 4;
const TRAINER_XP_MULT = 5;

const BEATS: Record<string, string> = { melee: 'ranged', ranged: 'magic', magic: 'melee' };
const RARITY_MULT: Record<string, number> = { uncommon: 1.04, rare: 1.08, epic: 1.14, legendary: 1.2, mythic: 1.3 };
const RARITY_LADDER = ['common', 'uncommon', 'rare', 'epic', 'legendary'];

type BaseStats = { type: string; attack: number; defense: number; hp: number };
export type Fighter = { type: string; level: number; attack: number; defense: number; maxHp: number };
/** A pet as plain data, so it can be posted to a worker. */
export type BattlePet = { id: string; level: number; tier: string; stats: BaseStats };

type Combatant = Fighter & { hp: number; burnTurns: number; burnDamage: number; guard: boolean };
export type FightResult = { won: boolean; seconds: number; xpEach: number; hp: number[] };

/** The tier a pet fights at: its rarity plus ascensions. Pets that only come once start at legendary. */
export function battleRarity(pet: PetEntry, ascension = 0): string {
  const i = RARITY_LADDER.indexOf(pet.rarity ?? '');
  if (i < 0) return pet.rarity ?? 'common';
  if (pet.single_source) return 'legendary';
  return RARITY_LADDER[Math.min(i + Math.max(0, ascension), RARITY_LADDER.length - 1)];
}

/** Pets evolve at 30 and 60. Special moves come with the first evolution. */
export const stage = (level: number) => (level >= 60 ? 3 : level >= 30 ? 2 : 1);
const STAGE_MULT = [1, 1, 1.1, 1.2];

export function fighter({ type, attack, defense, hp }: BaseStats, level: number, strength: number): Fighter {
  const m = strength * STAGE_MULT[stage(level)];
  const stat = (scale: number, base: number) => Math.max(1, Math.round(((scale * base) / 64) * m));
  return {
    type,
    level,
    attack: stat(level + 8, attack),
    defense: stat(level + 8, defense),
    maxHp: stat(level * 2 + 20, hp),
  };
}

export function petFighter(pet: BattlePet, wellFed = 0): Fighter {
  const f = fighter(pet.stats, pet.level, RARITY_MULT[pet.tier] ?? 1);
  const m = 1 + wellFed / 100;
  return { ...f, attack: Math.round(f.attack * m), defense: Math.round(f.defense * m) };
}

const creatureStats = (c: ArenaCreature): BaseStats => ({
  type: c.battle_type,
  attack: c.base_attack,
  defense: c.base_defense,
  hp: c.base_hp,
});

export function typeMult(attacker: string, defender: string): number {
  if (BEATS[attacker] === defender) return 1.25;
  return BEATS[defender] === attacker ? 0.8 : 1;
}

export function hitChance(attacker: Fighter, defender: Fighter): number {
  const def = Math.max(1, defender.defense / typeMult(attacker.type, defender.type));
  const chance = attacker.attack > def ? 1 - def / (2 * attacker.attack) : attacker.attack / (2 * def);
  return Math.min(0.95, Math.max(0.15, chance));
}

export function maxHit(attacker: Fighter, defender: Fighter): number {
  return Math.max(1, Math.trunc((1 + (attacker.attack * 72) / 640) * typeMult(attacker.type, defender.type)));
}

const ready = (f: Fighter, hp = f.maxHp): Combatant => ({ ...f, hp, burnTurns: 0, burnDamage: 0, guard: false });
const isUp = (c: Combatant) => c.hp > 0;
const hpLeft = (team: Combatant[]) => team.map((c) => Math.max(0, c.hp));

/** One swing. Returns whether it landed. [damageMult] is the boss's enrage and area scaling. */
function swing(attacker: Combatant, target: Combatant, rng: Rng, damageMult = 1): boolean {
  if (rng() >= hitChance(attacker, target)) return false;
  const max = maxHit(attacker, target);
  const roll = rng() < CRIT_CHANCE ? Math.trunc((rollRange(rng, Math.trunc(max / 2), max) * 3) / 2) : rollInt(rng, max);
  let damage = Math.trunc(roll * damageMult);
  if (target.guard && damage > 0) {
    damage = Math.trunc(damage / 2);
    target.guard = false;
  }
  target.hp -= damage;
  return true;
}

function burn(side: Combatant[]) {
  for (const c of side) {
    if (!isUp(c) || c.burnTurns <= 0) continue;
    c.burnTurns--;
    c.hp -= c.burnDamage;
  }
}

/** Every standing attacker makes one move on a random standing target. */
function strike(attackers: Combatant[], targets: Combatant[], rng: Rng) {
  for (const a of attackers) {
    if (!isUp(a)) continue;
    const standing = targets.filter(isUp);
    if (standing.length === 0) return;
    const target = standing[rollInt(rng, standing.length - 1)];
    const special = stage(a.level) >= 2 && rng() < SPECIAL_CHANCE;
    let landed = swing(a, target, rng);
    if (special && a.type === 'ranged' && isUp(target)) landed = swing(a, target, rng) || landed;
    if (special && a.type === 'melee') a.guard = true;
    if (special && a.type === 'magic' && landed && isUp(target) && target.burnTurns <= 0) {
      target.burnTurns = BURN_TURNS;
      target.burnDamage = Math.max(1, Math.trunc(maxHit(a, target) / 3));
    }
  }
}

/** Fights until a side is down or the hour runs out, starting at [turn]. Returns the turn it stopped on. */
function battle(team: Combatant[], foes: Combatant[], turn: number, rng: Rng): number {
  while (turn < TURNS_PER_HOUR && team.some(isUp) && foes.some(isUp)) {
    burn(team);
    burn(foes);
    strike(team, foes, rng);
    strike(foes, team, rng);
    turn++;
  }
  return turn;
}

/** PetArenaRepository.fightMs: an early end stops the clock, but one in the last minute runs the full hour. */
function fightSeconds(turns: number): number {
  return (Math.ceil(turns / TURNS_PER_MINUTE) >= 60 ? TURNS_PER_HOUR : turns) * SECONDS_PER_TURN;
}

/** An hour of back-to-back wild battles. [hp] is each pet's HP going in. Won means the squad lasted the hour. */
export function simulateZone(
  team: Fighter[],
  hp: number[],
  zone: ArenaZone,
  creatures: Record<string, ArenaCreature>,
  rng: Rng,
): FightResult {
  const pool = zone.creatures.map((id) => creatureStats(creatures[id]));
  const strength = zone.strength ?? WILD_STRENGTH;
  const teamLevel = Math.trunc(team.reduce((sum, f) => sum + f.level, 0) / team.length);
  const spread = Math.max(2, Math.trunc(teamLevel * WILD_LEVEL_SPREAD));
  const wildLevel = () =>
    Math.min(zone.level_max, Math.max(zone.level_min, teamLevel + rollRange(rng, -spread, spread)));
  const wild = (levelsAbove: number, mult: number) => {
    const level = wildLevel() + levelsAbove;
    return ready(fighter(pool[rollInt(rng, pool.length - 1)], level, mult));
  };

  let squad = team.map((f, i) => ready(f, hp[i]));
  let turn = 0;
  let xpEach = 0;
  while (turn < TURNS_PER_HOUR) {
    const alpha = rng() < ALPHA_CHANCE;
    const foes = alpha
      ? [wild(ALPHA_LEVELS_ABOVE, strength * ALPHA_STRENGTH)]
      : Array.from({ length: rollRange(rng, 1, MAX_SQUAD) }, () => wild(0, strength));
    turn = battle(squad, foes, turn, rng);
    if (!squad.some(isUp)) return { won: false, seconds: fightSeconds(turn), xpEach, hp: hpLeft(squad) };
    if (foes.some(isUp)) break;
    const levels = foes.reduce((sum, f) => sum + f.level, 0);
    xpEach += Math.trunc((XP_PER_OPPONENT_LEVEL * levels * (alpha ? ALPHA_XP_MULT : 1)) / team.length);
    squad = squad.map((c, i) =>
      ready(team[i], Math.min(c.maxHp, Math.max(0, c.hp) + Math.trunc(c.maxHp * RECOVER_AFTER_WIN))),
    );
    turn++;
  }
  return { won: true, seconds: fightSeconds(TURNS_PER_HOUR), xpEach, hp: hpLeft(squad) };
}

export function simulateTrainer(
  team: Fighter[],
  hp: number[],
  trainer: ArenaTrainer,
  creatures: Record<string, ArenaCreature>,
  rng: Rng,
): FightResult {
  const squad = team.map((f, i) => ready(f, hp[i]));
  const foes = trainer.team.map((id) => ready(fighter(creatureStats(creatures[id]), trainer.level, 1)));
  const turns = battle(squad, foes, 0, rng);
  const won = squad.some(isUp) && !foes.some(isUp);
  const levels = trainer.level * foes.length;
  return {
    won,
    seconds: fightSeconds(turns),
    xpEach: won ? Math.trunc((XP_PER_OPPONENT_LEVEL * TRAINER_XP_MULT * levels) / team.length) : 0,
    hp: hpLeft(squad),
  };
}

/** The Ultimate Challenge against Aetherion, with the team at full HP. */
export function simulateUltimate(
  team: Fighter[],
  boss: ArenaUltimate,
  rng: Rng,
): { won: boolean; seconds: number; bossHp: number } {
  const squad = team.map((f) => ready(f));
  const foe = ready({
    type: boss.phases[0],
    level: boss.level,
    attack: boss.attack,
    defense: boss.defense,
    maxHp: boss.max_hp,
  });
  let turn = 0;
  while (turn < TURNS_PER_HOUR && squad.some(isUp) && isUp(foe)) {
    if (turn > 0 && turn % boss.phase_turns === 0) {
      foe.type = boss.phases[(turn / boss.phase_turns) % boss.phases.length];
    }
    const rage = turn >= boss.enrage_turn ? boss.enrage_multiplier : 1;
    burn(squad);
    burn([foe]);
    strike(squad, [foe], rng);
    if (isUp(foe)) {
      for (let i = 0; i < boss.attacks_per_turn; i++) {
        const standing = squad.filter(isUp);
        if (standing.length) swing(foe, standing[rollInt(rng, standing.length - 1)], rng, rage);
      }
      if (turn > 0 && turn % boss.area_every === 0) {
        for (const pet of squad.filter(isUp)) swing(foe, pet, rng, rage * boss.area_factor);
      }
    }
    turn++;
  }
  return { won: squad.some(isUp) && !isUp(foe), seconds: fightSeconds(turn), bossHp: Math.max(0, foe.hp) };
}
