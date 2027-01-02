import { useEffect, useMemo, useState } from 'react';
import { useSessionStorage } from '@/lib/hooks/use-session-storage';
import { usePlayerState } from '@/lib/player/use-player-state';
import { getPetArena, getPets, type PetArenaData, type PetEntry } from '@/lib/progress';
import { parsePetArena } from '@/lib/save-source';
import { ownedPets, type OwnedPet } from '@/lib/simulator/pet-arena';
import { MAX_SQUAD } from '@/lib/simulator/pet-battle';
import { IconToggleGroup } from '@/components/icon-toggle-group';
import { LoadingScreen } from '@/components/loading-screen';
import { PageHeader } from '@/components/page-header';
import { PetAetherion } from './pet-aetherion';
import { PetFights } from './pet-fights';

type Tab = 'zones' | 'trainers' | 'ultimate';
const TABS: { value: Tab; label: string }[] = [
  { value: 'zones', label: 'Pet Arena' },
  { value: 'trainers', label: 'Trainers' },
  { value: 'ultimate', label: 'Aetherion' },
];

/** The pets still owned out of [ids], in order. */
const pick = (owned: OwnedPet[], ids: string[], size: number) =>
  ids.flatMap((id) => owned.find((p) => p.id === id) ?? []).slice(0, size);

export function SimulatorPetsPage() {
  const playerState = usePlayerState();
  const [data, setData] = useState<{ arena: PetArenaData; pets: Record<string, PetEntry> } | null>(null);
  // Keyed by character, so switching characters starts from that save's own squads.
  const storageKey = `simulator:pets:${playerState?.character ?? ''}`;
  const [tab, setTab] = useSessionStorage<Tab>('simulator:pets:tab', 'zones');
  const [squadIds, setSquadIds] = useSessionStorage<string[] | null>(`${storageKey}:squad`, null);
  const [teamIds, setTeamIds] = useSessionStorage<string[] | null>(`${storageKey}:team`, null);

  useEffect(() => {
    void Promise.all([getPetArena(), getPets()]).then(([arena, pets]) => setData({ arena, pets }));
  }, []);

  const owned = useMemo(() => (playerState && data ? ownedPets(playerState, data.pets) : []), [playerState, data]);

  if (!playerState || !data) return <LoadingScreen />;

  const { arena } = data;
  const save = parsePetArena(playerState.raw.flags);

  return (
    <div className="flex flex-col gap-3 p-4">
      <PageHeader title="Pets" backLabel="Back to simulator" backPath="/simulator" />
      <div role="group" aria-label="Kind of fight">
        <IconToggleGroup value={tab} onValueChange={setTab} options={TABS} className="w-full *:flex-1" />
      </div>
      {owned.length === 0 ? (
        <div className="flex flex-col gap-1 rounded-card border border-border bg-card p-4">
          <h2 className="body font-semibold text-foreground">No pets yet</h2>
          <p className="body">
            Pets drop while you train skills and fight bosses. Import your save again once you own one.
          </p>
        </div>
      ) : tab === 'ultimate' ? (
        <PetAetherion
          arena={arena}
          save={save}
          owned={owned}
          team={pick(owned, teamIds ?? save.challengeTeam, arena.ultimate.team_size)}
          onTeamChange={setTeamIds}
          storageKey={`${storageKey}:aetherion`}
        />
      ) : (
        <PetFights
          kind={tab}
          arena={arena}
          save={save}
          owned={owned}
          inventory={playerState.raw.inventory}
          squad={pick(owned, squadIds ?? save.squad, MAX_SQUAD)}
          onSquadChange={setSquadIds}
          storageKey={storageKey}
        />
      )}
    </div>
  );
}
