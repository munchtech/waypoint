import { isPossible, type Playbook, type Encounter, type Play } from './playbook';
import type { WikiPage } from './memory';
import { isHomebrew, type Bestiary } from './homebrew';

export type EncounterCreature = Encounter['creatures'][number];
export function sessionEncounters(pb: Playbook | undefined, sessionId: string) {
  if (!pb) return [];
  const listed = pb.briefs.find((brief) => brief.sessionId === sessionId)?.encounters || [];
  return pb.encounters.filter(
    (encounter) => encounter.sessionId === sessionId || listed.includes(encounter.id),
  );
}
const normalized = (text: string) =>
  text
    .toLowerCase()
    .replace(/^\s*[\d.]+\s*/, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
const inOrder = (want: string[], words: string[]) => {
  let at = 0;
  for (const w of words) if (w === want[at]) at++;
  return at === want.length;
};
// The fights a prepared play runs: the encounters its rules or response name ("Encounter: Quill's patrol."). Where it says
// "Encounter:" or points at the fight card, the name may be short ("The night raid" for The night raid on the Harrow
// house). Of several versions of one fight, the ones the world state allows.
export function playFights(
  play: Pick<Play, 'rules' | 'response'>,
  encounters: readonly Encounter[],
  pb?: Playbook,
) {
  const bare = (title: string) => normalized(title).replace(/^(the|a) /, ''),
    has = (text: string, name: string) => !!name && (' ' + text + ' ').includes(' ' + name + ' '),
    said = [play.rules, play.response].filter(Boolean).join(' '),
    text = normalized(said);
  let hits = encounters.filter((e) => has(text, bare(e.title)));
  if (!hits.length) {
    const named = [...said.matchAll(/\bencounters?:([^.;]*)/gi)].map((m) => m[1]).join(' '),
      where = normalized(/\bfight card\b/i.test(said) ? said : named);
    if (where)
      hits = encounters.filter((e) =>
        has(where, bare(e.title.split(/\s+(?:at|on|in|of|during)\s|\s*\(/)[0])),
      );
  }
  const open = hits.filter((e) => isPossible(pb, e));
  return (open.length ? open : hits).slice(0, 3);
}
// The campaign's stat block a name points to: its exact name first, then (when only one block fits) the name without its
// bracket or its epithet ("The Glass Sexton", "Keeper of the Seventh"), then a shortened name ("Captain Rook" for
// Captain Dessa Rook). A one-word name only ever matches exactly, so "Mage" stays the library's Mage. A homebrew copy
// matches only its exact name, so "Goblin (homebrew)" never takes the place of a plain Goblin.
function campaignBlock(clean: string, pb?: Bestiary) {
  const want = normalized(clean),
    all = pb?.statblocks || [],
    blocks = all.filter((b) => !isHomebrew(b)),
    one = <T>(hits: T[]) => (hits.length === 1 ? hits[0] : undefined);
  if (!want) return undefined;
  return (
    all.find((b) => normalized(b.name) === want) ||
    one(
      blocks.filter((b) => {
        const bare = b.name.replace(/\s*\(.*$/, '');
        return [bare, bare.split(/,\s*/)[1] || ''].some((part) => normalized(part) === want);
      }),
    ) ||
    (want.includes(' ')
      ? one(blocks.filter((b) => inOrder(want.split(' '), normalized(b.name).split(' '))))
      : undefined)
  );
}
// A creature named in text ("Druid", "Hushman Sergeant"): the campaign's own stat block when it has one, else the offline
// library's creature of that name.
export function creatureByName(name: string, pb?: Bestiary, cr = ''): EncounterCreature {
  const clean = name.replace(/\s*\(.*$/, '').trim(),
    block = campaignBlock(clean, pb);
  return block
    ? { name: block.name, statblock: block.id, base: block.base, cr: block.cr, count: 1 }
    : { name: clean, base: clean, cr, count: 1 };
}
// A "Stat block" cell of a session table ("Noble, two Toughs", "Hush Cultist (Wat); no stats (Pip)"), cut into its
// parts; a part that names a creature carries that name, the joins and "No stats" or "None" carry none.
export function cellCreatures(text: string): { part: string; name?: string }[] {
  return text.split(/(,\s*|\s+\+\s+|\s+and\s+|;\s*)/).map((part, i) => {
    const bare = part.replace(/\(.*?\)/g, '').trim(),
      counted = bare.match(/^(?:a|an|one|two|three|four|five|six|\d+)\s+(.+)$/i),
      name = counted ? counted[1].replace(/(?<=[a-z])s$/, '') : bare;
    return i % 2 === 0 && /^\p{Lu}[\p{L}' -]{2,}$/u.test(name) && !/^(?:No|None)\b/i.test(name)
      ? { part, name }
      : { part };
  });
}
// The book's NPC entries name their numbers in a line like "**2024 stat block:** Druid (CR 2), with reed-healing flavour"
// or "**Stat-lite:** Use Scholar (CR 1) for talk". A flavoured name ("Commoner-clerk") falls back to its base creature, and
// one for a while ("Stilled Person until calmed; Commoner once thawed") is what they are at first.
export function statLine(body: string, pb?: Bestiary): EncounterCreature[] {
  const m = body.match(
    /(?:[Ss]tat block|Stat-lite):?\*\*:?\s*(?:Use\s+)?([A-Z][\p{L}' -]*?)(?:\s+(?:stats|(?:until|while|once|when|if|with|for)\s[^.,;\n]*))?\s*(?:\(CR ([\d/]+)[^)]*\)|[.,;\n]|$)/u,
  );
  if (!m) return [];
  const found = creatureByName(m[1], pb, m[2] || '');
  return [
    found.statblock || !m[1].includes('-')
      ? found
      : creatureByName(m[1].split('-')[0], pb, m[2] || ''),
  ];
}
export function pageCreatures(page: WikiPage, pb?: Bestiary): EncounterCreature[] {
  if (!pb) return statLine(page.body);
  const names = [page.title, ...page.aliases.split(/[,;\n]/)]
    .map(normalized)
    .filter((name) => name.length >= 4);
  const matches = (name: string) =>
    names.some((alias) => {
      const candidate = normalized(name);
      return candidate === alias || (' ' + candidate + ' ').includes(' ' + alias + ' ');
    });
  const blocks = pb.statblocks.map((block) => ({
    name: block.name,
    statblock: block.id,
    base: block.base,
    cr: block.cr,
    count: 1,
  }));
  const all = [...pb.encounters.flatMap((encounter) => encounter.creatures), ...blocks];
  const exact = all.filter((creature) => names.includes(normalized(creature.name)));
  const named = exact.length ? exact : all.filter((creature) => matches(creature.name));
  const candidates = named.length ? named : statLine(page.body, pb);
  return candidates.filter(
    (creature, i, list) =>
      list.findIndex(
        (other) => (other.statblock || other.base) === (creature.statblock || creature.base),
      ) === i,
  );
}
