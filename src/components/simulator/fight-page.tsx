import { useEffect, useRef, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { useSessionStorage } from '@/lib/hooks/use-session-storage';
import { useSimulation } from '@/lib/hooks/use-simulation';
import type { SimulationJob } from '@/lib/simulator/run-simulation';
import { fmt, pct } from '@/lib/utils/format-number';
import { Button } from '@/components/ui/button';
import { IconToggleGroup } from '@/components/icon-toggle-group';
import { PageHeader } from '@/components/page-header';
import { CombatStyleTabs } from './combat-style-tabs';
import { FightResults } from './fight-results';
import { Fold } from './fold';
import { GearList } from './gear-list';
import { LoadoutPicker } from './loadout-picker';
import { MoreOptions } from './more-options';
import { Note } from './note';
import type { FightSetup } from './use-fight-setup';

const SAMPLE_OPTIONS = [500, 2000, 5000].map((n) => ({ value: String(n), label: fmt(n) }));

/** What stops a run from starting, whatever the fight is. */
function setupBlocker({ sel, resolved }: FightSetup): string | undefined {
  // Attack works unarmed, like in the game.
  if (!resolved.weapon && sel.weaponSlot !== 'attack') {
    return `You have no ${sel.weaponSlot} weapon in this save. Equip one in the game, then import the save again.`;
  }
  if (resolved.style === 'magic' && !resolved.spell) return 'Pick a spell in More options first.';
  return resolved.invalid ?? undefined;
}

/** The layout every fight page shares: the answer on top, the setup under it. */
export function FightPage({
  title,
  badge,
  backLabel,
  backPath,
  setup,
  buildJob,
  killTarget,
  hiddenDrops = [],
  blocker,
  banner,
  setupRows,
}: {
  title: string;
  badge?: string;
  backLabel: string;
  backPath: string;
  setup: FightSetup;
  buildJob: (samples: number) => SimulationJob;
  /** Trials only: the kills a clear needs. */
  killTarget?: number;
  /** Rare drops and pets this fight can give, left out of the loot. */
  hiddenDrops?: string[];
  /** Why this fight can't start yet, on top of the setup's own reasons. */
  blocker?: string;
  /** Sits between the title and the result: a fight's rules, or the Tower's floor. */
  banner?: ReactNode;
  /** Extra rows above Gear. */
  setupRows?: ReactNode;
}) {
  const { storageKey, data, sel, setSel, defaults, isle, names } = setup;
  const [samples, setSamples] = useSessionStorage(`${storageKey}:runs`, 2000);
  const { summary, isRunning, error, run } = useSimulation(`${storageKey}:result`);
  // The setup a result was run with, to flag it once anything changes. Run count is left out.
  const [ranWith, setRanWith] = useSessionStorage<string | null>(`${storageKey}:ran-with`, null);
  const job = buildJob(0);
  const { kind } = job;
  // The style is added because a style without a weapon resolves to the same unarmed job as Attack.
  const setupKey = JSON.stringify({ ...job, samples: undefined, weaponSlot: sel.weaponSlot });
  const isStale = !!summary && ranWith !== setupKey;
  const disabledReason = blocker ?? setupBlocker(setup);
  const hidden = new Set([...Object.keys(data.pets), ...hiddenDrops]);

  // The result is at the top, so bring it into view once a run finishes.
  const wasRunning = useRef(false);
  useEffect(() => {
    if (wasRunning.current && !isRunning) window.scrollTo({ top: 0, behavior: 'smooth' });
    wasRunning.current = isRunning;
  }, [isRunning]);

  const answer = summary && {
    label: killTarget ? 'Clear chance' : kind === 'boss' ? 'Win chance' : 'Survival chance',
    rate: killTarget ? summary.clearRate : summary.successRate,
  };

  return (
    <div className="flex flex-col gap-3 p-4">
      <PageHeader title={title} badge={badge} backLabel={backLabel} backPath={backPath} />
      {banner}

      <div className="flex flex-col gap-4 rounded-card border border-border bg-card p-4">
        {blocker || !answer ? (
          <p className="body">{blocker ?? `Uses the gear and ${isle ? 'Elder levels' : 'levels'} in your save.`}</p>
        ) : (
          <>
            {isStale && <Note>Setup changed since this run. Run it again to update the results.</Note>}
            <div className={isStale ? 'opacity-50' : undefined}>
              <FightResults
                summary={summary}
                answer={answer}
                kind={kind}
                killTarget={killTarget}
                names={names}
                hidden={hidden}
              />
            </div>
          </>
        )}
        {error && (
          <p role="alert" className="body rounded-button border border-destructive p-3 text-destructive">
            Couldn’t run the simulation: {error}
          </p>
        )}
        <div className="flex flex-col gap-3">
          <Button
            className="w-full"
            onClick={() => {
              setRanWith(setupKey);
              run(buildJob(samples));
            }}
            disabled={isRunning || !!disabledReason}
          >
            {isRunning && <Loader2 className="size-4 animate-spin" />}
            {isRunning ? 'Running…' : summary ? 'Run again' : 'Start simulation'}
          </Button>
          {disabledReason && !blocker && <p className="text-sm text-text-secondary">{disabledReason}</p>}
          <div className="flex items-center justify-between gap-3">
            <span id="sim-runs" className="body">
              Runs to simulate
            </span>
            <div role="group" aria-labelledby="sim-runs">
              <IconToggleGroup
                value={String(samples)}
                onValueChange={(v) => setSamples(Number(v))}
                options={SAMPLE_OPTIONS}
              />
            </div>
          </div>
        </div>
        <p className="sr-only" aria-live="polite">
          {isRunning ? 'Running simulation.' : answer && `Simulation finished. ${answer.label} ${pct(answer.rate)}.`}
        </p>
      </div>

      <LoadoutPicker setup={setup} />
      <CombatStyleTabs
        style={sel.weaponSlot}
        onChange={(weaponSlot) =>
          setSel({
            ...sel,
            weaponSlot,
            // Leaving a saved loadout also drops the arrow and spell it brought.
            ...(sel.presetIndex !== null && {
              presetIndex: null,
              arrowKey: defaults.arrowKey,
              spellKey: defaults.spellKey,
            }),
          })
        }
      />
      <div className="divide-y divide-border overflow-hidden rounded-card border border-border bg-card">
        {setupRows}
        <Fold title="Gear">
          <GearList setup={setup} />
        </Fold>
        <Fold title="More options">
          <MoreOptions setup={setup} />
        </Fold>
      </div>
    </div>
  );
}
