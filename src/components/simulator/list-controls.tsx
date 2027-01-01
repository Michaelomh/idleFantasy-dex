import { Search, type LucideIcon } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';

export function SearchField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={label}
        aria-label={label}
        className="h-11 rounded-button pl-9"
      />
    </div>
  );
}

export type ShowFilter = { value: string; label: string; icon: LucideIcon; on: boolean; set: (on: boolean) => void };

export function ShowFilters({ filters }: { filters: ShowFilter[] }) {
  return (
    <ToggleGroup
      multiple
      aria-label="Show"
      value={filters.filter((f) => f.on).map((f) => f.value)}
      onValueChange={(values) => {
        for (const f of filters) if (values.includes(f.value) !== f.on) f.set(!f.on);
      }}
      className="flex flex-wrap gap-1.5"
    >
      {filters.map(({ value, label, icon: Icon }) => (
        <ToggleGroupItem
          key={value}
          value={value}
          variant="outline"
          size="sm"
          className="h-8 gap-1.5 rounded-full px-3 data-pressed:border-primary data-pressed:bg-primary data-pressed:text-primary-foreground"
        >
          <Icon className="size-4" />
          {label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
