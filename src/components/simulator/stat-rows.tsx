import { cn } from 'cn';

/** A value with its 5th to 95th percentile range in lighter text beside it. */
export type RangedValue = { value: string; range?: string };
export type CompactRow = RangedValue & { label: string; hint?: string };

export function CompactRows({ rows, className }: { rows: CompactRow[]; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      {rows.map((r) => (
        <div key={r.label} className="flex items-baseline justify-between gap-4">
          <span className="flex min-w-0 flex-col">
            <span className="body">{r.label}</span>
            {r.hint && <span className="text-xs text-text-secondary">{r.hint}</span>}
          </span>
          <span className="text-right whitespace-nowrap">
            <span className="data font-semibold">{r.value}</span>
            {r.range && <span className="body"> ({r.range})</span>}
          </span>
        </div>
      ))}
    </div>
  );
}
