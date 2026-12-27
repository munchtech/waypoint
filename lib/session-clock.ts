// The clock on the notes bar, kept on this computer for each session. It starts with the game and stops when the
// session is finished; the DM can pause, resume or reset it in between.
export type Clock = { start: number | null; banked: number; broke?: boolean };

const keyOf = (sessionId: string) => 'waypoint-clock:' + sessionId;
const isClock = (v: unknown): v is Clock =>
  !!v && typeof v === 'object' && typeof (v as Clock).banked === 'number';

export function loadClock(sessionId: string): Clock {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(keyOf(sessionId)) || 'null');
    if (isClock(v)) return v;
  } catch {}
  return { start: null, banked: 0 };
}
export function saveClock(sessionId: string, clock: Clock) {
  try {
    localStorage.setItem(keyOf(sessionId), JSON.stringify(clock));
  } catch {}
}

// Longer than any game night: a clock still running after this was left on.
const LEFT_ON = 12 * 3600000;
const leftOn = (c: Clock, now: number) => c.start !== null && now - c.start > LEFT_ON;

// A clock running or paused tonight stays as it is; one left on since an earlier day starts over.
export function startClock(sessionId: string, now = Date.now()) {
  const c = loadClock(sessionId);
  if (leftOn(c, now) || (c.start === null && !c.banked))
    saveClock(sessionId, { start: now, banked: 0 });
}
export function stopClock(sessionId: string, now = Date.now()) {
  const c = loadClock(sessionId);
  if (c.start === null) return;
  saveClock(sessionId, {
    ...c,
    start: null,
    banked: leftOn(c, now) ? 0 : c.banked + now - c.start,
  });
}
