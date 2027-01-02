import { ChevronDown, Lock } from 'lucide-react';
import { cn } from 'cn';
import { petRuns } from '@/lib/app/preferences';
import { ARENA_TRAINER_NAMES } from '@/lib/game/pet-arena';
import { useFightRanking } from '@/lib/hooks/use-pet-simulation';
import { usePreference } from '@/lib/hooks/use-preference';
import { useSessionStorage } from '@/lib/hooks/use-session-storage';
import type { PetArenaData } from '@/lib/progress';
import type { PetArenaState } from '@/lib/save-source';
import { badgesNeeded, type FightKind, type OwnedPet, type RankedFight } from '@/lib/simulator/pet-arena';
import { MAX_SQUAD } from '@/lib/simulator/pet-battle';
import { fmt } from '@/lib/utils/format-number';
import { humanize } from '@/lib/utils/humanize';
import { NativeSelectOption } from '@/components/ui/native-select';
import { Note } from './note';
import { PetSlots } from './pet-slots';
import { RunsRow } from './runs-row';

const NO_TREATS = 'none';
const CARD = 'overflow-hidden rounded-card border border-border bg-card';

const rateTone = (rate: number) => (rate >= 0.9 ? 'text-fresh' : rate >= 0.5 ? 'text-aging' : 'text-destructive');

function FightRow({ name, fight }: { name: string; fight: RankedFight }) {
  return (
    <div className="flex flex-col gap-0.5 px-4 py-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-base font-medium">{name}</span>
        <span className="data font-semibold whitespace-nowrap">
          {fmt(Number(fight.xpPerHour.toPrecision(3)))} XP/h each
        </span>
      </div>
      <div className="flex justify-between gap-3 text-sm text-text-secondary">
        <span>
          Win chance{' '}
          <span className={cn('font-semibold', rateTone(fight.winRate))}>{Math.round(fight.winRate * 100)}%</span>
        </span>
        <span>{fmt(fight.treatsPerHour, fight.treatsPerHour < 10 ? 1 : 0)} treats/h</span>
      </div>
    </div>
  );
}

/** Wild zones and trainers: the shared squad, what it eats, and every fight ranked by XP. */
export function PetFights({
  kind,
  arena,
  save,
  owned,
  inventory,
  squad,
  onSquadChange,
  storageKey,
}: {
  kind: FightKind;
  arena: PetArenaData;
  save: PetArenaState;
  owned: OwnedPet[];
  inventory: Record<string, number>;
  squad: OwnedPet[];
  onSquadChange: (ids: string[]) => void;
  storageKey: string;
}) {
  const [pickedTreat, setPickedTreat] = useSessionStorage<string | null>(`${storageKey}:treat`, null);
  const [zoneRuns] = usePreference(petRuns.zones);
  const [trainerRuns] = usePreference(petRuns.trainers);

  const treats = Object.keys(arena.treats)
    .filter((id) => (inventory[id] ?? 0) > 0)
    .sort((a, b) => arena.treats[b].heal - arena.treats[a].heal);
  const picked = pickedTreat === NO_TREATS || treats.includes(pickedTreat ?? '') ? pickedTreat : null;
  const treat = picked ?? treats.find((id) => !save.skippedTreats.includes(id)) ?? treats[0] ?? NO_TREATS;

  const { ranking, error, isStale } = useFightRanking({
    kind: 'ranking',
    arena,
    squad: squad.map(({ id, level, tier, stats }) => ({ id, level, tier, stats })),
    treat: arena.treats[treat] ?? null,
    badges: save.badges.length,
    runs: { zones: zoneRuns, trainers: trainerRuns },
  });
  const fights = ranking?.[kind];
  const name = (id: string) => (kind === 'trainers' && ARENA_TRAINER_NAMES[id]) || humanize(id);
  const locked = badgesNeeded(arena, kind).filter((f) => f.badges > save.badges.length);
  const cantWin = ranking && !isStale && [...ranking.zones, ...ranking.trainers].every((f) => f.xpPerHour < 1);

  return (
    <>
      <div className={CARD}>
        <div className="flex items-baseline justify-between gap-3 border-b border-border px-4 py-3.5">
          <h2 className="body font-semibold text-foreground">Your squad</h2>
          <span className="text-sm text-text-secondary">
            {squad.length} of {MAX_SQUAD}
          </span>
        </div>
        <PetSlots size={MAX_SQUAD} squad={squad} owned={owned} canHideMaxed onChange={onSquadChange} />
      </div>

      {treats.length === 0 && <Note>You have no treats. These fights are run without food.</Note>}
      <div className={cn(CARD, 'divide-y divide-border')}>
        {treats.length > 0 && (
          <div className="relative flex min-h-13 items-center gap-3 px-4 focus-within:ring-2 focus-within:ring-ring focus-within:ring-inset">
            <span className="body font-semibold text-foreground">Treat</span>
            <span className="body min-w-0 flex-1 truncate text-right">
              {treat === NO_TREATS ? 'No treats' : humanize(treat)}
            </span>
            <ChevronDown className="size-4 shrink-0 text-text-secondary" />
            {/* The real control, stretched over the row so a tap anywhere opens the phone's own picker. */}
            <select
              aria-label="Treat"
              value={treat}
              onChange={(e) => setPickedTreat(e.target.value)}
              className="absolute inset-0 size-full cursor-pointer text-base opacity-0"
            >
              <NativeSelectOption value={NO_TREATS}>No treats</NativeSelectOption>
              {treats.map((id) => (
                <NativeSelectOption key={id} value={id}>
                  {humanize(id)} ({fmt(inventory[id])})
                </NativeSelectOption>
              ))}
            </select>
          </div>
        )}
        <div className="py-2 pr-2 pl-4">
          <RunsRow key={kind} runs={petRuns[kind]} />
        </div>
      </div>

      {squad.length === 0 ? (
        <p className={cn(CARD, 'body p-4')}>Choose at least one pet to see results.</p>
      ) : (
        <>
          {cantWin && <Note>This squad can’t win any fight you have unlocked.</Note>}
          {error ? (
            <p role="alert" className="body rounded-button border border-destructive p-3 text-destructive">
              Couldn’t run the simulation: {error}
            </p>
          ) : (
            <div aria-busy={isStale} className={cn(CARD, 'divide-y divide-border')}>
              {fights ? (
                <div className={cn('divide-y divide-border transition-opacity', isStale && 'opacity-50')}>
                  {fights.map((f) => (
                    <FightRow key={f.id} name={name(f.id)} fight={f} />
                  ))}
                </div>
              ) : (
                <p className="body p-4">Simulating fights…</p>
              )}
              {locked.map((f) => (
                <div key={f.id} className="flex min-h-12 items-center gap-2.5 px-4 py-2 text-text-secondary">
                  <Lock className="size-4 shrink-0" aria-hidden />
                  <span className="body flex-1">{name(f.id)}</span>
                  <span className="text-sm">
                    Needs {f.badges} {f.badges === 1 ? 'badge' : 'badges'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}
