'use client';
import type { Campaign, Session } from '../lib/campaign';
import { isKept, keepable, setKept } from '../lib/kept-plays';
import { count } from '../lib/plural';

// Wrap up: the scenes nobody reached and the cards that didn't happen, kept for a later session (lib/kept-plays).
export default function KeepForLater({
  campaign,
  session,
  opened,
  update,
}: {
  campaign: Campaign;
  session: Session;
  opened: readonly string[];
  update: (fn: (c: Campaign) => Campaign) => void;
}) {
  const { scenes, cards } = keepable(campaign, session, opened);
  if (!scenes.length && !cards.length) return null;
  const toggle = (ids: string[], on: boolean) => update((c) => setKept(c, session.id, ids, on));
  const row = (key: string, label: string, ids: string[], note: string) => (
    <li key={key}>
      <label className="check-label">
        <input
          type="checkbox"
          checked={ids.every((id) => isKept(campaign, id))}
          onChange={(e) => toggle(ids, e.target.checked)}
        />
        <span>
          {label}
          <small className="muted"> · {note}</small>
        </span>
      </label>
    </li>
  );
  return (
    <div className="keep-later" role="group" aria-label="Keep for a later session">
      <h3>Didn’t get to</h3>
      <p className="tiny muted">
        Tick what to keep. It waits at the top of Paths next session until you play it or drop it.
      </p>
      <ul>
        {scenes.map((g) =>
          row(
            g.scene || '-',
            g.scene || 'Cards with no scene',
            g.plays.map((p) => p.id),
            'nothing recorded · ' + count(g.plays.length, 'card'),
          ),
        )}
        {cards.map((p) => row(p.id, p.title, [p.id], 'opened, didn’t happen'))}
      </ul>
    </div>
  );
}
