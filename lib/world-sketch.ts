import type { Campaign } from './campaign';
import { memoryOf, type WikiPage } from './memory';

// "Sketch your world": a few lines a new DM fills in, turned into linked wiki pages. Each slot knows its page kind, whether
// players usually know it at the start, and how it connects to the others, so the wiki and the relationship web have
// something to show before the first game.
export const sketchSlots = [
  {
    id: 'home',
    label: 'Home base',
    kind: 'Location',
    hint: 'Where the party starts: a town, a ship, a guildhall.',
    known: true,
  },
  {
    id: 'patron',
    label: 'Patron',
    kind: 'NPC',
    hint: 'Who gives the party work, help or a reason to stay.',
    known: true,
  },
  {
    id: 'quest',
    label: 'First quest',
    kind: 'Quest',
    hint: 'What the party is asked to do first.',
    known: true,
  },
  {
    id: 'villain',
    label: 'Villain',
    kind: 'NPC',
    hint: 'Who is behind the trouble, and what they want.',
    known: false,
  },
  {
    id: 'faction',
    label: 'A faction',
    kind: 'Faction',
    hint: 'A group with its own aims: a guild, a cult, a noble house.',
    known: false,
  },
] as const;
export type SketchSlot = (typeof sketchSlots)[number]['id'];
export type SketchRow = { name: string; line: string; known: boolean };
// How each slot links to the others when both are filled in: [from, to, label].
const links: [SketchSlot, SketchSlot, string][] = [
  ['patron', 'home', 'based in'],
  ['patron', 'quest', 'offers'],
  ['quest', 'home', 'begins in'],
  ['villain', 'quest', 'is behind'],
  ['villain', 'faction', 'tied to'],
  ['faction', 'home', 'active in'],
];
// The pages to add. A name the wiki already has is linked to, not added again. What players know is Confirmed and
// marked Party knows; the rest is Planned and DM only. The first quest stays Unresolved until it is played.
export function sketchPages(
  c: Campaign,
  rows: Partial<Record<SketchSlot, SketchRow>>,
  now: string,
  newId: () => string,
): WikiPage[] {
  const existing = memoryOf(c).pages,
    ids: Partial<Record<SketchSlot, string>> = {},
    made: WikiPage[] = [];
  for (const slot of sketchSlots) {
    const row = rows[slot.id],
      name = row?.name.trim();
    if (!row || !name) continue;
    const same = existing.find((p) => p.title.trim().toLowerCase() === name.toLowerCase());
    if (same) {
      ids[slot.id] = same.id;
      continue;
    }
    const id = newId();
    ids[slot.id] = id;
    made.push({
      id,
      title: name,
      kind: slot.kind,
      body: row.line.trim(),
      aliases: '',
      status: slot.id === 'quest' ? 'Unresolved' : row.known ? 'Confirmed' : 'Planned',
      visibility: row.known ? 'Party knows' : 'DM only',
      sourceId: '',
      quote: '',
      updated: now,
      history: [],
    });
  }
  for (const [from, to, label] of links) {
    const page = made.find((p) => p.id === ids[from]),
      target = ids[to];
    if (!page || !target) continue;
    page.related = [...(page.related || []), target];
    page.relations = { ...page.relations, [target]: label };
  }
  return made;
}
