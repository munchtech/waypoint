import { Footprints, Shuffle, Sparkles, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { readTrip, type Asked, type Detour } from '../../lib/detour';
import type { RosterMember } from '../../lib/playbook-schema';

// "They're going somewhere else": one line of typing makes a scene of the night (lib/detour). It opens for the DM to
// read; the table goes there with the big button, like any other scene.

const far: [string, number][] = [
  ['Close by', 0],
  ['Half a day', 0.5],
  ['A day', 1],
  ['3 days', 3],
  ['A week', 7],
];
// A row of choices with one picked: read from the words typed, until the DM presses another.
function Pick<T extends string | number>({
  label,
  options,
  value,
  onPick,
}: {
  label: string;
  options: readonly (readonly [string, T])[];
  value: T;
  onPick: (value: T) => void;
}) {
  return (
    <div className="trip-pick" role="group" aria-label={label}>
      <span aria-hidden="true">{label}</span>
      {options.map(([name, v]) => (
        <button type="button" key={v} aria-pressed={v === value} onClick={() => onPick(v)}>
          {name}
        </button>
      ))}
    </div>
  );
}
export function TripPanel({
  party,
  onMake,
}: {
  party: readonly RosterMember[];
  onMake: (asked: Asked) => void;
}) {
  const [text, setText] = useState(''),
    [picked, setPicked] = useState<{ days?: number; whose?: string }>({}),
    read = readTrip(text, party),
    days = picked.days ?? read.days ?? 0,
    whose = picked.whose ?? read.whose ?? '';
  return (
    <form
      className="stage-panel trip-panel"
      data-panel
      aria-label="They’re going somewhere else"
      onSubmit={(e) => {
        e.preventDefault();
        if (read.place) onMake({ place: read.place, days, whose });
      }}
    >
      <label>
        Where are they headed?
        <input
          autoFocus
          value={text}
          maxLength={200}
          autoComplete="off"
          spellCheck={false}
          placeholder="The old lighthouse, two days north"
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <Pick
        label="How far is it?"
        options={far.some(([, n]) => n === days) ? far : [...far, [days + ' days', days] as const]}
        value={days}
        onPick={(n) => setPicked({ ...picked, days: n })}
      />
      {party.length > 0 && (
        <Pick
          label="Whose place is it?"
          options={[['Nobody’s', ''], ...party.map((r) => [r.name.split(/\s+/)[0], r.id] as const)]}
          value={whose}
          onPick={(id) => setPicked({ ...picked, whose: id })}
        />
      )}
      <div className="trip-make">
        <button className="stage-main" disabled={!read.place}>
          <Footprints size={18} aria-hidden="true" />
          Make the trip
        </button>
        <small>It opens for you to read. The players stay where they are.</small>
      </div>
    </form>
  );
}

// What can be done with a trip while it is being read.
export function TripTools({
  trip,
  busy,
  onOther,
  onClaude,
  onDrop,
}: {
  trip: Detour;
  busy: boolean;
  onOther: () => void;
  // Only while Claude is on.
  onClaude?: () => void;
  onDrop: () => void;
}) {
  return (
    <div className="trip-tools" role="group" aria-label="This trip">
      <button type="button" disabled={busy} onClick={onOther}>
        <Shuffle size={16} aria-hidden="true" />
        Something else in the way
      </button>
      {onClaude && (
        <button type="button" disabled={busy} onClick={onClaude}>
          <Sparkles size={16} aria-hidden="true" />
          {busy ? 'Claude is writing…' : trip.ai ? 'Have Claude try again' : 'Have Claude write it'}
        </button>
      )}
      <button type="button" disabled={busy} onClick={onDrop}>
        <Trash2 size={16} aria-hidden="true" />
        Take it out
      </button>
    </div>
  );
}
