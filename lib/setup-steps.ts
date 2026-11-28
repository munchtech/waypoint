import type { Campaign } from './campaign';
import { memoryOf } from './memory';

// The steps a new campaign needs before its first game, each ticked off by what is already in the campaign.
export function setupSteps(c: Campaign) {
  const m = memoryOf(c),
    site = m.site;
  return [
    {
      id: 'party',
      title: 'Add your party',
      detail: 'Each player’s character, so plans and the player site can name them.',
      done: (m.roster || []).some((r) => r.name.trim()),
    },
    {
      id: 'world',
      title: 'Sketch your world',
      detail: 'A home base, a patron, the first quest and a villain. A line each starts the wiki.',
      done: m.pages.length >= 3,
    },
    {
      id: 'plan',
      title: 'Plan session 1',
      detail: 'What could happen at the first game. Waypoint builds the session guide from it.',
      done: !!c.sessions[0]?.plan.trim(),
    },
    {
      id: 'known',
      title: 'Mark what the players know',
      detail: 'Pages marked Party knows can go on the player site. Everything else stays yours.',
      done: m.pages.some((p) => p.visibility === 'Party knows'),
    },
    {
      id: 'site',
      title: 'Set up the player site',
      detail: 'A welcome, your house rules and what the party has learned, in one file to send.',
      done: !!(site?.entries.length || site?.pages?.length || site?.intro?.trim()),
    },
  ] as const;
}
export type SetupStep = ReturnType<typeof setupSteps>[number]['id'];
