import { useState } from 'react';
import type { OwnedPet } from '@/lib/simulator/pet-arena';
import { PetPickerSheet } from './pet-picker-sheet';

/** One row per place in the squad. Pets fill from the top, so taking one out moves the rest up. */
export function PetSlots({
  size,
  squad,
  owned,
  canHideMaxed = false,
  onChange,
}: {
  size: number;
  squad: OwnedPet[];
  owned: OwnedPet[];
  /** Level 99 pets gain no XP, so squads that train can hide them. */
  canHideMaxed?: boolean;
  onChange: (ids: string[]) => void;
}) {
  const [slot, setSlot] = useState<number | null>(null);
  const current = slot === null ? undefined : squad[slot];

  const fill = (id: string | null) => {
    const ids: (string | null)[] = squad.map((p) => p.id);
    ids[Math.min(slot ?? ids.length, ids.length)] = id;
    onChange(ids.filter((x) => x !== null));
    setSlot(null);
  };

  return (
    <>
      <div className="flex flex-col divide-y divide-border">
        {Array.from({ length: size }, (_, i) => {
          const pet = squad[i];
          return (
            <button
              key={i}
              type="button"
              aria-haspopup="dialog"
              onClick={() => setSlot(i)}
              className="flex min-h-13 items-center gap-2 px-4 py-2 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset active:bg-accent/40"
            >
              {pet ? (
                <>
                  <span className="min-w-0 truncate text-base font-medium">{pet.name}</span>
                  <span className="label rounded-sm border border-border bg-bg-overlay px-1.5 py-0.5 text-[10px] text-text-secondary">
                    {pet.stats.type}
                  </span>
                  <span className="ml-auto shrink-0 text-base">Level {pet.level}</span>
                </>
              ) : (
                <span className="text-base text-text-secondary">Empty slot</span>
              )}
            </button>
          );
        })}
      </div>
      <PetPickerSheet
        open={slot !== null}
        onClose={() => setSlot(null)}
        current={current}
        choices={owned.filter((p) => !squad.includes(p))}
        canHideMaxed={canHideMaxed}
        onPick={fill}
      />
    </>
  );
}
