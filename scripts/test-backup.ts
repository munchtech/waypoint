// Checks of the automatic backup (desktop/backup.ts) on temporary folders, with the app's own store behind it: what it
// writes, when, what it clears away, and getting a copy back. Run `node .sites-runtime/backup-tests/test-backup.mjs` after
// build-desktop.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Backup, DAYS, MONTHS, outdated } from '../desktop/backup';
import { CampaignStore } from '../desktop/campaign-store';
import { copyDay, dayWords, folderWords } from '../lib/backup';
import { demo, validateCampaign, type Campaign } from '../lib/campaign';
import { emptyMemory } from '../lib/memory';
import { picturesApart } from '../lib/pictures';

let failures = 0;
const made: string[] = [],
  stores: CampaignStore[] = [];
function test(name: string, fn: () => void) {
  try {
    fn();
    console.log('ok   ' + name);
  } catch (e) {
    failures++;
    console.log('FAIL ' + name + '\n     ' + (e instanceof Error ? e.stack : String(e)));
  }
}
const folder = (name: string) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'waypoint-backup-' + name + '-'));
    made.push(dir);
    return dir;
  },
  picture = (type: string) =>
    'data:image/' + type + ';base64,' + crypto.randomBytes(3000).toString('base64'),
  [harbour, reef, eel] = [picture('webp'), picture('jpeg'), picture('png')],
  map = (id: string, image: string) => ({
    id,
    title: 'Map ' + id,
    image,
    width: 40,
    height: 30,
    pins: [],
    updated: '2026-12-26',
  }),
  saveOf = (name: string, change: Partial<Campaign> = {}) => ({
    version: 2,
    campaigns: [
      {
        ...demo,
        name,
        memory: {
          ...emptyMemory(),
          maps: [map('harbour', harbour), map('reef', reef)],
          tokens: [{ id: 't1', name: 'Memory-Eel', image: eel, updated: '2026-12-26' }],
        },
        ...change,
      } as Campaign,
    ],
    active: demo.id,
    sessionId: demo.sessions[0].id,
  }),
  day = (d: number, hour = 20, month = 11) => new Date(2026, month, d, hour).getTime();
// A Waypoint on its own computer: a store with a save in it, and a clock that can be moved.
function waypoint(name = 'The Hollow Crown') {
  const data = folder('data'),
    store = new CampaignStore(data);
  stores.push(store);
  store.save(saveOf(name));
  const clock = { now: day(1) },
    open = () =>
      new Backup(
        data,
        () => store,
        () => clock.now,
      );
  return { data, store, clock, open, backup: open() };
}
const names = (dir: string) => fs.readdirSync(dir).sort(),
  text = (...at: string[]) => fs.readFileSync(path.join(...at), 'utf8');

test('nothing is written until a folder is picked', () => {
  const { data, backup } = waypoint();
  assert.equal(backup.run(), false);
  assert.deepEqual(backup.status(), {
    folder: '',
    last: undefined,
    current: false,
    failed: undefined,
    copies: [],
  });
  assert.ok(!names(data).includes('backup.json'));
});
test('a copy a day, with each picture once', () => {
  const { store, clock, open, backup } = waypoint(),
    picked = folder('picked');
  assert.equal(backup.choose(picked), true);
  const to = path.join(picked, 'Waypoint backups'),
    pictures = path.join(to, 'Pictures');
  assert.equal(backup.folder, to);
  assert.deepEqual(names(to), ['About these files.txt', 'Pictures', 'Waypoint 2026-12-01.json']);
  assert.deepEqual(
    names(pictures)
      .map((n) => n.split('.')[1])
      .sort(),
    ['jpg', 'png', 'webp'],
  );
  assert.ok(!/data:image/.test(text(to, 'Waypoint 2026-12-01.json')), 'the copy itself is small');
  assert.deepEqual(
    names(pictures).map((n) => fs.readFileSync(path.join(pictures, n)).length),
    [3000, 3000, 3000],
    'a picture is a file any program opens',
  );
  assert.equal(backup.status().current, true);
  // Nothing changed: nothing is written, however often it runs, and the date stays that of the copy.
  const before = fs.statSync(path.join(to, 'Waypoint 2026-12-01.json')).mtimeMs;
  clock.now = day(3);
  assert.equal(backup.run(), true);
  assert.deepEqual(
    backup.status().copies.map((c) => c.day),
    ['2026-12-01'],
  );
  assert.equal(fs.statSync(path.join(to, 'Waypoint 2026-12-01.json')).mtimeMs, before);
  assert.equal(backup.status().last, day(1));
  // A change makes that day's copy, and another the same day takes its place.
  store.save(saveOf('Second'));
  assert.equal(backup.status().current, false);
  backup.run();
  clock.now = day(3, 23);
  store.save(saveOf('Third'));
  backup.run();
  assert.deepEqual(
    backup.status().copies.map((c) => c.name),
    ['Waypoint 2026-12-03.json', 'Waypoint 2026-12-01.json'],
  );
  assert.match(text(to, 'Waypoint 2026-12-03.json'), /"Third"/);
  assert.equal(names(pictures).length, 3);
  assert.ok(!names(to).some((n) => n.endsWith('.part')));
  // The next time Waypoint opens it goes on where it was.
  assert.equal(open().status().last, day(3, 23));
  assert.equal(open().status().current, true);
});
test('a copy comes back whole', () => {
  const { store, backup } = waypoint();
  backup.choose(folder('back'));
  const { document, missing } = backup.read('Waypoint 2026-12-01.json');
  assert.equal(missing, 0);
  assert.equal(JSON.stringify(document), JSON.stringify(store.read()));
  // A picture that is gone or was left half written: from this computer's save if it is there, and blank if not.
  const pictures = path.join(backup.folder, 'Pictures'),
    [one, two] = names(pictures);
  fs.rmSync(path.join(pictures, one));
  fs.writeFileSync(path.join(pictures, two), 'half');
  assert.equal(backup.read('Waypoint 2026-12-01.json').missing, 0);
  const elsewhere = new Backup(folder('new-pc'), () => null);
  elsewhere.choose(backup.folder);
  const other = elsewhere.read('Waypoint 2026-12-01.json');
  assert.equal(other.missing, 2);
  assert.equal(picturesApart(other.document).length, 0);
  assert.ok(validateCampaign((other.document as { campaigns: unknown[] }).campaigns[0]));
});
test('one opened from its file has its pictures beside it', () => {
  const { store, backup } = waypoint();
  backup.choose(folder('sent'));
  const file = path.join(backup.folder, 'Waypoint 2026-12-01.json'),
    slim: unknown = JSON.parse(text(file)),
    // A new computer, with no folder picked and none of the pictures.
    there = new Backup(folder('other-pc'), () => null);
  assert.equal(there.fill(slim).missing, 3);
  const whole = there.fill(slim, file);
  assert.equal(whole.missing, 0);
  assert.equal(JSON.stringify(whole.document), JSON.stringify(store.read()));
  // One that isn't the picture the copy names is never taken for it.
  const pictures = path.join(backup.folder, 'Pictures');
  fs.writeFileSync(path.join(pictures, names(pictures)[0]), 'something else');
  assert.equal(there.fill(slim, file).missing, 1);
  // Beside the file or in the folder picked, whichever has a good one.
  there.choose(folder('picked-there'));
  const mine = path.join(there.folder, 'Pictures');
  fs.mkdirSync(mine, { recursive: true });
  for (const name of names(pictures).slice(1))
    fs.copyFileSync(path.join(pictures, name), path.join(mine, name));
  assert.equal(there.fill(slim, path.join(folder('alone'), 'copy.json')).missing, 1);
});
test('only its own copies are read', () => {
  const { data, backup } = waypoint();
  backup.choose(folder('names'));
  for (const name of [
    '',
    '../backup.json',
    path.join(data, 'backup.json'),
    'Waypoint 2026-12-01.json/..',
  ])
    assert.throws(() => backup.read(name), /isn’t one of/, name);
  assert.throws(() => backup.read('Waypoint 2026-11-01.json'), /isn’t there/);
  fs.writeFileSync(path.join(backup.folder, 'Waypoint 2026-11-02.json'), '{"campaigns":[');
  assert.throws(() => backup.read('Waypoint 2026-11-02.json'), /could not be read/);
});
test('two weeks of days stay, then one a month', () => {
  const name = (d: Date) =>
      'Waypoint ' +
      [d.getFullYear(), d.getMonth() + 1, d.getDate()]
        .map((n) => String(n).padStart(2, '0'))
        .join('-') +
      '.json',
    all = Array.from({ length: 800 }, (_, i) => name(new Date(2026, 11, 30 - i, 12))),
    old = new Set(outdated(all)),
    kept = all.filter((n) => !old.has(n));
  assert.deepEqual(kept.slice(0, DAYS), all.slice(0, DAYS));
  assert.deepEqual(
    kept.slice(DAYS).map((n) => n.slice(9, 19)),
    [
      '2026-11-30',
      '2026-10-31',
      '2026-09-30',
      '2026-08-31',
      '2026-07-31',
      '2026-06-30',
      '2026-05-31',
      '2026-04-30',
      '2026-03-31',
      '2026-02-28',
      '2026-01-31',
    ],
  );
  assert.equal(kept.length, DAYS + MONTHS - 1);
  assert.deepEqual(outdated(['notes.json', 'Waypoint 2026-1-1.json']), []);
  // And run for real: a change a day for a month.
  const { store, clock, backup } = waypoint();
  backup.choose(folder('month'));
  for (let d = 2; d <= 31; d++) {
    clock.now = day(d);
    store.save(saveOf('Day ' + d));
    backup.run();
  }
  assert.equal(backup.status().copies.length, DAYS);
  assert.equal(backup.status().copies[0].day, '2026-12-31');
});
test('another computer’s copies are never touched', () => {
  const mine = waypoint('Mine'),
    theirs = waypoint('Theirs'),
    shared = folder('shared');
  mine.backup.choose(shared);
  theirs.backup.choose(path.join(shared, 'Waypoint backups'));
  assert.equal(theirs.backup.folder, mine.backup.folder);
  const to = mine.backup.folder;
  assert.match(text(to, 'Waypoint 2026-12-01.json'), /"Mine"/);
  assert.match(text(to, 'Waypoint 2026-12-01 (2).json'), /"Theirs"/);
  theirs.store.save(saveOf('Theirs again'));
  theirs.backup.run();
  assert.match(text(to, 'Waypoint 2026-12-01.json'), /"Mine"/);
  assert.match(text(to, 'Waypoint 2026-12-01 (2).json'), /"Theirs again"/);
  for (let d = 2; d <= 28; d++) {
    theirs.clock.now = day(d);
    theirs.store.save(saveOf('Theirs ' + d));
    theirs.backup.run();
  }
  assert.ok(names(to).includes('Waypoint 2026-12-01.json'));
  assert.ok(!names(to).includes('Waypoint 2026-12-01 (2).json'));
  // Files that aren't Waypoint's are left alone too.
  fs.writeFileSync(path.join(to, 'my notes.txt'), 'mine');
  theirs.backup.run();
  assert.equal(text(to, 'my notes.txt'), 'mine');
});
test('a drive that isn’t there is said, and is put right when it is back', () => {
  const { store, clock, backup, open } = waypoint(),
    drive = folder('drive');
  backup.choose(drive);
  store.save(saveOf('Changed'));
  const away = drive + '-away';
  fs.renameSync(drive, away);
  made.push(away);
  clock.now = day(4);
  assert.equal(backup.run(), false);
  assert.match(backup.status().failed!.why, /^The folder isn’t there: .*Waypoint backups$/);
  assert.ok(!fs.existsSync(drive), 'it makes nothing where the drive was');
  clock.now = day(6);
  backup.run();
  assert.equal(open().status().failed!.at, day(4), 'since when is kept');
  assert.deepEqual(backup.status().copies, []);
  fs.renameSync(away, drive);
  assert.equal(backup.run(), true);
  assert.equal(backup.status().failed, undefined);
  assert.equal(backup.status().copies.length, 2);
  // The folder itself cleared out by hand: it is made again, pictures and all.
  fs.rmSync(backup.folder, { recursive: true });
  assert.equal(backup.run(), true);
  assert.equal(names(path.join(backup.folder, 'Pictures')).length, 3);
});
test('stopping leaves the copies, and a new folder starts afresh', () => {
  const { backup, data } = waypoint(),
    first = folder('first'),
    second = folder('second');
  backup.choose(first);
  const was = backup.folder;
  backup.choose(second);
  assert.equal(names(backup.folder).length, 3);
  assert.equal(names(was).length, 3);
  backup.stop();
  assert.equal(backup.status().folder, '');
  assert.equal(names(path.join(second, 'Waypoint backups')).length, 3);
  assert.throws(() => backup.choose(path.join(first, 'not there')), /isn’t there/);
  assert.equal(backup.folder, '');
  fs.writeFileSync(path.join(data, 'backup.json'), 'broken');
  assert.equal(new Backup(data, () => null).folder, '');
});
test('it reads like speech', () => {
  const now = day(30, 9);
  assert.equal(dayWords(day(30, 1), now), 'today');
  assert.equal(dayWords(day(29, 23), now), 'yesterday');
  assert.match(dayWords(day(26), now), /^on \p{L}+$/u);
  assert.match(dayWords(day(3), now), /^on .*3/);
  assert.equal(
    folderWords('C:\\Users\\somebody\\OneDrive\\Waypoint backups'),
    'OneDrive › Waypoint backups',
  );
  assert.match(copyDay('2026-12-01'), /2026/);
});

for (const store of stores) store.close();
for (const dir of made) fs.rmSync(dir, { recursive: true, force: true });
console.log(failures ? failures + ' failed' : 'All checks of the automatic backup passed.');
process.exit(failures ? 1 : 0);
