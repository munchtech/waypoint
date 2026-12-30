import type { Campaign } from './campaign';
import type { CampaignMap } from './maps';
import { memoryOf } from './memory';

// Which map goes with each scene of a session, so Foundry can switch to it when the table moves on in Waypoint. The DM
// can pick one (or none) for a scene; until then the map whose name best fits the scene's is used.
export const sceneMapKey = (sessionId: string, scene: string) =>
  (sessionId + ':' + scene).slice(0, 300);

const common = new Set(
  'the a an of and in at to on by with from map maps scene part act level floor area chapter'.split(
    ' ',
  ),
);
const wordsOf = (s: string) =>
  new Set(
    s
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, ' ')
      .split(' ')
      .filter((w) => w.length > 1 && !common.has(w) && !/^\d+$/.test(w))
      .map((w) => (w.length > 3 ? w.replace(/s$/, '') : w)),
  );

// The map whose name is at least half in the scene's ("Scene 3: The Hollow Bell" finds Hollow Bell). A map's first
// level wins over its others, as it comes first.
export function guessMap(maps: readonly CampaignMap[], scene: string) {
  const want = wordsOf(scene);
  let best: CampaignMap | undefined,
    score = 0;
  for (const m of maps) {
    const own = [...wordsOf(m.title)];
    const hit = own.filter((w) => want.has(w)).length;
    if (!hit || hit * 2 < own.length) continue;
    const s = hit + hit / own.length;
    if (s > score) [best, score] = [m, s];
  }
  return best;
}

// The DM's pick for the scene: a map's id, '' for none, or undefined when they haven't picked.
export function linkedMap(c: Campaign, sessionId: string, scene: string) {
  const id = memoryOf(c).foundry?.sceneMaps?.[sceneMapKey(sessionId, scene)];
  if (id === undefined || id === '') return id;
  return (memoryOf(c).maps || []).some((m) => m.id === id) ? id : undefined;
}

export function sceneMapFor(c: Campaign, sessionId: string, scene: string) {
  if (!scene) return undefined;
  const maps = memoryOf(c).maps || [];
  const id = linkedMap(c, sessionId, scene);
  if (id !== undefined) return maps.find((m) => m.id === id);
  // A trip is named for where they are going, not where they are, so it shows only a map the DM picks.
  const trip = memoryOf(c).detours?.some((d) => d.sessionId === sessionId && d.title === scene);
  return trip ? undefined : guessMap(maps, scene);
}

// Picks the scene's map; null goes back to the best fit by name.
export function linkSceneMap(
  c: Campaign,
  sessionId: string,
  scene: string,
  map: string | null,
): Campaign {
  const m = memoryOf(c);
  const sceneMaps = { ...m.foundry?.sceneMaps };
  if (map === null) delete sceneMaps[sceneMapKey(sessionId, scene)];
  else sceneMaps[sceneMapKey(sessionId, scene)] = map;
  return { ...c, memory: { ...m, foundry: { ...m.foundry, sceneMaps } } };
}
