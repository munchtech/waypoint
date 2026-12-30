import type { Campaign, Session } from './campaign';
import { aloud, WHOLE } from './detour';
import type { PersonReply } from './generation-contract';
import { firsts, lasts, looks, manners, trades, voices, wants } from './made-up-lists';
import { draftPage, memoryOf, type WikiPage } from './memory';
import { pageName } from './page-name';
import type { Person, ScenePage } from './scene-page';

// Somebody nobody planned: the barkeep a player asks the name of. One press gives them a name nobody here has, a look, a
// voice and something they want, saves them as a wiki page only the DM sees, and puts them in the scene. Nothing is asked
// of AI. The page is where they live: what the DM changes there is what the scene shows.

export type Made = {
  name: string;
  // Who they are, in the DM's words: "the barkeep".
  who: string;
  look: string;
  voice: string;
  manner: string;
  wants: string;
  first: string;
  // A rumour from tonight's own table, for when the party asks them something.
  heard: string;
};
export type Part = 'name' | 'look' | 'voice' | 'wants' | 'heard';

const pick = <T>(list: readonly T[], random: () => number) =>
  list[Math.floor(random() * list.length) % list.length];
const other = <T>(list: readonly T[], now: (t: T) => boolean, random: () => number) => {
  const rest = list.filter((t) => !now(t));
  return pick(rest.length ? rest : list, random);
};
// Every word of a name the campaign already uses, so "Nell" is never a second Nell.
function taken(c: Campaign) {
  const m = memoryOf(c),
    names = [
      ...m.pages.flatMap((p) => [p.title, p.aliases]),
      ...(m.roster || []).flatMap((r) => [r.name, r.player]),
    ];
  return new Set(
    names
      .join(' ')
      .toLowerCase()
      .match(/\p{L}+/gu) || [],
  );
}
function nameFor(c: Campaign, random: () => number, not = '') {
  const used = taken(c),
    free = (list: readonly string[]) => {
      const left = list.filter((n) => !used.has(n.toLowerCase()) && !not.split(' ').includes(n));
      return left.length ? left : list;
    };
  return pick(free(firsts), random) + ' ' + pick(free(lasts), random);
}
// The rumours of the night's own table: "**Rumours (d6), for an inn:**" or "### Rumours on the Quays", then a numbered list.
export function rumours(session: Session) {
  const at = session.plan.search(/^(?:#{2,4} |\*\*)Rumou?rs\b/im);
  if (at < 0) return [];
  const [, ...lines] = session.plan.slice(at).split('\n'),
    end = lines.findIndex((l) => /^(?:#{1,4} |\*\*)/.test(l));
  return (end < 0 ? lines : lines.slice(0, end)).flatMap(
    (l) => /^\d+[.)]\s+(.+)$/.exec(l.trim())?.[1] || [],
  );
}
export function makePerson(
  c: Campaign,
  session: Session,
  who = '',
  random: () => number = Math.random,
): Made {
  const [want, first] = pick(wants, random),
    heard = rumours(session);
  return {
    name: nameFor(c, random),
    who: roleOf(who),
    look: pick(looks, random),
    voice: pick(voices, random),
    manner: pick(manners, random),
    wants: want,
    first,
    heard: heard.length ? pick(heard, random) : '',
  };
}
// The same person with one part made up again. A voice comes with what the hands do, and a want with what they say first.
export function again(
  c: Campaign,
  session: Session,
  made: Made,
  part: Part,
  random: () => number = Math.random,
): Made {
  if (part === 'name') return { ...made, name: nameFor(c, random, made.name) };
  if (part === 'look') return { ...made, look: other(looks, (l) => l === made.look, random) };
  if (part === 'voice')
    return {
      ...made,
      voice: other(voices, (v) => v === made.voice, random),
      manner: other(manners, (m) => m === made.manner, random),
    };
  if (part === 'heard')
    return { ...made, heard: other(rumours(session), (r) => r === made.heard, random) || '' };
  const [want, first] = other(wants, ([w]) => w === made.wants, random);
  return { ...made, wants: want, first };
}

// Asking Claude to fit them to the scene. What it leaves out stays as it was, and so does the name if it is taken.
export const personPrompt = (made: Made) =>
  made.who
    ? 'Who they are, in the DM’s words: ' + made.who + '.'
    : 'The DM hasn’t said who they are: somebody the scene would have.';
export const namesTaken = (c: Campaign) =>
  [
    ...memoryOf(c)
      .pages.filter((p) => p.kind === 'NPC' || p.kind === 'Character')
      .map((p) => pageName(p)),
    ...(memoryOf(c).roster || []).map((r) => r.name),
  ].slice(0, 200);
export function personFromClaude(c: Campaign, id: string, made: Made, reply: PersonReply): Made {
  const m = memoryOf(c),
    used = taken({ ...c, memory: { ...m, pages: m.pages.filter((p) => p.id !== id) } }),
    line = (key: keyof Made) =>
      cleaned(reply[key], 600)
        .replace(/^["“]([^"“”]*)["”]$/, '$1')
        .replace(/"([^"]*)"/g, '“$1”') || made[key],
    name = cleaned(reply.name, 80);
  return {
    name:
      name && !(name.toLowerCase().match(/\p{L}{3,}/gu) || []).some((w) => used.has(w))
        ? name
        : made.name,
    who: made.who || capital(line('who').replace(/\.$/, '')),
    look: line('look'),
    voice: line('voice'),
    manner: line('manner'),
    wants: line('wants'),
    first: aloud(cleaned(reply.first, 600)) || made.first,
    heard: line('heard'),
  };
}

// One line, with nothing in it that would end a label or a list early.
const cleaned = (text: string, max = 160) =>
  text
    .replace(/[*_`]+/g, '')
    .replace(/[#[\]>|\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
// Who the DM says they are, as their page has it.
export const roleOf = (who: string) => capital(cleaned(who));
const labels: [keyof Made, string][] = [
  ['who', 'Role'],
  ['look', 'Look'],
  ['voice', 'Voice'],
  ['manner', 'Mannerism'],
  ['wants', 'Wants'],
  ['first', 'First words'],
  ['heard', 'Has heard'],
];
// Their wiki page, written the way the campaign writes its own people. Lines the DM added to it stay.
export function bodyOf(made: Made, was = '', from = '') {
  const own = was
    .split('\n')
    .filter((l) => !labels.some(([, label]) => l.startsWith('- **' + label + ':**')))
    .join('\n')
    .trim();
  return [
    labels
      .filter(([key]) => made[key])
      .map(
        ([key, label]) =>
          '- **' +
          label +
          ':** ' +
          (key === 'first' ? '"' + made.first.replace(/"/g, '') + '"' : made[key]),
      )
      .join('\n'),
    own || from,
  ]
    .filter(Boolean)
    .join('\n\n');
}
export function personOn(page: Pick<WikiPage, 'title' | 'body'>): Made {
  const said = (label: string) =>
    new RegExp('^- \\*\\*' + label + ':\\*\\*[ \\t]*(.*)$', 'im').exec(page.body)?.[1].trim() || '';
  const made = { name: page.title } as Made;
  for (const [key, label] of labels) made[key] = said(label);
  made.first = made.first.replace(/^["“]([\s\S]*)["”]$/, '$1');
  return made;
}

// Who the DM put in a scene that the plan doesn't have there.
export type Guest = NonNullable<ReturnType<typeof memoryOf>['guests']>[number];
const sceneKey = (scene: string) => (scene === WHOLE ? '' : scene);
export const guestsOf = (c: Campaign, sessionId: string): { guest: Guest; page: WikiPage }[] =>
  (memoryOf(c).guests || []).flatMap((guest) => {
    const page = guest.sessionId === sessionId && memoryOf(c).pages.find((p) => p.id === guest.id);
    return page ? [{ guest, page }] : [];
  });
// Their page as it is first saved, and the scene they are put in.
export const pageFor = (session: Session, made: Made, scene: string): WikiPage =>
  draftPage({
    title: made.name,
    kind: 'NPC',
    body: bodyOf(
      made,
      '',
      '*Made up at the table: ' +
        session.title +
        (scene ? ', in “' + scene + '”' : '') +
        '. Change anything here.*',
    ),
  });
export function addPerson(c: Campaign, page: WikiPage, sessionId: string, scene: string): Campaign {
  const m = memoryOf(c),
    guest = { id: page.id, sessionId, scene: sceneKey(scene), date: page.updated };
  return {
    ...c,
    memory: { ...m, pages: [...m.pages, page], guests: [...(m.guests || []), guest].slice(-400) },
  };
}
// A change to them. `ai` says so on their page.
export function changePerson(c: Campaign, id: string, made: Made, ai = false): Campaign {
  const m = memoryOf(c);
  return {
    ...c,
    memory: {
      ...m,
      pages: m.pages.map((p) =>
        p.id === id
          ? {
              ...p,
              title: made.name.trim() || p.title,
              body: bodyOf(
                made,
                ai
                  ? p.body.replace('*Made up at the table:', '*Made up at the table with Claude:')
                  : p.body,
              ),
              updated: new Date().toISOString(),
            }
          : p,
      ),
    },
  };
}
export function dropPerson(c: Campaign, id: string): Campaign {
  const m = memoryOf(c),
    { guests, ...rest } = m,
    left = (guests || []).filter((g) => g.id !== id);
  return {
    ...c,
    memory: {
      ...rest,
      pages: m.pages.filter((p) => p.id !== id),
      ...(left.length ? { guests: left } : {}),
    },
  };
}
// The night's pages with the people put in them, last to come first to be seen.
export function withGuests(
  pages: readonly ScenePage[],
  c: Campaign,
  sessionId: string,
): ScenePage[] {
  const guests = guestsOf(c, sessionId);
  if (!guests.length) return [...pages];
  return pages.map((page) => {
    const here = guests
      .filter((g) => g.guest.scene === sceneKey(page.scene))
      .reverse()
      .map(({ page: p }): Person => {
        const made = personOn(p);
        return {
          name: p.title,
          about: made.who,
          voice: [made.voice, made.manner].filter(Boolean).join(' '),
          manner: [made.who && made.who + '.', made.look].filter(Boolean).join(' '),
          wants: made.wants,
          first: made.first,
          firstWhen: '',
          lines: [],
          more: '',
          page: p.id,
        };
      });
    return here.length
      ? {
          ...page,
          here: [...here, ...page.here.filter((p) => !here.some((h) => h.name === p.name))],
        }
      : page;
  });
}
// Asked after in the find box: "the barkeep", "what's the guard's name", "make up a sailor". '' is anybody at all.
const asks =
    /^(?:(?:make|think)\s+up\s+|invent\s+|new\s+|random\s+|who(?:['’]s|\s+is)\s+|what(?:['’]s|\s+is)\s+)?(?:an?\s+|the\s+|some\s+|that\s+|this\s+)?/i,
  trade = new RegExp(
    '^(?:(?!(?:an?|the|they|he|she|we|you|i|it|to|my|his|her|their)\\b)\\p{L}+ ){0,2}(?:' +
      trades +
      ')(?: (?:at|by|from|in|of|on|with) .+)?$',
    'iu',
  );
export function whoIn(typed: string): string | null {
  const said = cleaned(typed)
    .replace(/[?.!]+$/, '')
    .replace(asks, '')
    .replace(/['’]s?\s+(?:name|called)$|\s+(?:name|called)$/i, '')
    .trim();
  if (/^(?:npc|person|somebody|someone|character|name)$/i.test(said)) return '';
  return trade.test(said) ? 'the ' + said : null;
}
