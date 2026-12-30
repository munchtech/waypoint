import { Check, MapPin } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useSmallPicture } from '../../components/use-small-picture';
import type { Campaign, Event, Session } from '../../lib/campaign';
import { curly } from '../../lib/curly';
import { guestsOf } from '../../lib/made-up';
import { markersForSession, memoryOf } from '../../lib/memory';
import type { ScenePage } from '../../lib/scene-page';
import type { SceneState, Visit } from '../../lib/scene-now';
import { sceneMapFor } from '../../lib/scene-maps';
import { timeText } from './parts';

// The night's scenes down the left, each with its map, then the ones kept from before. Pressing one reads it; it never
// moves the players.

function stateText(state: SceneState, { optional, trip, kept }: ScenePage, last?: Session) {
  if (trip && !['now', 'played'].includes(state)) return 'Not in the plan';
  if (kept && !['now', 'played'].includes(state))
    return kept === last?.id ? 'From last time' : 'From an earlier session';
  if (state === 'next') return optional ? 'Next, optional' : 'Next';
  if (state === 'later') return optional ? 'Optional' : 'Later';
  return { now: 'Now', played: 'Played', skipped: 'Not played yet', aside: 'If it happens' }[state];
}
function Scene({
  campaign,
  session,
  page,
  state,
  reading,
  onRead,
}: {
  campaign: Campaign;
  session: Session;
  page: ScenePage;
  state: SceneState;
  reading: boolean;
  onRead: () => void;
}) {
  const picture = useSmallPicture(sceneMapFor(campaign, session.id, page.scene), 180, 132),
    last = campaign.sessions[campaign.sessions.findIndex((s) => s.id === session.id) - 1];
  return (
    <li>
      <button
        type="button"
        className={'scene-item ' + state + (reading ? ' reading' : '')}
        aria-current={state === 'now' ? 'step' : undefined}
        aria-pressed={reading}
        onClick={onRead}
      >
        <span
          className="scene-item-map"
          style={picture ? { backgroundImage: 'url(' + picture + ')' } : undefined}
          aria-hidden="true"
        >
          {!picture && <MapPin size={18} />}
        </span>
        <span>
          <strong>{curly(page.title)}</strong>
          <small>
            {state === 'played' && <Check size={14} aria-hidden="true" />}
            {stateText(state, page, last)}
          </small>
        </span>
      </button>
    </li>
  );
}
export function SceneList({
  campaign,
  session,
  pages,
  states,
  reading,
  onRead,
}: {
  campaign: Campaign;
  session: Session;
  pages: readonly ScenePage[];
  states: ReadonlyMap<string, SceneState>;
  // The scene in the middle of the screen, if one is.
  reading: string | null;
  onRead: (scene: string) => void;
}) {
  const list = useRef<HTMLOListElement>(null),
    shown = reading ?? pages.find((p) => states.get(p.scene) === 'now')?.scene;
  // In a narrow window the scenes are one row across the top: the one on show is kept in sight.
  useEffect(() => {
    list.current
      ?.querySelector(':is(.reading, .now)')
      ?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [shown]);
  return (
    <nav aria-label="Tonight’s scenes">
      <h3>Tonight</h3>
      <ol className="scene-items" ref={list}>
        {[...pages.filter((p) => !p.kept), ...pages.filter((p) => p.kept)].map((p) => (
          <Scene
            key={p.scene}
            campaign={campaign}
            session={session}
            page={p}
            state={states.get(p.scene) || 'now'}
            reading={reading === p.scene}
            onRead={() => onRead(p.scene)}
          />
        ))}
      </ol>
    </nav>
  );
}

// What the night has come to: what was recorded, the moments marked and the scenes the table has been in, latest last.
type Line = { key: string; at: number; text: string; event?: Event; person?: string };
export function soFar(
  campaign: Campaign,
  session: Session,
  pages: readonly ScenePage[],
  visits: readonly Visit[],
): Line[] {
  const named = (scene: string) => pages.find((p) => p.scene === scene)?.title || scene;
  return [
    ...campaign.events
      .filter((e) => e.sessionId === session.id)
      .map((e) => ({ key: e.id, at: Date.parse(e.date) || 0, text: e.text, event: e })),
    ...markersForSession(memoryOf(campaign), session.id).map((k) => ({
      key: k.id,
      at: Date.parse(k.created) || 0,
      text: k.kind + (k.text ? ': ' + k.text : ''),
    })),
    ...guestsOf(campaign, session.id).map(({ guest, page }) => ({
      key: 'who' + page.id,
      at: Date.parse(guest.date) || 0,
      text: 'New: ' + page.title,
      person: page.id,
    })),
    // Setting off on a trip is written down in words of its own.
    ...(pages.length > 1
      ? visits
          .filter((v) => !pages.some((p) => p.trip && p.scene === v.scene))
          .map((v) => ({ key: 'at' + v.at, at: v.at, text: 'Scene: ' + named(v.scene) }))
      : []),
  ].sort((a, b) => a.at - b.at);
}
// The time without its AM or PM, or the day for an evening gone by.
const shortTime = (at: number, today: string) =>
  new Date(at).toDateString() === today
    ? timeText(at).replace(/\s?[ap]\.?m\.?$/i, '')
    : new Date(at).toLocaleDateString([], { day: 'numeric', month: 'short' });
export function SoFar({
  lines,
  onEdit,
  onPerson,
  onAll,
}: {
  lines: readonly Line[];
  onEdit: (event: Event) => void;
  onPerson: (page: string) => void;
  onAll: () => void;
}) {
  const today = new Date(lines.at(-1)?.at || 0).toDateString();
  return (
    <section className="so-far" aria-label="So far tonight">
      <h3>So far</h3>
      {lines.length ? (
        <ul>
          {lines.slice(-5).map((l) => (
            <li key={l.key}>
              <time dateTime={new Date(l.at).toISOString()}>{shortTime(l.at, today)}</time>
              {l.event ? (
                <button type="button" title="Change it" onClick={() => onEdit(l.event!)}>
                  {curly(l.text)}
                </button>
              ) : l.person ? (
                <button type="button" title="See them" onClick={() => onPerson(l.person!)}>
                  {curly(l.text)}
                </button>
              ) : (
                <span>{curly(l.text)}</span>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p>What you press “They did this” on is written down here.</p>
      )}
      {lines.some((l) => l.event) && (
        <button type="button" className="stage-link" onClick={onAll}>
          Everything recorded
        </button>
      )}
    </section>
  );
}
