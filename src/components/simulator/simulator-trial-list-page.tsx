import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { getTrialsDungeons, type DungeonEntry } from '@/lib/progress';
import { trialsName } from '@/lib/game/hard-mode';
import { LoadingScreen } from '@/components/loading-screen';
import { PageHeader } from '@/components/page-header';
import { SearchField } from './list-controls';
import { ListCard, ListRow } from './list-row';

export function SimulatorTrialListPage() {
  const navigate = useNavigate();
  const [trials, setTrials] = useState<Record<string, DungeonEntry> | null>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    void getTrialsDungeons().then(setTrials);
  }, []);

  if (!trials) return <LoadingScreen />;

  const q = query.trim().toLowerCase();
  const list = Object.values(trials)
    .filter((t) => trialsName(t.name).toLowerCase().includes(q))
    .sort((a, b) => a.recommended_level - b.recommended_level);

  return (
    <div className="flex flex-col gap-4 p-4">
      <PageHeader title="Trials" backLabel="Back to simulator" backPath="/simulator" />
      <SearchField label="Search trials" value={query} onChange={setQuery} />
      <ListCard emptyText={`No trials match “${query}”.`}>
        {list.map((t) => (
          <ListRow
            key={t.name}
            name={trialsName(t.name)}
            level={t.recommended_level}
            onSelect={() => navigate(`/simulator/trials/${t.name}`)}
          />
        ))}
      </ListCard>
    </div>
  );
}
