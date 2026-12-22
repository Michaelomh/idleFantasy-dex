import { useEffect, useMemo, useState } from 'react';
import { useSessionStorage } from '@/lib/hooks/use-session-storage';
import { Minus, Plus } from 'lucide-react';
import { usePlayerState } from '@/lib/player/use-player-state';
import { pct } from '@/lib/utils/format-number';
import { parseQty } from '@/lib/utils/parse-qty';
import {
  collectionContext,
  defaultSelections,
  displayNames,
  loadSimData,
  resolveCombat,
  sessionMs,
  type Selections,
  type SimData,
} from '@/lib/simulator/resolve-inputs';
import {
  towerFloorTarget,
  towerHpMult,
  towerLateAttackMult,
  towerRewardMult,
  towerStatMult,
  towerTierFor,
} from '@/lib/simulator/tower';
import type { SimulationJob } from '@/lib/simulator/run-simulation';
import { LoadingScreen } from '@/components/loading-screen';
import { Button } from '@/components/ui/button';
import { CombatInputsSection } from './combat-inputs-section';
import { QtyInput } from '@/components/qty-input';
import { SimulationResultsSection } from './simulation-results-section';
import { PageHeader } from '@/components/page-header';
import { StatRows } from './stat-rows';

function combatModifiers(floor: number) {
  const hp = towerHpMult(floor);
  if (hp <= 1) return [{ label: 'Enemy scaling', value: 'None' }];
  // The game's chip reads the last cleared floor (TowerViewModel), so it lags the floor being fought by one.
  const strength = Math.round((towerHpMult(floor - 1) - 1) * 100);
  const accuracy = Math.round((towerLateAttackMult(floor) - 1) * 100);
  const reward = towerRewardMult(floor);
  return [
    ...(strength > 0 ? [{ label: 'Enemy strength', value: `+${strength}%` }] : []),
    { label: 'Enemy HP', value: `×${hp.toFixed(2)}` },
    { label: 'Enemy attack and defence', value: `+${Math.round((towerStatMult(floor) - 1) * 100)}%` },
    ...(accuracy > 0 ? [{ label: 'Enemy accuracy', value: `+${accuracy}%` }] : []),
    ...(reward > 1 ? [{ label: 'Kill rewards', value: `+${Math.round((reward - 1) * 100)}%` }] : []),
  ];
}

export function SimulatorTowerPage() {
  const playerState = usePlayerState();
  const [data, setData] = useState<SimData | null>(null);
  const [edited, setSel] = useSessionStorage<Selections | null>('simulator:tower', null);
  const [floorText, setFloorText] = useSessionStorage<string | null>('simulator:tower:floor', null);

  useEffect(() => {
    void loadSimData().then(setData);
  }, []);

  const defaults = useMemo(
    () => (playerState && data ? defaultSelections(playerState, data) : null),
    [playerState, data],
  );
  // Merge over the defaults so a stored object from an older Selections shape still has every field.
  const sel = edited && defaults ? { ...defaults, ...edited } : defaults;
  const names = useMemo(() => (data ? displayNames(data) : {}), [data]);
  const hidden = useMemo(() => new Set(data ? Object.keys(data.pets) : []), [data]);

  if (!playerState || !data || !sel) return <LoadingScreen />;

  const nextFloor = Number(playerState.raw.flags.tower_current_floor ?? 0) + 1;
  const text = floorText ?? String(nextFloor);
  const typedFloor = parseQty(text, 1);
  // While the field is empty or invalid, the spawns keep showing your next floor and the run is blocked.
  const floor = typedFloor ?? nextFloor;
  const step = (by: number) => setFloorText(String(Math.max(1, floor + by)));

  const resolved = resolveCombat(playerState, data, sel, false);
  // Tower-only milestone bonuses (floors 400/800 attack, 600/900 defence), added like TowerViewModel does.
  const towerAttack = Number(playerState.raw.flags.tower_attack_bonus ?? 0);
  const towerDefence = Number(playerState.raw.flags.tower_defense_bonus ?? 0);
  const { inputs } = resolved;
  // Past floor 250 each kill pays more coins, and more XP off ironman (TowerViewModel collect).
  const reward = towerRewardMult(floor);
  const baseCollection = collectionContext(playerState, data, 'tower', false);
  const towerCollection = {
    ...baseCollection,
    towerXpMult: playerState.ironman ? 1 : baseCollection.towerXpMult * reward,
    towerCoinMult: baseCollection.towerCoinMult * reward,
  };

  const target = towerFloorTarget(floor, data.enemies);
  const tier = towerTierFor(floor);
  const totalWeight = tier.spawns.reduce((n, s) => n + s.weight, 0);

  const buildJob = (samples: number): SimulationJob => ({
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
    dungeon: target,
    collection: towerCollection,
    sessionMs: sessionMs(playerState, data, false),
    samples,
    seed: 1,
    bossWinsToday: 0,
  });

  return (
    <div className="flex flex-col gap-3 p-4">
      <PageHeader title="Infinity Tower" backLabel="Back to simulator" backPath="/simulator" />

      <div className="flex flex-col gap-4 rounded-card border border-border bg-card p-4">
        <span className="h3">Tower</span>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="icon" aria-label="Previous floor" onClick={() => step(-1)}>
            <Minus className="size-4" />
          </Button>
          <QtyInput
            value={text}
            onChange={setFloorText}
            className="h-12 w-auto min-w-0 flex-1 text-center text-lg"
            aria-label="Floor"
          />
          <Button variant="secondary" size="icon" aria-label="Next floor" onClick={() => step(1)}>
            <Plus className="size-4" />
          </Button>
        </div>
        <StatRows
          rows={[
            ...tier.spawns.map((s) => ({
              label: target.enemies[s.key]?.display_name ?? s.key,
              value: pct(s.weight / totalWeight, 0),
            })),
            ...combatModifiers(floor),
            ...(towerAttack > 0 ? [{ label: 'Your tower attack', value: `+${towerAttack}` }] : []),
            ...(towerDefence > 0 ? [{ label: 'Your tower defence', value: `+${towerDefence}` }] : []),
          ]}
        />
      </div>

      <CombatInputsSection playerState={playerState} data={data} sel={sel} onChange={setSel} resolved={resolved} />

      <SimulationResultsSection
        buildJob={buildJob}
        kind="tower"
        storageKey="simulator:tower"
        names={names}
        hidden={hidden}
        disabledReason={
          typedFloor === null
            ? 'Enter a floor number.'
            : resolved.style === 'magic' && !resolved.spell
              ? 'Pick a spell first.'
              : (resolved.invalid ?? undefined)
        }
      />
    </div>
  );
}
