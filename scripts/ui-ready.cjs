// "Are we ready?" at the top of Prep (lib/ready): how each thing stands, and putting right what is missing without leaving
// the page, by mouse and by keyboard. Run on The Seventh Bell.
//   node_modules/electron/dist/electron.exe scripts/ui-ready.cjs [--out <dir>] [--theme light]
const fs = require('node:fs'),
  path = require('node:path');
const { openSession, doStep, fixtureSnapshot, nightTools, run } = require('./ui-harness.cjs');

run(async (args) => {
  const out = args.out ? path.resolve(args.out) : '',
    theme = args.theme === 'light' ? 'light' : 'dark',
    picture =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  if (out) fs.mkdirSync(out, { recursive: true });
  const save = await fixtureSnapshot('seventh-bell-now'),
    start = save.campaigns.find((c) => c.id === save.active),
    first = start.sessions[0];
  save.sessionId = first.id;
  start.memory.maps = ['The old dock', 'The port', 'The Harrow house'].map((title, i) => ({
    id: 'm' + i,
    title,
    image: 'data:image/png;base64,' + picture,
    width: 1,
    height: 1,
    pins: [],
    updated: '',
  }));
  start.memory.tokens = ['Hushman', 'Mother Sallow'].map((name, i) => ({
    id: 't' + i,
    name,
    image: 'data:image/png;base64,' + picture,
    updated: '',
  }));
  // Somebody the DM made up for the first scene, who has no numbers.
  start.memory.pages.push({
    ...start.memory.pages.find((p) => p.kind === 'NPC'),
    id: 'made-up',
    title: 'Brannoc Example',
    aliases: '',
    body: '- **Role:** Sells eels',
    history: [],
  });
  start.memory.guests = [
    { id: 'made-up', sessionId: first.id, scene: 'Scene 1: The old dock', date: '' },
  ];
  const s = await openSession({ fixture: save, theme });
  const { check, errors, fails, has, key, press, shot, text, waitFor } = nightTools(s, out);
  const memory = () => s.state.snapshot.campaigns.find((c) => c.id === start.id).memory,
    part = (name) =>
      s.run(
        `([...document.querySelectorAll('.ready-parts button')].find(b=>b.innerText.startsWith(${JSON.stringify(name)}))?.innerText||'').replace(/\\s+/g,' ')`,
      ),
    rows = () =>
      s.run("[...document.querySelectorAll('.ready-list > li strong')].map(e=>e.innerText)"),
    pick = (label, value) =>
      s.run(
        `(()=>{const e=document.querySelector(${JSON.stringify('.ready select[aria-label=' + JSON.stringify(label) + ']')});Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.focus();e.dispatchEvent(new Event('change',{bubbles:true}))})()`,
      ),
    choose = (label, name, type = 'image/png') =>
      s.run(
        `(()=>{const i=document.querySelector(${JSON.stringify('.ready input[aria-label=' + JSON.stringify(label) + ']')});const d=new DataTransfer();d.items.add(new File([Uint8Array.from(atob('${picture}'),c=>c.charCodeAt(0))],${JSON.stringify(name)},{type:'${type}'}));i.files=d.files;i.focus();i.dispatchEvent(new Event('change',{bubbles:true}))})()`,
      ),
    focused = () =>
      s.run(
        "document.activeElement===document.body?'':(document.activeElement.getAttribute('aria-label')||document.activeElement.innerText).replace(/\\s+/g,' ')",
      );
  try {
    await doStep(s, ['nav', 'Foresight']);
    await waitFor('the list', () => has('.ready-parts'));
    check('it asks at the top of Prep', (await text('.ready h2')) === 'Are we ready?');
    check(
      'how each thing stands',
      (await part('Maps')) === 'Maps 3 of 5 have none' &&
        (await part('Stat blocks')) === 'Stat blocks 1 has none' &&
        /have none$/.test(await part('Token pictures')) &&
        (await part('May clash')) === 'May clash Nothing' &&
        (await part('Backup')) === 'Backup Not set up yet',
      [await part('Maps'), await part('Stat blocks'), await part('May clash')].join(' / '),
    );
    await shot('01-prep');

    // Maps: one picked, one that needs none, one found by its name.
    await press('Maps', '.ready');
    check(
      'every scene, with the map it has',
      (await rows()).length === 5 && /Found by its name/.test(await text('.ready-list')),
    );
    await pick("Map for Scene 2: Tea at Mother Sallow's", 'm2');
    await pick('Map for Scene 4: Quill comes for the quota', '');
    await waitFor('one left', async () => (await part('Maps')) === 'Maps 1 of 5 has none');
    await shot('02-maps');
    await pick('Map for Scene 5: Night on the Old Shore', 'm2');
    await waitFor('all set', async () => (await part('Maps')) === 'Maps Every scene is set');
    check('and it is kept', Object.keys(memory().foundry.sceneMaps).length === 3);

    // Stat blocks: the DM's own person gets one.
    await press('Stat blocks', '.ready');
    check(
      'who has none, and where they are',
      /^Brannoc Example Scene 1 /.test(await text('.ready-list')),
      await text('.ready-list'),
    );
    await shot('03-stats');
    await pick('Stat block for Brannoc Example', 'Commoner');
    await waitFor(
      'it set',
      async () => (await part('Stat blocks')) === 'Stat blocks Everyone is set',
    );
    const page = () => memory().pages.find((p) => p.id === 'made-up').body;
    await waitFor('it saved', () => /Commoner/.test(page()));
    check(
      'it goes on their page',
      page() === '- **Role:** Sells eels\n\n**Stat block:** Commoner (CR 0).',
      page(),
    );
    check(
      'the keyboard is left on the part it was',
      /^Stat blocks/.test(await focused()),
      await focused(),
    );
    await press('Undo', '.toast');
    await waitFor(
      'it taken back',
      async () => (await part('Stat blocks')) === 'Stat blocks 1 has none',
    );
    await press('Not needed', '.ready-list');
    await waitFor(
      'it let go',
      async () => (await part('Stat blocks')) === 'Stat blocks Everyone is set',
    );

    // Pictures: one added, one not needed, and then the rest.
    await press('Token pictures', '.ready');
    const missing = await rows();
    check(
      'who has no picture, those who fight first',
      missing[0] === 'Brine Annet' &&
        !missing.some((n) => n.startsWith('Hushman')) &&
        missing.includes('Ila Harrow'),
      missing.join(', '),
    );
    await shot('04-pictures');
    await choose('Picture for ' + missing[0], 'anything.png');
    await waitFor('it added', async () => !(await rows()).includes(missing[0]));
    await waitFor('it saved, named for them and not for its file', () =>
      memory().tokens.some((t) => t.name === missing[0]),
    );
    check(
      'and the next one has the keyboard',
      (await focused()) === 'Picture for ' + missing[1],
      await focused(),
    );
    await choose('Picture for ' + missing[1], 'notes.txt', 'text/plain');
    await waitFor('why not', () => has('.toast.error, .error-banner, [role="alert"]'));
    check('a file that isn’t a picture is refused', (await rows()).includes(missing[1]));
    await press('None of these need one', '.ready');
    await waitFor(
      'all set',
      async () => (await part('Token pictures')) === 'Token pictures Everyone is set',
    );
    check('and it is kept', memory().unneeded.length === missing.length);

    // The backup is one press away.
    await press('Backup', '.ready');
    await waitFor('its settings', () => has('.modal .backup'));
    s.state.backupTo = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'waypoint-ui-store-'));
    await press('Choose a folder', '.modal .backup');
    await waitFor('the first copy', async () =>
      /Last backed up/.test(await text('.modal .backup')),
    );
    await key('Escape');
    check(
      'everything is there',
      (await text('.ready h2')) === 'Ready to play',
      await text('.ready'),
    );
    await shot('05-ready');

    // A scene of this session that was renamed, and left its map behind, shows here and is put right from here.
    memory().foundry.sceneMaps[first.id + ':Scene 3: The port by night'] = 'm1';
    await s.reopen();
    await waitFor('the app', () => has('.session-guide'));
    await doStep(s, ['nav', 'Foresight']);
    await waitFor(
      'the clash',
      async () => (await part('May clash')) === 'May clash 1 in this session',
    );
    await press('May clash', '.ready');
    await waitFor('what it is', async () =>
      /no longer has the scene “The port by night”, which had the map The port/.test(
        await text('.modal'),
      ),
    );
    await shot('06-clash');
    await press('Move', '.modal');
    await waitFor('the map in its scene', () =>
      Object.keys(memory().foundry.sceneMaps).includes(first.id + ':Scene 3: The port'),
    );
    await key('Escape');
    check(
      'a scene that left its map behind is put right from here',
      (await part('May clash')) === 'May clash Nothing' ||
        (await text('.ready h2')) === 'Ready to play',
      await text('.ready'),
    );

    await doStep(s, ['nav', 'Session desk']);
    check('it is only on Prep', !(await has('.ready')));
    check('no errors in the window', !errors.length, errors.join(' / '));
  } finally {
    if (out && fails.length) await shot('90-failed').catch(() => {});
    if (s.state.backupTo) fs.rmSync(s.state.backupTo, { recursive: true, force: true });
    s.close();
  }
  console.log(
    fails.length ? fails.length + ' failed: ' + fails.join('; ') : '“Are we ready?” passed.',
  );
  if (fails.length) process.exitCode = 1;
});
