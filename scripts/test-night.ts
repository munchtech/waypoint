// Checks of what runs a game night: the campaign's days and what falls due. Run
// `node .sites-runtime/night-tests/test-night.mjs` after build-desktop; ONLY=<words> runs the checks whose name has them.
import assert from 'node:assert/strict';
import { bookOrder, startPage } from '../lib/book-order';
import { demo, uid, validateCampaign, type Campaign } from '../lib/campaign';
import { composePlayerHandout } from '../lib/campaign-search';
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
  for (const text of ['they owe her a fish', 'after the war', 'the days are long', ''])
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

if (skipped) console.log(skipped + ' checks left out (ONLY=' + process.env.ONLY + ').');
console.log(
  failures
    ? failures + ' failed'
    : skipped
      ? 'The checks that ran passed.'
      : 'All game night checks passed.',
);
process.exit(failures ? 1 : 0);
