'use client';
import { useEffect, useEffectEvent, useState } from 'react';
import { History, RotateCcw } from 'lucide-react';
import { appFetch } from '../lib/transport';
import { count } from '../lib/plural';
type Point = {
  id: number;
  created: number;
  reason: 'opened' | 'autosave' | 'update';
  campaigns: { name: string; sessions: number }[];
  bytes: number;
};
// "Today 14:05", "Yesterday 09:12", "20 Oct 14:05": enough to pick the moment before a mistake.
function pointTime(time: number, now = Date.now()) {
  const d = new Date(time),
    day = (t: number) => new Date(t).toDateString(),
    clock = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  if (day(time) === day(now)) return 'Today ' + clock;
  if (day(time) === day(now - 86400000)) return 'Yesterday ' + clock;
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ' ' + clock;
}
const names = (p: Point) => {
  const shown = p.campaigns
    .slice(0, 3)
    .map((c) => c.name)
    .join(', ');
  return p.campaigns.length > 3
    ? shown + ' and ' + count(p.campaigns.length - 3, 'more', 'more')
    : shown;
};
export default function RestorePoints({
  opening = false,
  disabled,
  onRestore,
  onError,
  onNotice,
}: {
  // On the opening screen a restore point opens in place of the save, rather than being added as a copy.
  opening?: boolean;
  disabled: boolean;
  onRestore: (data: unknown, label: string) => void;
  onError: (message: string) => void;
  onNotice: (message: string) => void;
}) {
  const [points, setPoints] = useState<Point[] | null>(null),
    [busy, setBusy] = useState(0);
  const reportError = useEffectEvent(onError);
  useEffect(() => {
    let live = true;
    appFetch('/api/restore-points')
      .then(async (r) => {
        const data = (await r.json()) as { points?: Point[]; error?: string };
        if (!r.ok || !data.points) throw new Error(data.error || 'Restore points are unavailable.');
        if (live) setPoints(data.points);
      })
      .catch((e) => {
        if (live) {
          setPoints([]);
          reportError(e instanceof Error ? e.message : 'Restore points are unavailable.');
        }
      });
    return () => {
      live = false;
    };
  }, []);
  async function act(point: Point, action: 'read' | 'export') {
    setBusy(point.id);
    try {
      const r = await appFetch('/api/restore-points/' + action, {
        method: 'POST',
        body: JSON.stringify({ id: point.id }),
      });
      const data = (await r.json()) as { error?: string; saved?: boolean };
      if (!r.ok) throw new Error(data.error || 'That restore point could not be read.');
      if (action === 'read') onRestore(data, pointTime(point.created));
      else if (data.saved)
        onNotice('Restore point from ' + pointTime(point.created) + ' exported.');
    } catch (e) {
      onError(e instanceof Error ? e.message : 'That restore point could not be read.');
    } finally {
      setBusy(0);
    }
  }
  return (
    <section className="restore-points" aria-labelledby="restore-points-title">
      <h3 id="restore-points-title">
        <History size={16} /> Restore points
      </h3>
      <p className="tiny muted">
        Waypoint keeps a copy of all campaigns when it opens and, while you edit, at most every 15
        minutes, taken just before the change. It keeps the newest 24, then one a day for two weeks.
        {!opening && ' Restoring adds copies and leaves your current campaigns unchanged.'}
      </p>
      {points === null ? (
        <p className="tiny muted">Loading restore points…</p>
      ) : points.length ? (
        <ul className="restore-list">
          {points.map((p) => {
            const when = pointTime(p.created);
            return (
              <li key={p.id}>
                <div>
                  <strong>{when}</strong>
                  <span>
                    {(p.reason === 'opened'
                      ? 'When Waypoint opened'
                      : p.reason === 'update'
                        ? 'Before a campaign update'
                        : 'Before further edits') +
                      ' · ' +
                      (names(p) || 'No campaigns')}
                  </span>
                </div>
                <button
                  className="button"
                  disabled={disabled || busy > 0}
                  aria-label={
                    (opening ? 'Open' : 'Restore copy of') + ' the campaigns saved ' + when
                  }
                  onClick={() => void act(p, 'read')}
                >
                  <RotateCcw size={14} />{' '}
                  {busy === p.id ? 'Restoring…' : opening ? 'Open' : 'Restore copy'}
                </button>
                <button
                  className="text-button"
                  disabled={busy > 0}
                  aria-label={'Export campaigns saved ' + when}
                  onClick={() => void act(p, 'export')}
                >
                  Export
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="tiny muted">
          No restore points yet. One is kept the next time Waypoint opens, and others while you
          edit.
        </p>
      )}
    </section>
  );
}
