// The automatic backup: a dated copy of every campaign in a folder the DM picks, so that a synced folder such as OneDrive
// keeps them when this computer doesn't. Pictures are nearly all of a save, so each is written once, as a picture file,
// and the dated copies point at them by hash. A copy is written under another name first and checked before it takes its
// place, and only copies this Waypoint wrote are ever written over or cleared away.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { BackupCopy, BackupStatus } from '../lib/backup';
import { pictureOf, picturesApart, SAVE_LIMIT, swapPictures } from '../lib/pictures';

type Saves = {
  outline(): { text: string; pictures: string[] } | undefined | '';
  picture(id: string): string | undefined;
};
type Settings = {
  folder: string;
  // When the last copy was written, its name, and what it holds.
  last?: number;
  file?: string;
  hash?: string;
  // Every copy this Waypoint wrote and hasn't cleared away.
  made?: string[];
  failed?: { at: number; why: string };
};

export const DAYS = 14,
  MONTHS = 12;
const FOLDER = 'Waypoint backups',
  PICTURES = 'Pictures',
  README = 'About these files.txt';
const dated = /^Waypoint (\d{4}-\d{2}-\d{2})(?: \((\d+)\))?\.json$/;
const sha = (text: string) => crypto.hash('sha256', text);
const dayOf = (time: number) => {
  const d = new Date(time),
    two = (n: number) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
};
// Shown in a map's place when its picture file is gone: one clear pixel.
const BLANK =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

function replaceFile(file: string, content: string | Buffer) {
  const part = file + '.part';
  fs.writeFileSync(part, content);
  fs.renameSync(part, file);
}
const ending: Record<string, string> = { jpeg: 'jpg', png: 'png', webp: 'webp' };
// A picture as a file. One that would not read back exactly is kept as the text it is.
function pictureFile(id: string, image: string): [string, string | Buffer] {
  const [, kind = '', data = ''] = /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(image) || [],
    bytes = Buffer.from(data, 'base64');
  return kind && 'data:image/' + kind + ';base64,' + bytes.toString('base64') === image
    ? [id + '.' + ending[kind], bytes]
    : [id + '.txt', image];
}
function pictureIn(file: string, id: string) {
  const kind = Object.keys(ending).find((k) => file.endsWith('.' + ending[k])),
    image = kind
      ? 'data:image/' + kind + ';base64,' + fs.readFileSync(file).toString('base64')
      : fs.readFileSync(file, 'utf8');
  // One a sync left half done is as good as missing.
  return sha(image) === id ? image : undefined;
}
const idIn = (name: string) => /^([\da-f]{64})\.(?:jpg|png|webp|txt)$/.exec(name)?.[1] || '';
const picturesIn = (folder: string) => {
  try {
    return new Map(
      fs
        .readdirSync(path.join(folder, PICTURES))
        .flatMap((name): [string, string][] => (idIn(name) ? [[idIn(name), name]] : [])),
    );
  } catch {
    return new Map<string, string>();
  }
};
// A failure in words, for the ones a DM can do something about.
function plainly(e: unknown, folder: string) {
  const code = (e as NodeJS.ErrnoException | null)?.code;
  if (code === 'ENOENT') return 'The folder isn’t there: ' + folder;
  if (code === 'ENOSPC') return 'The disk is full.';
  if (code === 'EACCES' || code === 'EPERM' || code === 'EROFS')
    return 'Waypoint isn’t allowed to write there: ' + folder;
  if (code === 'EBUSY') return 'Another program was using the file. Waypoint will try again.';
  return e instanceof Error ? e.message : 'The copy could not be written.';
}
// The copies to clear away: the newest DAYS days stay, and then the newest of each month for MONTHS months.
export function outdated(names: readonly string[]) {
  const sorted = [...names].filter((n) => dated.test(n)).sort((a, b) => byDay(b, a)),
    days = new Set<string>(),
    months = new Set<string>();
  return sorted.filter((name) => {
    const day = dated.exec(name)![1],
      month = day.slice(0, 7);
    if (days.has(day) || days.size < DAYS) {
      days.add(day);
      months.add(month);
      return false;
    }
    if (months.has(month) || months.size >= MONTHS) return true;
    months.add(month);
    return false;
  });
}
const byDay = (a: string, b: string) => {
  const [, dayA, nA = '1'] = dated.exec(a)!,
    [, dayB, nB = '1'] = dated.exec(b)!;
  return dayA.localeCompare(dayB) || Number(nA) - Number(nB);
};

export class Backup {
  private file: string;
  private settings: Settings;
  constructor(
    dataDir: string,
    private saves: () => Saves | null,
    private now: () => number = Date.now,
  ) {
    this.file = path.join(dataDir, 'backup.json');
    this.settings = { folder: '' };
    try {
      const saved = JSON.parse(fs.readFileSync(this.file, 'utf8')) as Partial<Settings> | null;
      if (typeof saved?.folder === 'string') this.settings = saved as Settings;
    } catch {
      // Not set up yet.
    }
  }
  private keep(change: Partial<Settings>) {
    this.settings = { ...this.settings, ...change };
    replaceFile(this.file, JSON.stringify(this.settings, null, 2));
  }
  get folder() {
    return this.settings.folder;
  }
  status(): BackupStatus {
    const { folder, last, hash, failed } = this.settings,
      now = folder && this.saves()?.outline();
    return {
      folder,
      last,
      current: !!now && !!hash && sha(now.text) === hash,
      failed,
      copies: this.copies(),
    };
  }
  // The copies in the folder, newest first, whichever computer wrote them.
  copies(): BackupCopy[] {
    if (!this.folder) return [];
    try {
      return fs
        .readdirSync(this.folder)
        .filter((name) => dated.test(name))
        .sort((a, b) => byDay(b, a))
        .map((name) => ({
          name,
          day: dated.exec(name)![1],
          bytes: fs.statSync(path.join(this.folder, name)).size,
        }));
    } catch {
      return [];
    }
  }
  // Copies go in a folder of their own inside the one picked, unless that is already it.
  choose(picked: string) {
    let folder = picked;
    try {
      if (path.basename(picked) !== FOLDER && !fs.readdirSync(picked).some((n) => dated.test(n)))
        folder = path.join(picked, FOLDER);
      fs.mkdirSync(folder, { recursive: true });
    } catch (e) {
      throw new Error(plainly(e, folder));
    }
    this.keep(
      folder === this.folder
        ? { failed: undefined }
        : {
            folder,
            last: undefined,
            file: undefined,
            hash: undefined,
            made: [],
            failed: undefined,
          },
    );
    return this.run();
  }
  // The copies stay where they are.
  stop() {
    this.keep({ folder: '', last: undefined, file: undefined, hash: undefined, made: [] });
  }
  // Writes today's copy when something has changed since the last one. Says whether the folder now has everything.
  run(): boolean {
    const { folder, hash, file, made = [] } = this.settings;
    if (!folder) return false;
    try {
      const save = this.saves()?.outline();
      if (!save) return false;
      const is = sha(save.text);
      if (is === hash && file && fs.existsSync(path.join(folder, file))) {
        if (this.settings.failed) this.keep({ failed: undefined });
        return true;
      }
      // The folder may have been cleared out, but the one it is in has to be there still: a drive can be unplugged.
      if (!fs.existsSync(folder)) fs.mkdirSync(folder);
      this.writePictures(save.pictures);
      const name = this.nameFor(dayOf(this.now()), made),
        to = path.join(folder, name);
      replaceFile(to, save.text);
      if (sha(fs.readFileSync(to, 'utf8')) !== is)
        throw new Error('The copy didn’t read back as it was written. Waypoint will try again.');
      const all = [...new Set([...made, name])],
        old = outdated(all);
      for (const gone of old) fs.rmSync(path.join(folder, gone), { force: true });
      this.about();
      this.keep({
        last: this.now(),
        file: name,
        hash: is,
        made: all.filter((n) => !old.includes(n)),
        failed: undefined,
      });
      return true;
    } catch (e) {
      const why = plainly(e, folder);
      // The day it began failing is what the DM wants to know.
      this.keep({ failed: { at: this.settings.failed?.at || this.now(), why } });
      return false;
    }
  }
  // Another computer may be writing to the same folder, so a copy that isn't this Waypoint's own is never written over.
  private nameFor(day: string, made: readonly string[]) {
    for (let n = 1; ; n++) {
      const name = 'Waypoint ' + day + (n > 1 ? ' (' + n + ')' : '') + '.json';
      if (made.includes(name) || !fs.existsSync(path.join(this.folder, name))) return name;
    }
  }
  private writePictures(ids: readonly string[]) {
    const there = picturesIn(this.folder),
      folder = path.join(this.folder, PICTURES);
    for (const id of ids) {
      if (there.has(id)) continue;
      const image = this.saves()?.picture(id);
      if (!image) throw new Error('One of the map pictures could not be read.');
      fs.mkdirSync(folder, { recursive: true });
      const [name, content] = pictureFile(id, image);
      replaceFile(path.join(folder, name), content);
    }
  }
  private about() {
    const file = path.join(this.folder, README);
    if (fs.existsSync(file)) return;
    fs.writeFileSync(
      file,
      [
        'Waypoint keeps these copies of your campaigns.',
        '',
        'To get one back, open Waypoint, press "AI & backups", choose this folder under "Automatic backup",',
        'and press "Restore copy" beside the day you want. It comes in as a separate campaign.',
        '',
        'Keep the Pictures folder with them: it holds the maps and tokens of every copy.',
        '',
      ].join('\r\n'),
    );
  }
  read(name: string) {
    if (!dated.test(name)) throw new Error('That isn’t one of Waypoint’s copies.');
    const file = path.join(this.folder, name);
    if (!this.folder || !fs.existsSync(file)) throw new Error('That copy isn’t there any more.');
    return this.fill(readCopy(file));
  }
  // A copy with its pictures back in: from beside the file it was opened from, the folder or this computer's own save.
  // `missing` is how many weren't in any.
  fill(document: unknown, file = '') {
    const places = [...new Set([file && path.dirname(file), this.folder])]
        .filter(Boolean)
        .map((folder) => ({ folder, there: picturesIn(folder) })),
      found = new Map<string, string>();
    let missing = 0;
    for (const id of picturesApart(document)) {
      let image: string | undefined;
      for (const { folder, there } of places)
        try {
          const name = there.get(id);
          image ||= name && pictureIn(path.join(folder, PICTURES, name), id);
        } catch {
          // Not readable, so as good as missing.
        }
      image ||= this.saves()?.picture(id);
      if (!image) missing++;
      found.set(id, image || BLANK);
    }
    return {
      document: swapPictures(document, (image) => found.get(pictureOf(image)) ?? image),
      missing,
    };
  }
}
function readCopy(file: string): unknown {
  if (fs.statSync(file).size > SAVE_LIMIT) throw new Error('That copy is too large to open.');
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    throw new Error('That copy could not be read. Try the one before it.');
  }
}
