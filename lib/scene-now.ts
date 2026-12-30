import { useEffect, useState } from 'react';
import type { Session } from './campaign';
import { guideSections } from './session-notes';

// The scene the table is in, kept per session on this computer. The Paths tab's "Now" and Create an idea share it, so
// choosing the scene in one changes the other.
const key = (sessionId: string) => 'waypoint-scene:' + sessionId;
export const sceneChanged = 'waypoint-scene-change';
const changed = sceneChanged;
export function savedScene(sessionId: string) {
  try {
    return localStorage.getItem(key(sessionId)) || '';
  } catch {
    return '';
  }
}
// Every scene the table has been in tonight, in order, and since when.
export type Visit = { scene: string; at: number };
const visitsKey = (sessionId: string) => 'waypoint-scene-visits:' + sessionId;
export function sceneVisits(sessionId: string): Visit[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(visitsKey(sessionId)) || '[]');
    return Array.isArray(saved)
      ? saved.filter((v) => typeof v?.scene === 'string' && typeof v?.at === 'number')
      : [];
  } catch {
    return [];
  }
}
// The table moves to a scene; whatever shows it follows.
export function saveScene(sessionId: string, scene: string, at = Date.now()) {
  try {
    const visits = sceneVisits(sessionId);
    if (scene && visits.at(-1)?.scene !== scene)
      localStorage.setItem(
        visitsKey(sessionId),
        JSON.stringify([...visits, { scene, at }].slice(-60)),
      );
    if (scene) localStorage.setItem(key(sessionId), scene);
    else localStorage.removeItem(key(sessionId));
  } catch {}
  window.dispatchEvent(new CustomEvent(changed, { detail: sessionId }));
}
// Takes back a move to a scene pressed by mistake: the table is in the scene it was in, with the visits it had then.
export function takeBackScene(sessionId: string, scene: string, visits: readonly Visit[]) {
  try {
    localStorage.setItem(visitsKey(sessionId), JSON.stringify(visits));
  } catch {}
  saveScene(sessionId, scene);
}
export function useNowScene(sessionId: string): [string, (scene: string) => void] {
  const [now, setNow] = useState(() => ({ sessionId, scene: savedScene(sessionId) }));
  useEffect(() => {
    const follow = (e: Event) => {
      if ((e as CustomEvent<string>).detail === sessionId)
        setNow({ sessionId, scene: savedScene(sessionId) });
    };
    window.addEventListener(changed, follow);
    return () => window.removeEventListener(changed, follow);
  }, [sessionId]);
  const current = now.sessionId === sessionId ? now.scene : savedScene(sessionId);
  return [
    current,
    (scene: string) => {
      setNow({ sessionId, scene });
      saveScene(sessionId, scene);
    },
  ];
}
// Where a scene's heading sits in the plan ("Scene 3: The port" finds "### Scene 3: The port (optional)").
const headingAt = (plan: string, scene: string) =>
  scene && plan.includes('### ' + scene) ? plan.indexOf('### ' + scene) : Infinity;
// Scenes in the order the session plan runs them; scenes the plan doesn't name come last.
export const byPlan = (plan: string) => (a: string, b: string) =>
  headingAt(plan, a) - headingAt(plan, b);
// The session's scenes: the ones its plays belong to, or else the guide's "Scene …" headings.
export function sessionScenes(session: Session) {
  const fromPlays = [...new Set(session.branches.map((p) => p.scene || ''))].filter(Boolean);
  if (fromPlays.length) return fromPlays.sort(byPlan(session.plan));
  // A heading longer than a card's scene can be is no scene's name, and would be too long to save as one.
  return guideSections(session.plan).filter(
    (t) => t.length <= 160 && /^(scene|part|act)\b/i.test(t),
  );
}
// A numbered scene ("Scene 2: …", "Part 1", "Act II"), not a side branch such as "If Ila was taken: the cart".
export const numbered = (scene: string) => /^(scene|part|act)\b/i.test(scene);
// Where the table starts: the first numbered scene, not a side branch the plan puts first; or the first scene.
export const firstScene = (scenes: readonly string[]) => scenes.find(numbered) || scenes[0] || '';
// The scene after this one: the next numbered scene (a side branch is started from its notes), or the next one if
// none is numbered; '' after the last. Scenes already played are passed over.
export function nextScene(
  scenes: readonly string[],
  at: string,
  played: ReadonlySet<string> = new Set(),
) {
  const later = scenes.slice(scenes.indexOf(at) + 1).filter((s) => !played.has(s));
  return (scenes.some(numbered) ? later.find(numbered) : later[0]) || '';
}
// How long a scene has to last to count: one left sooner was opened by mistake.
const PLAYED = 60000;
export type SceneState = 'now' | 'next' | 'played' | 'skipped' | 'later' | 'aside';
// Where each scene of the night stands, by the scenes the table has been in. A scene passed before Waypoint kept count
// (the app was opened mid-game) is taken as played, and a side branch is an aside until the table goes there. So is a trip
// made up on the night, which never comes next by itself.
export function sceneStates(
  scenes: readonly string[],
  now: string,
  visits: readonly Visit[],
  trips: ReadonlySet<string> = new Set(),
): Map<string, SceneState> {
  const played = new Set(
      visits
        .filter((v, i) => i + 1 < visits.length && visits[i + 1].at - v.at >= PLAYED)
        .map((v) => v.scene),
    ),
    at = scenes.indexOf(now),
    counted = Math.min(...visits.map((v) => scenes.indexOf(v.scene)).filter((i) => i >= 0)),
    next =
      at < 0
        ? firstScene(scenes.filter((s) => !trips.has(s)))
        : nextScene(scenes, now, new Set([...played, ...trips]));
  return new Map(
    scenes.map((s, i) => [
      s,
      s === now
        ? 'now'
        : s === next
          ? 'next'
          : played.has(s)
            ? 'played'
            : trips.has(s) || (!numbered(s) && scenes.some(numbered))
              ? 'aside'
              : i >= at
                ? 'later'
                : i < counted
                  ? 'played'
                  : 'skipped',
    ]),
  );
}
// The scenes of a session the table has been in, on this computer, with those it passed before Waypoint kept count.
export function scenesBeen(session: Session): ReadonlySet<string> {
  const visits = sceneVisits(session.id),
    states = sceneStates(sessionScenes(session), savedScene(session.id), visits);
  return new Set([
    ...visits.map((v) => v.scene),
    ...[...states].filter(([, state]) => state === 'now' || state === 'played').map(([s]) => s),
  ]);
}
// The scene a guide heading belongs to: "Scene 3: The port (optional)" is the heading of the plays' "Scene 3: The port".
export const sceneTitled = (scenes: readonly string[], title: string) =>
  title ? scenes.find((s) => title === s || title.startsWith(s + ' (')) || '' : '';
// "Scene 3" for "Scene 3: The port", where a button has no room for the whole name.
export const sceneShort = (scene: string) =>
  scene.match(/^(?:scene|part|act)\s+[\dA-Z]+/i)?.[0] || scene;
// A scene's own notes from the plan: its heading down to the next one.
export function sceneNotes(plan: string, scene: string, max = 6000) {
  const at = headingAt(plan, scene);
  if (at === Infinity) return '';
  const rest = plan.slice(at),
    next = rest.slice(4).search(/^#{2,3} /m);
  return (next < 0 ? rest : rest.slice(0, next + 4)).trim().slice(0, max);
}
