import type { Campaign, Session } from './campaign';
import { memoryOf } from './memory';
import { savedScene } from './scene-now';
import { loadClock } from './session-clock';

// A game night that was never wrapped up: the DM packed up and the session stayed open, with the clock running on. Once
// nothing has happened for longer than any break at the table, the DM is offered to close it where it stopped.
export const LEFT_OPEN = 4 * 3600000;

const pressedKey = (sessionId: string) => 'waypoint-pressed:' + sessionId,
  goingOnKey = (sessionId: string) => 'waypoint-going-on:' + sessionId;
const read = (key: string) => {
  try {
    return Number(localStorage.getItem(key)) || 0;
  } catch {
    return 0;
  }
};
const keep = (key: string, at: number) => {
  try {
    localStorage.setItem(key, String(at));
  } catch {}
};

// When something last happened in a session: the last thing recorded or marked, the last line from Foundry, or the last
// press while it was being run.
export function lastAction(c: Campaign, sessionId: string) {
  const m = memoryOf(c),
    times = [
      ...c.events.filter((e) => e.sessionId === sessionId).map((e) => e.date),
      ...(m.markers || []).filter((k) => k.sessionId === sessionId).map((k) => k.created),
      ...(m.foundry?.log || []).filter((l) => l.sessionId === sessionId).map((l) => l.at),
    ]
      .map((t) => Date.parse(t))
      .filter((t) => Number.isFinite(t));
  return times.reduce((last, t) => Math.max(last, t), read(pressedKey(sessionId)));
}
// Something was pressed while the game runs. After a night's gap a press is the DM coming back, not the game going on,
// so it doesn't count until they say it does (`again`).
export function notePress(c: Campaign, sessionId: string, now = Date.now(), again = false) {
  const last = lastAction(c, sessionId);
  if (again || !last || now - last < LEFT_OPEN) keep(pressedKey(sessionId), now);
}
export function leftOpen(c: Campaign, session: Session, now = Date.now()) {
  if (session.done) return null;
  const clock = loadClock(session.id);
  if (clock.start === null && !clock.banked && !read(pressedKey(session.id))) return null;
  const at = lastAction(c, session.id);
  return at && now - at > LEFT_OPEN && read(goingOnKey(session.id)) !== at ? { at } : null;
}
// A session whose game has begun and isn't wrapped up yet: something is recorded or marked in it, or a scene has started.
export const underWay = (c: Campaign, session: Session) =>
  !session.done &&
  (!!savedScene(session.id) ||
    c.events.some((e) => e.sessionId === session.id) ||
    (memoryOf(c).markers || []).some((k) => k.sessionId === session.id));
// The DM will carry on with this session another night, so it isn't asked about again until something more happens.
export const goingOn = (sessionId: string, at: number) => keep(goingOnKey(sessionId), at);
