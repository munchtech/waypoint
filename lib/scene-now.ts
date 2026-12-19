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
function saveScene(sessionId: string, scene: string) {
  try {
    if (scene) localStorage.setItem(key(sessionId), scene);
    else localStorage.removeItem(key(sessionId));
  } catch {}
  window.dispatchEvent(new CustomEvent(changed, { detail: sessionId }));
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
  return guideSections(session.plan).filter((t) => /^(scene|part|act)\b/i.test(t));
}
// A numbered scene ("Scene 2: …", "Part 1", "Act II"), not a side branch such as "If Ila was taken: the cart".
const numbered = (scene: string) => /^(scene|part|act)\b/i.test(scene);
// Where the table starts: the first numbered scene, not a side branch the plan puts first; or the first scene.
export const firstScene = (scenes: readonly string[]) => scenes.find(numbered) || scenes[0] || '';
// The scene after this one: the next numbered scene (a side branch is started from its notes), or the next one if
// none is numbered; '' after the last.
export function nextScene(scenes: readonly string[], at: string) {
  const later = scenes.slice(scenes.indexOf(at) + 1);
  return (scenes.some(numbered) ? later.find(numbered) : later[0]) || '';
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
