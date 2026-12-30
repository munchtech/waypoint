import { uid, type Branch, type Campaign, type Style } from './campaign';
import { memoryOf } from './memory';
import { applyChanges, resolveEffects, undoEntry, type FlagValue } from './playbook';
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
