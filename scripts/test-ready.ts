// Checks of "Are we ready?" (lib/ready): which scenes have no map, who has no stat block or picture, and putting each
// right. Run `node .sites-runtime/ready-tests/test-ready.mjs` after build-desktop.
import assert from 'node:assert/strict';
import { campaignProblem, demo, type Campaign, type Session } from '../lib/campaign';
import { pageCreatures, statLine } from '../lib/combat';
import { draftPage, emptyMemory, memoryOf, type Memory } from '../lib/memory';
import {
  giveStats,
  libraryNames,
  neededAgain,
  notNeeded,
  readyFor,
  takeStats,
  withoutMap,
} from '../lib/ready';
import { linkSceneMap } from '../lib/scene-maps';
import { scenePages } from '../lib/scene-page';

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

**Mara Pell** (dockmaster, Commoner). *Voice:* Low. *Wants:* The boat gone. *First words:* "You are late."

**Then Osk** he follows them. *Voice:* Slow. *First words:* "Wait."

### Scene 2: The counting house

**Where and why.** Lamps, and nobody at the desk.

**The courier** out of breath. *Voice:* Quick. *First words:* "Is this the place?"

**If they…**
- **Carry the old lamp:** it hums. *Lines:* "Mind your feet."
- **Look for the ledger:** Investigation DC 13.

### Scene 3: Night on the Old Shore

**Where and why.** Fog.

**Hobb, once he can talk** a slow man. *Voice:* Slow. *First words:* "Thank you."
`;
const block = (id: string, name: string) => ({ id, name, cr: '1', base: 'Tough', body: 'AC 14' }),
  page = (id: string, title: string, body: string) => ({
    ...draftPage({ title, kind: 'NPC' as const, body }),
    id,
  }),
  map = (id: string, title: string) => ({
    id,
    title,
    image: 'data:image/webp;base64,AAAA',
    width: 4,
    height: 4,
    pins: [],
    updated: '',
  }),
  art = (id: string, name: string) => ({
    id,
    name,
    image: 'data:image/webp;base64,AAAA',
    updated: '',
  });
function campaign(change: Partial<Memory> = {}): { c: Campaign; s: Session } {
  const s = { ...demo.sessions[0], id: 's1', title: 'Session 1: The dock', plan, branches: [] },
    c = {
      ...demo,
      sessions: [s],
      events: [],
      memory: {
        ...emptyMemory(),
        pages: [
          page('p-mara', 'Mara Pell', 'Runs the dock.\n\n**Stat block:** Commoner.'),
          page('p-osk', 'Osk Varn', 'A follower.'),
        ],
        playbook: {
          id: 'pb',
          title: 'Test',
          version: '1',
          flags: [],
          state: {},
          log: [],
          anytime: [],
          briefs: [],
          endings: [],
          statblocks: [block('sb-watch', 'Watchman'), block('sb-hound', 'Fog Hound')],
          encounters: [
            {
              id: 'e1',
              sessionId: 's1',
              title: 'The watch at the dock',
              creatures: [
                { name: 'Watchman', count: 3, statblock: 'sb-watch', base: 'Tough', cr: '1' },
                { name: 'Osk Varn', count: 1, statblock: 'sb-watch', base: 'Tough', cr: '1' },
                { name: 'Dock thief', count: 2, base: 'Bandit', cr: '1/8' },
              ],
              tactics: '',
              exit: '',
              scale: '',
            },
            {
              id: 'e2',
              sessionId: 's1',
              title: 'The thing in the fog',
              creatures: [
                { name: 'Fog Hound', count: 1, statblock: 'sb-hound', base: 'Wolf', cr: '1' },
                { name: 'Lamp wight', count: 1, base: 'Lantern Wight', cr: '2' },
              ],
              tactics: '',
              exit: '',
              scale: '',
            },
          ],
        },
        ...change,
      } as unknown as Memory,
    } as Campaign;
  return { c, s };
}
const names = (list: { name: string }[]) => list.map((x) => x.name);

test('the people of a scene are people, by their names', () => {
  const { s } = campaign(),
    here = scenePages(s, []).map((p) => names(p.here));
  assert.deepEqual(here, [['Mara Pell', 'Osk'], ['The courier'], ['Hobb']]);
  assert.match(scenePages(s, [])[2].here[0].about, /^Once he can talk\. a slow man/i);
});
test('a stat block line is read however it is written', () => {
  const first = (body: string) => statLine(body)[0]?.name;
  assert.equal(first('**Stat block:** Watchman.'), 'Watchman');
  assert.equal(first('**Stat block:** Commoner'), 'Commoner');
  assert.equal(first('**Stat block:** Fog Hound until calmed; Commoner after.'), 'Fog Hound');
  assert.equal(first('**2024 stat block:** Druid (CR 2), with reeds.'), 'Druid');
  assert.equal(first('**Stat block:** No stats: a child of six.'), undefined);
});
test('scenes with no map, and one that needs none', () => {
  const { c, s } = campaign({ maps: [map('m1', 'The Old Dock'), map('m2', 'Cellar')] as never }),
    maps = readyFor(c, s).maps;
  assert.deepEqual(
    maps.map((x) => [x.map?.id, x.guessed, x.needed]),
    [
      ['m1', true, true],
      [undefined, true, true],
      // The Old Shore isn't the old dock.
      [undefined, true, true],
    ],
  );
  assert.equal(withoutMap(maps).length, 2);
  const picked = linkSceneMap(
      linkSceneMap(c, 's1', 'Scene 2: The counting house', 'm2'),
      's1',
      'Scene 3: Night on the Old Shore',
      '',
    ),
    after = readyFor(picked, s).maps;
  assert.equal(withoutMap(after).length, 0);
  assert.deepEqual(
    after.map((x) => [x.guessed, x.needed]),
    [
      [true, true],
      [false, true],
      [false, false],
    ],
  );
});
test('who has no stat block', () => {
  const { c, s } = campaign();
  // Mara's page has one, Osk fights with one, the thief's and the wight's come from the library.
  assert.deepEqual(names(readyFor(c, s).stats), ['The courier', 'Hobb']);
  assert.deepEqual(libraryNames(c, 's1'), ['Bandit', 'Lantern Wight']);
  const [first] = readyFor(c, s, new Set(['Lantern Wight'])).stats;
  assert.deepEqual(first, {
    name: 'Lamp wight',
    where: ['The thing in the fog'],
    fight: true,
    about: '',
    page: undefined,
  });
});
test('who has no picture, fights first and by their kind', () => {
  const { c, s } = campaign(),
    all = readyFor(c, s).pictures;
  assert.deepEqual(names(all), [
    'Watchman',
    'Dock thief',
    'Fog Hound',
    'Lamp wight',
    'Osk',
    'Mara Pell',
    'The courier',
    'Hobb',
  ]);
  assert.deepEqual(all[0].where, ['The watch at the dock']);
  const some = campaign({ tokens: [art('t1', 'Watchman'), art('t2', 'Bandit')] as never });
  // Watchman serves Osk, who fights as one, and Bandit the thieves.
  assert.deepEqual(names(readyFor(some.c, some.s).pictures), [
    'Fog Hound',
    'Lamp wight',
    'Mara Pell',
    'The courier',
    'Hobb',
  ]);
});
test('what isn’t needed isn’t asked for again', () => {
  const { c, s } = campaign(),
    less = notNeeded(c, 'stats', ['The courier']);
  assert.deepEqual(names(readyFor(less, s).stats), ['Hobb']);
  assert.ok(names(readyFor(less, s).pictures).includes('The courier'), 'only that');
  const none = notNeeded(less, 'stats', ['Hobb', 'Hobb']);
  assert.deepEqual(readyFor(none, s).stats, []);
  assert.equal(memoryOf(none).unneeded!.length, 2);
  const back = neededAgain(neededAgain(none, 'stats', ['Hobb']), 'stats', ['The courier']);
  assert.deepEqual(back, c, 'nothing is left behind');
  assert.equal(campaignProblem(none), null);
});
test('a stat block goes on their page', () => {
  const { c, s } = campaign();
  const people = readyFor(c, s).stats,
    done = people.reduce((now, who) => giveStats(now, 's1', who, 'Guard'), c),
    made = memoryOf(done).pages.filter((p) => ['The courier', 'Hobb'].includes(p.title));
  assert.deepEqual(readyFor(done, s).stats, []);
  assert.equal(made.length, 2);
  assert.match(made[1].body, /slow man[\s\S]*\n\n\*\*Stat block:\*\* Guard \(CR 1\/8\)\.$/);
  assert.equal(pageCreatures(made[0], memoryOf(done).playbook)[0].name, 'Guard');
  assert.equal(made[0].visibility, 'DM only');
  const [first, second] = people,
    one = giveStats(c, 's1', first, 'Guard'),
    both = giveStats(one, 's1', second, 'Guard');
  assert.deepEqual(takeStats(one, c, 's1', first, 'Guard'), c);
  assert.deepEqual(takeStats(both, one, 's1', second, 'Guard'), one, 'only the last one goes');
  // Somebody with a page keeps all of it.
  const osk = { name: 'Osk', about: '', page: 'p-osk', fight: false },
    own = giveStats(c, 's1', osk, 'Watchman'),
    body = memoryOf(own).pages.find((p) => p.id === 'p-osk')!.body;
  assert.equal(body, 'A follower.\n\n**Stat block:** Watchman (CR 1).');
  assert.equal(memoryOf(own).pages.length, 2);
  assert.deepEqual(takeStats(own, c, 's1', osk, 'Watchman'), c);
  // What changed since stays: another page, a new one, and more on theirs.
  const m = memoryOf(own),
    note = { ...draftPage({ title: 'A note', kind: 'Lore', body: 'New.' }), id: 'p-note' },
    since = {
      ...own,
      memory: {
        ...m,
        pages: [
          ...m.pages.map((p) => ({ ...p, body: p.body + (p.id === 'p-osk' ? '\n\nLimps.' : '!') })),
          note,
        ],
      },
    },
    left = memoryOf(takeStats(since, c, 's1', osk, 'Watchman')).pages;
  assert.deepEqual(
    left.map((p) => p.body),
    memoryOf(c)
      .pages.map((p) => (p.id === 'p-osk' ? 'A follower.\n\nLimps.' : p.body + '!'))
      .concat('New.'),
  );
  assert.equal(campaignProblem(done), null);
});
test('a creature the library lacks fights with another’s', () => {
  const { c, s } = campaign(),
    unknown = new Set(['Lantern Wight']),
    [wight] = readyFor(c, s, unknown).stats,
    done = giveStats(c, 's1', wight, 'Fog Hound'),
    after = memoryOf(done).playbook!.encounters[1].creatures[1];
  assert.deepEqual(after, {
    name: 'Lamp wight',
    count: 1,
    statblock: 'sb-hound',
    base: 'Tough',
    cr: '1',
  });
  assert.equal(memoryOf(done).pages.length, 2, 'no page is made for it');
  assert.ok(!names(readyFor(done, s, unknown).stats).includes('Lamp wight'));
  assert.deepEqual(takeStats(done, c, 's1', wight, 'Fog Hound'), c);
});
test('a plan with nothing in it needs nothing', () => {
  const { c, s } = campaign({ playbook: undefined }),
    empty = readyFor(c, { ...s, plan: 'We meet at the inn.' });
  assert.deepEqual([empty.maps, empty.stats, empty.pictures, empty.people], [[], [], [], 0]);
});

console.log(failures ? failures + ' failed' : 'All checks of “Are we ready?” passed.');
process.exit(failures ? 1 : 0);
