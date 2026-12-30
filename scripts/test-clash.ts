// Checks of what may clash later: what a line of the record says became of somebody (lib/fates), and what that, a promise,
// a name or a changed plan does to the sessions to come (lib/conflicts). Run on The Seventh Bell as it ships. Run
// `node .sites-runtime/clash-tests/test-clash.mjs` after build-desktop; ONLY=<words> runs the checks whose name has them.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import packJson from '../desktop/data/packs/seventh-bell-v7.json';
import { generationContext } from '../lib/ai-context';
import { demo, validateCampaign, type Campaign } from '../lib/campaign';
import {
  aheadPrompt,
  aroundPrompt,
  findConflicts,
  isAbout,
  itsFine,
  likeliestScene,
  likeNames,
  moveScene,
  notFine,
  setFact,
  settling,
  unsetFact,
  type Conflict,
} from '../lib/conflicts';
import { fatesIn, subjectsOf } from '../lib/fates';
import { draftPage, memoryOf, memorySchema, type Memory } from '../lib/memory';
import { stateOf } from '../lib/playbook';
import { jotDown, newStamp, putBack, stampOf, takeBack } from '../lib/record-play';
import { sceneMapKey } from '../lib/scene-maps';
import { sessionScenes } from '../lib/scene-now';
import { applyUpdate, planUpdate, updatePackSchema } from '../lib/update-pack';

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

const save = JSON.parse(readFileSync('scripts/fixtures/seventh-bell-v5.waypoint.json', 'utf8')) as {
    campaigns: Campaign[];
    active: string;
  },
  pack = updatePackSchema.parse(packJson),
  old = save.campaigns.find((c) => c.id === save.active)!,
  bell = applyUpdate(old, pack, new Set(planUpdate(old, pack).map((x) => x.id))),
  [s1, , s3] = bell.sessions;
// The campaign with something written down in a session, or something else about it changed.
const say = (c: Campaign, line: string, sessionId = s1.id) =>
    jotDown(c, line, sessionId, newStamp()),
  having = (c: Campaign, m: Partial<Memory>): Campaign => ({
    ...c,
    memory: { ...memoryOf(c), ...m },
  }),
  owed = (terms: string, who = 'Mother Sallow') => ({
    id: terms,
    with: who,
    terms,
    status: 'Open' as const,
    sessionId: s1.id,
    date: '2026-12-01T20:00:00.000Z',
  }),
  titles = (found: Conflict[]) => found.map((x) => x.title),
  world = (c: Campaign) => stateOf(memoryOf(c).playbook!);

test('a line says what became of somebody', () => {
  const known = subjectsOf(bell),
    read = (line: string) =>
      fatesIn(line, known)
        .map((f) => (f.subject.flag?.id || f.subject.name) + ' ' + f.kind)
        .join(', ');
  for (const [line, said] of [
    ['They killed Haldric.', 'haldric dead'],
    ['they kill mother sallow', 'Mother Sallow dead'],
    ['Quill was killed by Haldric.', 'quill dead'],
    ['Haldric killed Quill.', 'quill dead'],
    ['Haldric killed the guard.', ''],
    ['Haldric killed at the duel', 'haldric dead'],
    ['They killed Rook, Quill and Cole.', 'rook dead, quill dead, a2_cole dead'],
    ['They kill Quill and Haldric flees', 'quill dead, haldric fled'],
    ['They fight Haldric and he dies.', 'haldric dead'],
    ['They fight Haldric. He dies.', 'haldric dead'],
    ['They corner Quill and kill him', 'quill dead'],
    ['They corner Quill and kill her guards', ''],
    ['They found Haldric’s body in the Mere', 'haldric dead'],
    ['Haldric didn’t survive the fall', 'haldric dead'],
    ['Ila is arrested at the docks', 'ila arrested'],
    ['Ila’s been arrested', 'ila arrested'],
    ['They captured Lady Isolde Drave, then let her go', 'isolde freed'],
    ['They caught Ila at the docks', 'ila captured'],
    ['Ila was caught', 'ila captured'],
    ['Ila left the party', 'ila left'],
    ['Ila left town for good', 'ila left'],
    ['Brother Eld fled', 'eld fled'],
    ['They rang Ossa.', 'bell_ossa rung'],
    ['They lost Ossa’s Heart in the Mere', 't_ossa lost'],
    ['The Chapel-House burned down', 'dnd_bastion burned'],
    // What hasn't happened, or not to them.
    ['They tried to kill Haldric', ''],
    ['they want Haldric dead', ''],
    ['If Haldric dies, Corin leads.', ''],
    ['Did Haldric die?', ''],
    ['Haldric is not dead', ''],
    ['Haldric nearly dies', ''],
    ['Haldric finally dies', 'haldric dead'],
    ['Sallow says Haldric is dead', ''],
    ['They promised to keep Ila safe', ''],
    ['They couldn’t save Ila.', ''],
    ['They work out how Haldric died', ''],
    ['They put down Haldric’s sword', ''],
    ['Rook lost the duel', ''],
    ['they cut down the moss', ''],
    ['They accept Mother Sallow’s three-day bargain', ''],
    ['They caught Ila up on the news', ''],
    ['Ila was caught off guard', ''],
    ['They caught Ila stealing', ''],
    ['Ila left the party a note', ''],
    ['Ila left the party with a map', ''],
    ['', ''],
  ])
    assert.equal(read(line), said, line);
});
test('the campaign as it ships clashes with nothing', () => {
  assert.deepEqual(titles(findConflicts(bell)), []);
  assert.deepEqual(titles(findConflicts(structuredClone(demo))), []);
});
test('somebody dead whom later scenes still need', () => {
  const c = say(bell, 'They kill Mother Sallow'),
    [x, ...more] = findConflicts(c);
  assert.equal(more.length, 0, titles(more).join(' / '));
  assert.equal(
    x.title,
    'Mother Sallow is recorded as dead, and scenes in 3 sessions still count on them',
  );
  assert.deepEqual(x.why, [{ text: 'They kill Mother Sallow', when: 'Session 1' }]);
  assert.deepEqual(
    x.places.map((p) => p.session),
    ['Session 1', 'Session 2', 'Session 3'],
  );
  assert.ok(x.places[2].scenes.some((s) => s.title === 'Who was on the ferry'));
  assert.equal(x.pages.length, 1);
  // Scenes the table has been in don't need them any more, nor does a session that is over.
  const tonight = x.places[0].scenes.map((s) => s.scene),
    later = findConflicts(c, (id) => new Set(id === s1.id ? tonight : []));
  assert.deepEqual(
    later[0].places.map((p) => p.session),
    ['Session 2', 'Session 3'],
  );
  const over = { ...c, sessions: c.sessions.map((s, i) => (i < 2 ? { ...s, done: true } : s)) };
  assert.equal(
    findConflicts(over)[0].title,
    'Mother Sallow is recorded as dead, and Session 3 still counts on them',
  );
  // Dying in Session 3 troubles nothing before it.
  assert.deepEqual(
    findConflicts(say(bell, 'They kill Mother Sallow', s3.id))[0].places.map((p) => p.session),
    ['Session 3'],
  );
});
test('a session whose guide has thought of it is only named', () => {
  const [x] = findConflicts(say(bell, 'They kill Ila'));
  assert.match(x.title, /^Ila Harrow is recorded as dead/);
  assert.deepEqual(
    x.answered.map((id) => bell.sessions.find((s) => s.id === id)!.title.split(':')[0]),
    ['Session 2'],
  );
  assert.ok(!x.places.some((p) => x.answered.includes(p.sessionId)));
});
test('a place that is gone', () => {
  const [x] = findConflicts(say(bell, 'They burn down the Bone Archive'));
  assert.equal(
    x.title,
    'The Bone Archive is recorded as burned down, and Session 5 still counts on it',
  );
  assert.ok(x.places[0].scenes.length > 1);
});
test('a plan with no scenes in it is read as it is written', () => {
  const [first] = demo.sessions,
    who = (title: string, kind: 'NPC' | 'Location' = 'NPC') => draftPage({ title, kind, body: '' }),
    c = having(
      {
        ...structuredClone(demo),
        sessions: [
          first,
          {
            ...first,
            id: 'two',
            title: 'The Long Dark',
            plan: 'Mara Dell hides them.',
            branches: [],
          },
          { ...first, id: 'three', title: 'The Well', plan: 'Nobody is home.', branches: [] },
        ],
      },
      { pages: [who('Mara Dell'), who('Osric Pell'), who('The Old Mill', 'Location')] },
    ),
    after = (line: string) => findConflicts(say(c, line, first.id));
  assert.deepEqual(titles(after('They kill Mara')), [
    'Mara Dell is recorded as dead, and The Long Dark still counts on them',
  ]);
  assert.deepEqual(after('They kill Mara')[0].places[0].scenes, [{ scene: '', title: '' }]);
  assert.deepEqual(titles(after('They kill Osric Pell')), []);
  assert.deepEqual(titles(after('They burn down the Old Mill')), []);
});
test('the later word on somebody is the one that counts', () => {
  assert.equal(
    findConflicts(say(say(bell, 'Lysse Carrow is arrested'), 'They free Lysse Carrow')).length,
    0,
  );
  // Tam Harrow was dead before the story began.
  assert.equal(findConflicts(say(bell, 'Tam Harrow is dead')).length, 0);
});
test('a fact Waypoint has the old way is put right by the card that does the same', () => {
  const c = say(bell, 'They kill Quill'),
    [x] = findConflicts(c),
    done = settling(c, x)!,
    stamp = newStamp(),
    after = setFact(c, x, stamp);
  assert.equal(x.title, 'Waypoint still has Hushman Tobias Quill as “Routine visit”');
  assert.equal(x.set?.label, 'Dead');
  assert.equal(done.card?.id, 's01-kill-quill');
  assert.ok(done.changes.length > 1 && done.closed.length > 0);
  assert.equal(world(after).quill, 'dead');
  assert.equal(after.events.at(-1)?.branchId, 's01-kill-quill');
  assert.ok(validateCampaign(after));
  // With that right, what still counts on him comes up.
  assert.deepEqual(titles(findConflicts(after)), [
    'Hushman Tobias Quill is recorded as dead, and Session 3 still counts on them',
  ]);
  const back = unsetFact(after, x, stamp);
  assert.deepEqual(world(back), world(c));
  assert.equal(back.events.at(-1)?.branchId, undefined);
});
test('the line it was put right for takes it back when it goes', () => {
  const c = say(bell, 'They kill Quill'),
    [x] = findConflicts(c),
    after = setFact(c, x, newStamp()),
    line = after.events.at(-1)!,
    stamp = stampOf(after, line),
    gone = takeBack(after, stamp).campaign;
  assert.deepEqual(world(gone), world(bell));
  assert.deepEqual(
    memoryOf(gone).pages.map((p) => p.standing?.value),
    memoryOf(bell).pages.map((p) => p.standing?.value),
  );
  assert.deepEqual(world(putBack(gone, after, stamp)), world(after));
  // Two facts out of one line: the first by its card, the next by hand. One Undo takes back one of them.
  const both = say(bell, 'They kill Quill and Haldric dies'),
    set = (c: Campaign, flag: string, stamp = newStamp()) =>
      setFact(
        c,
        findConflicts(c).find((y) => y.set?.flag === flag)!,
        stamp,
      ),
    one = set(both, 'quill'),
    next = findConflicts(one).find((y) => y.set?.flag === 'haldric')!,
    by = newStamp(),
    two = setFact(one, next, by);
  assert.equal(next.set?.card, undefined);
  assert.deepEqual([world(two).quill, world(two).haldric], ['dead', 'dead']);
  assert.deepEqual(world(unsetFact(two, next, by)), world(one));
  assert.equal(unsetFact(two, next, by).events.at(-1)?.branchId, 's01-kill-quill');
  assert.deepEqual(world(takeBack(two, stampOf(two, two.events.at(-1)!)).campaign), world(bell));
});
test('and by itself when no card does', () => {
  const c = say(bell, 'They kill Haldric'),
    [x] = findConflicts(c),
    stamp = newStamp(),
    after = setFact(c, x, stamp);
  assert.equal(x.set?.card, undefined);
  assert.equal(world(after).haldric, 'dead');
  assert.deepEqual(world(unsetFact(after, x, stamp)), world(c));
  // Once the DM has set it to something else since, that stands.
  const pb = memoryOf(after).playbook!,
    changed = having(after, {
      playbook: {
        ...pb,
        state: { ...pb.state, haldric: 'senior' },
        log: [
          {
            id: 'l',
            at: '2999-01-01T00:00:00.000Z',
            sessionId: s1.id,
            title: 'He lives',
            changes: [{ flag: 'haldric', from: 'dead', to: 'senior' }],
          },
          ...pb.log,
        ],
      },
    });
  assert.ok(!findConflicts(changed).some((y) => /Haldric/.test(y.title)));
});
test('promises that cannot be kept', () => {
  const deal = (...b: ReturnType<typeof owed>[]) => having(bell, { bargains: b });
  assert.deepEqual(titles(findConflicts(deal(owed('Keep Ila safe')))), []);
  assert.deepEqual(
    titles(
      findConflicts(deal(owed('KEEP ILLA SAFE'), owed('Hand Ila over to the Court', 'Maudrin'))),
    ),
    ['Two open promises pull Ila Harrow opposite ways'],
  );
  assert.deepEqual(
    titles(
      findConflicts(
        deal(
          owed('Bring Ossa’s Heart back to her'),
          owed('Give Ossa’s Heart to the Court', 'Isolde'),
        ),
      ),
    ),
    ['Ossa’s Heart is promised to both Mother Sallow and Isolde'.replace('’', "'")],
  );
  assert.deepEqual(
    titles(
      findConflicts(deal(owed('Not to tell anyone about Ila'), owed('Tell the Court nothing'))),
    ),
    [],
  );
  const taken = findConflicts(say(deal(owed('Keep Ila safe for three days')), 'Ila is arrested'));
  assert.ok(
    titles(taken).includes(
      'A promise about Ila Harrow is still open, and they are recorded as arrested',
    ),
  );
  assert.equal(taken.find((x) => x.bargain)?.bargain, 'Keep Ila safe for three days');
  assert.ok(
    titles(findConflicts(say(deal(owed('A song')), 'They kill Mother Sallow'))).includes(
      'Mother Sallow is recorded as dead, and a promise to them is still open',
    ),
  );
  // A promise that is settled asks for nothing.
  assert.deepEqual(
    titles(
      findConflicts(
        having(bell, {
          bargains: [
            { ...owed('Keep Ila safe'), status: 'Kept' },
            owed('Hand Ila over to the Court', 'Maudrin'),
          ],
        }),
      ),
    ),
    [],
  );
});
test('one name for two', () => {
  const page = (title: string, kind: 'NPC' | 'Character' | 'Item' = 'NPC') =>
      draftPage({ title, kind, body: '' }),
    adding = (...p: ReturnType<typeof page>[]) =>
      having(bell, { pages: [...p, ...memoryOf(bell).pages] });
  assert.deepEqual(titles(findConflicts(adding(page('Mother Sallow')))), [
    'Two wiki pages are called Mother Sallow',
  ]);
  const [near] = findConflicts(adding(page('Ila Marsh')));
  assert.equal(near.title, 'Ila Marsh and Ila Harrow have names that are easy to mix up');
  assert.ok(near.passing);
  assert.deepEqual(
    titles(findConflicts(adding(page('Nessa Tidewell'), page('A brass key', 'Item')))),
    [],
  );
  const party = [{ id: 'p', name: 'Mother Sallow', player: '', level: 3, notes: '' }];
  assert.deepEqual(titles(findConflicts(having(bell, { roster: party }))), [
    'Mother Sallow is in the party, and somebody in the wiki has the same name',
  ]);
  // A character's own page has their name.
  const hero = [{ id: 'p', name: 'Anwen Tarrow', player: '', level: 3, notes: '' }],
    withPage = having(adding(page('Anwen Tarrow', 'Character')), { roster: hero });
  assert.deepEqual(titles(findConflicts(withPage)), []);
  assert.deepEqual(
    likeNames(bell, page('mother sallow')).same.map((n) => n.name),
    ['Mother Sallow'],
  );
  assert.equal(likeNames(bell, page('')).same.length, 0);
});
test('a scene that is gone, and what was in it', () => {
  const [scene, second] = sessionScenes(s1),
    map = { id: 'm', title: 'The dock' } as NonNullable<Memory['maps']>[number],
    page = draftPage({ title: 'Nessa Tidewell', kind: 'NPC', body: '' }),
    was = having(bell, {
      pages: [page, ...memoryOf(bell).pages],
      maps: [map],
      foundry: {
        ...memoryOf(bell).foundry,
        sceneMaps: { [sceneMapKey(s1.id, scene)]: 'm' },
      } as Memory['foundry'],
      guests: [{ id: page.id, sessionId: s1.id, scene, date: '' }],
    });
  assert.deepEqual(titles(findConflicts(was)), []);
  const renamed = scene + ' at dawn',
    c: Campaign = {
      ...was,
      sessions: was.sessions.map((s) =>
        s.id === s1.id
          ? {
              ...s,
              plan: s.plan.replaceAll(scene, renamed),
              branches: s.branches.map((b) => (b.scene === scene ? { ...b, scene: renamed } : b)),
            }
          : s,
      ),
    },
    [x, ...more] = findConflicts(c);
  assert.equal(more.length, 0, titles(more).join(' / '));
  assert.match(
    x.title,
    /^Session 1 no longer has the scene “.+”, which had the map The dock and Nessa Tidewell$/,
  );
  // The map may be under the new name already, as an update that renames a scene leaves it. Then only the rest hangs.
  const foundry = memoryOf(c).foundry!,
    brought = having(c, {
      foundry: {
        ...foundry,
        sceneMaps: { ...foundry.sceneMaps, [sceneMapKey(s1.id, renamed)]: 'm' },
      },
    });
  assert.match(titles(findConflicts(brought)).join(), /”, which had Nessa Tidewell$/);
  assert.deepEqual(titles(findConflicts(having(brought, { guests: [] }))), []);
  // It is that session's own business, and no other's.
  assert.deepEqual(
    [s1, s3].map((s) => isAbout(x, s.id)),
    [true, false],
  );
  const at = c.sessions.find((s) => s.id === s1.id)!;
  assert.equal(likeliestScene(at, scene), renamed);
  const moved = moveScene(c, x.lost!, renamed);
  assert.deepEqual(titles(findConflicts(moved)), []);
  assert.equal(memoryOf(moved).foundry?.sceneMaps?.[sceneMapKey(s1.id, renamed)], 'm');
  assert.equal(memoryOf(moved).guests?.[0].scene, renamed);
  // Two scenes of one name can't be told apart.
  const twins = {
    ...bell,
    sessions: bell.sessions.map((s) =>
      s.id === s1.id ? { ...s, plan: s.plan.replaceAll('### ' + second, '### ' + scene) } : s,
    ),
  };
  const [twin] = findConflicts(twins);
  assert.match(twin.title, /^Session 1 has two scenes called “/);
  assert(isAbout(twin, s1.id) && !isAbout(twin, s3.id));
});
test('“It’s fine” holds until something new is added to it', () => {
  const c = say(bell, 'They kill Quill'),
    [x] = findConflicts(c),
    fine = itsFine(c, x);
  assert.deepEqual(titles(findConflicts(fine)), []);
  assert.deepEqual(
    memorySchema.parse(memoryOf(fine)).fine,
    [{ id: x.id, at: x.at }],
    'it is saved',
  );
  assert.equal(
    findConflicts(say(fine, 'Quill is dead')).length,
    1,
    'somebody writes it down again',
  );
  assert.equal(findConflicts(notFine(fine, x)).length, 1);
});
test('Claude is told what it needs, and no more', () => {
  const c = say(having(bell, { bargains: [owed('Keep Ila safe')] }), 'They kill Mother Sallow'),
    [x] = findConflicts(c),
    round = aroundPrompt(c, x, s1.id),
    ahead = aheadPrompt(c, [x], s1.id);
  assert.match(round.prompt, /^A WAY ROUND\nThe clash: Mother Sallow is recorded as dead/);
  assert.match(round.prompt, /Session 1: “They kill Mother Sallow”/);
  assert.ok(round.extra.scenes.length > 5 && round.extra.scenes.every((s) => s.notes.length > 200));
  assert.equal(round.extra.comingSessions.length, bell.sessions.length);
  assert.match(
    ahead.prompt,
    /^A LOOK AHEAD\nAdded lately:\n[^]*They kill Mother Sallow[^]*Promised to Mother Sallow: Keep Ila safe/,
  );
  assert.deepEqual(ahead.extra.alreadyKnown, [x.title]);
  // Whoever was added last is in it, however many came before.
  const many = Array.from({ length: 12 }, (_, i) => ({
    ...draftPage({ title: 'Guest ' + i, kind: 'NPC', body: 'Somebody.' }),
    updated: new Date(Date.UTC(2026, 11, 1 + i)).toISOString(),
  }));
  assert.match(
    aheadPrompt(having(c, { pages: [...memoryOf(c).pages, ...many] }), [], s1.id).prompt,
    /Guest 11\.[^]*Guest 10\./,
  );
  for (const { prompt, extra } of [round, ahead]) {
    const context = generationContext(c, c.sessions[0], 'clash', prompt, extra) as Record<
      string,
      unknown
    >;
    assert.ok(JSON.stringify(context).length < 150000, String(JSON.stringify(context).length));
    assert.deepEqual(context.priorSessions, []);
    assert.equal((context.currentSession as { plan?: string }).plan, undefined);
  }
});
test('looking it over is quick', () => {
  const lines = Array.from({ length: 200 }, (_, i) => 'They ask Ila about the bell, ' + i),
    c = lines.reduce((x, l) => say(x, l), say(bell, 'They kill Mother Sallow'));
  findConflicts(c);
  // The processor's time, not the clock's, so a busy computer doesn't fail it.
  const from = process.cpuUsage();
  for (let i = 0; i < 20; i++) findConflicts({ ...c, events: [...c.events] });
  const { user, system } = process.cpuUsage(from),
    each = (user + system) / 20000;
  assert.ok(each < 120, each.toFixed(1) + ' ms');
});

if (skipped) console.log(skipped + ' checks left out (ONLY=' + process.env.ONLY + ').');
console.log(
  failures
    ? failures + ' failed'
    : skipped
      ? 'The checks that ran passed.'
      : 'All checks of what may clash later passed.',
);
process.exit(failures ? 1 : 0);
