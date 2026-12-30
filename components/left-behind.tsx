import { useState } from 'react';
import type { Campaign, Session } from '../lib/campaign';
import { missedPlays, notPlayed, useOpenedPlays } from '../lib/opened-plays';
import type { Play } from '../lib/playbook';
import { sceneShort } from '../lib/scene-now';
import MissedPlays from './missed-plays';

// The scene the table just left, and the cards of it that were opened but never recorded.
export type Missed = { scene: string; plays: Play[]; done: () => void };
export function useMissedCards(
  campaign: Campaign,
  session: Session,
  nowScene: string,
  scenes: readonly string[],
  live: boolean,
): Missed {
  const [was, setWas] = useState({ session: session.id, now: nowScene, left: '' });
  if (was.session !== session.id || was.now !== nowScene) {
    const onward = scenes.indexOf(nowScene) > scenes.indexOf(was.now);
    setWas({
      session: session.id,
      now: nowScene,
      left: was.session === session.id && onward ? was.now : '',
    });
  }
  const opened = useOpenedPlays(session.id),
    plays =
      live && was.left && was.session === session.id
        ? missedPlays(campaign, session, opened, was.left)
        : [];
  return {
    scene: was.left,
    plays,
    done: () => {
      notPlayed(
        session.id,
        plays.map((p) => p.id),
      );
      setWas((w) => ({ ...w, left: '' }));
    },
  };
}
// Asks about them once, where the DM is looking when the next scene starts.
export default function LeftBehind({
  missed,
  onRecord,
}: {
  missed: Missed;
  onRecord: (play: Play) => void;
}) {
  return (
    <MissedPlays
      title={
        'Did any of these happen in ' + sceneShort(missed.scene) + '? Click the ones that did.'
      }
      plays={missed.plays}
      onRecord={onRecord}
      onDone={missed.done}
    />
  );
}
