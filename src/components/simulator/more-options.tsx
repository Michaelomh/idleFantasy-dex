import { FOOD_EAT_CAP } from '@/lib/simulator/combat-engine';
import { KNOWN_ARROWS } from '@/lib/simulator/combat-tables';
import { bestOwnedArrow, foodHealValues, type Selections } from '@/lib/simulator/resolve-inputs';
import { humanize } from '@/lib/utils/humanize';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Note } from './note';
import type { FightSetup } from './use-fight-setup';

const EAT_THRESHOLDS = [10, 20, 30, 40, 50, 60, 70, 80, 90];

const EAT_ORDERS = [
  { key: 'descending', label: 'Highest heal first' },
  { key: 'ascending', label: 'Lowest heal first' },
  { key: 'least_quantity', label: 'Smallest stack first' },
];

function SelectField({
  label,
  value,
  onChange,
  options,
  children,
}: {
  label: string;
  value: string | number;
  onChange: (value: string) => void;
  options: { key: string | number; label: string }[];
  children?: React.ReactNode;
}) {
  const id = `sim-${label.toLowerCase().replaceAll(' ', '-')}`;
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="body font-semibold text-foreground">
        {label}
      </Label>
      <NativeSelect
        id={id}
        className="w-full min-w-0 *:data-[slot=native-select]:h-11 *:data-[slot=native-select]:text-base"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map((o) => (
          <NativeSelectOption key={o.key} value={o.key}>
            {o.label}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      {children}
    </div>
  );
}

const NONE = { key: '', label: 'None' };

export function MoreOptions({ setup: { playerState, data, sel, setSel, resolved } }: { setup: FightSetup }) {
  const set = <K extends keyof Selections>(key: K, value: Selections[K]) => setSel({ ...sel, [key]: value });
  const inv = (key: string) => playerState.raw.inventory[key] ?? 0;

  const foods = foodHealValues(data.cooking).sort((a, b) => b.heal - a.heal);
  const food = Object.keys(sel.food)[0] ?? '';
  const autoArrow = bestOwnedArrow(playerState);
  const autoArrowName = KNOWN_ARROWS.find((a) => a.key === autoArrow)?.displayName ?? humanize(autoArrow);
  const spells = Object.entries(data.spells).sort(([, a], [, b]) => a.magic_level_required - b.magic_level_required);
  const potions = Object.entries(data.herblore)
    .filter(([, r]) => r.effects && Object.keys(r.effects).length > 0)
    .flatMap(([key, r]) => [
      { key, label: `${r.display_name} (${inv(key)} owned)` },
      { key: `enhanced_${key}`, label: `Enhanced ${r.display_name} (${inv(`enhanced_${key}`)} owned)` },
    ]);

  return (
    <div className="flex flex-col gap-3.5">
      <SelectField
        label="Food"
        value={food}
        // A food you don't own is tested as if you had a full run's worth.
        onChange={(key) => set('food', key ? { [key]: inv(key) || FOOD_EAT_CAP } : {})}
        options={[
          NONE,
          ...foods.map((f) => ({
            key: f.key,
            label: `${f.name.replace(/^Cooked /, '')} (heals ${resolved.foodHeal[f.key]})`,
          })),
        ]}
      >
        {!food && <Note>No food selected. You won’t heal during the run.</Note>}
        {food && inv(food) === 0 && (
          <p className="text-sm text-text-secondary">You own none, so {FOOD_EAT_CAP} are assumed.</p>
        )}
      </SelectField>

      {resolved.style === 'ranged' && (
        <SelectField
          label="Arrows"
          value={sel.arrowKey ?? ''}
          onChange={(key) => set('arrowKey', key || null)}
          options={[
            { key: '', label: `Auto (${autoArrow ? autoArrowName : 'none owned'})` },
            ...[...KNOWN_ARROWS]
              .reverse()
              .map((a) => ({ key: a.key, label: `${a.displayName} (+${a.strengthBonus})` })),
          ]}
        >
          {!sel.arrowKey && !autoArrow && <Note>You have no arrows. Ranged attacks will deal 0 damage.</Note>}
        </SelectField>
      )}

      {resolved.style === 'magic' && (
        <SelectField
          label="Spell"
          value={sel.spellKey ?? ''}
          onChange={(key) => set('spellKey', key || null)}
          options={[
            NONE,
            ...spells.map(([key, s]) => ({
              key,
              label: `${s.display_name} (Magic ${s.magic_level_required}, max hit ${s.max_hit})`,
            })),
          ]}
        >
          {resolved.warnings.map((w) => (
            <Note key={w}>{w}</Note>
          ))}
        </SelectField>
      )}

      <SelectField
        label="Potion"
        value={sel.potionKey ?? ''}
        onChange={(key) => set('potionKey', key || null)}
        options={[NONE, ...potions]}
      />
      <SelectField
        label="Eat below HP"
        value={sel.eatThresholdPct}
        onChange={(v) => set('eatThresholdPct', Number(v))}
        options={EAT_THRESHOLDS.map((t) => ({ key: t, label: `${t}%` }))}
      />
      <SelectField label="Eat order" value={sel.eatOrder} onChange={(v) => set('eatOrder', v)} options={EAT_ORDERS} />
    </div>
  );
}
