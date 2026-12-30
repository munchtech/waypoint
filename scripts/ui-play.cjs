// The Play screen (app/views/play-screen.tsx) through a night of The Seventh Bell as it ships, with a stand-in Foundry
// world watching what the players see: starting, one button from scene to scene, reading ahead, everything that opens over
// a scene and closes back to it, what gets recorded and taken back, the box that finds things, the keys, the old Run screen
// and back, and the end of the night. Then its five scenes are measured at four window sizes for anything that needs
// scrolling, the night is finished, and the next session opens on what happened last time.
//   node_modules/electron/dist/electron.exe scripts/ui-play.cjs [--out <dir>] [--theme light] [--width 1420 --height 940]
const fs = require('node:fs'),
  path = require('node:path');
const { pathToFileURL } = require('node:url');
const {
  openSession,
  doStep,
  fixtureSnapshot,
  root,
  run,
  setFoundryRoute,
  sleep,
} = require('./ui-harness.cjs');

const PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const at = '2026-11-28T00:00:00.000Z';

run(async (args) => {
  const out = args.out ? path.resolve(args.out) : '';
  if (out) fs.mkdirSync(out, { recursive: true });
  const built = path.join(root, '.sites-runtime/ui-harness'),
    { foundryLink, moduleFiles } = await import(
      pathToFileURL(path.join(built, 'foundry-link.mjs')).href
    ),
    { mockWorld } = await import(pathToFileURL(path.join(built, 'foundry-stand-in.mjs')).href),
    link = foundryLink({ version: '9.9', port: 0, wait: 300, saveZip: async (_z, n) => 'C:/' + n });
  setFoundryRoute(link.route);

  // The campaign with a party, the first two scenes' maps, and Foundry following the scene.
  const save = await fixtureSnapshot('seventh-bell-now'),
    start = save.campaigns.find((c) => c.id === save.active),
    [first, second] = start.sessions;
  save.sessionId = first.id;
  start.memory.roster = ['Alma', 'Bram', 'Corin', 'Dell'].map((name, i) => ({
    id: 'pc' + i,
    name: name + ' Example',
    player: '',
    level: 3,
    notes: '',
  }));
  start.memory.maps = [
    ['m-dock', '01 Old Ferry Dock'],
    ['m-hut', '02 Mother Sallow’s Hut'],
  ].map(([id, title]) => ({
    id,
    title,
    image: PNG,
    width: 900,
    height: 600,
    updated: at,
    pins: [],
  }));
  start.memory.foundry = { ...start.memory.foundry, world: 'seventh-bell', follow: true };

  const s = await openSession({
    fixture: save,
    runScreen: 'play',
    width: Number(args.width || 1420),
    height: Number(args.height || 940),
    theme: args.theme === 'light' ? 'light' : 'dark',
  });
  const errors = [],
    fails = [];
  s.win.webContents.on('console-message', (e) => {
    if (e.level === 'error') errors.push(e.message.slice(0, 300));
  });
  const check = (name, ok, detail = '') => {
    console.log((ok ? 'ok  ' : 'FAIL') + ' ' + name + (ok || !detail ? '' : ' · ' + detail));
    if (!ok) fails.push(name);
  };
  const waitFor = async (what, fn, ms = 20000) => {
    const end = Date.now() + ms;
    for (;;) {
      const v = await fn();
      if (v) return v;
      if (Date.now() > end) throw Error('Timed out waiting for ' + what);
      await sleep(60);
    }
  };
  const js = JSON.stringify,
    text = (sel) =>
      s.run(`(document.querySelector(${js(sel)})?.innerText||'').replace(/\\s+/g,' ').trim()`),
    has = (sel) => s.run(`!!document.querySelector(${js(sel)})`),
    title = () => text('.stage-page h2'),
    // The scene on show: its name, whatever is open over it.
    go = () => text('.stage-go'),
    said = () => text('.stage-said'),
    focused = () =>
      s.run("(document.activeElement?.innerText||'').replace(/\\s+/g,' ').trim().slice(0,60)"),
    camp = () => s.state.snapshot.campaigns.find((c) => c.id === start.id),
    recorded = () => camp().events.map((e) => e.text),
    table = () => s.run(`localStorage.getItem('waypoint-scene:${first.id}')||''`),
    // Whether the game's clock runs.
    running = (id = first.id) =>
      s.run(`!!JSON.parse(localStorage.getItem('waypoint-clock:${id}')||'{}').start`);
  // Presses a button of the screen by how its words begin.
  const press = async (label, within = '.play-screen') => {
    await waitFor('“' + label + '” in ' + within, () =>
      s.run(
        `(()=>{const el=[...document.querySelectorAll(${js(within)}+' :is(button,summary)')].filter(b=>b.getClientRects().length).find(b=>b.innerText.replace(/\\s+/g,' ').trim().startsWith(${js(label)}));if(!el)return false;el.focus();el.click();return true})()`,
      ),
    );
    await s.settle(60);
  };
  const key = async (k, mods) => {
    await s.key(k, mods);
    await s.settle(60);
  };
  const menu = async (label) => {
    await press('Session', '.night-name-wrap, .stage-top');
    await press(label, '.night-menu');
  };
  // The button that moves on takes a second press for a slip, so one waits for the last to be past.
  const next = async () => {
    await sleep(720);
    await s.run("document.querySelector('.stage-go').click()");
    await s.settle(60);
  };
  const shot = async (name) => {
    if (out) await s.shot(path.join(out, name + '.png'));
  };

  try {
    await waitFor('the campaign', () => s.state.snapshot?.campaigns?.length);
    // Pair the stand-in world, as scripts/ui-foundry-live.cjs does in full.
    await doStep(s, ['nav', 'Campaign hub']);
    const click = (label, within) =>
      waitFor(label, async () => (await s.clickText(label, { within })) === 'ok');
    await click('Foundry VTT', '.share-export');
    await click('Turn on the live link', '.foundry-live');
    await click('Make a pairing code', '.foundry-live');
    const code = await waitFor('the code', () => text('.foundry-code')),
      W = mockWorld('http://localhost:30000');
    W.load(moduleFiles(link.bridge.status().url).files['scripts/waypoint-bridge.js']);
    W.Hooks.call('init');
    W.Hooks.call('ready');
    W.setCode(code);
    await W.openMenu('waypoint-bridge.pair');
    await waitFor('the world', async () =>
      /Connected/.test(await text('.foundry-live .foundry-pill')),
    );

    // Run opens the Play screen to look at: nothing starts, here or for the players, before the big button is pressed.
    // Counts the small pictures made apart from the page: a real map opened on the page holds it up for a moment.
    await s.run(`window.apart=0;window.Worker=class extends Worker{constructor(...a){super(...a);
      this.addEventListener('message',(e)=>{if(e.data)window.apart++})}};'ok'`);
    await doStep(s, ['nav', 'Session desk']);
    await waitFor('the Play screen', () => has('.play-screen .stage-page'));
    await s.settle(300);
    await shot('00-looking');
    check('Run opens the Play screen on the first scene', (await title()) === 'The old dock');
    check('it says nothing runs yet', /The game isn’t running/.test(await text('.stage-bar')));
    check('nor does it', !(await running()) && W.game.paused && !W.activated.length);
    await press('The rest of Waypoint', '.stage-bar');
    check(
      'it closes to the rest of Waypoint',
      !(await has('.play-screen')) && !(await has('.app.live')) && (await has('.session-hero')),
    );
    await shot('00-desk');

    // Starting the game opens the first scene to read. The table is nowhere yet.
    await press('On the Play screen Start the game', '.session-toolbar');
    await waitFor('the Play screen', () => has('.play-screen .stage-page'));
    await s.settle(300);
    await shot('01-start');
    check('starting the game opens its first scene', (await title()) === 'The old dock');
    check('its clock runs', await running());
    await waitFor('Foundry to let the players move', () => !W.game.paused);
    check('nothing has moved yet', !(await table()) && /^Start with The old dock/.test(await go()));
    check(
      'the rest of the app is out of the way',
      await s.run(
        "['.sidebar','.workspace'].every(q=>getComputedStyle(document.querySelector(q)).visibility==='hidden')",
      ),
    );
    check('a new page is read from its heading', (await focused()) === 'The old dock');
    check(
      'the scene is all there',
      await s.run(
        "['.scene-head','.say-box','.acts','.cast-person','.learn-list','.spotlight','.scene-items'].every(q=>document.querySelector('.play-screen '+q))",
      ),
    );
    // The first scene's picture over its page, and one beside each scene that has a map.
    await waitFor('the pictures', () =>
      s.run(
        "document.querySelectorAll('.scene-head.pictured').length===1&&document.querySelectorAll('.scene-item [style*=\"data:image/webp\"]').length>=2",
      ),
    );
    check('its pictures are made apart from the page', (await s.run('window.apart')) >= 3);

    // One button moves the table and the players' map, and it can be taken back.
    await next();
    check('the button starts the scene', (await table()) === 'Scene 1: The old dock');
    await waitFor('the players’ map', async () =>
      /Players see Old Ferry Dock/.test(await text('.players-map')),
    );
    await waitFor('its map in Foundry', () => W.activated.length > 0);
    check(
      'and Foundry shows its map to the players',
      W.store.Scene.contents.find((d) => d.id === W.activated.at(-1))?.name === '01 Old Ferry Dock',
    );
    check('it says what happens next', /^Next scene Tea at Mother Sallow/.test(await go()));
    check(
      'it can be taken back',
      /Players now see The old dock\. Undo/.test(await said()),
      await said(),
    );
    await press('Undo', '.stage-bar');
    check('taking it back leaves the table where it was', !(await table()));
    await next();

    // The campaign's day: set by hand, and what falls due from the night's own notes and the DM's words.
    const day = () => text('.night-day'),
      due = () => (camp().memory.days?.due || []).filter((d) => !d.done).map((d) => d.text);
    check('the night starts on day one', (await day()) === 'Day 1 morning', await day());
    await press('Day 1', '.stage-top');
    check(
      'the day panel offers what tonight’s notes say is coming',
      /Hushman Tobias Quill walks over.*day 2, evening/.test(await text('.due-list.offered')),
      await text('.due-list.offered'),
    );
    await shot('01-day');
    await press('Evening', '.day-panel');
    check('a press sets the time of day', (await day()) === 'Day 1 evening', await day());
    await press('Next morning', '.day-panel');
    check('or a new day', /^It’s day 2, morning\./.test(await said()), await said());
    await press('Undo', '.stage-bar');
    check('and Undo goes back', (await day()) === 'Day 1 evening', await day());
    await press('Morning', '.day-panel');
    await s.run("document.querySelector('.day-panel .due-form input').focus()");
    await s.setValue('.day-panel .due-form input', 'Bram pays the ferryman in two days');
    await s.settle(60);
    check(
      'the words say when',
      (await text('.day-panel .due-form .day-step')) === 'Day 3',
      await text('.day-panel .due-form'),
    );
    await press('Add', '.day-panel .due-form');
    check('and it is on the list', due().join() === 'Bram pays the ferryman in two days');
    check('with how long is left', /In 2 days, day 3/.test(await text('.due-list')));
    await s.run(
      "[...document.querySelectorAll('.due-list.offered li')].find((l)=>l.innerText.includes('Quill walks over')).querySelector('button').click()",
    );
    await s.settle(60);
    check('one press adds what the notes say', due().length === 2, due().join(' | '));
    check(
      'and it is offered no more',
      !(await text('.due-list.offered')).includes('Quill walks over'),
    );
    await shot('01-day-list');
    await key('Escape');

    // Something they do: read it, record it, take it back.
    await press('Are kind', '.stage-mid');
    check('a choice opens over the scene', (await title()) === 'They are kind');
    check(
      'with the box it says to read',
      /^She folds back the oilskin/.test(await text('.stage-page .say-box')),
      await text('.stage-page .say-box'),
    );
    await key('Escape');
    check('closing it comes back to its button', /^Are kind/.test(await focused()));
    await press('Are rude', '.stage-mid');
    await press('They did this', '.stage-mid');
    const rude = 'They are rude or demand the Heart (The old dock).';
    check('“They did this” writes it down', recorded().at(-1) === rude, recorded().at(-1));
    check('and says so, with a way back', /^Recorded: They are rude.* Undo$/.test(await said()));
    check('the choice is marked', (await title()) === 'The old dock' && (await has('.act.done')));
    check('so is the evening so far', (await text('.so-far')).includes('They are rude'));
    await press('Undo', '.stage-bar');
    check('Undo takes it off the record', !recorded().includes(rude));

    // A choice whose card says it in other words is recorded in the scene's: the card is asked about on the way out.
    await press('Are kind', '.stage-mid');
    await press('They did this', '.stage-mid');
    check(
      'a choice is recorded in the scene’s own words',
      recorded().at(-1) === 'They are kind (The old dock).',
      recorded().at(-1),
    );

    // A dialog over a card closes by itself, and the card then closes to the scene.
    await press('Try to take it', '.stage-mid');
    const card = await title();
    await press('Review first', '.stage-mid');
    await waitFor('the review', () => has('.modal'));
    await key('Escape');
    check(
      'Escape closes one thing at a time',
      !(await has('.modal')) && (await title()) === card,
      await title(),
    );
    await key('Escape');
    check('down to the scene', (await title()) === 'The old dock');

    // Something they learn.
    await s.clickSelector('.learn-list input');
    await s.settle(80);
    const learnt = recorded().at(-1) || '';
    check(
      'a tick writes down what they learned',
      /^They learned: Ila has a bell-Heart/.test(learnt),
    );
    await s.clickSelector('.learn-list input');
    await s.settle(80);
    check('taking the tick away takes it off', !recorded().includes(learnt));
    await press('Undo', '.stage-bar');
    check('and Undo puts it back', recorded().includes(learnt));

    // Another scene can be read without moving anyone.
    const maps = W.activated.length;
    await press('Quill comes', '.stage-list');
    await shot('02-ahead');
    check('a scene opens to read', (await title()) === 'Quill comes for the quota');
    check('the table stays where it is', (await table()) === 'Scene 1: The old dock');
    check('the button says it would move them', /^Take everyone to Quill/.test(await go()));
    await waitFor('the bar to say who sees what', async () =>
      /reading ahead\. Players still see The old dock/.test(await text('.stage-bar')),
    );
    check('reading ahead changes nothing in Foundry', W.activated.length === maps);
    await key('Escape');
    check('Escape comes back to now', (await title()) === 'The old dock');

    // The keys.
    await key('B');
    check('B opens the way back into the scene', await has('.pull-panel'));
    await key('Escape');
    check('Escape closes it', !(await has('.pull-panel')) && (await title()) === 'The old dock');
    await key('/');
    check('/ goes to the box', await s.run("document.activeElement.closest('.find-box')!==null"));
    await s.win.webContents.insertText('n');
    await s.settle(80);
    check('typing there never moves the table', (await table()) === 'Scene 1: The old dock');
    await key('Escape');
    await key('Escape');

    // The box: a person, a card, and words kept as they are.
    const find = async (words) => {
      await s.run("document.querySelector('.find-box input').focus()");
      await s.setValue('.find-box input', words);
      await waitFor('what “' + words + '” finds', () => has('.find-hits li'));
      await s.settle(120);
    };
    await find('mother sallow');
    check(
      'the box finds a person first',
      /^Mother Sallow/.test(await text('.find-hits li')),
      await text('.find-hits'),
    );
    await shot('03-find');
    await key('Enter');
    await waitFor('their page', () => has('.reference-dialog[open]'));
    check(
      'and opens their page over it all',
      /Mother Sallow/.test(await text('.reference-dialog')),
    );
    await key('Escape');
    check(
      'which closes back to the scene',
      !(await has('.reference-dialog')) && (await title()) === 'The old dock',
    );
    await find('they bribe quill');
    await key('Enter');
    check('a card opens on the screen', /^They bribe Quill/.test(await title()), await title());
    await key('Escape');
    await find('the boat was painted green');
    await key('Enter', ['control']);
    check('Ctrl Enter writes the words down', recorded().at(-1) === 'the boat was painted green');

    // A moment to remember, from the keyboard and from its panel.
    const marks = () => (camp().memory.markers || []).map((m) => m.kind + ':' + m.text);
    await key('1', ['alt']);
    check('Alt and a number marks a moment', marks().length === 1, marks().join());
    await press('Undo', '.stage-bar');
    check('which can be taken back', marks().length === 0);
    await press('Mark a moment', '.stage-list');
    await s.win.webContents.insertText('Bram promised a new coat');
    await press('Promise', '.mark-panel');
    check(
      'a note goes with it',
      marks().join() === 'Promise:Bram promised a new coat',
      marks().join(),
    );

    // The whole of the notes, open where the table is.
    await press('Full notes', '.stage-bar');
    await waitFor('the notes', () => has('.plan-guide h5'));
    await s.settle(150);
    const off = await s.run(
      "(()=>{const h=[...document.querySelectorAll('.plan-guide h5')].find(h=>h.textContent.startsWith('Scene 1:'));return h.getBoundingClientRect().top-document.querySelector('.stage-mid').getBoundingClientRect().top})()",
    );
    check('the notes open at the scene', off > 0 && off < 160, 'at ' + Math.round(off));
    await press('Close the notes', '.stage-bar');
    check('and close back to it', (await title()) === 'The old dock');

    // Every other way in, and out by the same key.
    for (const [label, name] of [
      ['All tonight', 'Tonight’s cards'],
      ['Tonight’s fights', 'Tonight’s fights'],
      ['Everything recorded', 'Everything recorded'],
      ['Table card', 'Table card, pins and rules'],
      ['Quick help', 'Quick help'],
    ]) {
      await menu(label);
      await waitFor(name, async () => (await title()) === name);
      await key('Escape');
      check(name + ' opens over the scene and closes back', (await title()) === 'The old dock');
    }
    await menu('Dice');
    await waitFor('the dice', () => has('.modal'));
    await key('Escape');
    check(
      'a dialog closes without closing the scene',
      !(await has('.modal')) && (await title()) === 'The old dock',
    );

    // The next scene asks once about cards that were opened and never recorded.
    await s.clickSelector('.also-ready > button:not(.stage-link)');
    await s.settle(80);
    await key('Escape');
    await key('N');
    check(
      'N moves on',
      (await table()) === 'Scene 2: Tea at Mother Sallow’s'.replace('’', "'"),
      await table(),
    );
    check(
      'the new scene asks about cards left open, and the one “are kind” may have been',
      /happen in The old dock\?.*Speak gently to Ila/.test(await text('.missed-plays')),
      await text('.missed-plays'),
    );
    await shot('04-scene-2');
    const before = recorded().length;
    await s.clickSelector('.missed-plays .button');
    await s.settle(100);
    check('one press records it', recorded().length === before + 1);
    if (await has('.missed-plays')) await press('No', '.missed-plays');
    check('and then it is gone', !(await has('.missed-plays')));

    // An optional scene can be played or passed over.
    check('an optional scene says so', /^Next scene, if you want it The port/.test(await go()));
    await press('Or skip it', '.stage-bar');
    check('or is passed over in one press', /^Scene 4: Quill/.test(await table()), await table());
    check(
      'a scene that says when it happens moves the day on, and says so',
      (await day()) === 'Day 2 evening' && /It’s day 2, evening\. Undo$/.test(await said()),
      (await day()) + ' · ' + (await said()),
    );
    check('what the scene itself brings is off the list', due().length === 1, due().join(' | '));
    await press('Undo', '.stage-bar');
    check(
      'and Undo takes back the scene and the day',
      /^Scene 2/.test(await table()) && (await day()) === 'Day 1 morning' && due().length === 2,
      (await table()) + ' · ' + (await day()),
    );
    await press('Or skip it', '.stage-bar');

    // A fight takes the page over and hands it back.
    await press('Attack him', '.stage-mid');
    await press('Start the fight', '.stage-mid');
    await waitFor('the fight', async () => (await title()) === 'Tonight’s fights');
    await waitFor('its card to record', () =>
      s.run("/They attack Quill/.test(document.querySelector('.stage-room').innerText)"),
    );
    await shot('05-fight');
    await key('Escape');
    check('a fight closes back to what led to it', (await title()) === 'They attack Quill');
    await key('Escape');
    check('and that to its scene', (await title()) === 'Quill comes for the quota');

    // Another part of Waypoint, and back to the same place.
    await press('Lie to him', '.stage-mid');
    await menu('Campaign');
    await waitFor('the way back', async () => !(await has('.play-screen')));
    await click('Back to the game', 'body');
    await waitFor('the game', () => has('.play-screen .stage-page'));
    check(
      'the game is as it was left',
      (await title()) === 'They lie to Quill' || /lie to him/i.test(await title()),
      await title(),
    );
    await key('Escape');

    // The old Run screen, and back.
    await menu('Use the old Run screen');
    await waitFor('the old screen', () => has('.desk-main .tabs'));
    check(
      'the old Run screen is one press away',
      !(await has('.play-screen')) && (await has('.app.live')),
    );
    await click('Use the new Play screen', 'body');
    await waitFor('the new screen', () => has('.play-screen .stage-page'));
    check('and so is this one', /^Scene 4: Quill/.test(await table()));

    // Waypoint closed in the middle of the night opens where it was, and waits for the DM.
    W.game.togglePause(true);
    const shown = W.activated.length;
    await s.reopen();
    await waitFor('the night, opened again', () => has('.play-screen .stage-page'));
    await s.settle(300);
    await shot('06-opened-again');
    check(
      'Waypoint opens on the scene they are in',
      (await title()) === 'Quill comes for the quota',
    );
    check(
      'with the clock stopped',
      !(await running()) && /paused/.test(await text('.night-clock:not(.night-day)')),
    );
    check('and a button to carry on', /^Carry on with Quill comes/.test(await go()), await go());
    await next();
    check('which starts the clock again', await running());
    await waitFor('Foundry to go on', () => !W.game.paused);
    check(
      'and moves nobody',
      /^Scene 4: Quill/.test(await table()) && W.activated.length === shown,
      W.activated.length - shown + ' maps shown',
    );
    check('it can be taken back', /^Carrying on with .* Undo$/.test(await said()), await said());
    await press('Undo', '.stage-bar');
    check('then nothing runs again', !(await running()) && /^Carry on with/.test(await go()));
    await next();
    check('the night goes on', /^(Next scene|That was)/.test(await go()), await go());

    // The end of the night.
    await next();
    check('the last scene offers the end', /End the night/.test(await go()), await go());
    await next();
    check('the night has its own last page', (await title()) === 'The end of the night');
    await shot('06-end');
    check('which leads to the wrap-up', /Wrap up the session/.test(await go()));
    await next();
    await waitFor('the wrap-up', () => has('.finish-session'));
    await shot('07-wrap-up');
    check('the wrap-up opens over it', await has('.play-screen'));
    await key('Escape');
    check('and closes back to it', (await title()) === 'The end of the night');
    await key('Escape');

    // How far each scene runs past the window: down in the middle, and sideways in anything.
    if (await has('.missed-plays')) await press('No', '.missed-plays');
    const scenes = () =>
      s.run(`(async()=>{
        const frames=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))),out=[];
        for(let i=0;i<document.querySelectorAll('.scene-item').length;i++){
          document.querySelectorAll('.scene-item')[i].click();
          await frames();
          const middle=document.querySelector('.stage-mid');
          out.push({
            name:middle.querySelector('h2').textContent,
            down:middle.scrollHeight-middle.clientHeight,
            over:[...middle.children].slice(0,-1).map(e=>e.className).join(),
            wide:[document.documentElement,...document.querySelectorAll('.play-screen, .play-screen > *')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className||'the page')
          });
        }
        return out})()`);
    for (const [width, height] of [
      [1920, 1032],
      [1420, 940],
      [900, 760],
      [850, 650],
    ]) {
      s.resize(width, height);
      await sleep(250);
      const size = ' at ' + width + '×' + height,
        found = await scenes(),
        wide = found.filter((x) => x.wide.length),
        tall = found.filter((x) => x.down > 0);
      check(
        'all five scenes keep to their width' + size,
        found.length === 5 && !wide.length,
        JSON.stringify(wide),
      );
      // The plan's own test: on a full screen, all of Session 1 without scrolling to find anything.
      if (width === 1920) check('and need no scrolling' + size, !tall.length, JSON.stringify(tall));
      if (width === 1920) await shot('07-full-screen');
      if (width === 900) await shot('08-narrow');
      if (width === 850) await shot('09-smallest');
    }
    s.resize(Number(args.width || 1420), Number(args.height || 940));
    await sleep(200);

    // Finishing the night leaves the game, stops its clock and goes on to the next session's prep.
    const scene = (n) =>
      s.run(`document.querySelectorAll('.scene-item')[${n}].click()`).then(() => s.settle(60));
    await scene(3);
    await next();
    check('a scene can be gone back to', /^Scene 4: Quill/.test(await table()), await table());
    await next();
    await next();
    await next();
    await waitFor('the wrap-up', () => has('.finish-session'));
    await s.run("document.querySelector('.finish-session').click()");
    await waitFor('the game to close', async () => !(await has('.play-screen')));
    await waitFor('the finished session', () => camp().sessions[0].done);
    check(
      'finishing stops the clock',
      await s.run(
        `JSON.parse(localStorage.getItem('waypoint-clock:${first.id}')||'{}').start===null`,
      ),
    );
    check(
      'and opens the next session',
      await waitFor('Session 2', () => s.state.snapshot.sessionId === second.id),
    );
    check('with no scene of the finished night to take back', !(await has('.toast-undo')));

    // The next session opens on what happened last time.
    await doStep(s, ['nav', 'Session desk']);
    await waitFor('the next night', () => has('.play-screen .stage-page'));
    await s.settle(300);
    await shot('10-last-time');
    check('the next night opens on last time', (await title()) === 'Last time', await title());
    check(
      'with the day, and what is coming',
      /It’s day 2, (evening|night)/.test(await text('.day-line')) &&
        /Bram pays the ferryman/.test(await text('.day-line')),
      await text('.day-line'),
    );
    check('and waits for its first scene', /^Start with /.test(await go()), await go());
    // One press starts the game and its first scene, and Undo takes both back.
    await next();
    check(
      'which starts the game too',
      (await running(second.id)) && !(await text('.stage-bar')).includes('isn’t running'),
      await text('.stage-bar'),
    );
    await press('Undo', '.stage-bar');
    check(
      'and both are taken back',
      !(await running(second.id)) && /^Start with /.test(await go()),
      await go(),
    );
    check('no console errors', !errors.length, errors.join(' | '));
  } finally {
    if (out && fails.length) await shot('99-failed').catch(() => {});
    s.close();
    await link.stop();
  }
  console.log(
    fails.length ? fails.length + ' failed: ' + fails.join('; ') : 'The Play screen passed.',
  );
  if (fails.length) process.exitCode = 1;
});
