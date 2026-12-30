// Checks of what runs a game night: the campaign's days and what falls due. Run
// `node .sites-runtime/night-tests/test-night.mjs` after build-desktop; ONLY=<words> runs the checks whose name has them.
import assert from 'node:assert/strict';
import { bookOrder, startPage } from '../lib/book-order';
import { demo, uid, validateCampaign, type Campaign } from '../lib/campaign';
import { composePlayerHandout } from '../lib/campaign-search';
import {
  detoursIn,
  dropDetour,
  dueAway,
  inSentence,
  makeTrip,
  otherTrouble,
  placePage,
  readTrip,
  roadsOf,
  saveDetour,
  tripFromClaude,
  tripIn,
  tripPrompt,
  WHOLE,
  withDetours,
  type Here,
} from '../lib/detour';
import { arrivals, nearTroubles, questions, roadTroubles, setOff } from '../lib/detour-lists';
import {
  addPerson,
  again,
  changePerson,
  dropPerson,
  guestsOf,
  makePerson,
  namesTaken,
  pageFor,
  personFromClaude,
  personOn,
  personPrompt,
  rumours,
  whoIn,
  withGuests,
} from '../lib/made-up';
import { firsts, lasts, looks, manners, voices, wants } from '../lib/made-up-lists';
import {
  bargainDue,
  daysOf,
  deadlines,
  dropDue,
  dueNow,
  dueSaid,
  firstDays,
  isDue,
  isScene,
  newlyDue,
  nextMorning,
  readWhen,
  saveDue,
  sceneTime,
  sessionStart,
  setTime,
  settleBargain,
  stillDue,
  tickOff,
  timeName,
  whenDue,
  withDays,
  withoutWhen,
  type DayPart,
  type Due,
  type GameTime,
} from '../lib/game-days';
import { draftPage, memoryOf } from '../lib/memory';
import { sceneMapFor } from '../lib/scene-maps';
import { scenePage, scenePages, type ScenePage } from '../lib/scene-page';

let failures = 0,
  skipped = 0;
const only = (process.env.ONLY || '').toLowerCase();
function test(name: string, fn: () => void) {
  if (only && !name.toLowerCase().includes(only)) {
    skipped++;
    return;
  }
  try {
    fn();
    console.log('ok   ' + name);
  } catch (e) {
    failures++;
    console.log('FAIL ' + name + '\n     ' + (e instanceof Error ? e.message : String(e)));
  }
}
const time = (day: number, part: DayPart): GameTime => ({ day, part }),
  campaign = (): Campaign => structuredClone(demo),
  [s1] = campaign().sessions,
  due = (d: Partial<Due>): Due => ({ id: 'd', text: 'x', day: 1, sessionId: 's', ...d });

test('a campaign with no days starts on day one', () => {
  assert.equal(memoryOf(campaign()).days, undefined);
  assert.equal(timeName(daysOf(campaign())), 'day 1, morning');
  assert.deepEqual(stillDue(campaign()), []);
});
test('the day moves, keeps when the session began, and saves', () => {
  const evening = setTime(campaign(), time(2, 'evening'), s1.id);
  assert.equal(timeName(daysOf(evening)), 'day 2, evening');
  // The session began on day one, wherever it has got to.
  assert.equal(sessionStart(daysOf(evening), s1.id), 1);
  const later = setTime(evening, time(4, 'night'), s1.id);
  assert.equal(sessionStart(daysOf(later), s1.id), 1);
  // The next one begins on the day it finds.
  assert.equal(sessionStart(daysOf(later), 'another'), 4);
  assert.equal(sessionStart(daysOf(setTime(later, time(5, 'morning'), 'another')), 'another'), 4);
  // Set back before the session began, it began then.
  assert.equal(sessionStart(daysOf(setTime(later, time(1, 'morning'), 'b')), 'b'), 1);
  assert.ok(validateCampaign(later));
  assert.equal(daysOf(setTime(later, time(0, 'morning'), s1.id)).day, 1);
  assert.deepEqual(nextMorning(time(3, 'night')), time(4, 'morning'));
});
test('what is due comes soonest first, and says when', () => {
  let c = setTime(campaign(), time(2, 'afternoon'), s1.id);
  c = saveDue(c, { text: 'The ship sails', day: 5 }, s1.id);
  c = saveDue(c, { text: 'The collector calls', day: 2, part: 'evening' }, s1.id);
  c = saveDue(c, { text: 'Tide turns', day: 2 }, s1.id);
  assert.deepEqual(
    stillDue(c).map((d) => [d.text, whenDue(d, daysOf(c))]),
    [
      ['Tide turns', 'today'],
      ['The collector calls', 'this evening'],
      ['The ship sails', 'in 3 days'],
    ],
  );
  assert.deepEqual(
    dueNow(c).map((d) => d.text),
    ['Tide turns'],
  );
  assert.ok(validateCampaign(c));
  // Moving to the evening brings the collector, and only them.
  const then = setTime(c, time(2, 'evening'), s1.id);
  assert.deepEqual(
    newlyDue(then, daysOf(c)).map((d) => d.text),
    ['The collector calls'],
  );
  assert.equal(dueSaid(newlyDue(then, daysOf(c))), ' Due: The collector calls.');
  const [tide] = stillDue(c);
  assert.deepEqual(
    stillDue(tickOff(c, tide.id, s1.id)).map((d) => d.text),
    ['The collector calls', 'The ship sails'],
  );
  assert.equal(daysOf(tickOff(c, tide.id, s1.id)).due.find((d) => d.id === tide.id)?.done, s1.id);
  assert.equal(daysOf(dropDue(c, tide.id)).due.length, 2);
  // Changed in place, not added again.
  const moved = saveDue(c, { ...tide, day: 9 }, 'another');
  assert.equal(daysOf(moved).due.length, 3);
  assert.equal(stillDue(moved).at(-1)?.text, 'Tide turns');
  assert.equal(stillDue(moved).at(-1)?.sessionId, s1.id);
});
test('when something is due reads like speech', () => {
  const now = time(5, 'afternoon');
  for (const [d, said] of [
    [{ day: 5, part: 'afternoon' }, 'now'],
    [{ day: 5, part: 'morning' }, 'earlier today'],
    [{ day: 5, part: 'night' }, 'tonight'],
    [{ day: 5 }, 'today'],
    [{ day: 6 }, 'tomorrow'],
    [{ day: 6, part: 'night' }, 'tomorrow night'],
    [{ day: 7 }, 'in 2 days'],
    [{ day: 4 }, 'yesterday'],
    [{ day: 2 }, '3 days ago'],
  ] as [Partial<Due>, string][])
    assert.equal(whenDue(due(d), now), said, JSON.stringify(d));
  assert.ok(isDue(due({ day: 5 }), now) && !isDue(due({ day: 5, part: 'night' }), now));
});
test('a bargain is due only while it is open', () => {
  const deal = {
      id: 'b1',
      with: 'The Lamplighter',
      terms: 'Bring the glass back in three days',
      status: 'Open' as const,
      sessionId: s1.id,
      date: new Date(0).toISOString(),
    },
    base = campaign(),
    c = saveDue(
      { ...base, memory: { ...memoryOf(base), bargains: [deal] } },
      { text: 'The Lamplighter: the glass', day: 4, bargain: 'b1' },
      s1.id,
    );
  assert.equal(bargainDue(c, 'b1')?.day, 4);
  assert.equal(stillDue(c).length, 1);
  const kept = {
    ...c,
    memory: { ...memoryOf(c), bargains: [{ ...deal, status: 'Kept' as const }] },
  };
  assert.equal(stillDue(kept).length, 0);
  assert.ok(validateCampaign(kept));
  // Settling it says which session that was, and opening it again brings the day back.
  const broken = settleBargain(c, 'b1', 'Broken', 's9');
  assert.equal(memoryOf(broken).bargains?.[0].status, 'Broken');
  assert.equal(bargainDue(broken, 'b1')?.done, 's9');
  assert.equal(stillDue(settleBargain(broken, 'b1', 'Open', 's9')).length, 1);
  assert.equal(stillDue(broken).length, 0);
});
test('two hundred things due is the most it keeps, and what is done goes first', () => {
  let c = campaign();
  c = withDays(c, {
    ...daysOf(c),
    due: Array.from({ length: 200 }, (_, i) =>
      due({ id: 'd' + i, text: 'Thing ' + i, day: i + 1, ...(i === 7 ? { done: s1.id } : {}) }),
    ),
  });
  const more = saveDue(c, { text: 'One more', day: 3 }, s1.id);
  assert.equal(daysOf(more).due.length, 200);
  assert.ok(!daysOf(more).due.some((d) => d.id === 'd7'));
  assert.ok(validateCampaign(more));
});
test('times are read out of what the DM types', () => {
  const now = time(2, 'afternoon');
  for (const [text, day, part] of [
    ['The ship sails in three days', 5],
    ['in 10 days', 12],
    ['the vote is on the fourth day', 4],
    ['Quill comes on the second evening', 2, 'evening'],
    ['they meet at dusk', 2, 'evening'],
    // The morning has gone, so it is the next one.
    ['be at the gate at dawn', 3, 'morning'],
    ['tomorrow night', 3, 'night'],
    ['the hearing is tomorrow', 3],
    ['next morning', 3, 'morning'],
    ['in two weeks at dusk', 16, 'evening'],
    ['Day 7, evening', 7, 'evening'],
    ['a couple of days later', 4],
    ['by midnight', 2, 'night'],
    ['tonight', 2, 'night'],
  ] as [string, number, DayPart?][])
    assert.deepEqual(readWhen(text, now, 1), { day, part }, text);
  for (const text of [
    'they owe her a fish',
    'after the war',
    'the days are long',
    'Meet Sal at the Night Market',
    'Fen waits by the Evening Star with the boat',
    '',
  ])
    assert.equal(readWhen(text, now, 1), null, text);
});
test('a line on the list leaves its time to the list', () => {
  const now = time(2, 'afternoon');
  for (const [text, left] of [
    ['The ship sails in three days', 'The ship sails'],
    ['The ship sails in three days, at dusk.', 'The ship sails.'],
    ['Pell collects the toll on the second evening', 'Pell collects the toll'],
    ['On the second evening, Pell collects the toll', 'Pell collects the toll'],
    ['Pell comes back the next morning with six guards', 'Pell comes back with six guards'],
    [
      'Keep the glass safe for three days, and she tells them',
      'Keep the glass safe, and she tells them',
    ],
    ['“Come to the hall, in ten days.”', '“Come to the hall.”'],
    // Half a sentence is worse than saying it twice.
    ['The hearing is tomorrow', 'The hearing is tomorrow'],
    ['It lasts for three days', 'It lasts for three days'],
    ['tonight', 'tonight'],
    ['They owe her a fish', 'They owe her a fish'],
    ['Meet Sal at the Night Market', 'Meet Sal at the Night Market'],
    ['Meet Sal at the Night Market in two days', 'Meet Sal at the Night Market'],
  ])
    assert.equal(withoutWhen(text, now, 1), left);
  const c = saveDue(
    setTime(campaign(), now, s1.id),
    { text: 'The ship sails in three days', day: 5 },
    s1.id,
  );
  assert.equal(stillDue(c)[0].text, 'The ship sails');
});
test('a scene moves the day on, never back', () => {
  const morning = time(1, 'morning');
  assert.deepEqual(sceneTime('The hall, on the second evening.', morning, 1), time(2, 'evening'));
  assert.equal(sceneTime('The dock, mid-morning.', morning, 1), null);
  assert.equal(sceneTime('The hall, on the second evening.', time(3, 'night'), 1), null);
  assert.equal(sceneTime('A back room behind the bakery.', morning, 1), null);
  // Until the DM sets the day, it is worked out from the scenes the table has been in.
  const first = firstDays(s1.id, ['The dock, mid-morning.', 'The hall, on the second evening.']);
  assert.equal(timeName(first), 'day 2, evening');
  assert.equal(sessionStart(first, s1.id), 1);
});
test('deadlines in the notes are offered once, and only those', () => {
  const plan = [
      '# Prep guide',
      '> **SAY:** On the third day the grass turned yellow.',
      '**Where and why.** The dock, on the second evening.',
      '- The Lamplighter asks them to keep the glass safe for three days.',
      '- She will not wait: hold it for three days, and she tells them of the drowned door.',
      '- On the second evening, Warden Pell collects the harbour toll with two guards.',
      '| Oskar Reed | Rope merchant | His berth on the *Long Patience* sails in four days. |',
      '- If they fail, the tide is back in two days.',
      '- The lamp has not been lit in ten days.',
      '- DC 15 Survival finds the path in two days of walking.',
      '- The five oaths: silence for one day · bread for two days.',
    ].join('\n'),
    now = time(1, 'morning'),
    found = deadlines(plan, now, 1);
  assert.deepEqual(
    found.map((d) => [d.day, d.part || '']),
    [
      [4, ''],
      [2, 'evening'],
      [5, ''],
    ],
    JSON.stringify(found),
  );
  assert.match(found[1].text, /^Warden Pell collects the harbour toll/);
  assert.match(found[2].text, /^Oskar Reed: His berth on the Long Patience/);
  // Already on the list, in the DM's own words.
  assert.equal(
    deadlines(plan, now, 1, [{ text: 'Warden Pell comes for the harbour toll' }]).length,
    2,
  );
  assert.deepEqual(deadlines('', now, 1), []);
});
test('the scene that is the thing due needs no reminder', () => {
  const pell = due({ text: 'Warden Pell collects the harbour toll with two guards', day: 2 });
  assert.ok(isScene(pell, { title: 'Pell comes for the toll', where: 'The dock.' }));
  assert.ok(!isScene(pell, { title: 'The hut', where: 'Up the hill.' }));
  assert.ok(!isScene({ ...pell, bargain: uid() }, { title: 'Pell and the toll', where: '' }));
});

test('the wiki opens on the session’s own chapter, with forms to print last', () => {
  const page = (id: string, title: string, body = 'Words.') => ({
      ...draftPage({ title, kind: 'Lore', body }),
      id,
    }),
    base = campaign(),
    pages = [
      page('form', 'Toll Sheet (paper copy)'),
      page('part', 'PART 1: START HERE', ''),
      page('guide', 'How to use this book'),
      page('one', 'Session 1: The empty tower'),
      page('ten', 'Session 10: The last bell'),
    ],
    c: Campaign = {
      ...base,
      memory: { ...memoryOf(base), pages },
      sessions: [
        { ...base.sessions[0], id: 'a', title: 'Session 1: The empty tower' },
        { ...base.sessions[0], id: 'b', title: 'Session 2: Down the well' },
      ],
    };
  assert.deepEqual(
    bookOrder(pages).map((p) => p.id),
    ['part', 'guide', 'one', 'ten', 'form'],
  );
  assert.equal(startPage(c, 'a')?.id, 'one');
  // No chapter of its own: the first page with anything on it.
  assert.equal(startPage(c, 'b')?.id, 'guide');
  assert.equal(startPage({ ...c, memory: { ...memoryOf(c), pages: [] } }, 'a'), undefined);
});
test('a recap can be built from what the players were sent', () => {
  const c = campaign();
  assert.equal(
    composePlayerHandout(c, [], [{ title: 'The empty tower', body: 'It rings at midnight.' }]),
    'The empty tower\nIt rings at midnight.',
  );
  assert.equal(composePlayerHandout(c, []), '');
});

// They're going somewhere else.
const roster = [
    { id: 'a', name: 'Alma Example', player: '', level: 3, notes: 'Left the family estate young.' },
    { id: 'b', name: 'Bram Example', player: '', level: 3, notes: '' },
  ],
  here: Here = {
    scene: 'Scene 1: The dock',
    title: 'The dock',
    next: 'The hut',
    now: time(1, 'evening'),
  };
const road = (id: string, title: string, levels: string, entries: string[], aliases = '') => ({
  ...draftPage({
    title,
    kind: 'Location',
    body:
      '**' +
      title +
      ': a road.** For Act I, levels ' +
      levels +
      '. Roll a d12 once a day.\n\n' +
      '| d12 | What | Kind |\n|---|---|---|\n' +
      entries.map((e, i) => '| ' + (i + 1) + ' | ' + e + ' | People |').join('\n') +
      entries
        .map(
          (e, i) =>
            '\n\n### ' +
            (i + 1) +
            '. ' +
            e +
            '\n> **SAY:** "You see ' +
            e +
            ". 'Stop,' it says.\"\n" +
            "- **What's going on:** it is " +
            e +
            '.\n' +
            '- **What to do:** wait (DC 11), or fight: *' +
            e +
            '* in the Combat tab.\n' +
            '- **Reward:** a coin from ' +
            e +
            '.',
        )
        .join(''),
  }),
  id,
  aliases,
});
const away = (): Campaign => {
  const c = campaign();
  return {
    ...c,
    sessions: [
      {
        ...c.sessions[0],
        title: 'Session 1: Arrival at Pell',
        plan: 'The book’s own plan.\n\n## Running this session\n### Scene 1: The dock\n**Where and why.** The quay.\n\n### Scene 2: The hut\n**Where and why.** That evening.',
      },
    ],
    memory: {
      ...memoryOf(c),
      roster,
      pages: [
        road(
          'coast',
          'THE COAST ROAD',
          '3 to 4',
          ['The chain', 'The bell', 'The cart'],
          'Pell road',
        ),
        road(
          'streets',
          "GREYTON'S STREETS",
          '3 to 5',
          ['The duel', 'The cat', 'The door'],
          'Greyton',
        ),
        road('north', 'THE NORTH ROAD', '7 to 9', ['The storm', 'The wolf', 'The star'], 'north'),
        {
          ...draftPage({
            title: 'KELL CROSSING (Village)',
            kind: 'Location',
            body: '- **Read-aloud:**\n> **SAY:** "A village built on ash."\n- **Key locations:** the old granary and the inn.',
          }),
          id: 'kell',
        },
      ],
    },
  };
};
test('a trip is read from one line: where, how far, and whose', () => {
  const read = (text: string) => {
    const { place, days, whose } = readTrip(text, roster);
    return [place, days ?? '', whose ?? ''].join('|');
  };
  assert.equal(read('the family estate, three days north'), 'the family estate|3|a');
  assert.equal(read("they go north to bram's family farm"), "Bram's family farm||b");
  assert.equal(
    read("they're going to visit Bram's mother, half a day away"),
    "Bram's mother|0.5|b",
  );
  assert.equal(read("let's go to Kell Crossing, a week away"), 'Kell Crossing|7|');
  assert.equal(read('old lighthouse'), 'the old lighthouse||');
  assert.equal(
    read('everyone heads for the old lighthouse (about 2 days)'),
    'the old lighthouse|2|',
  );
  assert.equal(read('they want to go home'), 'home||');
  assert.equal(read('Alma wants to see her sister'), 'her sister||');
  assert.equal(read('they travel 40 miles to Kell Crossing'), 'Kell Crossing|2|');
  assert.equal(read('a village 3 hours away'), 'a village|0|');
  assert.equal(read('they ride out to the farm two miles east of town'), 'the farm|0|');
  assert.equal(read('leave Pell'), '||');
  assert.equal(read(''), '||');
  // Marks that would break the scene's text are dropped.
  assert.equal(read('the **big** [house]'), 'the big house||');
});
test('the find box knows a trip from anything else', () => {
  assert.equal(tripIn('they head north to the old mill', roster)?.place, 'the old mill');
  assert.equal(tripIn('everyone heads for the old lighthouse, two days away')?.days, 2);
  assert.equal(tripIn('they head for Bram’s old lighthouse', roster)?.whose, 'b');
  assert.equal(tripIn('they leave for the coast')?.place, 'the coast');
  for (const other of [
    'they go to sleep',
    'mother sallow',
    'they bribe the guard',
    'go for his throat',
    'they leave for good',
    '',
  ])
    assert.equal(tripIn(other, roster), null, other);
});
test('a trip has something to say, something in the way, a check, a question and a way back', () => {
  const c = away(),
    [s] = c.sessions,
    d = makeTrip(c, s, readTrip('the family estate, three days north', roster), here, [], () => 0),
    page = scenePage(d.title, d.text);
  assert.equal(d.title, 'The road to the family estate');
  assert.equal(d.whose, 'a');
  // The road for their level, by the place they are in, and not the city's streets or the harder road north.
  assert.equal(d.used, 'coast:1');
  assert.equal(page.plain, false);
  assert.match(
    page.where,
    /^Three days later, in the evening, on the way to the family estate\. “The hut” waits/,
  );
  assert.deepEqual(
    page.says.map((x) => x.when),
    ['', 'The chain', 'When they get there'],
  );
  assert.equal(page.says[1].text, "You see The chain. 'Stop,' it says.");
  assert.equal(page.going, 'It is The chain.');
  const [stop, round, there, back] = page.groups[0].items;
  assert.equal(page.groups.length, 1);
  assert.equal(stop.label, 'Stop for the chain');
  assert.equal(stop.then, 'What they get: a coin from The chain.');
  assert.match(round.text, /DC 12/);
  assert.match(there.label, /^Get to the family estate/);
  assert.match(there.text, /Then ask Alma: “/);
  assert.match(back.text, /“The hut”/);
  assert.equal(page.notes[0].title, 'Ask Alma Example');
  assert.ok(page.bring && page.ends);
  // The table's own day follows: the scene says when it is.
  assert.deepEqual(sceneTime(page.where, here.now, 1), time(4, 'evening'));
});
test('a trip knows the wiki’s own page for the place', () => {
  const c = away(),
    [s] = c.sessions,
    d = makeTrip(c, s, readTrip('Kell Crossing, a day away'), { ...here, quiet: 'Bram Example' });
  assert.equal(placePage(c, 'Kell Crossing')?.id, 'kell');
  assert.equal(placePage(c, 'the family estate'), undefined);
  assert.match(d.text, /\*\*SAY \(when they get there\):\*\* "A village built on ash\."/);
  assert.match(d.text, /\*\*Kell Crossing\.\*\* Key locations: the old granary/);
  // Nobody's own place: the quietest player is asked.
  assert.match(d.text, /\*\*Ask Bram Example\.\*\*/);
});
test('a fight on the road opens from the trip', () => {
  const c = away(),
    m = memoryOf(c);
  m.playbook = {
    ...({
      encounters: [
        { id: 'f1', title: 'The chain', creatures: [], tactics: '', exit: '', scale: '' },
      ],
      briefs: [],
    } as unknown as NonNullable<typeof m.playbook>),
  };
  const d = makeTrip(
    { ...c, memory: m },
    c.sessions[0],
    { place: 'the mill', days: 1 },
    here,
    [],
    () => 0,
  );
  assert.equal(scenePage(d.title, d.text).groups[0].items[0].fight, 'f1');
});
test('each trip brings something new, and one can be swapped', () => {
  let c = away();
  const [s] = c.sessions,
    seen = new Set<string>();
  for (let i = 0; i < 3; i++) {
    const d = makeTrip(c, s, { place: 'the mill', days: 1 }, here);
    seen.add(d.used!);
    c = saveDetour(c, d);
  }
  assert.equal(seen.size, 3);
  assert.equal(detoursIn(c, s.id).length, 3);
  const [first] = detoursIn(c, s.id),
    other = otherTrouble(c, s, first, here);
  assert.notEqual(other.used, first.used);
  assert.equal(other.title, first.title);
  // Only what is in the way changes.
  const says = (text: string) => scenePage('x', text).says.map((x) => x.text);
  assert.equal(says(other.text)[0], says(first.text)[0]);
  assert.equal(says(other.text)[2], says(first.text)[2]);
  c = saveDetour(c, other);
  assert.equal(detoursIn(c, s.id).length, 3);
  assert.ok(validateCampaign(c));
  for (const d of detoursIn(c, s.id)) c = dropDetour(c, d.id);
  assert.equal(memoryOf(c).detours, undefined);
});
test('a campaign with no road pages has a trip all the same', () => {
  const c = campaign(),
    [s] = c.sessions,
    far = makeTrip(c, s, { place: 'the old mill', days: 2 }, here, [], () => 0.4),
    near = makeTrip(c, s, { place: 'the smithy' }, here, [], () => 0.4);
  assert.deepEqual(roadsOf(c), []);
  assert.match(far.used!, /^own:/);
  assert.ok(nearTroubles.some((t) => t.id === near.used));
  assert.equal(near.title, 'The smithy');
  assert.match(scenePage(near.title, near.text).where, /^Close by, on the way to the smithy\./);
});
test('what falls due while they are away is said', () => {
  const c = away(),
    [s] = c.sessions,
    owed = saveDue(
      setTime(c, time(1, 'evening'), s.id),
      { text: 'Pay the ferryman', day: 3 },
      s.id,
    );
  assert.equal(dueAway(owed, 3, here.now).length, 1);
  assert.equal(dueAway(owed, 1, here.now).length, 0);
  const d = makeTrip(owed, s, { place: 'the mill', days: 3 }, here);
  assert.match(d.text, /\*\*Due while they’re gone\.\*\* Pay the ferryman \(day 3\)\./);
  assert.match(
    d.text,
    /\*\*Bring it back\.\*\* A rider catches up with them.*Pay the ferryman, in 2 days\./,
  );
});
test('a trip stands after the scene they left, and leads back to the plan', () => {
  let c = away();
  const [s] = c.sessions,
    planned = scenePages(s),
    titles = (all: ScenePage[]) => all.map((p) => p.title);
  const a = makeTrip(c, s, { place: 'the mill', days: 1 }, here);
  c = saveDetour(c, a);
  const b = makeTrip(c, s, { place: 'the mill', days: 1 }, here, [a.title]);
  assert.equal(b.title, 'The road to the mill, again');
  c = saveDetour(c, { ...b, from: a.title });
  const all = withDetours(planned, detoursIn(c, s.id));
  assert.deepEqual(titles(all), ['The dock', a.title, b.title, 'The hut']);
  assert.deepEqual(all[1].here, []);
  assert.equal(all[1].trip, a.id);
  // Made before the first scene, it comes first; made in a plan with no scenes, the plan gets a name to come back to.
  assert.equal(withDetours(planned, [{ ...a, from: '' }])[0].title, a.title);
  const [whole] = scenePages(campaign().sessions[0]);
  assert.deepEqual(
    withDetours(
      [whole],
      [
        { ...a, from: '' },
        { ...b, from: WHOLE },
      ],
    ).map((p) => p.scene),
    [WHOLE, a.title, b.title],
  );
  assert.deepEqual(titles(withDetours(planned, [])), ['The dock', 'The hut']);
});
test('a trip never guesses a map from its name', () => {
  const c = away(),
    [s] = c.sessions,
    m = memoryOf(c),
    maps = [
      { id: 'm1', title: 'Kell Crossing', image: '', width: 1, height: 1, updated: '', pins: [] },
    ],
    d = makeTrip(c, s, { place: 'Kell Crossing', days: 1 }, here),
    with_ = { ...c, memory: { ...m, maps } };
  assert.equal(sceneMapFor(with_, s.id, 'Kell Crossing')?.id, 'm1');
  assert.equal(sceneMapFor(saveDetour(with_, d), s.id, d.title), undefined);
});
test('Claude can write a trip, and what it leaves out is filled in', () => {
  const c = away(),
    [s] = c.sessions,
    d = makeTrip(c, s, { place: 'the mill', days: 1, whose: 'a' }, here);
  assert.equal(
    tripPrompt(c, d, here),
    'Where they are going: the mill.\nHow far: a day.\nWhose place: Alma Example’s, a player’s character.\nThe scene waiting for them to come back: The hut.',
  );
  const reply = {
      title: 'The **ferry** that sings.',
      seen: '"A ferry hums on its rope."',
      truth: 'It is lonely.',
      doing: 'Sing back (DC 12 Performance).',
      reward: '',
      arrive: 'The mill turns with no wind. "Hello," it says.',
      ask: 'Who taught you to sing?',
      back: '',
    },
    made = tripFromClaude(c, s, d, here, reply),
    page = scenePage(made.title, made.text);
  assert.equal(made.ai, true);
  assert.equal(made.title, d.title);
  assert.deepEqual(page.says.map((x) => x.text).slice(1), [
    'A ferry hums on its rope.',
    'The mill turns with no wind. ‘Hello,’ it says.',
  ]);
  assert.equal(page.groups[0].items[0].label, 'Stop for the ferry that sings');
  assert.match(made.text, /\*\*Ask Alma Example\.\*\* “Who taught you to sing\?”/);
  assert.match(made.text, /\*\*Bring it back\.\*\* Let something here/);
  assert.match(made.text, /Claude wrote it for tonight/);
  // An answer with nothing in it still leaves a whole trip.
  const empty = Object.fromEntries(Object.keys(reply).map((k) => [k, ''])) as typeof reply,
    poor = scenePage('x', tripFromClaude(c, s, d, here, empty).text);
  assert.equal(poor.says.length, 3);
  assert.equal(poor.groups[0].items.length, 4);
});
test('every line a trip can be made of fits the page', () => {
  const lines = [
    ...setOff.far,
    ...setOff.near,
    ...arrivals.flatMap(([, all]) => all),
    ...[...roadTroubles, ...nearTroubles].map((t) => t.say),
  ];
  // Typed quotation marks inside a line would end the box to read aloud too soon.
  for (const line of lines) assert.ok(!line.includes('"') && !line.includes('\n'), line);
  const ids = [...roadTroubles, ...nearTroubles].map((t) => t.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const t of [...roadTroubles, ...nearTroubles]) assert.match(t.todo, /DC \d+/, t.id);
  for (const q of [...questions.theirs, ...questions.anyone]) assert.match(q, /\?$/);
  assert.equal(inSentence('Gammer Tansy'), 'Gammer Tansy');
  assert.equal(inSentence('The chain across the road'), 'the chain across the road');
  assert.equal(inSentence('Lights in the fog'), 'lights in the fog');
});

// Somebody nobody planned.
const talk =
  '### Rumours on the quay (d6)\n\nFive are true.\n\n1. The bell is a copy. (True.)\n2. "The *mill* moved." (False.)\n\n### Next\n\n1. Not a rumour.\n';
test('somebody made up has a name nobody here has, and a rumour from tonight', () => {
  const c = away(),
    m = memoryOf(c),
    s = { ...c.sessions[0], plan: c.sessions[0].plan + '\n\n' + talk };
  assert.deepEqual(rumours(s), ['The bell is a copy. (True.)', '"The *mill* moved." (False.)']);
  assert.deepEqual(rumours(c.sessions[0]), []);
  // Every first name but one and every surname but one belongs to somebody already.
  const crowd = {
      ...c,
      memory: {
        ...m,
        pages: [
          ...m.pages,
          ...firsts
            .slice(1)
            .map((n) => draftPage({ title: n.toUpperCase() + ' SMITH', kind: 'NPC', body: '' })),
          {
            ...draftPage({ title: 'A family', kind: 'Faction', body: '' }),
            aliases: lasts.slice(1).join(', '),
          },
        ],
      },
    },
    made = makePerson(crowd, s, 'the **barkeep**', () => 0.99);
  assert.equal(made.name, firsts[0] + ' ' + lasts[0]);
  assert.equal(made.who, 'The barkeep');
  assert.equal(made.heard, '"The *mill* moved." (False.)');
  assert.ok(made.look && made.voice && made.manner && made.wants && made.first);
  // Another try at one part changes that part alone, and never to what it was.
  for (const part of ['name', 'look', 'voice', 'wants', 'heard'] as const) {
    const next = again(c, s, { ...made, name: 'Zed Zed' }, part, () => 0.99),
      differ = (Object.keys(made) as (keyof typeof made)[]).filter(
        (k) => next[k] !== { ...made, name: 'Zed Zed' }[k],
      );
    assert.deepEqual(
      differ,
      {
        name: ['name'],
        look: ['look'],
        voice: ['voice', 'manner'],
        wants: ['wants', 'first'],
        heard: ['heard'],
      }[part],
    );
  }
});
test('they are saved to the wiki, and stand in the scene', () => {
  const c = away(),
    [s] = c.sessions,
    made = makePerson(c, s, 'the barkeep'),
    page = pageFor(s, made, 'The dock');
  let next = addPerson(c, page, s.id, 'Scene 1: The dock');
  assert.ok(validateCampaign(next));
  assert.deepEqual(personOn(page), made);
  assert.equal(page.kind + page.status + page.visibility, 'NPCUnresolvedDM only');
  const [dock, hut] = withGuests(scenePages(s), next, s.id);
  assert.equal(dock.here[0].name, made.name);
  assert.equal(dock.here[0].page, page.id);
  assert.match(dock.here[0].manner, /^The barkeep\. /);
  assert.equal(hut.here.length, 0);
  assert.equal(withGuests(scenePages(s), next, 'another')[0].here.length, 0);
  // What the DM writes on their page stays when a part is made up again, and what they change there is what shows.
  const wrote = (body: string) => ({
    ...next,
    memory: {
      ...memoryOf(next),
      pages: memoryOf(next).pages.map((p) => (p.id === page.id ? { ...p, body } : p)),
    },
  });
  next = wrote(
    page.body.replace(/- \*\*Look:\*\*.*/, '- **Look:** One boot.') + '\n\nOwes Bram money.',
  );
  assert.match(guestsOf(next, s.id)[0].page.body, /One boot/);
  assert.match(withGuests(scenePages(s), next, s.id)[0].here[0].manner, /One boot\./);
  next = changePerson(next, page.id, {
    ...personOn(guestsOf(next, s.id)[0].page),
    name: 'New Name',
  });
  const now = guestsOf(next, s.id)[0].page;
  assert.equal(now.title, 'New Name');
  assert.match(now.body, /One boot[\s\S]*Made up at the table: [\s\S]*Owes Bram money\./);
  assert.equal(now.body.match(/\*\*Look:\*\*/g)?.length, 1);
  // Out of the scene and the wiki, and nothing is left behind.
  next = dropPerson(next, page.id);
  assert.equal(memoryOf(next).guests, undefined);
  assert.equal(memoryOf(next).pages.length, memoryOf(c).pages.length);
  // In a plan with no scenes they are there whether or not a trip has given it a name.
  const demoed = campaign(),
    [whole] = demoed.sessions,
    put = addPerson(demoed, page, whole.id, '');
  assert.equal(withGuests(scenePages(whole), put, whole.id)[0].here[0].name, made.name);
  assert.equal(
    withGuests([{ ...scenePages(whole)[0], scene: WHOLE }], put, whole.id)[0].here[0].name,
    made.name,
  );
});
test('Claude can write them, but never as somebody else', () => {
  const c = away(),
    [s] = c.sessions,
    page = pageFor(s, { ...makePerson(c, s), name: 'Ada Vole' }, ''),
    now = addPerson(c, page, s.id, ''),
    reply = {
      name: 'Ada Vole',
      who: 'The ferry clerk.',
      look: 'One **glove**.',
      voice: 'Flat.',
      manner: '',
      wants: 'A nap.',
      first: '"We say no here."',
      heard: 'The bell is a copy. (True.)',
    },
    made = personFromClaude(now, page.id, personOn(page), reply);
  // Their own name is theirs to keep; anybody else's isn't.
  assert.equal(made.name, 'Ada Vole');
  assert.equal(
    personFromClaude(now, page.id, personOn(page), { ...reply, name: 'Alma Vole' }).name,
    'Ada Vole',
  );
  assert.equal(
    personFromClaude(now, page.id, personOn(page), { ...reply, name: 'Nan Tuck' }).name,
    'Nan Tuck',
  );
  assert.equal(made.who, 'The ferry clerk');
  assert.equal(made.look, 'One glove.');
  assert.equal(made.first, 'We say no here.');
  assert.equal(made.manner, personOn(page).manner);
  assert.equal(
    personFromClaude(now, page.id, { ...personOn(page), who: 'The cook' }, reply).who,
    'The cook',
  );
  assert.match(personPrompt({ ...made, who: '' }), /hasn’t said who/);
  assert.match(personPrompt(made), /The ferry clerk\./);
  assert.ok(namesTaken(now).includes('Alma Example'));
  assert.match(
    memoryOf(changePerson(now, page.id, made, true)).pages.at(-1)!.body,
    /Made up at the table with Claude: /,
  );
});
test('the find box knows when somebody is asked after', () => {
  for (const [typed, who] of [
    ['barkeep', 'the barkeep'],
    ["what's the barkeep's name?", 'the barkeep'],
    ['the guard captain', 'the guard captain'],
    ['make up a sailor', 'the sailor'],
    ['the guard at the north gate', 'the guard at the north gate'],
    ['new npc', ''],
    ['somebody', ''],
    ['they bribe the guard', null],
    ['mother sallow', null],
    ['the old lighthouse', null],
    ['', null],
  ] as const)
    assert.equal(whoIn(typed), who, typed);
});
test('no two lines of a made-up person can break their page', () => {
  for (const list of [firsts, lasts, looks, voices, manners])
    assert.equal(new Set(list).size, list.length);
  for (const line of [...looks, ...voices, ...manners, ...wants.flat()])
    assert.ok(!/["\n*]/.test(line) && /[.?!]$/.test(line), line);
  // Nobody has a name that is also somebody's first name.
  assert.deepEqual(
    firsts.filter((n) => lasts.includes(n)),
    [],
  );
});

if (skipped) console.log(skipped + ' checks left out (ONLY=' + process.env.ONLY + ').');
console.log(
  failures
    ? failures + ' failed'
    : skipped
      ? 'The checks that ran passed.'
      : 'All game night checks passed.',
);
process.exit(failures ? 1 : 0);
