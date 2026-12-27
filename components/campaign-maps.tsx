'use client';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, MouseEvent, PointerEvent, ReactNode } from 'react';
import {
  ArrowUpRight,
  Castle,
  ChevronLeft,
  Compass,
  Eye,
  EyeOff,
  Flag,
  Footprints,
  Gem,
  ImagePlus,
  Map as MapIcon,
  MapPin as PinIcon,
  Maximize2,
  Minus,
  Monitor,
  Plus,
  Ruler,
  ScrollText,
  Search,
  Skull,
  Sparkles,
  Tag,
  Trash2,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { uid, type Campaign } from '../lib/campaign';
import { memoryOf } from '../lib/memory';
import { pageName } from '../lib/page-name';
import { appFetch } from '../lib/transport';
import { tween } from '../lib/motion';
import { FoundryShowButton } from './foundry-live';
import {
  MAP_IMAGE_MAX,
  MAP_SIDE,
  VTT_SIDE,
  MAP_LIMIT,
  PIN_LIMIT,
  distanceText,
  fitted,
  gridTile,
  mapUnits,
  newMap,
  newPin,
  niceLength,
  pathLength,
  pinColors,
  pinKindLabels,
  pinKindOf,
  pinKinds,
  fogClear,
  pairMapFiles,
  pinName,
  playerMap,
  readVtt,
  withVtt,
  travelText,
  withFog,
  withPin,
  withoutPin,
  type CampaignMap,
  type FogMark,
  type MapPin,
  type MapUnit,
  type PinKind,
} from '../lib/maps';

// The view: k is the zoom (1 shows the whole map), and (cx, cy) the point of the map at the view's centre.
type View = { k: number; cx: number; cy: number };
type Box = { w: number; h: number };
type Point = { x: number; y: number };
type Tool = '' | 'pin' | 'measure' | 'party' | 'reveal' | 'cover';
type Scale = NonNullable<CampaignMap['scale']>;
type Drag = {
  id: string;
  ox: number;
  oy: number;
  sx: number;
  sy: number;
  x: number;
  y: number;
  moved: boolean;
};
const PAD = 16,
  MAX_ZOOM = 8,
  STEP = 1.5;
const FIT: View = { k: 1, cx: 0.5, cy: 0.5 };
const kindIcons: Record<PinKind, LucideIcon> = {
  place: Compass,
  town: Castle,
  person: UserRound,
  faction: Flag,
  quest: Sparkles,
  danger: Skull,
  treasure: Gem,
  lore: ScrollText,
};
// Brush sizes are radii in screen pixels, so a closer view paints finer detail.
const brushes = [
  { px: 24, label: 'Small brush', dot: 6 },
  { px: 48, label: 'Medium brush', dot: 10 },
  { px: 90, label: 'Large brush', dot: 15 },
];
const hints: Record<Tool, string> = {
  '': 'Scroll to zoom, drag the map to look around. Drag a pin to move it, or select it and use the arrow keys (Shift moves further).',
  pin: 'Click the map where the pin goes. Esc cancels.',
  measure: 'Click along a route to measure it. Esc stops measuring.',
  party: 'Click where the party is now.',
  reveal: 'Paint over what the players can see. Drag with the middle mouse button to look around.',
  cover:
    'Paint over what the players should no longer see. Drag with the middle mouse button to look around.',
};
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const inImage = (p: Point) => p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1;

// The scale that shows the whole map in the view, with a margin. The zoom multiplies it.
const fitScale = (box: Box, w: number, h: number) =>
  Math.max(1e-4, Math.min((box.w - 2 * PAD) / w, (box.h - 2 * PAD) / h));

// Keeps the zoom in range and the map in view: centred along an axis where it fits, otherwise never further past its
// edge than the margin.
function clampView(v: View, box: Box, w: number, h: number): View {
  const k = Math.min(MAX_ZOOM, Math.max(1, v.k));
  if (box.w <= 2 * PAD || box.h <= 2 * PAD) return { k, cx: 0.5, cy: 0.5 };
  const s = fitScale(box, w, h) * k;
  const axis = (c: number, size: number, room: number) => {
    if (size <= room - 2 * PAD + 0.5) return 0.5;
    const half = (room / 2 - PAD) / size;
    return Math.min(1 - half, Math.max(half, c));
  };
  return { k, cx: axis(v.cx, w * s, box.w), cy: axis(v.cy, h * s, box.h) };
}

// Zooms by f about (mx, my) in the view, keeping the spot of the map under it still.
function zoomAt(v: View, f: number, mx: number, my: number, box: Box, w: number, h: number) {
  const fit = fitScale(box, w, h),
    k = Math.min(MAX_ZOOM, Math.max(1, v.k * f)),
    dx = mx - box.w / 2,
    dy = my - box.h / 2;
  return clampView(
    {
      k,
      cx: v.cx + dx / (w * fit * v.k) - dx / (w * fit * k),
      cy: v.cy + dy / (h * fit * v.k) - dy / (h * fit * k),
    },
    box,
    w,
    h,
  );
}
const mix = (a: View, b: View, e: number): View => ({
  k: a.k * (b.k / a.k) ** e,
  cx: a.cx + (b.cx - a.cx) * e,
  cy: a.cy + (b.cy - a.cy) * e,
});

let measurer: CanvasRenderingContext2D | null | undefined;
const widths = new Map<string, number>();
// How wide a pin's name draws, with its padding, capped as the CSS caps it.
function labelWidth(text: string) {
  let w = widths.get(text);
  if (w === undefined) {
    if (measurer === undefined) measurer = document.createElement('canvas').getContext('2d');
    if (measurer) {
      measurer.font = '600 12px Lora, serif';
      w = measurer.measureText(text).width;
    } else w = text.length * 6.6;
    if (widths.size > 4000) widths.clear();
    widths.set(text, w);
  }
  return Math.min(180, w) + 8;
}
type Rect = { l: number; t: number; r: number; b: number };
type Side = 'left' | 'right';
const overlaps = (a: Rect, b: Rect) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
// Which pins show their names at this zoom, and on which side. The selected and hovered pins always do; then named
// pins, then the rest, in order, wherever the name has room on the map to the right of its pin, or else to the left,
// without covering another pin or name.
function visibleLabels(
  pins: { id: string; x: number; y: number; name: string; named: boolean }[],
  sw: number,
  sh: number,
  keep: string[],
  all: boolean,
) {
  const heads = pins.map((p) => ({
    l: p.x * sw - 13,
    t: p.y * sh - 32,
    r: p.x * sw + 13,
    b: p.y * sh,
  }));
  const rank = (i: number) => (keep.includes(pins[i].id) ? 0 : pins[i].named ? 1 : 2);
  const order = pins.map((_, i) => i).sort((a, b) => rank(a) - rank(b) || a - b);
  const shown = new Map<string, Side>(),
    placed: Rect[] = [];
  for (const i of order) {
    const p = pins[i],
      forced = keep.includes(p.id);
    if (!forced && !all) continue;
    const x = p.x * sw,
      y = p.y * sh,
      w = labelWidth(p.name),
      sides: Record<Side, Rect> = {
        right: { l: x + 11, t: y - 26, r: x + 11 + w, b: y - 8 },
        left: { l: x - 11 - w, t: y - 26, r: x - 11, b: y - 8 },
      };
    const free = (r: Rect) =>
      r.l >= 0 &&
      r.r <= sw &&
      !placed.some((q) => overlaps(q, r)) &&
      !heads.some((h, j) => j !== i && overlaps(h, r));
    const side: Side | '' = free(sides.right)
      ? 'right'
      : free(sides.left)
        ? 'left'
        : !forced
          ? ''
          : sides.right.r <= sw || sides.left.l < 0
            ? 'right'
            : 'left';
    if (!side) continue;
    placed.push(sides[side]);
    shown.set(p.id, side);
  }
  return shown;
}

const count = (n: number, one: string) => n + ' ' + one + (n === 1 ? '' : 's');

// Shrink the image to fit `side` and store it as WebP (JPEG where WebP cannot be written), lowering quality until it fits.
// A full-size picture too detailed to keep is kept at the usual size instead.
async function readMapImage(file: File, side = MAP_SIDE) {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type))
    throw new Error('Choose a PNG, JPEG or WebP image.');
  if (file.size > 80_000_000) throw new Error('That image is too large. Choose one under 80 MB.');
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('That image could not be read.');
  }
  try {
    const kept = keepMap(bitmap, side) || (side > MAP_SIDE ? keepMap(bitmap, MAP_SIDE) : null);
    if (!kept) throw new Error('That map has too much detail to keep. Try a smaller image.');
    return kept;
  } finally {
    bitmap.close();
  }
}

function keepMap(bitmap: ImageBitmap, side: number) {
  const { width, height } = fitted(bitmap.width, bitmap.height, side);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, width, height);
  for (const quality of [0.85, 0.72, 0.6, 0.45]) {
    let image = canvas.toDataURL('image/webp', quality);
    if (!image.startsWith('data:image/webp')) image = canvas.toDataURL('image/jpeg', quality);
    if (image.length <= MAP_IMAGE_MAX) return { image, width, height };
  }
  return null;
}

// The map's name saves when the field is left with something in it; an empty name goes back to the saved one.
function MapTitle({ title, save }: { title: string; save: (title: string) => void }) {
  const [value, setValue] = useState(title);
  const commit = () => {
    const next = value.trim().slice(0, 200);
    if (next && next !== title) save(next);
    else setValue(title);
  };
  return (
    <input
      className="map-title"
      aria-label="Map name"
      value={value}
      maxLength={200}
      onChange={(e) => setValue(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
    />
  );
}

// How far the map is from its left edge to its right. An empty distance removes the scale.
function ScaleField({ scale, save }: { scale?: Scale; save: (scale: Scale | undefined) => void }) {
  const [value, setValue] = useState(scale ? String(scale.across) : '');
  const [unit, setUnit] = useState<MapUnit>(scale?.unit || 'miles');
  const commit = (u: MapUnit) => {
    if (!value.trim()) {
      if (scale) save(undefined);
      return;
    }
    const n = Number(value);
    if (Number.isFinite(n) && n > 0 && n <= 1e6) {
      if (!scale || n !== scale.across || u !== scale.unit) save({ across: n, unit: u });
    } else setValue(scale ? String(scale.across) : '');
  };
  return (
    <div className="map-scale-field">
      <label>
        Distance across the map
        <input
          type="number"
          inputMode="decimal"
          min="0"
          step="any"
          placeholder="Not set"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onBlur={() => commit(unit)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
        />
      </label>
      <label>
        Unit
        <select
          value={unit}
          onChange={(e) => {
            const u = e.target.value as MapUnit;
            setUnit(u);
            commit(u);
          }}
        >
          {mapUnits.map((u) => (
            <option key={u} value={u}>
              {u}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

// Sets the map's scale from a measured line of known length, such as a road between two towns.
function ScaleFromLine({
  px,
  width,
  save,
}: {
  px: number;
  width: number;
  save: (scale: Scale) => void;
}) {
  const [value, setValue] = useState('');
  const [unit, setUnit] = useState<MapUnit>('miles');
  const n = Number(value);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (Number.isFinite(n) && n > 0 && px > 0)
          save({
            across: Math.min(1e6, Math.max(0.01, Math.round(((n * width) / px) * 100) / 100)),
            unit,
          });
      }}
    >
      <span>This line is</span>
      <input
        aria-label="Length of the line"
        type="number"
        inputMode="decimal"
        min="0"
        step="any"
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <select
        aria-label="Unit of the line"
        value={unit}
        onChange={(e) => setUnit(e.target.value as MapUnit)}
      >
        {mapUnits.map((u) => (
          <option key={u} value={u}>
            {u}
          </option>
        ))}
      </select>
      <button className="text-button" type="submit" disabled={!(n > 0)}>
        Set scale
      </button>
    </form>
  );
}

// The map last looked at in a campaign, kept on this computer.
const lastMap = (key: string) => {
  try {
    return localStorage.getItem(key) || '';
  } catch {
    return '';
  }
};

// Maps for the campaign: an image to pan and zoom, with pins on it. A pin can name a wiki page, carry a DM note, open
// another map, and be shown to players. A map can have a scale to measure by, a grid, a party marker and fog of war.
export default function CampaignMaps({
  campaign,
  update,
  initial,
  onOpenPage,
}: {
  campaign: Campaign;
  update: (fn: (c: Campaign) => Campaign) => void;
  // "mapId" or "mapId:pinId", from search or a wiki page's "On the map".
  initial?: string;
  onOpenPage: (id: string) => void;
}) {
  // Read through one memo, so the compiler can tell that nothing below changes the campaign's maps or pages.
  const { maps, pages } = useMemo(() => {
    const memory = memoryOf(campaign);
    return {
      maps: memory.maps || [],
      pages: memory.pages
        .map((p) => ({ id: p.id, title: pageName(p), kind: p.kind }))
        .sort((a, b) => a.title.localeCompare(b.title)),
    };
  }, [campaign]);
  const [first, firstPin] = (initial || '').split(':');
  const lastKey = 'waypoint-map:' + campaign.id;
  const [mapId, setMapId] = useState(
    () =>
      [first, lastMap(lastKey)].find((id) => maps.some((m) => m.id === id)) || maps[0]?.id || '',
  );
  const [pinId, setPinId] = useState(firstPin || '');
  // The pin just placed, whose name is typed next.
  const [placed, setPlaced] = useState('');
  const [tool, setTool] = useState<Tool>('');
  const [view, setView] = useState<View>(FIT);
  const [box, setBox] = useState<Box>({ w: 0, h: 0 });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [removing, setRemoving] = useState(false);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [points, setPoints] = useState<Point[]>([]);
  const [cursor, setCursor] = useState<Point | null>(null);
  const [stroke, setStroke] = useState<FogMark[]>([]);
  const [panning, setPanning] = useState(false);
  const [hover, setHover] = useState('');
  const [labels, setLabels] = useState(true);
  const [brush, setBrush] = useState(48);
  // The maps opened through pins, to step back to, with the pin each was left from.
  const [trail, setTrail] = useState<{ map: string; pin: string }[]>([]);
  const [query, setQuery] = useState('');
  const viewport = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const anim = useRef({ frame: 0 });
  const press = useRef<{
    sx: number;
    sy: number;
    view: View;
    moved: boolean;
    button: number;
  } | null>(null);
  const dragging = useRef<Drag | null>(null);
  const brushing = useRef<{ marks: FogMark[]; x: number; y: number } | null>(null);
  const steering = useRef(false);
  const onWheel = useRef<(e: WheelEvent) => void>(() => {});
  const svgId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const map = maps.find((m) => m.id === mapId) || maps[0];
  const openId = map?.id || '';
  useEffect(() => {
    try {
      if (openId) localStorage.setItem(lastKey, openId);
    } catch {}
  }, [lastKey, openId]);
  const pin = map?.pins.find((p) => p.id === pinId);
  const hasMap = !!map;
  const W = map?.width || 1,
    H = map?.height || 1;
  const v = clampView(view, box, W, H),
    s = fitScale(box, W, H) * v.k,
    sw = W * s,
    sh = H * s;

  const pinInfo = useMemo(
    () =>
      map
        ? map.pins.map((p, i) => ({
            name: pinName(p, pages, i),
            kind: pinKindOf(p, pages),
            // Shared, but hidden from players until the fog over it is revealed.
            dark: !!(p.shared && map.fog?.on && !fogClear(map, map.fog.marks, p)),
          }))
        : [],
    [map, pages],
  );
  const labelled = useMemo(() => {
    if (!map) return new Map<string, Side>();
    const pins = map.pins.map((p, i) => {
      const at = drag?.moved && drag.id === p.id ? drag : p;
      return {
        id: p.id,
        x: at.x,
        y: at.y,
        name: pinInfo[i].name,
        named: !!(p.label.trim() || p.pageId),
      };
    });
    return visibleLabels(pins, sw, sh, [pinId, hover].filter(Boolean), labels);
  }, [map, drag, pinInfo, sw, sh, pinId, hover, labels]);
  // The saved fog, drawn once per change rather than on every frame of a pan or zoom.
  const fogMarks = map?.fog?.marks;
  const savedFog = useMemo(
    () => (
      <g>
        {(fogMarks || []).map((m, i) => (
          <circle key={i} cx={m.x * W} cy={m.y * H} r={m.r * W} fill={m.hide ? '#fff' : '#000'} />
        ))}
      </g>
    ),
    [fogMarks, W, H],
  );

  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) =>
      setBox({ w: entry.contentRect.width, h: entry.contentRect.height }),
    );
    ro.observe(el);
    const wheel = (e: WheelEvent) => onWheel.current(e);
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      ro.disconnect();
      el.removeEventListener('wheel', wheel);
    };
  }, [hasMap]);
  useEffect(() => {
    onWheel.current = (e: WheelEvent) => {
      const el = viewport.current;
      if (!el || !box.w) return;
      e.preventDefault();
      cancelAnimationFrame(anim.current.frame);
      const r = el.getBoundingClientRect(),
        f = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 16 : 1) * (e.ctrlKey ? 0.01 : 0.0016)),
        mx = e.clientX - r.left - el.clientLeft,
        my = e.clientY - r.top - el.clientTop;
      setView((now) => zoomAt(clampView(now, box, W, H), f, mx, my, box, W, H));
    };
  });
  useEffect(() => {
    const a = anim.current;
    return () => cancelAnimationFrame(a.frame);
  }, []);

  const saveMaps = (fn: (list: CampaignMap[]) => CampaignMap[]) =>
    update((c) => {
      const m = memoryOf(c);
      return { ...c, memory: { ...m, maps: fn(m.maps || []) } };
    });
  const saveMap = (id: string, fn: (m: CampaignMap) => CampaignMap) =>
    saveMaps((list) => list.map((m) => (m.id === id ? fn(m) : m)));
  // Changes this map's own settings, not its pins.
  const editMap = (fn: (m: CampaignMap) => CampaignMap) => {
    if (map) saveMap(map.id, (m) => ({ ...fn(m), updated: new Date().toISOString() }));
  };
  const savePin = (next: MapPin) => {
    if (map) saveMap(map.id, (m) => withPin(m, next, new Date().toISOString()));
  };

  const flyTo = (target: View, ms = 240) => {
    const from = v,
      to = clampView(target, box, W, H);
    tween(anim.current, ms, (e, done) => setView(done ? to : mix(from, to, e)));
  };
  const zoomBy = (f: number) => flyTo({ ...v, k: v.k * f });
  const viewPoint = (e: { clientX: number; clientY: number }) => {
    const el = viewport.current!,
      r = el.getBoundingClientRect();
    return { x: e.clientX - r.left - el.clientLeft, y: e.clientY - r.top - el.clientTop };
  };
  // Where a pointer is on the map, as fractions of its width and height (outside 0–1 off the image).
  const pointAt = (e: { clientX: number; clientY: number }) => {
    const r = stage.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  };

  function showMap(id: string, pinTo = '') {
    cancelAnimationFrame(anim.current.frame);
    setMapId(id);
    setPinId(pinTo);
    setView(FIT);
    setTool('');
    setPoints([]);
    setCursor(null);
    setStroke([]);
    setRemoving(false);
    setQuery('');
    setHover('');
  }
  function chooseTool(next: Tool) {
    setTool(next);
    setPoints([]);
    setCursor(null);
  }

  // Pictures, each with the Foundry scene file of the same name if it has one (Dungeon Alchemist's Foundry export:
  // the .jpg and its .json), so its walls, doors and lights go to Foundry with it. A map whose name is already here is
  // updated, keeping its pins.
  async function addMaps(files: File[]) {
    if (!files.length) return;
    setError('');
    setMessage('');
    const { pairs, alone } = pairMapFiles(files);
    if (!pairs.length) {
      setError(
        'Choose a map picture (PNG, JPEG or WebP), with its Foundry .json beside it if it has one.',
      );
      return;
    }
    const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
    const fresh = pairs.filter((p) => !maps.some((m) => same(m.title, p.title))).length;
    if (maps.length + fresh > MAP_LIMIT) {
      setError(
        `A campaign can hold ${MAP_LIMIT} maps, and this would make ${maps.length + fresh}. Remove some first.`,
      );
      return;
    }
    setBusy(true);
    // Reading takes a while, so a map that is already here takes its new picture over whatever it holds by then.
    const done: { map: CampaignMap; take: (m: CampaignMap) => CampaignMap }[] = [],
      problems: string[] = alone.map(
        (n) => n + ': no picture of the same name was chosen with it.',
      );
    let walls = 0;
    for (const [i, p] of pairs.entries()) {
      setMessage(`Adding ${p.title} (${i + 1} of ${pairs.length})…`);
      try {
        const vtt = p.scene ? readVtt(JSON.parse(await p.scene.text())) : null;
        const read = await readMapImage(p.image, vtt ? VTT_SIDE : MAP_SIDE);
        if (vtt) walls++;
        const now = new Date().toISOString();
        const take = (m: CampaignMap) => {
          const next = { ...m, ...read, updated: now };
          return vtt ? withVtt(next, vtt) : next;
        };
        const map =
          maps.find((m) => same(m.title, p.title)) ||
          newMap({ title: p.title, ...read }, uid(), now);
        done.push({ map, take });
      } catch (e) {
        problems.push(p.image.name + ': ' + (e instanceof Error ? e.message : String(e)));
      }
    }
    if (done.length)
      saveMaps((list) => [
        ...list.map((m) => done.find((d) => d.map.id === m.id)?.take(m) || m),
        ...done.filter((d) => !list.some((m) => m.id === d.map.id)).map((d) => d.take(d.map)),
      ]);
    if (done.length) {
      showMap(done[0].map.id);
      setTrail([]);
    }
    const updated = done.filter((d) => maps.some((m) => m.id === d.map.id)).length;
    const parts = [
      done.length - updated ? count(done.length - updated, 'map') + ' added' : '',
      updated ? count(updated, 'map') + ' updated' : '',
    ].filter(Boolean);
    setMessage(
      done.length
        ? parts.join(', ') +
            (walls
              ? `${walls < done.length ? `; ${walls}` : done.length > 1 ? ', all' : ','} with walls, doors and lights for Foundry`
              : '') +
            '. Choose Add pin, then click the map to mark a place.'
        : '',
    );
    setError(problems.length ? 'Not added: ' + problems.join(' · ') : '');
    setBusy(false);
  }

  function placePin(at: Point) {
    if (!map) return;
    if (map.pins.length >= PIN_LIMIT) {
      setMessage('');
      setError(`A map can hold ${PIN_LIMIT} pins.`);
      chooseTool('');
      return;
    }
    const made = newPin(at, uid());
    savePin(made);
    setPinId(made.id);
    setPlaced(made.id);
    chooseTool('');
  }
  const fogMark = (p: Point): FogMark => ({
    x: clamp01(p.x),
    y: clamp01(p.y),
    r: Math.min(1, brush / sw),
    ...(tool === 'cover' ? { hide: true as const } : {}),
  });

  // The view takes taps for the current tool, drags to look around, and paints fog with the brushes.
  function onDown(e: PointerEvent<HTMLDivElement>) {
    if (
      (e.button !== 0 && e.button !== 1) ||
      !box.w ||
      (e.target as Element).closest('.map-ui, .map-pin')
    )
      return;
    if (e.button === 1) e.preventDefault();
    cancelAnimationFrame(anim.current.frame);
    e.currentTarget.setPointerCapture(e.pointerId);
    if (e.button === 0 && (tool === 'reveal' || tool === 'cover')) {
      brushing.current = { marks: [fogMark(pointAt(e))], x: e.clientX, y: e.clientY };
      setStroke(brushing.current.marks);
      return;
    }
    press.current = { sx: e.clientX, sy: e.clientY, view: v, moved: false, button: e.button };
  }
  function onMove(e: PointerEvent<HTMLDivElement>) {
    if (stage.current && (tool === 'measure' || tool === 'reveal' || tool === 'cover'))
      setCursor(pointAt(e));
    const b = brushing.current;
    if (b) {
      const d = Math.hypot(e.clientX - b.x, e.clientY - b.y),
        gap = Math.max(4, brush * 0.6);
      if (d < gap) return;
      const r = stage.current!.getBoundingClientRect(),
        n = Math.ceil(d / gap),
        added: FogMark[] = [];
      for (let i = 1; i <= n; i++) {
        const x = b.x + ((e.clientX - b.x) * i) / n,
          y = b.y + ((e.clientY - b.y) * i) / n;
        added.push(fogMark({ x: (x - r.left) / r.width, y: (y - r.top) / r.height }));
      }
      brushing.current = { marks: [...b.marks, ...added], x: e.clientX, y: e.clientY };
      setStroke(brushing.current.marks);
      return;
    }
    const p = press.current;
    if (!p) return;
    if (!p.moved) {
      if (Math.hypot(e.clientX - p.sx, e.clientY - p.sy) <= 4) return;
      p.moved = true;
      setPanning(true);
    }
    const s0 = fitScale(box, W, H) * p.view.k;
    setView(
      clampView(
        {
          k: p.view.k,
          cx: p.view.cx - (e.clientX - p.sx) / (W * s0),
          cy: p.view.cy - (e.clientY - p.sy) / (H * s0),
        },
        box,
        W,
        H,
      ),
    );
  }
  function onUp(e: PointerEvent<HTMLDivElement>) {
    const b = brushing.current;
    if (b) {
      brushing.current = null;
      setStroke([]);
      editMap((m) => withFog(m, b.marks, new Date().toISOString()));
      return;
    }
    const p = press.current;
    press.current = null;
    if (!p || !map) return;
    if (p.moved) {
      setPanning(false);
      return;
    }
    if (p.button !== 0) return;
    const at = pointAt(e);
    if (tool === 'pin') {
      if (inImage(at)) placePin(at);
    } else if (tool === 'measure') {
      if (inImage(at)) setPoints((list) => [...list, at]);
    } else if (tool === 'party') {
      if (inImage(at)) {
        editMap((m) => ({ ...m, party: { x: at.x, y: at.y } }));
        chooseTool('');
      }
    } else if (!tool) setPinId('');
  }
  function onCancel() {
    press.current = null;
    brushing.current = null;
    setStroke([]);
    setPanning(false);
  }
  function onDouble(e: MouseEvent<HTMLDivElement>) {
    if (tool || (e.target as Element).closest('.map-ui, .map-pin')) return;
    const at = viewPoint(e);
    flyTo(zoomAt(v, 2, at.x, at.y, box, W, H), 300);
  }
  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.target !== e.currentTarget) return;
    const pan = (
      { ArrowLeft: [-80, 0], ArrowRight: [80, 0], ArrowUp: [0, -80], ArrowDown: [0, 80] } as Record<
        string,
        number[]
      >
    )[e.key];
    if (pan) flyTo({ ...v, cx: v.cx + pan[0] / sw, cy: v.cy + pan[1] / sh }, 160);
    else if (e.key === '+' || e.key === '=') zoomBy(STEP);
    else if (e.key === '-' || e.key === '_') zoomBy(1 / STEP);
    else if (e.key === '0') flyTo(FIT);
    else if (e.key === 'Escape' && (tool || points.length)) chooseTool('');
    else return;
    e.preventDefault();
  }
  // The overview in the corner: press or drag on it to look at that part of the map.
  function steer(e: PointerEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    cancelAnimationFrame(anim.current.frame);
    setView(
      clampView(
        { k: v.k, cx: (e.clientX - r.left) / r.width, cy: (e.clientY - r.top) / r.height },
        box,
        W,
        H,
      ),
    );
  }

  // A pin keeps its offset from the pointer while it is dragged.
  function startDrag(e: PointerEvent<HTMLButtonElement>, p: MapPin) {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragging.current = {
      id: p.id,
      ox: p.x,
      oy: p.y,
      sx: e.clientX,
      sy: e.clientY,
      x: p.x,
      y: p.y,
      moved: false,
    };
    setDrag(dragging.current);
  }
  function moveDrag(e: PointerEvent<HTMLButtonElement>) {
    const d = dragging.current;
    if (!d || (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) <= 4)) return;
    dragging.current = {
      ...d,
      moved: true,
      x: clamp01(d.ox + (e.clientX - d.sx) / sw),
      y: clamp01(d.oy + (e.clientY - d.sy) / sh),
    };
    setDrag(dragging.current);
  }
  function endDrag(p: MapPin) {
    const d = dragging.current;
    dragging.current = null;
    setDrag(null);
    if (d?.moved && d.id === p.id) savePin({ ...p, x: d.x, y: d.y });
  }
  function cancelDrag() {
    dragging.current = null;
    setDrag(null);
  }
  function nudge(e: KeyboardEvent<HTMLButtonElement>, p: MapPin) {
    const step = e.shiftKey ? 0.02 : 0.005;
    const d = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    }[e.key];
    if (!d) return;
    e.preventDefault();
    e.stopPropagation();
    savePin({ ...p, x: clamp01(p.x + d[0]), y: clamp01(p.y + d[1]) });
  }
  function removePin(p: MapPin) {
    if (map) saveMap(map.id, (m) => withoutPin(m, p.id, new Date().toISOString()));
    setPinId('');
  }
  // Selecting a pin from the list brings it into view when it is off screen.
  function focusPin(p: MapPin) {
    setPinId(p.id);
    const x = box.w / 2 + (p.x - v.cx) * sw,
      y = box.h / 2 + (p.y - v.cy) * sh;
    if (x < PAD || x > box.w - PAD || y < PAD + 32 || y > box.h - PAD)
      flyTo({ k: Math.max(v.k, 2), cx: p.x, cy: p.y }, 420);
  }
  function openMap(id: string) {
    if (!map) return;
    setTrail([...trail, { map: map.id, pin: pinId }]);
    showMap(id);
  }
  function goBack() {
    const last = trail.at(-1);
    if (!last) return;
    setTrail(trail.slice(0, -1));
    showMap(last.map, last.pin);
  }

  async function showPlayers() {
    if (!map) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const shownMap = playerMap(map, pages);
      const r = await appFetch('/api/player/show', {
        method: 'POST',
        body: JSON.stringify(shownMap),
      });
      const data = (await r.json()) as { error?: string };
      if (!r.ok) throw new Error(data.error || 'Could not open the player display.');
      const shown = shownMap.pins.length,
        dark = map.pins.filter((p) => p.shared).length - shown;
      setMessage(
        `Showing ${map.title} on the player display with ${shown} ${shown === 1 ? 'pin' : 'pins'}. DM notes and other pins stay hidden.` +
          (map.fog?.on
            ? ' Fog of war is on' +
              (dark ? `; ${dark} shared ${dark === 1 ? 'pin waits' : 'pins wait'} under it.` : '.')
            : ''),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  function removeMap() {
    if (!map) return;
    const rest = maps.filter((m) => m.id !== map.id);
    saveMaps((list) => list.filter((m) => m.id !== map.id));
    showMap(rest[0]?.id || '');
    setTrail((list) => list.filter((t) => t.map !== map.id));
    setMessage(`Removed ${map.title}.`);
  }

  const picker = (
    <>
      <input
        ref={file}
        type="file"
        hidden
        multiple
        accept="image/png,image/jpeg,image/webp,.json,application/json"
        onChange={(e) => {
          void addMaps([...(e.target.files || [])]);
          e.target.value = '';
        }}
      />
      <button
        className={'button' + (maps.length ? '' : ' primary')}
        disabled={busy}
        title="Choose one or more map pictures. With Dungeon Alchemist's Foundry export, choose each .jpg with its .json, and Foundry gets the walls, doors and lights too."
        onClick={() => file.current?.click()}
      >
        <ImagePlus size={15} /> {busy ? 'Adding…' : 'Add maps'}
      </button>
    </>
  );

  if (!map)
    return (
      <section className="paper maps-empty">
        <span className="eyebrow">MAPS</span>
        <h2>Add your first map</h2>
        <p className="muted">
          Add a map image (PNG, JPEG or WebP), then pin places, people and secrets on it. A pin can
          open its wiki page, and you choose which pins the players see. From Dungeon Alchemist,
          choose its Foundry export: each .jpg with its .json, and Foundry gets the walls, doors and
          lights too.
        </p>
        {picker}
        {error && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}
      </section>
    );

  const linked = pin?.pageId ? pages.find((p) => p.id === pin.pageId) : undefined;
  const linkedMap =
    pin?.mapId && pin.mapId !== map.id ? maps.find((m) => m.id === pin.mapId) : undefined;
  const mapIds = new Set(maps.map((m) => m.id));
  const back = trail.length ? maps.find((m) => m.id === trail[trail.length - 1].map) : undefined;
  const kind = pin ? pinKindOf(pin, pages) : 'place';
  const fogOn = !!map.fog?.on;
  const brushTool = tool === 'reveal' || tool === 'cover';
  const tile = map.grid ? gridTile(map.grid, W) : null;
  const measured = pathLength(map, points);
  const line = tool === 'measure' && cursor && points.length ? [...points, cursor] : points;
  const linePoints = line.map((p) => (p.x * sw).toFixed(1) + ',' + (p.y * sh).toFixed(1)).join(' ');
  let scaleBar: { width: number; text: string } | null = null;
  if (map.scale && sw > 0) {
    const per = sw / map.scale.across,
      len = niceLength(140 / per);
    if (len > 0) scaleBar = { width: len * per, text: distanceText(len, map.scale.unit) };
  }
  const seen = {
    l: clamp01(v.cx - box.w / 2 / sw),
    r: clamp01(v.cx + box.w / 2 / sw),
    t: clamp01(v.cy - box.h / 2 / sh),
    b: clamp01(v.cy + box.h / 2 / sh),
  };
  const cells = map.grid ? Math.round(1 / map.grid.size) : 0;
  const q = query.trim().toLowerCase();
  const listed = map.pins
    .map((p, i) => ({ p, ...pinInfo[i] }))
    .filter((x) => !q || x.name.toLowerCase().includes(q));
  const toolButton = (name: Tool, icon: ReactNode, text: string) => (
    <button
      className={'button' + (tool === name ? ' primary' : '')}
      aria-pressed={tool === name}
      onClick={() => chooseTool(tool === name ? '' : name)}
    >
      {icon} {text}
    </button>
  );

  return (
    <div className="maps-view">
      <div className="maps-bar">
        {back && (
          <button className="button map-back" onClick={goBack} aria-label={'Back to ' + back.title}>
            <ChevronLeft size={15} /> <span>{back.title}</span>
          </button>
        )}
        {maps.length > 1 && (
          <select
            aria-label="Choose map"
            value={map.id}
            onChange={(e) => {
              setTrail([]);
              showMap(e.target.value);
            }}
          >
            {maps.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title} · {m.pins.length} {m.pins.length === 1 ? 'pin' : 'pins'}
              </option>
            ))}
          </select>
        )}
        <MapTitle
          key={map.id}
          title={map.title}
          save={(title) => editMap((m) => ({ ...m, title }))}
        />
        <button className="button" disabled={busy} onClick={() => void showPlayers()}>
          <Monitor size={15} /> Show to players
        </button>
        <FoundryShowButton campaign={campaign} map={map.id} name={map.title} />
        {picker}
      </div>
      {message && (
        <p className="tiny muted" role="status">
          {message}
        </p>
      )}
      {error && (
        <p className="error-text" role="alert">
          {error}
        </p>
      )}
      <div className="map-layout">
        <section className="map-board">
          <div className="map-tools">
            <div className="map-toolset" role="group" aria-label="Map tools">
              {toolButton(
                'pin',
                <PinIcon size={15} />,
                tool === 'pin' ? 'Click the map…' : 'Add pin',
              )}
              {toolButton('measure', <Ruler size={15} />, 'Measure')}
              {toolButton(
                'party',
                <Footprints size={15} />,
                map.party ? 'Move party' : 'Place party',
              )}
            </div>
            {fogOn && (
              <div className="map-toolset" role="group" aria-label="Fog of war">
                {toolButton('reveal', <Eye size={15} />, 'Reveal')}
                {toolButton('cover', <EyeOff size={15} />, 'Cover')}
                <span className="map-brushes">
                  {brushes.map((b) => (
                    <button
                      key={b.px}
                      type="button"
                      className={'map-brush' + (brush === b.px ? ' on' : '')}
                      aria-label={b.label}
                      aria-pressed={brush === b.px}
                      title={b.label}
                      onClick={() => setBrush(b.px)}
                    >
                      <i style={{ width: b.dot, height: b.dot }} />
                    </button>
                  ))}
                </span>
              </div>
            )}
            <span className="map-tools-gap" />
            <button
              className="button toggle"
              aria-pressed={labels}
              title="Names beside every pin that has room"
              onClick={() => setLabels(!labels)}
            >
              <Tag size={15} /> Labels
            </button>
          </div>
          <div
            ref={viewport}
            className={'map-viewport' + (panning ? ' panning' : '')}
            data-tool={tool || undefined}
            tabIndex={0}
            role="group"
            aria-roledescription="map"
            aria-label={
              map.title + '. Arrow keys look around, plus and minus zoom, 0 shows the whole map.'
            }
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onCancel}
            onPointerLeave={() => setCursor(null)}
            onDoubleClick={onDouble}
            onKeyDown={onKey}
          >
            {box.w > 0 && (
              <div
                ref={stage}
                className="map-stage"
                style={{
                  width: sw,
                  height: sh,
                  transform: `translate(${box.w / 2 - v.cx * sw}px, ${box.h / 2 - v.cy * sh}px)`,
                }}
              >
                <img src={map.image} alt={map.title} draggable={false} />
                {(tile || fogOn) && (
                  <svg
                    className="map-overlay"
                    viewBox={`0 0 ${W} ${H}`}
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <defs>
                      {tile && (
                        <pattern
                          id={svgId + 'grid'}
                          width={tile.w}
                          height={tile.h}
                          patternUnits="userSpaceOnUse"
                        >
                          <path
                            d={tile.d}
                            fill="none"
                            stroke="#fffaf0"
                            strokeOpacity={0.4}
                            strokeWidth={((tile.edges ? 2 : 1) * 2.5) / s}
                          />
                          <path
                            d={tile.d}
                            fill="none"
                            stroke="#1b1a17"
                            strokeOpacity={0.5}
                            strokeWidth={(tile.edges ? 2 : 1) / s}
                          />
                        </pattern>
                      )}
                      {fogOn && (
                        <mask
                          id={svgId + 'fog'}
                          maskUnits="userSpaceOnUse"
                          x="0"
                          y="0"
                          width={W}
                          height={H}
                        >
                          <rect width={W} height={H} fill="#fff" />
                          {savedFog}
                          {stroke.length > 0 && (
                            <g>
                              {stroke.map((m, i) => (
                                <circle
                                  key={i}
                                  cx={m.x * W}
                                  cy={m.y * H}
                                  r={m.r * W}
                                  fill={m.hide ? '#fff' : '#000'}
                                />
                              ))}
                            </g>
                          )}
                        </mask>
                      )}
                    </defs>
                    {tile && <rect width={W} height={H} fill={`url(#${svgId}grid)`} />}
                    {fogOn && (
                      <rect
                        width={W}
                        height={H}
                        fill="#0e1d19"
                        fillOpacity={0.58}
                        mask={`url(#${svgId}fog)`}
                      />
                    )}
                  </svg>
                )}
                {map.party && (
                  <div
                    className="map-party"
                    style={{ left: map.party.x * 100 + '%', top: map.party.y * 100 + '%' }}
                    aria-hidden="true"
                  >
                    <Footprints size={15} />
                  </div>
                )}
                {map.pins.map((p, i) => {
                  const at = drag?.moved && drag.id === p.id ? drag : p,
                    info = pinInfo[i],
                    Icon = kindIcons[info.kind],
                    selected = p.id === pin?.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className={
                        'map-pin' +
                        (selected ? ' selected' : '') +
                        (p.shared ? ' shared' : '') +
                        (at === drag ? ' dragging' : '')
                      }
                      style={
                        {
                          left: at.x * 100 + '%',
                          top: at.y * 100 + '%',
                          '--pk': pinColors[info.kind],
                        } as CSSProperties
                      }
                      aria-label={info.name + (p.shared ? ', players can see' : '')}
                      aria-pressed={selected}
                      onPointerDown={(e) => startDrag(e, p)}
                      onPointerMove={moveDrag}
                      onPointerUp={() => endDrag(p)}
                      onPointerCancel={cancelDrag}
                      onPointerEnter={() => setHover(p.id)}
                      onPointerLeave={() => setHover((h) => (h === p.id ? '' : h))}
                      onClick={() => setPinId(p.id)}
                      onKeyDown={(e) => nudge(e, p)}
                    >
                      <i className="pin-head" aria-hidden="true">
                        <Icon size={13} strokeWidth={2.4} />
                      </i>
                      <span
                        className={
                          labelled.get(p.id) === 'left'
                            ? 'left'
                            : labelled.has(p.id)
                              ? undefined
                              : 'quiet'
                        }
                      >
                        {info.name}
                      </span>
                      {p.shared && (
                        <b className="pin-seen" aria-hidden="true">
                          <Eye size={9} strokeWidth={2.6} />
                        </b>
                      )}
                      {p.mapId && mapIds.has(p.mapId) && (
                        <b className="pin-link" aria-hidden="true">
                          <MapIcon size={9} strokeWidth={2.6} />
                        </b>
                      )}
                    </button>
                  );
                })}
                {line.length > 0 && (
                  <svg className="map-line" viewBox={`0 0 ${sw} ${sh}`} aria-hidden="true">
                    <polyline className="under" points={linePoints} />
                    <polyline className="over" points={linePoints} />
                    {points.map((p, i) => (
                      <circle key={i} cx={p.x * sw} cy={p.y * sh} r={4} />
                    ))}
                  </svg>
                )}
                {brushTool && cursor && (
                  <div
                    className={'map-brush-ring' + (tool === 'cover' ? ' cover' : '')}
                    style={{
                      left: cursor.x * 100 + '%',
                      top: cursor.y * 100 + '%',
                      width: brush * 2,
                      height: brush * 2,
                    }}
                  />
                )}
              </div>
            )}
            {(tool === 'measure' || points.length > 0) && (
              <div className="map-measure map-ui" aria-live="polite">
                {points.length < 2 ? (
                  <span>
                    {points.length
                      ? 'Click the next point on the route.'
                      : 'Click the map where the route starts.'}
                  </span>
                ) : map.scale && measured.distance !== undefined ? (
                  <span>
                    <strong>{distanceText(measured.distance, map.scale.unit)}</strong> ·{' '}
                    {travelText(measured.distance, map.scale.unit)}
                  </span>
                ) : (
                  <ScaleFromLine
                    px={measured.px}
                    width={W}
                    save={(scale) => editMap((m) => ({ ...m, scale }))}
                  />
                )}
                {points.length > 0 && (
                  <button className="text-button" type="button" onClick={() => setPoints([])}>
                    Clear
                  </button>
                )}
              </div>
            )}
            {v.k > 1.02 && (
              <div
                className="map-minimap map-ui"
                aria-hidden="true"
                style={{ width: W >= H ? 150 : Math.round((150 * W) / H) }}
              >
                <div
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    steering.current = true;
                    steer(e);
                  }}
                  onPointerMove={(e) => {
                    if (steering.current) steer(e);
                  }}
                  onPointerUp={() => {
                    steering.current = false;
                  }}
                  onPointerCancel={() => {
                    steering.current = false;
                  }}
                >
                  <img src={map.image} alt="" draggable={false} />
                  <b
                    style={{
                      left: seen.l * 100 + '%',
                      top: seen.t * 100 + '%',
                      width: (seen.r - seen.l) * 100 + '%',
                      height: (seen.b - seen.t) * 100 + '%',
                    }}
                  />
                </div>
              </div>
            )}
            {scaleBar && (
              <div className="map-scale map-ui" aria-hidden="true">
                <b style={{ width: scaleBar.width }} />
                <span>{scaleBar.text}</span>
              </div>
            )}
            <div className="map-zoom map-ui" role="group" aria-label="Zoom">
              <button
                type="button"
                aria-label="Zoom out"
                disabled={v.k <= 1.001}
                onClick={() => zoomBy(1 / STEP)}
              >
                <Minus size={15} />
              </button>
              <span>{Math.round(v.k * 100)}%</span>
              <button
                type="button"
                aria-label="Zoom in"
                disabled={v.k >= MAX_ZOOM - 0.001}
                onClick={() => zoomBy(STEP)}
              >
                <Plus size={15} />
              </button>
              <button
                type="button"
                aria-label="Fit the map"
                title="Show the whole map"
                disabled={v.k <= 1.001}
                onClick={() => flyTo(FIT)}
              >
                <Maximize2 size={14} />
              </button>
            </div>
          </div>
          <p className="tiny muted map-hint">{hints[tool]}</p>
        </section>
        <aside className="map-side">
          {pin ? (
            <div className="pin-editor">
              <span className="eyebrow">PIN</span>
              <label>
                Name on the map
                <input
                  key={pin.id}
                  autoFocus={pin.id === placed}
                  onBlur={() => setPlaced('')}
                  value={pin.label}
                  maxLength={120}
                  placeholder={linked?.title || 'Name this place'}
                  onChange={(e) => savePin({ ...pin, label: e.target.value })}
                />
              </label>
              <div className="pin-kind-field">
                <span>
                  Kind · <b>{pinKindLabels[kind]}</b>
                  {pin.kind ? '' : ' (automatic)'}
                </span>
                <div className="pin-kinds" role="group" aria-label="Kind">
                  {pinKinds.map((k) => {
                    const Icon = kindIcons[k];
                    return (
                      <button
                        key={k}
                        type="button"
                        className={'pin-kind' + (kind === k ? ' on' : '')}
                        aria-pressed={kind === k}
                        aria-label={pinKindLabels[k]}
                        title={pinKindLabels[k]}
                        style={{ '--pk': pinColors[k] } as CSSProperties}
                        onClick={() => {
                          const next = { ...pin };
                          if (pin.kind === k) delete next.kind;
                          else next.kind = k;
                          savePin(next);
                        }}
                      >
                        <Icon size={15} aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
              </div>
              <label>
                Wiki page
                <select
                  value={pin.pageId || ''}
                  onChange={(e) => {
                    const next = { ...pin };
                    if (e.target.value) next.pageId = e.target.value;
                    else delete next.pageId;
                    savePin(next);
                  }}
                >
                  <option value="">No page</option>
                  {pages.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title} · {p.kind}
                    </option>
                  ))}
                </select>
              </label>
              {maps.length > 1 && (
                <label>
                  Opens map
                  <select
                    value={linkedMap ? linkedMap.id : ''}
                    onChange={(e) => {
                      const next = { ...pin };
                      if (e.target.value) next.mapId = e.target.value;
                      else delete next.mapId;
                      savePin(next);
                    }}
                  >
                    <option value="">No map</option>
                    {maps
                      .filter((m) => m.id !== map.id)
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.title}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              <label>
                DM note
                <textarea
                  rows={3}
                  value={pin.note}
                  maxLength={1000}
                  onChange={(e) => savePin({ ...pin, note: e.target.value })}
                />
              </label>
              <label
                className="check-label"
                title="Off: only you see it, here and as a hidden label on its Foundry scene."
              >
                <input
                  type="checkbox"
                  checked={pin.shared}
                  onChange={(e) => savePin({ ...pin, shared: e.target.checked })}
                />
                <span>Players can see this pin</span>
              </label>
              {pinInfo[map.pins.indexOf(pin)]?.dark && (
                <small className="tiny muted">
                  It is under the fog, so players see it once you reveal its place.
                </small>
              )}
              <div className="pin-actions">
                {linked && (
                  <button className="button" onClick={() => onOpenPage(linked.id)}>
                    <ArrowUpRight size={15} /> Open page
                  </button>
                )}
                {linkedMap && (
                  <button className="button" onClick={() => openMap(linkedMap.id)}>
                    <MapIcon size={15} /> Open map
                  </button>
                )}
                <button className="button" onClick={() => removePin(pin)}>
                  <Trash2 size={15} /> Remove pin
                </button>
                <button className="text-button" onClick={() => setPinId('')}>
                  Done
                </button>
              </div>
            </div>
          ) : (
            <>
              <p className="tiny muted">
                {map.pins.length
                  ? 'Select a pin to name it, link a wiki page or share it with players.'
                  : 'No pins yet. Choose Add pin, then click the map.'}
              </p>
              <section className="map-settings" aria-label="This map">
                <span className="eyebrow">THIS MAP</span>
                <ScaleField
                  key={map.id + ':' + (map.scale?.across ?? '')}
                  scale={map.scale}
                  save={(scale) =>
                    editMap((m) => {
                      const next = { ...m };
                      if (scale) next.scale = scale;
                      else delete next.scale;
                      return next;
                    })
                  }
                />
                <small>
                  From the left edge to the right. Or measure a route you know and set the scale
                  from it.
                </small>
                <label>
                  Grid
                  <select
                    value={map.grid?.type || ''}
                    onChange={(e) => {
                      const type = e.target.value;
                      editMap((m) => {
                        const next = { ...m };
                        if (type === 'square' || type === 'hex')
                          next.grid = { type, size: m.grid?.size || 1 / 30 };
                        else delete next.grid;
                        return next;
                      });
                    }}
                  >
                    <option value="">No grid</option>
                    <option value="square">Squares</option>
                    <option value="hex">Hexes</option>
                  </select>
                </label>
                {map.grid && (
                  <label>
                    Cells across · {cells}
                    <input
                      type="range"
                      min={4}
                      max={200}
                      value={cells}
                      onChange={(e) => {
                        const n = Number(e.target.value);
                        editMap((m) => (m.grid ? { ...m, grid: { ...m.grid, size: 1 / n } } : m));
                      }}
                    />
                    {map.scale && (
                      <small>
                        Each cell is about {distanceText(map.scale.across / cells, map.scale.unit)}.
                      </small>
                    )}
                  </label>
                )}
                <label className="check-label">
                  <input
                    type="checkbox"
                    checked={fogOn}
                    onChange={(e) => {
                      const on = e.target.checked;
                      editMap((m) => ({ ...m, fog: { on, marks: m.fog?.marks || [] } }));
                      if (!on && brushTool) chooseTool('');
                    }}
                  />
                  <span>Fog of war on the player display</span>
                </label>
                {fogOn && (
                  <>
                    <small>
                      Players see only what you reveal. Paint with Reveal and Cover, then choose
                      Show to players.
                    </small>
                    {!!map.fog?.marks.length && (
                      <button
                        className="text-button"
                        type="button"
                        onClick={() => editMap((m) => ({ ...m, fog: { on: true, marks: [] } }))}
                      >
                        Cover the whole map again
                      </button>
                    )}
                  </>
                )}
                {map.party && (
                  <button
                    className="text-button"
                    type="button"
                    onClick={() =>
                      editMap((m) => {
                        const next = { ...m };
                        delete next.party;
                        return next;
                      })
                    }
                  >
                    Remove the party marker
                  </button>
                )}
              </section>
            </>
          )}
          {map.pins.length > 0 && (
            <div className="pin-list-wrap">
              {map.pins.length > 8 && (
                <label className="pin-find">
                  <Search size={14} aria-hidden="true" />
                  <input
                    type="search"
                    aria-label="Find a pin"
                    placeholder="Find a pin"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </label>
              )}
              <ul className="pin-list" aria-label="Pins on this map">
                {listed.map(({ p, name, kind: k, dark }) => {
                  const Icon = kindIcons[k];
                  return (
                    <li key={p.id}>
                      <button
                        className={'text-button' + (p.id === pin?.id ? ' current' : '')}
                        onClick={() => focusPin(p)}
                      >
                        <i
                          className="pin-dot"
                          style={{ '--pk': pinColors[k] } as CSSProperties}
                          aria-hidden="true"
                        >
                          <Icon size={11} strokeWidth={2.4} />
                        </i>
                        <span>{name}</span>
                      </button>
                      {p.shared && <small>{dark ? 'Under fog' : 'Players see'}</small>}
                    </li>
                  );
                })}
                {!listed.length && <li className="tiny muted">No pin matches.</li>}
              </ul>
            </div>
          )}
          <div className="map-remove">
            {removing ? (
              <>
                <p className="tiny">
                  Remove {map.title}
                  {map.pins.length ? ` and its ${map.pins.length} pins` : ''}? A restore point can
                  bring it back.
                </p>
                <button className="button" onClick={removeMap}>
                  Remove map
                </button>
                <button className="text-button" onClick={() => setRemoving(false)}>
                  Keep it
                </button>
              </>
            ) : (
              <button className="text-button" onClick={() => setRemoving(true)}>
                <Trash2 size={14} /> Remove this map
              </button>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
