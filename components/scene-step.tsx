import { useMemo } from 'react';
import { Eye, MapPin } from 'lucide-react';
import type { Campaign, Session } from '../lib/campaign';
import { foundryOf } from '../lib/foundry-sync';
import { sceneMapFor } from '../lib/scene-maps';
import { firstScene, nextScene, sceneShort, sceneTitled, sessionScenes } from '../lib/scene-now';
import { guideSections } from '../lib/session-notes';
import { useFoundryWorld } from './foundry-live';
import { useReadingSection } from './use-reading-section';

// The scene the table is in, above the notes. Reading ahead or jumping around the notes never moves it; its button does,
// and with Foundry following, that is what changes the players' map. The button offers the scene being read, or else
// the next scene, so moving on when a scene ends is one press.
export default function SceneStep({
  campaign,
  session,
  now,
  jumped,
  onStart,
}: {
  campaign: Campaign;
  session: Session;
  now: string;
  // The section last jumped to in the notes.
  jumped: string;
  // ahead: the scene came from the order, not from reading it, so the notes should go to it.
  onStart: (scene: string, ahead: boolean) => void;
}) {
  const sections = useMemo(() => guideSections(session.plan), [session.plan]),
    scenes = useMemo(() => sessionScenes(session), [session]),
    read = sceneTitled(scenes, useReadingSection(sections, jumped)),
    { online } = useFoundryWorld(campaign),
    f = foundryOf(campaign);
  if (!scenes.length) return null;
  const at = scenes.includes(now) ? now : '',
    reading = read && read !== at ? read : '',
    next = reading || (at ? nextScene(scenes, at) : firstScene(scenes)),
    follows = online && !!f.follow && f.parts.includes('maps'),
    // Reading back over an earlier scene shouldn't look like the next thing to press.
    back = !!reading && !!at && scenes.indexOf(reading) < scenes.indexOf(at),
    // The next scene in order sits ready, but quieter, while the table is still in this one.
    later = !reading && !!at,
    map = next && follows ? sceneMapFor(campaign, session.id, next) : undefined;
  return (
    <div className="scene-step" role="group" aria-label="The scene the table is in">
      <small className="eyebrow">Table</small>
      <strong className="scene-step-now">{at || 'No scene started yet'}</strong>
      {next && (
        <button
          type="button"
          className={'button small' + (back || later ? '' : ' primary')}
          title={
            map
              ? 'Foundry shows ' + map.title + ' to every player'
              : 'Makes this the scene the table is in' +
                (online && !f.follow ? '. Tick Foundry follows to change the players’ map too' : '')
          }
          onClick={() => onStart(next, !reading)}
        >
          {map ? <Eye size={14} /> : <MapPin size={14} />}
          {(map ? 'Show players ' : back ? 'Go back to ' : 'Start ') + sceneShort(next)}
        </button>
      )}
      {reading && at && (
        <small className="scene-step-note">
          Reading only. {follows ? 'The players’ map hasn’t changed.' : 'The table hasn’t moved.'}
        </small>
      )}
    </div>
  );
}
