import { useId } from 'react';
import type { Preference } from '@/lib/app/preferences';
import { usePreference } from '@/lib/hooks/use-preference';
import { fmt } from '@/lib/utils/format-number';
import { IconToggleGroup } from '@/components/icon-toggle-group';

/** "Runs to simulate", remembered on the device. */
export function RunsRow({ runs }: { runs: Preference<number> & { options: number[] } }) {
  const id = useId();
  const [value, setValue] = usePreference(runs);
  return (
    <div className="flex items-center justify-between gap-3">
      <span id={id} className="body">
        Runs to simulate
      </span>
      <div role="group" aria-labelledby={id}>
        <IconToggleGroup
          value={String(value)}
          onValueChange={(v) => setValue(Number(v))}
          options={runs.options.map((n) => ({ value: String(n), label: fmt(n) }))}
        />
      </div>
    </div>
  );
}
