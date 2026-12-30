// What a line of the record says became of somebody or something: "they killed Haldric", "Ila is arrested", "Ossa's Heart
// is lost". Read from the words alone, by who it was done to and not only who is named, so that "Haldric killed the guard"
// says nothing about Haldric. What was tried, planned, feared, refused or heard says nothing either: it hasn't happened.
import type { Campaign } from './campaign';
import { memoryOf, type WikiPage } from './memory';
import { pageName } from './page-name';
import type { Playbook } from './playbook';
import { mentionIndex, titleNames } from './wiki-mentions';

type Flag = Playbook['flags'][number];
// Somebody or something the campaign keeps: its wiki page, the tracked fact about it, or both.
export type Subject = { key: string; name: string; page?: WikiPage; flag?: Flag };

const straight = (t: string) => t.replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
const escape = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const isPerson = (page?: Pick<WikiPage, 'kind'>) =>
  page?.kind === 'NPC' || page?.kind === 'Character';
// What a tracked fact is called: "Ossa, the memory bell" is Ossa or the memory bell, and "Tessa Caddock (Wren's daughter)"
// is Tessa Caddock or Wren's daughter. "Osk Merrow, who heard the bell" is only Osk Merrow.
function flagNames(flag: Flag) {
  const [name, ...more] = straight(flag.label)
    .split(/\s*[,(]\s*/)
    .map((t) => t.replace(/\)\s*$/, '').replace(/^the\s+/i, ''));
  return [name, ...more.filter((t) => /\s|-/.test(t) && !/^(?:who|that|which)\b/i.test(t))];
}

// The people, places and things of a campaign, by every name a line may call them.
const indexes = new WeakMap<object, { flags?: readonly Flag[]; known: Subjects }>();
export type Subjects = ReturnType<typeof indexSubjects>;
export function subjectsOf(c: Campaign): Subjects {
  const { pages, playbook } = memoryOf(c),
    hit = indexes.get(pages);
  if (hit && hit.flags === playbook?.flags) return hit.known;
  const known = indexSubjects(c);
  indexes.set(pages, { flags: playbook?.flags, known });
  return known;
}
function indexSubjects(c: Campaign) {
  const m = memoryOf(c),
    { byName } = mentionIndex(m.pages),
    pages = new Map(m.pages.map((p) => [p.id, p])),
    names = new Map<string, Subject>(),
    own = new Map<string, Set<string>>(),
    set = (name: string, subject: Subject) =>
      names.set(straight(name).toLocaleLowerCase(), subject),
    add = (page: WikiPage, name: string) => {
      const key = straight(name).toLocaleLowerCase();
      if (key.length > 2) own.set(key, (own.get(key) || new Set()).add(page.id));
    };
  for (const [name, id] of byName) {
    const page = pages.get(id);
    if (page) set(name, { key: page.id, name: pageName(page), page });
  }
  // A person's own name is theirs, even where another page lists it to be found by.
  for (const page of m.pages.filter(isPerson)) {
    const { names: whole, single } = titleNames(page);
    for (const name of [...whole, ...single, pageName(page).replace(/\s*\(.*$/, '')])
      add(page, name);
  }
  for (const [name, ids] of own) {
    const page = pages.get([...ids][0])!;
    if (ids.size === 1) set(name, { key: page.id, name: pageName(page), page });
    else names.delete(name);
  }
  // A tracked fact goes by its own names, and a person's fact by every name they have.
  for (const flag of m.playbook?.flags || []) {
    if (!flag.options) continue;
    const called = flagNames(flag),
      at = (name: string) => names.get(name.toLocaleLowerCase())?.page,
      page = at(called[0]) || at('the ' + called[0]) || personIn(called[0], names);
    if (page && isPerson(page)) {
      for (const [name, s] of names) if (s.page?.id === page.id) names.set(name, { ...s, flag });
      for (const name of called) set(name, { key: page.id, name: pageName(page), page, flag });
    } else
      for (const name of called)
        for (const full of [name, 'the ' + name])
          if (name.length > 2 && (full === name || at(full)))
            set(full, { key: 'fact:' + flag.id, name: called[0], page, flag });
  }
  const every = [...names.keys()].sort((a, b) => b.length - a.length).map(escape),
    pattern = every.length
      ? new RegExp('(?<![\\p{L}\\p{N}_])(?:' + every.join('|') + ')(?![\\p{L}\\p{N}_])', 'giu')
      : null;
  // Everybody and everything a line names, in order, the longest name first: "Ossa's Heart" is not Ossa.
  const named = (text: string) => {
    const plain = straight(text);
    return [...(pattern ? plain.matchAll(pattern) : [])].flatMap((hit) => {
      // "the moss" is not Edrin Moss, though somebody typing at the table may well leave his capital out.
      const word = /^\p{Ll}+$/u.test(hit[0]),
        noun =
          word &&
          /\b(?:the|an?|some|any|his|her|their|its|of)\s+$/i.test(plain.slice(0, hit.index));
      return noun && isPerson(names.get(hit[0])?.page)
        ? []
        : [
            {
              at: hit.index,
              end: hit.index + hit[0].length,
              subject: names.get(hit[0].toLocaleLowerCase())!,
            },
          ];
    });
  };
  return { names, named };
}
// "Brother Eld" is the page BROTHER ELD MARROWBY: its last words name one person, and only a title comes before them.
const title =
  /^(?:(?:the|old|ser|sir|lady|lord|dame|mother|father|brother|sister|master|mistress|captain|sergeant|commander|warden|chancellor|thane|hushman)\s+)+/i;
function personIn(name: string, names: ReadonlyMap<string, Subject>) {
  const page = names.get(name.replace(title, '').toLocaleLowerCase())?.page;
  return isPerson(page) ? page : undefined;
}

// What happened, by the verb: `done` is what others do to somebody and `been` the form after "was"; `does` is what they do
// themselves. `said` finds the value of a tracked fact that means it ("Exposed, fled to Hallowmere"), and `like` names the
// ones that would do as well.
const verbs = {
  dead: {
    done: 'kill(?:s|ed)?|murder(?:s|ed)?|slays?|slew|execute[sd]?|behead(?:s|ed)?|assassinate[sd]?|finish(?:es|ed)? off|puts? down|cuts? down|strikes? down|struck down|drown(?:s|ed)?|hang(?:s|ed)?|poison(?:s|ed)?|sacrifice[sd]?',
    been: 'killed|murdered|slain|executed|beheaded|assassinated|finished off|put down|cut down|struck down|drowned|hanged|poisoned|sacrificed',
    does: "dies|died|is dead|was dead|'s dead|lies dead|(?:falls|fell|drops|dropped) dead|perish(?:es|ed)|bleeds out|bled out|drowns|drowned|(?:does|did)(?:n't| not) (?:survive|make it)|(?:falls?|fell) to (?:his|her|their|its) death|sacrifice[sd]? (?:him|her|them|it)sel(?:f|ves)",
    said: /\b(?:dead|died|killed)\b/i,
    like: [],
  },
  arrested: {
    done: 'arrest(?:s|ed)?|jail(?:s|ed)?|imprison(?:s|ed)?|locks? up|locked up',
    been: 'arrested|jailed|imprisoned|locked up',
    does: '',
    said: /\b(?:arrested|custody|imprisoned|jailed)\b/i,
    like: ['captured'],
  },
  captured: {
    done: 'capture[sd]?|catch(?:es)?|caught|kidnap(?:s|ped)?|abduct(?:s|ed)?|takes? prisoner|took prisoner',
    been: 'captured|caught|kidnapped|abducted|taken prisoner',
    does: '',
    said: /\b(?:captured|custody|taken)\b/i,
    like: ['arrested'],
  },
  fled: {
    done: '',
    been: '',
    does: 'flees|flee|fled|runs? away|ran away|gets? away|got away|escape[sd]?',
    said: /\bfled\b/i,
    like: ['left'],
  },
  left: {
    done: '',
    been: '',
    does: "is gone|'s gone|has gone|vanish(?:es|ed)|disappear(?:s|ed)|(?:leaves?|left) (?:town|for good|forever|the (?:island|city|town|village|party|region))|sail(?:s|ed) away",
    said: /\b(?:left|gone|retreated)\b/i,
    like: ['fled'],
  },
  freed: {
    done: 'frees?|freed|release[sd]?|lets?(?= ⟦\\d+⟧ go\\b)',
    been: 'freed|released|let go',
    does: '',
    said: /\b(?:freed|free|released)\b/i,
    like: ['rescued'],
  },
  rescued: {
    done: 'rescue[sd]?|saves?|saved',
    been: 'rescued|saved',
    does: '',
    said: /\brescued\b/i,
    like: ['freed'],
  },
  rung: { done: 'rings?|rang', been: 'rung', does: 'rings|rang', said: /\brung\b/i, like: [] },
  sung: { done: 'sings?|sang', been: 'sung', does: '', said: /\bsung\b/i, like: [] },
  burned: {
    done: 'burn(?:s|ed|t)?(?: down)?|torch(?:es|ed)?|sets? fire to',
    been: 'burn(?:ed|t)(?: down)?|torched|set on fire',
    does: 'burns|burn(?:s|ed|t) down|(?:goes|went) up in flames',
    said: /\bburn(?:ed|t)\b/i,
    like: ['destroyed'],
  },
  destroyed: {
    done: 'destroy(?:s|ed)?|smash(?:es|ed)?|shatter(?:s|ed)?|wreck(?:s|ed)?|blows? up|blew up|melts? down|melted down',
    been: 'destroyed|smashed|shattered|wrecked|blown up|melted down',
    does: 'collapse[sd]?|sinks|sank|shatter(?:s|ed)|explode[sd]?',
    said: /\b(?:destroyed|smashed)\b/i,
    like: ['burned', 'broken'],
  },
  broken: {
    done: 'breaks?|broke',
    been: 'broken',
    does: 'breaks|broke',
    said: /\bbrok(?:e|en)\b/i,
    like: [],
  },
  stolen: { done: 'steals?|stole', been: 'stolen', does: '', said: /\bstolen\b/i, like: [] },
  sold: { done: 'sells?|sold', been: 'sold', does: '', said: /\bsold\b/i, like: [] },
  lost: { done: 'loses?|lost|drops?|dropped', been: 'lost', does: '', said: /\blost\b/i, like: [] },
  returned: {
    done: 'returns?|returned|gives? back|gave back|hands? back|handed back',
    been: 'returned|given back|handed back',
    does: '',
    said: /\breturned\b/i,
    like: [],
  },
  hidden: { done: 'hides?|hid', been: 'hidden', does: 'hides|hid', said: /\bhidden\b/i, like: [] },
  learned: {
    done: 'learns?|learned|learnt',
    been: 'learned|learnt',
    does: '',
    said: /\blearned\b/i,
    like: [],
  },
} satisfies Record<
  string,
  { done: string; been: string; does: string; said: RegExp; like: string[] }
>;
export type FateKind = keyof typeof verbs;
export type Fate = { subject: Subject; kind: FateKind };
const kinds = Object.keys(verbs) as FateKind[];
// What comes next can make it something else: "caught Ila up on the news", "was caught off guard", "left the party a note".
const other: Partial<Record<FateKind, RegExp>> = {
  captured:
    /^\s+(?:up|off|out|by surprise|unawares?|\p{L}+ing|in (?:a|the) (?:lie|act|rain|storm))\b/iu,
  left: /^\s+(?:an?|the|some|with|his|her|their|its|in ruins)\b/i,
};
// What only becomes of people, and what only becomes of things.
const ofPeople = new Set<FateKind>(['dead', 'arrested', 'captured', 'fled', 'left', 'rescued']),
  ofThings = new Set<FateKind>([
    'rung',
    'sung',
    'burned',
    'destroyed',
    'broken',
    'stolen',
    'sold',
    'lost',
    'returned',
    'learned',
  ]);

const NAME = '⟦(\\d+)⟧',
  // Up to two plain words may stand between the verb and the name: "kill the old man Haldric".
  FILL =
    '(?:(?!(?:by|for|with|but|except|to|from|in|into|on|onto|at|and|or|who|that|near|against|before|after|about|over|under|of|off|out|up|through|past|between|while|when|like|as)\\b)[\\p{L}-]+\\s+){0,2}',
  // Where a part of the sentence ends, so what comes next isn't what the name goes on to do.
  ENDS =
    '(?=\\s*(?:$|[,.;:!?)]|(?:and|but|or|in|at|on|with|by|before|after|during|then|near|outside|inside|so|while|as|for|from|off|to)\\b))',
  // "Finally dies", but not "nearly dies".
  HOW = '(?!(?:near|bare|hard|possib|probab|apparent|supposed|alleged)ly\\b)\\p{L}+ly',
  PAIR = NAME + '(?:\\s+and\\s+' + NAME + ')?';
const pattern = (source: string) => new RegExp(source, 'giu');
const patterns = kinds.map((kind) => {
  const { done, been, does } = verbs[kind];
  return {
    kind,
    ways: [
      // "They killed Haldric, Quill and Cole."
      ...(done
        ? [
            pattern(
              `\\b(?:${done})\\s+${FILL}${NAME}(?!'s\\s)(?:(?:\\s*,\\s*(?:and\\s+)?|\\s+and\\s+)⟦\\d+⟧(?!'s\\s)${ENDS})*`,
            ),
          ]
        : []),
      // "Haldric was killed", "Ila's been arrested", and as a headline has it, "Haldric killed at the duel".
      ...(been
        ? [
            pattern(
              `${PAIR}(?:(?:\\s+[\\p{L}]+)?\\s+(?:is|are|was|were|gets?|got|been|being)|'s(?:\\s+been)?)\\s+(?:${HOW}\\s+|now\\s+|then\\s+|later\\s+)?(?:${been})\\b`,
            ),
            pattern(
              `${PAIR}\\s+(?:${been})(?=\\s*(?:$|[,.;:!?)]|(?:by|at|in|during|on|near|outside|inside|for)\\b))`,
            ),
          ]
        : []),
      // "Haldric dies", "Quill and Cole both fled".
      ...(does
        ? [
            pattern(
              `${PAIR}(?:\\s+(?:${HOW}\\s+|then\\s+|also\\s+|now\\s+|both\\s+|has\\s+|have\\s+)?|(?='s\\s))(?:${does})\\b(?!\\s+⟦)`,
            ),
          ]
        : []),
      ...(kind === 'dead'
        ? [
            pattern(
              `${NAME}'s\\s+(?:death|murder|execution|funeral|burial|corpse|(?:dead\\s+)?body|remains)\\b`,
            ),
            pattern(
              `\\b(?:death|murder|killing|execution|funeral|corpse|body|remains)\\s+of\\s+${NAME}(?!'s)`,
            ),
            pattern(`${NAME}\\s+dead\\b(?!\\s+set)`),
          ]
        : []),
    ],
  };
});
// A verb with nobody after it yet, right before a name.
const doing = new RegExp(
  '\\b(?:' +
    kinds
      .map((k) => verbs[k].done)
      .filter(Boolean)
      .join('|') +
    ')\\s+' +
    FILL +
    '$',
  'iu',
);
const unreal =
  /\b(?:not|never|nobody|no one|nearly|almost|how|why|if|unless|whether|until|may|might|could|would|should|will|shall|can|cannot|wants?|wanted|plan(?:s|ned|ning)?|hop(?:e|es|ed|ing)|tr(?:y|ies|ied|ying)|fail(?:s|ed)?|refus(?:e|es|ed)|threaten(?:s|ed)?|promis(?:e|es|ed)|swears?|swore|vow(?:s|ed)?|offer(?:s|ed)?|agree[sd]?|decide[sd]?|about to|going to|pretend(?:s|ed)?|fake[sd]?|asks?|asked|orders?|ordered|tells?|told|says?|said|stop(?:s|ped)?|prevent(?:s|ed)?|instead of|rather than|before|fears?|feared|worr(?:y|ies|ied)|dream(?:s|ed|t)?|thinks?|thought|believe[sd]?|suspect(?:s|ed)?|accuse[sd]?|claim(?:s|ed)?|rumou?rs?|hears?|heard|wonder(?:s|ed)?|to)\b|n't\b/i;

// What a line of the record says happened and to whom, the last word on each of them.
export function fatesIn(text: string, known: Subjects): Fate[] {
  const found = new Map<string, Fate>();
  let last: Subject | undefined;
  for (const sentence of straight(text).match(/[^.;!?\n]+[.;!?]?/g) || []) {
    const spans = known.named(sentence),
      people = [...new Map(spans.map((s) => [s.subject.key, s.subject])).values()].filter((s) =>
        isPerson(s.page),
      ),
      // "They fight Haldric and he dies": with one person about, that is who is meant.
      one = people.length === 1 ? people[0] : people.length ? undefined : last;
    if (people.length) last = one;
    if (sentence.endsWith('?')) continue;
    const list = spans.map((s) => s.subject);
    let line = '',
      at = 0;
    spans.forEach((s, i) => {
      line += sentence.slice(at, s.at) + '⟦' + i + '⟧';
      at = s.end;
    });
    line += sentence.slice(at);
    if (one) {
      const mark = '⟦' + (list.push(one) - 1) + '⟧';
      line = line
        .replace(/\b(?:he|she|him)\b/gi, mark)
        .replace(pattern('\\bher\\b(?:(?=\\s+go\\b)|' + ENDS + ')'), mark);
    }
    const hits: { at: number; kind: FateKind; subject: Subject }[] = [];
    for (const { kind, ways } of patterns)
      for (const way of ways)
        for (const hit of line.matchAll(way)) {
          // Only its own part of the sentence can take it back: "They tried to talk, but Haldric was killed."
          const before = line
              .slice(0, hit.index)
              .split(/[,:]|\b(?:but|then|so)\b/i)
              .at(-1)!,
            own = hit[0].startsWith('⟦') ? before.split(/\band\b/i).at(-1)! : before;
          if (unreal.test(own) || other[kind]?.test(line.slice(hit.index + hit[0].length)))
            continue;
          const all = [...hit[0].matchAll(/⟦(\d+)⟧/g)].map((n) => list[Number(n[1])]);
          // "They kill Quill and Haldric flees": Quill is what the killing was done to, and does no fleeing.
          for (const subject of doing.test(before) ? all.slice(1) : all) {
            const person = isPerson(subject.page);
            if (!(person ? ofThings : ofPeople).has(kind) || !subject.page)
              hits.push({ at: hit.index, kind, subject });
          }
        }
    for (const { kind, subject } of hits.sort((a, b) => a.at - b.at))
      found.set(subject.key, { subject, kind });
  }
  return [...found.values()];
}

// The value a tracked fact would have after that ("Dead"), and whether it says so already.
const means = (o: { id: string; label: string }, kind: FateKind) =>
  o.id === kind ||
  (verbs[kind].said.test(o.label) && !/^(?:not|no|none|never|un\w*|still)\b/i.test(o.label));
const near = (kind: FateKind): FateKind[] => [kind, ...(verbs[kind].like as FateKind[])];
export const valueFor = (flag: Flag, kind: FateKind) =>
  near(kind)
    .map((k) => flag.options?.find((o) => means(o, k)))
    .find(Boolean);
export const saysSo = (flag: Flag, value: unknown, kind: FateKind) =>
  !!flag.options?.some((o) => o.id === value && near(kind).some((k) => means(o, k)));
