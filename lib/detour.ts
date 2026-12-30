// "They're going somewhere else": the players set off for a place the plan says nothing about, and one line of typing makes
// it a scene of the night, with something to say, something in the way, a check, a question for the player whose place it
// is, and a way back. The campaign's own road pages come first, then the lists in lib/detour-lists; no AI is needed. The
// scene is written with the labels the session guides use (lib/scene-page), so it opens like any other.
import { uid, type Campaign, type Session } from './campaign';
import {
  anywhere,
  arrivals,
  nearTroubles,
  questions,
  roadTroubles,
  setOff,
  type Trouble,
} from './detour-lists';
import { stillDue, whenDue, type Due, type GameTime } from './game-days';
import { memoryOf, type Memory, type WikiPage } from './memory';
import { pageName } from './page-name';
import { partyLevels } from './playbook';
import { scenePage, wordsOnly, type ScenePage } from './scene-page';
import { openingLine, searchWords, travelling, wordFit } from './word-match';

export type { Trouble };
export type Detour = NonNullable<Memory['detours']>[number];

// Reading what was typed: "they head north to Wren's family estate, three days away" is a place, how far it is, and whose.
const counted = [
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
];
const NUMBER = '(\\d{1,3}|half an?|an?|a couple of|a few|several|' + counted.join('|') + ')',
  WAY = '(?:north|south|east|west|up|down)(?:[- ]?(?:east|west))?';
const FAR = new RegExp(
  "[\\s,(–—-]*(?:\\b(?:about|around|some|maybe|roughly|only|just|it[’']s|is|in|for)\\s+)*\\b" +
    NUMBER +
    "[\\s-]+(hour|day|night|week|mile)s?(?:[’']s?)?\\b" +
    '(?:[\\s-]+(?:to the |by |on )?(?:' +
    WAY +
    '(?:\\s+of\\s+(?:the\\s+)?\\w+)?|away|off|the|road|coast|river|travel|walk|ride|journey|horse|horseback|foot|boat|ship|from here)\\b)*[)\\s,.]*',
  'i',
);
// "They want to", "Wren has decided to", "let's just": what comes before the going.
const lead = (names: readonly string[]) =>
    new RegExp(
      '^(?:(?:ok|okay|so|and|then|now|actually|instead|um+|uh+)[,\\s]+)*' +
        '(?:(?:they|the party|the players|everyone|everybody|we|let|' +
        names.map((n) => n.replace(/[^\p{L}\p{N}]/gu, '.')).join('|') +
        ")(?:['’](?:re|d|s|ll|ve))?\\s+)?" +
        '(?:(?:all|now|just|both|wants?|would|like|decides?|decided|are|is|have|has|try|tries|trying|chooses?|chose|plans?|planning|insists? on|gonna|going)\\s+(?:to\\s+)?)*',
      'i',
    ),
  goes =
    /^(?:go(?:es|ing|ne)?|went|head(?:s|ing|ed)?|travel\w*|rid(?:es?|ing)|rode|walk\w*|sail\w*|march\w*|journey\w*|sets?|setting|leav(?:es?|ing)|left|off|returns?|returning|run(?:s|ning)?|ran|flee\w*|fled|visit\w*|sees?|seeing|meets?|meeting|finds?|finding|follow\w*|makes?|making|takes?|taking|turn\w*)\b\s*/i;
const known = (names: readonly string[], word: string) =>
  names.find((n) => n.toLowerCase() === word.toLowerCase());
export type Asked = { place: string; days?: number; whose?: string };
export function readTrip(
  typed: string,
  roster: readonly { id: string; name: string; notes?: string; thread?: { goal: string } }[] = [],
): Asked {
  let text = typed.replace(/[*_#[\]`>|\n]+/g, ' ').trim();
  const far = FAR.exec(text);
  let days: number | undefined;
  if (far) {
    const n = far[1].toLowerCase(),
      many = /^half/.test(n)
        ? 0.5
        : /^\d/.test(n)
          ? +n
          : n === 'a couple of'
            ? 2
            : n === 'a few' || n === 'several'
              ? 3
              : counted.indexOf(n) + 1 || 1,
      unit = far[2].toLowerCase();
    days =
      unit === 'week'
        ? many * 7
        : unit === 'hour'
          ? many < 4
            ? 0
            : 0.5
          : unit === 'mile'
            ? many < 4
              ? 0
              : many < 13
                ? 0.5
                : Math.round(many / 24) || 1
            : many;
    if (days !== 0.5) days = Math.min(400, Math.round(days));
    text = (text.slice(0, far.index) + ' ' + text.slice(far.index + far[0].length)).trim();
  }
  // Said as a sentence, the place is what they are going to.
  const names = roster.map((r) => r.name.split(/\s+/)[0]),
    said = text.replace(lead(names), ''),
    verb = goes.exec(said);
  if (verb) {
    const leaving = /^(?:leav|left)/i.test(verb[0]),
      rest = said
        .slice(verb[0].length)
        .replace(
          /^(?:(?:back|over|off|out|up|down|on|straight|away|instead|and|a (?:trip|detour|stop)|for a (?:walk|ride)|turn|towards?)\s+)+/i,
          '',
        ),
      to = new RegExp(
        '^(?:' + WAY + '\\s+)?(?:to|for|towards?|into|at|in|by|see)\\s+(.+)$',
        'i',
      ).exec(rest)?.[1];
    text = to || (leaving ? '' : rest);
  } else if (said !== text && /^(?:to|for|towards?)\s/i.test(said))
    text = said.replace(/^\S+\s+/, '');
  let place = text
    .replace(/^(?:to|towards?|into)\s+/i, '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,.;:–—-]+|[\s,.;:!?–—-]+$/g, '')
    .slice(0, 120)
    .trim();
  // A character's own place, by their name or by what their notes say they left behind.
  const owner = /^(\p{L}+)['’]s?\b/u.exec(place)?.[1],
    named = owner && known(names, owner),
    words = searchWords(place).filter((w) => w.length > 3);
  if (named) place = named + place.slice(owner.length);
  const whose =
    (named && roster[names.indexOf(named)]) ||
    roster.find((r) => {
      const about = new Set(searchWords((r.notes || '') + ' ' + (r.thread?.goal || '')));
      return words.length > 0 && words.every((w) => about.has(w));
    });
  return { place: article(place), days, ...(whose ? { whose: whose.id } : {}) };
}
// "family estate" reads "the family estate" in a sentence; a name and "home" stand as they are.
const article = (place: string) =>
  !place ||
  !/^\p{Ll}/u.test(place) ||
  /^(?:the|an?|my|his|her|their|our|your|some|somewhere|anywhere|nowhere|home|town|bed|one|this|that)\b/i.test(
    place,
  ) ||
  /^\p{L}+['’]s?\s/u.test(place)
    ? place
    : 'the ' + place;
// "They head for the coast" is a journey too, where "she makes for him" and "they leave for good" are not.
const heading =
  /\b(?:head(?:s|ing|ed)?|mak(?:e|es|ing)|leav(?:e|es|ing)|left|(?:set|start)(?:s|ed|t?ing)?\s+(?:out|off))\s+(?:(?:back|off|out|over|straight)\s+)?for\s+(?!(?:it|now|good|him|them|us|me)\b)\p{L}/iu;
// What the find box asks of the words typed there: whether they say the party is setting off, and to where.
export function tripIn(typed: string, roster: Parameters<typeof readTrip>[1] = []): Asked | null {
  if (
    !travelling(typed) &&
    !heading.test(typed) &&
    !(FAR.test(typed) && goes.test(typed.replace(lead([]), '')))
  )
    return null;
  const asked = readTrip(typed, roster);
  return asked.place.replace(/^the\s+/i, '').length > 2 ? asked : null;
}

// The campaign's road pages: a table of what can happen, and a section for each of its lines.
type Road = { page: WikiPage; words: string[]; from: number; to: number; troubles: Trouble[] };
const said = (part: string, label: RegExp) =>
  new RegExp(
    '^- \\*\\*' +
      label.source +
      ':?\\*\\*:?[ \\t]*([\\s\\S]*?)(?=\\n- \\*\\*|\\n#|\\n\\n|$(?![\\s\\S]))',
    'im',
  )
    .exec(part)?.[1]
    .replace(/\s*\n\s*/g, ' ')
    .trim() || '';
const box = (text: string) =>
  /^>[ \t]*\*\*SAY[^*]*\*\*:?[ \t]*(.+(?:\n>.*)*)/m
    .exec(text)?.[1]
    .replace(/\n>[ \t]?/g, ' ')
    .replace(/^["“]([\s\S]*)["”]$/, '$1')
    .trim() || '';
function troublesOf(page: WikiPage): Trouble[] {
  const rows = new Map(
      [...page.body.matchAll(/^\|\s*(\d+)\s*\|\s*([^|]+?)\s*\|\s*([^|]*?)\s*\|/gm)].map((m) => [
        m[1],
        m[3],
      ]),
    ),
    source = pageName(page);
  return page.body
    .split(/^(?=### \d+\. )/m)
    .slice(1)
    .flatMap((part) => {
      const [, n, title] = /^### (\d+)\. (.+)/.exec(part) || [],
        todo = said(part, /What to do/),
        say = box(part);
      return n && rows.has(n) && say && todo
        ? [
            {
              id: page.id + ':' + n,
              title: title.trim(),
              kind: rows.get(n) || '',
              say,
              going: said(part, /What['’]s going on/),
              todo,
              reward: said(part, /Reward/),
              source,
            },
          ]
        : [];
    });
}
const roadsIn = new WeakMap<readonly WikiPage[], Road[]>();
export function roadsOf(c: Campaign): Road[] {
  const { pages } = memoryOf(c),
    have = roadsIn.get(pages);
  if (have) return have;
  const roads = pages.flatMap((page) => {
    if (!/^### 1\. /m.test(page.body) || !/^\|\s*d\d+\s*\|/m.test(page.body)) return [];
    const troubles = troublesOf(page);
    if (troubles.length < 3) return [];
    const top = page.body.slice(0, page.body.search(/^\|/m)),
      level = /\blevels? (\d+)(?: (?:to|or|and) (\d+))?/i.exec(top);
    return [
      {
        page,
        words: searchWords(page.title + ' ' + page.aliases + ' ' + wordsOnly(top)),
        from: level ? +level[1] : 1,
        to: level ? +(level[2] || level[1]) : 20,
        troubles,
      },
    ];
  });
  roadsIn.set(pages, roads);
  return roads;
}
const inTown = /\b(?:streets?|lanes?|city|town|alleys?|quarter)\b/i;
const alike = (words: readonly string[], text: string) =>
  searchWords(text).filter((w) => words.some((x) => wordFit(x, w) >= 0.8)).length;

// Where the table is when they set off: the scene, what would have come next, the day, and who has had the least of the
// night so far.
export type Here = { scene: string; title: string; next: string; now: GameTime; quiet?: string };

// How hard a check is for this party when the campaign doesn't say.
const levelOf = (c: Campaign, session: Session) => {
  const m = memoryOf(c),
    levels = partyLevels(
      m.roster,
      m.playbook?.briefs.find((b) => b.sessionId === session.id),
    );
  return levels.length ? Math.round(levels.reduce((n, l) => n + l, 0) / levels.length) : 0;
};
// The troubles that fit this trip: the campaign's own for the road they'd take, or the lists here.
function troublesFor(c: Campaign, session: Session, to: string, near: boolean, here: Here) {
  const level = levelOf(c, session),
    roads = roadsOf(c)
      .filter((r) => !near || inTown.test(r.page.title))
      .map((r) => {
        // Trouble meant for a stronger party is left alone, whatever the road is called, and so are the streets of a
        // town they are not in.
        const gap = level ? Math.max(0, r.from - level, level - r.to) : 0,
          place =
            alike(r.words, to) * 2 + Math.min(2, alike(r.words, session.title + ' ' + here.title));
        return {
          road: r,
          fits: gap < 2 && (!near || place > 0),
          score: place - gap * 3 - (!near && inTown.test(r.page.title) ? 2 : 0),
        };
      })
      .filter((r) => r.fits)
      .sort((a, b) => b.score - a.score);
  return roads[0]?.road.troubles || (near ? nearTroubles : roadTroubles);
}
const one = <T>(from: readonly T[], seed: number, step: number) =>
  from[Math.floor(seed / step) % from.length];
function pickTrouble(c: Campaign, from: readonly Trouble[], seed: number, not = '') {
  const used = new Set((memoryOf(c).detours || []).map((d) => d.used)),
    fresh = from.filter((t) => !used.has(t.id)),
    left = fresh.length ? fresh : from.filter((t) => t.id !== not);
  return one(left.length ? left : from, seed, 1);
}

// The wiki's own page for the place, if it has one.
export function placePage(c: Campaign, to: string): WikiPage | undefined {
  const typed = searchWords(to);
  if (!typed.length) return undefined;
  let best: WikiPage | undefined,
    most = 0;
  for (const page of memoryOf(c).pages) {
    if (page.kind !== 'Location') continue;
    for (const name of [pageName(page).replace(/\s*\(.*$/, ''), ...page.aliases.split(/[,;\n]/)]) {
      const words = searchWords(name),
        fits = words.length > 0 && words.every((w) => typed.some((t) => wordFit(w, t) >= 0.9));
      // The page about the place itself says what they see there; one about its shops or its cellars has a longer name.
      const score = fits ? words.length + (box(page.body) ? 0.5 : 0) - page.title.length / 1000 : 0;
      if (score > most) [best, most] = [page, score];
    }
  }
  return best;
}
// What the page says of it in a line or two, passing over the words to read aloud.
const aboutPlace = (page: WikiPage) => {
  const body = page.body
    .replace(/^>.*$/gm, '')
    .replace(/^.*\bread[- ]aloud\b.*$/gim, '')
    .trim();
  return openingLine(body, page.title, 260);
};

const capital = (t: string) => t.charAt(0).toLocaleUpperCase() + t.slice(1),
  toward = (to: string) => (/^home$/i.test(to) ? 'home' : 'to ' + to);
// "The chain across the road" within a sentence; a name keeps its capital.
export const inSentence = (title: string) =>
  /^(?:The|An?)\s/.test(title) || /^\p{Lu}[\p{Ll}-]+(?:,?\s+\p{Ll}|$)/u.test(title)
    ? title.charAt(0).toLocaleLowerCase() + title.slice(1)
    : title;
const partIn = {
  morning: 'in the morning',
  afternoon: 'in the afternoon',
  evening: 'in the evening',
  night: 'at night',
};
// "Three days later, in the evening": as a scene's notes would say it, so the campaign's day moves with the table.
function whenThere(days: number, now: GameTime) {
  if (!days) return '';
  if (days === 0.5)
    return now.part === 'morning'
      ? 'That evening'
      : now.part === 'afternoon'
        ? 'That night'
        : 'The next morning';
  return (
    capital(days <= 12 ? counted[days - 1] : String(days)) +
    (days === 1 ? ' day' : ' days') +
    ' later, ' +
    partIn[now.part]
  );
}
// Where the calendar is when they get there.
const arriving = (days: number, now: GameTime): GameTime =>
  days === 0.5
    ? now.part === 'morning'
      ? { ...now, part: 'evening' }
      : now.part === 'afternoon'
        ? { ...now, part: 'night' }
        : { day: now.day + 1, part: 'morning' }
    : { ...now, day: now.day + days };
const order = ['morning', 'afternoon', 'evening', 'night'];
const before = (d: Due, t: GameTime) =>
  d.day < t.day || (d.day === t.day && (!d.part || order.indexOf(d.part) <= order.indexOf(t.part)));
// What comes due while they are away.
export const dueAway = (c: Campaign, days: number, now: GameTime) =>
  days ? stillDue(c).filter((d) => before(d, arriving(days, now)) && !before(d, now)) : [];

// The parts a trip is made of. Claude can write any of them; the rest are filled in here.
export type Parts = {
  trouble: Omit<Trouble, 'id'>;
  leave: string;
  arrive: string;
  ask: string;
  back: string;
};
function partsFor(c: Campaign, d: Omit<Detour, 'text'>, trouble: Trouble, here: Here): Parts {
  const page = placePage(c, d.to),
    whose = d.whose && memoryOf(c).roster?.find((r) => r.id === d.whose),
    kind = arrivals.find(([re]) => re.test(d.to))?.[1] || anywhere,
    due = dueAway(c, d.days || 0, here.now)[0];
  return {
    trouble,
    leave: one(d.days ? setOff.far : setOff.near, d.seed, 7),
    arrive: (page && box(page.body)) || one(kind, d.seed, 11),
    ask: one(whose ? questions.theirs : questions.anyone, d.seed, 13),
    back: due
      ? 'A rider catches up with them, bringing word from where they’ve been: ' +
        due.text.replace(/[.!]$/, '') +
        ', ' +
        whenDue(due, here.now) +
        '.'
      : here.next
        ? 'Let something here point back to “' +
          here.next +
          '”: a name they know, a letter, or somebody who has just come from there.'
        : 'Let something here point back to the story: a name they know, a letter, or a debt.',
  };
}
export function tripText(
  c: Campaign,
  session: Session,
  d: Omit<Detour, 'text'>,
  here: Here,
  parts: Parts,
): string {
  const { trouble: t } = parts,
    days = d.days || 0,
    m = memoryOf(c),
    page = placePage(c, d.to),
    whose = m.roster?.find((r) => r.id === d.whose)?.name || here.quiet || '',
    level = levelOf(c, session),
    dc = level > 10 ? 16 : level > 4 ? 14 : 12,
    due = dueAway(c, days, here.now),
    waits = here.next && '“' + here.next + '” waits until they turn back.',
    called = inSentence(t.title),
    // "*The chain across the road* in the Combat tab" opens that fight.
    todo = t.todo.replace(/\*([^*]+)\*((?:\s*\([^)]*\))?\s+in the Combat tab)/g, (all, name) => {
      const fight = m.playbook?.encounters.find(
        (e) => e.title.toLowerCase() === name.trim().toLowerCase(),
      );
      return fight ? '[' + name + '](fight:' + fight.id + ')' : all;
    }),
    // Printed quotation marks, so nothing in the words ends the box early.
    aloud = (text: string) => '"' + text.replace(/"([^"]*)"/g, '“$1”') + '"';
  return [
    '**Where and why.** ' +
      [(whenThere(days, here.now) || 'Close by') + ', on the way ' + toward(d.to) + '.', waits]
        .filter(Boolean)
        .join(' '),
    '> **SAY:** ' + aloud(parts.leave),
    '> **SAY (' + called + '):** ' + aloud(t.say),
    '> **SAY (when they get there):** ' + aloud(parts.arrive),
    t.going && '**What’s really going on.** ' + capital(t.going),
    [
      '**If they…**',
      // What it's worth goes under it, as the item's own next paragraph.
      '- **stop for ' +
        called +
        ':** ' +
        todo +
        (t.reward ? '\n\n  What they get: ' + t.reward + '\n' : ''),
      '- **go round it:** ' +
        (days
          ? `It costs them half a day, or one hour with a DC ${dc} Wisdom (Survival) check. It’s still here on the way home.`
          : `It costs them ten minutes, or none with a DC ${dc} Wisdom (Perception) check. It’s still here when they come back.`),
      '- **get ' +
        toward(d.to) +
        ':** Read what they see when they get there. Then ask ' +
        (whose ? whose.split(/\s+/)[0] : 'one of them') +
        ': “' +
        parts.ask +
        '” Whatever they say is true, so write it down.',
      '- **turn back before they get there:** ' +
        (days ? 'It takes as long as it took to come this far. ' : '') +
        (here.next ? '“' + here.next + '” is where they left it.' : 'Nothing has moved.'),
    ].join('\n'),
    '**Ask ' + (whose || 'whoever speaks first') + '.** “' + parts.ask + '”',
    due.length > 0 &&
      '**Due while they’re gone.** ' +
        due
          .slice(0, 4)
          .map((x) => x.text.replace(/[.!]$/, '') + ' (day ' + x.day + ')')
          .join('; ') +
        '.',
    page &&
      aboutPlace(page) &&
      '**' + pageName(page).replace(/\s*\(.*$/, '') + '.** ' + aboutPlace(page),
    '**Bring it back.** ' + parts.back,
    '**How it ends.** They get there, or they turn round.' +
      (here.next ? ' Then it’s “' + here.next + '”.' : ''),
    '**Where this is from.** ' +
      (d.ai
        ? 'Claude wrote it for tonight. '
        : (t.source ? '“' + capital(t.title) + '” is on ' + t.source + '. The rest' : 'All of it') +
          ' is Waypoint’s own. ') +
      'None of it is canon until you record it.',
  ]
    .filter(Boolean)
    .join('\n\n')
    .slice(0, 12000);
}

const titled = (to: string, days: number) =>
  days || /^home$/i.test(to) ? 'The road ' + toward(to) : capital(to);
// A scene name of its own, however often they set off for the same place.
function freeTitle(title: string, taken: readonly string[]) {
  let name = title;
  while (taken.includes(name)) name += ', again';
  return name.slice(0, 160);
}
export function makeTrip(
  c: Campaign,
  session: Session,
  asked: Asked,
  here: Here,
  taken: readonly string[] = [],
  random: () => number = Math.random,
): Detour {
  const days = asked.days || 0,
    seed = Math.floor(random() * 1e6),
    trouble = pickTrouble(c, troublesFor(c, session, asked.place, !days, here), seed),
    d: Omit<Detour, 'text'> = {
      id: uid(),
      sessionId: session.id,
      title: freeTitle(titled(asked.place, days), taken),
      to: asked.place,
      from: here.scene,
      seed,
      used: trouble.id,
      date: new Date().toISOString(),
      ...(days ? { days } : {}),
      ...(asked.whose ? { whose: asked.whose } : {}),
    };
  return { ...d, text: tripText(c, session, d, here, partsFor(c, d, trouble, here)) };
}
// The same trip with something else in the way.
export function otherTrouble(c: Campaign, session: Session, d: Detour, here: Here): Detour {
  const from = troublesFor(c, session, d.to, !d.days, here),
    seed = d.seed + 1,
    trouble = pickTrouble(c, from, seed, d.used),
    // Everything but the trouble stays as it was.
    next = { ...d, used: trouble.id, ai: undefined };
  return {
    ...next,
    seed,
    text: tripText(c, session, next, here, partsFor(c, next, trouble, here)),
  };
}

export const detoursIn = (c: Campaign, sessionId: string) =>
  (memoryOf(c).detours || []).filter((d) => d.sessionId === sessionId);
export function saveDetour(c: Campaign, d: Detour): Campaign {
  const m = memoryOf(c),
    all = m.detours || [];
  return {
    ...c,
    memory: {
      ...m,
      detours: all.some((x) => x.id === d.id)
        ? all.map((x) => (x.id === d.id ? d : x))
        : [...all, d].slice(-200),
    },
  };
}
export function dropDetour(c: Campaign, id: string): Campaign {
  const m = memoryOf(c),
    detours = (m.detours || []).filter((d) => d.id !== id);
  return { ...c, memory: { ...m, detours: detours.length ? detours : undefined } };
}
// A plan that names no scenes is one page with no name. Once a trip stands beside it, it needs one to come back to.
export const WHOLE = 'Tonight';
// The night's pages with its trips among them, each after the scene the table was in when it was made. Only people its own
// text brings in are there: a name in "“Tea at Mother Sallow's” waits" isn't somebody on the road.
export function withDetours(pages: readonly ScenePage[], detours: readonly Detour[]): ScenePage[] {
  if (!detours.length) return [...pages];
  const all = pages.map((p) => (p.scene ? p : { ...p, scene: WHOLE })),
    // How many trips already follow each scene.
    after = new Map<string, number>();
  for (const d of detours) {
    const from = d.from || (pages[0]?.scene ? '' : WHOLE),
      at = all.findIndex((p) => p.scene === from),
      n = after.get(from) || 0;
    after.set(from, n + 1);
    all.splice(at < 0 ? n : at + 1 + n, 0, { ...scenePage(d.title, d.text), trip: d.id });
  }
  return all;
}

// Asking Claude for the trip instead. It answers in the parts above, and whatever it leaves out is filled in here.
export const tripPrompt = (c: Campaign, d: Detour, here: Here) => {
  const whose = memoryOf(c).roster?.find((r) => r.id === d.whose)?.name;
  return `The players have just decided to go to ${d.to}, which the session plan does not cover. ${
    d.days ? `It is ${d.days === 0.5 ? 'half a day' : d.days + ' day(s)'} away.` : 'It is close by.'
  }${whose ? ` It is a place from ${whose}'s own story: leave what it is like to that player.` : ''} ${
    here.next ? `The scene “${here.next}” is waiting for them to come back.` : ''
  }
Write one card for the trip there. title: a short name for what gets in the way on the road, 3 to 6 words. body: exactly these labelled parts, each starting on its own line, one to three sentences each:
IN THE WAY: what they see and hear, to read aloud.
GOING ON: the truth of it, for the DM.
WHAT TO DO: two or three things they could try, with one ability check and its DC.
WORTH: what they come away with.
ASK: one question for ${whose || 'a player'} that lets them decide something about ${d.to}.
BRING IT BACK: how something here points back to the waiting scene.
readAloud: one or two sentences for the first sight of ${d.to}. consequence: empty.
Use people and threads already in this campaign where they fit. Do not decide what the players do.`;
};
export function tripFromClaude(
  c: Campaign,
  session: Session,
  d: Detour,
  here: Here,
  card: { title: string; body: string; readAloud: string },
): Detour {
  const text = '\n' + card.body.replace(/\*\*/g, ''),
    labels = 'IN THE WAY|GOING ON|WHAT TO DO|WORTH|ASK|BRING IT BACK',
    part = (label: string) =>
      new RegExp('\\n\\s*' + label + ':\\s*([\\s\\S]*?)(?=\\n\\s*(?:' + labels + '):|$)', 'i')
        .exec(text)?.[1]
        .replace(/\s*\n\s*/g, ' ')
        .replace(/^["“]([^"“”]*)["”]$/, '$1')
        .trim() || '',
    own = partsFor(c, d, one(d.days ? roadTroubles : nearTroubles, d.seed, 1), here),
    next: Detour = { ...d, ai: true, used: undefined },
    say = part('IN THE WAY');
  return {
    ...next,
    text: tripText(c, session, next, here, {
      ...own,
      trouble: say
        ? {
            title: card.title.replace(/[*.]+/g, '').trim().slice(0, 80) || 'What’s in the way',
            kind: '',
            say,
            going: part('GOING ON'),
            todo: part('WHAT TO DO') || own.trouble.todo,
            reward: part('WORTH'),
            source: '',
          }
        : own.trouble,
      arrive: card.readAloud.replace(/^["“]([^"“”]*)["”]$/, '$1').trim() || own.arrive,
      ask: part('ASK') || own.ask,
      back: part('BRING IT BACK') || own.back,
    }),
  };
}
