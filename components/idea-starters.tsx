'use client';
import type { Campaign, Session } from '../lib/campaign';
import { memoryOf } from '../lib/memory';
import type { Play } from '../lib/playbook';
import { titleNames } from '../lib/wiki-mentions';
import { sceneNotes, sessionScenes } from '../lib/scene-now';

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// "Scene 3: The Mere Memory Shore (optional)" → "The Mere Memory Shore".
export const sceneName = (scene: string) =>
  scene
    .replace(/^(scene|part|act)\s+[\w.]+\s*[:.–—-]\s*/i, '')
    .replace(/\s*\([^)]*\)\s*$/, '')
    .trim() || scene;
// The people from the wiki a scene's notes name, the most-mentioned first, each by the fullest name the notes use.
function sceneCast(campaign: Campaign, text: string, max = 2) {
  if (!text) return [];
  const found: { name: string; hits: number }[] = [];
  for (const page of memoryOf(campaign).pages) {
    if (page.kind !== 'NPC') continue;
    const { names, single } = titleNames(page);
    let hits = 0,
      name = '';
    for (const n of new Set([page.title, ...names, ...single])) {
      const h = text.match(new RegExp('\\b' + escapeRe(n) + '\\b', 'gu'))?.length || 0;
      hits += h;
      if (h && n.length > name.length) name = n;
    }
    if (hits) found.push({ name, hits });
  }
  return found
    .sort((a, b) => b.hits - a.hits)
    .slice(0, max)
    .map((f) => f.name);
}
// Starting points for Create an idea, from the kind of idea, the scene it is for (empty for the whole session), the
// people that scene names and the path open on the desk.
function starters(kind: string, scene: string, who: string, play: string) {
  const lower = kind === 'NPC' ? 'NPC' : kind.toLowerCase(),
    named = scene ? '“' + scene + '”' : '',
    inScene = scene ? ' in ' + named : '';
  const lead = play
    ? kind === 'DM response'
      ? `The party takes “${play}” somewhere the notes don't cover. What happens?`
      : `A ${lower} that grows out of “${play}”`
    : '';
  const by: Record<string, string[]> = {
    'DM response': [
      `The players try something I didn't plan for${inScene}. How does the world answer?`,
      who
        ? `They press ${who} for something ${who} won't give up. What does ${who} say?`
        : `The party wants to skip ahead${inScene}. What still has to reach them?`,
      `A player asks something${inScene} the notes don't answer. What's true?`,
    ],
    NPC: [
      `Someone${inScene} the party could talk to, who wants something from them`,
      who
        ? `Someone who knows ${who} better than the party does`
        : `A rival who turns up${inScene}`,
      `A bystander${inScene} with a reason to lie`,
    ],
    Encounter: [
      `A short fight that could break out${inScene}`,
      `A tense moment${inScene} that isn't a fight`,
      who ? `${who}'s people, if things turn ugly` : 'Trouble that catches up with the party later',
    ],
    Location: [
      `A side room or nearby spot${inScene} the party might wander into`,
      `Where the party ends up if they take the wrong road${scene ? ' out of ' + named : ''}`,
      who
        ? `Where ${who} goes when no one is watching`
        : `A place${inScene} with a secret of its own`,
    ],
    Clue: [
      `A clue${inScene} that points toward what comes next`,
      who
        ? `Something ${who} lets slip without meaning to`
        : `A clue the party finds only if they look closely${inScene}`,
      `A second way to learn what ${named || 'tonight'} is meant to reveal, if they miss it`,
    ],
    Loot: [
      `Something worth taking${inScene}`,
      who
        ? `What ${who} offers to buy the party's help`
        : 'A reward that pulls them toward the next scene',
      `A small, odd item with a story${scene ? ' tied to ' + named : ''}`,
    ],
    Twist: [
      `A twist that could land${scene ? ' during ' + named : ' tonight'}`,
      who ? `What ${who} has been hiding` : `A secret${inScene} that changes what the party wants`,
      `An earlier choice of theirs that catches up with them${inScene}`,
    ],
  };
  return [lead, ...(by[kind] || by['DM response'])].filter(Boolean).slice(0, 3);
}
export default function IdeaStarters({
  campaign,
  session,
  kind,
  scene,
  onScene,
  play,
  onPick,
}: {
  campaign: Campaign;
  session: Session;
  kind: string;
  scene: string;
  onScene: (scene: string) => void;
  play?: Play;
  onPick: (prompt: string) => void;
}) {
  const scenes = sessionScenes(session),
    chosen = scenes.includes(scene) ? scene : '',
    cast = sceneCast(campaign, chosen ? sceneNotes(session.plan, chosen) : '');
  return (
    <div className="idea-for">
      {scenes.length > 0 && (
        <label>
          <span>For</span>
          <select value={chosen} onChange={(e) => onScene(e.target.value)}>
            <option value="">The whole session</option>
            {scenes.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="idea-starters" aria-label="Starting points">
        <small>Start from</small>
        {starters(kind, chosen ? sceneName(chosen) : '', cast[0] || '', play?.title || '').map(
          (s) => (
            <button key={s} type="button" onClick={() => onPick(s)}>
              {s}
            </button>
          ),
        )}
      </div>
    </div>
  );
}
