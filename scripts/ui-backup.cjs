// The automatic backup in the window: picking a folder, when it last ran, getting a copy back, a copy opened from a file,
// a folder that isn't there any more, and stopping. The harness runs the app's own backup on temporary folders.
//   node_modules/electron/dist/electron.exe scripts/ui-backup.cjs [--out <dir>] [--theme light]
const fs = require('node:fs'),
  os = require('node:os'),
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
  const out = args.out ? path.resolve(args.out) : '';
  if (out) fs.mkdirSync(out, { recursive: true });
  const save = await fixtureSnapshot('seventh-bell'),
    camp = save.campaigns.find((c) => c.id === save.active),
    picture =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  camp.memory.maps = [
    { id: 'm', title: 'The dock', image: picture, width: 1, height: 1, pins: [], updated: '' },
  ];
  const picked = fs.mkdtempSync(path.join(os.tmpdir(), 'waypoint-ui-store-')),
    folder = path.join(picked, 'Waypoint backups');
  const s = await openSession({ fixture: save, theme: args.theme === 'light' ? 'light' : 'dark' });
  const { check, errors, fails, has, key, press, shot, text, waitFor } = nightTools(s, out);
  const saved = () => s.state.snapshot.campaigns,
    side = () => text('.dm-avatar small'),
    open = async () => {
      await doStep(s, ['click', 'AI & backups']);
      await waitFor('the panel', () => has('.modal .backup'));
      await s.settle(120);
    },
    copies = () => fs.readdirSync(folder).filter((n) => n.endsWith('.json'));
  try {
    await waitFor('the app', () => has('.app .dm-avatar'));
    check(
      'off, it says only where the save is',
      (await side()) === 'Saved on this computer',
      await side(),
    );
    await open();
    check(
      'it says what it is for, and offers OneDrive',
      /only on this computer/.test(await text('.backup')) &&
        /Back up to OneDrive.*Choose a folder/.test(await text('.backup .modal-actions')),
      await text('.backup'),
    );
    await shot('01-off');
    s.state.backupTo = picked;
    await press('Choose a folder', '.backup');
    await waitFor('the first copy', async () => /Last backed up/.test(await text('.backup')));
    check(
      'it says when and where',
      /Last backed up today at .+, to .+ › Waypoint backups\. Nothing has changed since\./.test(
        await text('.backup-last'),
      ),
      await text('.backup-last'),
    );
    check(
      'one copy, with the map beside it',
      copies().length === 1 && fs.readdirSync(path.join(folder, 'Pictures')).length === 1,
    );
    await shot('02-on');
    await key('Escape');
    check('the sidebar says so', (await side()) === 'Backed up today', await side());

    // A change, and the copy that has it.
    await doStep(s, ['nav', 'Party & preferences']);
    await s.settle(200);
    s.state.today = Date.now() + 86400000;
    await s.run(
      "(()=>{const t=[...document.querySelectorAll('main textarea')][0];t.focus();const set=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set;set.call(t,'Four friends and a goat');t.dispatchEvent(new Event('input',{bubbles:true}))})()",
    );
    await waitFor('the change saved', () =>
      JSON.stringify(saved()).includes('Four friends and a goat'),
    );
    await open();
    await waitFor(
      'the status',
      async () => !/Nothing has changed/.test(await text('.backup-last')),
    );
    await press('Back up now', '.backup');
    await waitFor('the second copy', () => copies().length === 2);
    await waitFor('the list', async () => /2 copies to go back to/.test(await text('.backup')));
    await s.run("document.querySelector('.backup-copies summary').click()");
    await s.settle(120);
    check(
      'each copy has its day',
      (await s.run("document.querySelectorAll('.backup-copies li').length")) === 2,
    );
    await shot('03-copies');

    // Getting the older one back.
    const before = saved().length;
    await s.run("document.querySelectorAll('.backup-copies li button')[1].click()");
    await waitFor('the copy to come in', () => saved().length === before * 2);
    const added = saved().slice(before);
    check(
      'it comes in beside the campaigns there are, with its map',
      added.every((c) => /\(backed up .+\)$/.test(c.name)) &&
        added.some((c) => c.memory.maps?.[0]?.image === picture) &&
        !JSON.stringify(added).includes('Four friends and a goat'),
      added.map((c) => c.name).join(', '),
    );
    check('and the dialog closes', !(await has('.modal')));

    // The same copy opened from its file, on a computer that has no such folder chosen.
    await open();
    await press('Stop', '.backup');
    await waitFor('off again', async () => /Choose a folder/.test(await text('.backup')));
    check('stopping leaves the copies', copies().length === 2);
    const slim = fs.readFileSync(path.join(folder, copies().sort()[0]), 'utf8'),
      were = saved().length;
    check('a copy on its own has no pictures', !slim.includes('data:image'));
    await s.run(
      `(()=>{const i=[...document.querySelectorAll('input[type=file]')].find(i=>/json/.test(i.accept));const d=new DataTransfer();d.items.add(new File([${JSON.stringify(slim)}],'x.json',{type:'application/json'}));i.files=d.files;i.dispatchEvent(new Event('change',{bubbles:true}))})()`,
    );
    await waitFor('the import', () => saved().length > were);
    check(
      'a copy opened from its file has its map again',
      saved()
        .slice(were)
        .some((c) => /\(imported\)$/.test(c.name) && c.memory.maps?.[0]?.image === picture),
    );

    // The drive it was on is gone.
    if (await has('.modal')) await key('Escape');
    await open();
    await press('Back up to OneDrive', '.backup');
    await waitFor('on again', async () => /Last backed up/.test(await text('.backup')));
    fs.renameSync(picked, picked + '-away');
    await key('Escape');
    await doStep(s, ['nav', 'Party & preferences']);
    await s.run(
      "(()=>{const t=[...document.querySelectorAll('main textarea')][0];t.focus();const set=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set;set.call(t,'Four friends and two goats');t.dispatchEvent(new Event('input',{bubbles:true}))})()",
    );
    await waitFor('that saved', () => JSON.stringify(saved()).includes('two goats'));
    await open();
    await press('Back up now', '.backup');
    await waitFor('the trouble', () => has('.backup .error-text'));
    check(
      'it says what is wrong, in words',
      /It hasn’t worked since .+\. The folder isn’t there: .*Waypoint backups/.test(
        await text('.backup .error-text'),
      ),
      await text('.backup .error-text'),
    );
    await shot('04-trouble');
    await key('Escape');
    check('and so does the sidebar', (await side()) === 'Saved, but not backed up', await side());
    fs.renameSync(picked + '-away', picked);
    await open();
    await press('Back up now', '.backup');
    await waitFor('all well', async () => /Last backed up/.test(await text('.backup')));
    check('it goes on once the folder is back', !(await has('.backup .error-text')));
    await key('Escape');
    await sleep(200);
    check('no errors in the window', !errors.length, errors.join(' / '));
  } catch (e) {
    await shot('90-failed').catch(() => {});
    throw e;
  } finally {
    fs.rmSync(picked, { recursive: true, force: true });
    fs.rmSync(picked + '-away', { recursive: true, force: true });
  }
  console.log(
    fails.length
      ? fails.length + ' failed: ' + fails.join('; ')
      : 'The automatic backup in the window passed.',
  );
  if (fails.length) process.exitCode = 1;
});
