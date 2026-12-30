import { useState } from 'react';

// How often each character has had the scene tonight, counted by the DM and kept on this computer.
const keyOf = (sessionId: string) => 'waypoint-spotlight:' + sessionId;
const isCounts = (v: unknown): v is Record<string, number> =>
  !!v && typeof v === 'object' && Object.values(v).every((n) => typeof n === 'number');
function load(sessionId: string): Record<string, number> {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(keyOf(sessionId)) || 'null');
    if (isCounts(v)) return v;
  } catch {}
  return {};
}
// Whatever shows it is keyed by the session, so another night starts from its own counts.
export function useSpotlight(sessionId: string) {
  const [counts, setCounts] = useState(() => load(sessionId));
  const add = (id: string, by: number) => {
    const next = { ...counts, [id]: Math.max(0, (counts[id] || 0) + by) };
    setCounts(next);
    try {
      localStorage.setItem(keyOf(sessionId), JSON.stringify(next));
    } catch {}
  };
  return [counts, add] as const;
}
