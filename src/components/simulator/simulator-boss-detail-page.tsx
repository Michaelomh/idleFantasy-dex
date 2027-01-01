import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { getAwakenedBosses, getBosses, type BossEntry } from '@/lib/progress';
import { MAX_MERCENARIES } from '@/lib/simulator/loadout';
import { bossTarget, bossWinsToday, collectionContext, ISLE_BOSS_IDS, sessionMs } from '@/lib/simulator/resolve-inputs';
import { LoadingScreen } from '@/components/loading-screen';
import { AwakenedBanner } from './awakened-banner';
import { bossTitle } from './boss-title';
import { FightPage } from './fight-page';
import { Fold } from './fold';
import { MercenaryPicker } from './mercenary-picker';
import { SimulatorNotFound } from './simulator-not-found';
import { useFightSetup } from './use-fight-setup';

/** A boss's fight page, solo or raid, or an Awakened boss's with [awakened]. */
export function SimulatorBossDetailPage({ awakened = false }: { awakened?: boolean }) {
  const { bossId } = useParams<{ bossId: string }>();
  const [boss, setBoss] = useState<BossEntry | null | undefined>(undefined);
  const isle = !!boss && ISLE_BOSS_IDS.has(boss.id);
  const setup = useFightSetup(`simulator:${awakened ? 'awakened' : 'boss'}:${bossId}`, isle);

  useEffect(() => {
    void (awakened ? getAwakenedBosses() : getBosses()).then((all) => setBoss((bossId && all[bossId]) || null));
  }, [bossId, awakened]);

  const back = awakened
    ? { backLabel: 'Back to Awakened bosses', backPath: '/simulator/awakened' }
    : { backLabel: 'Back to bosses', backPath: '/simulator/bosses' };

  if (boss === null) return <SimulatorNotFound title="Boss not found" {...back} />;
  if (!boss || !setup) return <LoadingScreen />;

  const { playerState, data, sel, setSel, resolved } = setup;

  return (
    <FightPage
      {...back}
      title={bossTitle(boss)}
      badge={`Lv ${boss.combat_level_required ?? 1}`}
      setup={setup}
      hiddenDrops={[...(boss.rare_drops ?? []).map((r) => r.item), ...(boss.pet ? [boss.pet.id] : [])]}
      banner={boss.awakened && <AwakenedBanner rules={boss.awakened} />}
      setupRows={
        boss.raid && (
          <Fold title={`Mercenaries (${sel.mercIds.length}/${MAX_MERCENARIES})`}>
            <MercenaryPicker
              mercenaries={data.mercenaries}
              selectedIds={sel.mercIds}
              onChange={(mercIds) => setSel({ ...sel, mercIds })}
            />
          </Fold>
        )
      }
      buildJob={(samples) => ({
        kind: 'boss',
        inputs: resolved.inputs,
        usesPotion: !!sel.potionKey,
        eatOrder: sel.eatOrder,
        boss: bossTarget(playerState, data, boss, sel.mercIds),
        collection: collectionContext(playerState, data, 'boss', isle),
        sessionMs: sessionMs(playerState, data, isle),
        samples,
        seed: 1,
        bossWinsToday: isle ? 0 : bossWinsToday(playerState, boss.id),
      })}
    />
  );
}
