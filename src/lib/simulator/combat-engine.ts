// Tick-for-tick port of the game's CombatSimulator.simulateDungeon and simulateBoss
// (tristinbaker/IdleFantasy 2.5.0, a89b4ba). Inputs arrive fully resolved
// (see resolve-inputs.ts): potion, prestige, gear and blessing are already folded into the
// effective levels, exactly as the game's direct "Fight" path passes them in.
import type { BossEntry, DungeonAffix, EnemyEntry } from '@/lib/progress/game-data';
import { rollInt, rollRange, type Rng } from './rng';

export type CombatStyle = 'attack' | 'strength' | 'ranged' | 'magic';
export type MercCombatStyle = 'melee' | 'ranged' | 'magic';

export const BASE_ATTACK_SPEED_SEC = 2.4;
/** Ticks per frame at the base attack speed; also the floor used for death/boss-end timing. */
export const TICKS_PER_FRAME = 25;
export const DUNGEON_FRAMES = 60;
export const FOOD_EAT_CAP = 300;
/** Full raid party (player + 3 mercenaries); raid bosses scale up against smaller parties. */
export const RAID_FULL_PARTY = 4;
/** Warded: a hit under this share of max hit still lets the ward strike back. */
const WARDED_GLANCE = 0.25;

export type FoodStack = { key: string; qty: number; heal: number };
export type ArrowStack = { key: string; qty: number; strength: number };

export type EngineInputs = {
  style: CombatStyle;
  /** Effective levels: base + prestige + potion (defence also gear, blessing, and for bosses nothing else). */
  attack: number;
  strength: number;
  defence: number;
  ranged: number;
  magic: number;
  /** HP level; max HP is ×10. */
  hpLevel: number;
  /** Style-dependent gear accuracy bonus. */
  attackBonus: number;
  /** Melee gear strength bonus. */
  strengthBonus: number;
  /** Ranged gear strength bonus, arrows excluded. */
  rangedStrengthBonus: number;
  /** Spell max hit + gear magic damage bonus. */
  spellMaxHit: number;
  attackSpeedSec: number;
  doubleHitChance: number;
  secondChance: boolean;
  /** Food stacks already in eat order. */
  food: FoodStack[];
  eatThresholdPct: number;
  /** Arrow stacks in firing order. */
  arrows: ArrowStack[];
  runeCost: number;
  /** Runes available for the spell; null when the staff gives unlimited runes. */
  runes: number | null;
  /** Combat pet XP boost, applied per dungeon kill. */
  petBoostPct: number;
};

export type DungeonTarget = {
  spawns: { key: string; weight: number }[];
  enemies: Record<string, EnemyEntry>;
  safeZone: boolean;
  /** Rolled once per cleared run. */
  rareDrops: { item: string; chance: number }[];
  /** Trials only: the twist, and the kills a run needs on top of surviving to count as a clear. */
  affix?: DungeonAffix;
  clearKills?: number;
};

export type MercCombatant = {
  id: string;
  style: MercCombatStyle;
  effAttack: number;
  maxHit: number;
  defense: number;
  hpLevel: number;
};

export type BossTarget = {
  boss: BossEntry;
  mercenaries: MercCombatant[];
  /** Rare drops that must not roll (heirlooms the player already owns). */
  blockedRareDrops: Set<string>;
};

export type RunResult = {
  died: boolean;
  /** Boss: the boss was defeated (incl. a timeout decided in the party's favour). Dungeon: survived. */
  won: boolean;
  timedOut: boolean;
  /** Frames recorded, the last one possibly partial. */
  frames: number;
  /** Ticks played in the last recorded frame. */
  lastFrameTicks: number;
  /** Most ticks recorded in any frame. */
  maxFrameTicks: number;
  kills: Record<string, number>;
  xp: Record<string, number>;
  items: Record<string, number>;
  food: Record<string, number>;
  arrows: Record<string, number>;
  runes: number;
};

/** DungeonAffix.styleFamily: attack and strength are both melee. */
export function styleFamily(style: CombatStyle): MercCombatStyle {
  return style === 'ranged' || style === 'magic' ? style : 'melee';
}

export const totalKills = (r: RunResult) => Object.values(r.kills).reduce((a, b) => a + b, 0);

/** HardMode.isClear: survived and reached the kill target (none outside the Trials). */
export function isClear(r: RunResult, target: DungeonTarget): boolean {
  return !r.died && totalKills(r) >= (target.clearKills ?? 0);
}

export function ticksPerFrame(attackSpeedSec: number): number {
  return Math.round(60 / clampSpeed(attackSpeedSec));
}

function clampSpeed(s: number): number {
  return Math.min(BASE_ATTACK_SPEED_SEC, Math.max(1.2, s));
}

export function hitChance(att: number, def: number, floor: number): number {
  const raw = att > def ? 1 - def / (2 * Math.max(att, 1)) : att / (2 * Math.max(def, 1));
  return Math.min(0.95, Math.max(floor, raw));
}

export function meleeMaxHit(effStrength: number, strengthBonus: number): number {
  return Math.max(1, 1 + Math.floor(((effStrength + strengthBonus) * (strengthBonus + 64)) / 640));
}

export function rangedMaxHit(effRanged: number, gearStrengthBonus: number, arrowStrength: number): number {
  const str = gearStrengthBonus + arrowStrength;
  return Math.max(1, 1 + Math.floor(((effRanged + str) * (str + 64)) / 640));
}

export function enemyMaxHit(strengthLevel: number, strengthBonus: number): number {
  const effStr = strengthLevel + strengthBonus;
  return effStr === 0 ? 0 : Math.max(0, 1 + Math.floor((effStr * (strengthBonus + 64)) / 640));
}

export function playerAttackRoll(p: EngineInputs): number {
  const level = p.style === 'ranged' ? p.ranged : p.style === 'magic' ? p.magic : p.attack;
  return level + p.attackBonus;
}

export function targetDefence(style: CombatStyle, d: EnemyEntry['defensive_stats']): number {
  switch (style) {
    case 'ranged':
      return d.ranged_defense;
    case 'magic':
      return d.magic_defense;
    case 'strength':
      return d.strength_defense;
    default:
      return d.attack_defense;
  }
}

/** Max hit before any arrow (ranged max hit is recomputed per shot from the arrow fired). */
export function basePlayerMaxHit(p: EngineInputs): number {
  if (p.style === 'magic') return Math.max(1, p.spellMaxHit);
  if (p.style === 'ranged') return rangedMaxHit(p.ranged, p.rangedStrengthBonus, 0);
  return meleeMaxHit(p.strength, p.strengthBonus);
}

const add = (map: Record<string, number>, key: string, qty: number) => {
  map[key] = (map[key] ?? 0) + qty;
};

function consumables(p: EngineInputs, foodCut = 0) {
  const food = p.food.map((f) => ({
    ...f,
    heal: foodCut > 0 ? Math.max(1, Math.round(f.heal * (1 - foodCut))) : f.heal,
  }));
  let shotMax = basePlayerMaxHit(p);
  let foodEaten = 0;
  let arrowIdx = 0;
  let arrowsLeft = p.arrows[0]?.qty ?? (p.style === 'ranged' ? 0 : Number.POSITIVE_INFINITY);
  let runesLeft = p.runes ?? Number.POSITIVE_INFINITY;
  const threshold = Math.min(100, Math.max(0, p.eatThresholdPct)) / 100;
  const used = { food: {} as Record<string, number>, arrows: {} as Record<string, number>, runes: 0 };

  return {
    used,
    /** Max hit of the last arrow fired; the no-arrow or other styles' max hit before that. */
    lastMaxHit: () => shotMax,
    /** One player attack's damage before overkill/double-hit rules. Returns null when no hit is possible. */
    rangedShot(rng: Rng, chance: number): number {
      while (arrowsLeft === 0 && arrowIdx + 1 < p.arrows.length) {
        arrowIdx++;
        arrowsLeft = p.arrows[arrowIdx].qty;
      }
      if (arrowsLeft <= 0) return 0;
      const arrow = p.arrows[arrowIdx];
      arrowsLeft--;
      add(used.arrows, arrow.key, 1);
      shotMax = rangedMaxHit(p.ranged, p.rangedStrengthBonus, arrow.strength);
      return rng() < chance ? rollInt(rng, shotMax) : 0;
    },
    magicCast(rng: Rng, chance: number, max: number): number {
      if (runesLeft < p.runeCost) return 0;
      if (p.runes !== null) {
        runesLeft -= p.runeCost;
        used.runes += p.runeCost;
      }
      return rng() < chance ? rollInt(rng, max) : 0;
    },
    eat(hp: number, maxHp: number, incomingMaxHit: number): number {
      while (foodEaten < FOOD_EAT_CAP) {
        const stack = food.find((f) => f.qty > 0);
        if (!stack) break;
        // Never eats at full HP, even when one hit could kill.
        if (hp >= maxHp || !(hp <= incomingMaxHit || hp <= maxHp * threshold)) break;
        hp = Math.min(maxHp, hp + stack.heal);
        stack.qty--;
        add(used.food, stack.key, 1);
        foodEaten++;
      }
      return hp;
    },
  };
}

function meleeSwing(p: EngineInputs, rng: Rng, chance: number, max: number, targetHp: number) {
  const firstHit = rng() < chance;
  // Second Chance rerolls a missed accuracy roll once.
  const hit = firstHit || (p.secondChance && rng() < chance);
  let dmg = hit ? rollInt(rng, max) : 0;
  const firstSwing = firstHit ? dmg : 0;
  // Double Hit only strikes a still-living target (no overkill carry).
  if (p.doubleHitChance > 0 && targetHp - dmg > 0 && rng() < p.doubleHitChance && rng() < chance) {
    dmg += rollInt(rng, max);
  }
  return { dmg, firstSwing };
}

function distributeXp(xp: number, style: CombatStyle, out: Record<string, number>) {
  const hp = Math.floor(xp * 0.15);
  const def = Math.floor(xp * 0.15);
  add(out, style, xp - hp - def);
  add(out, 'hitpoints', hp);
  add(out, 'defense', def);
}

export function simulateDungeon(p: EngineInputs, target: DungeonTarget, rng: Rng): RunResult {
  const speed = clampSpeed(p.attackSpeedSec);
  const ticks = ticksPerFrame(speed);
  const pool = target.spawns.flatMap((s) => Array<string>(s.weight).fill(s.key));
  const maxHp = p.hpLevel * 10;
  let hp = maxHp;
  const { affix } = target;
  const twist = affix?.type;
  const magnitude = affix?.magnitude ?? 0;
  const period = affix?.period ?? 0;
  const family = styleFamily(p.style);
  const c = consumables(p, twist === 'venom' ? magnitude : 0);
  const result: RunResult = {
    died: false,
    won: false,
    timedOut: false,
    frames: 0,
    lastFrameTicks: 0,
    maxFrameTicks: 0,
    kills: {},
    xp: {},
    items: {},
    food: c.used.food,
    arrows: c.used.arrows,
    runes: 0,
  };
  if (pool.length === 0) return result;

  const atkRoll = playerAttackRoll(p);
  let carryKey: string | null = null;
  let carryHp = 0;
  let enemyClock = 0;
  let attacksThisFight = 0;
  let attackCount = 0;
  let revived = false;
  let burnCarry = 0;

  for (let minute = 1; minute <= DUNGEON_FRAMES; minute++) {
    let key: string = carryKey ?? pool[rollInt(rng, pool.length - 1)];
    carryKey = null;
    let enemy = target.enemies[key];
    if (!enemy) continue;

    let maxHit = 0;
    let pChance = 0;
    let eMax = 0;
    let eChance = 0;
    const refresh = () => {
      maxHit = basePlayerMaxHit(p);
      pChance = hitChance(atkRoll, targetDefence(p.style, enemy.defensive_stats), 0.15);
      const cs = enemy.combat_stats;
      eMax = enemyMaxHit(cs.strength_level, cs.strength_bonus);
      eChance = hitChance(cs.attack_level + cs.attack_bonus, p.defence, 0.1);
    };
    refresh();

    let enemyHp = carryHp > 0 ? carryHp : enemy.hp;
    if (carryHp <= 0) {
      attacksThisFight = 0;
      revived = false;
    }
    carryHp = 0;
    // Cutpurse only steals from the current minute's loot.
    const frameItems: Record<string, number> = {};
    let frameTicks = 0;
    let died = false;

    for (let tick = 0; tick < ticks; tick++) {
      frameTicks++;
      let dmg: number;
      let firstSwing: number | undefined;
      if (p.style === 'ranged') dmg = c.rangedShot(rng, pChance);
      else if (p.style === 'magic') dmg = c.magicCast(rng, pChance, maxHit);
      else ({ dmg, firstSwing } = meleeSwing(p, rng, pChance, maxHit, enemyHp));

      if (twist === 'hexfire' && dmg > 0 && family !== 'magic' && rng() < magnitude) dmg = 0;
      if (twist === 'hellforged' && affix?.immune_style === family) dmg = 0;
      // The ward judges melee on its first swing, so Second Chance and Double Hit don't dodge it.
      const wardStrikes = twist === 'warded' && (firstSwing ?? dmg) < c.lastMaxHit() * WARDED_GLANCE;
      const reflected = wardStrikes ? Math.round((eMax * magnitude * speed) / BASE_ATTACK_SPEED_SEC) : 0;
      enemyHp -= dmg;

      // Rising again isn't a kill: no loot or XP until the risen form dies too.
      if (
        twist === 'restless' &&
        enemyHp <= 0 &&
        !revived &&
        family !== 'magic' &&
        -enemyHp < enemy.hp * magnitude &&
        target.enemies[`${key}_risen`]
      ) {
        revived = true;
        key = `${key}_risen`;
        enemy = target.enemies[key];
        refresh();
        enemyHp = enemy.hp;
      }

      if (enemyHp <= 0) {
        add(result.kills, key, 1);
        for (const d of enemy.always_drops ?? []) add(frameItems, d.item, d.quantity);
        for (const d of enemy.drop_table ?? []) {
          if (rng() < d.chance) add(frameItems, d.item, rollRange(rng, d.quantity_min, d.quantity_max));
        }
        const base = enemy.xp_drops.combat ?? 0;
        distributeXp(p.petBoostPct > 0 ? Math.floor(base * (1 + p.petBoostPct / 100)) : base, p.style, result.xp);
        key = pool[rollInt(rng, pool.length - 1)];
        enemy = target.enemies[key] ?? enemy;
        refresh();
        enemyHp = enemy.hp;
        attacksThisFight = 0;
        revived = false;
      }

      // Enemy attacks on a fixed 2.4 s cadence, independent of player speed.
      enemyClock += speed;
      let eDmg = 0;
      while (enemyClock >= BASE_ATTACK_SPEED_SEC - 1e-9) {
        enemyClock -= BASE_ATTACK_SPEED_SEC;
        for (let i = twist === 'stampede' ? 2 : 1; i > 0; i--) {
          attackCount++;
          attacksThisFight++;
          if (rng() >= eChance) continue;
          if (twist === 'dragonfire' && period > 0 && attackCount % period === 0) {
            eDmg += Math.round(eMax * magnitude);
            continue;
          }
          const missing = Math.min(1, Math.max(0, 1 - enemyHp / Math.max(1, enemy.hp)));
          let hit = rollInt(rng, twist === 'bloodrage' ? Math.round(eMax * (1 + magnitude * missing)) : eMax);
          if (twist === 'ambush' && attacksThisFight <= period) hit = Math.round(hit * magnitude);
          if (twist === 'cutpurse' && hit > 0) {
            const loot = Object.keys(frameItems);
            if (loot.length > 0 && rng() < magnitude) {
              const stolen = loot[rollInt(rng, loot.length - 1)];
              if (--frameItems[stolen] <= 0) delete frameItems[stolen];
            }
          }
          eDmg += hit;
        }
      }
      eDmg += reflected;
      if (twist === 'scorched') {
        // Burn is per 2.4 s of fight time, so faster weapons don't take more of it.
        burnCarry += (magnitude * speed) / BASE_ATTACK_SPEED_SEC;
        const burn = Math.trunc(burnCarry);
        burnCarry -= burn;
        eDmg += burn;
      }
      hp -= eDmg;

      // Death is checked before eating, so food cannot revive a player at 0 HP.
      if (hp <= 0 && !target.safeZone) {
        died = true;
        break;
      }
      hp = c.eat(hp, maxHp, eMax);
    }

    if (enemyHp > 0 && enemyHp < enemy.hp) {
      carryKey = key;
      carryHp = enemyHp;
    }
    if (target.safeZone) hp = Math.max(hp, 1);
    for (const [item, qty] of Object.entries(frameItems)) add(result.items, item, qty);

    result.frames++;
    result.lastFrameTicks = frameTicks;
    result.maxFrameTicks = Math.max(result.maxFrameTicks, frameTicks);
    if (died) {
      result.died = true;
      break;
    }
  }

  if (result.frames > 0 && !result.died) {
    result.won = true;
    if (isClear(result, target)) for (const r of target.rareDrops) if (rng() < r.chance) add(result.items, r.item, 1);
  }
  result.runes = c.used.runes;
  return result;
}

export function simulateBoss(p: EngineInputs, target: BossTarget, rng: Rng): RunResult {
  const { boss, mercenaries } = target;
  const speed = clampSpeed(p.attackSpeedSec);
  const ticks = ticksPerFrame(speed);
  const cs = { attack_level: 0, strength_level: 0, attack_bonus: 0, strength_bonus: 0, ...boss.combat_stats };
  const ds = { attack_defense: 0, strength_defense: 0, ranged_defense: 0, magic_defense: 0, ...boss.defensive_stats };

  const maxHit = basePlayerMaxHit(p);
  const atkRoll = playerAttackRoll(p);
  const bossDef = targetDefence(p.style, ds);
  // Bosses floor the player's hit chance at 10%, not the dungeon's 15%.
  let pChance = hitChance(atkRoll, bossDef, 0.1);

  const partyScale = boss.raid ? RAID_FULL_PARTY / (1 + mercenaries.length) : 1;
  const bossMax = Math.round(enemyMaxHit(cs.strength_level, cs.strength_bonus) * partyScale);
  const bossAtk = cs.attack_level + cs.attack_bonus;
  const bossChance = Math.min(0.95, Math.max(0.1, hitChance(bossAtk, p.defence, 0) * partyScale));

  const mercDef = (m: MercCombatant) =>
    m.style === 'ranged' ? ds.ranged_defense : m.style === 'magic' ? ds.magic_defense : ds.attack_defense;
  const mercChance = mercenaries.map((m) => hitChance(m.effAttack, mercDef(m), 0.1));
  const bossChanceVsMerc = mercenaries.map((m) =>
    Math.min(0.95, Math.max(0.1, hitChance(bossAtk, m.defense, 0) * partyScale)),
  );
  const mercHp = mercenaries.map((m) => m.hpLevel * 10);

  const maxHp = p.hpLevel * 10;
  let hp = maxHp;
  const bossMaxHp = boss.hp ?? 0;
  let bossHp = bossMaxHp;
  const duration = boss.duration_minutes ?? 0;
  const c = consumables(p);
  const mech = boss.awakened;
  const family = styleFamily(p.style);
  const weakMult = mech?.weak_style === family ? (mech.weak_mult ?? 1) : 1;
  const addEvery = mech?.add_every_minutes ?? 0;
  const burstEvery = mech?.burst_every_attacks ?? 0;
  const burstMult = mech?.burst_mult ?? 0;
  const enrageMinute = mech?.enrage_minute ?? 0;
  const enragedMax = (minute: number) =>
    enrageMinute > 0 && minute >= enrageMinute
      ? Math.round(bossMax * (1 + (mech?.enrage_step ?? 0) * (minute - enrageMinute + 1)))
      : bossMax;
  // Lowest threshold first, so the first one reached is the phase in force.
  const phases = [...(mech?.phases ?? [])].sort((a, b) => a.below_hp_pct - b.below_hp_pct);
  let phaseMult = 1;
  let curBossMax = bossMax;
  let minionHp = 0;
  let bossAttacks = 0;
  let bossClock = 0;
  let mercClock = 0;
  let won = false;
  let died = false;
  let timedOut = false;
  let frames = 0;
  let frameTicks = 0;
  let maxFrameTicks = 0;

  while (frames < duration && !won && !died) {
    frameTicks = 0;
    curBossMax = enragedMax(frames + 1);
    if (addEvery > 0 && frames > 0 && frames % addEvery === 0 && minionHp <= 0) minionHp = mech?.add_hp ?? 0;
    for (let tick = 0; tick < ticks; tick++) {
      frameTicks++;
      let dmg: number;
      if (p.style === 'ranged') dmg = c.rangedShot(rng, pChance);
      else if (p.style === 'magic') dmg = c.magicCast(rng, pChance, maxHit);
      else ({ dmg } = meleeSwing(p, rng, pChance, maxHit, bossHp));

      // A resistance raises the boss's defence from the next attack on, so it lowers hit chance.
      const phase = phases.find((ph) => bossHp * 100 <= ph.below_hp_pct * bossMaxHp);
      const mult = phase?.resist_style === family ? (phase.resist_mult ?? 2) : 1;
      if (mult !== phaseMult) {
        phaseMult = mult;
        pChance = hitChance(atkRoll, Math.round(bossDef * mult), 0.1);
      }
      if (weakMult !== 1) dmg = Math.round(dmg * weakMult);
      if (addEvery > 0) {
        // A living minion takes your hits first; whatever kills it carries on to the boss.
        const soaked = Math.min(dmg, minionHp);
        minionHp -= soaked;
        dmg -= soaked;
        if (minionHp > 0) bossHp += Math.max(0, Math.min(mech?.add_heal_per_tick ?? 0, bossMaxHp - bossHp));
      }
      bossHp -= dmg;

      if (mercenaries.length > 0) {
        mercClock += speed;
        while (mercClock >= BASE_ATTACK_SPEED_SEC - 1e-9) {
          mercClock -= BASE_ATTACK_SPEED_SEC;
          for (let i = 0; i < mercenaries.length; i++) {
            if (mercHp[i] <= 0) continue;
            if (rng() < mercChance[i]) bossHp -= rollInt(rng, mercenaries[i].maxHit);
          }
        }
      }

      if (bossHp <= 0) {
        won = true;
        break;
      }

      // In a raid each boss attack targets a uniformly random living party member.
      bossClock += speed;
      let bDmg = 0;
      while (bossClock >= BASE_ATTACK_SPEED_SEC - 1e-9) {
        bossClock -= BASE_ATTACK_SPEED_SEC;
        if (mercenaries.length === 0) {
          bossAttacks++;
          if (burstEvery > 0 && bossAttacks % burstEvery === 0) bDmg += Math.round(curBossMax * burstMult);
          else if (rng() < bossChance) bDmg += rollInt(rng, curBossMax);
        } else {
          const living = mercenaries.flatMap((_, i) => (mercHp[i] > 0 ? [i] : []));
          const t = rollInt(rng, living.length);
          if (t === 0) {
            if (rng() < bossChance) bDmg += rollInt(rng, bossMax);
          } else {
            const mi = living[t - 1];
            if (rng() < bossChanceVsMerc[mi]) mercHp[mi] = Math.max(0, mercHp[mi] - rollInt(rng, bossMax));
          }
        }
      }
      // Death is checked before eating, so food cannot revive a player at 0 HP.
      hp = Math.max(0, hp - bDmg);
      if (hp <= 0) {
        died = true;
        break;
      }
      // Eating guards against the next attack, which may be a crushing blow or a minute more enraged.
      const nextMax = tick === ticks - 1 ? enragedMax(frames + 2) : curBossMax;
      const nextIsBurst =
        burstEvery > 0 &&
        mercenaries.length === 0 &&
        bossClock + speed >= BASE_ATTACK_SPEED_SEC - 1e-9 &&
        (bossAttacks + 1) % burstEvery === 0;
      hp = c.eat(hp, maxHp, nextIsBurst ? Math.round(nextMax * burstMult) : nextMax);
    }
    frames++;
    maxFrameTicks = Math.max(maxFrameTicks, frameTicks);
  }

  // Time cap with both sides alive: the party wins if it would finish the boss's remaining HP
  // no later than the boss finishes the party's. Downed mercenaries add neither HP nor damage.
  if (!won && !died) {
    timedOut = true;
    frameTicks = 0;
    const mercDps = mercenaries.reduce(
      (sum, m, i) => (mercHp[i] > 0 ? sum + ((m.maxHit / 2) * mercChance[i]) / BASE_ATTACK_SPEED_SEC : sum),
      0,
    );
    const partyHpLeft = hp + mercHp.reduce((sum, h) => sum + Math.max(0, h), 0);
    const playerDps = ((c.lastMaxHit() / 2) * pChance) / speed + mercDps;
    const bossDps = ((curBossMax / 2) * bossChance) / BASE_ATTACK_SPEED_SEC;
    won = playerDps > 0 && bossDps > 0 ? bossHp / playerDps <= partyHpLeft / bossDps : playerDps >= bossDps;
  }

  const items: Record<string, number> = {};
  const xp: Record<string, number> = {};
  const rewards = boss.xp_rewards ?? {};
  if (won) {
    const loot = boss.common_loot ?? {};
    items.coins = rollRange(rng, loot.coins_min ?? 0, loot.coins_max ?? 0);
    for (const [item, range] of Object.entries(loot.items ?? {})) items[item] = rollRange(rng, range.min, range.max);
    for (const rare of boss.rare_drops ?? []) {
      if (!target.blockedRareDrops.has(rare.item) && rng() < (rare.chance ?? 0)) add(items, rare.item, 1);
    }
    if (boss.pet && rng() < (boss.pet.chance ?? 0)) items[boss.pet.id] = 1;
    for (const [skill, v] of Object.entries(rewards)) xp[skill] = v;
  } else {
    for (const [skill, v] of Object.entries(rewards)) xp[skill] = Math.max(1, Math.floor(v * 0.1));
  }

  return {
    died,
    won,
    timedOut,
    frames,
    lastFrameTicks: frameTicks,
    maxFrameTicks,
    kills: won ? { [boss.id]: 1 } : {},
    xp,
    items,
    food: c.used.food,
    arrows: c.used.arrows,
    runes: c.used.runes,
  };
}
