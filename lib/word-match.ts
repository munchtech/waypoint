// Matching what a DM types at the table against the campaign's words: misspelt names ("Jelmor" for Jelmar), plain
// questions ("what are the days of") and what the players just did ("they decide to go north"). The campaign search,
// the card search and what Claude is sent all use it.

// Words that say nothing about what is being looked for.
const stop = new Set(
  (
    'the and what whats which when where why did does was were with from that this these those have has had for our are ' +
    'who whos how of to in on is it its be been at an or do we me my as by if they them their theyre there he she his ' +
    'her him you your not but can could would should will just about into any some tell show find give'
  ).split(' '),
);
// How a sentence at the table starts before it says anything: "they decide to…", "the party wants to…".
const filler = new Set(
  'party player players character characters decide want try trying'.split(' '),
);

const plainWords = (text: string): string[] =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[’']s\b/g, '')
    .replace(/(\p{L})[’'](\p{L})/gu, '$1$2')
    .match(/[\p{L}\p{N}]+/gu) || [];

// A word without its ending, so "days" finds day and "promised" finds promise.
export function stem(word: string) {
  if (word.length < 4) return word;
  if (word.length > 4 && word.endsWith('ies')) return word.slice(0, -3) + 'y';
  if (/(?:ss|sh|ch|x|z)es$/.test(word)) return word.slice(0, -2);
  if (/[^sui]s$/.test(word)) return word.slice(0, -1);
  if (word.length > 5 && word.endsWith('ing')) return word.slice(0, -3);
  if (word.length > 4 && word.endsWith('ed')) return word.slice(0, -2);
  return word;
}
// The words of a search worth looking for. One made only of small words ("who is it") keeps them all.
export function searchWords(query: string) {
  const all = plainWords(query).filter((w) => w.length > 1),
    kept = all.filter((w) => !stop.has(w) && !filler.has(stem(w)));
  return [...new Set((kept.length ? kept : all).map(stem))];
}

const side = (words: string[]) => ' ' + words.join(' ') + ' ';
// The words side by side without their opening: "what are the days of" asks for "days of" as it stands.
function phraseOf(query: string) {
  const words = plainWords(query);
  while (words.length > 1 && (stop.has(words[0]) || filler.has(stem(words[0])))) words.shift();
  return words.length > 1 ? side(words) : '';
}

// Whether two words are the same but for a slip: one letter wrong, missing, extra or swapped with its neighbour, or two
// in a long word. The first letter has to be right, as it nearly always is.
export function nearWord(a: string, b: string) {
  const short = Math.min(a.length, b.length),
    slips = short >= 8 ? 2 : 1;
  if (short < 4 || a[0] !== b[0] || Math.abs(a.length - b.length) > slips) return false;
  let before: number[] = [],
    row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(
        row[j] + 1,
        next[j - 1] + 1,
        row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
        i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1] ? before[j - 2] + 1 : 99,
      );
    }
    if (Math.min(...next) > slips) return false;
    before = row;
    row = next;
  }
  return row[b.length] <= slips;
}
// How well a word of the campaign answers a word typed: 1 when it is the same, less when one begins the other (still
// typing, or another form of it), and least when it is only spelt nearly the same.
export function wordFit(word: string, typed: string) {
  if (word === typed) return 1;
  if (typed.length >= 3 && word.startsWith(typed))
    return word.length - typed.length < 3 ? 0.9 : 0.6;
  if (word.length >= 4 && typed.startsWith(word)) return typed.length - word.length < 3 ? 0.8 : 0.4;
  return nearWord(word, typed) ? 0.5 : 0;
}

// Setting off somewhere: "they go north", "travel", "leave town". Asked for by its verb and a direction, so "they go for
// Cobb's box", "they run away" and "leave him to drown" stay what they are.
const compass =
  'north|south|east|west|northward|southward|eastward|westward|home|inland|upriver|downriver|overland|elsewhere|somewhere|abroad';
const settingOff = new RegExp(
  [
    `\\b(?:go|goes|going|went|head|heads|heading|headed|walk|walks|walking|ride|rides|riding|sail|sails|sailing|return|returns|returning|move|moves|moving|get|gets)\\b(?:\\s+\\w+){0,2}?\\s+(?:${compass})\\b`,
    '\\b(?:ride|rides|riding|sail|sails|sailing)\\s+(?:to|for|towards?)\\s+\\w+',
    '\\b(?:travel\\w*|journey\\w*|set(?:s|ting)?\\s+(?:off|sail)|depart\\w*|(?:on|hit|take|takes)\\s+the\\s+road)\\b',
    '\\b(?:leav(?:e|es|ing)|left|quit|quits|get\\s+out\\s+of)\\s+(?:the\\s+|this\\s+)?(?:town|city|village|area|region|island|harbou?r|port|place)\\b',
    '^\\s*(?:north|south|east|west)\\s*$',
  ].join('|'),
  'i',
);
// Going to a place may be a journey or a walk across town, so the place itself comes first and the road after it.
const goingTo =
  /\b(?:go|goes|going|went|head|heads|heading|headed|return|returns|returning)\b(?:\s+(?:back|over|off|out|up|down|on|straight))?\s+(?:to|towards?)\s+(?!(?:sleep|bed|work|war|hell|ground)\b)\w+/i;
// How surely the players are setting off: 1, 0.2 for going to some place, or 0. `places` are the campaign's own, so "leave
// Pellmoor" is a journey and "leave Cobb" isn't.
export function travelling(query: string, places?: ReadonlySet<string>) {
  if (settingOff.test(query)) return 1;
  const left = /\b(?:leave|leaves|leaving|left)\s+(?:the\s+)?(\p{L}+)\s*$/iu.exec(query)?.[1];
  if (left && places?.has(stem(left.toLowerCase()))) return 1;
  return goingTo.test(query) ? 0.2 : 0;
}
// A question ("what are the days of the week") wants a page; what the players did wants a card.
export const isQuestion = (query: string) =>
  /^\s*(?:who|whos|what|whats|when|where|wheres|which|why|how|is|are|was|were|does|do|did|can|tell)\b/i.test(
    query.replace(/[’']/g, ''),
  ) || /\?\s*$/.test(query);

// One thing that can be found, cut into words once and kept for as long as it stays the same.
export type Indexed = {
  // How many words its own title has, without numbers and small words.
  title: number;
  names: Set<string>;
  heads: Set<string>;
  body: Map<string, number>;
  // The same three as plain text, for finding words side by side.
  said: [names: string, heads: string, body: string];
};
const telling = (words: string[]) => words.filter((w) => !stop.has(w) && !/^\d+$/.test(w));
// The headings of a page, and the bold words that open its lines, name what is under them.
const headings = (body: string) =>
  [...body.matchAll(/^(?:#{1,6}\s+(.+)|\s*(?:[-*]\s+)?\*\*(.+?)\*\*)/gm)].map((m) => m[1] || m[2]);
const indexed = new WeakMap<object, Indexed>();
export function indexOf(
  source: object,
  text: () => { title: string; aliases?: string; keys?: string; body: string },
) {
  const have = indexed.get(source);
  if (have) return have;
  const { title, aliases = '', keys = '', body } = text(),
    own = plainWords(title),
    names = [...own, '.', ...plainWords(aliases)],
    heads = plainWords([keys, ...headings(body)].join(' . ')),
    all = plainWords(body),
    count = new Map<string, number>();
  for (const w of all) {
    const s = stem(w);
    count.set(s, (count.get(s) || 0) + 1);
  }
  const made: Indexed = {
    title: telling(own).length,
    names: new Set(names.map(stem)),
    heads: new Set(heads.map(stem)),
    body: count,
    said: [side(names), side(heads), side(all)],
  };
  indexed.set(source, made);
  return made;
}

// Scores things against what was typed. A word few of them have counts for more than one they all have, a name for more
// than a heading, and a heading for more than the text. Words found side by side as they were typed count again, and
// of two names that both have them, the shorter one is meant.
export function scorer(things: readonly Indexed[], query: string) {
  const vocabulary = new Set<string>();
  for (const t of things)
    for (const list of [t.names, t.heads, t.body.keys()]) for (const w of list) vocabulary.add(w);
  // For each word typed, the campaign's words that answer it, and how much finding one says.
  const answers = searchWords(query).map((typed) => {
    let fits: [word: string, fit: number][] = [];
    for (const word of vocabulary) {
      const fit = wordFit(word, typed);
      if (fit) fits.push([word, fit]);
    }
    // Spelt right somewhere: the words that only look like it count for less.
    if (fits.some(([, fit]) => fit === 1)) fits = fits.map(([w, f]) => [w, f < 0.6 ? f / 2 : f]);
    const has = things.filter((t) =>
      fits.some(([w, f]) => f > 0.3 && (t.names.has(w) || t.heads.has(w) || t.body.has(w))),
    ).length;
    return {
      fits,
      tells: 0.2 + Math.log((1 + things.length) / (1 + has)) / Math.log(2 + things.length),
    };
  });
  const phrase = phraseOf(query);
  return (t: Indexed) => {
    let score = 0,
      met = 0,
      named = 0;
    for (const { fits, tells } of answers) {
      let best = 0,
        inName = 0;
      for (const [w, fit] of fits) {
        const name = t.names.has(w);
        if (name) inName = Math.max(inName, fit);
        const at = name
          ? 5
          : t.heads.has(w)
            ? 3
            : t.body.has(w)
              ? 1 + Math.min(4, t.body.get(w)! - 1) / 8
              : 0;
        best = Math.max(best, at * fit);
      }
      if (best) met++;
      named += inName;
      score += best * tells;
    }
    if (!score) return 0;
    score *= 0.4 + (0.6 * met) / answers.length;
    if (named && t.title) score += Math.min(1, named / t.title);
    if (phrase)
      score += t.said[0].includes(phrase)
        ? 6
        : t.said[1].includes(phrase)
          ? 5
          : t.said[2].includes(phrase)
            ? 1.5
            : 0;
    return score;
  };
}

const plain = (line: string) =>
  line
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s*(?:#{1,6}\s+|>\s?|[-*]\s+|\d+[.)]\s+)/, '')
    .replace(/\*\*|__|(?<![\p{L}\p{N}])\*|\*(?![\p{L}\p{N}])/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
const shorten = (line: string, max: number, from = 0) =>
  line.length - from <= max
    ? (from ? '…' : '') + line.slice(from)
    : (from ? '…' : '') + line.slice(from, from + max).replace(/[\s,;:]+\S*$/, '') + '…';
const linesOf = (body: string) =>
  body.split('\n').filter((l) => l.trim() && !/^\s*\|?\s*:?-{3}/.test(l));
// How a page starts: its first line that says something, not a heading or its own name.
export function openingLine(body: string, title = '', max = 180) {
  const lines = linesOf(body).filter((l) => !/^\s*(?:#|\||!\[)/.test(l)),
    first = lines.map(plain).find((l) => l && l.toLowerCase() !== title.toLowerCase());
  return first ? shorten(first, max) : '';
}
// The part of a page that answers what was typed, in one line: the line that says it, and where that line opens a list,
// what the list names ("The days of the week are named for the bells: Vaerday, Ossday, Hiemeday…").
export function answerLine(body: string, query: string, max = 180) {
  const typed = searchWords(query),
    phrase = phraseOf(query),
    lines = linesOf(body);
  let at = -1,
    most = 0;
  lines.forEach((l, i) => {
    const own = plainWords(l),
      set = [...new Set(own.map(stem))],
      score =
        typed.reduce((n, t) => n + set.reduce((m, w) => Math.max(m, wordFit(w, t)), 0), 0) +
        (phrase && side(own).includes(phrase) ? 2 : 0) +
        // Between lines that say it equally, the one that opens a part of the page.
        (/^\s*(?:#|\*\*|[-*]\s+\*\*)/.test(l) ? 0.2 : 0);
    if (score > most) [at, most] = [i, score];
  });
  if (at < 0 || most < 0.5) return '';
  let line = plain(lines[at]);
  const list: string[] = [];
  for (let i = at + 1; i < lines.length && /^\s*[-*]\s/.test(lines[i]); i++)
    list.push(
      plain(lines[i].match(/^\s*[-*]\s+\*\*(.+?)\*\*/)?.[1] || lines[i]).replace(/[:.]$/, ''),
    );
  if (list.length > 1 && !/^\s*[-*]\s/.test(lines[at]))
    line = line.replace(/[:.]$/, '') + ': ' + list.join(', ');
  // A long line starts near the words that were found in it.
  const lower = line.toLowerCase(),
    found = typed.map((t) => lower.indexOf(t)).filter((n) => n >= 0),
    start = line.length > max && found.length ? Math.max(0, Math.min(...found) - 60) : 0;
  return shorten(line, max, start ? line.indexOf(' ', start) + 1 : 0);
}
