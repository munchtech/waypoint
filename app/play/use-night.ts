import { useMemo } from 'react';
import type { Campaign, Session } from '../../lib/campaign';
import { WHOLE, withDetours } from '../../lib/detour';
import { keptFor, keptPages } from '../../lib/kept-plays';
import { withGuests } from '../../lib/made-up';
import { memoryOf } from '../../lib/memory';
import type { Play } from '../../lib/playbook';
import { scenePages } from '../../lib/scene-page';
import { endOf, openingOf } from './night-pages';

function nightOf(campaign: Campaign, session: Session, anytime?: Play[]) {
  const planned = scenePages(session, anytime),
    trips = (memoryOf(campaign).detours || []).filter((d) => d.sessionId === session.id),
    groups = keptFor(campaign, session).filter((g) => g.whole && !g.waits),
    kept = keptPages(groups, anytime),
    own = withDetours(planned, trips);
  return {
    trips,
    // Scenes nobody got to in an earlier session come before tonight's own. Beside them a plan that is one page needs a
    // name to come back to.
    pages: withGuests(
      kept.length ? [...kept, ...own.map((p) => (p.scene ? p : { ...p, scene: WHOLE }))] : own,
      campaign,
      session.id,
    ),
    // Whether the plan names no scenes, so the whole of it is one page and the table is always in it.
    whole: planned.length === 1 && !planned[0].scene,
    keptCards: groups.flatMap((g) => g.from.branches.filter((p) => p.scene === g.scene)),
  };
}
// Everything the Play screen cuts from the session's plan: a page for each scene, with the scenes kept from before, the
// trips and the people made up on the night among them, the cards that go with them, and how the night opens and ends.
export function useNight(campaign: Campaign, session: Session) {
  const anytime = memoryOf(campaign).playbook?.anytime,
    night = useMemo(() => nightOf(campaign, session, anytime), [campaign, session, anytime]),
    { keptCards } = night;
  return {
    ...night,
    cards: useMemo(
      (): Play[] => [...session.branches, ...(anytime || []), ...keptCards],
      [session, anytime, keptCards],
    ),
    opening: useMemo(() => openingOf(campaign, session), [campaign, session]),
    end: useMemo(() => endOf(session), [session]),
  };
}
