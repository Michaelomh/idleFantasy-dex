import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { SunSnow, User, Users, Waves } from 'lucide-react';
import { getBosses, type BossEntry } from '@/lib/progress';
import { ELDER_ISLE_BOSS_IDS } from '@/lib/game/elder-isle';
import { useSessionStorage } from '@/lib/hooks/use-session-storage';
import { LoadingScreen } from '@/components/loading-screen';
import { ContentBadge } from '@/components/content-badge';
import { IconToggleGroup, type IconToggleOption } from '@/components/icon-toggle-group';
import { PageHeader } from '@/components/page-header';
import { bossTitle } from './boss-title';
import { SearchField, ShowFilters } from './list-controls';
import { ListCard, ListRow } from './list-row';

type BossKind = 'solo' | 'raid';

const KIND_OPTIONS: IconToggleOption<BossKind>[] = [
  { value: 'solo', label: 'Solo', icon: User },
  { value: 'raid', label: 'Raid', icon: Users },
];

export function SimulatorBossListPage() {
  const navigate = useNavigate();
  const [bosses, setBosses] = useState<Record<string, BossEntry> | null>(null);
  const [kind, setKind] = useSessionStorage<BossKind>('simulator:boss:kind', 'solo');
  const [query, setQuery] = useState('');
  const [showSeasonal, setShowSeasonal] = useSessionStorage('simulator:boss:show-seasonal', true);
  // Include Elder Isle only covers Progress, so Elder Isle bosses have their own filter here.
  const [showIsle, setShowIsle] = useSessionStorage('simulator:boss:show-isle', true);
  const raid = kind === 'raid';

  useEffect(() => {
    void getBosses().then(setBosses);
  }, []);

  if (!bosses) return <LoadingScreen />;

  const q = query.trim().toLowerCase();
  const level = (b: BossEntry) => b.combat_level_required ?? 1;
  const list = Object.values(bosses)
    .filter(
      (b) =>
        !!b.raid === raid &&
        (raid || showSeasonal || !b.event_key) &&
        (raid || showIsle || !ELDER_ISLE_BOSS_IDS.has(b.id)) &&
        b.display_name.toLowerCase().includes(q),
    )
    .sort((a, b) => level(a) - level(b) || a.display_name.localeCompare(b.display_name));

  return (
    <div className="flex flex-col gap-4 p-4">
      <PageHeader title="Bosses" backLabel="Back to simulator" backPath="/simulator" />
      <IconToggleGroup value={kind} onValueChange={setKind} options={KIND_OPTIONS} className="w-full *:flex-1" />
      <SearchField label="Search bosses" value={query} onChange={setQuery} />
      {!raid && (
        <ShowFilters
          filters={[
            { value: 'seasonal', label: 'Seasonal', icon: SunSnow, on: showSeasonal, set: setShowSeasonal },
            { value: 'isle', label: 'Elder Isle', icon: Waves, on: showIsle, set: setShowIsle },
          ]}
        />
      )}
      <ListCard emptyText={`No bosses match “${query}”.`}>
        {list.map((b) => (
          <ListRow
            key={b.id}
            name={bossTitle(b)}
            level={level(b)}
            onSelect={() => navigate(`/simulator/bosses/${b.id}`)}
          >
            {b.event_key && <ContentBadge variant="seasonal" label="Seasonal Boss" />}
            {ELDER_ISLE_BOSS_IDS.has(b.id) && <ContentBadge variant="elder-isle" label="Elder Isle Boss" alwaysShow />}
          </ListRow>
        ))}
      </ListCard>
    </div>
  );
}
