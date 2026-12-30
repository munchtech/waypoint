import { useMemo } from 'react';
import type { Campaign, Session } from '../../lib/campaign';
import { withDetours, type Detour } from '../../lib/detour';
import { memoryOf } from '../../lib/memory';
import type { Play } from '../../lib/playbook';
import { scenePages } from '../../lib/scene-page';
import { endOf, openingOf } from './night-pages';

function nightOf(session: Session, anytime?: Play[], detours: readonly Detour[] = []) {
  const planned = scenePages(session, anytime),
    trips = detours.filter((d) => d.sessionId === session.id);
  return {
    trips,
    pages: withDetours(planned, trips, session.plan),
    // Whether the plan names no scenes, so the whole of it is one page and the table is always in it.
    whole: planned.length === 1 && !planned[0].scene,
  };
}
// Everything the Play screen cuts from the session's plan: a page for each scene, with the trips made up on the night among
// them, the cards that go with them, and how the night opens and ends.
export function useNight(campaign: Campaign, session: Session) {
  const anytime = memoryOf(campaign).playbook?.anytime,
    detours = memoryOf(campaign).detours,
    night = useMemo(() => nightOf(session, anytime, detours), [session, anytime, detours]);
  return {
    ...night,
    cards: useMemo((): Play[] => [...session.branches, ...(anytime || [])], [session, anytime]),
    opening: useMemo(() => openingOf(campaign, session), [campaign, session]),
    end: useMemo(() => endOf(session), [session]),
  };
}
