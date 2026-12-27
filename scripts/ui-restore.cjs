// Restore points in AI & backups: rows list the saved campaigns, Restore copy adds copies without touching existing campaigns, and failures are reported.
// A save that is refused says why, and a save that can't be opened offers the restore points in its place.
//   node_modules/electron/dist/electron.exe scripts/ui-restore.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const { openSession, doStep, run, sleep } = require('./ui-harness.cjs');
run(async () => {
  const s = await openSession({ fixture: 'seventh-bell' });
  for (let i = 0; i < 50 && !s.state.snapshot?.campaigns?.length; i++) await sleep(100);
  const before = s.state.snapshot.campaigns.map((c) => ({
    id: c.id,
    name: c.name,
    sessions: c.sessions.length,
  }));
  await doStep(s, ['click', 'AI & backups']);
  for (let i = 0; i < 50; i++) {
    if (await s.run("document.querySelectorAll('.restore-list li').length===2")) break;
    await sleep(100);
  }
  const rows = await s.run(
    "[...document.querySelectorAll('.restore-list li')].map(li=>li.innerText.replace(/\\s+/g,' ').trim())",
  );
  assert.equal(rows.length, 2, 'Two restore points listed: ' + JSON.stringify(rows));
  assert.match(rows[0], /^Today \d/);
  assert.match(rows[1], /^Yesterday \d/);
  assert(
    rows[0].includes('Before further edits') && rows[1].includes('When Waypoint opened'),
    'Reasons shown: ' + rows,
  );
  assert(rows[0].includes(before[0].name), 'Campaign names shown: ' + rows[0]);
  const label = await s.run(
    "document.querySelector('.restore-list li button').getAttribute('aria-label')",
  );
  assert.match(label, /^Restore copy of the campaigns saved Today /);
  assert.equal(
    await s.run("document.activeElement.closest('.modal')!==null"),
    true,
    'Focus stays in the dialog',
  );
  await s.run("document.querySelector('.restore-list li button').click()");
  for (let i = 0; i < 50; i++) {
    if (s.state.snapshot.campaigns.length === before.length * 2) break;
    await sleep(100);
  }
  const after = s.state.snapshot.campaigns;
  assert.equal(after.length, before.length * 2, 'Restored campaigns are added');
  assert.deepEqual(
    after
      .slice(0, before.length)
      .map((c) => ({ id: c.id, name: c.name, sessions: c.sessions.length })),
    before,
    'Existing campaigns are unchanged',
  );
  const added = after.slice(before.length);
  assert(
    added.every(
      (c, i) =>
        /^.+ \(restored Today \d{1,2}:\d{2}.*\)$/.test(c.name) &&
        c.name.startsWith(before[i].name) &&
        !before.some((b) => b.id === c.id),
    ),
    'Copies are renamed with new ids: ' + added.map((c) => c.name),
  );
  assert.equal(s.state.snapshot.active, added[0].id, 'The first restored copy opens');
  await sleep(300);
  assert.equal(
    await s.run("!!document.querySelector('.modal')"),
    false,
    'The dialog closes after restoring',
  );
  const notice = await s.run(
    "document.querySelector('.app>.sr-only[role=status]')?.textContent||''",
  );
  assert.match(notice, /campaigns? from Today .* restored as separate copies\./);
  // A point that cannot be read reports an error and changes nothing.
  const count = s.state.snapshot.campaigns.length;
  s.state.restoreFail = true;
  await doStep(s, ['click', 'AI & backups']);
  for (let i = 0; i < 50; i++) {
    if (await s.run("document.querySelectorAll('.restore-list li').length===2")) break;
    await sleep(100);
  }
  await s.run("document.querySelector('.restore-list li button').click()");
  await sleep(400);
  assert.match(
    await s.run("document.querySelector('.alert[role=alert]')?.textContent||''"),
    /no longer available/,
    'The failure is reported',
  );
  assert.equal(
    await s.run("!!document.querySelector('.modal')"),
    true,
    'The dialog stays open after a failure',
  );
  assert.equal(s.state.snapshot.campaigns.length, count, 'A failed restore changes nothing');
  await s.key('Escape');
  await sleep(200);

  // A save the store refuses says which field is in the way.
  s.state.saveError =
    'Campaign data is invalid (“Test” memory.rewards[0].gp: Number must be less than or equal to 1000000).';
  await doStep(s, ['nav', 'Campaign']);
  await sleep(200);
  assert.equal(await s.setValue('#main textarea', 'A premise that cannot be saved yet.'), 'ok');
  await sleep(600);
  assert.match(
    await s.run("document.querySelector('.alert[role=alert]')?.textContent||''"),
    /^Could not save your campaign: Campaign data is invalid \(“Test” memory\.rewards\[0\]\.gp: .+\)\. Export a backup/,
  );
  s.close();

  // A last save that can't be opened leaves a way in: a restore point opens in its place, under its own name.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'waypoint-restore-')),
    broken = path.join(dir, 'broken.json'),
    good = s.state.restorePoint || s.state.snapshot;
  fs.writeFileSync(
    broken,
    JSON.stringify({
      ...good,
      campaigns: good.campaigns.slice(0, 1).map((c) => ({ ...c, sessions: [] })),
    }),
  );
  const r = await openSession({ fixture: broken });
  try {
    const opening = () => r.run("document.querySelector('.app-opening')?.innerText||''");
    for (let i = 0; i < 50 && !/Open an earlier copy/.test(await opening()); i++) await sleep(100);
    assert.match(await opening(), /Your last save could not be opened \(“.+” sessions: /);
    for (let i = 0; i < 50; i++) {
      if (await r.run("document.querySelectorAll('.restore-list li').length===2")) break;
      await sleep(100);
    }
    const openFirst = () => r.run("document.querySelector('.restore-list li button').click()");
    await openFirst();
    await sleep(300);
    assert.match(await opening(), /This is not a valid Waypoint backup/, 'A bad copy is refused');
    r.state.restorePoint = { ...good, campaigns: good.campaigns.slice(0, 1) };
    if (process.argv.includes('--shot'))
      await r.shot(path.resolve(process.argv[process.argv.indexOf('--shot') + 1]));
    await openFirst();
    for (let i = 0; i < 50 && !(await r.run("!!document.querySelector('.sidebar')")); i++)
      await sleep(100);
    await sleep(600);
    const [opened] = r.state.snapshot.campaigns;
    assert.deepEqual(
      [r.state.snapshot.campaigns.length, opened.id, opened.name, opened.sessions.length],
      [1, good.campaigns[0].id, good.campaigns[0].name, good.campaigns[0].sessions.length],
      'The restore point is saved in place of the broken save',
    );
    assert.match(await r.run("document.querySelector('.save-status').innerText"), /All changes/);
    assert.equal(await r.run("!!document.querySelector('.alert[role=alert]')"), false);
  } finally {
    r.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
  console.log(
    'Restore points UI passed: rows show time, reason and campaigns; Restore copy adds renamed copies, keeps existing campaigns, opens the copy, closes the dialog and announces the result; a refused save says why; a save that cannot be opened offers its restore points.',
  );
});
