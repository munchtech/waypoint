import type { Branch, Session } from './campaign';
import { isPossible, type Encounter, type Play, type Playbook } from './playbook';
import { playById } from './opened-plays';
import { sessionScenes } from './scene-now';
import { planParts, tableCard } from './session-notes';
import { searchWords, wordFit } from './word-match';

// One scene of a session guide, cut into the parts the Play screen shows, by the labels the guides already use:
// "**Where and why.**", "> **SAY:**", "**If they…**", "**Bring it back.**". Nothing is rewritten and no AI is asked.
// Every text keeps its Markdown, so names and sounds in it still open. A part with no label known here is never lost:
// it becomes one of the scene's notes, and a scene with no labels at all is shown as it was written (`plain`).
export type Say = {
  // When to read it ("when Ila shows the Heart"), from its own label or the part above it; '' for the scene's opening.
  when: string;
  text: string;
  // What the guide says about reading it, such as "every night, raid or not".
  note: string;
};
export type Choice = {
  label: string;
  text: string;
  play: string;
  fight: string;
  // The boxes the guide puts right after it, read when they do it, and what it adds below them.
  says: Say[];
  then: string;
};
export type ChoiceGroup = { title: string; note: string; items: Choice[] };
export type Fact = { label: string; text: string; dc: string; play: string };
export type Person = {
  name: string;
  about: string;
  voice: string;
  manner: string;
  wants: string;
  first: string;
  // When they say it, where the guide does ("when confronted").
  firstWhen: string;
  lines: string[];
  // What the guide adds after how they talk.
  more: string;
  // The wiki page of somebody the DM put there (lib/made-up).
  page?: string;
};
export type SceneNote = { title: string; text: string };
export type ScenePage = {
  scene: string;
  title: string;
  optional: boolean;
  where: string;
  going: string;
  says: Say[];
  groups: ChoiceGroup[];
  facts: Fact[];
  notes: SceneNote[];
  here: Person[];
  bring: string;
  ends: string;
  // Cards the scene's text links to that no choice or fact opens.
  ready: string[];
  // The scene as the guide has it, below its heading.
  text: string;
  plain: boolean;
  // The trip this page is, when the plan had nothing for where they went (lib/detour).
  trip?: string;
  // The earlier session it was kept from, when the table didn't get to it then (lib/kept-plays).
  kept?: string;
};

const unlinked = (t: string) => t.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
// The words alone: no links, emphasis or line breaks.
export const wordsOnly = (t: string) =>
  unlinked(t)
    .replace(/\*\*|__/g, '')
    .replace(/(^|[^\p{L}\p{N}*])\*([^*\n]+)\*/gu, '$1$2')
    .replace(/\s+/g, ' ')
    .trim();
const capital = (t: string) => t.charAt(0).toLocaleUpperCase() + t.slice(1);
const linked = (t: string, kind: 'play' | 'fight') =>
  [...t.matchAll(new RegExp('\\(' + kind + ':([^)\\s]+)\\)', 'g'))].map((m) => m[1]);
// "…are kind:" reads "Are kind"; the full stop, colon or comma a guide ends a label with is dropped.
const labelOf = (t: string) =>
  capital(
    wordsOnly(t)
      .replace(/^(?:…|\.\.\.)\s*/, '')
      .replace(/[\s.,:;]+$/, ''),
  );
// A label that says when to read a box, in or out of brackets: "(when Ila shows the Heart)".
const whenOf = (t: string) =>
  capital(
    wordsOnly(t)
      .replace(/^[\s,(]+|[\s,):.]+$/g, '')
      .trim(),
  );
// The quotation marks around a whole box are the guide's; the panel it is read from needs none.
function unquoted(t: string) {
  const inner = /^["“]([\s\S]*)["”]$/.exec(t)?.[1];
  return inner !== undefined && !/["“”]/.test(inner) ? inner : t;
}
const unbracketed = (t: string) => /^\(([^()]*)\)$/.exec(t)?.[1] || t;
const joined = (t: string) => t.replace(/[ \t]*\n[ \t]*/g, ' ').trim();

// A list's items, each with its own later lines.
const items = (block: string) =>
  block
    .split(/^\s*(?:[-*]|\d+\.) /m)
    .slice(1)
    .map((t) => t.trim())
    .filter(Boolean);
// An item's bold opening and the rest: "**[…are kind](play:x):** she unwraps the oilskin."
function headed(item: string) {
  const m = /^\*\*([\s\S]+?)\*\*[:.,]?\s*([\s\S]*)$/.exec(item);
  return m ? { head: m[1], rest: m[2] } : { head: '', rest: item };
}
function choiceOf(item: string): Choice {
  const { head, rest } = headed(item),
    // With no bold opening, its first words name it.
    label = head
      ? labelOf(head)
      : labelOf(wordsOnly(rest).match(/^.{1,70}?(?=[.:;,!?](?:\s|$)|$)/)?.[0] || rest.slice(0, 60));
  return {
    label,
    text: joined(head ? rest : item),
    play: linked(item, 'play')[0] || '',
    fight: linked(item, 'fight')[0] || '',
    says: [],
    then: '',
  };
}
function factOf(item: string): Fact {
  const { head, rest } = headed(item);
  let label = head || rest,
    text = head ? rest : '';
  // "**Her mother, Nessa,** lives far north" is one sentence: the label is finished from it.
  const short = wordsOnly(label).split(' ').length < 4 && !/[.:]\W*$/.test(wordsOnly(label));
  if (head && (/,\W*$/.test(wordsOnly(label)) || short)) {
    const cut = /^[^.(,;]*/.exec(text)?.[0] || '';
    label = label + ' ' + cut;
    text = text.slice(cut.length).replace(/^[\s.,;]+/, '');
  }
  return {
    label: labelOf(label),
    text: joined(capital(text)),
    dc: /DC \d+/.exec(item)?.[0] || '',
    play: linked(head, 'play')[0] || '',
  };
}

// "Ila Harrow", "The courier" or "Imber, out of the glass", and not "Carry Old Garrow's lamp", which is a thing to do.
const isName = (t: string) =>
  /^(?:the|an?)\s/i.test(t) ||
  t.split(' ').every((w) => /^["“‘']?\p{Lu}/u.test(w) || /^(?:the|of|and|de|von|van)$/.test(w));
const personLabel = /\*(Voice|Mannerism|Wants|First words|Sample lines|Lines?)[^*:]*:\*/;
// Sample lines, "…" · "…", and what follows the last of them.
function linesOf(t: string) {
  const [, said, more] = /^("[^"]*"(?:\s+·\s+"[^"]*")*)\s*([\s\S]*)$/.exec(t) || [t, t, ''];
  return {
    lines: said
      .split(/\s+·\s+/)
      .map((l) => unquoted(l.trim()))
      .filter(Boolean),
    more: more.trim(),
  };
}
// Someone in the scene: "**Ila Harrow** (fourteen, Commoner)." and a list of how they talk, or the same in one line.
function personOf(block: string): Person | null {
  const m = /^\*\*([^*]+)\*\*\s*([\s\S]*)$/.exec(block);
  if (!m || !personLabel.test(m[2])) return null;
  const parts = m[2].split(/(?:^|\s)-?\s*\*([A-Z][^*:]*):\*\s*/),
    at = (label: RegExp) => parts.findIndex((t, i) => i % 2 === 1 && label.test(t)),
    said = (label: RegExp) => joined(at(label) < 0 ? '' : parts[at(label) + 1] || ''),
    aside = /\(([^)]*)\)/.exec(m[1])?.[1] || '',
    first = /^("[^"]*")\s*([\s\S]*)$/.exec(said(/^First words/)),
    // "Hobb, once he can talk" is Hobb.
    [name, ...clause] = wordsOnly(m[1])
      .replace(/\s*\([^)]*\)\s*/, ' ')
      .replace(/[\s.,:]+$/, '')
      .replace(/^Then\s+(?=\p{Lu})/u, '')
      .split(/,\s+/);
  if (!name || name.split(' ').length > 6 || !isName(name)) return null;
  return {
    name,
    about: [
      clause.length && capital(clause.join(', ')) + '.',
      aside && capital(aside) + '.',
      joined(parts[0])
        .replace(/^[\s.,]+/, '')
        .replace(/^\(([^)]*)\)\.?/, '$1'),
    ]
      .filter(Boolean)
      .join(' ')
      .trim(),
    voice: said(/^Voice/),
    manner: said(/^Mannerism/),
    wants: said(/^Wants/),
    first: unquoted(first ? first[1] : said(/^First words/)),
    firstWhen: (parts[at(/^First words/)] || '').replace(/^First words\s*/, ''),
    lines: linesOf(said(/lines?$/i)).lines,
    more: [first?.[2], linesOf(said(/lines?$/i)).more].filter(Boolean).join(' '),
  };
}
// Everyone on the night's table card: "| **Ila Harrow** (14) | Blunt, flat | To be taken seriously | "Did you…" |".
export function tablePeople(plan: string): Person[] {
  return [
    ...tableCard(plan).matchAll(/^\|\s*\*\*(.+?)\*\*([^|]*)\|([^|]*)\|([^|]*)\|([^|]*)\|/gm),
  ].map((m) => ({
    name: wordsOnly(m[1]),
    about: wordsOnly(m[2]).replace(/^\(([^)]*)\)$/, '$1'),
    voice: joined(m[3]),
    manner: '',
    wants: joined(m[4]),
    first: unquoted(joined(m[5])),
    firstWhen: '',
    lines: [],
    more: '',
  }));
}
// Titles many people share: "Mother" alone doesn't put Mother Sallow in the scene.
const shared = new Set(
  'mother father sister brother master mistress captain hushman lord lady old the clerk sergeant sgt ser king queen thane'.split(
    ' ',
  ),
);
const nameWords = (name: string) => {
  const all = name
      .toLowerCase()
      .replace(/,.*$/, '')
      .replace(/[^\p{L}\s]/gu, '')
      .split(/\s+/)
      .filter((w) => w.length > 2),
    own = all.filter((w) => !shared.has(w));
  return own.length ? own : all;
};
// "Hushman Tobias Quill" and "Tobias Quill" are one person.
export const samePerson = (a: string, b: string) => {
  const x = nameWords(a),
    y = nameWords(b);
  return (
    x.length > 0 && y.length > 0 && (x.every((w) => y.includes(w)) || y.every((w) => x.includes(w)))
  );
};
// Who is in the scene: those it describes, in its order, then the others on the night's table card its text names, the
// most mentioned first.
function hereOf(described: Person[], card: Person[], text: string) {
  const said = wordsOnly(text),
    times = (p: Person) =>
      Math.max(
        0,
        ...[
          p.name,
          ...p.name.split(' ').filter((w) => w.length > 2 && !shared.has(w.toLowerCase())),
        ].map(
          (w) =>
            said.split(new RegExp('(?<![\\p{L}])' + escaped(w) + '(?![\\p{L}])', 'u')).length - 1,
        ),
      );
  const own = described.map((p) => {
    const row = card.find((c) => samePerson(c.name, p.name));
    return row
      ? {
          ...p,
          about: p.about || row.about,
          voice: p.voice || row.voice,
          wants: p.wants || row.wants,
          first: p.first || row.first,
        }
      : p;
  });
  const others = card
    .filter((c) => !described.some((p) => samePerson(c.name, p.name)))
    .map((p) => ({ p, n: times(p) }))
    .filter((x) => x.n > (own.length ? 1 : 0))
    .sort((a, b) => b.n - a.n)
    .map((x) => x.p);
  return [...own, ...others];
}
const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// The label a part of the scene opens with, where it's one the guides share.
const known: [keyof Pick<ScenePage, 'where' | 'going' | 'bring' | 'ends'>, RegExp][] = [
  ['where', /^\*\*Where and why\.?\*\*[.:]?\s*/],
  ['going', /^\*\*What['’]s really going on\.?\*\*[.:]?\s*/],
  ['bring', /^\*\*Bring it back\.?\*\*[.:]?\s*/],
  ['ends', /^\*\*How it ends\.?\*\*[.:]?\s*/],
];
const isList = (block: string) => /^\s*(?:[-*]|\d+\.) /.test(block);

// The boxes in the plan above its guide, by their labels: "**SAY (arrival):**" over a box, or inside it.
function planBoxes(plan: string): Say[] {
  return [
    ...planParts(plan).book.matchAll(
      /^(?:>[ \t]*)?\*\*SAY[ \t]*\(([^)]*)\):?\*\*:?[ \t]*(.*(?:\n[ \t]*>.*)*)/gm,
    ),
  ].map((m) => ({
    when: whenOf(m[1]),
    text: unquoted(joined(m[2].replace(/(^|\n)[ \t]*>[ \t]?/g, '$1'))),
    note: '',
  }));
}
// How many of the words asked for a name has.
const sharedWords = (asked: string, name: string) => {
  const named = searchWords(name);
  return new Set(searchWords(asked).filter((w) => named.some((n) => wordFit(n, w) >= 0.8))).size;
};
function closest<T>(all: readonly T[], shared: (one: T) => number): T | undefined {
  let best: T | undefined,
    most = 0;
  for (const one of all) {
    const n = shared(one);
    if (n > most) [best, most] = [one, n];
  }
  return best;
}
// The box of that plan a line sends the DM to: "Read Rook's box from the plan above", "Read the "first meeting" box above".
// Where its own words don't name one ("Read the entry aloud from the plan above"), what the line is about does.
function boxAbove(line: string, about: string, boxes: readonly Say[]) {
  const asked =
    /\bread (.{2,60}?)(?: aloud)?,? (?:from|in) the plan above\b|\bread the (.{2,40}?) box above\b/i.exec(
      wordsOnly(line),
    );
  if (!asked) return undefined;
  const words = (asked[1] || asked[2]).replace(/\b(?:the|box|aloud)\b/gi, '');
  return (
    closest(boxes, (b) => sharedWords(words, b.when)) ||
    closest(boxes, (b) => sharedWords(about, b.when)) ||
    (/arriv/i.test(words) ? boxes[0] : undefined)
  );
}

// Where a scene's words send the DM to a fight and link to none ("see the brawl below", "run the fight"): the one of
// tonight's they share the most words with, '' when they don't say which, undefined when they send to no fight.
export function fightSent(
  text: string,
  about: string,
  encounters: readonly Encounter[],
  pb?: Playbook,
): string | undefined {
  const said = wordsOnly(text),
    sent = said
      .split(/(?<=[.;?!])\s+/)
      .filter(
        (t) =>
          /\brun the fight\b|\bfight\b.*\bbelow\b|\bsee below\b/i.test(t) ||
          (/\b(?:see|run|hold|snatch)\b.*\bbelow\b/i.test(t) && !/\bread\b/i.test(t)),
      )
      .join(' ');
  if (!sent || !encounters.length) return undefined;
  const possible = encounters.filter((e) => isPossible(pb, e)),
    named = (words: string) =>
      closest(possible.length ? possible : encounters, (e) =>
        sharedWords(e.title.replace(/\bfights?\b/gi, ''), words),
      );
  return (named(sent) || named(about) || named(said))?.id || '';
}

export function scenePage(
  scene: string,
  text: string,
  card: Person[] = [],
  // The boxes of the plan above the guide, which its scenes send the DM back to.
  boxes: readonly Say[] = [],
): ScenePage {
  const page: ScenePage = {
    scene,
    title: scene
      .replace(/^(?:scene|part|act)\s+[\dA-Z]+[a-z]?\s*[:.]\s*/i, '')
      .replace(/\s*\(optional\)\s*$/i, ''),
    optional: false,
    where: '',
    going: '',
    says: [],
    groups: [],
    facts: [],
    notes: [],
    here: [],
    bring: '',
    ends: '',
    ready: [],
    text: text.trim(),
    plain: false,
  };
  const described: Person[] = [],
    // How many of the scene's own boxes came before each choice.
    before = new Map<Choice, number>();
  // What the last block was, for the ones that go on from it: a box read when they do the last thing in a list, and
  // the rest of that list after the box.
  let after: { kind: 'known' | 'say' | 'group' | 'facts' | 'person' | 'note' | ''; title: string } =
      { kind: '', title: '' },
    list: ChoiceGroup | null = null;
  for (const raw of page.text.split(/\n[ \t]*(?=\n)/)) {
    for (const g of page.groups)
      for (const i of g.items) if (!before.has(i)) before.set(i, page.says.length);
    const block = raw.trim(),
      // Written under a list's item, as its next paragraph.
      under = /^\n*[ \t]{2,}(?![-*>\s]|\d+\. )/.test(raw);
    if (!block || /^(?:-{3,}|\*{3,})$/.test(block)) continue;
    const label = known.find(([, re]) => re.test(block));
    if (label) {
      const [key, re] = label,
        own = items(block),
        lead = joined(block.replace(re, '').split(/^\s*(?:[-*]|\d+\.) /m)[0]),
        // A list below it is named by the sentence that leads to it: "Ask each dreamer: do they stop humming?"
        [, before = '', leads = ''] =
          (own.length && /^([\s\S]*[.?!](?:\]\([^)]*\))?\s+)?([^.?!]+[?:.]?)$/.exec(lead)) || [],
        said = leads ? before.trim() : lead;
      page[key] = [page[key], said].filter(Boolean).join(' ');
      after = { kind: own.length ? 'group' : 'known', title: '' };
      list = own.length
        ? { title: labelOf(leads) || 'What can happen', note: '', items: own.map(choiceOf) }
        : null;
      if (list) page.groups.push(list);
      continue;
    }
    const say = /^>\s*\*\*SAY([^*]*?):?\*\*:?\s*([\s\S]*)$/.exec(block);
    if (say) {
      const when = whenOf(say[1]),
        lead = after.kind === 'note' ? page.notes[page.notes.length - 1] : undefined,
        // "**The song** (every night, raid or not). Read this as the session's last words:" introduces the box after it.
        intro =
          lead && (!lead.text || (/:\s*$/.test(lead.text) && lead.text.length < 260))
            ? lead
            : undefined,
        said = joined(intro?.text || '')
          .replace(/^\(([^)]*)\)\.?\s*/, '$1. ')
          .replace(/:$/, '.'),
        box: Say = {
          when: when || (after.kind === 'known' || after.kind === 'facts' ? '' : after.title),
          text: unquoted(joined(say[2].replace(/\n>[ \t]?/g, '\n'))),
          // The box has its own label ("SAY (Thrane)"), so what introduces it is said beside it.
          note: [when && intro?.title && intro.title + '.', capital(said)]
            .filter(Boolean)
            .join(' '),
        },
        last = list?.items[list.items.length - 1];
      if (intro) page.notes.pop();
      if (last && !when) last.says.push({ ...box, when: '' });
      else page.says.push(box);
      after = { kind: 'say', title: '' };
      continue;
    }
    if (/^\*\*What they can learn here/.test(block) && items(block).length) {
      page.facts.push(...items(block).map(factOf));
      after = { kind: 'facts', title: '' };
      list = null;
      continue;
    }
    // A list of what the party might do: "**If they…**", or any list whose items mostly open cards or meet someone.
    const { head, rest } = isList(block) ? { head: '', rest: block } : headed(block),
      asks = /^If they(?:…|\.\.\.)?$/.test(wordsOnly(head).replace(/[:.]+$/, '')),
      each = isList(rest) || /\n\s*(?:[-*]|\d+\.) /.test(rest) ? items(rest) : [],
      met = each.map(personOf),
      cards = each.filter(
        (i, n) => met[n] || linked(headed(i).head, 'play').length || linked(i, 'fight').length,
      );
    // One thing they might do, on the label's own line: "**If they…** [ring Calla:](play:s09-ring-calla) warn the Ringer".
    if (asks && !each.length && rest.trim())
      each.push(rest.replace(/^(\[[^\]]*\]\([^)]*\))/, '**$1**'));
    const goesOn: boolean = !!list && !head;
    // More about the last thing in the list, whether or not the list goes on after it.
    const more =
      goesOn && (under || each.length) ? joined(block.split(/^\s*(?:[-*]|\d+\.) /m)[0]) : '';
    if (more) {
      const above = list!.items.at(-1)!;
      above.then = (above.then + ' ' + more).trim();
      after = { kind: 'group', title: '' };
      if (!each.length) continue;
    }
    if (
      each.length &&
      (goesOn || asks || (cards.length * 2 >= each.length && (each.length > 1 || !personOf(block))))
    ) {
      const made: Choice[] = [];
      for (const i of each) {
        const above: Choice | undefined =
          goesOn && !headed(i).head ? made[made.length - 1] || list!.items.at(-1) : undefined;
        // Below a box, a line with no opening of its own is more about the same thing.
        if (above) above.then = (above.then + ' ' + joined(i)).trim();
        else made.push({ ...choiceOf(i), ...(personOf(i) ? { label: personOf(i)!.name } : {}) });
      }
      const title = asks ? 'If they…' : labelOf(head) || 'What can happen',
        note = head ? joined(rest.split(/\n\s*(?:[-*]|\d+\.) /)[0]).replace(/[\s:]+$/, '') : '';
      described.push(...met.filter((p) => p !== null));
      const into: ChoiceGroup | undefined = goesOn
        ? list!
        : page.groups.find((g) => g.title === title);
      if (into) into.items.push(...made);
      else
        page.groups.push({
          title,
          note: isList(rest) || asks ? '' : capital(unbracketed(note)),
          items: made,
        });
      list = into || page.groups[page.groups.length - 1];
      after = { kind: 'group', title: '' };
      continue;
    }
    const person = personOf(block);
    if (person) {
      described.push(person);
      after = { kind: 'person', title: person.name };
      list = null;
      continue;
    }
    list = null;
    // Anything else is a note. Text with no label of its own goes on from the note or the box above it.
    const last = page.notes[page.notes.length - 1];
    if (!head && after.kind === 'note' && last) last.text += '\n\n' + block;
    else if (
      !head &&
      after.kind === 'say' &&
      page.says.length &&
      !each.length &&
      block.length < 200
    ) {
      const box = page.says[page.says.length - 1];
      box.note = [box.note, joined(block)].filter(Boolean).join(' ');
    } else {
      const opening = each.length ? headed(each[0]).head || each[0] : block,
        title = head
          ? labelOf(head)
          : labelOf(wordsOnly(opening).split(' ').slice(0, 7).join(' ')) + '…';
      page.notes.push({ title, text: head ? rest.trim() : block });
      after = { kind: 'note', title: head ? title : '' };
    }
  }
  // A line that sends the DM to a box brings the box: "read the box below" from the scene, and the plan's own by name.
  const own = [...page.says];
  for (const { items: all } of page.groups)
    for (const i of all) {
      if (i.says.length) continue;
      const at = before.get(i) ?? own.length,
        box = /\bread (?:the box\b|it slowly, below\b)/i.test(wordsOnly(i.text))
          ? own[at] || own[at - 1]
          : boxAbove(i.text, i.label, boxes);
      if (box) i.says.push({ ...box, when: '', note: '' });
    }
  const opening = boxAbove(page.where, '', boxes);
  if (opening) page.says.unshift({ ...opening, when: '' });
  for (const n of page.notes) {
    const box = boxAbove(n.title + '. ' + n.text, n.title, boxes);
    if (box) page.says.push({ ...box, when: page.says.length ? box.when : '' });
  }
  // A later box with no label of its own is known by its first words.
  page.says.forEach((s, i) => {
    if (i && !s.when)
      s.when =
        '“' +
        wordsOnly(s.text)
          .replace(/^['"‘“]/, '')
          .split(' ')
          .slice(0, 4)
          .join(' ') +
        '…”';
  });
  page.groups.sort((a, b) => Number(b.title === 'If they…') - Number(a.title === 'If they…'));
  // "If they… If they split up" reads twice.
  for (const g of page.groups)
    if (g.title === 'If they…')
      for (const i of g.items) i.label = labelOf(i.label.replace(/^if they\s+/i, ''));
  const used = new Set([
    ...page.groups.flatMap((g) => g.items.map((i) => i.play)),
    ...page.facts.map((f) => f.play),
  ]);
  page.ready = [...new Set(linked(page.text, 'play'))].filter((id) => !used.has(id));
  page.here = hereOf(described, card, page.text);
  page.plain = !page.where && !page.says.length && !page.going && !page.groups.length;
  return page;
}

// A scene's heading in the guide, and what is written under it.
function sceneText(plan: string, scene: string) {
  const { guide } = planParts(plan),
    lines = guide.split('\n'),
    at = lines.findIndex(
      (l) =>
        l.startsWith('### ') &&
        (l.slice(4).trim() === scene || l.slice(4).startsWith(scene + ' (')),
    );
  if (at < 0) return { heading: '', text: '' };
  let end = at + 1;
  while (end < lines.length && !/^#{2,3} /.test(lines[end])) end++;
  return { heading: lines[at].slice(4).trim(), text: lines.slice(at + 1, end).join('\n') };
}

// The night as pages, in the plan's order: a page for each scene, or one for the whole plan when it names none. `anytime`
// is the playbook's cards for any session, which scenes link to as well. A link to a card that no longer exists is dropped.
export function scenePages(
  session: Pick<Session, 'plan' | 'branches'>,
  anytime: readonly Play[] = [],
): ScenePage[] {
  const card = tablePeople(session.plan),
    boxes = planBoxes(session.plan),
    scenes = sessionScenes(session as Session),
    all: Play[] = [...session.branches, ...anytime],
    real = (id: string) => (id && playById(all, id)?.id) || '';
  const withCards = (p: ScenePage): ScenePage => ({
    ...p,
    groups: p.groups.map((g) => ({
      ...g,
      items: g.items.map((i) => ({ ...i, play: real(i.play) })),
    })),
    facts: p.facts.map((f) => ({ ...f, play: real(f.play) })),
    ready: [...new Set(p.ready.map(real))].filter(Boolean),
  });
  if (!scenes.length) {
    // Nothing in the plan or its cards names a scene: the night is one page, and its cards are what they might do.
    const page = withCards(scenePage('', planParts(session.plan).guide, card)),
      cards = session.branches.filter((b) => !shownCards(page).has(b.id));
    return [
      {
        ...page,
        title: 'Tonight',
        groups: cards.length
          ? [...page.groups, { title: 'If they…', note: '', items: cards.map(cardChoice) }]
          : page.groups,
      },
    ];
  }
  return scenes.map((scene) => {
    const { heading, text } = sceneText(session.plan, scene);
    return {
      ...withCards(scenePage(scene, text, card, boxes)),
      optional: /\(optional\)\s*$/i.test(heading || scene),
    };
  });
}

// A card as something they might do: "They pull a drowning pilot out of the Mere" reads "Pull a drowning pilot…".
export const cardChoice = (play: Pick<Play, 'id' | 'title'>): Choice => ({
  label: labelOf(play.title.replace(/^[^:.!?]{3,24}:\s+(?=they\b)/i, '').replace(/^they\s+/i, '')),
  text: '',
  play: play.id,
  fight: '',
  says: [],
  then: '',
});
const shownCards = (page: ScenePage) =>
  new Set([
    ...page.groups.flatMap((g) => g.items.map((i) => i.play)),
    ...page.facts.map((f) => f.play),
    ...page.ready,
  ]);
// The cards prepared for this scene that nothing on its page opens.
export function otherCards<T extends Pick<Branch, 'id' | 'scene'>>(
  page: ScenePage,
  cards: readonly T[],
) {
  const shown = shownCards(page);
  return cards.filter((c) => (c.scene || '') === page.scene && !shown.has(c.id));
}

// Whether a choice's card is about that very thing ("lie to him" and "They lie to Quill"), so recording the choice also
// makes the card's changes. The guides link some choices to the nearest card instead: "charm her" opens the bargain, and
// recording that they charmed her mustn't strike it.
export function cardFits(label: string, title: string) {
  const said = searchWords(label),
    card = searchWords(title),
    both = said.filter((w) => card.some((t) => wordFit(t, w) >= 0.8));
  // Two questions are only the same when they ask about the same thing.
  return both.length > 0 && (both.length > 1 || both[0] !== 'ask' || said.length === 1);
}
// A label that isn't something the party does ("The Court notices", "After it rings", "Bluffing the search").
const notThem =
  /^(?:the|an?|after|before|when|while|once|if|then|he|she|it|they|this|that|her|his|their|its|some(?:body|one)|nobody|no one|everyone|what|who|how|where|why|road|day|one|step \d+|(?!(?:br|fl|st|str|spr|sw|sl|cl)ing\b)\p{L}{2,}ing)(?![\p{L}])/iu;
// Whether a label opens with a name, as "Nessa" and "Bet's bread" do: the scene also writes it with its capital in the
// middle of a sentence. A word with an object of its own is a verb ("Trade a dream").
function named(page: ScenePage, label: string) {
  const first = label.split(/[\s,'’]/)[0];
  return (
    first.length > 2 &&
    !/^\p{L}+ (?:an?|the|it|her|him|them|one|some)(?![\p{L}])/iu.test(label) &&
    new RegExp('[\\p{Ll},] ' + escaped(first) + '(?![\\p{L}])', 'u').test(
      wordsOnly(page.text.replace(/\*\*[^*]+\*\*/g, '')),
    )
  );
}
// A choice as something that happened: "They charm her".
export function didWords(page: ScenePage, choice: Choice) {
  const { label } = choice,
    // Only the labels under "If they…" go on from it; elsewhere a label names a thing.
    does =
      page.groups.some((g) => g.title === 'If they…' && g.items.includes(choice)) &&
      !notThem.test(label) &&
      !named(page, label),
    said = page.here.some((p) => p.name === label)
      ? 'They met ' + label
      : does
        ? 'They ' + label.charAt(0).toLocaleLowerCase() + label.slice(1)
        : capital(label.replace(/^if\s+/i, ''));
  return said.replace(/[.!?]$/, '');
}
// What the record says when the party does it: "They charm her (Tea at Mother Sallow's)." The scene stays with it, since
// a label leans on its scene for who "her" is.
export const didText = (page: ScenePage, choice: Choice) =>
  didWords(page, choice) + (page.scene ? ' (' + page.title + ').' : '.');
export const learntText = (fact: Fact) => 'They learned: ' + fact.label.replace(/[.!?]$/, '') + '.';
// What pressing a choice can record. A card about something else is offered beside it, in the card's own words, and
// one card behind several choices is recorded in the words of the one they did.
export type Doing = { text: string; play?: Play };
export function doings(
  page: ScenePage,
  choice: Choice,
  cards: readonly Play[],
): { did: Doing; card?: Doing } {
  const play = choice.play ? cards.find((c) => c.id === choice.play) : undefined,
    said = didText(page, choice);
  if (!play) return { did: { text: said } };
  const whole = { text: play.title.replace(/\.$/, '') + '.', play };
  if (!choice.text && !choice.says.length) return { did: whole };
  if (!cardFits(choice.label, play.title)) return { did: { text: said }, card: whole };
  const alike = page.groups.some((g) =>
    g.items.some((i) => i !== choice && i.play === choice.play && cardFits(i.label, play.title)),
  );
  return { did: alike ? { text: said, play } : whole };
}
