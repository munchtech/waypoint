import { useMemo } from 'react';
import type { Campaign, Session } from '../../lib/campaign';
import { withDetours } from '../../lib/detour';
import { withGuests } from '../../lib/made-up';
import { memoryOf } from '../../lib/memory';
import type { Play } from '../../lib/playbook';
import { scenePages } from '../../lib/scene-page';
import { endOf, openingOf } from './night-pages';

function nightOf(campaign: Campaign, session: Session, anytime?: Play[]) {
  const planned = scenePages(session, anytime),
    trips = (memoryOf(campaign).detours || []).filter((d) => d.sessionId === session.id);
  return {
    trips,
    pages: withGuests(withDetours(planned, trips), campaign, session.id),
    // Whether the plan names no scenes, so the whole of it is one page and the table is always in it.
    whole: planned.length === 1 && !planned[0].scene,
  };
}
// Everything the Play screen cuts from the session's plan: a page for each scene, with the trips and the people made up on
// the night among them, the cards that go with them, and how the night opens and ends.
export function useNight(campaign: Campaign, session: Session) {
  const anytime = memoryOf(campaign).playbook?.anytime,
    night = useMemo(() => nightOf(campaign, session, anytime), [campaign, session, anytime]);
  return {
    ...night,
    cards: useMemo((): Play[] => [...session.branches, ...(anytime || [])], [session, anytime]),
    opening: useMemo(() => openingOf(campaign, session), [campaign, session]),
    end: useMemo(() => endOf(session), [session]),
  };
}
