import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { Compass, SunSnow } from 'lucide-react';
import { getDungeons, getSeasonalEvents, type DungeonEntry, type SeasonalEventEntry } from '@/lib/progress';
import { REGION_OPTIONS, type Region } from '@/lib/app/preferences';
import { ELDER_ISLE_DUNGEON_IDS } from '@/lib/game/elder-isle';
import { loreUnlockLabel } from '@/lib/game/lore-unlocks';
import { useSessionStorage } from '@/lib/hooks/use-session-storage';
import { humanize } from '@/lib/utils/humanize';
import { LoadingScreen } from '@/components/loading-screen';
import { ContentBadge } from '@/components/content-badge';
import { IconToggleGroup } from '@/components/icon-toggle-group';
import { PageHeader } from '@/components/page-header';
import { SearchField, ShowFilters } from './list-controls';
import { ListCard, ListRow } from './list-row';

export function SimulatorDungeonListPage() {
  const navigate = useNavigate();
  const [dungeons, setDungeons] = useState<Record<string, DungeonEntry> | null>(null);
  const [events, setEvents] = useState<Record<string, SeasonalEventEntry> | null>(null);
  const [region, setRegion] = useSessionStorage<Region>('simulator:dungeon:region', 'mainland');
  const [query, setQuery] = useState('');
  const [showSeasonal, setShowSeasonal] = useSessionStorage('simulator:dungeon:show-seasonal', true);
  const [showLore, setShowLore] = useSessionStorage('simulator:dungeon:show-lore', true);
  // Include Elder Isle only covers Progress, so the Elder Isle tab is always available here.
  const isle = region === 'elder';

  useEffect(() => {
    void getDungeons().then(setDungeons);
    void getSeasonalEvents().then(setEvents);
  }, []);

  if (!dungeons || !events) return <LoadingScreen />;

  const q = query.trim().toLowerCase();
  const list = Object.values(dungeons)
    .filter(
      (d) =>
        ELDER_ISLE_DUNGEON_IDS.has(d.name) === isle &&
        (isle || showSeasonal || !d.event_key) &&
        (isle || showLore || !d.lore_unlock_only) &&
        d.display_name.toLowerCase().includes(q),
    )
    .sort((a, b) => a.recommended_level - b.recommended_level || a.display_name.localeCompare(b.display_name));

  return (
    <div className="flex flex-col gap-4 p-4">
      <PageHeader title="Dungeons" backLabel="Back to simulator" backPath="/simulator" />
      <IconToggleGroup value={region} onValueChange={setRegion} options={REGION_OPTIONS} className="w-full *:flex-1" />
      <SearchField label="Search dungeons" value={query} onChange={setQuery} />
      {!isle && (
        <ShowFilters
          filters={[
            { value: 'seasonal', label: 'Seasonal', icon: SunSnow, on: showSeasonal, set: setShowSeasonal },
            { value: 'lore', label: 'Expedition', icon: Compass, on: showLore, set: setShowLore },
          ]}
        />
      )}
      <ListCard emptyText={`No dungeons match “${query}”.`}>
        {list.map((d) => (
          <ListRow
            key={d.name}
            name={d.display_name}
            level={d.recommended_level}
            onSelect={() => navigate(`/simulator/dungeon/${d.name}`)}
          >
            {d.event_key && (
              <ContentBadge
                variant="seasonal"
                label={`Seasonal - ${events[d.event_key]?.display_name ?? humanize(d.event_key)}`}
              />
            )}
            {d.lore_unlock_only && <ContentBadge variant="lore-unlock" label={loreUnlockLabel(d.name)} />}
          </ListRow>
        ))}
      </ListCard>
    </div>
  );
}
