import type { Campaign } from './campaign';
import { partyKnows } from './campaign-book';
import {
  escapeHtml,
  foundryBundle,
  foundryHtml,
  foundryId,
  foundryParts,
  NONE,
  OBSERVER,
  type FoundryCreature,
  type FoundryFolder,
  type FoundryJournal,
  type FoundryPage,
  type FoundryPart,
  type FoundryTable,
} from './foundry-export';
import type { LiveBundle } from './foundry-diff';
import { htmlToMarkdown } from './foundry-html';
import { pinName } from './maps';
import {
  memoryOf,
  type FoundryEdit,
  type FoundryLogEntry,
  type Memory,
  type WikiPage,
} from './memory';

// The live link's bundle: the file export (lib/foundry-export.ts) plus the maps as scenes, with every document marked
// with its campaign and a hash of its content so a sync sends only what changed (lib/foundry-diff.ts).
export const liveParts = [...foundryParts, 'maps'] as const;
export type LivePart = (typeof liveParts)[number];
export const livePartLabels: Record<LivePart, string> = {
  wiki: 'Wiki pages',
  handouts: 'Handouts',
  sessions: 'Session plans',
  tables: 'Roll tables',
  creatures: 'Stat blocks',
  maps: 'Maps',
};

type Flags = {
  world: {
    waypoint: string;
    waypointHash?: string;
    waypointCampaign?: string;
    waypointRetired?: boolean;
  };
};
export type FoundryNote = {
  _id: string;
  entryId: string;
  pageId: string;
  x: number;
  y: number;
  iconSize: number;
  fontSize: number;
  text: string;
  texture: { src: string };
  global: boolean;
  flags: Flags;
};
export type FoundryScene = {
  _id: string;
  name: string;
  folder: string | null;
  navigation: false;
  ownership: { default: number };
  width: number;
  height: number;
  padding: 0;
  grid: { type: 0 };
  tokenVision: false;
  background: { src: string | null };
  asset: { id: string; name: string };
  notes: FoundryNote[];
  flags: Flags;
};
type AnyDoc = { _id: string; name: string; flags: Flags };
// What liveBundle makes, with each list's own document type.
export type FoundryLiveBundle = Omit<
  LiveBundle,
  'folders' | 'journal' | 'tables' | 'actors' | 'scenes' | 'retiredFolders'
> & {
  folders: FoundryFolder[];
  journal: FoundryJournal[];
  tables: FoundryTable[];
  actors: FoundryCreature[];
  scenes: FoundryScene[];
  retiredFolders: FoundryFolder[];
};

const extOf = (dataUrl: string) =>
  ({ 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' })[
    /^data:(image\/[a-z]+);/.exec(dataUrl)?.[1] || ''
  ] || 'png';

// Every pin's name and DM note go to a GM-only entry. Shared pins also become notes on the scene, each linked to the wiki
// page players know or to an entry that holds only the pin's name, so players see what Waypoint's player map shows.
export function liveBundle(
  c: Campaign,
  parts: readonly LivePart[],
  now = new Date().toISOString(),
) {
  const base = foundryBundle(c, parts.filter((p) => p !== 'maps') as FoundryPart[], now);
  const id = (key: string) => foundryId(c.id + ':' + key);
  const flags = (key: string): Flags => ({ world: { waypoint: key } });
  const m = memoryOf(c);
  const maps = parts.includes('maps') ? (m.maps || []).filter((x) => x.image) : [];
  const rootName = c.name.trim() + ' (Waypoint)';
  const folders: FoundryFolder[] = [...base.folders];
  const folder = (
    key: string,
    name: string,
    type: FoundryFolder['type'],
    parent: string | null,
  ) => {
    const have = folders.find((f) => f.flags.world.waypoint === 'folder:' + key);
    if (have) return have._id;
    const f: FoundryFolder = {
      _id: id('folder:' + key),
      name,
      type,
      folder: parent,
      sorting: 'a',
      sort: folders.length * 1000,
      flags: flags('folder:' + key),
    };
    folders.push(f);
    return f._id;
  };
  const journal: FoundryJournal[] = [...base.journal];
  const scenes: FoundryScene[] = [];
  const assets: Record<string, string> = {};
  const visiblePage = new Set(
    parts.includes('wiki') ? m.pages.filter(partyKnows).map((p) => p.id) : [],
  );
  const page = (key: string, name: string, content: string, sort: number): FoundryPage => ({
    _id: id(key),
    name,
    type: 'text',
    sort,
    title: { show: true, level: 1 },
    text: { content, format: 1 },
    flags: flags(key),
  });
  if (maps.length) {
    const mapFolder = folder(
      'maps',
      'Maps',
      'JournalEntry',
      folder('journal', rootName, 'JournalEntry', null),
    );
    const sceneFolder = folder('scenes', rootName, 'Scene', null);
    for (const map of maps) {
      const dmPages: FoundryPage[] = [],
        sharedPages: FoundryPage[] = [],
        notes: FoundryNote[] = [];
      const dmEntry = id('mapdm:' + map.id),
        sharedEntry = id('mappins:' + map.id);
      map.pins.forEach((pin, i) => {
        const name = pinName(pin, m.pages, i);
        const dmKey = 'mapdm:' + map.id + ':' + pin.id;
        dmPages.push(
          page(
            dmKey,
            name,
            (pin.shared
              ? '<p><em>Players see this pin.</em></p>'
              : '<p><em>Only you see this pin.</em></p>') +
              (pin.note.trim() ? foundryHtml(pin.note) : ''),
            (i + 1) * 1000,
          ),
        );
        // Only shared pins go on the scene. A DM pin stays in the GM-only entry: a note whose entry a player's
        // Foundry doesn't have would show to that player.
        if (!pin.shared) return;
        let entryId = sharedEntry,
          pageId = '';
        if (pin.pageId && visiblePage.has(pin.pageId)) {
          entryId = id('page:' + pin.pageId);
          pageId = id('page:' + pin.pageId + ':text');
        } else {
          const key = 'mappins:' + map.id + ':' + pin.id;
          sharedPages.push(page(key, name, '<p>' + escapeHtml(name) + '</p>', (i + 1) * 1000));
          pageId = id(key);
        }
        notes.push({
          _id: id('pin:' + map.id + ':' + pin.id),
          entryId,
          pageId,
          x: Math.round(pin.x * map.width),
          y: Math.round(pin.y * map.height),
          iconSize: 48,
          fontSize: 28,
          text: name,
          texture: { src: 'icons/svg/book.svg' },
          global: true,
          flags: flags('pin:' + map.id + ':' + pin.id),
        });
      });
      if (dmPages.length)
        journal.push({
          _id: dmEntry,
          name: map.title + ' · DM pins',
          folder: mapFolder,
          sort: 0,
          ownership: { default: NONE },
          pages: dmPages,
          flags: flags('mapdm:' + map.id),
        });
      if (sharedPages.length)
        journal.push({
          _id: sharedEntry,
          name: map.title + ' · Pins',
          folder: mapFolder,
          sort: 0,
          ownership: { default: OBSERVER },
          pages: sharedPages,
          flags: flags('mappins:' + map.id),
        });
      const asset = foundryId(map.image);
      assets[asset] = map.image;
      scenes.push({
        _id: id('scene:' + map.id),
        name: map.title,
        folder: sceneFolder,
        navigation: false,
        ownership: { default: NONE },
        width: map.width,
        height: map.height,
        padding: 0,
        grid: { type: 0 },
        tokenVision: false,
        background: { src: null },
        asset: { id: asset, name: asset + '.' + extOf(map.image) },
        notes,
        flags: flags('scene:' + map.id),
      });
    }
  }
  const retiredFolders = (['JournalEntry', 'RollTable', 'Actor'] as const).map(
    (type): FoundryFolder => ({
      _id: id('folder:retired:' + type),
      name: 'Removed from Waypoint',
      type,
      folder: null,
      sorting: 'a',
      sort: 999000,
      flags: flags('folder:retired:' + type),
    }),
  );
  // The campaign and a hash of everything else, so a later sync can tell what changed.
  const mark = <T extends AnyDoc>(d: T): T => {
    const out = { ...d, flags: { world: { ...d.flags.world, waypointCampaign: c.id } } };
    const hash = foundryId(JSON.stringify(out));
    out.flags.world = { ...out.flags.world, waypointHash: hash, waypointRetired: false };
    return out;
  };
  const bundle: FoundryLiveBundle = {
    format: 'waypoint-foundry',
    version: 2,
    campaign: c.name,
    campaignId: c.id,
    exported: now,
    folders: folders.map(mark),
    journal: journal.map(mark),
    tables: base.tables.map(mark),
    actors: base.actors.map(mark),
    scenes: scenes.map(mark),
    retiredFolders: retiredFolders.map(mark),
  };
  return { bundle, assets };
}

// Foundry's ids for the things Waypoint can show or run there.
export const foundryDocId = (c: Pick<Campaign, 'id'>, key: string) => foundryId(c.id + ':' + key);

// The live link's settings for a campaign, with what it sends by default: everything.
export function foundryOf(c: Campaign) {
  const f = memoryOf(c).foundry || {};
  const parts = (f.parts || liveParts).filter((p): p is LivePart =>
    (liveParts as readonly string[]).includes(p),
  );
  return { ...f, parts, log: f.log || [], edits: f.edits || [] };
}
export function setFoundry(c: Campaign, change: Partial<NonNullable<Memory['foundry']>>): Campaign {
  const m = memoryOf(c);
  return { ...c, memory: { ...m, foundry: { ...m.foundry, ...change } } };
}

// What came over from the table: chat lines and rolls, newest last, kept to the last 400.
export type TableEvent = {
  type: string;
  id?: unknown;
  who?: unknown;
  user?: unknown;
  text?: unknown;
  flavor?: unknown;
  whisper?: unknown;
  rolls?: unknown;
  at: number;
};
export function logEntryFrom(e: TableEvent, sessionId?: string): FoundryLogEntry | null {
  if (e.type !== 'chat') return null;
  const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const rolls = Array.isArray(e.rolls)
    ? (e.rolls as { formula?: unknown; total?: unknown }[])
        .filter((r) => r && typeof r.formula === 'string')
        .map((r) => r.formula + ' = ' + (typeof r.total === 'number' ? r.total : '?'))
    : [];
  const text = [str(e.flavor, 300), rolls.length ? '' : str(e.text, 2000)]
    .filter(Boolean)
    .join(' — ');
  if (!text && !rolls.length) return null;
  return {
    id: str(e.id, 60) || 'f' + e.at,
    at: new Date(e.at).toISOString(),
    ...(sessionId ? { sessionId } : {}),
    who: str(e.who, 120) || str(e.user, 120) || 'Someone',
    text: text.slice(0, 2000),
    ...(rolls.length ? { roll: rolls.join(', ').slice(0, 200) } : {}),
    ...(e.whisper === true ? { whisper: true } : {}),
  };
}
export function addFoundryLog(c: Campaign, entries: FoundryLogEntry[]): Campaign {
  if (!entries.length) return c;
  const f = foundryOf(c);
  const have = new Set(f.log.map((l) => l.id));
  const log = [...f.log, ...entries.filter((e) => !have.has(e.id))].slice(-400);
  return setFoundry(c, { log });
}

// An edit made in Foundry to a page Waypoint made, waiting for the DM to accept it. Only wiki pages and handouts come back.
export function editTarget(c: Campaign, key: string) {
  const m = memoryOf(c);
  const page = /^page:(.+):text$/.exec(key),
    handout = /^handout:(.+):text$/.exec(key);
  if (page) {
    const p = m.pages.find((x) => x.id === page[1]);
    return p ? { kind: 'page' as const, id: p.id, title: p.title, body: p.body } : null;
  }
  if (handout) {
    const h = (m.handouts || []).find((x) => x.id === handout[1]);
    return h ? { kind: 'handout' as const, id: h.id, title: h.title, body: h.body } : null;
  }
  return null;
}
export function addFoundryEdit(
  c: Campaign,
  e: { key?: unknown; name?: unknown; html?: unknown; campaign?: unknown; at: number },
) {
  if (e.campaign !== c.id || typeof e.key !== 'string' || typeof e.html !== 'string') return c;
  const target = editTarget(c, e.key);
  if (!target || htmlToMarkdown(e.html) === target.body.trim()) return c;
  const edit: FoundryEdit = {
    id: 'e' + e.at + Math.random().toString(36).slice(2, 6),
    at: new Date(e.at).toISOString(),
    key: e.key,
    name: (typeof e.name === 'string' && e.name.slice(0, 200)) || target.title,
    html: e.html.slice(0, 60000),
  };
  // A newer edit of the same page replaces the one waiting.
  const edits = [...foundryOf(c).edits.filter((x) => x.key !== edit.key), edit].slice(-40);
  return setFoundry(c, { edits });
}
export function resolveFoundryEdit(
  c: Campaign,
  id: string,
  accept: boolean,
  now = new Date().toISOString(),
): Campaign {
  const f = foundryOf(c),
    edit = f.edits.find((x) => x.id === id);
  const next = setFoundry(c, { edits: f.edits.filter((x) => x.id !== id) });
  if (!edit || !accept) return next;
  const target = editTarget(c, edit.key);
  if (!target) return next;
  const body = htmlToMarkdown(edit.html),
    m = memoryOf(next);
  if (target.kind === 'handout')
    return {
      ...next,
      memory: {
        ...m,
        handouts: (m.handouts || []).map((h) =>
          h.id === target.id ? { ...h, body, updated: now } : h,
        ),
      },
    };
  return {
    ...next,
    memory: {
      ...m,
      pages: m.pages.map((p) =>
        p.id === target.id
          ? {
              ...p,
              body,
              updated: now,
              history: [
                {
                  sourceId: p.sourceId,
                  quote: p.quote,
                  body: p.body,
                  status: p.status,
                  visibility: p.visibility,
                  date: p.updated,
                },
                ...p.history,
              ],
            }
          : p,
      ),
    },
  };
}

// Journal entries made in Foundry, brought into the wiki: one page each, players' entries as "Party knows". Bringing the
// same entry again updates its page.
export type FoundryEntry = {
  id: string;
  name: string;
  players: boolean;
  pages: { name: string; html: string }[];
};
export function importFoundryEntries(
  c: Campaign,
  entries: FoundryEntry[],
  now = new Date().toISOString(),
): Campaign {
  const m = memoryOf(c);
  const pages = [...m.pages];
  for (const e of entries) {
    const id = 'foundry-' + e.id.replace(/[^\w-]/g, '').slice(0, 40);
    const body = e.pages
      .map((p) => {
        const md = htmlToMarkdown(p.html);
        return e.pages.length > 1 || (p.name && p.name !== e.name)
          ? '## ' + p.name + '\n\n' + md
          : md;
      })
      .filter((t) => t.trim())
      .join('\n\n');
    const at = pages.findIndex((p) => p.id === id);
    const page: WikiPage = {
      id,
      title: e.name.slice(0, 200) || 'From Foundry',
      kind: 'Lore',
      body,
      aliases: '',
      status: 'Confirmed',
      visibility: e.players ? 'Party knows' : 'DM only',
      sourceId: '',
      quote: '',
      updated: now,
      history: [],
    };
    if (at >= 0) pages[at] = { ...pages[at], body, updated: now };
    else pages.push(page);
  }
  return { ...c, memory: { ...m, pages } };
}
