import { cn } from 'cn';
import type { MercenaryEntry } from '@/lib/progress';
import { RAID_FULL_PARTY } from '@/lib/simulator/combat-engine';
import { MAX_MERCENARIES } from '@/lib/simulator/loadout';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

const MAX_PER_TIER = 2;

const TIER_LABELS: Record<MercenaryEntry['tier'], string> = {
  cheap: 'Sellsword',
  seasoned: 'Veteran',
  elite: 'Champion',
};

export function MercenaryPicker({
  mercenaries,
  selectedIds,
  onChange,
}: {
  mercenaries: MercenaryEntry[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
}) {
  const inTier = (tier: MercenaryEntry['tier']) =>
    mercenaries.filter((m) => m.tier === tier && selectedIds.includes(m.id)).length;
  const count = selectedIds.length;

  return (
    <div role="group" aria-label="Mercenaries" className="flex flex-col gap-1.5">
      <p className="pb-1 text-sm text-text-secondary">
        {count === MAX_MERCENARIES
          ? `Full party of ${MAX_MERCENARIES} mercenaries.`
          : `With ${count} of ${MAX_MERCENARIES} mercenaries, the boss hits ×${(RAID_FULL_PARTY / (1 + count)).toFixed(2)} harder and more often.`}
      </p>
      {mercenaries.map((m) => {
        const selected = selectedIds.includes(m.id);
        // Blocked picks stay clickable so the popover can say why.
        const blockedReason = selected
          ? null
          : count >= MAX_MERCENARIES
            ? 'Your party is full. Remove a mercenary to add another.'
            : inTier(m.tier) >= MAX_PER_TIER
              ? `You can only bring ${MAX_PER_TIER} ${TIER_LABELS[m.tier]} mercenaries.`
              : null;
        const className = cn(
          'flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left',
          selected ? 'border-primary bg-accent' : 'border-border',
          blockedReason && 'opacity-50',
        );
        const content = (
          <>
            <span className="body min-w-0 truncate text-foreground">{m.display_name}</span>
            <span className="shrink-0 text-sm text-text-secondary">
              {TIER_LABELS[m.tier]}, {m.combat_style}
            </span>
          </>
        );
        return blockedReason ? (
          <Popover key={m.id}>
            <PopoverTrigger aria-disabled aria-pressed={false} className={className}>
              {content}
            </PopoverTrigger>
            <PopoverContent>{blockedReason}</PopoverContent>
          </Popover>
        ) : (
          <button
            key={m.id}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(selected ? selectedIds.filter((i) => i !== m.id) : [...selectedIds, m.id])}
            className={className}
          >
            {content}
          </button>
        );
      })}
    </div>
  );
}
