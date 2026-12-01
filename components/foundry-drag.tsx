'use client';
// Dragging a creature's name from Waypoint onto Foundry's map: the Waypoint Bridge module puts a token there with the
// creature's stat block, ready to roll (Alt hides it, Shift leaves it off the grid, and in a running fight it joins
// and rolls initiative). Offered only while this campaign's world is open in Foundry. The drag carries only an id;
// Waypoint gets the actor ready as the drag starts and keeps it for the module to fetch on the drop.
import type { DragEvent } from 'react';
import type { Campaign } from '../lib/campaign';
import type { EncounterCreature } from '../lib/combat';
import type { RuleEntry } from '../lib/rules';
import { fightCommand, foundryCall, pairingFor, useFoundryLive } from '../lib/foundry-live';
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

export function useFoundryDrag(campaign?: Campaign) {
  const live = useFoundryLive();
  const pairing = campaign ? pairingFor(live.status, campaign) : null;
  if (!campaign || !live.status?.on || !pairing?.online) return null;
  return (creature: DragCreature) => ({
    draggable: true,
    'data-foundry-drag': '',
    onDragStart: (e: DragEvent<HTMLElement>) => {
      const id = 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      e.dataTransfer.effectAllowed = 'copy';
      e.dataTransfer.setData('text/plain', foundryDragData(id, creature.name));
      const { load, ...rest } = creature;
      void fightCommand(campaign, '', [{ ...rest, count: 1 }], (n) => (load ? load() : loadBase(n)))
        .then((cmd) => ({ creatures: cmd.creatures, bundle: cmd.bundle, assets: cmd.assets }))
        .catch((err: unknown) => ({
          error: err instanceof Error ? err.message : 'Waypoint could not get it ready.',
        }))
        .then((drop) => foundryCall('drop', { id, drop }))
        .catch(() => {});
    },
  });
}
