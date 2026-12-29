import { useEffect, useEffectEvent } from 'react';
import type { Campaign } from '../lib/campaign';
import { lastAction, notePress } from '../lib/left-open';
import {
  BEAT,
  beatClock,
  closeClock,
  loadClock,
  settleClock,
  startClock,
} from '../lib/session-clock';

// Keeps the session clock honest: it runs only while the game does. Leaving the game, opening another session or closing
// the app stops it, and coming back goes on from there.
export function useGameClock(
  campaigns: Campaign[],
  campaign: Campaign,
  sessionId: string,
  live: boolean,
  ready: boolean,
) {
  const settle = useEffectEvent(() => {
    for (const c of campaigns)
      for (const s of c.sessions)
        if (loadClock(s.id).start !== null) settleClock(s.id, lastAction(c, s.id));
  });
  useEffect(() => {
    if (ready) settle();
  }, [ready]);
  useEffect(() => {
    if (!live) return;
    if (loadClock(sessionId).closed) startClock(sessionId);
    beatClock(sessionId);
    const timer = setInterval(() => beatClock(sessionId), BEAT);
    return () => {
      clearInterval(timer);
      closeClock(sessionId);
    };
  }, [live, sessionId]);
  const press = useEffectEvent(() => notePress(campaign, sessionId));
  useEffect(() => {
    if (!live) return;
    let last = 0;
    const pressed = () => {
      if (Date.now() - last < BEAT) return;
      last = Date.now();
      press();
    };
    window.addEventListener('pointerdown', pressed, true);
    window.addEventListener('keydown', pressed, true);
    return () => {
      window.removeEventListener('pointerdown', pressed, true);
      window.removeEventListener('keydown', pressed, true);
    };
  }, [live, sessionId]);
}
