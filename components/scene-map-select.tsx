import type { Campaign } from '../lib/campaign';
import { memoryOf } from '../lib/memory';
import { linkedMap, linkSceneMap, mapByName } from '../lib/scene-maps';

// The map that goes with a scene: the one whose name fits it best until the DM picks one, or says it needs none.
export default function SceneMapSelect({
  campaign,
  sessionId,
  scene,
  label,
  before = '',
  title,
  update,
}: {
  campaign: Campaign;
  sessionId: string;
  scene: string;
  label: string;
  // Goes before the map found by its name, where nothing beside the box says what it is.
  before?: string;
  title?: string;
  update: (fn: (c: Campaign) => Campaign) => void;
}) {
  const maps = memoryOf(campaign).maps || [],
    guess = mapByName(campaign, sessionId, scene);
  return (
    <select
      aria-label={label}
      title={title}
      value={linkedMap(campaign, sessionId, scene) ?? '*'}
      onChange={(e) => {
        const map = e.target.value;
        update((c) => linkSceneMap(c, sessionId, scene, map === '*' ? null : map));
      }}
    >
      <option value="*">
        {before + (guess ? guess.title : before ? 'none by its name' : 'None yet')}
      </option>
      <option value="">No map</option>
      {maps.map((m) => (
        <option key={m.id} value={m.id}>
          {m.title}
        </option>
      ))}
    </select>
  );
}
