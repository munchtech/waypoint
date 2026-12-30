// What was added that may trip the campaign up later (the DM's "conflict finder"): somebody recorded as dead whom later
// scenes still need, a fact Waypoint still has the old way, two promises that can't both be kept, one name for two people,
// and what a change to a plan leaves hanging. It is worked out from the campaign as it stands, so it doesn't matter where
// a thing was added; app/use-conflicts says so the moment something new turns up. Nothing is ever stopped or changed by
// it, and no AI is needed.
import type { Branch, Campaign, Event, Session } from './campaign';
import { WHOLE } from './detour';
import {
  fatesIn,
  isPerson,
  saysSo,
  subjectsOf,
  valueFor,
  type FateKind,
  type Subjects,
} from './fates';
import { memoryOf, type Memory, type WikiPage } from './memory';
import { pageName } from './page-name';
import {
  applyChanges,
  resolveEffects,
  ripple,
  stateOf,
  undoEntry,
  valueLabel,
  type Play,
  type Playbook,
} from './playbook';
import { changeWorld, type Stamp } from './record-play';
import { sceneMapKey } from './scene-maps';
import { sceneNotes, sessionScenes } from './scene-now';
import { scenePages, wordsOnly, type ScenePage } from './scene-page';
import { undoStanding } from './standing';
import { titleNames } from './wiki-mentions';
import { nearWord } from './word-match';

// A later session that still counts on it, and the scenes that do.
export type Place = {
  sessionId: string;
  session: string;
  scenes: { scene: string; title: string }[];
};
export type Conflict = {
  // The same trouble keeps its id. `at` is everything it touches: "It's fine" holds until something new is added to that.
  id: string;
  at: string[];
  title: string;
  // What was recorded, promised or written, word for word, and when.
  why: { text: string; when: string }[];
  places: Place[];
  // Sessions whose guide already says what to do about it.
  answered: string[];
  // The wiki pages it is about.
  pages: string[];
  // One press puts a tracked fact right; a card that does it does the rest that goes with it too.
  set?: { flag: string; from: string; to: string; label: string; card?: string };
  // A promise that can be settled from here.
  bargain?: string;
  // A scene that is gone, whose map, trip or people can go in another; and a session whose plan needs a word changed.
  lost?: { sessionId: string; scene: string };
  plan?: string;
  // Only worth a word when it is added: a name close to another one.
  passing?: true;
};

// Whether it is about this session: scenes of it, one it no longer has, or its plan itself.
export const isAbout = (x: Conflict, sessionId: string) =>
  [x.plan, x.lost?.sessionId, ...x.places.map((p) => p.sessionId)].includes(sessionId);

const state: Partial<Record<FateKind, string>> = {
  dead: 'dead',
  arrested: 'arrested',
  captured: 'captured',
  fled: 'gone',
  left: 'gone',
  burned: 'burned down',
  destroyed: 'destroyed',
  lost: 'lost',
  sold: 'sold',
  stolen: 'stolen',
  broken: 'broken',
};
const short = (text: string, max: number) => {
  const t = wordsOnly(text);
  return t.length > max ? t.slice(0, t.lastIndexOf(' ', max)) + '…' : t;
};
const sessionName = (s?: Session) => s?.title.split(':')[0].trim() || '';
const listed = (items: string[]) =>
  items.length > 1 ? items.slice(0, -1).join(', ') + ' and ' + items.at(-1) : items[0] || '';

// A session's scenes, cut up once for as long as its plan stays the same.
const cut = new WeakMap<Session, ScenePage[]>();
function pagesOf(s: Session) {
  const known = cut.get(s) || scenePages(s);
  cut.set(s, known);
  return known;
}

// The scenes still to come that have somebody in them, and the sessions whose guide says what to do without them.
// "Later tonight" leaves out the scenes the table has been in.
const without = {
  person:
    /\b(?:if|unless|once)\b([^.;:|]{0,90}?)\b(?:dead|died|dies|killed|captured|arrested|fled|gone|left)\b/gi,
  place: /\b(?:if|unless|once)\b([^.;:|]{0,90}?)\b(?:burn(?:s|ed|t)|destroyed|in ruins)\b/gi,
};
function stillNeeded(
  c: Campaign,
  page: WikiPage,
  flag: string,
  from: number,
  known: Subjects,
  been: ReadonlySet<string>,
) {
  const places: Place[] = [],
    answered: string[] = [],
    names = [...known.names].filter(([, s]) => s.page?.id === page.id).map(([name]) => name),
    says = (text: string) => {
      const low = text.toLocaleLowerCase();
      return names.some((n) => low.includes(n));
    },
    has = (text: string) =>
      says(text) &&
      known
        .named(text)
        .some((s) => s.subject.page?.id === page.id && /^\P{Ll}/u.test(text.slice(s.at)));
  c.sessions.forEach((s, i) => {
    if (i < from || s.done || !says(s.plan)) return;
    const all = pagesOf(s),
      // Tonight, a plan with no scenes in it is where the table is.
      scenes = all.filter((p) => i > from || (p.scene && !been.has(p.scene))),
      // A plan that never says who is in a scene is taken at its words.
      plain = !all.some((p) => p.here.length || p.where);
    let there = scenes.filter((p) =>
      plain
        ? has(p.text)
        : isPerson(page)
          ? p.here.some((h) => has(h.name))
          : has(p.title) || has(p.where),
    );
    // A session named for a place is about it, though its scenes may only say "the reading room".
    if (!isPerson(page) && says(s.title)) there = scenes;
    if (!there.length) return;
    // The guide may have thought of it: "If he's dead, Fen leads them", or a card for the night it happens.
    const line = s.plan
        .split('\n')
        .some(
          (l) =>
            says(l) &&
            [...l.matchAll(without[isPerson(page) ? 'person' : 'place'])].some(
              (m) => says(m[1]) || /^\s+(?:s?he|they|it)\b/i.test(m[1]),
            ),
        ),
      card =
        !!flag &&
        s.branches.some((b) => b.when?.some((w) => w.flag === flag && w.in?.includes('dead')));
    if (line || card) answered.push(s.id);
    else
      places.push({
        sessionId: s.id,
        session: sessionName(s),
        scenes: there.map((p) => ({ scene: p.scene, title: p.scene && p.title })),
      });
  });
  return { places, answered };
}

// What the record says became of everybody, the last word on each, with the line that says it.
type Told = {
  kind: FateKind;
  event: Event;
  page?: WikiPage;
  name: string;
  flag?: Playbook['flags'][number];
};
const read = new WeakMap<Event, { known: Subjects; fates: ReturnType<typeof fatesIn> }>();
function record(c: Campaign, known: Subjects) {
  const told = new Map<string, Told>();
  for (const event of c.events) {
    const hit = read.get(event),
      fates = hit?.known === known ? hit.fates : fatesIn(event.text, known);
    if (hit?.known !== known) read.set(event, { known, fates });
    for (const { subject, kind } of fates)
      told.set(subject.key, {
        kind,
        event,
        page: subject.page,
        name: subject.name,
        flag: subject.flag,
      });
  }
  return told;
}

const gone = new Set<FateKind>([
  'dead',
  'arrested',
  'captured',
  'fled',
  'left',
  'burned',
  'destroyed',
]);
// Somebody who was dead before the story began.
const longDead = (page?: WikiPage) => /\b(?:deceased|dead)\b/i.test(page?.title || '');
// The card that says the same: marking it does everything that goes with it.
function cardFor(
  c: Campaign,
  sessionId: string,
  told: Told,
  value: string,
  known: Subjects,
): Play | undefined {
  const own = c.sessions.find((s) => s.id === sessionId)?.branches || [];
  return [...own, ...(memoryOf(c).playbook?.anytime || [])].find(
    (p) =>
      p.effects?.some((e) => e.flag === told.flag?.id && e.set === value) &&
      fatesIn(p.title, known).some((f) => f.kind === told.kind && f.subject.name === told.name),
  );
}

// A person or a place that is out of the story, and what still counts on them; and a fact Waypoint has the old way.
function lostOnes(
  c: Campaign,
  known: Subjects,
  told: Map<string, Told>,
  been: (id: string) => ReadonlySet<string>,
) {
  const pb = memoryOf(c).playbook,
    now = pb && stateOf(pb),
    found: Conflict[] = [];
  for (const [key, t] of told) {
    const { kind, event, page, flag } = t,
      name = t.name.replace(/\s*\([^)]*\)$/, '');
    if (longDead(page)) continue;
    const session = c.sessions.findIndex((s) => s.id === event.sessionId),
      why = [{ text: event.text, when: sessionName(c.sessions[session]) }],
      word = state[kind];
    if (flag && pb && now) {
      const to = valueFor(flag, kind),
        // A change made to the fact since then is the later word on it.
        since = pb.log.some(
          (l) => !l.undone && l.at >= event.date && l.changes.some((x) => x.flag === flag.id),
        );
      if (to && !since && !saysSo(flag, now[flag.id], kind)) {
        const from = valueLabel(pb, flag.id, now[flag.id]);
        found.push({
          id: 'fact:' + flag.id,
          at: [event.id],
          title: `Waypoint still has ${name} as “${from}”`,
          why,
          places: [],
          answered: [],
          pages: page ? [page.id] : [],
          set: {
            flag: flag.id,
            from,
            to: to.id,
            label: to.label,
            // A line that is a card's already stays that card's.
            card: event.branchId ? undefined : cardFor(c, event.sessionId, t, to.id, known)?.id,
          },
        });
        continue;
      }
      if (since && !saysSo(flag, now[flag.id], kind)) continue;
    }
    if (!page || !word || !gone.has(kind) || session < 0) continue;
    const { places, answered } = stillNeeded(
      c,
      page,
      flag?.id || '',
      session,
      known,
      been(event.sessionId),
    );
    if (places.length)
      found.push({
        id: 'gone:' + key,
        at: places.flatMap((p) => p.scenes.map((x) => p.sessionId + ':' + x.scene)),
        title: `${name} is recorded as ${word}, and ${places.length > 1 ? `scenes in ${places.length} sessions still count` : `${places[0].session} still counts`} on ${isPerson(page) ? 'them' : 'it'}`,
        why,
        places,
        answered,
        pages: [page.id],
      });
  }
  return found;
}

// What a promise asks of somebody or something it names: to keep it from harm, to hand it over, or to do it harm.
type Asks = 'guard' | 'give' | 'harm';
const asks: [Asks, RegExp][] = [
  [
    'guard',
    /\b(?:keep(?:ing|s)?|guard|protect|hide|shelter|save|free|watch over|look after|defend|spare|rescue)\b/gi,
  ],
  [
    'harm',
    /\b(?:kill|murder|slay|destroy|burn|break|smash|betray|arrest|capture|turn in|give up|hand over|poison|silence|get rid of)\b/gi,
  ],
  ['give', /\b(?:give|bring|deliver|hand|return|carry|fetch|surrender|sell|trade|get|take)\b/gi],
];
const refused = /\b(?:not|never|nobody|no one|don['’]t|won['’]t)\b[^.;,]{0,20}$/i;
type Bargain = NonNullable<Memory['bargains']>[number];
// "KEEP ILLA SAFE": a promise is noted in a hurry, so a word a letter away from one person's name is taken for it.
function namedNearly(text: string, known: Subjects) {
  const exact = known.named(text);
  if (exact.length) return exact;
  const firsts = [...known.names].filter(
    ([name, s]) => isPerson(s.page) && /^\p{L}{3,}$/u.test(name),
  );
  return [...text.matchAll(/\p{Lu}\p{L}{3,}/gu)].flatMap((hit) => {
    const word = hit[0].toLocaleLowerCase(),
      close = new Map(
        firsts
          .filter(([name]) => nearWord(name.padEnd(4, name.at(-1)), word))
          .map(([, s]) => [s.key, s]),
      );
    return close.size === 1
      ? [{ at: hit.index, end: hit.index + hit[0].length, subject: [...close.values()][0] }]
      : [];
  });
}
function termsOf(b: Bargain, known: Subjects) {
  return namedNearly(b.terms, known).flatMap((span) => {
    const before = b.terms.slice(0, span.at).split(/[.;]/).at(-1)!;
    let best: { asks: Asks; at: number } | undefined;
    for (const [what, words] of asks)
      for (const hit of before.matchAll(words))
        if (
          before.length - hit.index < 48 &&
          (!best || hit.index > best.at) &&
          !refused.test(before.slice(0, hit.index))
        )
          best = { asks: what, at: hit.index };
    return best ? [{ subject: span.subject, asks: best.asks }] : [];
  });
}
const broke: Partial<Record<Asks, ReadonlySet<FateKind>>> = {
  guard: new Set([
    'dead',
    'arrested',
    'captured',
    'lost',
    'sold',
    'stolen',
    'destroyed',
    'burned',
    'broken',
  ]),
  give: new Set(['lost', 'sold', 'destroyed', 'broken', 'dead']),
};
function promises(c: Campaign, known: Subjects, told: Map<string, Told>) {
  const open = (memoryOf(c).bargains || []).filter((b) => b.status === 'Open'),
    found: Conflict[] = [],
    when = (b: Bargain) => sessionName(c.sessions.find((s) => s.id === b.sessionId)),
    quote = (b: Bargain) => ({
      text: b.terms,
      when: `Promised to ${b.with}` + (when(b) ? ', ' + when(b) : ''),
    }),
    read = open.map((b) => ({ b, terms: termsOf(b, known) }));
  read.forEach(({ b, terms }, i) => {
    // Somebody they owe is gone.
    const owed = known
      .named(b.with)
      .map((s) => told.get(s.subject.key))
      .find((t) => t && gone.has(t.kind) && t.page);
    if (owed)
      found.push({
        id: 'owed:' + b.id,
        at: [owed.event.id],
        title: `${owed.name} is recorded as ${state[owed.kind]}, and a promise to them is still open`,
        why: [
          { text: owed.event.text, when: when({ ...b, sessionId: owed.event.sessionId }) },
          quote(b),
        ],
        places: [],
        answered: [],
        pages: owed.page ? [owed.page.id] : [],
        bargain: b.id,
      });
    for (const { subject, asks: what } of terms) {
      const t = told.get(subject.key);
      if (t && broke[what]?.has(t.kind))
        found.push({
          id: 'broke:' + b.id + ':' + subject.key,
          at: [t.event.id],
          title: `A promise about ${subject.name} is still open, and ${isPerson(subject.page) ? 'they are' : 'it is'} recorded as ${state[t.kind]}`,
          why: [
            quote(b),
            { text: t.event.text, when: when({ ...b, sessionId: t.event.sessionId }) },
          ],
          places: [],
          answered: [],
          pages: subject.page ? [subject.page.id] : [],
          bargain: b.id,
        });
      for (const other of read.slice(i + 1)) {
        const theirs = other.terms.find((x) => x.subject.key === subject.key);
        if (!theirs) continue;
        const pair = [what, theirs.asks].sort().join(),
          person = isPerson(subject.page),
          twice =
            pair === 'give,give' &&
            !person &&
            b.with.trim().toLowerCase() !== other.b.with.trim().toLowerCase();
        if (pair === 'guard,harm' || (pair === 'give,guard' && person) || twice)
          found.push({
            id: 'two:' + [b.id, other.b.id].sort().join(':'),
            at: [subject.key],
            title: twice
              ? `${subject.name} is promised to both ${b.with} and ${other.b.with}`
              : `Two open promises pull ${subject.name} opposite ways`,
            why: [quote(b), quote(other.b)],
            places: [],
            answered: [],
            pages: subject.page ? [subject.page.id] : [],
          });
      }
    }
  });
  return found;
}

// One name for two pages, or for a page and somebody in the party; and people whose first names are a slip apart.
const plainName = (name: string) =>
  name
    .toLocaleLowerCase()
    .replace(/\s*\(.*$/, '')
    .replace(/^the\s+/, '')
    .replace(/[‘’]/g, "'")
    .trim();
// A page the DM made, or had Claude or an import make: a campaign's own pages have ids of their own kind.
const madeHere = (page: WikiPage) => /^[\da-f]{8}-[\da-f]{4}-/.test(page.id);
type Named = { id: string; name: string; plain: string; first: string; page?: WikiPage };
const rolls = new WeakMap<object, Named[]>();
// Every page by its name, and what somebody is called for short.
function rollOf(c: Campaign): Named[] {
  const { pages, roster } = memoryOf(c);
  let known = rolls.get(pages);
  if (!known) {
    known = pages.map((page) => {
      const name = pageName(page);
      return {
        id: page.id,
        name,
        plain: plainName(name),
        first: isPerson(page) ? (titleNames(page).single[0] || '').toLocaleLowerCase() : '',
        page,
      };
    });
    rolls.set(pages, known);
  }
  return [
    ...(roster || [])
      .filter((r) => r.name.trim())
      .map((r) => ({
        id: 'party:' + r.id,
        name: r.name,
        plain: plainName(r.name),
        first: r.name.trim().split(/\s+/)[0].toLocaleLowerCase(),
      })),
    ...known,
  ];
}
const alike = (a: string, b: string) =>
  a.length > 2 && (a === b || (a.length > 3 && b.length > 3 && nearWord(a, b)));
// The names a page's name is the same as, or too close to, so the wiki can say so as it is typed.
export function likeNames(c: Campaign, page: Pick<WikiPage, 'id' | 'title' | 'kind'>) {
  const plain = plainName(pageName(page)),
    all = plain ? rollOf(c).filter((n) => n.id !== page.id) : [],
    // A character's own page has the character's name.
    same = all.filter((n) => n.plain === plain && !(page.kind === 'Character' && !n.page)),
    first = isPerson(page) && /\s/.test(plain) ? plain.split(/\s+/)[0] : '';
  return { same, near: same.length || !first ? [] : all.filter((n) => alike(first, n.first)) };
}
const said = (n: Named) => ({
  text: n.name,
  when: n.page ? n.page.kind + ' page' : 'In the party',
});
const named = new WeakMap<object, { roster: unknown; found: Conflict[] }>();
function names(c: Campaign) {
  const { pages, roster } = memoryOf(c),
    hit = named.get(pages);
  if (hit && hit.roster === roster) return hit.found;
  const found: Conflict[] = [],
    by = new Map<string, Named>();
  for (const n of rollOf(c)) {
    const other = by.get(n.plain);
    if (!n.plain) continue;
    if (!other) {
      by.set(n.plain, n);
      // People the DM added whose names are easy to mix up with somebody's. A campaign's own cast is as it was written.
      const [near] =
        n.page && isPerson(n.page) && madeHere(n.page) ? likeNames(c, n.page).near : [];
      if (near)
        found.push({
          id: 'near:' + [near.id, n.id].sort().join(':'),
          at: [n.plain],
          title: `${n.name} and ${near.name} have names that are easy to mix up`,
          why: [said(near), said(n)],
          places: [],
          answered: [],
          pages: [near, n].flatMap((x) => (x.page ? [x.id] : [])),
          passing: true,
        });
    } else if (other.page || n.page?.kind !== 'Character')
      found.push({
        id: 'name:' + [other.id, n.id].sort().join(':'),
        at: [n.plain],
        title: other.page
          ? `Two wiki pages are called ${n.name}`
          : `${other.name} is in the party, and somebody in the wiki has the same name`,
        why: [said(other), said(n)],
        places: [],
        answered: [],
        pages: [other, n].flatMap((x) => (x.page ? [x.id] : [])),
      });
  }
  named.set(pages, { roster, found });
  return found;
}

// What a change to a plan leaves hanging: a map, a trip or somebody made up that was put in a scene the plan no longer
// has, and two scenes of one name, which the table can't tell apart.
const doubles = new WeakMap<Session, string>();
function doubled(s: Session) {
  const known = doubles.get(s);
  if (known !== undefined) return known;
  const heads = [...s.plan.matchAll(/^### (.+)$/gm)].map((m) => m[1].trim()),
    twice = heads.find((h, i) => /^(?:scene|part|act)\b/i.test(h) && heads.indexOf(h) < i) || '';
  doubles.set(s, twice);
  return twice;
}
function loose(c: Campaign) {
  const m = memoryOf(c),
    maps = m.foundry?.sceneMaps || {},
    found: Conflict[] = [],
    lost = new Map<string, { session: Session; scene: string; what: string[] }>(),
    drop = (sessionId: string, scene: string, what: string, map = '') => {
      const session = c.sessions.find((s) => s.id === sessionId && !s.done);
      if (
        !session ||
        ['', WHOLE, ...sessionScenes(session)].includes(scene) ||
        m.detours?.some((d) => d.sessionId === sessionId && d.title === scene)
      )
        return;
      // An update that renames a scene brings its map along, and then nothing is left hanging.
      if (map && maps[sceneMapKey(sessionId, likeliestScene(session, scene))] === map) return;
      const key = sessionId + ':' + scene;
      lost.set(key, { session, scene, what: [...(lost.get(key)?.what || []), what] });
    };
  for (const s of c.sessions) {
    const twice = s.done ? '' : doubled(s);
    if (twice)
      found.push({
        id: 'twice:' + s.id,
        at: [twice],
        title: `${sessionName(s)} has two scenes called “${short(twice, 60)}”`,
        why: [],
        places: [],
        answered: [],
        pages: [],
        plan: s.id,
      });
  }
  for (const [key, map] of Object.entries(maps)) {
    const at = key.indexOf(':'),
      title = m.maps?.find((x) => x.id === map)?.title;
    if (title) drop(key.slice(0, at), key.slice(at + 1), 'the map ' + title, map);
  }
  for (const g of m.guests || []) {
    const page = m.pages.find((p) => p.id === g.id);
    if (page) drop(g.sessionId, g.scene, pageName(page));
  }
  for (const d of m.detours || []) drop(d.sessionId, d.from, 'the trip to ' + d.to);
  for (const [key, { session, scene, what }] of lost)
    found.push({
      id: 'scene:' + key,
      at: what,
      title: `${sessionName(session)} no longer has the scene “${short(scene.replace(/^Scene \d+:\s*/, ''), 60)}”, which had ${listed(what)}`,
      why: [],
      places: [],
      answered: [],
      pages: [],
      lost: { sessionId: session.id, scene },
    });
  return found;
}

// Everything that may clash, but for what the DM has said is fine. `been` gives the scenes of a session the table has
// been in, which only the app knows.
const nowhere = (): ReadonlySet<string> => new Set();
export function findConflicts(
  c: Campaign,
  been: (sessionId: string) => ReadonlySet<string> = nowhere,
): Conflict[] {
  const known = subjectsOf(c),
    told = record(c, known),
    fine = new Map((memoryOf(c).fine || []).map((f) => [f.id, new Set(f.at)]));
  return [
    ...lostOnes(c, known, told, been),
    ...promises(c, known, told),
    ...names(c),
    ...loose(c),
  ].filter((x) => !x.at.every((a) => fine.get(x.id)?.has(a)));
}

// The DM says it's fine, and hears no more of it until something new is added to it. `was` puts back what stood before.
export function itsFine(c: Campaign, conflict: Conflict): Campaign {
  const m = memoryOf(c),
    was = m.fine?.find((f) => f.id === conflict.id)?.at || [];
  return {
    ...c,
    memory: {
      ...m,
      fine: [
        ...(m.fine || []).filter((f) => f.id !== conflict.id),
        { id: conflict.id, at: [...new Set([...was, ...conflict.at])].slice(-200) },
      ].slice(-400),
    },
  };
}
export function notFine(c: Campaign, conflict: Conflict): Campaign {
  const m = memoryOf(c);
  return { ...c, memory: { ...m, fine: (m.fine || []).filter((f) => f.id !== conflict.id) } };
}

// What putting a tracked fact right changes: the fact, or all that its card changes, and what that opens and closes in the
// sessions to come.
const cardOf = (c: Campaign, conflict: Conflict) =>
  [...c.sessions.flatMap((s) => s.branches), ...(memoryOf(c).playbook?.anytime || [])].find(
    (p) => p.id === conflict.set?.card,
  );
export function settling(c: Campaign, conflict: Conflict) {
  const m = memoryOf(c),
    pb = m.playbook,
    { set } = conflict;
  if (!set || !pb) return null;
  const card = cardOf(c, conflict),
    changes = card
      ? resolveEffects(pb, card.effects)
      : [{ flag: set.flag, from: stateOf(pb)[set.flag], to: set.to }],
    from = c.sessions.findIndex((s) => s.id === eventOf(c, conflict)?.sessionId);
  return { card, changes, ...ripple(c, pb, changes, from + 1) };
}
const eventOf = (c: Campaign, conflict: Conflict) => c.events.find((e) => e.id === conflict.at[0]);
// What it changes is dated as the line is, so that taking the line off later takes this back with it.
export function setFact(c: Campaign, conflict: Conflict, stamp: Stamp): Campaign {
  const m = memoryOf(c),
    settled = settling(c, conflict),
    event = eventOf(c, conflict);
  if (!settled || !m.playbook || !event) return c;
  if (settled.card) {
    const card = settled.card as Branch;
    // The line in the chronicle is that card's from now on, so it shows as played.
    return {
      ...changeWorld(c, card, event.sessionId, { ...stamp, date: event.date }),
      events: c.events.map((e) => (e.id === event.id ? { ...e, branchId: card.id } : e)),
    };
  }
  return {
    ...c,
    memory: {
      ...m,
      playbook: applyChanges(m.playbook, settled.changes, {
        sessionId: event.sessionId,
        title: event.text,
        id: stamp.log,
        at: event.date,
      }),
    },
  };
}
export function unsetFact(c: Campaign, conflict: Conflict, stamp: Stamp): Campaign {
  const m = memoryOf(c),
    event = eventOf(c, conflict),
    card = conflict.set?.card;
  if (!m.playbook || !event) return c;
  return {
    ...c,
    events: card
      ? c.events.map((e) =>
          e.id === event.id && e.branchId === card ? { ...e, branchId: undefined } : e,
        )
      : c.events,
    memory: {
      ...m,
      pages: card ? undoStanding(m.pages, event.date) : m.pages,
      playbook: undoEntry(m.playbook, stamp.log).pb,
    },
  };
}

// The scene that is most like the one that is gone, by the words of its name; and moving what was in it there.
const wordsIn = (scene: string) =>
  scene
    .toLocaleLowerCase()
    .replace(/^(?:scene|part|act)\s+[\w.]+\s*:?/, '')
    .match(/\p{L}{3,}/gu) || [];
export function likeliestScene(session: Session, scene: string) {
  const want = new Set(wordsIn(scene)),
    scored = sessionScenes(session).map((s) => ({
      s,
      n: wordsIn(s).filter((w) => want.has(w)).length,
    }));
  return scored.sort((a, b) => b.n - a.n)[0]?.s || '';
}
export function moveScene(
  c: Campaign,
  { sessionId, scene }: { sessionId: string; scene: string },
  to: string,
): Campaign {
  const m = memoryOf(c),
    was = sceneMapKey(sessionId, scene),
    at = sceneMapKey(sessionId, to),
    { [was]: map, ...maps } = m.foundry?.sceneMaps || {},
    here = (x: { sessionId: string }, s: string) => x.sessionId === sessionId && s === scene;
  return {
    ...c,
    memory: {
      ...m,
      ...(m.foundry && map !== undefined
        ? { foundry: { ...m.foundry, sceneMaps: { [at]: map, ...maps } } }
        : {}),
      ...(m.guests
        ? { guests: m.guests.map((g) => (here(g, g.scene) ? { ...g, scene: to } : g)) }
        : {}),
      ...(m.detours
        ? { detours: m.detours.map((d) => (here(d, d.from) ? { ...d, from: to } : d)) }
        : {}),
    },
  };
}

// What Claude is asked, when the DM asks: a way round one clash, or whether anything added lately will trouble a session
// still to come. Each goes with the sessions to come in short, and the first with the scenes it is about.
const coming = (c: Campaign, sessionId: string) => {
  const from = c.sessions.findIndex((s) => s.id === sessionId),
    briefs = new Map((memoryOf(c).playbook?.briefs || []).map((b) => [b.sessionId, b]));
  return c.sessions.slice(Math.max(0, from)).flatMap((s) => {
    const b = briefs.get(s.id);
    return s.done
      ? []
      : [
          {
            title: s.title,
            summary: s.summary.slice(0, 700),
            scenes: sessionScenes(s).map((x) => x.replace(/^Scene \d+:\s*/, '')),
            people: b?.npcs || undefined,
            pressure: b?.pressure.slice(0, 500) || undefined,
          },
        ];
  });
};
export function aroundPrompt(c: Campaign, conflict: Conflict, sessionId: string) {
  return {
    prompt: [
      'A WAY ROUND',
      'The clash: ' + conflict.title + '.',
      ...conflict.why.map((w) => (w.when ? w.when + ': ' : '') + '“' + w.text + '”'),
    ].join('\n'),
    extra: {
      comingSessions: coming(c, sessionId),
      scenes: conflict.places
        .flatMap((p) => p.scenes.map((x) => ({ session: p.session, sessionId: p.sessionId, ...x })))
        .slice(0, 10)
        .map((x) => ({
          session: x.session,
          scene: x.title,
          notes: sceneNotes(
            c.sessions.find((s) => s.id === x.sessionId)?.plan || '',
            x.scene,
            2400,
          ),
        })),
    },
  };
}
export function aheadPrompt(c: Campaign, known: readonly Conflict[], sessionId: string) {
  const m = memoryOf(c),
    when = (id: string) => sessionName(c.sessions.find((s) => s.id === id)) || 'Before the game',
    lines = [
      ...c.events.slice(-15).map((e) => when(e.sessionId) + ': ' + e.text),
      ...(m.bargains || [])
        .filter((b) => b.status === 'Open')
        .slice(-8)
        .map((b) => `Promised to ${b.with}: ${b.terms}`),
      ...m.pages
        .filter(madeHere)
        .sort((a, b) => b.updated.localeCompare(a.updated))
        .slice(0, 8)
        .map((p) => `New in the wiki, ${p.kind}: ${pageName(p)}. ${short(p.body, 300)}`),
      ...(m.detours || []).slice(-3).map((d) => `A trip: ${d.title}, to ${d.to}`),
    ];
  return {
    prompt: ['A LOOK AHEAD', 'Added lately:', ...lines].join('\n').slice(0, 20000),
    extra: {
      comingSessions: coming(c, sessionId),
      alreadyKnown: known.slice(0, 20).map((x) => x.title),
    },
  };
}
