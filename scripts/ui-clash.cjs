// What may clash later (lib/conflicts), from the press that causes it to the one that puts it right: on the Play screen, and
// in the wiki, with Claude asked for a way round it. Run on The Seventh Bell.
//   node_modules/electron/dist/electron.exe scripts/ui-clash.cjs [--out <dir>] [--theme light]
const fs = require('node:fs'),
  path = require('node:path');
const {
  openSession,
  doStep,
  fixtureSnapshot,
  nightTools,
  run,
  sleep,
} = require('./ui-harness.cjs');

run(async (args) => {
  const out = args.out ? path.resolve(args.out) : '',
    theme = args.theme === 'light' ? 'light' : 'dark',
    size = { width: Number(args.width || 1420), height: Number(args.height || 940) };
  if (out) fs.mkdirSync(out, { recursive: true });
  const save = await fixtureSnapshot('seventh-bell-now'),
    start = save.campaigns.find((c) => c.id === save.active),
    [first] = start.sessions;
  save.sessionId = first.id;
  start.memory.roster = ['Alma', 'Bram', 'Corin', 'Dell'].map((name, i) => ({
    id: 'pc' + i,
    name: name + ' Example',
    player: '',
    level: 3,
    notes: '',
  }));
  start.memory.bargains = [
    {
      id: 'deal',
      with: 'Mother Sallow',
      terms: 'Keep Ila safe for three days',
      status: 'Open',
      sessionId: first.id,
      date: '2026-12-01T20:00:00.000Z',
    },
  ];
  const s = await openSession({ fixture: save, runScreen: 'play', theme, ...size });
  const { check, errors, fails, has, key, next, press, shot, text, waitFor, wide } = nightTools(
    s,
    out,
  );
  const camp = () => s.state.snapshot.campaigns.find((c) => c.id === start.id),
    world = (flag) => camp().memory.playbook.state[flag],
    asked = [];
  s.state.claude = (body) => {
    asked.push(body);
    return {
      notes: [
        {
          title: 'Let the ferry run itself',
          detail: 'In Session 3, the ferry comes with nobody at the oars.',
        },
        {
          title: 'Give her words to somebody',
          detail: 'Osk Merrow can say what she knew in Session 2.',
        },
      ],
    };
  };
  // Writes a line down from the box, as a DM does at the table.
  const write = async (words) => {
    await s.run("document.querySelector('.find-box input').focus()");
    await s.setValue('.find-box input', words);
    await waitFor('the row that writes it down', async () =>
      /Write it down/.test(await text('.find-hits')),
    );
    await s.run(
      "[...document.querySelectorAll('.find-hits li')].find(l=>/Write it down/.test(l.innerText)).click()",
    );
    await s.settle(80);
  };
  const quiet = async () => {
    await sleep(1300);
    return !(await has('.stage-clash'));
  };

  try {
    await s.reopen();
    await waitFor('the app', () => has('.app'));
    if (!(await has('.play-screen'))) await doStep(s, ['nav', 'Session desk']);
    await waitFor('the Play screen', () => has('.play-screen .stage-page'));
    check('the campaign as it is says nothing', await quiet());
    await next();
    await write('They share a pipe with Mother Sallow');
    check('nor does a line that harms nobody', await quiet());

    // Somebody later scenes still need.
    await write('They kill Mother Sallow');
    await waitFor('the warning', () => has('.stage-clash'));
    check('the bar says it may clash later', /^2 may clash later/.test(await text('.stage-clash')));
    check('beside Undo', /Undo/.test(await text('.stage-said')), await text('.stage-bar'));
    await shot('01-bar');
    for (const width of [850, 900, 1101, 1241]) {
      await s.resize(width, 760);
      const over = await wide();
      check('the bar holds both at ' + width, !over, over);
      await shot('01-bar-' + width);
    }
    await s.resize(1420, 940);
    await press('2 may clash later', '.stage-bar');
    await waitFor('the dialog', () => has('.clash-dialog .clash'));
    await s.settle(120);
    const said = await text('.clash-dialog');
    check(
      'it says who and how much counts on them',
      /Mother Sallow is recorded as dead, and scenes in 3 sessions still count on them/.test(said),
      said,
    );
    check(
      'and the promise to them that is still open',
      /a promise to them is still open/.test(said),
      said,
    );
    check('quotes what was recorded', /“They kill Mother Sallow\.?” Session 1/.test(said), said);
    check('and names the scenes', /Session 3.*Who was on the ferry/.test(said), said);
    await shot('02-dialog');
    await press('Who was on the ferry', '.clash-places');
    await waitFor('the scene', () => has('.clash-scene .book-text'));
    check(
      'a scene opens in place',
      (await text('.clash-scene')).length > 200,
      await text('.clash-scene'),
    );
    await shot('03-scene');
    await press('Who was on the ferry', '.clash-places');
    check('and closes again', !(await has('.clash-scene')));

    // Claude is asked for a way round, and what it says can be kept.
    await press('Ask Claude for a way round it', '.clash-dialog');
    await waitFor('the notes', () => has('.clash-notes li'));
    check(
      'Claude is told the clash, the scenes and the sessions to come',
      asked.length === 1 &&
        asked[0].mode === 'clash' &&
        /^A WAY ROUND/.test(asked[0].prompt) &&
        /They kill Mother Sallow/.test(asked[0].prompt) &&
        asked[0].context.scenes.length > 3 &&
        asked[0].context.scenes.every((x) => x.notes.length > 100) &&
        asked[0].context.comingSessions.length > 20,
      JSON.stringify(asked[0])?.slice(0, 400),
    );
    await shot('04-claude');
    await press('Keep it as a follow-up', '.clash-notes');
    check(
      'a note is kept as a follow-up',
      camp().memory.markers?.some(
        (k) => k.kind === 'Follow up' && /^Let the ferry run itself: /.test(k.text),
      ),
      JSON.stringify(camp().memory.markers),
    );

    // It's fine, and stays fine.
    const before = await s.run("document.querySelectorAll('.clash').length");
    await press('It’s fine', '.clash');
    await waitFor(
      'one less',
      async () => (await s.run("document.querySelectorAll('.clash').length")) === before - 1,
    );
    check(
      '“It’s fine” is kept',
      camp().memory.fine?.length === 1,
      JSON.stringify(camp().memory.fine),
    );
    await press('Mark it kept', '.clash-dialog');
    check('a promise is settled from there', camp().memory.bargains[0].status === 'Kept');
    await waitFor('nothing left', async () =>
      /Nothing here clashes/.test(await text('.clash-dialog')),
    );
    await key('Escape');
    check('Escape closes it', !(await has('.clash-dialog')) && (await has('.play-screen')));
    await write('The rain comes in off the Mere');
    check('and nothing more is said of it', await quiet());

    // A fact Waypoint keeps the old way, put right by the card that does the same.
    await write('They kill Quill');
    await press('May clash later', '.stage-bar');
    await waitFor('the fact', () => has('.clash-dialog .clash'));
    check(
      'it says what Waypoint still has',
      /Waypoint still has Hushman Tobias Quill as “Routine visit”/.test(
        await text('.clash-dialog'),
      ),
      await text('.clash-dialog'),
    );
    check(
      'and what putting it right does',
      /That closes \d+ later cards and opens \d/.test(await text('.clash-dialog')),
      await text('.clash-dialog'),
    );
    await shot('05-fact');
    await press('Set it to “Dead”', '.clash-dialog');
    await s.settle(80);
    check('one press puts it right', world('quill') === 'dead', String(world('quill')));
    const line = () => camp().events.find((e) => /kill Quill/.test(e.text));
    check('and the line is that card’s', !!line().branchId, JSON.stringify(line()));
    await press('Undo', '.toast');
    check(
      'Undo puts it back',
      world('quill') !== 'dead' && !line().branchId,
      String(world('quill')),
    );
    await waitFor('it again', async () => /Routine visit/.test(await text('.clash-dialog')));
    await press('Set it to “Dead”', '.clash-dialog');
    await waitFor('what comes of it', async () =>
      /Session 3 still counts on them/.test(await text('.clash-dialog')),
    );
    check(
      'what comes of that is next',
      /Quill is recorded as dead, and Session 3/.test(await text('.clash-dialog')),
      await text('.clash-dialog'),
    );
    await shot('06-next');
    await key('Escape');

    // In the wiki, before a page is saved and after.
    await doStep(s, ['nav', 'World wiki']);
    await waitFor('the wiki', () => has('.page-heading'));
    await press('New page', 'main').catch(() => press('Add page', 'main'));
    await waitFor('the page', () => has('.wiki-draft-status'));
    const name = await s.run(
      "[...document.querySelectorAll('main label')].findIndex(l=>/^\\s*Name/.test(l.innerText))",
    );
    const type = async (value) => {
      await s.run(
        `(()=>{const i=[...document.querySelectorAll('main label')][${name}].querySelector('input');i.id='clash-name';return true})()`,
      );
      await s.setValue('#clash-name', value);
      await s.settle(60);
    };
    await type('Mother Sallow');
    check(
      'a name that is taken is said as it is typed',
      /There’s already a page called Mother Sallow/.test(await text('.wiki-like')),
      await text('.wiki-like'),
    );
    await shot('07-wiki');
    await type('Ila Marsh');
    check(
      'and one that is close',
      /Ila Marsh is easy to mix up with Ila Harrow/.test(await text('.wiki-like')),
      await text('.wiki-like'),
    );
    await type('Nessa Tidewell');
    check('and any other says nothing', !(await has('.wiki-like')), await text('.wiki-like'));
    await type('Mother Sallow');
    await press('Save', 'main');
    await waitFor('the note', () => has('.toast.clash-note, .toast .clash'), 6000);
    await sleep(4300);
    check(
      'a saved one is said too, and stays',
      /Two wiki pages are called Mother Sallow/.test(await text('.toast')),
      await text('.toast'),
    );
    await shot('08-note');
    await press('May clash later', '.toast');
    await waitFor('the dialog', () => has('.clash-dialog .clash'));
    check(
      'it opens from there',
      /Two wiki pages are called Mother Sallow/.test(await text('.clash-dialog')),
    );
    await shot('09-names');
    check('no console errors', !errors.length, errors.join(' | '));
  } finally {
    if (out && fails.length) await shot('90-failed').catch(() => {});
    s.close();
  }
  console.log(
    fails.length ? fails.length + ' failed: ' + fails.join('; ') : 'What may clash later passed.',
  );
  if (fails.length) process.exitCode = 1;
});
