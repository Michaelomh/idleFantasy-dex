import { ChevronDown } from 'lucide-react';
import { presetStyle, savedGearPresets } from '@/lib/simulator/loadout';
import { humanize } from '@/lib/utils/humanize';
import { NativeSelectOption } from '@/components/ui/native-select';
import { Note } from './note';
import type { FightSetup } from './use-fight-setup';

const WORN = 'Wearing now';

export function LoadoutPicker({ setup }: { setup: FightSetup }) {
  const { playerState, data, defaults, sel, setSel, resolved, names } = setup;
  const presets = savedGearPresets(playerState);
  if (presets.length === 0) return null;

  const pick = (index: number | null) => {
    const preset = index === null ? null : presets[index];
    const owned = (key: string | null | undefined) => !!key && (playerState.raw.inventory[key] ?? 0) > 0;
    setSel({
      ...sel,
      presetIndex: index,
      weaponSlot: preset ? presetStyle(playerState, preset) : sel.weaponSlot,
      arrowKey: preset && owned(preset.arrow) ? preset.arrow : defaults.arrowKey,
      spellKey: preset?.spell && data.spells[preset.spell] ? preset.spell : defaults.spellKey,
    });
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="relative flex min-h-13 items-center gap-3 rounded-card border border-border bg-card px-4 focus-within:ring-2 focus-within:ring-ring">
        <span className="body font-semibold text-foreground">Loadout</span>
        <span className="body min-w-0 flex-1 truncate text-right">
          {sel.presetIndex === null ? WORN : (presets[sel.presetIndex]?.name ?? WORN)}
        </span>
        <ChevronDown className="size-4 shrink-0 text-text-secondary" />
        {/* The real control, stretched over the row so a tap anywhere opens the phone's own picker. */}
        <select
          aria-label="Loadout"
          value={sel.presetIndex ?? ''}
          onChange={(e) => pick(e.target.value === '' ? null : Number(e.target.value))}
          className="absolute inset-0 size-full cursor-pointer text-base opacity-0"
        >
          <NativeSelectOption value="">{WORN}</NativeSelectOption>
          {presets.map((p, i) => (
            <NativeSelectOption key={i} value={i}>
              {p.name}
            </NativeSelectOption>
          ))}
        </select>
      </div>
      {resolved.skipped.map(({ id, reason }) => {
        const item = names[id] ?? humanize(id);
        return (
          <Note key={id}>
            {reason === 'not-owned' ? `You no longer own ${item}.` : `Your levels are too low for ${item}.`} That slot
            keeps what you’re wearing now.
          </Note>
        );
      })}
    </div>
  );
}
