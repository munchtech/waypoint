// Prep the table didn't get to. At Wrap up the DM keeps the scenes nobody reached, and the cards opened but not played,
// for a later session. A kept scene is one of that session's scenes on the Play screen, and the cards wait at the top of
// its Paths, until they are played or dropped (memory.kept).
import type { Campaign, Session } from './campaign';
import { memoryOf } from './memory';
import { isPossible, type Play } from './playbook';
import { byPlan, numbered, sessionScenes } from './scene-now';
import { scenePages, type ScenePage } from './scene-page';

// `whole` is a scene kept as it is, not only cards of it. One that `waits` has a name another scene has tonight, so it is
// for a night that hasn't: scenes are told apart by their names.
export type KeptGroup = {
  from: Session;
  scene: string;
  plays: Play[];
  whole?: boolean;
  waits?: boolean;
};

const recordedIds = (c: Campaign) =>
  new Set(c.events.map((e) => e.branchId).filter((id): id is string => !!id));

// What Wrap up offers to keep: the scenes with nothing recorded and where the table hasn't `been` (their plays that can
// still happen), then single cards the DM opened and said didn't happen, in the scenes that were played. A numbered scene
// is offered whatever its cards wait for; a side branch only when one of them can happen. A scene of '' is the cards with
// no scene; a plan whose cards name no scenes offers the scenes of its own headings.
export function keepable(
  campaign: Campaign,
  session: Session,
  opened: readonly string[],
  been: ReadonlySet<string> = new Set(),
) {
  const pb = memoryOf(campaign).playbook,
    played = recordedIds(campaign),
    open = (p: Play) => !played.has(p.id) && isPossible(pb, p),
    sceneOf = (p: Play) => p.scene || '';
  const named = [...new Set(session.branches.map(sceneOf))]
    .filter(Boolean)
    .sort(byPlan(session.plan));
  // Cards with no scene are one group of their own, after the scenes.
  const scenes = [
    ...[...named, ...(session.branches.some((p) => !sceneOf(p)) ? [''] : [])]
      .filter((sc) => !session.branches.some((p) => sceneOf(p) === sc && played.has(p.id)))
      .map((scene) => ({
        scene,
        plays: session.branches.filter((p) => sceneOf(p) === scene && open(p)),
      }))
      .filter((g) => g.plays.length || numbered(g.scene)),
    ...(named.length ? [] : sessionScenes(session)).map((scene) => ({
      scene,
      plays: [] as Session['branches'],
    })),
  ].filter((g) => !been.has(g.scene));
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

// A whole scene, kept or not, with the cards of it given.
export const isSceneKept = (c: Campaign, from: string, scene: string) =>
  keptOf(c).some((k) => k.scene === scene && k.from === from);
export function keepScene(
  c: Campaign,
  from: string,
  { scene, plays }: { scene: string; plays: readonly { id: string }[] },
  on: boolean,
  now = new Date().toISOString(),
): Campaign {
  const next = setKept(
      c,
      from,
      plays.map((p) => p.id),
      on,
      now,
    ),
    m = memoryOf(next),
    rest = (m.kept || []).filter((k) => k.scene !== scene || k.from !== from);
  return {
    ...next,
    memory: {
      ...m,
      kept: on && scene ? [...rest, { playId: '', scene, from, date: now }].slice(-400) : rest,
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
    if (!play && !(k.scene && sessionScenes(from).includes(k.scene))) continue;
    const scene = k.scene || play?.scene || '';
    let g = groups.find((x) => x.from.id === from.id && x.scene === scene);
    if (!g) groups.push((g = { from, scene, plays: [] }));
    if (play) g.plays.push(play);
    else g.whole = true;
  }
  const index = (s: Session) => c.sessions.indexOf(s),
    tonight = new Set(sessionScenes(session));
  groups.sort((a, b) => index(a.from) - index(b.from) || byPlan(a.from.plan)(a.scene, b.scene));
  for (const g of groups.filter((g) => g.whole))
    if (tonight.has(g.scene)) g.waits = true;
    else tonight.add(g.scene);
  return groups;
}

// The kept scenes as pages of this session's night, before its own: nobody reached them, so they come first.
export const keptPages = (groups: readonly KeptGroup[], anytime?: readonly Play[]): ScenePage[] =>
  groups
    .filter((g) => g.whole && !g.waits)
    .flatMap((g) =>
      scenePages(g.from, anytime)
        .filter((p) => p.scene === g.scene)
        .map((p) => ({ ...p, kept: g.from.id })),
    );

// One line per group, for the prep brief.
export const keptLines = (groups: readonly KeptGroup[]) =>
  groups.map(
    (g) =>
      (g.scene || g.from.title) +
      (g.whole ? '' : ': ' + (g.plays.length === 1 ? g.plays[0].title : g.plays.length + ' cards')),
  );
