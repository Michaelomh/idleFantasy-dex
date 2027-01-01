import { canEnchant, enchantLineLabel } from '@/lib/game/enchanting';
import { temperLabels } from '@/lib/game/hard-mode';
import { parseEnchantments } from '@/lib/save-source';
import { ARMOR_SLOTS } from '@/lib/simulator/loadout';
import { humanize } from '@/lib/utils/humanize';
import type { FightSetup } from './use-fight-setup';

export function GearList({ setup: { playerState, data, resolved } }: { setup: FightSetup }) {
  const enchantments = parseEnchantments(playerState.raw.flags.enchantments);
  const upgrades = (id: string) => {
    const lines = canEnchant(id, data.equipment[id]) ? (enchantments[id] ?? []) : [];
    return [...temperLabels(playerState, id, data.equipment[id]), ...lines.map(enchantLineLabel)].join(' · ');
  };
  const rows = [
    { label: 'Weapon', piece: resolved.weapon },
    ...ARMOR_SLOTS.map((slot) => ({
      label: humanize(slot),
      piece: resolved.armour.find((p) => p.slot === slot) ?? null,
    })),
  ];

  return (
    <div className="flex flex-col divide-y divide-border">
      {rows.map(({ label, piece }) => (
        <div key={label} className="grid grid-cols-[76px_1fr] gap-3 py-2">
          <span className="pt-0.5 text-sm text-text-secondary">{label}</span>
          <span className="flex min-w-0 flex-col">
            <span className={piece ? 'body text-foreground' : 'body'}>
              {piece ? (piece.item.display_name ?? humanize(piece.id)) : 'Empty'}
            </span>
            {piece && upgrades(piece.id) && <span className="text-sm text-primary">{upgrades(piece.id)}</span>}
          </span>
        </div>
      ))}
    </div>
  );
}
