import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { getAwakenedBosses, type BossEntry } from '@/lib/progress';
import { LoadingScreen } from '@/components/loading-screen';
import { PageHeader } from '@/components/page-header';
import { bossTitle } from './boss-title';
import { ListCard, ListRow } from './list-row';

export function SimulatorAwakenedListPage() {
  const navigate = useNavigate();
  const [bosses, setBosses] = useState<Record<string, BossEntry> | null>(null);

  useEffect(() => {
    void getAwakenedBosses().then(setBosses);
  }, []);

  if (!bosses) return <LoadingScreen />;

  return (
    <div className="flex flex-col gap-4 p-4">
      <PageHeader title="Awakened" backLabel="Back to simulator" backPath="/simulator" />
      <ListCard>
        {Object.values(bosses).map((b) => (
          <ListRow
            key={b.id}
            name={bossTitle(b)}
            level={b.combat_level_required ?? 1}
            onSelect={() => navigate(`/simulator/awakened/${b.id}`)}
          />
        ))}
      </ListCard>
    </div>
  );
}
