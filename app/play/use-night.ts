import { useMemo } from 'react';
import type { Campaign, Session } from '../../lib/campaign';
import { memoryOf } from '../../lib/memory';
import type { Play } from '../../lib/playbook';
import { scenePages } from '../../lib/scene-page';
import { endOf, openingOf } from './night-pages';

// Everything the Play screen cuts from the session's plan: a page for each scene, the cards that go with them, and how
// the night opens and ends.
export function useNight(campaign: Campaign, session: Session) {
  const anytime = memoryOf(campaign).playbook?.anytime;
  return {
    pages: useMemo(() => scenePages(session, anytime), [session, anytime]),
    cards: useMemo((): Play[] => [...session.branches, ...(anytime || [])], [session, anytime]),
    opening: useMemo(() => openingOf(campaign, session), [campaign, session]),
    end: useMemo(() => endOf(session), [session]),
  };
}
