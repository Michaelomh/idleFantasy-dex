import { Check } from 'lucide-react';
import { cn } from 'cn';
import { ContentBadge } from '@/components/content-badge';

export function CollectionRow({
  label,
  badges = [],
  detail,
  current,
  cap,
  caption,
  done,
  muted,
  elderIsle,
  seasonal,
}: {
  label: string;
  /** Shown beside the label, in the same style as the skill rows' "LVL N" badge. Gold once complete. */
  badges?: { label: string; complete: boolean }[];
  detail?: string;
  current?: number;
  cap?: number;
  caption?: string;
  done: boolean;
  muted?: boolean;
  elderIsle?: boolean;
  seasonal?: boolean;
}) {
  return (
    <div className={cn('flex items-center gap-3 border-b border-border py-3 last:border-b-0', muted && 'opacity-50')}>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="body truncate leading-tight font-normal text-white">{label}</span>
          {badges.map((badge) => (
            <span
              key={badge.label}
              className={cn(
                'label shrink-0 rounded-sm p-1 text-[10px] uppercase',
                badge.complete ? 'bg-primary/20 text-primary' : 'bg-muted text-muted-foreground',
              )}
            >
              {badge.label}
            </span>
          ))}
          {elderIsle && <ContentBadge variant="elder-isle" />}
          {seasonal && <ContentBadge variant="seasonal" />}
        </span>
        {detail && <span className="description truncate leading-tight text-muted-foreground">{detail}</span>}
      </div>
      <div className="flex min-h-10 shrink-0 flex-col items-end justify-center">
        {done ? (
          <Check className="size-5 text-primary" strokeWidth={3} />
        ) : (
          !!cap && (
            <>
              <span className="data font-bold text-foreground">
                <span className="text-2xl leading-0">{current ?? 0}</span>
                <span className="text-xs text-muted-foreground">/{cap}</span>
              </span>
              {caption && (
                <span className="label text-[10px] tracking-wider text-muted-foreground uppercase">{caption}</span>
              )}
            </>
          )
        )}
      </div>
    </div>
  );
}
