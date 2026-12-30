import { Check } from 'lucide-react';
import type { Play } from '../lib/playbook';

// Plays that may have happened without being recorded: one click records each, and the rest are waved away together.
export default function MissedPlays({
  title,
  plays,
  label = (p) => p.title,
  onRecord,
  onDone,
}: {
  title: string;
  plays: readonly Play[];
  // What each is called here, where its title is too long.
  label?: (play: Play) => string;
  onRecord: (play: Play) => void;
  onDone: () => void;
}) {
  if (!plays.length) return null;
  return (
    <div className="missed-plays" role="group" aria-label={title}>
      <strong>{title}</strong>
      <span className="missed-list">
        {plays.map((p) => (
          <button
            key={p.id}
            type="button"
            className="button small"
            title={'Record it: ' + p.title}
            onClick={() => onRecord(p)}
          >
            <Check size={13} /> {label(p)}
          </button>
        ))}
        <button type="button" className="text-button" onClick={onDone}>
          {plays.length === 1 ? 'No' : 'None of these'}
        </button>
      </span>
    </div>
  );
}
