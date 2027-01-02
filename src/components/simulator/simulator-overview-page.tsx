import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { Castle, Flame, Medal, MountainSnow, PawPrint, Skull, type LucideIcon } from 'lucide-react';
import {
  getAwakenedBosses,
  getBosses,
  getDungeons,
  getPetArena,
  getTrialsDungeons,
  type DungeonEntry,
} from '@/lib/progress';
import { TRIALS_MARK_CLEARS, trialsName } from '@/lib/game/hard-mode';
import { includeTrials } from '@/lib/app/preferences';
import { usePreference } from '@/lib/hooks/use-preference';
import { usePlayerState } from '@/lib/player/use-player-state';
import { parseHardMode, type PlayerState } from '@/lib/save-source';
import { nextTowerFloor } from '@/lib/simulator/tower';
import { LoadingScreen } from '@/components/loading-screen';

type Tile = { path: string; title: string; status: string; icon: LucideIcon; trials?: boolean };
type Counts = {
  dungeons: number;
  bosses: number;
  awakened: number;
  trials: DungeonEntry[];
  zones: number;
  trainers: number;
};

function nextTrial(ps: PlayerState, trials: DungeonEntry[]): string {
  const { clears, marks } = parseHardMode(ps.raw.featureState);
  const next = trials.find((t) => !marks.includes(t.name));
  return next
    ? `Next: ${trialsName(next.name)} (${Math.min(clears[next.name] ?? 0, TRIALS_MARK_CLEARS)}/${TRIALS_MARK_CLEARS})`
    : `All ${trials.length} Marks earned`;
}

export function SimulatorOverviewPage() {
  const navigate = useNavigate();
  const playerState = usePlayerState();
  const [showTrials] = usePreference(includeTrials);
  const [counts, setCounts] = useState<Counts | null>(null);

  useEffect(() => {
    void Promise.all([getDungeons(), getBosses(), getAwakenedBosses(), getTrialsDungeons(), getPetArena()]).then(
      ([dungeons, bosses, awakened, trials, arena]) =>
        setCounts({
          dungeons: Object.keys(dungeons).length,
          bosses: Object.keys(bosses).length,
          awakened: Object.keys(awakened).length,
          trials: Object.values(trials).sort((a, b) => a.recommended_level - b.recommended_level),
          zones: arena.zones.length,
          trainers: arena.trainers.length,
        }),
    );
  }, []);

  if (!playerState || !counts) return <LoadingScreen />;

  const tiles: Tile[] = [
    { path: '/simulator/dungeon', title: 'Dungeons', status: `${counts.dungeons} dungeons`, icon: MountainSnow },
    {
      path: '/simulator/trials',
      title: 'Trials',
      status: nextTrial(playerState, counts.trials),
      icon: Medal,
      trials: true,
    },
    { path: '/simulator/bosses', title: 'Bosses', status: `${counts.bosses} bosses`, icon: Skull },
    { path: '/simulator/awakened', title: 'Awakened', status: `${counts.awakened} bosses`, icon: Flame, trials: true },
    {
      path: '/simulator/infinity-tower',
      title: 'Infinity Tower',
      status: `Next: floor ${nextTowerFloor(playerState)}`,
      icon: Castle,
    },
    {
      path: '/simulator/pets',
      title: 'Pet Arena',
      status: `${counts.zones} wild zones, ${counts.trainers} trainers`,
      icon: PawPrint,
    },
  ];

  return (
    <div className="flex flex-col gap-4 p-4">
      <h1 className="h1">Simulator</h1>
      <div className="grid grid-cols-2 gap-3">
        {tiles
          .filter((t) => showTrials || !t.trials)
          .map(({ path, title, status, icon: Icon }) => (
            <button
              key={path}
              type="button"
              onClick={() => navigate(path)}
              className="flex min-h-34 flex-col justify-between gap-5 rounded-card border border-border bg-card p-4 text-left active:bg-accent/40"
            >
              <Icon className="size-7 shrink-0 text-primary" />
              <span className="flex flex-col gap-0.5">
                <span className="text-base font-semibold">{title}</span>
                <span className="text-sm text-text-secondary">{status}</span>
              </span>
            </button>
          ))}
      </div>
    </div>
  );
}
