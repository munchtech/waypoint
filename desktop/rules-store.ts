import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { normalizeRules } from '../lib/rules-import';
import type { RuleEntry } from '../lib/rules';
type Facet = { value: string };
// Library order. Magic items like "+1 Wand of the War Mage" file under their name, not ahead of "A".
const BY_NAME =
  "(CASE WHEN name GLOB '+[0-9]*' THEN ltrim(name,'+0123456789 ') ELSE name END) COLLATE NOCASE, name COLLATE NOCASE, source, id";
const ESCAPE = "ESCAPE '\\'";
const likeEscape = (value: string) => value.replace(/[\\%_]/g, '\\$&');
// Punctuation splits a typed word into parts, the way the word index splits text.
const partsOf = (token: string) =>
  token.split(/[!-/:-@[-`{-~\u00a0-\u00bf\u2000-\u206f\u3000-\u303f]+/).filter(Boolean);
// Above this many word matches, scanning the narrow catalog index beats looking up each wide row.
const SCAN_ABOVE = 2000;
export class RulesStore {
  private db: DatabaseSync;
  private overview?: { total: number; facets: Record<'kinds' | 'sources' | 'editions', Facet[]> };
  constructor(directory: string, starter?: string) {
    this.db = new DatabaseSync(path.join(directory, 'rules.sqlite'));
    this.db.exec(
      'PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS entries(id TEXT PRIMARY KEY,name TEXT,kind TEXT,source TEXT,edition TEXT,search TEXT,content TEXT); CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY,value TEXT);',
    );
    this.addIndexes();
    if (starter) this.seed(starter);
  }
  // Words are found through an FTS5 index over the search text, kept in step by triggers. The catalog index
  // holds everything that listing and ranking read, so neither touches the wide content rows. The word index
  // is keyed on row ids, so this database is never vacuumed and imports update rows in place.
  private addIndexes() {
    if (this.db.prepare("SELECT 1 FROM sqlite_master WHERE name='entries_fts'").get()) return;
    this.transaction(() =>
      this.db.exec(`
        CREATE INDEX IF NOT EXISTS entries_catalog ON entries(${BY_NAME}, kind, edition);
        CREATE VIRTUAL TABLE entries_fts USING fts5(search, content='entries', content_rowid='rowid', tokenize='unicode61 remove_diacritics 2');
        INSERT INTO entries_fts(entries_fts) VALUES('rebuild');
        CREATE TRIGGER entries_fts_insert AFTER INSERT ON entries BEGIN
          INSERT INTO entries_fts(rowid, search) VALUES(new.rowid, new.search);
        END;
        CREATE TRIGGER entries_fts_delete AFTER DELETE ON entries BEGIN
          INSERT INTO entries_fts(entries_fts, rowid, search) VALUES('delete', old.rowid, old.search);
        END;
        CREATE TRIGGER entries_fts_update AFTER UPDATE ON entries BEGIN
          INSERT INTO entries_fts(entries_fts, rowid, search) VALUES('delete', old.rowid, old.search);
          INSERT INTO entries_fts(rowid, search) VALUES(new.rowid, new.search);
        END;`),
    );
  }
  // The bundled library is re-read only when the file changes, and imported only when its content does.
  private seed(starter: string) {
    const { size, mtimeMs } = fs.statSync(starter),
      stamp = size + ':' + mtimeMs;
    if (this.meta('starter-stamp') === stamp) return;
    const content = fs.readFileSync(starter, 'utf8'),
      digest = createHash('sha256').update(content).digest('hex');
    if (this.meta('starter-digest') !== digest) {
      this.importData([JSON.parse(content)], false);
      this.setMeta('starter-digest', digest);
    }
    this.setMeta('starter-stamp', stamp);
  }
  private meta(key: string) {
    const row = this.db.prepare('SELECT value FROM meta WHERE key=?').get(key) as
      { value: string } | undefined;
    return row?.value;
  }
  private setMeta(key: string, value: string) {
    this.db.prepare('INSERT OR REPLACE INTO meta VALUES(?,?)').run(key, value);
  }
  private transaction<T>(work: () => T) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      this.db.exec('COMMIT');
      return result;
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }
  importData(packs: unknown[], overwrite = true) {
    const all = packs.map(normalizeRules);
    const entries = all.flatMap((p) => p.entries);
    if (!entries.length)
      throw new Error(
        'No supported entries found. Choose 5etools data JSON, not an index file. Inherited _copy entries must be exported with their full data.',
      );
    if (entries.length > 60000) throw new Error('Import at most 60,000 entries at a time.');
    const put = this.db.prepare(
      'INSERT INTO entries VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO ' +
        (overwrite
          ? 'UPDATE SET name=excluded.name,kind=excluded.kind,source=excluded.source,edition=excluded.edition,search=excluded.search,content=excluded.content'
          : 'NOTHING'),
    );
    const written = this.transaction(() => {
      let n = 0;
      for (const e of entries)
        n += Number(
          put.run(
            e.id,
            e.name,
            e.kind,
            e.source,
            e.edition,
            [e.name, e.source, e.summary, e.body].join(' ').toLowerCase(),
            JSON.stringify(e),
          ).changes,
        );
      return n;
    });
    this.overview = undefined;
    return {
      written,
      skipped: all.reduce((n, p) => n + p.skipped, 0),
      total: this.count('', []),
    };
  }
  private count(where: string, params: string[]) {
    return (
      this.db.prepare('SELECT count(*) AS n FROM entries' + where).get(...params) as { n: number }
    ).n;
  }
  search(input: {
    query?: string;
    kind?: string;
    source?: string;
    edition?: string;
    offset?: number;
  }) {
    const tokens = String(input.query || '')
      .toLowerCase()
      .slice(0, 200)
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 10);
    // Each typed word matches words that start with it. A word with punctuation, like half-orc or Tasha's,
    // matches as a phrase, and a lone letter after the punctuation is taken as typed, not as a prefix.
    const match = tokens
      .map(partsOf)
      .filter((parts) => parts.length)
      .map(
        (parts) =>
          '"' +
          parts.join(' ') +
          '"' +
          (parts.length === 1 || parts[parts.length - 1].length > 1 ? '*' : ''),
      )
      .join(' ');
    const matches = match
      ? (
          this.db
            .prepare('SELECT count(*) AS n FROM entries_fts WHERE entries_fts MATCH ?')
            .get(match) as { n: number }
        ).n
      : 0;
    const clauses: string[] = [],
      params: string[] = [];
    // With many matches the unary plus keeps SQLite scanning the catalog index instead of fetching every row.
    if (match) {
      clauses.push(
        (matches > SCAN_ABOVE ? '+' : '') +
          'rowid IN (SELECT rowid FROM entries_fts WHERE entries_fts MATCH ?)',
      );
      params.push(match);
    }
    // Pure punctuation, like "%", is matched literally.
    for (const token of tokens.filter((t) => !partsOf(t).length)) {
      clauses.push('search LIKE ? ' + ESCAPE);
      params.push('%' + likeEscape(token) + '%');
    }
    for (const key of ['kind', 'source', 'edition'] as const)
      if (input[key] && input[key] !== 'All') {
        clauses.push(key + '=?');
        params.push(String(input[key]).slice(0, key === 'source' ? 500 : 120));
      }
    const where = clauses.length ? ' WHERE ' + clauses.join(' AND ') : '';
    const offset = Math.max(0, Math.min(100000, Math.floor(Number(input.offset) || 0)));
    const query = tokens.join(' ');
    const nameScore = tokens
      .map(() => 'CASE WHEN name LIKE ? ' + ESCAPE + ' THEN 1 ELSE 0 END')
      .join(' + ');
    const order = query
      ? 'CASE WHEN lower(name)=? THEN 0 WHEN name LIKE ? ' +
        ESCAPE +
        ' THEN 1 ELSE 2 END, (' +
        nameScore +
        ') DESC, ' +
        BY_NAME
      : BY_NAME;
    const orderParams = query
      ? [query, likeEscape(query) + '%', ...tokens.map((token) => '%' + likeEscape(token) + '%')]
      : [];
    const page = this.db
      .prepare(
        'SELECT rowid AS id FROM entries' + where + ' ORDER BY ' + order + ' LIMIT 50 OFFSET ?',
      )
      .all(...params, ...orderParams, offset) as { id: number }[];
    const read = this.db.prepare('SELECT content FROM entries WHERE rowid=?');
    const overview = this.summary();
    return {
      entries: page.map(({ id }) => {
        const e = JSON.parse((read.get(id) as { content: string }).content) as RuleEntry;
        return { ...e, body: '' };
      }),
      total: !clauses.length
        ? overview.total
        : match && clauses.length === 1
          ? matches
          : this.count(where, params),
      offset,
      facets: overview.facets,
    };
  }
  // The library's size and categories change only on import, so they are counted once.
  private summary() {
    const distinct = (column: string) =>
      this.db
        .prepare(`SELECT DISTINCT ${column} AS value FROM entries ORDER BY ${column}`)
        .all() as Facet[];
    return (this.overview ??= {
      total: this.count('', []),
      facets: {
        kinds: distinct('kind'),
        sources: distinct('source'),
        editions: distinct('edition'),
      },
    });
  }
  // Which of these creatures the library has, by their exact names.
  creatures(names: readonly string[]) {
    const find = this.db.prepare(
      "SELECT 1 FROM entries WHERE kind='Creature' AND lower(name)=? LIMIT 1",
    );
    return names.filter((name) => !!find.get(name.toLowerCase()));
  }
  get(id: string) {
    const row = this.db.prepare('SELECT content FROM entries WHERE id=?').get(id) as
      { content: string } | undefined;
    if (!row) throw new Error('Reference not found. Refresh the library.');
    return JSON.parse(row.content) as RuleEntry;
  }
  close() {
    this.db.close();
  }
}
