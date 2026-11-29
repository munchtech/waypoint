import type { Campaign } from './campaign';
import { memoryOf, type pageKinds, type WikiPage } from './memory';

// Import a campaign document without Claude: each heading becomes a wiki page and the text under it becomes the page.
// A heading such as "People" or "Places" sets the kind of the pages beneath it. Markdown headings (# or underlined) are
// used when the document has them; plain text falls back to short lines that stand on their own.
type Kind = (typeof pageKinds)[number];
export type DocSection = {
  title: string;
  body: string;
  kind: Kind;
  // The heading this one sits under, shown in the preview.
  group: string;
  // A page with this title is already in the wiki, so it is not added again.
  existing: boolean;
};
export const DOC_LIMIT = 400000;
export const DOC_PAGES = 300;

// Words in a heading that say what the pages under it are. Checked in order, so "House rules" is a Ruling, not a Faction.
const groupCues: [Kind, RegExp][] = [
  ['Ruling', /\b(house rules?|rulings?|table rules|rules)\b/i],
  ['Character', /\b(pcs?|player characters?|the party|party members?)\b/i],
  [
    'NPC',
    /\b(people|npcs?|characters?|cast|villains?|allies|enemies|who'?s who|personalities|rivals?|patrons?|monsters?|creatures?)\b/i,
  ],
  [
    'Faction',
    /\b(factions?|guilds?|organi[sz]ations?|houses|orders?|cults?|clans?|companies|groups?)\b/i,
  ],
  [
    'Location',
    /\b(places?|locations?|regions?|towns?|cities|city|villages?|dungeons?|sites?|areas?|geography|realms?|lands?|districts?|kingdoms?|settlements?)\b/i,
  ],
  ['Quest', /\b(quests?|hooks?|adventures?|missions?|jobs?|plots?|threads?)\b/i],
  ['Item', /\b(items?|treasures?|loot|artifacts?|artefacts?|relics?|equipment|weapons?)\b/i],
];
// Words in a page's own title, used when no heading above it says what it is.
const titleCues: [Kind, RegExp][] = [
  ['Faction', /\b(cult|guild|order|clan|company|brotherhood|sisterhood|circle|syndicate)\b/i],
  [
    'Location',
    /\b(inn|tavern|keep|tower|temple|castle|fort|fortress|manor|mine|caves?|cavern|forest|woods?|swamp|marsh|isle|island|harbou?r|port|bridge|market|village|town|city|ruins?|crypt|tomb|dungeon|vault)\b/i,
  ],
  ['Quest', /\b(quest|hunt|heist|rescue|mystery)\b/i],
  ['Item', /\b(sword|blade|ring|amulet|staff|wand|crown|tome|grimoire|cloak|shield|relic)\b/i],
];
const cue = (cues: [Kind, RegExp][], text: string) => cues.find(([, re]) => re.test(text))?.[0];

type Heading = { level: number; title: string; line: number; skip: number };
const fence = /^\s{0,3}(```|~~~)/;
const rule = /^\s*([-*_])(\s*\1){2,}\s*$/;
const listItem = /^\s*([-*+•]|\d+[.)])\s/;
function clean(t: string) {
  return t
    .replace(/\s+#+\s*$/, '')
    .replace(/[*_`]+/g, '')
    .replace(/\s*[:：]\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
}
function markdownHeadings(lines: string[]): Heading[] {
  const found: Heading[] = [];
  let inFence = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (fence.test(line)) inFence = !inFence;
    if (inFence) continue;
    const atx = /^\s{0,3}(#{1,6})(?:\s+|(?=[A-Za-z]))(.+)$/.exec(line);
    if (atx) {
      const title = clean(atx[2]);
      if (title) found.push({ level: atx[1].length, title, line: i, skip: 1 });
      continue;
    }
    const next = lines[i + 1] ?? '';
    const underline = /^\s{0,3}=+\s*$/.test(next) ? 1 : /^\s{0,3}-{2,}\s*$/.test(next) ? 2 : 0;
    if (
      underline &&
      line.trim() &&
      !listItem.test(line) &&
      !rule.test(line) &&
      (i === 0 || !lines[i - 1].trim() || found.at(-1)?.line === i - 1)
    ) {
      const title = clean(line);
      if (title) found.push({ level: underline, title, line: i, skip: 2 });
      i++;
    }
  }
  return found;
}
// Plain text: a short line with a blank line (or another heading) before it and text after it. A line in capitals or
// ending in a colon is a group heading, like "PEOPLE" or "Places:".
function plainHeadings(lines: string[]): Heading[] {
  const found: Heading[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim(),
      prev = i ? lines[i - 1].trim() : '',
      next = (lines[i + 1] ?? '').trim(),
      caps = /[A-Z]/.test(line) && line === line.toUpperCase(),
      group = caps || /[:：]$/.test(line);
    if (
      line.length < 2 ||
      line.length > 80 ||
      line.split(/\s+/).length > 10 ||
      (!next && !group) ||
      listItem.test(line) ||
      (!group && /[.,;!?…"'”)\]]$/.test(line))
    )
      continue;
    if (prev && found.at(-1)?.line !== i - 1) continue;
    const title = clean(caps ? titleCase(line) : line);
    if (title) found.push({ level: group ? 1 : 2, title, line: i, skip: 1 });
  }
  return found;
}
const titleCase = (t: string) =>
  t.toLowerCase().replace(/(^|\s)([a-zà-ÿ])/g, (m) => m.toUpperCase());

function trimBody(lines: string[]) {
  const out = [...lines];
  while (out.length && (!out[0].trim() || rule.test(out[0]))) out.shift();
  while (out.length && (!out.at(-1)!.trim() || rule.test(out.at(-1)!))) out.pop();
  return out.join('\n').trim();
}

// The pages a document would make, in document order. A heading with headings under it and no text of its own is a
// group, not a page. Two headings with the same title become one page.
export function docSections(
  c: Campaign | null,
  text: string,
): { sections: DocSection[]; more: number } {
  let lines = text.slice(0, DOC_LIMIT).replace(/\r\n?/g, '\n').split('\n');
  if (lines[0]?.trim() === '---') {
    const end = lines.findIndex((l, i) => i > 0 && l.trim() === '---');
    if (end > 0) lines = lines.slice(end + 1);
  }
  let heads = markdownHeadings(lines);
  if (!heads.length) heads = plainHeadings(lines);
  const titles = new Set((c ? memoryOf(c).pages : []).map((p) => p.title.trim().toLowerCase()));
  const stack: Heading[] = [],
    byTitle = new Map<string, DocSection>(),
    sections: DocSection[] = [];
  heads.forEach((h, n) => {
    while (stack.length && stack.at(-1)!.level >= h.level) stack.pop();
    const parents = [...stack];
    stack.push(h);
    const next = heads[n + 1],
      body = trimBody(lines.slice(h.line + h.skip, next ? next.line : lines.length)),
      hasChildren = !!next && next.level > h.level;
    if (!body && hasChildren) return;
    const kind =
      [...parents]
        .reverse()
        .reduce<Kind | undefined>((k, p) => k || cue(groupCues, p.title), undefined) ||
      cue(titleCues, h.title) ||
      'Lore';
    const key = h.title.toLowerCase(),
      same = byTitle.get(key);
    if (same) {
      if (body) same.body = same.body ? same.body + '\n\n' + body : body;
      return;
    }
    const section: DocSection = {
      title: h.title,
      body,
      kind,
      group: parents.at(-1)?.title || '',
      existing: titles.has(key),
    };
    byTitle.set(key, section);
    sections.push(section);
  });
  return { sections: sections.slice(0, DOC_PAGES), more: Math.max(0, sections.length - DOC_PAGES) };
}

// The wiki pages for the sections the DM kept. What players know is Confirmed and Party knows; the rest is Planned and
// DM only, and a quest stays Unresolved until it is played. Titles already in the wiki are never added twice.
export function docPages(
  c: Campaign,
  rows: (DocSection & { known: boolean })[],
  now: string,
  newId: () => string,
): WikiPage[] {
  const titles = new Set(memoryOf(c).pages.map((p) => p.title.trim().toLowerCase()));
  const made: WikiPage[] = [];
  for (const r of rows) {
    const key = r.title.trim().toLowerCase();
    if (!key || titles.has(key)) continue;
    titles.add(key);
    made.push({
      id: newId(),
      title: r.title.trim(),
      kind: r.kind,
      body: r.body,
      aliases: '',
      status: r.kind === 'Quest' ? 'Unresolved' : r.known ? 'Confirmed' : 'Planned',
      visibility: r.known ? 'Party knows' : 'DM only',
      sourceId: '',
      quote: '',
      updated: now,
      history: [],
    });
  }
  return made;
}
