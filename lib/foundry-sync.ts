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
import { newPin, pinName, withPin, type MapPin } from './maps';
import { artFor, words } from './token-art';
import {
  memoryOf,
  type FoundryEdit,
  type FoundryLogEntry,
  type FoundryPin,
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
    waypointVtt?: string;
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
export type FoundryDrawing = {
  _id: string;
  x: number;
  y: number;
  shape: { type: 'r'; width: number; height: number };
  text: string;
  fontSize: number;
  textColor: string;
  fillType: 1;
  fillColor: string;
  fillAlpha: number;
  strokeWidth: 0;
  hidden: true;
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
  grid: { type: 0 } | { type: 1; size: number; distance: number; units: string };
  tokenVision: boolean;
  background: { src: string | null };
  asset: { id: string; name: string };
  notes: FoundryNote[];
  // The DM's own pins, as hidden text drawings: a label only the GM sees.
  drawings: FoundryDrawing[];
  // From a Dungeon Alchemist export: its walls, doors and lights, and how dark the scene is (lib/foundry-apply puts
  // the lighting where each Foundry version keeps it). flags.world.waypointVtt says which walls these are.
  walls?: FoundryWall[];
  lights?: FoundryLight[];
  darkness?: number;
  globalLight?: boolean;
  flags: Flags;
};
export type FoundryWall = {
  c: number[];
  move: number;
  light: number;
  sight: number;
  sound: number;
  door: number;
  ds: number;
  flags: Flags;
};
export type FoundryLight = {
  x: number;
  y: number;
  walls: true;
  vision: false;
  config: { dim: number; bright: number; color?: string; alpha?: number };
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

// A picture's id comes from all of its text, megabytes of it, and every sync asks for every one, so each is worked out
// once.
const pictureIds = new Map<string, string>();
function pictureId(image: string) {
  let id = pictureIds.get(image);
  if (!id) {
    if (pictureIds.size >= 500) pictureIds.clear();
    id = foundryId(image);
    pictureIds.set(image, id);
  }
  return id;
}

const extOf = (dataUrl: string) =>
  ({ 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' })[
    /^data:(image\/[a-z]+);/.exec(dataUrl)?.[1] || ''
  ] || 'png';

// A creature's token picture (lib/token-art) as Foundry gets it: the file it goes in, named for what it holds so a new
// picture is a new file, and the picture for the bridge to hand over.
export function tokenArtFor(c: Campaign, ...names: (string | undefined)[]) {
  const art = artFor(memoryOf(c).tokens || [], ...names);
  if (!art) return null;
  const id = pictureId(art.image);
  const slug = words(art.name).replace(/ /g, '-').slice(0, 60) || 'token';
  const ext = art.image.startsWith('data:image/webp') ? 'webp' : 'png';
  return {
    ref: { id, name: slug + '-' + id.slice(0, 6).toLowerCase() + '.' + ext },
    image: art.image,
  };
}

// A pin made from a note the GM added in Foundry is named after it. The next sync finds a party pin's note by that, and
// makes it the pin; a pin for the DM alone leaves the note to the GM. The ids Foundry makes are 16 letters and digits.
const pinFrom = (note: string, as: 'dm' | 'party') =>
  (as === 'party' ? 'fvtt-' : 'fvtt-dm-') + note.replace(/[^\w-]/g, '').slice(0, 40);
const noteOf = (pin: MapPin) => /^fvtt-([A-Za-z0-9]{16})$/.exec(pin.id)?.[1];

// Every pin's name and DM note go to a GM-only entry. Shared pins also become notes on the scene, each linked to the wiki
// page players know or to an entry that holds only the pin's name, so players see what Waypoint's player map shows.
// The DM's own pins become hidden text drawings on the scene: labels only the GM sees.
export function liveBundle(
  c: Campaign,
  parts: readonly LivePart[],
  now = new Date().toISOString(),
  opts: { enrich?: boolean } = {},
) {
  const base = foundryBundle(c, parts.filter((p) => p !== 'maps') as FoundryPart[], now, opts);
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
        notes: FoundryNote[] = [],
        drawings: FoundryDrawing[] = [];
      // A map from Dungeon Alchemist is a scene at the export's size; pins sit at the same share of it.
      const v = map.vtt,
        sceneW = v ? v.width : map.width,
        sceneH = v ? v.height : map.height,
        labelSize = Math.max(24, Math.min(56, Math.round(sceneW / 80)));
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
        // A DM pin is a hidden label, not a note: a note whose entry a player's Foundry doesn't have can show to that
        // player, while a hidden drawing shows only to the GM in every Foundry version. Its key is the pin's, so the GM
        // dragging it moves the pin in Waypoint too.
        if (!pin.shared) {
          // Even sizes, so the label's middle is the pin's own point.
          const w = 2 * Math.round((name.length * labelSize * 0.62 + labelSize) / 2),
            h = 2 * Math.round(labelSize * 0.8);
          drawings.push({
            _id: id('dmpin:' + map.id + ':' + pin.id),
            x: Math.round(pin.x * sceneW - w / 2),
            y: Math.round(pin.y * sceneH - h / 2),
            shape: { type: 'r', width: w, height: h },
            text: name,
            fontSize: labelSize,
            textColor: '#ffffff',
            fillType: 1,
            fillColor: '#000000',
            fillAlpha: 0.55,
            strokeWidth: 0,
            hidden: true,
            flags: flags('pin:' + map.id + ':' + pin.id),
          });
          return;
        }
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
          _id: noteOf(pin) || id('pin:' + map.id + ':' + pin.id),
          entryId,
          pageId,
          x: Math.round(pin.x * sceneW),
          y: Math.round(pin.y * sceneH),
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
      const asset = pictureId(map.image);
      assets[asset] = map.image;
      // A map from Dungeon Alchemist is a scene at the export's size, its grid, walls and lights, seen through the
      // tokens' eyes; the picture stretches to fit it. Other maps are gridless pictures.
      const vttKey = { world: { waypoint: 'vtt' } };
      scenes.push({
        _id: id('scene:' + map.id),
        name: map.title,
        folder: sceneFolder,
        navigation: false,
        ownership: { default: NONE },
        width: sceneW,
        height: sceneH,
        padding: 0,
        grid: v ? { type: 1, size: v.grid, distance: v.distance, units: v.units } : { type: 0 },
        tokenVision: !!v,
        background: { src: null },
        asset: { id: asset, name: asset + '.' + extOf(map.image) },
        notes,
        drawings,
        ...(v
          ? {
              walls: v.walls.map(([x1, y1, x2, y2, move, light, sight, sound, door, ds]) => ({
                c: [x1, y1, x2, y2],
                move,
                light,
                sight,
                sound,
                door,
                ds,
                flags: vttKey,
              })),
              lights: v.lights.map((l) => ({
                x: l.x,
                y: l.y,
                walls: true as const,
                vision: false as const,
                config: {
                  dim: l.dim,
                  bright: l.bright,
                  ...(l.color ? { color: l.color, alpha: l.alpha ?? 0.5 } : {}),
                },
                flags: vttKey,
              })),
              darkness: v.darkness,
              globalLight: v.globalLight,
            }
          : {}),
        flags: v
          ? { world: { waypoint: 'scene:' + map.id, waypointVtt: foundryId(JSON.stringify(v)) } }
          : flags('scene:' + map.id),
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
    actors: base.actors
      .map((a): FoundryCreature => {
        const art = tokenArtFor(c, a.name);
        if (!art) return a;
        assets[art.ref.id] = art.image;
        return { ...a, art: art.ref };
      })
      .map(mark),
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
  return { ...f, parts, log: f.log || [], edits: f.edits || [], pins: f.pins || [] };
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
      pages: m.pages.map((p) => (p.id === target.id ? rewritten(p, body, now) : p)),
    },
  };
}
// A page with new text from Foundry, and the text it had in its history.
const rewritten = (p: WikiPage, body: string, now: string): WikiPage => ({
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
});

// Journal entries made in Foundry, brought into the wiki: one page each, players' entries as "Party knows". Bringing the
// same entry again updates its page, and the text it had stays in the page's history.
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
    if (at < 0) pages.push(page);
    else if (pages[at].body !== body) pages[at] = rewritten(pages[at], body, now);
  }
  return { ...c, memory: { ...m, pages } };
}

// Pins from the table. A pin the DM drags on a Foundry scene moves on Waypoint's map; a note the DM adds on a Waypoint
// scene waits to be taken as a new pin, for the DM only or for the party.
const share = (v: unknown) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : null;
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
export function moveFoundryPin(
  c: Campaign,
  e: { key?: unknown; x?: unknown; y?: unknown; campaign?: unknown },
  now = new Date().toISOString(),
): Campaign {
  const hit =
    e.campaign === c.id && typeof e.key === 'string' ? /^pin:([^:]+):(.+)$/.exec(e.key) : null;
  const x = share(e.x),
    y = share(e.y);
  if (!hit || x === null || y === null) return c;
  const m = memoryOf(c);
  const map = (m.maps || []).find((x) => x.id === hit[1]),
    pin = map?.pins.find((p) => p.id === hit[2]);
  if (!map || !pin || (Math.abs(pin.x - x) < 0.0005 && Math.abs(pin.y - y) < 0.0005)) return c;
  return {
    ...c,
    memory: {
      ...m,
      maps: (m.maps || []).map((x2) =>
        x2.id === map.id ? withPin(map, { ...pin, x, y }, now) : x2,
      ),
    },
  };
}
export function addFoundryPin(
  c: Campaign,
  e: {
    id?: unknown;
    scene?: unknown;
    map?: unknown;
    x?: unknown;
    y?: unknown;
    text?: unknown;
    campaign?: unknown;
    at: number;
  },
): Campaign {
  const x = share(e.x),
    y = share(e.y),
    id = str(e.id, 80),
    scene = str(e.scene, 80),
    map = str(e.map, 120);
  if (e.campaign !== c.id || !id || !scene || x === null || y === null) return c;
  if (!(memoryOf(c).maps || []).some((m) => m.id === map)) return c;
  const offer: FoundryPin = {
    id,
    at: new Date(e.at).toISOString(),
    scene,
    map,
    x,
    y,
    text: str(e.text, 120),
  };
  const pins = [...foundryOf(c).pins.filter((p) => p.id !== id), offer].slice(-40);
  return setFoundry(c, { pins });
}
// Takes a note from Foundry as a pin (linked to the wiki page of the same name, if there is one), or turns it down.
// The pin comes back too, when there is one.
export function resolveFoundryPin(
  c: Campaign,
  id: string,
  as: 'dm' | 'party' | null,
  now = new Date().toISOString(),
): { campaign: Campaign; pin?: MapPin; full?: boolean } {
  const f = foundryOf(c),
    offer = f.pins.find((p) => p.id === id);
  const next = setFoundry(c, { pins: f.pins.filter((p) => p.id !== id) });
  if (!offer || !as) return { campaign: next };
  const m = memoryOf(next);
  const map = (m.maps || []).find((x) => x.id === offer.map);
  if (!map) return { campaign: next };
  const name = offer.text.toLowerCase();
  const page = name ? m.pages.find((p) => p.title.trim().toLowerCase() === name) : undefined;
  const pin: MapPin = {
    ...newPin(offer, pinFrom(offer.id, as), page),
    label: offer.text || (page ? page.title.slice(0, 120) : ''),
    shared: as === 'party',
  };
  const placed = withPin(map, pin, now);
  if (placed === map) return { campaign: c, full: true };
  return {
    campaign: {
      ...next,
      memory: { ...m, maps: (m.maps || []).map((x) => (x.id === map.id ? placed : x)) },
    },
    pin,
  };
}

// Player characters in the Foundry world, for the party roster.
export type FoundryCharacter = {
  id: string;
  name: string;
  player: string;
  level: number;
  classes: string;
  ac: number | null;
  hp: number | null;
  // A player's own character in Foundry. Sheets that aren't (a summon, a character builder) come unticked. An older
  // module doesn't say, so its characters all count.
  assigned: boolean;
};
export function foundryCharacters(list: unknown): FoundryCharacter[] {
  if (!Array.isArray(list)) return [];
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  return list
    .filter((x): x is Record<string, unknown> => !!x && typeof x === 'object')
    .map((x) => ({
      id: str(x.id, 80),
      name: str(x.name, 120),
      player: str(x.player, 120),
      level: Math.max(1, Math.min(20, Math.round(num(x.level) || 1))),
      classes: str(x.classes, 120),
      ac: num(x.ac),
      hp: num(x.hp),
      assigned: x.assigned !== false,
    }))
    .filter((x) => x.id && x.name)
    .slice(0, 40);
}
// Brings characters into the roster: one already there by name gets the level (and player, if it had none); a new one
// is added while the roster has room (12).
export function importFoundryCharacters(c: Campaign, picked: FoundryCharacter[]): Campaign {
  const m = memoryOf(c);
  const roster = [...(m.roster || [])];
  for (const p of picked) {
    const at = roster.findIndex((r) => r.name.trim().toLowerCase() === p.name.toLowerCase());
    if (at >= 0) {
      roster[at] = { ...roster[at], level: p.level, player: roster[at].player || p.player };
      continue;
    }
    if (roster.length >= 12) continue;
    const facts = [
      p.classes ? p.classes : 'Level ' + p.level,
      p.ac !== null ? 'AC ' + p.ac : '',
      p.hp !== null ? p.hp + ' hp' : '',
    ].filter(Boolean);
    roster.push({
      id: 'fvtt-' + p.id.replace(/[^\w-]/g, '').slice(0, 40),
      name: p.name,
      player: p.player,
      level: p.level,
      notes: ('From Foundry: ' + facts.join(' · ') + '.').slice(0, 600),
    });
  }
  return { ...c, memory: { ...m, roster } };
}
