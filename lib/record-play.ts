import { uid, type Branch, type Campaign, type Event, type Style } from './campaign';
import { memoryOf } from './memory';
import { applyChanges, resolveEffects, stateOf, undoEntry, type FlagValue } from './playbook';
import { applyStanding, resolveStanding, undoStanding } from './standing';

// Recording what the players did. Everything one press changes carries the same stamp: the line in the chronicle, the
// entry in the world's log and the factions' standing. Undo takes back exactly that, whatever has been recorded since.
export type Stamp = { event: string; log: string; date: string };
export const newStamp = (): Stamp => ({
  event: uid(),
  log: uid(),
  date: new Date().toISOString(),
});

type Changes = { flag: string; from: FlagValue; to: FlagValue }[];
type Moves = { page: string; from: number; to: number }[];
// The world changes a card makes, or only those the DM kept.
export function changeWorld(
  c: Campaign,
  play: Branch,
  sessionId: string,
  stamp: Stamp,
  kept?: { changes: Changes; standing: Moves },
): Campaign {
  const m = memoryOf(c),
    pb = m.playbook;
  if (!pb || (!kept && !play.effects?.length && !play.standing?.length)) return c;
  return {
    ...c,
    memory: {
      ...m,
      pages: applyStanding(
        m.pages,
        kept?.standing || resolveStanding(m.pages, play.standing),
        { reason: play.title, sessionId },
        stamp.date,
      ),
      playbook: applyChanges(pb, kept?.changes || resolveEffects(pb, play.effects), {
        sessionId,
        title: play.title,
        playId: play.id,
        id: stamp.log,
        at: stamp.date,
      }),
    },
  };
}
// A card recorded in one press: its line in the chronicle and its world changes. `text` is that line where the DM
// pressed something more exact than the card's title.
export function recordPlay(
  c: Campaign,
  play: Branch,
  sessionId: string,
  stamp: Stamp,
  text = play.title + '.',
): Campaign {
  return {
    ...changeWorld(c, play, sessionId, stamp),
    events: [
      ...c.events,
      {
        id: stamp.event,
        sessionId,
        text,
        style: play.style,
        enjoyment: 'Neutral',
        date: stamp.date,
        branchId: play.id,
      },
    ],
  };
}
// One line about something no card covers.
export const jotDown = (
  c: Campaign,
  text: string,
  sessionId: string,
  stamp: Stamp,
  style: Style = 'Roleplay',
): Campaign => ({
  ...c,
  events: [
    ...c.events,
    { id: stamp.event, sessionId, text, style, enjoyment: 'Neutral', date: stamp.date },
  ],
});
// What a line in the chronicle was recorded with, to take it back later than the notice's Undo.
export const stampOf = (c: Campaign, e: Event): Stamp => ({
  event: e.id,
  log:
    c.memory?.playbook?.log.find((l) => !l.undone && l.playId === e.branchId && l.at === e.date)
      ?.id || '',
  date: e.date,
});
// `kept` names what changed again since, and so stays as it is.
export function takeBack(c: Campaign, stamp: Stamp): { campaign: Campaign; kept: string[] } {
  const events = c.events.filter((e) => e.id !== stamp.event);
  if (!c.memory) return { campaign: { ...c, events }, kept: [] };
  const pages = undoStanding(c.memory.pages, stamp.date),
    world = c.memory.playbook && undoEntry(c.memory.playbook, stamp.log);
  return {
    campaign: {
      ...c,
      events,
      memory: { ...c.memory, pages, ...(world ? { playbook: world.pb } : {}) },
    },
    kept: world?.kept || [],
  };
}
// Puts back what takeBack took, from the campaign as it was before. Anything else changed since stays.
export function putBack(c: Campaign, before: Campaign, stamp: Stamp): Campaign {
  const at = before.events.findIndex((e) => e.id === stamp.event),
    was = before.memory,
    entry = was?.playbook?.log.find((l) => l.id === stamp.log);
  const events =
    at < 0 || c.events.some((e) => e.id === stamp.event)
      ? c.events
      : [...c.events.slice(0, at), before.events[at], ...c.events.slice(at)];
  if (!c.memory) return { ...c, events };
  const pb = c.memory.playbook,
    state = { ...pb?.state };
  for (const ch of entry?.changes || [])
    if (stateOf({ ...pb!, state })[ch.flag] === ch.from) state[ch.flag] = ch.to;
  return {
    ...c,
    events,
    memory: {
      ...c.memory,
      pages: c.memory.pages.map((p) => {
        const old = was?.pages.find((x) => x.id === p.id)?.standing;
        return old?.log.some((l) => l.date === stamp.date) ? { ...p, standing: old } : p;
      }),
      ...(pb && entry
        ? { playbook: { ...pb, state, log: pb.log.map((l) => (l.id === entry.id ? entry : l)) } }
        : {}),
    },
  };
}
