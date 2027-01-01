import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { getDungeons, getTrialsDungeons, type DungeonEntry } from '@/lib/progress';
import { ELDER_ISLE_DUNGEON_IDS } from '@/lib/game/elder-isle';
import { hellforgedStyleFor, TRIAL_TWISTS, trialsName } from '@/lib/game/hard-mode';
import { collectionContext, dungeonTarget, gameDayFor, sessionMs } from '@/lib/simulator/resolve-inputs';
import { humanize } from '@/lib/utils/humanize';
import { LoadingScreen } from '@/components/loading-screen';
import { FightPage } from './fight-page';
import { Note } from './note';
import { SimulatorNotFound } from './simulator-not-found';
import { useFightSetup } from './use-fight-setup';

/** A dungeon's fight page, or a Trial's with [trial]: same fight, plus a twist and a kill target. */
export function SimulatorDungeonDetailPage({ trial = false }: { trial?: boolean }) {
  const { dungeonId } = useParams<{ dungeonId: string }>();
  const [dungeon, setDungeon] = useState<DungeonEntry | null | undefined>(undefined);
  const isle = !!dungeon && ELDER_ISLE_DUNGEON_IDS.has(dungeon.name);
  const setup = useFightSetup(`simulator:${trial ? 'trial' : 'dungeon'}:${dungeonId}`, isle);

  useEffect(() => {
    void (trial ? getTrialsDungeons() : getDungeons()).then((all) => setDungeon((dungeonId && all[dungeonId]) || null));
  }, [dungeonId, trial]);

  const back = trial
    ? { backLabel: 'Back to trials', backPath: '/simulator/trials' }
    : { backLabel: 'Back to dungeons', backPath: '/simulator/dungeon' };

  if (dungeon === null) return <SimulatorNotFound title={`${trial ? 'Trial' : 'Dungeon'} not found`} {...back} />;
  if (!dungeon || !setup) return <LoadingScreen />;

  const { playerState, data, sel, resolved } = setup;
  const twist = dungeon.affix && TRIAL_TWISTS[dungeon.affix.type];

  return (
    <FightPage
      {...back}
      title={trial ? trialsName(dungeon.name) : dungeon.display_name}
      badge={`Lv ${dungeon.recommended_level}`}
      setup={setup}
      killTarget={dungeon.clear_kills}
      hiddenDrops={(dungeon.rare_drops ?? []).map((r) => r.item)}
      banner={
        twist && (
          <Note title={twist.name}>
            {dungeon.affix?.type === 'hellforged'
              ? `${humanize(hellforgedStyleFor(gameDayFor(playerState)))} deals no damage today. The blocked style changes every day.`
              : twist.description}
          </Note>
        )
      }
      buildJob={(samples) => ({
        kind: 'dungeon',
        inputs: resolved.inputs,
        usesPotion: !!sel.potionKey,
        eatOrder: sel.eatOrder,
        dungeon: dungeonTarget(playerState, data, dungeon),
        collection: collectionContext(playerState, data, 'dungeon', isle),
        sessionMs: sessionMs(playerState, data, isle),
        samples,
        seed: 1,
        bossWinsToday: 0,
      })}
    />
  );
}
