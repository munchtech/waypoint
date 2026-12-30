// Checks of the night's write-up (lib/write-up): the lines a night left, the recap the players get from them, what waits
// for the next session and what it opens with. Run `node .sites-runtime/write-up-tests/test-write-up.mjs` after
// build-desktop.
import assert from 'node:assert/strict';
import { campaignProblem, demo, type Campaign, type Event, type Session } from '../lib/campaign';
import { fightsLeft, recordFight } from '../lib/fought';
import { sessionStart, setTime, timeName } from '../lib/game-days';
import { keptFor, keptOf, keptPages } from '../lib/kept-plays';
import { draftPage, emptyMemory, memoryOf, type Memory } from '../lib/memory';
import { fightKey } from '../lib/opened-plays';
import { applyChanges, type Play } from '../lib/playbook';
import { siteHtml, sendRecap, sentRecaps, takeRecapDown } from '../lib/player-site';
import { carryOver, lastWeLeftOff, nightOf, ownRecap } from '../lib/recap';
import { newStamp, putBack, recordPlay, stampOf, takeBack } from '../lib/record-play';
import { scenePages } from '../lib/scene-page';
import {
  byScene,
  closeNight,
  dateIn,
  headings,
  keepLeft,
  leftOver,
  mayHaveDone,
  nightLines,
  playersRecap,
  recapOf,
  scenesPlayed,
  sceneTitle,
  taleContext,
  tellIt,
  toPlayers,
  wholeNight,
  writeRecap,
} from '../lib/write-up';

let failures = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    console.log('ok   ' + name);
  } catch (e) {
    failures++;
    console.log('FAIL ' + name + '\n     ' + (e instanceof Error ? e.stack : String(e)));
  }
}
const plan = `# Session 1

## Running this session

### Scene 1: The old dock

**Where and why.** The ferry lands at dusk.

**If they…**
- **Help unload:** the crates hum.
- **Ask about the lamp:** it was Osk's.

### Scene 2: The counting house

**Where and why.** Lamps, and nobody at the desk.

**If they…**
- **Pick the lock:** Thieves' Tools DC 13.

### Scene 3: The bridge (optional)

**Where and why.** Fog.

### Scene 4: Night on the shore

**Where and why.** Singing.
`,
  dock = 'Scene 1: The old dock',
  house = 'Scene 2: The counting house',
  bridge = 'Scene 3: The bridge (optional)',
  shore = 'Scene 4: Night on the shore',
  start = Date.parse('2026-12-29T19:00:00Z'),
  at = (minutes: number) => new Date(start + minutes * 60000).toISOString(),
  visit = (scene: string, minutes: number) => ({ scene, at: start + minutes * 60000 }),
  card = (id: string, title: string, scene: string, more: Partial<Play> = {}): Play =>
    ({
      ...demo.sessions[0].branches[0],
      id,
      title,
      scene,
      critical: false,
      trigger: undefined,
      effects: undefined,
      ...more,
    }) as Play,
  line = (id: string, minutes: number, text: string, more: Partial<Event> = {}): Event => ({
    id,
    sessionId: 's1',
    text,
    style: 'Roleplay',
    enjoyment: 'Neutral',
    date: at(minutes),
    ...more,
  }),
  mark = (id: string, kind: string, minutes: number, text: string) =>
    ({ id, sessionId: 's1', kind, text, created: at(minutes) }) as NonNullable<
      Memory['markers']
    >[number];
const cards = [
  card('help', 'They help unload', dock, {
    effects: [{ flag: 'trust', add: 1 }],
  } as Partial<Play>),
  card('raid', 'They hold the shore', shore, { response: 'Run enc:e-raid.' }),
];
function campaign(change: Partial<Memory> = {}, events: Event[] = []) {
  const s: Session = {
      ...demo.sessions[0],
      id: 's1',
      title: 'Session 1: The ferry',
      plan,
      branches: cards,
      done: false,
      debrief: undefined,
    },
    next: Session = {
      ...s,
      id: 's2',
      title: 'Session 2: The pass',
      plan: plan.replace('Scene 1: The old dock', 'Scene 1: The high road'),
      branches: [],
    },
    c = {
      ...demo,
      sessions: [s, next],
      events,
      memory: {
        ...emptyMemory(),
        playbook: {
          id: 'pb',
          title: 'Test',
          version: '1',
          flags: [{ id: 'trust', label: 'Trust', group: '', initial: 0, max: 6 }],
          state: { trust: 0 },
          log: [],
          anytime: [],
          encounters: [
            {
              id: 'e-raid',
              title: 'The raid',
              sessionId: 's1',
              creatures: [{ name: 'Osk', base: 'Tough', cr: '1', count: 1 }],
              tactics: '',
              exit: '',
              scale: '',
            },
            {
              id: 'e-dogs',
              title: 'Dogs on the quay',
              sessionId: 's1',
              creatures: [{ name: 'Osk', base: 'Tough', cr: '1', count: 1 }],
              tactics: '',
              exit: '',
              scale: '',
            },
          ],
          statblocks: [],
          briefs: [],
          endings: [],
        },
        ...change,
      },
    } as unknown as Campaign;
  return { c, s, next };
}
const visits = [visit(dock, 0), visit(house, 40), visit(dock, 41), visit(house, 60)];

test('a night’s lines are in order, under the scene each was in', () => {
  const page = {
      ...draftPage({ title: 'Osk Varn', kind: 'NPC', body: '- **Role:** The eel seller' }),
      id: 'osk',
    },
    { c, s } = campaign(
      {
        pages: [page],
        guests: [{ id: 'osk', sessionId: 's1', scene: house, date: at(61) }],
        markers: [
          mark('m1', 'Follow up', 62, 'Who lit the lamp?'),
          mark('m2', 'Loved this', 63, ''),
          { ...mark('m3', 'Promise', 64, 'Not this night'), sessionId: 's2' },
        ],
      },
      [
        line('late', 70, 'They wait (The old dock).'),
        line('card', 65, 'They help unload.', { branchId: 'help' }),
        line('typed', 5, 'Kessa counts the crates.'),
      ],
    ),
    lines = nightLines(c, s, visits);
  assert.deepEqual(
    lines.map((l) => [l.id, l.scene, l.kind, l.tell]),
    [
      ['typed', dock, '', true],
      ['osk', house, 'New', true],
      ['m1', house, 'Follow up', false],
      ['m2', house, 'Loved this', false],
      // A card is in its own scene, and a line that names its scene in brackets is in that one.
      ['card', dock, '', true],
      ['late', dock, '', true],
    ],
  );
  assert.equal(lines[1].text, 'Osk Varn, the eel seller');
  assert.equal(lines[3].words, false);
  // With nowhere known, they are the night's.
  assert.deepEqual(
    [...new Set(nightLines(campaign({}, [line('a', 1, 'One.')]).c, s, []).map((l) => l.scene))],
    [''],
  );
  assert.deepEqual(
    byScene(lines, [house, dock], plan).map((g) => [sceneTitle(g.scene), g.lines.length]),
    [
      ['The counting house', 3],
      ['The old dock', 3],
    ],
  );
});

test('the scenes played are the ones the table stayed in', () => {
  const been = scenesPlayed([dock, house, bridge, shore], house, visits);
  assert.deepEqual(been, [dock, house]);
  assert.deepEqual(scenesPlayed([dock], '', []), []);
});

test('a scene passed before Waypoint kept count is one they played', () => {
  const scenes = [dock, house, bridge, shore],
    { c, s } = campaign({}, [
      line('card', 10, 'They help unload.', { branchId: 'help' }),
      line('typed', 30, 'Kessa counts the crates.'),
    ]),
    // All that is known is where they stopped.
    been = wholeNight(c, s, scenes, house, []);
  assert.deepEqual(scenesPlayed(scenes, house, been), [dock, house]);
  assert.deepEqual(
    nightLines(c, s, been).map((l) => [l.id, l.scene]),
    [
      ['card', dock],
      ['typed', house],
    ],
  );
  assert.deepEqual(
    leftOver(c, s, [], [dock, house]).scenes.map((g) => [g.scene, g.keep]),
    [[shore, true]],
  );
  // A line added to either goes at the end of it.
  for (const [scene, after] of [
    [dock, 'card'],
    [house, 'typed'],
  ]) {
    const more = [...c.events, line('added', 0, 'And so.', { date: dateIn(c, s, been, scene) })],
      own = nightLines({ ...c, events: more }, s, been).filter((l) => l.scene === scene);
    assert.deepEqual(
      own.map((l) => l.id),
      [after, 'added'],
    );
  }
  // Opened in the middle of the game: what came before it, then what it saw.
  const later = wholeNight(c, s, scenes, shore, [visit(house, 20), visit(shore, 90)]);
  assert.deepEqual(
    later.map((v) => v.scene),
    [dock, house, shore],
  );
  assert(later[0].at < Date.parse(at(10)) && later[1].at === start + 20 * 60000);
  assert.deepEqual(scenesPlayed(scenes, shore, later), [dock, house, shore]);
  // Counted from the start, or not begun, it is as it was.
  assert.deepEqual(wholeNight(c, s, scenes, house, visits), visits);
  assert.deepEqual(wholeNight(c, s, scenes, '', []), []);
});

test('what the party did is said to the players as “you”', () => {
  for (const [said, heard, own] of [
    ['They charm her.', 'You charm her.', true],
    ['They give the children their names back.', 'You give the children their names back.', true],
    ['They keep their word.', 'You keep your word.', true],
    ['They ask the guards what they want.', 'You ask the guards what they want.', true],
    ['The ferryman lets them through.', 'The ferryman lets you through.', true],
    ['Side dungeon: They find the stair.', 'You find the stair.', true],
    ['Treasure: a brass key.', 'You find a brass key.', true],
    ['They win the race (Claim clock 3).', 'You win the race.', true],
    ['Kessa bows. They laugh.', 'Kessa bows. You laugh.', false],
    // In the DM's own words, "them" after somebody else was named may be those.
    ['Two riders pass. Kessa follows them.', 'Two riders pass. Kessa follows them.', false],
  ] as const)
    assert.equal(toPlayers(said, own), heard);
});

const night = () =>
  campaign(
    {
      markers: [
        mark('vow', 'Promise', 20, 'Bring Osk his lamp'),
        mark('q', 'Follow up', 21, 'Who lit it?'),
      ],
      rewards: [],
      ledger: [
        {
          id: 'l1',
          sessionId: 's1',
          character: 'Kessa',
          what: 'the smell of rain',
          kind: 'Toll',
          weight: 'Heavy',
          bell: '',
          date: at(66),
        },
      ] as unknown as Memory['ledger'],
      bargains: [
        {
          id: 'b1',
          sessionId: 's1',
          with: 'The Reeve',
          terms: 'one favour',
          status: 'Open',
          date: at(67),
        },
        {
          id: 'b2',
          sessionId: 's1',
          with: 'The Reeve',
          terms: 'paid already',
          status: 'Kept',
          date: at(67),
        },
      ] as unknown as Memory['bargains'],
    },
    [
      line('one', 5, 'They help unload.', { branchId: 'help' }),
      line('two', 6, 'They learned: the crates are empty.'),
      line('three', 65, 'They pick the lock (The counting house).'),
    ],
  );

test('the recap is made from the ticked lines, and only those', () => {
  const { c, s } = night(),
    whole = playersRecap(c, s, visits);
  assert.equal(
    whole,
    [
      'Session 1: The ferry',
      'The old dock: you help unload.',
      'The counting house: you pick the lock.',
      'You learned\n- The crates are empty',
      'What it cost you\n- Kessa: the smell of rain',
      'You still owe\n- Bring Osk his lamp\n- The Reeve: one favour',
    ].join('\n\n'),
  );
  assert.doesNotMatch(whole, /Who lit it/);
  const less = tellIt(tellIt(c, 's1', 'two', false), 's1', 'vow', false);
  assert.doesNotMatch(playersRecap(less, s, visits), /You learned|his lamp/);
  assert.match(playersRecap(tellIt(c, 's1', 'q', true), s, visits), /Who lit it\?/);
  const headed = {
    ...s,
    debrief: { remember: '', openQuestions: '', nextFocus: '', headed: 'Up the pass' },
  };
  assert.match(playersRecap(c, headed, visits), /\n\nNext time: Up the pass\.$/);
  // Nothing to tell, no recap.
  assert.equal(playersRecap(campaign().c, s, visits), '');
});

test('the DM’s own recap stays, and says when the list has changed since', () => {
  const { c, s } = night(),
    made = recapOf(c, s, visits);
  assert.deepEqual([made.written, made.stale, made.text === made.made], [false, false, true]);
  const own = writeRecap(c, s, visits, 'We did it.');
  assert.deepEqual(
    [recapOf(own, s, visits).text, recapOf(own, s, visits).stale],
    ['We did it.', false],
  );
  const after = recapOf(tellIt(own, 's1', 'one', false), s, visits);
  assert.deepEqual([after.text, after.stale], ['We did it.', true]);
  // Claude's comes from the list as it was when it was asked.
  const late = writeRecap(tellIt(c, 's1', 'one', false), s, visits, 'You did it.', made.made);
  assert.equal(recapOf(late, s, visits).stale, true);
  const back = writeRecap(own, s, visits, null);
  assert.equal(recapOf(back, s, visits).written, false);
  assert.equal(campaignProblem(JSON.parse(JSON.stringify(own))), null);
});

test('Claude is told nothing the players don’t know', () => {
  const { c } = night(),
    told = taleContext({
      ...c,
      memory: {
        ...memoryOf(c),
        roster: [
          { id: 'r', name: 'Kessa Vole', player: 'A Player', level: 3, notes: 'Heir to the Reeve' },
        ],
      },
    } as Campaign);
  assert.deepEqual(Object.keys(told.campaign).sort(), [
    'boundaries',
    'name',
    'playerCharacters',
    'tone',
  ]);
  assert.deepEqual(told.campaign.playerCharacters, [{ name: 'Kessa Vole', level: 3 }]);
  assert.doesNotMatch(JSON.stringify(told), /Heir|A Player|counting house/);
});

test('a line added afterwards goes at the end of its scene', () => {
  const { c, s } = night(),
    when = dateIn(c, s, visits, dock);
  // Between the dock's last line and the next scene's first.
  assert(Date.parse(when) > start + 6 * 60000 && Date.parse(when) < start + 65 * 60000);
  const more = { ...c, events: [...c.events, line('added', 0, 'They sit down.', { date: when })] };
  assert.equal(nightLines(more, s, visits).find((l) => l.id === 'added')!.scene, dock);
  // A scene with no lines yet: just after the table got there.
  assert.equal(
    dateIn(campaign().c, s, visits, house),
    new Date(start + 60 * 60000 + 1).toISOString(),
  );
  // Too long for a scene's name, a heading isn't one: a save would refuse it.
  assert.deepEqual(
    scenePages({
      plan: '## Running this session\n\n### Scene 1: ' + 'x'.repeat(400),
      branches: [],
    }).map((p) => p.scene),
    [''],
  );
  // Nowhere known: now.
  assert.equal(dateIn(c, s, [], '', 1000), new Date(1000).toISOString());
});

test('a scene with nothing written down offers what the plan had them do', () => {
  const { s } = campaign(),
    page = scenePages(s).find((p) => p.scene === dock)!;
  assert.deepEqual(
    mayHaveDone(page, cards).map((m) => [m.label, m.text]),
    [
      ['Help unload', 'They help unload (The old dock).'],
      ['Ask about the lamp', 'They ask about the lamp (The old dock).'],
    ],
  );
});

test('where they may be headed: the scene they were coming to, then the next session', () => {
  const { c, s } = campaign();
  assert.deepEqual(headings(c, s, [dock, house]), ['Night on the shore', 'The pass']);
  assert.deepEqual(headings(c, s, [dock, house, bridge, shore]), ['The pass']);
  assert.deepEqual(headings({ ...c, sessions: [s] }, s, []), []);
});

test('scenes nobody reached wait for the next session, unless the plan could do without them', () => {
  const { c, s, next } = night(),
    { scenes } = leftOver(c, s, [], [dock, house]);
  assert.deepEqual(
    scenes.map((g) => [g.scene, g.keep]),
    [[shore, true]],
  );
  // The DM's word stands.
  const dropped = keepLeft(c, s, scenes[0], false);
  assert.equal(leftOver(dropped, s, [], [dock, house]).scenes[0].keep, false);
  assert.deepEqual(keptOf(closeNight(dropped, s, [], [dock, house])), []);
  assert.equal(
    leftOver(keepLeft(dropped, s, scenes[0], true), s, [], [dock, house]).scenes[0].keep,
    true,
  );
  // A night nobody played keeps nothing by itself.
  assert(leftOver(c, s, [], []).scenes.every((g) => !g.keep));

  const closed = closeNight(c, s, [], [dock, house]),
    done = closed.sessions[0];
  assert.equal(done.done, true);
  assert.deepEqual(nightOf(closed, 's1').scenes, [dock, house]);
  assert.equal(campaignProblem(JSON.parse(JSON.stringify(closed))), null);
  // It is a page of the next night.
  const pass = { ...next, plan: '## Running this session\n\n### Scene 1: The high road\n\nWind.' },
    to = (c: Campaign, ...later: Session[]) => ({ ...c, sessions: [c.sessions[0], ...later] }),
    after = to(closed, pass),
    waiting = keptFor(after, pass);
  assert.deepEqual(
    waiting.map((g) => [g.scene, g.whole, g.waits, g.plays.map((p) => p.id)]),
    [[shore, true, undefined, ['raid']]],
  );
  assert.deepEqual(
    keptPages(waiting).map((p) => [p.scene, p.kept]),
    [[shore, 's1']],
  );
  // Opened again and played after all, it no longer waits.
  const again = { ...closed, sessions: [{ ...done, done: false }, closed.sessions[1]] };
  assert.deepEqual(keptOf(closeNight(again, again.sessions[0], [], [dock, house, shore])), []);
  // Closed, it says what was kept; played later, it has had its turn.
  assert.equal(leftOver(closed, done, [], [dock, house]).scenes[0].keep, true);
  const from = (c: Campaign, id: string) => keptOf(c).filter((k) => k.from === id);
  assert.deepEqual(from(closeNight(after, pass, [], [shore]), 's1'), []);

  // A night with a scene of that name plays its own, and the kept one waits for one that hasn't.
  const [held] = keptFor(closed, next);
  assert.deepEqual([held.scene, held.waits], [shore, true]);
  assert.deepEqual(keptPages([held]), []);
  assert.deepEqual(from(closeNight(closed, next, [], [shore]), 's1'), from(closed, 's1'));
  // Two of one name come up one at a time.
  const third = { ...pass, id: 's3', title: 'Session 3: Home' },
    two = closeNight(to(closed, next, third), next, [], [house]);
  assert.deepEqual(
    keptFor(two, third).map((g) => [g.from.id, g.scene, !!g.waits]),
    [
      ['s1', shore, false],
      ['s2', 'Scene 1: The high road', true],
      ['s2', shore, true],
    ],
  );
  const played = closeNight(two, third, [], [shore]);
  assert.deepEqual([from(played, 's1').length, from(played, 's2').length], [0, 2]);
});

test('the next night goes on from the day the first one ended', () => {
  const { c, s, next } = campaign(),
    ended = (c: Campaign, session: Session, played: string[]) =>
      memoryOf(closeNight(c, session, [], played)).days;
  // The ferry lands at dusk.
  const days = ended(c, s, [dock, house])!;
  assert.equal(timeName(days), 'day 1, evening');
  assert.equal(campaignProblem(closeNight(c, s, [], [dock, house])), null);
  assert.equal(sessionStart(days, 's2'), 1);
  // Not guessed for a night nobody played or a later one, and never over the DM's own.
  assert.equal(ended(c, s, []), undefined);
  assert.equal(ended(c, next, [house]), undefined);
  const set = setTime(c, { day: 4, part: 'night' }, 's1');
  assert.deepEqual(ended(set, s, [dock]), memoryOf(set).days);
});

test('a fight goes in the record once, and a card that leads to it stands for both', () => {
  const { c, s } = campaign(),
    [raid, dogs] = memoryOf(c).playbook!.encounters,
    once = recordFight(c, 's1', raid, newStamp());
  assert.equal(once.events.at(-1)!.text, 'They fought: The raid.');
  assert.equal(recordFight(once, 's1', raid, newStamp()), once);
  // The one opened and not recorded is asked about.
  const opened = [fightKey(raid.id), fightKey(dogs.id)];
  assert.deepEqual(
    fightsLeft(once, s, opened).map((f) => f.id),
    ['e-dogs'],
  );
  const both = recordPlay(once, s.branches[1], 's1', newStamp());
  assert.deepEqual(
    nightLines(both, s, []).map((l) => l.text),
    ['They hold the shore.'],
  );
  assert.deepEqual(lastWeLeftOff(both, 's1').happened, ['They hold the shore.']);
});

test('a line taken off takes back a fact put right because of it, and brings it back', () => {
  const { c, s } = campaign(),
    on = recordPlay(c, s.branches[0], 's1', newStamp()),
    e = on.events[0],
    pb = memoryOf(on).playbook!,
    // Set by hand in the clash dialog, dated as the line is.
    set = {
      ...on,
      memory: {
        ...memoryOf(on),
        playbook: applyChanges(pb, [{ flag: 'trust', from: 1, to: 3 }], {
          sessionId: 's1',
          title: e.text,
          at: e.date,
        }),
      },
    },
    trust = (x: Campaign) => memoryOf(x).playbook!.state.trust,
    stamp = stampOf(set, e),
    off = takeBack(set, stamp).campaign;
  assert.deepEqual([trust(set), trust(off)], [3, 0]);
  assert.equal(trust(putBack(off, set, stamp)), 3);
  assert.deepEqual(putBack(off, set, stamp).memory, set.memory);
});

test('a line taken off and put back leaves the world as it was', () => {
  const { c, s } = campaign(),
    on = recordPlay(c, s.branches[0], 's1', newStamp()),
    stamp = stampOf(on, on.events[0]),
    off = takeBack(on, stamp).campaign;
  assert.deepEqual(
    [memoryOf(on).playbook!.state.trust, memoryOf(off).playbook!.state.trust],
    [1, 0],
  );
  const back = putBack(off, on, stamp);
  assert.equal(memoryOf(back).playbook!.state.trust, 1);
  assert.deepEqual(back.events, on.events);
  // Pressed twice, it is there once.
  assert.equal(putBack(back, on, stamp).events.length, 1);
});

test('the next session opens on the DM’s recap, and keeps what the players don’t know', () => {
  const { c, s } = night();
  assert.equal(ownRecap(c, 's1'), null);
  const told = writeRecap(
    c,
    s,
    visits,
    'Session 1: The ferry\n\nYou came in on the tide.\n\nThe crates were empty.\n\nYou still owe\n- Bring Osk his lamp\n- One favour\n\nNext time: Up the pass.',
  );
  assert.deepEqual(
    { ...ownRecap(told, 's1'), text: '' },
    {
      text: '',
      said: ['You came in on the tide.', 'The crates were empty.'],
      lists: [{ title: 'You still owe', items: ['Bring Osk his lamp', 'One favour'] }],
    },
  );
  assert.deepEqual(ownRecap(writeRecap(c, s, visits, 'You came in on the tide.'), 's1')!.said, [
    'You came in on the tide.',
  ]);
  // The session's name is a heading, whatever it ends with.
  const asked = { ...c, sessions: [{ ...s, title: 'Who rang it?' }, c.sessions[1]] };
  assert.deepEqual(
    ownRecap(writeRecap(asked, s, visits, 'Session 1 · Who rang it?\n\nYou did.'), 's1')!.said,
    ['You did.'],
  );

  const closed = closeNight(
      {
        ...tellIt(c, 's1', 'two', false),
        sessions: [
          {
            ...s,
            debrief: {
              remember: 'The lock',
              openQuestions: '',
              nextFocus: '',
              headed: 'Up the pass',
            },
          },
          c.sessions[1],
        ],
      },
      {
        ...s,
        debrief: { remember: 'The lock', openQuestions: '', nextFocus: '', headed: 'Up the pass' },
      },
      [],
      [dock, house],
    ),
    { notes, followUps } = carryOver(closed, 's1');
  assert.deepEqual(notes, [
    ['They’re headed for', 'Up the pass'],
    ['You stopped in', house],
    ['What worked', 'The lock'],
    ['Your players don’t know', 'They learned: the crates are empty.'],
  ]);
  assert.deepEqual(followUps, ['Who lit it?']);
  assert(!lastWeLeftOff(closed, 's1').happened.some((t) => /crates/.test(t)));
});

test('the player site tells the story so far, newest first, and takes a recap down', () => {
  const { c } = night(),
    one = sendRecap(
      c,
      's1',
      'Session 1: The ferry\n\nYou came in <b>late</b>.\n\nYou still owe\n- Bring Osk his lamp',
    ),
    two = sendRecap(one, 's2', 'Session 2: The pass\n\nSnow.'),
    page = siteHtml(two);
  assert.deepEqual(
    sentRecaps(two).map((r) => r.title),
    ['Session 2: The pass', 'Session 1: The ferry'],
  );
  assert(page.indexOf('Snow.') < page.indexOf('You came in'));
  assert.match(page, /You came in &lt;b&gt;late&lt;\/b&gt;\./);
  assert.match(page, /<li>Bring Osk his lamp<\/li>/);
  assert.doesNotMatch(page, /Who lit it/);
  assert.equal(campaignProblem(JSON.parse(JSON.stringify(two))), null);
  // Sent again, it takes the place of the one before.
  assert.equal(sentRecaps(sendRecap(two, 's2', 'Session 2\n\nIce.')).length, 2);
  assert.doesNotMatch(siteHtml(takeRecapDown(two, 's2')), /Snow\./);
  assert.doesNotMatch(siteHtml(c), /The story so far/);
  // One with no heading of its own goes under the session's name, and all of it is there.
  const long = 'You came in on the tide, and nobody met you. '.repeat(12).trim(),
    [plain] = sentRecaps(sendRecap(c, 's1', long));
  assert.deepEqual([plain.title, plain.body], ['Session 1: The ferry', long]);
  const [listed] = sentRecaps(
    sendRecap(c, 's1', 'The night in short\n- You came in.\n- You slept.'),
  );
  assert.deepEqual(
    [listed.title, listed.body],
    ['The night in short', '- You came in.\n- You slept.'],
  );
});

if (failures) {
  console.log('\n' + failures + ' failed.');
  process.exitCode = 1;
} else console.log('\nThe write-up checks passed.');
