import { Minus, Plus } from 'lucide-react';
import { useSessionStorage } from '@/lib/hooks/use-session-storage';
import { collectionContext, sessionMs } from '@/lib/simulator/resolve-inputs';
import { nextTowerFloor, towerFloorTarget, towerRewardMult } from '@/lib/simulator/tower';
import { parseQty } from '@/lib/utils/parse-qty';
import { LoadingScreen } from '@/components/loading-screen';
import { QtyInput } from '@/components/qty-input';
import { Button } from '@/components/ui/button';
import { FightPage } from './fight-page';
import { useFightSetup } from './use-fight-setup';

const MAX_FLOOR = 99_999;

export function SimulatorTowerPage() {
  const setup = useFightSetup('simulator:tower');
  const [floorText, setFloorText] = useSessionStorage<string | null>('simulator:tower:floor', null);

  if (!setup) return <LoadingScreen />;

  const { playerState, data, sel, resolved } = setup;
  const nextFloor = nextTowerFloor(playerState);
  const text = floorText ?? String(nextFloor);
  const typedFloor = parseQty(text, 1, MAX_FLOOR);
  const floor = typedFloor ?? nextFloor;
  const step = (by: number) => setFloorText(String(Math.min(MAX_FLOOR, Math.max(1, floor + by))));

  // Tower-only milestone bonuses (floors 400/800 attack, 600/900 defence), added like TowerViewModel does.
  const towerAttack = Number(playerState.raw.flags.tower_attack_bonus ?? 0);
  const towerDefence = Number(playerState.raw.flags.tower_defense_bonus ?? 0);
  const { inputs } = resolved;
  // Past floor 250 each kill pays more coins, and more XP off ironman (TowerViewModel collect).
  const reward = towerRewardMult(floor);
  const collection = collectionContext(playerState, data, 'tower', false);

  return (
    <FightPage
      title="Infinity Tower"
      backLabel="Back to simulator"
      backPath="/simulator"
      setup={setup}
      blocker={typedFloor === null ? 'Enter a floor number.' : undefined}
      banner={
        <div className="flex items-center gap-2 rounded-card border border-border bg-card py-2 pr-2 pl-4">
          <span className="body flex-1 font-semibold text-foreground">Floor</span>
          <Button
            variant="secondary"
            size="icon"
            className="size-11"
            aria-label="Previous floor"
            onClick={() => step(-1)}
          >
            <Minus className="size-5" />
          </Button>
          <QtyInput
            value={text}
            onChange={setFloorText}
            max={MAX_FLOOR}
            className="data h-11 w-20 rounded-button text-center text-lg"
            aria-label="Floor"
          />
          <Button variant="secondary" size="icon" className="size-11" aria-label="Next floor" onClick={() => step(1)}>
            <Plus className="size-5" />
          </Button>
        </div>
      }
      buildJob={(samples) => ({
        kind: 'tower',
        inputs: {
          ...inputs,
          attack: inputs.attack + towerAttack,
          ranged: inputs.ranged + towerAttack,
          magic: inputs.magic + towerAttack,
          defence: inputs.defence + towerDefence,
        },
        usesPotion: !!sel.potionKey,
        eatOrder: sel.eatOrder,
        dungeon: towerFloorTarget(floor, data.enemies),
        collection: {
          ...collection,
          towerXpMult: playerState.ironman ? 1 : collection.towerXpMult * reward,
          towerCoinMult: collection.towerCoinMult * reward,
        },
        sessionMs: sessionMs(playerState, data, false),
        samples,
        seed: 1,
        bossWinsToday: 0,
      })}
    />
  );
}
