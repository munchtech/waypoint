import type { Campaign } from './campaign';
import { memoryOf } from './memory';
import { pageName } from './page-name';
import { playWords, roadCard, type Play } from './playbook';
import { importNote } from './session-notes';
import {
  indexOf,
  isQuestion,
  scorer,
  searchWords,
  travelling,
  wordFit,
  type Indexed,
} from './word-match';

export type SearchHit = {
  id: string;
  kind:
    | 'Wiki'
    | 'Journal'
    | 'Event'
    | 'Session'
    | 'Material'
    | 'Play'
    | 'Rule'
    | 'Character'
    | 'Handout'
    | 'Creature'
    | 'Encounter'
    | 'Map';
  title: string;
  // Other names a wiki page goes by; searched with the title.
  aliases?: string;
  body: string;
  status: string;
  date: string;
  sessionId?: string;
  sourceId?: string;
  // What a wiki page is about: NPC, Location, Lore…
  pageKind?: string;
  score: number;
};
// How many of the words typed a text has; one that is only nearly right counts for half. For many texts against the same
// words, which may be a whole request: each word is only compared once.
export function relevanceTo(query: string) {
  const typed = searchWords(query),
    seen = new Map<string, [at: number, fit: number][]>();
  return (text: string) => {
    const best = new Map<number, number>();
    for (const word of searchWords(text)) {
      let fits = seen.get(word);
      if (!fits) {
        fits = [];
        for (let i = 0; i < typed.length; i++) {
          const fit = wordFit(word, typed[i]);
          if (fit) fits.push([i, fit > 0.5 ? 1 : fit]);
        }
        seen.set(word, fits);
      }
      for (const [i, fit] of fits) if (fit > (best.get(i) || 0)) best.set(i, fit);
    }
    return [...best.values()].reduce((sum, fit) => sum + fit, 0);
  };
}
export const relevance = (text: string, query: string) => relevanceTo(query)(text);

// `from` is what the entry was made of, so its words are only cut once (lib/word-match).
type Entry = Omit<SearchHit, 'score'> & { from: object; play?: Play };
const playEntry = (p: Play, status: string, sessionId?: string): Entry => ({
  from: p,
  play: p,
  id: p.id,
  kind: 'Play',
  title: p.title,
  body: [p.why, p.readAloud, p.response, p.consequence, p.rules, p.later, p.fallback]
    .filter(Boolean)
    .join('\n'),
  status,
  date: '',
  sessionId,
});
function entriesOf(c: Campaign): Entry[] {
  const m = memoryOf(c);
  return [
    ...m.pages.map((p) => ({
      from: p,
      id: p.id,
      kind: 'Wiki' as const,
      title: pageName(p),
      aliases: p.aliases,
      body: p.body,
      status: p.status + ' · ' + p.visibility,
      date: p.updated,
      sourceId: p.sourceId,
      pageKind: p.kind,
    })),
    ...m.notes.map((n) => ({
      from: n,
      id: n.id,
      kind: 'Journal' as const,
      title: n.title,
      body: n.text,
      status: 'Source notes · may contain claims or plans',
      date: n.date,
      sessionId: n.sessionId,
    })),
    ...c.events.map((e) => ({
      from: e,
      id: e.id,
      kind: 'Event' as const,
      title: c.sessions.find((s) => s.id === e.sessionId)?.title || 'Recorded event',
      body: e.text,
      status: 'Confirmed · ' + e.enjoyment,
      date: e.date,
      sessionId: e.sessionId,
    })),
    ...c.sessions.map((s) => ({
      from: s,
      id: s.id,
      kind: 'Session' as const,
      title: s.title,
      // The summary leads, as on the session banner; an old import's note to the DM is left out.
      body: [importNote(s.summary) ? '' : s.summary, s.plan].filter(Boolean).join('\n\n'),
      status: s.done
        ? 'Completed session plan · not a record of outcomes'
        : s.plan.trim()
          ? 'Prepared draft'
          : 'Not planned yet',
      date: '',
      sessionId: s.id,
    })),
    ...c.sessions.flatMap((s) => s.branches.map((p) => playEntry(p, 'Prepared possibility', s.id))),
    ...(m.playbook?.anytime || []).map((p) => playEntry(p, 'Anytime possibility')),
    ...c.sessions
      .flatMap((s) =>
        (s.ruleReferences || []).map((r) => ({
          from: r,
          id: r.id,
          kind: 'Rule' as const,
          title: r.name,
          body: r.body,
          status: r.source + ' · ' + r.edition,
          date: '',
          sessionId: s.id,
        })),
      )
      .filter((r, i, list) => list.findIndex((other) => other.id === r.id) === i),
    ...(m.roster || []).map((r) => ({
      from: r,
      id: r.id,
      kind: 'Character' as const,
      title: r.name || 'Unnamed character',
      body: [r.player, r.notes, 'Level ' + r.level].join('\n'),
      status: 'Party roster',
      date: '',
    })),
    ...(m.handouts || []).map((h) => ({
      from: h,
      id: h.id,
      kind: 'Handout' as const,
      title: h.title,
      body: h.body,
      status: 'Handout draft',
      date: h.updated,
    })),
    ...(m.maps || []).map((map) => ({
      from: map,
      id: map.id,
      kind: 'Map' as const,
      title: map.title,
      body: map.pins.map((p) => [p.label, p.note].filter(Boolean).join(' · ')).join('\n'),
      status: 'Map · ' + map.pins.length + (map.pins.length === 1 ? ' pin' : ' pins'),
      date: map.updated,
    })),
    ...(m.playbook?.statblocks || []).map((block) => ({
      from: block,
      id: block.id,
      kind: 'Creature' as const,
      title: block.name,
      body: block.body,
      status: 'Campaign stat block · CR ' + block.cr,
      date: '',
    })),
    ...(m.homebrew || []).map((block) => ({
      from: block,
      id: block.id,
      kind: 'Creature' as const,
      title: block.name,
      body: block.base + '\n' + block.body,
      status: 'Homebrew · built on ' + block.base + ' · CR ' + block.cr,
      date: block.updated,
    })),
    ...(m.playbook?.encounters || []).map((encounter) => ({
      from: encounter,
      id: encounter.id,
      kind: 'Encounter' as const,
      title: encounter.title,
      body: [
        ...encounter.creatures.map(
          (creature) => creature.count + ' × ' + creature.name + ' · ' + creature.base,
        ),
        encounter.tactics,
        encounter.exit,
        encounter.scale,
      ].join('\n'),
      status: 'Prepared encounter',
      date: '',
      sessionId: encounter.sessionId,
    })),
    ...c.cards.map((card) => ({
      from: card,
      id: card.id,
      kind: 'Material' as const,
      title: card.title,
      body: card.body + '\n' + card.readAloud + '\n' + card.consequence,
      status: 'Suggested material · not canon',
      date: '',
    })),
  ];
}
// The campaign's words, cut once for each version of it.
type Cut = { entries: Entry[]; words: Indexed[]; places: Set<string> };
const cut = new WeakMap<Campaign, Cut>();
export function indexCampaign(c: Campaign) {
  let have = cut.get(c);
  if (!have) {
    const entries = entriesOf(c),
      titled = (kinds: string[]) =>
        new Set(
          entries.flatMap((e) => (kinds.includes(e.pageKind || '') ? searchWords(e.title) : [])),
        ),
      people = titled(['NPC', 'Character']);
    have = {
      entries,
      words: entries.map((e) =>
        e.play
          ? playWords(e.play)
          : indexOf(e.from, () => ({ title: e.title, aliases: e.aliases, body: e.body })),
      ),
      places: new Set([...titled(['Location'])].filter((w) => !people.has(w))),
    };
    cut.set(c, have);
  }
  return have;
}
// A session's plan and its notes hold a bit of everything, so the page, card or person itself comes first.
const holdsAll = (e: Entry) =>
  e.kind === 'Session' ? 0.5 : e.kind === 'Journal' ? 0.6 : /^Sessions? \d/.test(e.title) ? 0.6 : 1;
// `weigh` says how much a kind of thing is worth where the search is made (lib/table-search).
export function searchCampaign(
  c: Campaign,
  query: string,
  kind = 'All',
  weigh?: (e: Omit<SearchHit, 'score'>) => number,
): SearchHit[] {
  const { entries, words, places } = indexCampaign(c),
    hit = (e: Entry, score: number): SearchHit => ({
      id: e.id,
      kind: e.kind,
      title: e.title,
      aliases: e.aliases,
      body: e.body,
      status: e.status,
      date: e.date,
      sessionId: e.sessionId,
      sourceId: e.sourceId,
      pageKind: e.pageKind,
      score,
    });
  if (!query.trim())
    return entries
      .filter((e) => kind === 'All' || e.kind === kind)
      .map((e) => hit(e, 0))
      .sort((a, b) => b.date.localeCompare(a.date));
  const score = scorer(words, query),
    travel = travelling(query, places),
    question = isQuestion(query);
  return entries
    .flatMap((e, i) => {
      if (kind !== 'All' && e.kind !== kind) return [];
      const found =
        (score(words[i]) * holdsAll(e) * (question && e.kind === 'Wiki' ? 1.25 : 1) +
          (travel && e.play ? travel * roadCard(e.play, !e.sessionId) : 0)) *
        (weigh ? weigh(e) : 1);
      return found > 0 ? [hit(e, found)] : [];
    })
    .sort((a, b) => b.score - a.score || b.date.localeCompare(a.date));
}
export function excerpt(body: string, query: string) {
  const token = searchWords(query).find((t) => body.toLowerCase().includes(t));
  const at = token ? body.toLowerCase().indexOf(token) : 0;
  const start = Math.max(0, at - 90);
  return (
    (start ? '…' : '') + body.slice(start, start + 360) + (start + 360 < body.length ? '…' : '')
  );
}

export function playerFacts(c: Campaign, ids: string[]) {
  return memoryOf(c)
    .pages.filter(
      (p) => ids.includes(p.id) && p.visibility === 'Party knows' && p.status !== 'Planned',
    )
    .map((p) => ({ id: p.id, title: pageName(p), status: p.status, body: p.body }));
}
// `sent` are entries already on the player site, whose text the players have.
export function composePlayerHandout(
  c: Campaign,
  ids: string[],
  sent: readonly { title: string; body: string }[] = [],
) {
  return [
    ...playerFacts(c, ids).map(
      (p) => `${p.title}\n${p.status === 'Confirmed' ? 'Known fact' : p.status}\n${p.body}`,
    ),
    ...sent.map((e) => e.title + '\n' + e.body),
  ].join('\n\n');
}
