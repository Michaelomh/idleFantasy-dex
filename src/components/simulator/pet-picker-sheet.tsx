import { useState } from 'react';
import { BowArrow, Sword, WandSparkles, X, type LucideIcon } from 'lucide-react';
import type { OwnedPet } from '@/lib/simulator/pet-arena';
import { humanize } from '@/lib/utils/humanize';
import { Sheet, SheetClose, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { Toggle } from '@/components/ui/toggle';

const TYPES: { value: string; label: string; icon?: LucideIcon }[] = [
  { value: 'all', label: 'All' },
  { value: 'melee', label: 'Melee', icon: Sword },
  { value: 'ranged', label: 'Ranged', icon: BowArrow },
  { value: 'magic', label: 'Magic', icon: WandSparkles },
];
const TOP_TIERS = ['legendary', 'mythic'];
const CHIP =
  'h-8 gap-1.5 rounded-full px-3 data-pressed:border-primary data-pressed:bg-primary data-pressed:text-primary-foreground';

/** The sheet closes when it's dragged down, so keep a scroll in the list from counting as that drag. */
function keepScrollFromDragging(list: HTMLDivElement | null) {
  if (!list) return;
  const stop = (e: PointerEvent) => e.stopPropagation();
  list.addEventListener('pointerdown', stop);
  return () => list.removeEventListener('pointerdown', stop);
}

function Stars({ pet }: { pet: OwnedPet }) {
  if (pet.maxAscension === 0) return null;
  return (
    <span role="img" aria-label={`${pet.ascension} of ${pet.maxAscension} ascensions`} className="ml-1 tracking-wide">
      {'★'.repeat(pet.ascension)}
      {'☆'.repeat(pet.maxAscension - pet.ascension)}
    </span>
  );
}

export function PetPickerSheet({
  open,
  onClose,
  current,
  choices,
  canHideMaxed,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  /** The pet in the slot being changed, if any. */
  current?: OwnedPet;
  choices: OwnedPet[];
  canHideMaxed: boolean;
  /** Null takes the current pet out. */
  onPick: (id: string | null) => void;
}) {
  const [type, setType] = useState('all');
  const [fullyAscended, setFullyAscended] = useState(false);
  const [hideMaxed, setHideMaxed] = useState(false);

  const shown = choices.filter(
    (p) =>
      (type === 'all' || p.stats.type === type) &&
      // Pets that can't ascend are already at least this strong, so they count too.
      (!fullyAscended || TOP_TIERS.includes(p.tier)) &&
      (!canHideMaxed || !hideMaxed || p.level < 99),
  );

  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent side="bottom" className="h-[80dvh]! gap-0">
        <div className="flex flex-col gap-3 p-4">
          <div className="flex items-center gap-4">
            <SheetTitle className="h3 min-w-0 flex-1 truncate">
              {current ? `Change ${current.name}` : 'Choose a pet'}
            </SheetTitle>
            {current && (
              <button type="button" onClick={() => onPick(null)} className="py-2 text-sm font-semibold text-primary">
                Remove
              </button>
            )}
            <SheetClose aria-label="Close" className="-my-2 py-2 pl-2 text-text-secondary">
              <X className="size-5" />
            </SheetClose>
          </div>
          <div role="group" aria-label="Filter pets" className="flex flex-wrap gap-1.5">
            {TYPES.map(({ value, label, icon: Icon }) => (
              <Toggle
                key={value}
                variant="outline"
                size="sm"
                className={CHIP}
                pressed={type === value}
                onPressedChange={() => setType(value)}
              >
                {Icon && <Icon className="size-4" />}
                {label}
              </Toggle>
            ))}
            <Toggle
              variant="outline"
              size="sm"
              className={CHIP}
              pressed={fullyAscended}
              onPressedChange={setFullyAscended}
            >
              Fully ascended
            </Toggle>
            {canHideMaxed && (
              <Toggle variant="outline" size="sm" className={CHIP} pressed={hideMaxed} onPressedChange={setHideMaxed}>
                Hide level 99
              </Toggle>
            )}
          </div>
        </div>
        <div
          ref={keepScrollFromDragging}
          className="flex min-h-0 flex-1 flex-col divide-y divide-border overflow-y-auto overscroll-contain border-t border-border pb-6"
        >
          {shown.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onPick(p.id)}
              className="flex min-h-15 shrink-0 items-center gap-3 px-4 py-2.5 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset active:bg-accent/40"
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-base font-medium">{p.name}</span>
                <span className="text-sm text-text-secondary">
                  {humanize(p.tier)} · {humanize(p.stats.type)}
                  <Stars pet={p} />
                </span>
              </span>
              <span className="data shrink-0">Lv {p.level}</span>
            </button>
          ))}
          {shown.length === 0 && <p className="body p-4">No other pets to show. Change the filters to see more.</p>}
        </div>
      </SheetContent>
    </Sheet>
  );
}
