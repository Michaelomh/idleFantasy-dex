import { Loader2 } from 'lucide-react';
import { cn } from 'cn';
import { petRuns } from '@/lib/app/preferences';
import { useUltimateSimulation } from '@/lib/hooks/use-pet-simulation';
import { usePreference } from '@/lib/hooks/use-preference';
import { useSessionStorage } from '@/lib/hooks/use-session-storage';
import type { PetArenaData } from '@/lib/progress';
import type { PetArenaState } from '@/lib/save-source';
import type { OwnedPet } from '@/lib/simulator/pet-arena';
import { formatMinSec } from '@/lib/utils/duration';
import { fmt, pct } from '@/lib/utils/format-number';
import { Button } from '@/components/ui/button';
import { Fold } from './fold';
import { Note } from './note';
import { PetSlots } from './pet-slots';
import { RunsRow } from './runs-row';
import { CompactRows } from './stat-rows';

/** The Ultimate Challenge: would this team beat Aetherion? */
export function PetAetherion({
  arena,
  save,
  owned,
  team,
  onTeamChange,
  storageKey,
}: {
  arena: PetArenaData;
  save: PetArenaState;
  owned: OwnedPet[];
  team: OwnedPet[];
  onTeamChange: (ids: string[]) => void;
  storageKey: string;
}) {
  const [runs] = usePreference(petRuns.ultimate);
  const { summary, isRunning, error, run } = useUltimateSimulation(`${storageKey}:result`);
  const [ranWith, setRanWith] = useSessionStorage<string | null>(`${storageKey}:ran-with`, null);
  const pets = team.map(({ id, level, tier, stats }) => ({ id, level, tier, stats }));
  const teamKey = JSON.stringify(pets);
  const isStale = !!summary && ranWith !== teamKey;
  const { team_size: size, xp_each: xpEach } = arena.ultimate;
  const badges = arena.trainers.length;

  return (
    <>
      {save.badges.length < badges && <Note>Locked in the game until you have all {badges} badges.</Note>}
      {team.length < size && <Note>You need {size} pets to fight Aetherion</Note>}

      <div className="overflow-hidden rounded-card border border-border bg-card">
        <Fold title="Team" value={`${team.length} of ${size}`} bleed>
          <PetSlots size={size} squad={team} owned={owned} onChange={onTeamChange} />
        </Fold>
      </div>

      <div className="flex flex-col gap-4 rounded-card border border-border bg-card p-4">
        {summary ? (
          <>
            {isStale && <Note>Team changed since this run. Run it again to update the results.</Note>}
            <div className={cn('flex flex-col gap-3', isStale && 'opacity-50')}>
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="h3">Win chance</h2>
                <span className={cn('text-2xl font-bold', summary.winRate >= 0.5 ? 'text-fresh' : 'text-destructive')}>
                  {pct(summary.winRate)}
                </span>
              </div>
              <CompactRows
                rows={[
                  ...(summary.winRate < 0.99 ? [{ label: 'Boss HP left on average', value: fmt(summary.bossHp) }] : []),
                  { label: 'Fight length', value: formatMinSec(summary.seconds / 60) },
                  { label: 'XP for a win', value: `${fmt(xpEach)} per pet` },
                ]}
              />
            </div>
          </>
        ) : (
          <p className="body">
            {team.length ? 'Uses the pets and levels in your save.' : 'Choose at least one pet to start.'}
          </p>
        )}
        {error && (
          <p role="alert" className="body rounded-button border border-destructive p-3 text-destructive">
            Couldn’t run the simulation: {error}
          </p>
        )}
        <Button
          className="w-full"
          disabled={isRunning || team.length === 0}
          onClick={() => {
            setRanWith(teamKey);
            run({ kind: 'ultimate', arena, team: pets, runs });
          }}
        >
          {isRunning && <Loader2 className="size-4 animate-spin" />}
          {isRunning ? 'Running…' : summary ? 'Run again' : 'Start simulation'}
        </Button>
        <RunsRow runs={petRuns.ultimate} />
        <p className="sr-only" aria-live="polite">
          {isRunning ? 'Running simulation.' : summary && `Simulation finished. Win chance ${pct(summary.winRate)}.`}
        </p>
      </div>
    </>
  );
}
