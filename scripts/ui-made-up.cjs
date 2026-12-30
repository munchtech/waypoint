// What gets made up on the night: a trip the plan has nothing for, from one line of typing to the table setting off and
// coming back, in a night of The Seventh Bell and in one whose plan names no scenes, with and without Claude.
//   node_modules/electron/dist/electron.exe scripts/ui-made-up.cjs [--out <dir>] [--theme light]
const fs = require('node:fs'),
  path = require('node:path');
const { openSession, doStep, fixtureSnapshot, nightTools, run } = require('./ui-harness.cjs');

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

  const s = await openSession({ fixture: save, runScreen: 'play', theme, ...size });
  const { check, errors, fails, has, key, menu, next, press, shot, text, waitFor } = nightTools(
    s,
    out,
  );
  const title = () => text('.stage-page h2'),
    go = () => text('.stage-go'),
    said = () => text('.stage-said'),
    camp = () => s.state.snapshot.campaigns.find((c) => c.id === start.id),
    trips = () => camp().memory.detours || [],
    recorded = () => camp().events.map((e) => e.text),
    table = (id) => s.run(`localStorage.getItem('waypoint-scene:${id}')||''`),
    list = () =>
      s.run(
        "[...document.querySelectorAll('.scene-item')].map(b=>b.innerText.replace(/\\s+/g,' ').trim())",
      ),
    picked = () =>
      s.run(
        "[...document.querySelectorAll('.trip-pick [aria-pressed=true]')].map(b=>b.innerText).join('|')",
      );

  try {
    await doStep(s, ['nav', 'Session desk']);
    await waitFor('the Play screen', () => has('.play-screen .stage-page'));
    await next();
    check('the night is on', /^Scene 1/.test(await table(first.id)));

    // One line of typing: where, how far, and whose place it is.
    await press('Going elsewhere', '.stage-list');
    check(
      'the panel opens on the line to type',
      await s.run("document.activeElement.matches('.trip-panel input')"),
    );
    await s.setValue('.trip-panel input', 'bram’s old lighthouse, two days north');
    await s.settle(60);
    check('the words say how far and whose', (await picked()) === '2 days|Bram', await picked());
    await shot('01-trip-panel');
    await press('3 days', '.trip-panel');
    check('either can be changed', (await picked()) === '3 days|Bram', await picked());
    await s.run("document.querySelector('.trip-panel input').focus()");
    // A form is sent by the character Enter types, not by the key going down.
    s.win.webContents.sendInputEvent({ type: 'char', keyCode: '\u000d' });
    await s.settle(60);
    const [trip] = trips();
    check('Enter makes the trip and opens it', (await title()) === trip?.title, await title());
    check(
      'and says the table has not moved',
      /ready to read\. The table hasn’t moved\. Undo$/.test(await said()),
    );
    check('nor has it', /^Scene 1/.test(await table(first.id)));
    check(
      'it stands after the scene they left',
      /^The road to .*Not in the plan$/.test((await list())[1]),
      (await list()).join(' / '),
    );
    check(
      'it has words to say, something to do and a question for the player',
      (await s.run(
        "document.querySelectorAll('.stage-page .say-tabs button, .stage-page [role=tab]').length",
      )) >= 2 &&
        /Stop for/.test(await text('.acts')) &&
        /Ask Bram Example/.test(await text('.stage-mid')),
      await text('.stage-mid'),
    );
    await shot('02-trip');

    // Something else in the way, and back.
    await press('Something else in the way', '.stage-mid');
    check(
      'the trouble can be swapped',
      trips()[0].used !== trip.used && trips()[0].title === trip.title,
    );
    await press('Undo', '.stage-bar');
    check('and swapped back', trips()[0].used === trip.used);
    check('Claude is not offered without a key', !/Claude/.test(await text('.trip-tools')));

    // What they come away with sits under the choice it belongs to.
    await press('Stop for', '.stage-mid');
    check(
      'a choice says what they get',
      /What they get/.test(await text('.stage-mid')),
      await text('.stage-mid'),
    );
    await key('Escape');

    // The big button sets them off; the plan's next scene waits.
    check(
      'the big button takes the table there',
      (await go()) === 'Take everyone to ' + trip.title,
      await go(),
    );
    await next();
    check('the table is on the road', (await table(first.id)) === trip.title);
    check(
      'which is written down',
      /^They set off for Bram’s old lighthouse\.$/.test(recorded().at(-1)),
      recorded().at(-1),
    );
    check('three days pass', /^Day 4/.test(await text('.night-day')), await text('.night-day'));
    check(
      'the plan waits for them',
      /^Next scene Tea at Mother Sallow/.test(await go()),
      await go(),
    );
    await shot('03-on-the-road');
    await press('Undo', '.stage-bar');
    check(
      'one Undo takes all of it back',
      /^Scene 1/.test(await table(first.id)) &&
        !recorded().length &&
        /^Day 1/.test(await text('.night-day')),
      (await table(first.id)) + ' · ' + recorded().join() + ' · ' + (await text('.night-day')),
    );

    // The find box knows a trip by its words, and the same place asked again opens the one there is.
    await s.run("document.querySelector('.find-box input').focus()");
    await s.setValue('.find-box input', 'they head for Bram’s old lighthouse');
    await waitFor('the trip in the box', async () =>
      /Make this trip: Bram’s old lighthouse/.test(await text('.find-hits')),
    );
    await shot('04-find');
    check(
      'and offers it first',
      /^Make this trip/.test(await text('.find-hits li')),
      await text('.find-hits li'),
    );
    await key('Enter');
    check(
      'the same place opens the trip there is',
      trips().length === 1 && (await title()) === trip.title,
    );

    // Reading it in a small window, and out it goes.
    for (const [width, height] of [
      [1920, 1032],
      [900, 760],
      [850, 650],
    ]) {
      await s.resize(width, height);
      const wide = await s.run(
        "[document.documentElement,...document.querySelectorAll('.play-screen, .play-screen > *')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className||'the page').join()",
      );
      check('the trip keeps to its width at ' + width, !wide, wide);
      await shot('05-trip-' + width);
      await press('Going elsewhere', '.stage-list');
      const inside = await s.run(
        "(()=>{const r=document.querySelector('.trip-panel').getBoundingClientRect();return r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight})()",
      );
      check('and so does its panel', inside);
      if (width === 850) await shot('06-panel-850');
      await key('Escape');
      check(
        'Escape closes the panel alone',
        !(await has('.trip-panel')) && (await title()) === trip.title,
      );
    }
    await s.resize(size.width, size.height);
    await press('Take it out', '.stage-mid');
    check(
      'it can be taken out',
      !trips().length && (await list()).length === 5,
      (await list()).join(' / '),
    );
    await press('Undo', '.stage-bar');
    check('and put back', trips().length === 1 && (await title()) === trip.title);
    await key('Escape');
    check('Escape goes back to the table', (await title()) === 'The old dock', await title());
    await menu('They’re going somewhere else');
    check('the menu opens the panel too', await has('.trip-panel'));
    check('no console errors', !errors.length, errors.join(' | '));
  } finally {
    if (out && fails.length) await shot('90-failed').catch(() => {});
    s.close();
  }

  // A plan that names no scenes is one page: a trip stands beside it and leads back. Claude is on here, and writes it.
  const d = await openSession({ fixture: 'demo', runScreen: 'play', theme, ...size }),
    t = nightTools(d, out),
    id = d.state.snapshot.sessionId || d.state.snapshot.campaigns[0].sessions[0].id,
    asked = [],
    made = () => d.state.snapshot.campaigns[0].memory?.detours || [];
  d.state.claude = (body) => {
    asked.push(body);
    return {
      summary: '',
      sceneType: '',
      tone: '',
      clue: '',
      twist: '',
      twistReason: '',
      cards: [
        {
          kind: 'Surprise trip',
          title: 'The ferry that sings',
          body: 'IN THE WAY: A ferry hums on its rope.\nGOING ON: It is lonely.\nWHAT TO DO: Sing back (DC 12 Performance).\nWORTH: a ride home.\nASK: Who taught you to sing?\nBRING IT BACK: The bell answers the ferry.',
          readAloud: 'The mill turns with no wind.',
          consequence: '',
        },
      ],
    };
  };
  try {
    await d.reopen();
    await t.waitFor('the app', () => t.has('.app'));
    if (!(await t.has('.play-screen'))) await doStep(d, ['nav', 'Session desk']);
    await t.waitFor('the Play screen', () => t.has('.play-screen .stage-page'));
    await d.settle(200);
    t.check(
      'the whole plan is one page',
      !(await t.has('.scene-item:nth-child(2)')) &&
        /Start the game/.test(await t.text('.stage-go')),
      await t.text('.stage-go'),
    );
    await t.next();
    await t.press('Going elsewhere', '.stage-list');
    await d.setValue('.trip-panel input', 'the old mill');
    await d.settle(60);
    await t.press('Make the trip', '.trip-panel');
    t.check(
      'a trip there gives the plan a name',
      /^Tonight Now The old mill Not in the plan$/.test(await t.text('.scene-items')),
      await t.text('.scene-items'),
    );
    await t.press('Have Claude write it', '.trip-tools');
    await t.waitFor('Claude’s trip', () => made()[0]?.ai);
    t.check(
      'Claude is asked for one trip',
      asked.length === 1 && asked[0].kind === 'Surprise trip' && /old mill/.test(asked[0].prompt),
      JSON.stringify(asked).slice(0, 200),
    );
    t.check(
      'and what it wrote is marked',
      /Claude wrote it for tonight/.test(await t.text('.stage-mid')) &&
        /ferry that sings/i.test(await t.text('.acts')),
      await t.text('.stage-mid'),
    );
    await t.shot('07-claude');
    await t.next();
    t.check(
      'the table sets off',
      (await d.run(`localStorage.getItem('waypoint-scene:${id}')`)) === 'The old mill',
    );
    t.check(
      'and the plan is what they come back to',
      /^Back to Tonight/.test(await t.text('.stage-go')),
      await t.text('.stage-go'),
    );
    await t.next();
    t.check(
      'which it does',
      /^Tonight Now The old mill/.test(await t.text('.scene-items')) &&
        /End the night/.test(await t.text('.stage-go')),
      (await t.text('.scene-items')) + ' · ' + (await t.text('.stage-go')),
    );
    t.check('no console errors there', !t.errors.length, t.errors.join(' | '));
  } finally {
    if (out && t.fails.length) await t.shot('91-failed').catch(() => {});
    d.close();
  }
  fails.push(...t.fails);
  console.log(
    fails.length
      ? fails.length + ' failed: ' + fails.join('; ')
      : 'What is made up on the night passed.',
  );
  if (fails.length) process.exitCode = 1;
});
