import { z } from 'zod';

// Campaign maps: an image the DM adds, with pins placed on it. A pin can name a wiki page, and can be shown to players.
// Positions are fractions of the image's width and height, so a pin stays put however large the map is drawn.
export const MAP_IMAGE_MAX = 6_000_000,
  MAP_LIMIT = 48,
  PIN_LIMIT = 300,
  FOG_LIMIT = 4000,
  WALL_LIMIT = 8000,
  LIGHT_LIMIT = 800;
export const MAP_SIDE = 2400,
  // A map with walls from Dungeon Alchemist keeps its picture's full size (up to what Foundry can draw), so Foundry
  // doesn't stretch a smaller copy across the scene.
  VTT_SIDE = 8192;
export const mapImage = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

// What a pin marks. A pin without a kind takes one from its wiki page.
export const pinKinds = [
  'place',
  'town',
  'person',
  'faction',
  'quest',
  'danger',
  'treasure',
  'lore',
] as const;
export type PinKind = (typeof pinKinds)[number];
export const pinKindLabels: Record<PinKind, string> = {
  place: 'Place',
  town: 'Settlement',
  person: 'Person',
  faction: 'Faction',
  quest: 'Quest',
  danger: 'Danger',
  treasure: 'Treasure',
  lore: 'Lore',
};
// The same in light and dark: pins sit on the map image, not on the app's paper.
export const pinColors: Record<PinKind, string> = {
  place: '#2c7a8c',
  town: '#5a5fa8',
  person: '#3f7d4e',
  faction: '#a8711f',
  quest: '#8a5aa8',
  danger: '#b23a2e',
  treasure: '#b08413',
  lore: '#6e6458',
};
export const mapUnits = ['miles', 'km', 'feet', 'metres'] as const;
export type MapUnit = (typeof mapUnits)[number];

const fraction = z.number().min(0).max(1);
const mapPin = z.object({
  id: z.string(),
  x: fraction,
  y: fraction,
  label: z.string().max(120),
  pageId: z.string().optional(),
  note: z.string().max(1000),
  shared: z.boolean(),
  kind: z.enum(pinKinds).optional(),
  // Another map this pin opens, such as a city on a region map.
  mapId: z.string().optional(),
});
// Fog marks draw in order: each reveals a circle, or covers it again with hide. r is a share of the map's width.
const fogMark = z.object({
  x: fraction,
  y: fraction,
  r: z.number().positive().max(1),
  hide: z.literal(true).optional(),
});
// Walls, doors and lights for Foundry, from a Dungeon Alchemist Foundry export (or any Foundry scene file) added with
// the map. They stay in the export's own pixels and the Foundry scene takes that size, so they line up however small
// Waypoint keeps the picture. A wall is [x1, y1, x2, y2, move, light, sight, sound, door, door state] in Foundry 10's
// numbers: 0 none, 10 limited, 20 normal; a door is 0 none, 1 door, 2 secret, and its state 0 shut, 1 open, 2 locked.
const light = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  dim: z.number().min(0).max(1000),
  bright: z.number().min(0).max(1000),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
  alpha: z.number().min(0).max(1).optional(),
});
export const mapVtt = z.object({
  width: z.number().int().min(50).max(30000),
  height: z.number().int().min(50).max(30000),
  // One square's side, in pixels, and what it measures.
  grid: z.number().int().min(20).max(1000),
  distance: z.number().positive().max(10000),
  units: z.string().max(20),
  darkness: z.number().min(0).max(1),
  globalLight: z.boolean(),
  walls: z.array(z.array(z.number().finite()).length(10)).max(WALL_LIMIT),
  lights: z.array(light).max(LIGHT_LIMIT),
});
export type MapVtt = z.infer<typeof mapVtt>;

export const campaignMap = z.object({
  id: z.string(),
  title: z.string().min(1).max(200),
  image: z.string().max(MAP_IMAGE_MAX).regex(mapImage),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  pins: z.array(mapPin).max(PIN_LIMIT),
  updated: z.string(),
  // How far it is from the map's left edge to its right.
  scale: z.object({ across: z.number().positive().max(1e6), unit: z.enum(mapUnits) }).optional(),
  // size is one cell's width as a share of the map's width (flat side to flat side for hexes).
  grid: z
    .object({ type: z.enum(['square', 'hex']), size: z.number().min(0.004).max(0.25) })
    .optional(),
  party: z.object({ x: fraction, y: fraction }).optional(),
  fog: z.object({ on: z.boolean(), marks: z.array(fogMark).max(FOG_LIMIT) }).optional(),
  vtt: mapVtt.optional(),
});
export type MapPin = z.infer<typeof mapPin>;
export type CampaignMap = z.infer<typeof campaignMap>;
export type FogMark = z.infer<typeof fogMark>;

const clamp01 = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.5);
const round4 = (v: number) => Math.round(v * 10000) / 10000;
export const titleFromFile = (name: string) =>
  name
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .trim()
    .slice(0, 200) || 'Map';

// A Foundry scene file's walls, doors, lights and grid: Dungeon Alchemist's export (Foundry 9's shape: sense, and
// tintColor on lights) or a scene exported from Foundry 10 or newer (light and sight, and a light's config).
type Loose = Record<string, unknown>;
const num = (v: unknown, or: number) => (typeof v === 'number' && Number.isFinite(v) ? v : or);
const obj = (v: unknown): Loose =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Loose) : {};
export function readVtt(raw: unknown): MapVtt {
  const r = obj(raw);
  const g = typeof r.grid === 'object' ? obj(r.grid) : { size: r.grid };
  const width = Math.round(num(r.width, 0)),
    height = Math.round(num(r.height, 0));
  if (width < 50 || height < 50 || !(Array.isArray(r.walls) || Array.isArray(r.lights)))
    throw new Error(
      'That is not a Foundry scene file, such as Dungeon Alchemist’s Foundry export.',
    );
  const walls = (Array.isArray(r.walls) ? r.walls : []).map(obj);
  // Foundry 9 has one sense and counts 1 normal, 2 limited; Foundry 10 splits light and sight, 20 normal, 10 limited.
  const old = walls.some((w) => 'sense' in w);
  const sense = (v: unknown) => {
    const n = Math.round(num(v, old ? 1 : 20));
    return old ? (n === 2 ? 10 : n ? 20 : 0) : Math.min(50, Math.max(0, n));
  };
  const env = obj(r.environment);
  const out: MapVtt = {
    width,
    height,
    grid: Math.min(1000, Math.max(20, Math.round(num(g.size, 100)))),
    distance: Math.min(10000, Math.max(0.01, num(g.distance ?? r.gridDistance, 5))),
    units: String(g.units ?? r.gridUnits ?? 'ft').slice(0, 20),
    darkness: Math.min(1, Math.max(0, num(r.darkness ?? env.darknessLevel, 0))),
    globalLight: !!(r.globalLight ?? obj(env.globalLight).enabled),
    walls: walls
      .filter((w) => Array.isArray(w.c) && w.c.length === 4 && w.c.every((v) => Number.isFinite(v)))
      .slice(0, WALL_LIMIT)
      .map((w) => [
        ...(w.c as number[]).map(Math.round),
        sense(w.move),
        sense(old ? w.sense : w.light),
        sense(old ? w.sense : w.sight),
        sense(w.sound),
        Math.min(2, Math.max(0, Math.round(num(w.door, 0)))),
        Math.min(2, Math.max(0, Math.round(num(w.ds, 0)))),
      ]),
    lights: (Array.isArray(r.lights) ? r.lights : [])
      .map(obj)
      .filter((l) => Number.isFinite(l.x) && Number.isFinite(l.y))
      .slice(0, LIGHT_LIMIT)
      .map((l) => {
        const c = l.config ? obj(l.config) : { ...l, color: l.tintColor, alpha: l.tintAlpha };
        const color =
          typeof c.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(c.color) ? c.color : undefined;
        return {
          x: Math.round(l.x as number),
          y: Math.round(l.y as number),
          dim: Math.min(1000, Math.max(0, num(c.dim, 0))),
          bright: Math.min(1000, Math.max(0, num(c.bright, 0))),
          ...(color ? { color, alpha: Math.min(1, Math.max(0, num(c.alpha, 0.5))) } : {}),
        };
      }),
  };
  return mapVtt.parse(out);
}

// A map with a scene file's walls and lights: its grid and scale come from the file, unless the DM set their own.
export function withVtt(map: CampaignMap, vtt: MapVtt): CampaignMap {
  const next = { ...map, vtt };
  const cell = vtt.grid / vtt.width;
  if (!map.grid && cell >= 0.004 && cell <= 0.25)
    next.grid = { type: 'square', size: round4(cell) };
  const unit = (
    {
      ft: 'feet',
      feet: 'feet',
      m: 'metres',
      metres: 'metres',
      meters: 'metres',
      mi: 'miles',
      miles: 'miles',
      km: 'km',
    } as Record<string, MapUnit>
  )[vtt.units.toLowerCase()];
  if (!map.scale && unit)
    next.scale = { across: Math.round((vtt.width / vtt.grid) * vtt.distance * 100) / 100, unit };
  return next;
}

// Files picked together: each picture with the scene file of the same name beside it. A Dungeon Alchemist level
// (Belfry_00, Belfry_01) is named for its level.
export function pairMapFiles<F extends { name: string }>(files: F[]) {
  const base = (n: string) => n.replace(/\.[^.]+$/, '').toLowerCase();
  const scenes = new Map(
    files.filter((f) => /\.json$/i.test(f.name)).map((f) => [base(f.name), f]),
  );
  const pictures = files.filter((f) => /\.(png|jpe?g|webp)$/i.test(f.name));
  const used = new Set<string>();
  const pairs = pictures.map((image) => {
    const scene = scenes.get(base(image.name));
    if (scene) used.add(base(image.name));
    const level = scene ? /_(\d{1,2})\.[^.]+$/.exec(image.name) : null;
    const title = level
      ? titleFromFile(image.name.replace(/_\d{1,2}(\.[^.]+)$/, '$1')) +
        ' (level ' +
        (Number(level[1]) + 1) +
        ')'
      : titleFromFile(image.name);
    return { image, scene, title };
  });
  const alone = [...scenes.keys()].filter((k) => !used.has(k)).map((k) => scenes.get(k)!.name);
  return { pairs, alone };
}

export function newMap(
  seed: { title: string; image: string; width: number; height: number },
  id: string,
  now: string,
): CampaignMap {
  return {
    id,
    title: seed.title.trim().slice(0, 200) || 'Map',
    image: seed.image,
    width: Math.max(1, Math.round(seed.width)),
    height: Math.max(1, Math.round(seed.height)),
    pins: [],
    updated: now,
  };
}

// A new pin at (x, y), named after its page when it has one.
export function newPin(
  at: { x: number; y: number },
  id: string,
  page?: { id: string; title: string },
): MapPin {
  const pin: MapPin = {
    id,
    x: clamp01(at.x),
    y: clamp01(at.y),
    label: page ? page.title.slice(0, 120) : '',
    note: '',
    shared: false,
  };
  if (page) pin.pageId = page.id;
  return pin;
}

export function withPin(map: CampaignMap, pin: MapPin, now: string): CampaignMap {
  const fixed = { ...pin, x: clamp01(pin.x), y: clamp01(pin.y) };
  const has = map.pins.some((p) => p.id === pin.id);
  if (!has && map.pins.length >= PIN_LIMIT) return map;
  return {
    ...map,
    pins: has ? map.pins.map((p) => (p.id === pin.id ? fixed : p)) : [...map.pins, fixed],
    updated: now,
  };
}

export const withoutPin = (map: CampaignMap, pinId: string, now: string): CampaignMap => ({
  ...map,
  pins: map.pins.filter((p) => p.id !== pinId),
  updated: now,
});

// What a pin is called: its own label, else its page's name, else its place in the list.
export function pinName(pin: MapPin, pages: { id: string; title: string }[], i = 0) {
  return pin.label.trim() || pages.find((p) => p.id === pin.pageId)?.title || 'Pin ' + (i + 1);
}

// The pin kind a wiki page suggests.
export function kindOfPage(kind?: string): PinKind {
  switch (kind) {
    case 'NPC':
    case 'Character':
      return 'person';
    case 'Faction':
      return 'faction';
    case 'Quest':
      return 'quest';
    case 'Item':
      return 'treasure';
    case 'Lore':
    case 'Ruling':
      return 'lore';
    default:
      return 'place';
  }
}
export const pinKindOf = (pin: MapPin, pages: { id: string; kind?: string }[]): PinKind =>
  pin.kind || kindOfPage(pages.find((p) => p.id === pin.pageId)?.kind);

// Adds a brush stroke's fog marks, rounded to keep the saved map small. Past FOG_LIMIT the oldest marks go first.
export function withFog(map: CampaignMap, marks: FogMark[], now: string): CampaignMap {
  const fog = map.fog || { on: true, marks: [] };
  const added = marks.map((m) => {
    const mark: FogMark = {
      x: round4(clamp01(m.x)),
      y: round4(clamp01(m.y)),
      r: Math.min(1, Math.max(0.0001, round4(m.r))),
    };
    if (m.hide) mark.hide = true;
    return mark;
  });
  return {
    ...map,
    fog: { ...fog, marks: [...fog.marks, ...added].slice(-FOG_LIMIT) },
    updated: now,
  };
}

// The length of a path across the map, in image pixels and, once the map has a scale, in its unit.
export function pathLength(
  map: { width: number; height: number; scale?: CampaignMap['scale'] },
  points: { x: number; y: number }[],
) {
  let px = 0;
  for (let i = 1; i < points.length; i++)
    px += Math.hypot(
      (points[i].x - points[i - 1].x) * map.width,
      (points[i].y - points[i - 1].y) * map.height,
    );
  return { px, distance: map.scale ? (px / map.width) * map.scale.across : undefined };
}

const unitNames: Record<MapUnit, [string, string]> = {
  miles: ['mile', 'miles'],
  km: ['km', 'km'],
  feet: ['foot', 'feet'],
  metres: ['metre', 'metres'],
};
export function distanceText(d: number, unit: MapUnit) {
  const n = d < 10 ? Math.round(d * 10) / 10 : Math.round(d);
  return `${n} ${unitNames[unit][n === 1 ? 0 : 1]}`;
}

// A rough time to cover a distance: on foot at 3 miles an hour and 24 miles a day, or at 30 feet (9 metres) a round.
export function travelText(d: number, unit: MapUnit) {
  if (unit === 'feet' || unit === 'metres') {
    const rounds = Math.max(1, Math.ceil(d / (unit === 'feet' ? 30 : 9)));
    return rounds === 1 ? 'one round of movement' : `${rounds} rounds of movement`;
  }
  const miles = unit === 'km' ? d / 1.609 : d;
  if (miles < 3) return 'under an hour on foot';
  if (miles < 24) {
    const hours = Math.round(miles / 3);
    return `about ${hours} ${hours === 1 ? 'hour' : 'hours'} on foot`;
  }
  const days = Math.round((miles / 24) * 2) / 2;
  return `about ${days === 1 ? 'a day' : Math.floor(days) + (days % 1 ? '½' : '') + ' days'} on foot`;
}

// A round length for a scale bar no longer than max: 1, 2 or 5 times a power of ten.
export function niceLength(max: number) {
  if (!(max > 0)) return 0;
  const p = 10 ** Math.floor(Math.log10(max));
  return [5 * p, 2 * p, p].find((v) => v <= max) || p;
}

// Every pin that names a page, across the campaign's maps: the wiki shows them as "On the map".
export function pinsForPage(maps: CampaignMap[] | undefined, pageId: string) {
  return (maps || []).flatMap((m) =>
    m.pins.filter((p) => p.pageId === pageId).map((pin) => ({ map: m, pin })),
  );
}

// Whether a point of the map is clear of fog: the newest mark over it decides, and a point no mark reaches stays dark.
export function fogClear(
  map: { width: number; height: number },
  marks: FogMark[],
  at: { x: number; y: number },
) {
  for (let i = marks.length - 1; i >= 0; i--) {
    const m = marks[i];
    if (Math.hypot((at.x - m.x) * map.width, (at.y - m.y) * map.height) <= m.r * map.width)
      return !m.hide;
  }
  return false;
}

// The map as the players see it: the image, only the pins marked to show with their names and kinds (no notes),
// and the party marker, grid and fog of war when the map has them. A shared pin under the fog stays hidden until its
// place is revealed, so the fog does not give away what lies beneath it.
export function playerMap(map: CampaignMap, pages: { id: string; title: string; kind?: string }[]) {
  const fog = map.fog?.on ? map.fog.marks : undefined;
  return {
    title: map.title,
    body: '',
    image: map.image,
    width: map.width,
    height: map.height,
    pins: map.pins
      .map((p, i) => ({ p, i }))
      .filter(({ p }) => p.shared && (!fog || fogClear(map, fog, p)))
      .map(({ p, i }) => ({
        x: p.x,
        y: p.y,
        label: pinName(p, pages, i),
        kind: pinKindOf(p, pages),
      })),
    ...(map.party ? { party: { x: map.party.x, y: map.party.y } } : {}),
    ...(map.grid ? { grid: { type: map.grid.type, size: map.grid.size } } : {}),
    ...(fog ? { fog } : {}),
  };
}

const r2 = (v: number) => Math.round(v * 100) / 100;
// One tile of the grid pattern, in image pixels. Squares draw their top and left edges, so the lines need twice the
// width to show whole; hexes are flat-topped, size across their flats, and each tile draws one hex and a link to the next.
export function gridTile(grid: { type: 'square' | 'hex'; size: number }, width: number) {
  const s = grid.size * width;
  if (grid.type === 'square')
    return { w: r2(s), h: r2(s), d: `M0,0H${r2(s)}M0,0V${r2(s)}`, edges: true };
  const R = s / Math.sqrt(3),
    h = r2(s),
    m = r2(s / 2),
    [a, b, c, e] = [R / 2, 1.5 * R, 2 * R, 3 * R].map(r2);
  return {
    w: e,
    h,
    d: `M0,${m}L${a},0L${b},0L${c},${m}L${b},${h}L${a},${h}ZM${c},${m}L${e},${m}`,
    edges: false,
  };
}

// Fit an image inside MAP_SIDE on its longest side.
export function fitted(width: number, height: number, side = MAP_SIDE) {
  const scale = Math.min(1, side / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
