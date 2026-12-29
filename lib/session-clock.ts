import { useSyncExternalStore } from 'react';

// The session clock, kept on this computer for each session. It starts with the game and stops when the session is
// finished; the DM can pause, resume or reset it in between. It also stops when the game is left or the app closes, and
// goes on when the DM comes back: `closed` is when it was stopped for them, so a clock the DM paused stays paused.
export type Clock = { start: number | null; banked: number; broke?: boolean; closed?: number };

const keyOf = (sessionId: string) => 'waypoint-clock:' + sessionId;
const isClock = (v: unknown): v is Clock =>
  !!v && typeof v === 'object' && typeof (v as Clock).banked === 'number';

const listeners = new Set<() => void>();
// The clock last read, so the same saved text gives the same object.
const read = new Map<string, { raw: string | null; clock: Clock }>();
export function loadClock(sessionId: string): Clock {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(keyOf(sessionId));
  } catch {}
  const have = read.get(sessionId);
  if (have && have.raw === raw) return have.clock;
  let clock: Clock = { start: null, banked: 0 };
  try {
    const v: unknown = JSON.parse(raw || 'null');
    if (isClock(v)) clock = v;
  } catch {}
  read.set(sessionId, { raw, clock });
  return clock;
}
export function saveClock(sessionId: string, clock: Clock) {
  const text = JSON.stringify(clock);
  let raw: string | null = text;
  try {
    localStorage.setItem(keyOf(sessionId), text);
  } catch {
    // With nowhere to keep it, the clock still runs until the app closes.
    raw = null;
  }
  read.set(sessionId, { raw, clock: JSON.parse(text) as Clock });
  for (const tell of listeners) tell();
}
export const useClock = (sessionId: string) =>
  useSyncExternalStore(
    (tell) => {
      listeners.add(tell);
      return () => listeners.delete(tell);
    },
    () => loadClock(sessionId),
  );
export const clockMs = (c: Clock, now: number) =>
  c.banked + (c.start === null ? 0 : Math.max(0, now - c.start));

// Longer than any game night: a clock still running after this was left on.
const LEFT_ON = 12 * 3600000;
const leftOn = (c: Clock, now: number) => c.start !== null && now - c.start > LEFT_ON;

// A clock running tonight, or paused by the DM, stays as it is; one the app stopped goes on, and one left on since an
// earlier day starts over.
export function startClock(sessionId: string, now = Date.now()) {
  const c = loadClock(sessionId);
  if (leftOn(c, now)) saveClock(sessionId, { start: now, banked: 0 });
  else if (c.start === null && (c.closed || !c.banked))
    saveClock(sessionId, { ...c, start: now, closed: undefined });
}
export function pauseClock(sessionId: string, now = Date.now()) {
  const c = loadClock(sessionId);
  if (c.start !== null) saveClock(sessionId, { ...c, start: null, banked: clockMs(c, now) });
}
// The DM has left the game, or it was left on: the clock stops at `at`, also if it had already been stopped later than
// that, and goes on when they come back.
export function closeClock(sessionId: string, at = Date.now()) {
  const c = loadClock(sessionId);
  if (c.start !== null)
    saveClock(sessionId, { ...c, start: null, banked: clockMs(c, at), closed: at });
  else if (c.closed && at < c.closed)
    saveClock(sessionId, { ...c, banked: Math.max(0, c.banked - (c.closed - at)), closed: at });
}
export function stopClock(sessionId: string, now = Date.now()) {
  const c = loadClock(sessionId);
  if (c.start === null) return;
  saveClock(sessionId, { ...c, start: null, banked: leftOn(c, now) ? 0 : clockMs(c, now) });
}

// While the game runs, the app notes the time every so often. A clock left running when the app closed then stops where
// the app was last open, and time the computer spent asleep doesn't count.
export const BEAT = 15000;
const GAP = 5 * 60000;
const seenKey = (sessionId: string) => 'waypoint-clock-seen:' + sessionId;
function lastSeen(sessionId: string) {
  try {
    return Number(localStorage.getItem(seenKey(sessionId))) || 0;
  } catch {
    return 0;
  }
}
export function beatClock(sessionId: string, now = Date.now()) {
  const c = loadClock(sessionId),
    seen = lastSeen(sessionId);
  if (c.start !== null && seen >= c.start && now - seen > GAP)
    saveClock(sessionId, { ...c, start: now, banked: clockMs(c, seen) });
  try {
    localStorage.setItem(seenKey(sessionId), String(now));
  } catch {}
}
// When the app opens nothing is being played, so a clock that still runs was left on. One from before the app noted the
// time stops at the last thing that happened in its session.
export function settleClock(sessionId: string, lastAction = 0) {
  const c = loadClock(sessionId);
  if (c.start === null) return;
  const seen = lastSeen(sessionId),
    end = seen >= c.start ? seen : lastAction;
  if (end) closeClock(sessionId, end);
}
