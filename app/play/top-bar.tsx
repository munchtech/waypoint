import { ChevronDown, Compass, Map as MapIcon, Pause, Play, RotateCcw } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { FoundryGameLink, FoundryNotesRow, useFoundryWorld } from '../../components/foundry-live';
import { genericBreak } from '../../components/notes-bar';
import { useSmallPicture } from '../../components/use-small-picture';
import { sessionLabel, type Campaign, type Session } from '../../lib/campaign';
import { curly } from '../../lib/curly';
import { foundryOf } from '../../lib/foundry-sync';
import { pauseFoundry } from '../../lib/foundry-live';
import { memoryOf } from '../../lib/memory';
import { sceneMapFor } from '../../lib/scene-maps';
import { sceneNotes } from '../../lib/scene-now';
import { clockMs, pauseClock, saveClock, useClock, type Clock } from '../../lib/session-clock';
import {
  breakDue,
  breakNote,
  clockText,
  minutesLeft,
  pace,
  timeline,
} from '../../lib/session-notes';
import { timeText } from './parts';

// The strip across the top: the way to the rest of Waypoint, what the players see, and the time.

export type MenuItem = { label: string; run: () => void; detail?: string };
export function NightMenu({
  campaign,
  session,
  open,
  onToggle,
  groups,
}: {
  campaign: Campaign;
  session: Session;
  open: boolean;
  onToggle: () => void;
  groups: { title: string; items: MenuItem[] }[];
}) {
  const label = sessionLabel(session.title, campaign.sessions.indexOf(session) + 1),
    [, name, rest] = /^([^:·]+)[:·]\s*(.*)$/.exec(label) || ['', label, campaign.name];
  return (
    <div className="stage-tile" data-panel>
      <button
        type="button"
        className="night-name"
        aria-expanded={open}
        aria-label={label + '. Open the menu'}
        onClick={onToggle}
      >
        <Compass size={26} aria-hidden="true" />
        <span>
          <strong>{name.trim()}</strong>
          <small>{curly(rest)}</small>
        </span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      {open && (
        <div className="stage-panel night-menu" role="group" aria-label="Menu">
          {groups.map((g) => (
            <div key={g.title}>
              <h3>{g.title}</h3>
              {g.items.map((i) => (
                <button type="button" key={i.label} onClick={i.run}>
                  {i.label}
                  {i.detail && <small>{i.detail}</small>}
                </button>
              ))}
            </div>
          ))}
          <FoundryGameLink campaign={campaign} className="stage-link" closedOnly />
        </div>
      )}
    </div>
  );
}

// A map's name without the number its file is sorted by: "01 Old Ferry Dock", "Pellmoor 1   The Old Shore".
const placeName = (title: string) => title.replace(/^(?:\d+\s+|.*?\d\s{2,})/, '');
// What the players see in Foundry, while its world is open: the map, a pause button, and Foundry's own row for the rest.
export function PlayersSee({
  campaign,
  session,
  scene,
  open,
  onToggle,
  update,
  fail,
}: {
  campaign: Campaign;
  session: Session;
  // The scene the table is in.
  scene: string;
  open: boolean;
  onToggle: () => void;
  update: (fn: (c: Campaign) => Campaign) => void;
  fail: (message: string) => void;
}) {
  const { live, pairing, online } = useFoundryWorld(campaign),
    f = foundryOf(campaign),
    follows = !!f.follow && f.parts.includes('maps'),
    said = live.follow || '',
    named = /^(?:Players see|Switching Foundry to) (.+?)(?:\.|…)$/.exec(said)?.[1],
    map = named
      ? (memoryOf(campaign).maps || []).find((m) => m.title === named)
      : follows
        ? sceneMapFor(campaign, session.id, scene)
        : undefined,
    picture = useSmallPicture(online ? map : undefined, 198, 126);
  if (!pairing || !online) return null;
  const paused = live.paused[pairing.id],
    state = /^Foundry did not/.test(said)
      ? 'The map didn’t switch'
      : /^Switching/.test(said)
        ? 'Switching to'
        : map
          ? 'Players see'
          : 'Foundry is open',
    name = map ? placeName(map.title) : pairing.title || 'Foundry';
  return (
    <div className="stage-tile players-see" data-panel>
      <button
        type="button"
        className="players-map"
        aria-expanded={open}
        aria-label={state + ': ' + name + '. Map and sounds'}
        onClick={onToggle}
      >
        <span
          className="players-map-picture"
          style={picture ? { backgroundImage: 'url(' + picture + ')' } : undefined}
          aria-hidden="true"
        >
          {!picture && <MapIcon size={20} />}
        </span>
        <span>
          <small>{paused ? 'Paused' : state}</small>
          <strong>{curly(name)}</strong>
        </span>
      </button>
      {paused !== undefined && (
        <button
          type="button"
          className="players-pause"
          aria-label={paused ? 'Carry on in Foundry' : 'Pause Foundry'}
          title={
            paused ? 'Players cannot move until you carry on' : 'Pause the game for the players'
          }
          onClick={() => {
            pauseFoundry(campaign, !paused).catch((e: unknown) =>
              fail(e instanceof Error ? e.message : 'Foundry did not answer.'),
            );
          }}
        >
          {paused ? <Play size={20} /> : <Pause size={20} />}
        </button>
      )}
      {/* Kept ready while it is closed: it is what asks Foundry whether the game is paused. */}
      <div className="stage-panel players-panel" hidden={!open}>
        <FoundryNotesRow
          campaign={campaign}
          session={session}
          scene={scene}
          notes={sceneNotes(session.plan, scene)}
          update={update}
        />
      </div>
    </div>
  );
}

// How long they have played and when the night should end, from the plan's own timeline and the scene they are in.
export function NightClock({
  session,
  scene,
  open,
  onToggle,
  onStart,
}: {
  session: Session;
  scene: string;
  open: boolean;
  onToggle: () => void;
  // Starts the game, while it isn't running: its clock can't run without it.
  onStart?: () => void;
}) {
  const clock = useClock(session.id),
    [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(tick);
  }, []);
  const rows = timeline(session.plan);
  if (!rows.length)
    return (
      <p className="night-clock">
        <strong>{timeText(now)}</strong>
      </p>
    );
  const running = clock.start !== null,
    // The clock may have started since the last tick.
    min = clockMs(clock, Math.max(now, clock.start || 0)) / 60000,
    left = minutesLeft(rows, min, scene),
    five = 5 * 60000,
    ends = Math.ceil((now + left * 60000) / five) * five,
    due = !clock.broke && breakDue(rows, min),
    usual = pace(rows, min);
  const save = (c: Clock) => {
    setNow(Date.now());
    saveClock(session.id, c);
  };
  return (
    <div className="stage-tile" data-panel>
      <button
        type="button"
        className="night-clock"
        aria-expanded={open}
        title="Pause the clock, or see how the plan’s time is going"
        onClick={onToggle}
      >
        <strong>{clockText(min)}</strong>
        <small className={running && due ? 'due' : ''}>
          {!running
            ? clock.banked
              ? 'paused'
              : 'not started'
            : due
              ? 'good time for a break'
              : left > 0
                ? 'ends about ' + timeText(ends)
                : 'past the planned end'}
        </small>
      </button>
      {open && (
        <div className="stage-panel clock-panel" role="group" aria-label="The night’s clock">
          <div className="clock-do">
            {running ? (
              <button
                type="button"
                className="stage-plain"
                onClick={() => {
                  setNow(Date.now());
                  pauseClock(session.id);
                }}
              >
                <Pause size={16} aria-hidden="true" />
                Pause the clock
              </button>
            ) : (
              <button
                type="button"
                className="stage-plain"
                onClick={() => {
                  save({ ...clock, start: Date.now(), closed: undefined });
                  onStart?.();
                }}
              >
                <Play size={16} aria-hidden="true" />
                {clock.banked ? 'Carry on' : 'Start the clock'}
              </button>
            )}
            <button
              type="button"
              className="stage-plain"
              onClick={() => save({ start: null, banked: 0 })}
            >
              <RotateCcw size={16} aria-hidden="true" />
              Reset
            </button>
          </div>
          {running && left > 0 && <p>The plan has about {clockText(left)} left from here.</p>}
          {usual && (
            <Line title="Usually by now">
              {usual.now}
              {usual.next && <small>Then {usual.next}</small>}
            </Line>
          )}
          <Line title="Break">
            {capital(breakNote(session.plan) || genericBreak)}
            {!clock.broke && (
              <button
                type="button"
                className="stage-link"
                onClick={() => save({ ...clock, broke: true })}
              >
                We took it
              </button>
            )}
          </Line>
        </div>
      )}
    </div>
  );
}
const capital = (t: string) => curly(t.charAt(0).toUpperCase() + t.slice(1));
const Line = ({ title, children }: { title: string; children: ReactNode }) => (
  <p>
    <b>{title}</b> {children}
  </p>
);
