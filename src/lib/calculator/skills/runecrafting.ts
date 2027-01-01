import type { PlayerState } from '@/lib/save-source/types';
import { getRuneEntries } from '@/lib/calculator/game-data';
import { levelForXp, xpForLevel } from '@/lib/utils/xp-table';
import { humanize } from '@/lib/utils/humanize';
import { resolveModifiers, applyXpMultipliers, applyYieldMultiplier, withBaseRow } from '@/lib/calculator/modifiers';
import { craftActionDuration } from '@/lib/calculator/session-duration';
import type { CalculatorInputs, SessionResult } from '@/lib/calculator/types';

const ASH_RC_BONUS: Record<string, number> = {
  ashes: 1,
  oak_ashes: 2,
  willow_ashes: 3,
  maple_ashes: 4,
  yew_ashes: 5,
  magic_ashes: 6,
  redwood_ashes: 7,
};

/**
 * RuneYield.yieldFor (game 2.5.0): essence is crafted one at a time, so the multiplier steps up mid-run
 * when the XP gained reaches level 50 or 75. XP rounds down per essence.
 */
function runeYield(
  crafts: number,
  startXp: number,
  xpPerRune: number,
  ashBonus: number,
): { runes: number; xp: number } {
  let xp = startXp;
  let runes = 0;
  let left = crafts;
  while (left > 0) {
    const level = levelForXp(xp);
    const mult = (level >= 75 ? 3 : level >= 50 ? 2 : 1) + ashBonus;
    const gain = Math.floor(xpPerRune * mult);
    const nextLevel = level < 50 ? 50 : level < 75 ? 75 : null;
    const n = nextLevel && gain > 0 ? Math.min(left, Math.ceil((xpForLevel(nextLevel) - xp) / gain)) : left;
    runes += n * mult;
    xp += n * gain;
    left -= n;
  }
  return { runes, xp: xp - startXp };
}

export async function runecrafting(playerState: PlayerState, inputs: CalculatorInputs): Promise<SessionResult> {
  const [runes, mods] = await Promise.all([
    getRuneEntries(),
    resolveModifiers(playerState, 'runecrafting', inputs.timedBoostsEnabled),
  ]);

  const rune = runes[inputs.targetKey];
  const qty = inputs.qty ?? 1;
  const ashBonus = inputs.ashCatalystKey ? (ASH_RC_BONUS[inputs.ashCatalystKey] ?? 0) : 0;

  const { runes: rawOutputQty, xp: rawXp } = runeYield(
    qty,
    playerState.raw.skillXp.runecrafting ?? xpForLevel(mods.level),
    (rune?.xp_per_rune as number | undefined) ?? 0,
    ashBonus,
  );
  const outputQty = applyYieldMultiplier(rawOutputQty, mods);
  const { minutes: sessionMinutes, breakdown: sessionBreakdown } = craftActionDuration(
    qty,
    mods.sessionMinutes,
    mods.toolEff,
  );

  return {
    xp: { value: applyXpMultipliers(rawXp, mods) },
    guaranteedItems: [
      {
        key: inputs.targetKey,
        label: (rune?.display_name as string | undefined) ?? humanize(inputs.targetKey),
        qty: outputQty,
      },
    ],
    bonusItems: [],
    yieldBreakdown: withBaseRow('Base Yield', rawOutputQty, mods.yieldModifiers),
    xpBreakdown: withBaseRow('Base XP', rawXp, mods.xpModifiers),
    sessionMinutes,
    sessionBreakdown,
  };
}
