import { useState } from 'react';
import { cn } from 'cn';
import type { SimulationJob, SimulationSummary } from '@/lib/simulator/run-simulation';
import { formatMinSec } from '@/lib/utils/duration';
import { fmt, formatNumber, pct } from '@/lib/utils/format-number';
import { humanize } from '@/lib/utils/humanize';
import { Fold } from './fold';
import { CompactRows, type CompactRow, type RangedValue } from './stat-rows';

const SKILL_ORDER = ['attack', 'strength', 'ranged', 'magic', 'defense', 'hitpoints', 'prayer'];
const skillLabel = (s: string) => (s === 'defense' ? 'Defence' : humanize(s));

type Range = { mean: number; p5: number; p95: number };

/**
 * Average plus its 5th to 95th percentile. The range is left out when both ends are the same
 * (e.g. "0 - 0" when most runs get none and a few lucky ones lift the average).
 */
function ranged(r: Range, mean: (v: number) => string, bound: (v: number) => string = mean): RangedValue {
  const [lo, hi] = [bound(r.p5), bound(r.p95)];
  return { value: mean(r.mean), range: lo === hi ? undefined : `${lo} - ${hi}` };
}

const whole = (v: number) => fmt(v);
const twoDp = (v: number) => v.toFixed(2);
const compact = (v: number) => (Math.abs(v) < 100_000 ? fmt(v) : formatNumber(Math.round(v)));

export function FightResults({
  summary,
  answer: { label, rate },
  kind,
  killTarget,
  names,
  hidden,
}: {
  summary: SimulationSummary;
  /** The one number the page answers with. */
  answer: { label: string; rate: number };
  kind: SimulationJob['kind'];
  killTarget?: number;
  names: Record<string, string>;
  /** Rare drops and pets, left out of the results. */
  hidden: Set<string>;
}) {
  const [openFolds, setOpenFolds] = useState<string[]>([]);
  const name = (k: string) => names[k] ?? humanize(k);

  const food = Object.entries(summary.food)
    .map(([k, v]) => `${fmt(v, 1)}x ${name(k).replace(/^Cooked /, '')}`)
    .join(', ');
  const overview: CompactRow[] = [
    ...(killTarget
      ? [
          { label: 'Kills', value: `${fmt(summary.killsTotal.mean)} of ${fmt(killTarget)}` },
          { label: 'Survival chance', value: pct(summary.successRate) },
        ]
      : []),
    { label: 'Time', ...ranged(summary.minutes, formatMinSec) },
    { label: 'Food eaten', value: food || 'None' },
    ...Object.entries(summary.arrows).map(([k, v]) => ({
      label: 'Arrows used',
      value: `${fmt(v)}x ${name(k)}`,
      hint: `You get ${fmt(summary.arrowsReclaimed[k] ?? 0)} back`,
    })),
    ...(summary.runes > 0
      ? [{ label: 'Runes used', value: fmt(summary.runes), hint: `You get ${fmt(summary.runesReclaimed)} back` }]
      : []),
  ];

  const kills: CompactRow[] = Object.entries(summary.kills)
    .sort(([, a], [, b]) => b.mean - a.mean)
    .map(([k, r]) => ({ label: name(k), ...ranged(r, (v) => fmt(v, v < 1 ? 2 : v < 10 ? 1 : 0), whole) }));
  const loot: CompactRow[] = [
    ...Object.entries(summary.items)
      .filter(([k]) => !hidden.has(k))
      .sort(([, a], [, b]) => b.mean - a.mean)
      .map(([k, r]) => ({ label: name(k), ...ranged(r, twoDp, whole) })),
    ...(summary.coins.mean > 0 ? [{ label: 'Coins', ...ranged(summary.coins, whole) }] : []),
  ];
  const xp: CompactRow[] = [
    { label: 'Total', ...ranged(summary.xpTotal, compact) },
    ...Object.keys(summary.xp)
      .sort((a, b) => SKILL_ORDER.indexOf(a) - SKILL_ORDER.indexOf(b))
      .map((s) => ({ label: skillLabel(s), ...ranged(summary.xp[s], compact) })),
  ];
  const folds = [
    ...(kind === 'boss' ? [] : [{ title: 'Kills', rows: kills }]),
    { title: 'Loot', rows: loot },
    { title: 'XP', rows: xp },
  ];

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 className="h3">{label}</h2>
          <strong
            className={cn(
              'text-2xl font-bold',
              rate >= 0.5 ? 'text-fresh' : rate >= 0.15 ? 'text-aging' : 'text-destructive',
            )}
          >
            {pct(rate)}
          </strong>
        </div>
        {kind === 'boss' && summary.timeoutRate > 0 && (
          <p className="text-sm text-text-secondary">
            {pct(summary.timeoutRate)} run out of time. The winner is decided by the HP each side has left.
          </p>
        )}
      </div>
      <CompactRows rows={overview} />
      <div className="divide-y divide-border border-t border-border">
        {folds.map(({ title, rows }) => (
          <Fold
            key={title}
            title={title}
            flush
            onOpenChange={(open) => setOpenFolds((f) => (open ? [...f, title] : f.filter((t) => t !== title)))}
          >
            {rows.length > 0 ? <CompactRows rows={rows} /> : <span className="body">None</span>}
          </Fold>
        ))}
      </div>
      {openFolds.length > 0 && (
        <p className="text-sm text-text-secondary">
          Averages over {fmt(summary.samples)} simulated runs. The range in brackets is where 90% of runs land.
        </p>
      )}
    </div>
  );
}
