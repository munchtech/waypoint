import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import zlib from 'node:zlib';
import { campaignsProblem } from '../lib/campaign';
import { isKept, PICTURE, pictureOf, picturesApart, swapPictures } from '../lib/pictures';

// Campaigns are saved as rows: one per campaign, session, event, saved card, wiki page and note, and one per part of a
// campaign's memory and playbook. A save writes only the rows that changed, so an edit to one note rewrites that note
// rather than the whole save. A row holds its value with each child row replaced by a reference, so reading the rows
// back rebuilds the saved document exactly, key order included.
// Map and token pictures are nearly all of a campaign's size, so each is kept once, in a table of its own under its
// hash. Rows and restore points hold that hash, and the pictures go back in when a save or a restore point is read.

type RestoreReason = 'opened' | 'autosave' | 'update';
type RestorePoint = {
  id: number;
  created: number;
  reason: RestoreReason;
  campaigns: { name: string; sessions: number }[];
  bytes: number;
};
type StoreHit = { campaign: string; kind: string; id: string; title: string; text: string };
const gzip = promisify(zlib.gzip),
  gunzip = promisify(zlib.gunzip);
const RESTORE_INTERVAL = 15 * 60 * 1000;
export const RESTORE_RECENT = 24,
  RESTORE_DAYS = 14;
const dayKey = (time: number) => {
  const d = new Date(time);
  return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate();
};
// Rows arrive newest first. Keep the newest RESTORE_RECENT, then the newest point of each earlier day for RESTORE_DAYS days.
export function prunedPoints(rows: { id: number; created: number }[]) {
  const days = new Set<string>(),
    drop: number[] = [];
  rows.forEach((r, i) => {
    if (i < RESTORE_RECENT) return;
    const day = dayKey(r.created);
    if (
      !days.has(day) &&
      days.size < RESTORE_DAYS &&
      !rows.slice(0, RESTORE_RECENT).some((n) => dayKey(n.created) === day)
    )
      days.add(day);
    else drop.push(r.id);
  });
  return drop;
}

// How the saved document divides into rows, by path. A list gets one row per item, keyed by the item's id; the object and
// array fields of a split object get one row each. Anything else stays inside its parent's row.
const layout: Record<string, { list: string } | 'split'> = {
  campaigns: { list: 'campaign' },
  'campaigns.sessions': { list: 'session' },
  'campaigns.events': { list: 'event' },
  'campaigns.cards': { list: 'card' },
  'campaigns.memory': 'split',
  'campaigns.memory.pages': { list: 'page' },
  'campaigns.memory.notes': { list: 'note' },
  'campaigns.memory.maps': { list: 'map' },
  'campaigns.memory.homebrew': { list: 'creature' },
  'campaigns.memory.tokens': { list: 'token' },
  'campaigns.memory.playbook': 'split',
};
const REF = '$row';
type Row = { campaign: string; kind: string; item: string; content: string };
const isObject = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);
const join = (key: string, field: string) => (key ? key + '/' + field : field);

// The id a list item's rows are filed under, or '' when it has none.
const idOf = (item: unknown) => (isObject(item) && typeof item.id === 'string' ? item.id : '');
function rowsOf(document: unknown) {
  const rows = new Map<string, Row>();
  const walk = (value: unknown, shape: string, key: string, campaign: string): unknown => {
    const how = layout[shape];
    if (how && how !== 'split' && Array.isArray(value)) {
      const seen = new Set<string>();
      return value.map((item, i) => {
        const raw = idOf(item);
        let id = raw ? encodeURIComponent(raw) : '#' + i;
        while (seen.has(id)) id += '+';
        seen.add(id);
        const rowKey = key + ':' + id,
          owner = shape === 'campaigns' ? raw : campaign;
        rows.set(rowKey, {
          campaign: owner,
          kind: how.list,
          item: raw,
          content: JSON.stringify(fields(item, shape, rowKey, owner)),
        });
        return { [REF]: rowKey };
      });
    }
    if (how === 'split' && isObject(value))
      return Object.fromEntries(
        Object.entries(value).map(([field, v]) => {
          const sub = shape + '.' + field,
            rowKey = join(key, field);
          if (layout[sub]) return [field, walk(v, sub, rowKey, campaign)];
          if (!v || typeof v !== 'object') return [field, v];
          rows.set(rowKey, {
            campaign,
            kind: sub.slice('campaigns.'.length),
            item: '',
            content: JSON.stringify(v),
          });
          return [field, { [REF]: rowKey }];
        }),
      );
    return value;
  };
  const fields = (value: unknown, shape: string, key: string, campaign: string) =>
    isObject(value)
      ? Object.fromEntries(
          Object.entries(value).map(([field, v]) => {
            const sub = shape ? shape + '.' + field : field;
            return [field, layout[sub] ? walk(v, sub, join(key, field), campaign) : v];
          }),
        )
      : value;
  rows.set('root', {
    campaign: '',
    kind: 'root',
    item: '',
    content: JSON.stringify(fields(document, '', '', '')),
  });
  return rows;
}

// Rebuild the document from its rows. Only the root and campaign rows hold references.
function documentOf(rows: Map<string, { kind: string; content: string }>) {
  const root = rows.get('root');
  if (!root) return null;
  const resolve = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(resolve);
    if (!isObject(value)) return value;
    const ref = value[REF];
    if (typeof ref === 'string' && Object.keys(value).length === 1) {
      const row = rows.get(ref);
      if (!row) throw new Error('The saved campaign is missing part of its data (' + ref + ').');
      const parsed = JSON.parse(row.content);
      return row.kind === 'campaign' ? resolve(parsed) : parsed;
    }
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, resolve(v)]));
  };
  return resolve(JSON.parse(root.content));
}

// The document with its pictures taken out, those pictures by hash, and the hash in each place. A picture the window
// left out of a save is the one `held` has for its place.
function takePictures<T>(document: T, held?: Map<string, string>) {
  const taken = new Map<string, string>(),
    places = new Map<string, string>();
  const slim = swapPictures(document, (image, at) => {
    let id: string | undefined;
    if (isKept(image)) {
      id = held?.get(at);
      if (!id) throw new PictureMissing();
    } else if (typeof image === 'string' && image) {
      id = crypto.hash('sha256', image);
      taken.set(id, image);
    } else return image;
    if (at) places.set(at, id);
    return { [PICTURE]: id };
  });
  return { slim, taken, places };
}
// Goes through a document whose pictures are out, with each one's hash and place.
function eachPicture(document: unknown, visit: (id: string, at: string) => void) {
  swapPictures(document, (image, at) => {
    const id = pictureOf(image);
    if (id) visit(id, at);
    return image;
  });
}
// Stands for a stored picture while a save is checked: it was checked in full when it was first saved.
const CHECKED = 'data:image/webp;base64,AAAA';
// A save left out a picture this store does not have, so the window must send all of them.
export class PictureMissing extends Error {
  constructor() {
    super('That save needs its map pictures too.');
  }
}

// What the search index holds for a row: its title, and every other piece of text except ids, dates and fixed labels
// (an event's style and rating, a page's kind, status and visibility), which would only clutter the match snippets.
const searchable = new Set(['session', 'event', 'card', 'page', 'note']);
const skipped =
  /^(id|date|created|updated|style|enjoyment|kind|status|visibility|source|state)$|Ids?$/;
function textOf(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => textOf(v, out));
  else if (isObject(value))
    for (const [k, v] of Object.entries(value)) if (!skipped.test(k)) textOf(v, out);
  return out;
}
function indexOf(content: string) {
  const value = JSON.parse(content) as Record<string, unknown>;
  const title = typeof value.title === 'string' ? value.title : '';
  return { title, body: textOf({ ...value, title: undefined }).join('\n') };
}

// Each step takes the database from one schema version to the next, inside one transaction.
const SCHEMA = 3;
const migrations: ((db: DatabaseSync) => void)[] = [
  // 1: the whole save as one snapshot, with the one before it, and restore points.
  (db) =>
    db.exec(
      'CREATE TABLE IF NOT EXISTS snapshots (id INTEGER PRIMARY KEY CHECK(id IN (1,2)), content TEXT NOT NULL);' +
        'CREATE TABLE IF NOT EXISTS restore_points (id INTEGER PRIMARY KEY AUTOINCREMENT, created INTEGER NOT NULL, reason TEXT NOT NULL, summary TEXT NOT NULL, content BLOB NOT NULL);',
    ),
  // 2: one row per entity, the rows the last save replaced, and a full-text index. The snapshots move into rows.
  (db) => {
    db.exec(
      'CREATE TABLE IF NOT EXISTS restore_points (id INTEGER PRIMARY KEY AUTOINCREMENT, created INTEGER NOT NULL, reason TEXT NOT NULL, summary TEXT NOT NULL, content BLOB NOT NULL);' +
        'CREATE TABLE rows (key TEXT PRIMARY KEY, campaign TEXT NOT NULL, kind TEXT NOT NULL, item TEXT NOT NULL, content TEXT NOT NULL);' +
        'CREATE INDEX rows_by_campaign ON rows(campaign, kind);' +
        'CREATE TABLE previous_rows (key TEXT PRIMARY KEY, campaign TEXT NOT NULL, kind TEXT NOT NULL, item TEXT NOT NULL, content TEXT);' +
        "CREATE VIRTUAL TABLE search USING fts5(title, body, tokenize = 'unicode61 remove_diacritics 2');",
    );
    const snapshot = (id: number) =>
      (
        db.prepare('SELECT content FROM snapshots WHERE id=?').get(id) as
          { content: string } | undefined
      )?.content;
    const current = snapshot(1),
      before = snapshot(2);
    if (current) {
      const rows = rowsOf(JSON.parse(current));
      writeRows(db, rows, new Map());
      if (JSON.stringify(documentOf(rows)) !== current)
        throw new Error(
          'The campaign upgrade could not be verified. Your data has not been changed.',
        );
      keepPrevious(db, before ? rowsOf(JSON.parse(before)) : new Map(), rows);
    }
    db.exec('DROP TABLE snapshots');
  },
  // 3: each picture once, under its hash. The maps and tokens of both saves point at it, and so does the newest restore
  // point, which the next open compares with. Older points still hold their pictures until slimOldPoint reaches them:
  // `pictures` lists the ones a point needs, and is empty for those.
  (db) => {
    db.exec(
      'CREATE TABLE pictures (id TEXT PRIMARY KEY, data TEXT NOT NULL);' +
        'ALTER TABLE restore_points ADD COLUMN pictures TEXT;' +
        // What is asked of every point at once, so that their contents need not be read for it.
        'CREATE INDEX points_by_time ON restore_points(created, id, pictures);',
    );
    for (const table of ['rows', 'previous_rows']) {
      const change = db.prepare('UPDATE ' + table + ' SET content=? WHERE key=?');
      const rows = db
        .prepare(
          'SELECT key,content FROM ' +
            table +
            " WHERE kind IN ('map','token') AND content IS NOT NULL",
        )
        .all() as { key: string; content: string }[];
      for (const { key, content } of rows) {
        const item = JSON.parse(content) as { image?: unknown };
        if (typeof item.image !== 'string' || !item.image) continue;
        const id = crypto.hash('sha256', item.image);
        addPictures(db, new Map([[id, item.image]]));
        change.run(JSON.stringify({ ...item, image: { [PICTURE]: id } }), key);
        if (JSON.stringify({ ...item, image: pictureFrom(db, id) }) !== content)
          throw new Error(
            'The campaign upgrade could not be verified. Your data has not been changed.',
          );
      }
    }
    const newest = newestPoint(db);
    if (newest) {
      const { text, taken } = slimPoint(zlib.gunzipSync(newest.content).toString('utf8'));
      addPictures(db, taken);
      writePoint(db, newest.id, zlib.gzipSync(text), [...taken.keys()]);
    }
  },
];

// A copy of an older database, without its restore points: they come along in the upgrade, and each of them holds every
// picture again. It has the name `copy` only once it is complete.
function copySaves(file: string, copy: string, version: number) {
  const part = copy + '.part';
  fs.rmSync(part, { force: true });
  const db = new DatabaseSync(part);
  try {
    for (const step of migrations.slice(0, version)) step(db);
    db.exec('PRAGMA user_version=' + version);
    db.exec("ATTACH '" + file.replace(/'/g, "''") + "' AS old");
    db.exec(
      version === 1
        ? 'INSERT INTO snapshots SELECT * FROM old.snapshots;'
        : 'INSERT INTO rows(rowid,key,campaign,kind,item,content) SELECT rowid,key,campaign,kind,item,content FROM old.rows;' +
            'INSERT INTO previous_rows SELECT * FROM old.previous_rows;' +
            'INSERT INTO search(rowid,title,body) SELECT rowid,title,body FROM old.search;',
    );
  } finally {
    db.close();
  }
  fs.renameSync(part, copy);
}

// Sorting whole rows reads every point's contents, seconds of work, so the newest is found first and read after.
const newestPoint = (db: DatabaseSync, where = '') =>
  db
    .prepare(
      'SELECT id,content FROM restore_points WHERE id=(SELECT id FROM restore_points ' +
        where +
        ' ORDER BY created DESC, id DESC LIMIT 1)',
    )
    .get() as { id: number; content: Uint8Array } | undefined;
function addPictures(db: DatabaseSync, taken: Map<string, string>) {
  const add = db.prepare('INSERT OR IGNORE INTO pictures(id,data) VALUES(?,?)');
  for (const [id, image] of taken) add.run(id, image);
}
function pictureFrom(db: DatabaseSync, id: string) {
  const row = db.prepare('SELECT data FROM pictures WHERE id=?').get(id) as
    { data: string } | undefined;
  if (!row) throw new Error('The saved campaign is missing one of its map pictures.');
  return row.data;
}
// A restore point's text without its pictures. One that would not read back exactly keeps them inside it.
function slimPoint(whole: string) {
  const document = JSON.parse(whole) as unknown,
    { slim, taken } = takePictures(document);
  const text = JSON.stringify(slim);
  const back = JSON.stringify(
    swapPictures(JSON.parse(text) as unknown, (image) => {
      const id = pictureOf(image);
      return id ? taken.get(id) : image;
    }),
  );
  return back === whole || back === JSON.stringify(document)
    ? { text, taken }
    : { text: whole, taken: new Map<string, string>() };
}
const writePoint = (db: DatabaseSync, id: number, content: Uint8Array, pictures: string[]) =>
  db
    .prepare('UPDATE restore_points SET content=?, pictures=? WHERE id=?')
    .run(content, JSON.stringify(pictures), id);

// Write the rows that differ from `old`, delete the ones that are gone, and keep the search index in step.
function writeRows(db: DatabaseSync, rows: Map<string, Row>, old: Map<string, Row>) {
  const upsert = db.prepare(
      'INSERT INTO rows(key,campaign,kind,item,content) VALUES(?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET campaign=excluded.campaign, kind=excluded.kind, item=excluded.item, content=excluded.content RETURNING rowid',
    ),
    remove = db.prepare('DELETE FROM rows WHERE key=? RETURNING rowid'),
    unindex = db.prepare('DELETE FROM search WHERE rowid=?'),
    index = db.prepare('INSERT INTO search(rowid,title,body) VALUES(?,?,?)');
  let written = 0;
  for (const [key, row] of rows) {
    if (old.get(key)?.content === row.content) continue;
    const { rowid } = upsert.get(key, row.campaign, row.kind, row.item, row.content) as {
      rowid: number;
    };
    unindex.run(rowid);
    if (searchable.has(row.kind)) {
      const { title, body } = indexOf(row.content);
      index.run(rowid, title, body);
    }
    written++;
  }
  for (const key of old.keys()) {
    if (rows.has(key)) continue;
    const gone = remove.get(key) as { rowid: number } | undefined;
    if (gone) unindex.run(gone.rowid);
    written++;
  }
  return written;
}
// Remember what the last save replaced, so the save before it can be rebuilt and exported.
function keepPrevious(db: DatabaseSync, before: Map<string, Row>, after: Map<string, Row>) {
  db.exec('DELETE FROM previous_rows');
  const keep = db.prepare(
    'INSERT INTO previous_rows(key,campaign,kind,item,content) VALUES(?,?,?,?,?)',
  );
  for (const [key, row] of before)
    if (after.get(key)?.content !== row.content)
      keep.run(key, row.campaign, row.kind, row.item, row.content);
  for (const [key, row] of after)
    if (!before.has(key)) keep.run(key, row.campaign, row.kind, row.item, null);
}

export class CampaignStore {
  private db: DatabaseSync;
  // The saved rows, which hold no pictures.
  private rows = new Map<string, Row>();
  // The hash of each saved picture, by its place (lib/pictures.ts).
  private held = new Map<string, string>();
  /** How many rows the last save wrote or deleted. */
  lastWrite = 0;
  constructor(
    directory: string,
    private now: () => number = Date.now,
    // The free space in the file, in bytes, worth rewriting it to give back.
    private spare = 50_000_000,
  ) {
    fs.mkdirSync(directory, { recursive: true });
    const file = path.join(directory, 'waypoint.sqlite');
    this.db = new DatabaseSync(file);
    const version = (this.db.prepare('PRAGMA user_version').get() as { user_version: number })
      .user_version;
    if (version > SCHEMA) {
      this.db.close();
      throw new Error('This database was created by a newer Waypoint version. Use the newer app.');
    }
    this.db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;');
    if (version < SCHEMA) this.migrate(version, directory);
    for (const row of this.db
      .prepare('SELECT key,campaign,kind,item,content FROM rows')
      .all() as (Row & {
      key: string;
    })[])
      this.rows.set(row.key, {
        campaign: row.campaign,
        kind: row.kind,
        item: row.item,
        content: row.content,
      });
    eachPicture(documentOf(this.rows), (id, at) => at && this.held.set(at, id));
    if (!this.rows.has('root')) {
      const legacy = path.join(directory, 'campaigns.json');
      if (fs.existsSync(legacy)) {
        const content = fs.readFileSync(legacy, 'utf8');
        const data = JSON.parse(content);
        this.validate(data);
        const backup = path.join(directory, 'campaigns.pre-v2.json');
        if (!fs.existsSync(backup)) fs.writeFileSync(backup, content, { flag: 'wx' });
        this.save(data);
        if (JSON.stringify(this.read()) !== JSON.stringify(data))
          throw new Error('Campaign migration verification failed. Original JSON is preserved.');
      }
    }
    this.tidy();
    const current = this.currentContent();
    if (current) this.addPoint(current, 'opened');
  }
  // An older database is copied beside itself first, so an older Waypoint can still be pointed at it.
  private migrate(from: number, directory: string) {
    if (from > 0) {
      const copy = path.join(directory, 'waypoint-before-v' + SCHEMA + '.sqlite');
      if (!fs.existsSync(copy)) copySaves(path.join(directory, 'waypoint.sqlite'), copy, from);
    }
    for (let version = from; version < SCHEMA; version++) {
      this.db.exec('BEGIN IMMEDIATE');
      try {
        migrations[version](this.db);
        this.db.exec('PRAGMA user_version=' + (version + 1));
        this.db.exec('COMMIT');
      } catch (e) {
        this.db.exec('ROLLBACK');
        this.db.close();
        throw e;
      }
    }
    // The upgrade's own log goes into the file now, rather than during the DM's first save.
    this.db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  }
  // Clears pictures that no save or restore point has any more, then gives the disk back what they and old restore
  // points took up, once it is enough to be worth rewriting the file.
  private tidy() {
    const used = new Set<string>();
    eachPicture(documentOf(this.rows), (id) => used.add(id));
    for (const { content } of this.db
      .prepare(
        "SELECT content FROM previous_rows WHERE kind IN ('map','token') AND content IS NOT NULL",
      )
      .all() as { content: string }[])
      used.add(pictureOf((JSON.parse(content) as { image?: unknown }).image));
    const points = this.db.prepare('SELECT pictures FROM restore_points').all() as {
      pictures: string | null;
    }[];
    for (const { pictures } of points)
      for (const id of JSON.parse(pictures || '[]') as string[]) used.add(id);
    const remove = this.db.prepare('DELETE FROM pictures WHERE id=?');
    for (const { id } of this.db.prepare('SELECT id FROM pictures').all() as { id: string }[])
      if (!used.has(id)) remove.run(id);
    if (points.some((p) => p.pictures === null)) return;
    const pragma = (name: string) =>
      Object.values(this.db.prepare('PRAGMA ' + name).get() as Record<string, number>)[0];
    if (pragma('freelist_count') * pragma('page_size') > this.spare)
      this.db.exec('VACUUM; PRAGMA wal_checkpoint(TRUNCATE);');
  }
  // The current save's text, without its pictures.
  private currentContent() {
    const document = documentOf(this.rows);
    return document === null ? undefined : JSON.stringify(document);
  }
  // The current save for a backup, which keeps its pictures beside it as well (desktop/backup.ts).
  outline() {
    const text = this.currentContent();
    return text && { text, pictures: picturesApart(documentOf(this.rows)) };
  }
  picture(id: string) {
    const row = this.db.prepare('SELECT data FROM pictures WHERE id=?').get(id) as
      { data: string } | undefined;
    return row?.data;
  }
  // A document with its pictures back in, as the window knows it.
  private whole<T>(document: T) {
    return swapPictures(document, (image) => {
      const id = pictureOf(image);
      return id ? pictureFrom(this.db, id) : image;
    });
  }
  // Keep the state as it was before a burst of edits: on open, and on the first save after a quiet interval.
  private addPoint(content: string, reason: RestoreReason) {
    const newest = newestPoint(this.db);
    if (newest && zlib.gunzipSync(newest.content).toString('utf8') === content) return;
    const saved = JSON.parse(content) as {
      campaigns?: { name?: unknown; sessions?: unknown[] }[];
    };
    const campaigns = saved.campaigns || [];
    const summary = JSON.stringify(
      campaigns.map((c) => ({
        name: String(c.name || 'Untitled campaign'),
        sessions: Array.isArray(c.sessions) ? c.sessions.length : 0,
      })),
    );
    const pictures = new Set<string>();
    eachPicture(saved, (id) => pictures.add(id));
    this.db
      .prepare(
        'INSERT INTO restore_points(created,reason,summary,content,pictures) VALUES(?,?,?,?,?)',
      )
      .run(this.now(), reason, summary, zlib.gzipSync(content), JSON.stringify([...pictures]));
    this.prune();
  }
  // Restore points from before version 3 each hold every picture. This makes the newest of them small and says whether
  // there was one. Packing runs off the main thread, so the window stays quick while the points are gone through.
  async slimOldPoint() {
    const old = newestPoint(this.db, 'WHERE pictures IS NULL');
    if (!old) return false;
    const { text, taken } = slimPoint((await gunzip(old.content)).toString('utf8'));
    const content = await gzip(text);
    if (!this.db.isOpen) return false;
    this.db.exec('BEGIN IMMEDIATE');
    try {
      // Nothing changes when the point was dropped in the meantime.
      if (writePoint(this.db, old.id, content, [...taken.keys()]).changes)
        addPictures(this.db, taken);
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
    return true;
  }
  private prune() {
    const rows = this.db
      .prepare('SELECT id,created FROM restore_points ORDER BY created DESC, id DESC')
      .all() as { id: number; created: number }[];
    const drop = prunedPoints(rows);
    if (!drop.length) return;
    const remove = this.db.prepare('DELETE FROM restore_points WHERE id=?');
    for (const id of drop) remove.run(id);
  }
  // Kept on request, for example just before a campaign update pack changes saved content.
  keepPoint(reason: RestoreReason) {
    const current = this.currentContent();
    if (!current) return false;
    this.addPoint(current, reason);
    return true;
  }
  restorePoints(): RestorePoint[] {
    return (
      this.db
        .prepare(
          'SELECT id,created,reason,summary,length(content) AS bytes FROM restore_points ORDER BY created DESC, id DESC',
        )
        .all() as {
        id: number;
        created: number;
        reason: RestoreReason;
        summary: string;
        bytes: number;
      }[]
    ).map((r) => ({
      id: r.id,
      created: r.created,
      reason: r.reason,
      campaigns: JSON.parse(r.summary),
      bytes: r.bytes,
    }));
  }
  restorePoint(id: number) {
    const row = this.db.prepare('SELECT content FROM restore_points WHERE id=?').get(id) as
      { content: Uint8Array } | undefined;
    if (!row) throw new Error('That restore point is no longer available.');
    return this.whole(JSON.parse(zlib.gunzipSync(row.content).toString('utf8')));
  }
  private validate(value: unknown, check?: (campaign: unknown) => boolean) {
    const problem = campaignsProblem((value as { campaigns?: unknown } | null)?.campaigns, check);
    if (problem)
      throw new Error(
        `Campaign data is invalid (${problem}). Original data has not been overwritten.`,
      );
  }
  read() {
    return this.whole(documentOf(this.rows));
  }
  save(value: unknown) {
    const { slim, taken, places } = takePictures(value, this.held);
    const rows = rowsOf(slim),
      old = this.rows;
    // Only the campaigns with a changed row are validated again: the others are exactly what was saved before.
    const touched = new Set<string>();
    for (const [key, row] of rows)
      if (old.get(key)?.content !== row.content) touched.add(row.campaign);
    for (const [key, row] of old) if (!rows.has(key)) touched.add(row.campaign);
    this.lastWrite = 0;
    if (!touched.size) return;
    this.validate(
      swapPictures(value, (image) => (isKept(image) ? CHECKED : image)),
      (c) => touched.has(idOf(c)),
    );
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const newest = this.db
        .prepare('SELECT created FROM restore_points ORDER BY created DESC LIMIT 1')
        .get() as { created: number } | undefined;
      if (old.has('root') && (!newest || this.now() - newest.created >= RESTORE_INTERVAL))
        this.addPoint(this.currentContent()!, 'autosave');
      keepPrevious(this.db, old, rows);
      addPictures(this.db, taken);
      this.lastWrite = writeRows(this.db, rows, old);
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
    this.rows = rows;
    this.held = places;
  }
  // The save before the latest one: the current rows with the ones that save replaced put back.
  previous() {
    if (!this.rows.has('root')) return null;
    const rows = new Map(this.rows);
    for (const row of this.db.prepare('SELECT key,kind,content FROM previous_rows').all() as {
      key: string;
      kind: string;
      content: string | null;
    }[]) {
      if (row.content === null) rows.delete(row.key);
      else rows.set(row.key, { campaign: '', kind: row.kind, item: '', content: row.content });
    }
    return this.whole(documentOf(rows));
  }
  // Full-text search over sessions, events, saved cards, wiki pages and notes in every campaign. Each word matches as a
  // prefix, and all of them must appear.
  search(query: string, options: { exclude?: string; limit?: number } = {}): StoreHit[] {
    const words = (query.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).slice(0, 12);
    if (!words.length) return [];
    const match = words.map((w) => '"' + w + '"*').join(' ');
    return (
      this.db
        .prepare(
          "SELECT r.campaign, r.kind, r.item, search.title AS title, snippet(search, 1, '', '', '…', 24) AS text FROM search JOIN rows r ON r.rowid = search.rowid WHERE search MATCH ? AND r.campaign <> ? ORDER BY bm25(search, 4, 1) LIMIT ?",
        )
        .all(match, options.exclude || '', Math.min(Math.max(options.limit || 20, 1), 100)) as {
        campaign: string;
        kind: string;
        item: string;
        title: string;
        text: string;
      }[]
    ).map((r) => ({
      campaign: r.campaign,
      kind: r.kind,
      id: r.item,
      title: r.title,
      text: r.text,
    }));
  }
  close() {
    this.db.close();
  }
}
