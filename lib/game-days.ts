// The campaign's own calendar: which day it is, the part of it, and what falls due when (memory.days). Most campaigns
// run on promises like "in three days" and "on the second evening", so words like those are read into days here: in what
// the DM types, in the scene the table moves to, and in the session's notes.
import { uid, type Campaign } from './campaign';
import { memoryOf, type Memory } from './memory';
import { dayParts } from './playbook-schema';
import { count } from './plural';

export type DayPart = (typeof dayParts)[number];
export type GameTime = { day: number; part: DayPart };
export type Days = NonNullable<Memory['days']>;
export type Due = Days['due'][number];
export { dayParts };

const at = (day: number, part?: DayPart) => day * 4 + (part ? dayParts.indexOf(part) : 0);
export const later = (a: GameTime, b: GameTime) => at(a.day, a.part) > at(b.day, b.part);
const LAST = 9999;
const inside = (day: number) => Math.max(1, Math.min(LAST, Math.trunc(day)));

export const daysOf = (c: Campaign): Days =>
  memoryOf(c).days || { day: 1, part: 'morning', due: [] };
export const withDays = (c: Campaign, days: Days | undefined): Campaign => ({
  ...c,
  memory: { ...memoryOf(c), days },
});
// "day 2, evening"
export const timeName = (t: GameTime) => 'day ' + t.day + ', ' + t.part;

// The day the session being played began on. "The second evening" in a session's notes counts from it.
export const sessionStart = (days: Days, sessionId: string) =>
  days.from?.sessionId === sessionId ? days.from.day : days.day;
export function setTime(c: Campaign, to: GameTime, sessionId: string): Campaign {
  const days = daysOf(c);
  return withDays(c, {
    ...days,
    day: inside(to.day),
    part: to.part,
    from: { sessionId, day: Math.min(sessionStart(days, sessionId), inside(to.day)) },
  });
}
export const nextMorning = (t: GameTime): GameTime => ({ day: t.day + 1, part: 'morning' });

// What is still to come, soonest first. A deadline of a bargain counts only while the bargain is open.
export function stillDue(c: Campaign): Due[] {
  const m = memoryOf(c),
    open = new Set((m.bargains || []).filter((b) => b.status === 'Open').map((b) => b.id));
  return daysOf(c)
    .due.filter((d) => !d.done && (!d.bargain || open.has(d.bargain)))
    .sort((a, b) => at(a.day, a.part) - at(b.day, b.part));
}
export const isDue = (d: Due, now: GameTime) => at(d.day, d.part) <= at(now.day, now.part);
export const dueNow = (c: Campaign) => stillDue(c).filter((d) => isDue(d, daysOf(c)));
// What has come due since `before`, for the line that says so.
export const newlyDue = (c: Campaign, before: GameTime) =>
  dueNow(c).filter((d) => !isDue(d, before));

const partOfToday: Record<DayPart, string> = {
  morning: 'this morning',
  afternoon: 'this afternoon',
  evening: 'this evening',
  night: 'tonight',
};
// "now", "this evening", "tomorrow night", "in 3 days", "2 days ago".
export function whenDue(d: Due, now: GameTime) {
  const days = d.day - now.day;
  if (days < 0) return days === -1 ? 'yesterday' : -days + ' days ago';
  if (days === 1) return 'tomorrow' + (d.part ? ' ' + d.part : '');
  if (days > 1) return 'in ' + count(days, 'day');
  if (!d.part) return 'today';
  return d.part === now.part ? 'now' : isDue(d, now) ? 'earlier today' : partOfToday[d.part];
}

export type NewDue = Pick<Due, 'text' | 'day' | 'part' | 'bargain'>;
// Adds something due, or changes the one with the same id.
export function saveDue(c: Campaign, due: NewDue & { id?: string }, sessionId: string): Campaign {
  const days = daysOf(c),
    old = days.due.find((d) => d.id === due.id),
    entry: Due = {
      sessionId,
      ...old,
      ...due,
      id: old?.id || due.id || uid(),
      text: withoutWhen(due.text.trim(), days, sessionStart(days, sessionId)).slice(0, 300),
      day: inside(due.day),
    };
  const rest = days.due.filter((d) => d.id !== entry.id),
    // Those long done make room first.
    spare = rest.length >= 200 ? rest.findIndex((d) => d.done) : -1;
  return withDays(c, {
    ...days,
    due: [...rest.filter((_, i) => i !== Math.max(spare, rest.length >= 200 ? 0 : -1)), entry],
  });
}
const change = (c: Campaign, id: string, to: Partial<Due>): Campaign => {
  const days = daysOf(c);
  return withDays(c, {
    ...days,
    due: days.due.map((d) => (d.id === id ? { ...d, ...to } : d)),
  });
};
export const tickOff = (c: Campaign, id: string, sessionId: string) =>
  change(c, id, { done: sessionId });
export function dropDue(c: Campaign, id: string): Campaign {
  const days = daysOf(c);
  return withDays(c, { ...days, due: days.due.filter((d) => d.id !== id) });
}
export const bargainDue = (c: Campaign, bargainId: string) =>
  daysOf(c).due.find((d) => d.bargain === bargainId);
// A bargain kept or broken takes its deadline with it, and one opened again brings it back.
export function settleBargain(
  c: Campaign,
  bargainId: string,
  status: 'Open' | 'Kept' | 'Broken',
  sessionId: string,
): Campaign {
  const m = memoryOf(c),
    due = bargainDue(c, bargainId),
    next = {
      ...c,
      memory: {
        ...m,
        bargains: (m.bargains || []).map((b) => (b.id === bargainId ? { ...b, status } : b)),
      },
    };
  return due ? change(next, due.id, { done: status === 'Open' ? undefined : sessionId }) : next;
}

// Reading a time out of words.
const numbers = [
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
const ordinals = [
  'first',
  'second',
  'third',
  'fourth',
  'fifth',
  'sixth',
  'seventh',
  'eighth',
  'ninth',
  'tenth',
];
const NUMBER = '(\\d{1,3}|an?|a couple of|a few|' + numbers.join('|') + ')',
  ORDINAL = '(\\d{1,2}(?:st|nd|rd|th)|' + ordinals.join('|') + ')';
const words: [DayPart, string][] = [
  ['morning', '(?:mid-?|early |late )?morning|dawn|daybreak|sunrise|first light'],
  ['afternoon', '(?:mid-?|early |late )?afternoon|noon|midday|mid-day|lunch ?time'],
  ['evening', '(?:early |late )?evening|dusk|sunset|sundown|nightfall|supper ?time'],
  ['night', 'midnight|(?:late )?night'],
];
const PART = '(' + words.map(([, w]) => w).join('|') + ')';
const partOf = (word = ''): DayPart | undefined =>
  words.find(([, w]) => new RegExp('^(?:' + w + ')$', 'i').test(word.trim()))?.[0];
const numberOf = (word: string) => {
  const w = word.toLowerCase();
  if (/^\d/.test(w)) return parseInt(w, 10);
  if (w === 'a couple of') return 2;
  if (w === 'a few') return 3;
  const n = Math.max(numbers.indexOf(w), ordinals.indexOf(w));
  return n < 0 ? 1 : n + 1;
};
const re = (source: string) => new RegExp('\\b' + source + '\\b', 'i');
// The part of the day that follows the words found ("in three days, at dusk", "day 5, evening").
const AFTER = new RegExp('^,?\\s*(?:(?:at|by|in the|around)\\s+)?' + PART + '\\b', 'i');
const after = (text: string, m: RegExpExecArray) =>
  partOf(AFTER.exec(text.slice(m.index + m[0].length))?.[1]);

const forms = {
  exact: re('day (\\d{1,4})'),
  nth: re(ORDINAL + '\\s+(day|' + PART.slice(1, -1) + ')'),
  ahead: re('(?:in|within|after|for|another)\\s+' + NUMBER + '\\s+(?:more\\s+)?(day|night|week)s?'),
  onward: re(NUMBER + '\\s+(day|night|week)s?\\s+(?:later|from now|after|on the road)'),
  tomorrow: re('tomorrow(?:\\s+(?:at\\s+)?' + PART + ')?'),
  next: re('(?:next|following)\\s+(day|' + PART.slice(1, -1) + ')'),
  dayAfter: re('(?:day|' + PART.slice(1, -1) + ')\\s+after'),
  same: re('(?:this|that|the same)\\s+' + PART),
  tonight: re('tonight'),
  some: re('(?:at|by|before|until|around|in the|after)\\s+(?:the\\s+)?' + PART),
};
// The next time that part of the day comes round, now included.
const coming = (part: DayPart, now: GameTime): GameTime => ({
  day: now.day + (at(1, part) < at(1, now.part) ? 1 : 0),
  part,
});
// "The Night Market" and "the Evening Star" are names, not times. As long as they were, so places in the text still count.
const unnamed = (text: string) =>
  text.replace(/(?<!\p{L})\p{Lu}\p{Ll}+(?=\s+\p{Lu})/gu, (w) =>
    partOf(w) ? '·'.repeat(w.length) : w,
  );
type Read = { day: number; part?: DayPart };
// When the words mean, counted from now, or from the day the session began where they number its days, and where in the
// text they say so. Null where they name no time.
function findWhen(said: string, now: GameTime, start: number) {
  const text = unnamed(said);
  const found = (m: RegExpExecArray, day: number, part?: DayPart) => {
    const next = part ? null : AFTER.exec(rest(text, m));
    return {
      day: inside(day),
      part: part || partOf(next?.[1]),
      from: m.index,
      to: m.index + m[0].length + (next?.[0].length || 0),
    };
  };
  let m = forms.exact.exec(text);
  if (m) return found(m, +m[1]);
  m = forms.nth.exec(text);
  if (m) return found(m, start + numberOf(m[1]) - 1, partOf(m[2]));
  m = forms.ahead.exec(text) || forms.onward.exec(text);
  if (m) {
    const each = /week/i.test(m[2]) ? 7 : 1;
    return found(m, now.day + numberOf(m[1]) * each, /night/i.test(m[2]) ? 'night' : undefined);
  }
  m = forms.tomorrow.exec(text) || forms.next.exec(text);
  if (m) return found(m, now.day + 1, partOf(m[1]));
  m = forms.tonight.exec(text);
  if (m) return found(m, now.day, 'night');
  m = forms.same.exec(text);
  if (m) return found(m, now.day, partOf(m[1]));
  m = forms.some.exec(text);
  const part = partOf(m?.[1]);
  return m && part ? found(m, coming(part, now).day, part) : null;
}
export function readWhen(text: string, now: GameTime, start: number): Read | null {
  const when = findWhen(text, now, start);
  return when && { day: when.day, part: when.part };
}
// The words without their time, for a list that says when by itself: "The ship sails in three days" is "The ship sails".
// As they are where that would leave half a sentence ("The hearing is tomorrow").
const HANGS =
  /(?:^|\s)(?:is|are|was|were|be|been|it[’']s|that[’']s|of|to|for|with|and|or|an?|than|about|only|just|lasts?|takes?|needs?)$/i;
export function withoutWhen(text: string, now: GameTime, start: number) {
  const when = findWhen(text, now, start);
  if (!when) return text;
  const before = text
      .slice(0, when.from)
      .replace(/(?:(?:^|\s)(?:on|by|at|in|before|until|from))?(?:(?:^|\s)the)?\s*$/i, ''),
    after = text.slice(when.to).replace(/^[’']?\s*time\b/i, ''),
    left = (before ? before + after : after.replace(/^[\s,;:–-]+/, ''))
      .replace(/\s+/g, ' ')
      .replace(/[\s,;:–-]+(?=[.!?]?["”'’]*$)/, '')
      .trim();
  return HANGS.test(before) || left.split(' ').length < 2
    ? text
    : left.charAt(0).toUpperCase() + left.slice(1);
}

const plain = (t: string) =>
  t
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^[\s>-]+/, '')
    .replace(/[*_`]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
// When a scene happens, from how its notes open ("The Old Shore, on the second evening", "At dusk", "The next morning").
// Only a later time counts, and only one said outright: distances ("three days north") and passing words are left alone.
export function sceneTime(where: string, now: GameTime, start: number): GameTime | null {
  const text = plain(where).split(/(?<=[.;:!?])\s/)[0],
    say = (t: Read | null): GameTime | null => {
      const time = t && { day: t.day, part: t.part || (t.day > now.day ? 'morning' : now.part) };
      return time && later(time, now) ? time : null;
    };
  let m = forms.nth.exec(text);
  if (m && /\b(?:on|by) the\s*$/i.test(text.slice(0, m.index)))
    return say({ day: inside(start + numberOf(m[1]) - 1), part: partOf(m[2]) || after(text, m) });
  m = forms.next.exec(text) || forms.dayAfter.exec(text);
  if (m) return say({ day: now.day + 1, part: partOf(m[1] || m[0].replace(/\s+after$/i, '')) });
  m = new RegExp('^' + NUMBER + '\\s+days? (?:later|on the road)', 'i').exec(text);
  if (m) return say({ day: now.day + numberOf(m[1]), part: after(text, m) });
  m = forms.same.exec(text);
  if (m) return say({ day: now.day, part: partOf(m[1]) });
  // "…, mid-morning;", "at dusk", "Evening." and not "an hour before dusk" or "the point of the night".
  m = new RegExp(
    '(?:^|,\\s*|\\b(?:at|in the|at the end of the)\\s+)' +
      PART +
      '(?=\\s*(?:[,.;:]|$|\\s(?:in|with|under|on)\\b))',
    'i',
  ).exec(text);
  const part = partOf(m?.[1]);
  return part ? say(coming(part, now)) : null;
}

// Before the DM first sets the day: day one, moved on by the scenes the table has been in.
export function firstDays(sessionId: string, wheres: readonly string[]): Days {
  const time = wheres.reduce<GameTime>((now, where) => sceneTime(where, now, 1) || now, {
    day: 1,
    part: 'morning',
  });
  return { ...time, from: { sessionId, day: 1 }, due: [] };
}

// Deadlines written in the session's notes that aren't on the list yet, as lines to add: "Quill walks over from the
// Landing House…", day 2, evening. Each is told once, however often the notes say it.
const LEAD =
  /^(?:on|by|in|within)\s+(?:the\s+)?[\w-]+\s+(?:days?|weeks?|mornings?|afternoons?|evenings?|nights?),?\s+/i;
const KEEPS = /\b(?:keep|hold|hide|guard|protect|stay)\b/i,
  NOT = /n[’']t\b|\bnot\b|\bnever\b|\bago\b|\binstead\b|\bDC \d/i,
  MAYBE = /^(?:if|when|once|unless|or|then|ask|on a failure|if they fail)\b/i;
const small = new Set(
  'three four five days night evening morning second third fourth with that from them they their there this have keep kept will what'.split(
    ' ',
  ),
);
const keyWords = (t: string) =>
  new Set((t.toLowerCase().match(/[\p{L}’']{4,}/gu) || []).filter((w) => !small.has(w)));
const shared = (a: Set<string>, b: Set<string>) => [...a].filter((w) => b.has(w)).length;
export function deadlines(
  plan: string,
  now: GameTime,
  start: number,
  have: readonly { text: string }[] = [],
  max = 3,
): NewDue[] {
  const found: (NewDue & { words: Set<string>; keeps: boolean })[] = [],
    known = have.map((d) => keyWords(d.text));
  for (const line of plan.split('\n')) {
    // A heading says it again, shorter, and a scene's own time comes with the scene.
    if (/^\s*(?:#|\*\*Where and why)/.test(line)) continue;
    const row = /^\s*\|/.test(line),
      cells = row ? line.split('|').map(plain).filter(Boolean) : [],
      // A box to read aloud, or a table, counts days already gone and tells the rest again: only "in three days" counts.
      brief = row || /^\s*(?:- )?>/.test(line);
    for (const sentence of (row ? cells.slice(1).join('. ') : plain(line)).split(
      /(?<=[.!?])["”']?\s+/,
    )) {
      if (NOT.test(sentence) || MAYBE.test(sentence)) continue;
      const nth = forms.nth.exec(sentence),
        ahead = forms.ahead.exec(sentence),
        // "The first evening" is where the night already is.
        counted =
          !brief &&
          nth &&
          numberOf(nth[1]) > 1 &&
          /\b(?:on|by) the\s*$/i.test(sentence.slice(0, nth.index)),
        within =
          ahead && /^(?:in|within)/i.test(ahead[0]) && !/^\s+of\b/.test(rest(sentence, ahead)),
        keeps =
          !brief &&
          !!ahead &&
          /^for/i.test(ahead[0]) &&
          numberOf(ahead[1]) > 1 &&
          KEEPS.test(sentence.slice(0, ahead.index)),
        said = counted
          ? nth
          : ahead && !/night/i.test(ahead[2]) && (within || keeps)
            ? ahead
            : null,
        when = said && readWhen(said[0], now, start);
      if (!when || when.day < now.day) continue;
      // A row of people is told by whose it is.
      const line = (row ? cells[0] + ': ' : '') + sentence.replace(LEAD, ''),
        words = keyWords(line);
      if (words.size < 2 || known.some((k) => shared(k, words) >= 2)) continue;
      if (
        found.some((f) => f.day === when.day && ((keeps && f.keeps) || shared(f.words, words) >= 2))
      )
        continue;
      found.push({ text: shortLine(withoutWhen(line, now, start)), ...when, words, keeps });
      if (found.length === max) return found.map(bare);
    }
  }
  return found.map(bare);
}
// Whether what was due is the scene that has just begun ("Quill walks over…" and "Quill comes for the quota").
export const isScene = (due: Due, scene: { title: string; where: string }) =>
  !due.bargain && shared(keyWords(due.text), keyWords(scene.title + ' ' + plain(scene.where))) >= 2;
// "Due: Quill walks over from the Landing House…", for the line that says the day has moved on.
export function dueSaid(due: readonly Due[]) {
  if (!due.length) return '';
  const more = due.length - 1;
  return ' Due: ' + shortLine(due[0].text, 70) + (more ? ', and ' + more + ' more' : '') + '.';
}
const bare = ({ text, day, part }: NewDue): NewDue => ({ text, day, part }),
  rest = (text: string, m: RegExpExecArray) => text.slice(m.index + m[0].length);
// One sentence to a line, with a capital and no full stop.
function shortLine(sentence: string, max = 110) {
  const t = sentence.replace(/^["“'‘]+|["”'’.!:;]+$/g, '').trim(),
    cut = t.length > max ? t.slice(0, t.lastIndexOf(' ', max)).replace(/[,;:]$/, '') + '…' : t;
  return cut.charAt(0).toUpperCase() + cut.slice(1);
}
