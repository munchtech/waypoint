// Prep the table didn't get to. At Wrap up the DM keeps the scenes nobody reached, and the cards opened but not played,
// for a later session; they wait at the top of that session's Paths until they are played or dropped (memory.kept).
import type { Campaign, Session } from './campaign';
import { memoryOf } from './memory';
import { isPossible, type Play } from './playbook';
import { byPlan } from './scene-now';

export type KeptGroup = { from: Session; scene: string; plays: Play[] };

const recordedIds = (c: Campaign) =>
  new Set(c.events.map((e) => e.branchId).filter((id): id is string => !!id));

// What Wrap up offers to keep: the scenes with nothing recorded (their plays that can still happen), then single cards
// the DM opened and said didn't happen, in the scenes that were played. A scene of '' is the cards with no scene.
export function keepable(campaign: Campaign, session: Session, opened: readonly string[]) {
  const pb = memoryOf(campaign).playbook,
    played = recordedIds(campaign),
    open = (p: Play) => !played.has(p.id) && isPossible(pb, p),
    sceneOf = (p: Play) => p.scene || '';
  const named = [...new Set(session.branches.map(sceneOf))]
    .filter(Boolean)
    .sort(byPlan(session.plan));
  // Cards with no scene are one group of their own, after the scenes.
  const scenes = [...named, ...(session.branches.some((p) => !sceneOf(p)) ? [''] : [])]
    .filter((sc) => !session.branches.some((p) => sceneOf(p) === sc && played.has(p.id)))
    .map((scene) => ({
      scene,
      plays: session.branches.filter((p) => sceneOf(p) === scene && open(p)),
    }))
    .filter((g) => g.plays.length);
  const inScenes = new Set(scenes.flatMap((g) => g.plays.map((p) => p.id)));
  const cards = [...new Set(opened.filter((id) => id.startsWith('-')).map((id) => id.slice(1)))]
    .map((id) => session.branches.find((p) => p.id === id))
    .filter((p): p is Play => !!p && open(p) && !inScenes.has(p.id));
  return { scenes, cards };
}

export const keptOf = (c: Campaign) => memoryOf(c).kept || [];
export const isKept = (c: Campaign, playId: string) => keptOf(c).some((k) => k.playId === playId);

// Keeps plays of a session for later, or stops keeping them.
export function setKept(
  c: Campaign,
  from: string,
  playIds: readonly string[],
  on: boolean,
  now = new Date().toISOString(),
): Campaign {
  const m = memoryOf(c),
    rest = (m.kept || []).filter((k) => !playIds.includes(k.playId));
  return {
    ...c,
    memory: {
      ...m,
      kept: on
        ? [...rest, ...playIds.map((playId) => ({ playId, from, date: now }))].slice(-400)
        : rest,
    },
  };
}

// The kept prep waiting for a session: kept in an earlier session and not played since, by the session and scene it
// came from.
export function keptFor(c: Campaign, session: Session): KeptGroup[] {
  const at = c.sessions.findIndex((s) => s.id === session.id),
    played = recordedIds(c),
    groups: KeptGroup[] = [];
  for (const k of keptOf(c)) {
    const fromAt = c.sessions.findIndex((s) => s.id === k.from);
    if (fromAt < 0 || fromAt >= at || played.has(k.playId)) continue;
    const from = c.sessions[fromAt],
      play = from.branches.find((p) => p.id === k.playId);
    if (!play) continue;
    const scene = play.scene || '';
    let g = groups.find((x) => x.from.id === from.id && x.scene === scene);
    if (!g) groups.push((g = { from, scene, plays: [] }));
    g.plays.push(play);
  }
  const index = (s: Session) => c.sessions.indexOf(s);
  return groups.sort(
    (a, b) => index(a.from) - index(b.from) || byPlan(a.from.plan)(a.scene, b.scene),
  );
}

// One line per group, for the prep brief.
export const keptLines = (groups: readonly KeptGroup[]) =>
  groups.map(
    (g) =>
      (g.scene || g.from.title) +
      ': ' +
      (g.plays.length === 1 ? g.plays[0].title : g.plays.length + ' cards'),
  );
