'use client';
// Dragging a creature's name from Waypoint onto Foundry's map: the Waypoint Bridge module puts a token there with the
// creature's stat block, ready to roll (Alt hides it, Shift leaves it off the grid, and in a running fight it joins
// and rolls initiative). Offered only while this campaign's world is open in Foundry. The drag carries only an id;
// Waypoint gets the actor ready as the drag starts and keeps it for the module to fetch on the drop.
import type { DragEvent } from 'react';
import type { Campaign } from '../lib/campaign';
import { pageCreatures, type EncounterCreature } from '../lib/combat';
import type { RuleEntry } from '../lib/rules';
import { memoryOf, type WikiPage } from '../lib/memory';
import { bestiaryOf } from '../lib/homebrew';
import { pageName } from '../lib/page-name';
import { foundryOf, type LivePart } from '../lib/foundry-sync';
import {
  fightCommand,
  foundryCall,
  pairingFor,
  readyShowDrop,
  useFoundryLive,
} from '../lib/foundry-live';
import { appFetch } from '../lib/transport';
import { loadBase } from './creature-stats';

// A rules library creature, as dragged: that exact entry, or the campaign's homebrew stat block of that id.
export function ruleCreature(e: { id: string; name: string; source: string }): DragCreature {
  if (e.source === 'Homebrew') return { name: e.name, statblock: e.id, base: '', cr: '' };
  return {
    name: e.name,
    base: e.name,
    cr: '',
    load: async () => {
      const r = await appFetch('/api/rules/entry', {
        method: 'POST',
        body: JSON.stringify({ id: e.id }),
      });
      if (!r.ok) throw Error('The ' + e.name + ' stat block could not be opened.');
      return r.json() as Promise<RuleEntry>;
    },
  };
}

export type DragCreature = Omit<EncounterCreature, 'count'> & {
  // The exact rules entry, when the name could match more than one edition's.
  load?: () => Promise<RuleEntry>;
};
export const dragHint = 'Drag onto the Foundry map for a token with this stat block, ready to roll';

export function foundryDragData(id: string, name: string) {
  return JSON.stringify({ type: 'WaypointCreature', id, name });
}

// Anything dragged by its name from wherever it shows in Waypoint onto Foundry's map: a creature as a token; a wiki
// page as what it stands for (below); a handout opened for every player; a map as the scene every player sees.
export type DragThing =
  | { creature: DragCreature }
  | { page: WikiPage }
  | { handout: { id: string; title: string } }
  | { map: { id: string; title: string } };
type ShowWhat = { handout?: string; page?: string; map?: string };
type Drop = { creature: DragCreature } | { show: ShowWhat; name: string; part: LivePart };

// An NPC or character is a token: with the stat block it goes by, or by name for an actor Foundry already has (a
// player's character). Any other page opens for every player, when the party knows it.
export function pageDrop(c: Campaign, page: WikiPage): Drop | null {
  if (page.kind === 'NPC' || page.kind === 'Character') {
    const [cr] = pageCreatures(page, bestiaryOf(memoryOf(c))),
      name = pageName(page);
    return {
      creature: cr
        ? { name, statblock: cr.statblock, base: cr.base, cr: cr.cr }
        : { name, base: '', cr: '' },
    };
  }
  return page.visibility === 'Party knows'
    ? { show: { page: page.id }, name: pageName(page), part: 'wiki' }
    : null;
}
function dropOf(c: Campaign, thing: DragThing): Drop | null {
  if ('creature' in thing) return thing;
  if ('page' in thing) return pageDrop(c, thing.page);
  if ('handout' in thing)
    return { show: { handout: thing.handout.id }, name: thing.handout.title, part: 'handouts' };
  return { show: { map: thing.map.id }, name: thing.map.title, part: 'maps' };
}
// A search hit (Read & explore, quick navigation) as something to drag: a party member is a token of the actor Foundry
// has by that name.
export function hitThing(
  c: Campaign,
  hit: { kind: string; id: string; title: string },
): DragThing | null {
  const m = memoryOf(c);
  if (hit.kind === 'Wiki') {
    const page = m.pages.find((p) => p.id === hit.id);
    return page ? { page } : null;
  }
  if (hit.kind === 'Handout') return { handout: { id: hit.id, title: hit.title } };
  if (hit.kind === 'Map') return { map: { id: hit.id, title: hit.title } };
  if (hit.kind === 'Character') return { creature: { name: hit.title, base: '', cr: '' } };
  if (hit.kind === 'Creature') {
    const b = bestiaryOf(m)?.statblocks.find((b) => b.id === hit.id);
    return b ? { creature: { name: b.name, statblock: b.id, base: b.base, cr: b.cr } } : null;
  }
  return null;
}
export function dropHint(c: Campaign, thing: DragThing) {
  const d = dropOf(c, thing);
  if (!d) return '';
  if ('creature' in d) return dragHint;
  return thing && 'map' in thing
    ? 'Drag onto Foundry to make this map the scene every player sees'
    : 'Drag onto Foundry to open this for every player';
}

// Props that make a name draggable onto Foundry, offered only while this campaign's world is open there, for what
// Foundry can take: a show needs that part of the campaign synced. The drag carries only an id; Waypoint gets it ready
// as the drag starts and keeps it for the module to fetch on the drop.
export function useThingDrag(campaign?: Campaign) {
  const live = useFoundryLive();
  const pairing = campaign ? pairingFor(live.status, campaign) : null;
  if (!campaign || !pairing || !live.status?.on || !pairing.online) return null;
  const parts = foundryOf(campaign).parts;
  return (thing: DragThing) => {
    const d = dropOf(campaign, thing);
    if (!d || ('part' in d && !parts.includes(d.part))) return null;
    return {
      draggable: true,
      'data-foundry-drag': '',
      onDragStart: (e: DragEvent<HTMLElement>) => {
        const id = 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
        e.stopPropagation();
        e.dataTransfer.effectAllowed = 'copy';
        if (!('creature' in d)) {
          e.dataTransfer.setData(
            'text/plain',
            JSON.stringify({ type: 'WaypointShow', id, name: d.name || 'it' }),
          );
          void readyShowDrop(campaign, pairing.id, id, d.show).catch(() => {});
          return;
        }
        const creature = d.creature;
        e.dataTransfer.setData('text/plain', foundryDragData(id, creature.name));
        const { load, ...rest } = creature;
        void fightCommand(campaign, '', [{ ...rest, count: 1 }], (n) =>
          load ? load() : loadBase(n),
        )
          .then((cmd) => ({ creatures: cmd.creatures, bundle: cmd.bundle, assets: cmd.assets }))
          .catch((err: unknown) => ({
            error: err instanceof Error ? err.message : 'Waypoint could not get it ready.',
          }))
          .then((drop) => foundryCall('drop', { id, drop }))
          .catch(() => {});
      },
    };
  };
}

export function useFoundryDrag(campaign?: Campaign) {
  const drag = useThingDrag(campaign);
  return drag ? (creature: DragCreature) => drag({ creature })! : null;
}
