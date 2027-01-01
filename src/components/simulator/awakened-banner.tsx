import { skillIcon } from '@/lib/game/skill-icons';
import type { AwakenedMechanics } from '@/lib/progress';
import { Note } from './note';

/** An Awakened boss's weakness and rules, in the game's own wording (awakened_* in strings.xml). */
export function AwakenedBanner({ rules }: { rules: AwakenedMechanics }) {
  const weak = rules.weak_style;
  const lines = [
    rules.enrage_minute && `Enrages from minute ${rules.enrage_minute}.`,
    rules.add_every_minutes && `Minions every ${rules.add_every_minutes} min heal it until killed.`,
    rules.burst_every_attacks && 'Crushing blows that can’t be dodged.',
    ...(rules.phases ?? []).map((p) => `Resists ${p.resist_style} below ${p.below_hp_pct}% HP.`),
  ];
  return (
    <Note
      title={weak ? `Weak to ${weak}` : 'No weakness'}
      icon={
        weak && (
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-notice-border">
            <img src={skillIcon(weak === 'melee' ? 'attack' : weak)} alt="" className="size-7.5" />
          </span>
        )
      }
    >
      {lines.filter(Boolean).join(' ')}
    </Note>
  );
}
