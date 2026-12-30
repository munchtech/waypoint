import { useCallback, useEffect, useRef, useState } from 'react';
import type { Campaign } from '../lib/campaign';
import { findConflicts, type Conflict } from '../lib/conflicts';
import { scenesBeen } from '../lib/scene-now';

const visited =
  (c: Campaign) =>
  (sessionId: string): ReadonlySet<string> => {
    const session = c.sessions.find((s) => s.id === sessionId);
    return session ? scenesBeen(session) : new Set();
  };

// Looks the campaign over a moment after anything is added to it, by whatever way it came in, and keeps apart what that
// brought up (lib/conflicts). The first look at a campaign says nothing: what stood there before is for Prep to show.
export function useConflicts(campaign: Campaign, ready: boolean) {
  const [look, setLook] = useState<{ of: string; found: Conflict[]; fresh: string[] }>({
      of: '',
      found: [],
      fresh: [],
    }),
    before = useRef({ of: '', at: new Map<string, ReadonlySet<string>>() });
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => {
      const { id } = campaign,
        found = findConflicts(campaign, visited(campaign)),
        last = before.current,
        added = found
          .filter((x) => last.of === id && x.at.some((a) => !last.at.get(x.id)?.has(a)))
          .map((x) => x.id);
      before.current = { of: id, at: new Map(found.map((x) => [x.id, new Set(x.at)])) };
      setLook((old) => {
        const kept = old.of === id ? old.fresh : [],
          fresh = found.map((x) => x.id).filter((x) => added.includes(x) || kept.includes(x));
        return old.of === id &&
          JSON.stringify([old.found, old.fresh]) === JSON.stringify([found, fresh])
          ? old
          : { of: id, found, fresh };
      });
    }, 600);
    return () => clearTimeout(timer);
  }, [campaign, ready]);
  const here = look.of === campaign.id ? look.found : [];
  return {
    fresh: here.filter((x) => look.fresh.includes(x.id)),
    // What stands, for the DM getting a session ready.
    standing: here.filter((x) => !x.passing),
    seen: useCallback(() => setLook((old) => (old.fresh.length ? { ...old, fresh: [] } : old)), []),
  };
}
