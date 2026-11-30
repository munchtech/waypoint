'use client';
import {
  createElement,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import {
  ArrowLeft,
  Crosshair,
  Eye,
  Flag,
  MapPin,
  Maximize2,
  Minus,
  Network,
  PenLine,
  Plus,
  ScrollText,
  Search,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import type { WikiPage } from '../lib/memory';
import type { SearchHit } from '../lib/campaign-search';
import { pageName } from '../lib/page-name';
import { plainPreview } from '../lib/plain-text';
import { sharedIndex } from '../lib/backlinks';
import {
  bounds,
  neighborhood,
  otherEnd,
  settle,
  toneOf,
  webEdges,
  type Body,
  type Spring,
  type WebEdge,
} from '../lib/relationship-web';

// Pages are grouped by kind; each group has a colour and an icon, and the legend chips turn a group on or off.
type Group = 'people' | 'place' | 'faction' | 'other';
const groupOf = (kind: WikiPage['kind'] | undefined): Group =>
  kind === 'NPC' || kind === 'Character'
    ? 'people'
    : kind === 'Location'
      ? 'place'
      : kind === 'Faction'
        ? 'faction'
        : 'other';
const groups: { id: Group; label: string; Icon: LucideIcon }[] = [
  { id: 'people', label: 'People', Icon: UserRound },
  { id: 'place', label: 'Places', Icon: MapPin },
  { id: 'faction', label: 'Factions', Icon: Flag },
  { id: 'other', label: 'Quests, items & lore', Icon: ScrollText },
];
// Round the middle page, its connections sit in this order, so each kind keeps to its own side.
const sides: Group[] = ['people', 'faction', 'place', 'other'];
const iconOf = (g: Group) => groups.find((x) => x.id === g)!.Icon;
// A fixed component, so React never sees a new component type while it renders.
function GroupIcon({ group, ...props }: { group: Group } & ComponentProps<LucideIcon>) {
  return createElement(iconOf(group), props);
}
const short = (name: string, n: number) => (name.length > n ? name.slice(0, n - 1) + '…' : name);
const weight = (e: WebEdge) => (e.set ? 100 : 0) + (e.label ? 50 : 0) + e.mentions;

type Mode = 'around' | 'world';
type Point = { x: number; y: number };
type Size = { w: number; h: number };
// The camera: a page at layout point p is drawn at p * k + (x, y). Zooming spreads the pages out but keeps names the
// same size, so they stay readable at any zoom.
type Camera = { x: number; y: number; k: number };
type Box = { x0: number; y0: number; x1: number; y1: number };

// Choices kept while Waypoint is open, so coming back to the tab finds the web as you left it.
const kept = new Map<string, { focus: string; mode: Mode; mentions: boolean }>();

// Rough text widths (Manrope is close to 0.56em a character). Names wrap onto two lines at most.
const textWidth = (text: string, size: number) => text.length * size * 0.56;
function wrap(name: string, max: number) {
  if (name.length <= max) return [name];
  const lines: string[] = [];
  let line = '';
  for (const word of name.split(/\s+/)) {
    if (!line) line = word;
    else if ((line + ' ' + word).length <= max) line += ' ' + word;
    else {
      lines.push(line);
      line = word;
    }
  }
  lines.push(line);
  const two = lines.length > 2 ? [lines[0], lines.slice(1).join(' ')] : lines;
  return two.map((l) => short(l, max));
}

// How each page is drawn: its dot, the size of its name and how long a line of the name may run.
type Look = {
  tier: 'hub' | 'near' | 'far' | 'world';
  r: number;
  size: number;
  max: number;
  lh: number;
};
const looks = {
  hub: { tier: 'hub', r: 32, size: 16, max: 26, lh: 19 },
  near: { tier: 'near', r: 16, size: 12.5, max: 22, lh: 15 },
  far: { tier: 'far', r: 7.5, size: 11, max: 20, lh: 13.5 },
} as const satisfies Record<string, Look>;
const worldLook = (degree: number): Look => {
  const r = Math.min(24, 5.5 + 3 * Math.sqrt(degree));
  return { tier: 'world', r, size: r >= 13 ? 12.5 : 11.5, max: 22, lh: 14.5 };
};

type Graph = {
  mode: Mode;
  focus: string;
  ids: string[];
  look: Map<string, Look>;
  // In the whole-campaign view, the pages named at any zoom (the best connected); the rest show their names closer in.
  labeled: Set<string>;
  links: WebEdge[];
  // Lines between two pages round the middle that are not on the way out from it.
  cross: Set<WebEdge>;
  degree: Map<string, number>;
  pos: Map<string, Point>;
  box: Box;
  total: number;
};
const SQUASH = 0.62;

function body(
  id: string,
  x: number,
  y: number,
  look: Look,
  lines: string[] | null,
  extra: Partial<Body> = {},
): Body {
  const width = lines ? Math.max(...lines.map((l) => textWidth(l, look.size))) : 0,
    top = -look.r - 2,
    bottom = look.r + (lines ? 5 + lines.length * look.lh : 2);
  return {
    id,
    x,
    y,
    w: Math.max(look.r * 2, width) + 10,
    h: bottom - top,
    dy: (top + bottom) / 2,
    ...extra,
  };
}
function graphOf(
  mode: Mode,
  focus: string,
  bodies: Body[],
  rest: Omit<Graph, 'mode' | 'focus' | 'ids' | 'pos' | 'box'>,
): Graph {
  return {
    mode,
    focus,
    ids: bodies.map((b) => b.id),
    pos: new Map(bodies.map((b) => [b.id, { x: b.x, y: b.y }])),
    box: bounds(bodies),
    ...rest,
  };
}

// Around one page: its strongest connections on an inner ring, sorted so each kind keeps to its own side, and a few of
// theirs on an outer ring behind them.
function aroundGraph(
  edges: WebEdge[],
  focus: string,
  mentions: boolean,
  byId: Map<string, WikiPage>,
): Graph {
  const name = (id: string) => pageName(byId.get(id)!),
    side = (id: string) => sides.indexOf(groupOf(byId.get(id)?.kind));
  const web = neighborhood(edges, focus, { mentions, near: 14, far: 24 });
  const ring1 = web.ring1
    .map((id, rank) => ({ id, rank }))
    .sort((a, b) => side(a.id) - side(b.id) || a.rank - b.rank)
    .map((x) => x.id);
  const R1 = Math.min(300, Math.max(190, 120 + ring1.length * 13)),
    R2 = R1 + 150;
  const hubLines = [...wrap(name(focus), looks.hub.max), 'kind'];
  const bodies: Body[] = [body(focus, 0, 0, looks.hub, hubLines, { fixed: true })],
    angle = new Map<string, number>();
  ring1.forEach((id, i) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / ring1.length;
    angle.set(id, a);
    bodies.push(
      body(
        id,
        R1 * Math.cos(a),
        R1 * SQUASH * Math.sin(a),
        looks.near,
        wrap(name(id), looks.near.max),
        { ring: R1 },
      ),
    );
  });
  const sector = ring1.length ? (2 * Math.PI) / ring1.length : Math.PI;
  for (const parent of ring1) {
    const kids = web.ring2.filter((k) => k.parent === parent),
      step = Math.min(0.2, (sector * 0.8) / Math.max(1, kids.length));
    kids.forEach((k, j) => {
      const a = angle.get(parent)! + (j - (kids.length - 1) / 2) * step;
      bodies.push(
        body(
          k.id,
          R2 * Math.cos(a),
          R2 * SQUASH * Math.sin(a),
          looks.far,
          wrap(name(k.id), looks.far.max),
          { ring: R2 },
        ),
      );
    });
  }
  const index = new Map(bodies.map((b, i) => [b.id, i])),
    tree = new Set(web.links),
    used = (e: WebEdge) => e.set || (mentions && e.mentions > 0);
  const cross = new Set(
    edges.filter(
      (e) =>
        used(e) &&
        !tree.has(e) &&
        index.has(e.a) &&
        index.has(e.b) &&
        e.a !== focus &&
        e.b !== focus,
    ),
  );
  const springs: Spring[] = [
    ...web.links
      .filter((e) => e.a !== focus && e.b !== focus)
      .map((e) => ({ a: index.get(e.a)!, b: index.get(e.b)!, length: R2 - R1, strength: 0.12 })),
    ...[...cross].map((e) => ({
      a: index.get(e.a)!,
      b: index.get(e.b)!,
      length: 160,
      strength: 0.03,
    })),
  ];
  settle(bodies, springs, { iterations: 200, repel: 260, gravity: 0, radial: 0.1, squash: SQUASH });
  const look = new Map<string, Look>(
    bodies.map((b, i) => [b.id, i === 0 ? looks.hub : b.ring === R1 ? looks.near : looks.far]),
  );
  return graphOf('around', focus, bodies, {
    look,
    labeled: new Set(bodies.map((b) => b.id)),
    links: [...web.links, ...cross],
    cross,
    degree: new Map(),
    total: web.total,
  });
}

// The whole campaign: every page with a connection, the best connected in the middle and biggest.
function worldGraph(edges: WebEdge[], mentions: boolean, byId: Map<string, WikiPage>): Graph {
  const used = edges.filter((e) => e.set || (mentions && e.mentions > 0)),
    degree = new Map<string, number>();
  for (const e of used) for (const id of [e.a, e.b]) degree.set(id, (degree.get(id) || 0) + 1);
  const name = (id: string) => pageName(byId.get(id)!),
    ids = [...degree.keys()].sort(
      (a, b) => degree.get(b)! - degree.get(a)! || name(a).localeCompare(name(b)),
    ),
    labeled = new Set(ids.filter((id, i) => i < 36 && degree.get(id)! >= 2));
  const bodies = ids.map((id, i) => {
    const r = 34 * Math.sqrt(i + 0.5),
      a = i * 2.39996,
      look = worldLook(degree.get(id)!);
    return body(
      id,
      r * Math.cos(a),
      r * SQUASH * Math.sin(a),
      look,
      labeled.has(id) ? wrap(name(id), look.max) : null,
    );
  });
  const index = new Map(ids.map((id, i) => [id, i]));
  const springs = used.map((e) => {
    const da = degree.get(e.a)!,
      db = degree.get(e.b)!;
    return {
      a: index.get(e.a)!,
      b: index.get(e.b)!,
      length: 60 + 6 * (Math.sqrt(da) + Math.sqrt(db)),
      strength: (e.set ? 0.9 : 0.35) / Math.min(da, db),
    };
  });
  settle(bodies, springs, {
    iterations: ids.length > 250 ? 150 : 240,
    repel: 520,
    gravity: 0.025,
    squash: SQUASH,
  });
  return graphOf('world', '', bodies, {
    look: new Map(ids.map((id) => [id, worldLook(degree.get(id)!)])),
    labeled,
    links: used,
    cross: new Set(),
    degree,
    total: used.length,
  });
}

// The camera that shows the whole box, a little in from the edges.
function fit(box: Box, s: Size): Camera {
  const pad = 40,
    k = Math.min(
      1.5,
      Math.max(
        0.2,
        Math.min(
          (s.w - pad * 2) / Math.max(1, box.x1 - box.x0),
          (s.h - pad * 2) / Math.max(1, box.y1 - box.y0),
        ),
      ),
    );
  return { k, x: s.w / 2 - ((box.x0 + box.x1) / 2) * k, y: s.h / 2 - ((box.y0 + box.y1) / 2) * k };
}
// Part of the way from one camera to another, moving its centre and its zoom so it glides rather than swings.
function between(a: Camera, b: Camera, e: number, s: Size): Camera {
  const ca = { x: (s.w / 2 - a.x) / a.k, y: (s.h / 2 - a.y) / a.k },
    cb = { x: (s.w / 2 - b.x) / b.k, y: (s.h / 2 - b.y) / b.k },
    k = a.k * (b.k / a.k) ** e;
  return {
    k,
    x: s.w / 2 - (ca.x + (cb.x - ca.x) * e) * k,
    y: s.h / 2 - (ca.y + (cb.y - ca.y) * e) * k,
  };
}
// Runs `step` once a frame for `ms`, eased; at once where the system asks for less motion.
function tween(handle: { frame: number }, ms: number, step: (e: number, done: boolean) => void) {
  cancelAnimationFrame(handle.frame);
  if (
    ms <= 0 ||
    (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)
  ) {
    handle.frame = requestAnimationFrame(() => step(1, true));
    return;
  }
  let t0 = 0;
  const frame = (t: number) => {
    if (!t0) t0 = t;
    const u = Math.min(1, (t - t0) / ms),
      e = u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2;
    step(e, u >= 1);
    if (u < 1) handle.frame = requestAnimationFrame(frame);
  };
  handle.frame = requestAnimationFrame(frame);
}
const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const bendOf = (key: string) => {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) | 0;
  return h & 1 ? 1 : -1;
};

type Scene = { graph: Graph; pos: Map<string, Point>; cam: Camera | null };
type Gesture = {
  id: string;
  x: number;
  y: number;
  view: Camera;
  node: Point | null;
  moved: boolean;
};

// Wiki pages and how they connect: around one page at a time (its own connections and a few of theirs), or the whole
// campaign at once. Drag to move around, scroll to zoom, click a page to follow it; Back retraces the way you came.
export default function RelationshipWeb({
  campaignId = '',
  pages,
  initialId,
  onOpenPage,
}: {
  campaignId?: string;
  pages: WikiPage[];
  initialId?: string;
  onOpenPage?: (hit: SearchHit) => void;
}) {
  const uid = useId().replace(/:/g, '');
  const [remembered] = useState(() => kept.get(campaignId));
  const [focusId, setFocusId] = useState(initialId || remembered?.focus || ''),
    [mode, setMode] = useState<Mode>(initialId ? 'around' : remembered?.mode || 'around'),
    [mentions, setMentions] = useState(remembered?.mentions ?? true),
    [players, setPlayers] = useState(false),
    [hidden, setHidden] = useState<Group[]>([]),
    [trail, setTrail] = useState<string[]>([]),
    [hover, setHover] = useState(''),
    [query, setQuery] = useState(''),
    [listOpen, setListOpen] = useState(false),
    [active, setActive] = useState(0),
    [size, setSize] = useState<Size>({ w: 960, h: 600 }),
    [panning, setPanning] = useState(false);
  const canvasRef = useRef<HTMLDivElement>(null),
    svgRef = useRef<SVGSVGElement>(null),
    sceneRef = useRef<Scene | null>(null),
    viewRef = useRef<Camera>({ x: 0, y: 0, k: 1 }),
    sizeRef = useRef(size),
    animRef = useRef({ frame: 0 }),
    pendingRef = useRef<Graph | null>(null),
    gesture = useRef<Gesture | null>(null);

  const allEdges = useMemo(() => webEdges(pages, sharedIndex(pages)), [pages]);
  const byId = useMemo(() => new Map(pages.map((p) => [p.id, p])), [pages]);
  // With nothing chosen yet, start on the best-connected person, place or faction rather than the first page.
  const start = useMemo(() => {
    const degree = new Map<string, number>();
    for (const e of allEdges)
      for (const id of [e.a, e.b]) degree.set(id, (degree.get(id) || 0) + (e.set ? 3 : 1));
    const best = (list: WikiPage[]) =>
      list.reduce<WikiPage | undefined>(
        (top, p) => ((degree.get(p.id) || 0) > (top ? degree.get(top.id) || 0 : 0) ? p : top),
        undefined,
      );
    return best(pages.filter((p) => groupOf(p.kind) !== 'other')) || best(pages) || pages[0];
  }, [allEdges, pages]);
  const focus = byId.get(focusId) || start,
    centre = focus?.id || '';
  // A page shows when its kind is on and, in the players' view, when the party knows it. The page in the middle always shows.
  const shows = useCallback(
    (id: string, except: string) => {
      if (id === except) return true;
      const p = byId.get(id);
      return (
        !!p && (!players || p.visibility === 'Party knows') && !hidden.includes(groupOf(p.kind))
      );
    },
    [byId, players, hidden],
  );
  const aroundId = mode === 'around' ? centre : '';
  const graph = useMemo(() => {
    if (mode === 'world')
      return worldGraph(
        allEdges.filter((e) => shows(e.a, '') && shows(e.b, '')),
        mentions,
        byId,
      );
    if (!aroundId) return null;
    return aroundGraph(
      allEdges.filter((e) => shows(e.a, aroundId) && shows(e.b, aroundId)),
      aroundId,
      mentions,
      byId,
    );
  }, [mode, aroundId, allEdges, shows, mentions, byId]);
  const [scene, setScene] = useState<Scene | null>(() =>
    graph ? { graph, pos: graph.pos, cam: null } : null,
  );
  const [drag, setDrag] = useState<{ graph: Graph; pos: Map<string, Point> } | null>(null);
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return pages
      .map((p) => ({ page: p, name: pageName(p) }))
      .filter(({ page, name }) => (name + ' ' + page.aliases).toLowerCase().includes(q))
      .sort(
        (a, b) =>
          Number(!a.name.toLowerCase().startsWith(q)) -
            Number(!b.name.toLowerCase().startsWith(q)) || a.name.localeCompare(b.name),
      )
      .slice(0, 8);
  }, [query, pages]);

  useEffect(() => {
    if (centre) kept.set(campaignId, { focus: centre, mode, mentions });
  }, [campaignId, centre, mode, mentions]);
  // The canvas fills its box; the observer reports its size when it starts and whenever the window changes.
  const hasGraph = !!graph;
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      const w = el.clientWidth,
        h = el.clientHeight;
      if (w && h) setSize((s) => (s.w === w && s.h === h ? s : { w, h }));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasGraph]);
  // A new layout (another page in the middle, the other view, a kind turned off): pages glide to their new places, new
  // ones growing out of the page you moved to, and the camera follows to show it all.
  useEffect(() => {
    const from = sceneRef.current,
      anim = animRef.current;
    if (!graph || (from && from.graph === graph)) return;
    if (!from) {
      tween(anim, 0, () => setScene({ graph, pos: graph.pos, cam: null }));
      return () => cancelAnimationFrame(anim.frame);
    }
    const s = sizeRef.current,
      fromView = from.cam ?? fit(from.graph.box, s),
      toView = fit(graph.box, s),
      spawn = from.pos.get(graph.focus);
    pendingRef.current = graph;
    tween(anim, 620, (e, done) => {
      const pos = new Map<string, Point>();
      for (const id of graph.ids) {
        const to = graph.pos.get(id)!,
          f = from.pos.get(id) ?? spawn ?? to;
        pos.set(id, { x: f.x + (to.x - f.x) * e, y: f.y + (to.y - f.y) * e });
      }
      if (done) pendingRef.current = null;
      setScene({ graph, pos, cam: done ? null : between(fromView, toView, e, s) });
    });
    return () => cancelAnimationFrame(anim.frame);
  }, [graph]);

  const base = scene ?? (graph ? { graph, pos: graph.pos, cam: null } : null),
    view = base ? (base.cam ?? fit(base.graph.box, size)) : { x: 0, y: 0, k: 1 };
  useEffect(() => {
    sceneRef.current = base;
    viewRef.current = view;
    sizeRef.current = size;
  });

  // Stops a glide where it is; a layout still on its way lands at once, so nothing is left half moved.
  const settleNow = () => {
    cancelAnimationFrame(animRef.current.frame);
    const g = pendingRef.current;
    pendingRef.current = null;
    return g;
  };
  const place = (cam: Camera | null) => {
    const g = settleNow();
    setScene((s) => {
      const b = s ?? sceneRef.current;
      if (!b) return s;
      return g ? { graph: g, pos: g.pos, cam } : { ...b, cam };
    });
  };
  const zoomBy = (px: number, py: number, factor: number) => {
    const v = viewRef.current,
      k = Math.min(4, Math.max(0.15, v.k * factor)),
      f = k / v.k;
    place({ k, x: px - (px - v.x) * f, y: py - (py - v.y) * f });
  };
  // Glides the camera to `to`, or back to showing everything.
  const glide = (to: Camera | null) => {
    const g = settleNow(),
      from = viewRef.current,
      s = sizeRef.current,
      b = sceneRef.current;
    if (!b) return;
    const shown = g ? { graph: g, pos: g.pos } : b,
      target = to ?? fit(shown.graph.box, s);
    tween(animRef.current, 420, (e, done) =>
      setScene({
        graph: shown.graph,
        pos: shown.pos,
        cam: done && !to ? null : between(from, target, e, s),
      }),
    );
  };
  const zoomRef = useRef(zoomBy);
  useEffect(() => {
    zoomRef.current = zoomBy;
  });
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomRef.current(
        e.clientX - r.left,
        e.clientY - r.top,
        Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)),
      );
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [hasGraph]);

  if (!focus || !graph || !base)
    return (
      <section className="paper relationship-web">
        <div className="web-head">
          <h3>
            <Network size={17} /> Relationship web
          </h3>
        </div>
        <div className="empty">
          <Network size={30} />
          <p>Links between wiki pages show up here.</p>
        </div>
      </section>
    );

  const nameOf = (id: string) => {
    const p = byId.get(id);
    return p ? pageName(p) : '';
  };
  const move = (id: string) => {
    if (id === focus.id) return;
    setTrail((t) => [...t.filter((x) => x !== focus.id), focus.id].slice(-6));
    setFocusId(id);
    setHover('');
  };
  const back = () => {
    const prev = trail[trail.length - 1];
    if (!prev) return;
    setTrail(trail.slice(0, -1));
    setFocusId(prev);
    setHover('');
  };
  // Where a page is drawn now: where it was dragged, where it is on its way to, or (for a page just arriving) the page it grows from.
  const drags = drag && drag.graph === graph ? drag.pos : null,
    spawn = base.graph !== graph ? base.pos.get(graph.focus) : undefined;
  const at = (id: string): Point =>
    drags?.get(id) ?? base.pos.get(id) ?? spawn ?? graph.pos.get(id)!;
  const screen = (p: Point) => ({ x: p.x * view.k + view.x, y: p.y * view.k + view.y });
  // Following a page: around one page it moves to the middle; in the whole campaign the camera glides over to it (and a
  // page the whole-campaign view leaves out is shown with what's around it instead).
  const choose = (id: string) => {
    move(id);
    if (mode === 'around') return;
    if (!graph.pos.has(id)) return setMode('around');
    const p = at(id),
      k = Math.max(view.k, 0.9);
    glide({ k, x: size.w / 2 - p.x * k, y: size.h / 2 - p.y * k });
  };

  const pointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    const id = (e.target as Element).closest('[data-id]')?.getAttribute('data-id') || '';
    gesture.current = {
      id,
      x: e.clientX,
      y: e.clientY,
      view,
      node: id ? at(id) : null,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const pointerMove = (e: PointerEvent<SVGSVGElement>) => {
    const g = gesture.current;
    if (!g) {
      const id = (e.target as Element).closest('[data-id]')?.getAttribute('data-id') || '';
      if (id !== hover) setHover(id);
      return;
    }
    const dx = e.clientX - g.x,
      dy = e.clientY - g.y;
    if (!g.moved && Math.hypot(dx, dy) < 4) return;
    if (!g.moved) {
      g.moved = true;
      if (!g.id) setPanning(true);
    }
    if (g.id && g.node) {
      const node = g.node,
        to = { x: node.x + dx / g.view.k, y: node.y + dy / g.view.k };
      setDrag((d) => ({ graph, pos: new Map(d && d.graph === graph ? d.pos : []).set(g.id, to) }));
    } else place({ ...g.view, x: g.view.x + dx, y: g.view.y + dy });
  };
  const pointerUp = () => {
    const g = gesture.current;
    gesture.current = null;
    setPanning(false);
    if (g && !g.moved && g.id) choose(g.id);
  };
  const canvasKey = (e: KeyboardEvent) => {
    if (
      e.target instanceof Element &&
      e.target.closest('[data-id]') &&
      (e.key === 'Enter' || e.key === ' ')
    ) {
      e.preventDefault();
      choose(e.target.closest('[data-id]')!.getAttribute('data-id')!);
    } else if (e.key === '+' || e.key === '=') zoomBy(size.w / 2, size.h / 2, 1.25);
    else if (e.key === '-' || e.key === '_') zoomBy(size.w / 2, size.h / 2, 0.8);
    else if (e.key === '0') glide(null);
  };
  const pick = (id: string) => {
    setQuery('');
    setListOpen(false);
    choose(id);
  };
  const searchKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setListOpen(true);
      if (matches.length)
        setActive((a) => (a + (e.key === 'ArrowDown' ? 1 : matches.length - 1)) % matches.length);
    } else if (e.key === 'Enter' && matches[active]) {
      e.preventDefault();
      pick(matches[active].page.id);
    } else if (e.key === 'Escape') {
      setQuery('');
      setListOpen(false);
    }
  };

  // Lighting: hovering a page lights its own lines and the pages at their ends; a search lights what it finds.
  const lit = new Set<string>();
  if (hover)
    for (const e of graph.links)
      if (e.a === hover || e.b === hover) {
        lit.add(e.a);
        lit.add(e.b);
      }
  const found = listOpen && matches.length ? new Set(matches.map((m) => m.page.id)) : null;
  const dimmed = (id: string) => (hover && !lit.has(id)) || (found && !found.has(id));
  const scale = Math.min(1.3, Math.max(0.55, Math.sqrt(view.k)));
  const radius = (id: string) =>
    graph.look.get(id)!.r * (graph.look.get(id)!.tier === 'hub' ? Math.min(1.15, scale) : scale);
  const point = new Map(graph.ids.map((id) => [id, screen(at(id))]));
  // Each dot, a little smaller than drawn, for keeping names off it (a name's halo may just touch a dot's edge).
  const discs = graph.ids.map((id) => {
    const p = point.get(id)!,
      r = radius(id) * 0.8;
    return { id, box: { x0: p.x - r, y0: p.y - r, x1: p.x + r, y1: p.y + r } };
  });

  // Lines: straight out from the middle, gently bowed elsewhere so crossing lines part. Each takes the colour of how the
  // two pages stand (allies, rivals, family) where a connection says so, or else of the kind of page it leads to.
  const lines = graph.links.map((e) => {
    const a = point.get(e.a)!,
      b = point.get(e.b)!,
      dx = b.x - a.x,
      dy = b.y - a.y,
      radial = graph.mode === 'around' && (e.a === graph.focus || e.b === graph.focus),
      bend = radial ? 0 : 0.12 * bendOf(e.a + e.b),
      c = { x: (a.x + b.x) / 2 - dy * bend, y: (a.y + b.y) / 2 + dx * bend },
      // The end farther out: away from the middle page, or the less connected page in the whole campaign.
      far =
        graph.mode === 'around'
          ? e.a === graph.focus
            ? e.b
            : e.b === graph.focus || graph.look.get(e.b)?.tier === 'far'
              ? e.b === graph.focus
                ? e.a
                : e.b
              : e.a
          : (graph.degree.get(e.a) || 0) < (graph.degree.get(e.b) || 0)
            ? e.a
            : e.b;
    const touches = (id: string) => !!id && (e.a === id || e.b === id);
    return {
      e,
      d: `M${a.x.toFixed(1)},${a.y.toFixed(1)} Q${c.x.toFixed(1)},${c.y.toFixed(1)} ${b.x.toFixed(1)},${b.y.toFixed(1)}`,
      mid: { x: 0.25 * a.x + 0.5 * c.x + 0.25 * b.x, y: 0.25 * a.y + 0.5 * c.y + 0.25 * b.y },
      tone: toneOf(e.label),
      group: groupOf(byId.get(far)?.kind),
      state: hover
        ? touches(hover)
          ? ' lit'
          : ' dim'
        : found
          ? found.has(e.a) && found.has(e.b)
            ? ''
            : ' dim'
          : touches(centre)
            ? ' near'
            : '',
    };
  });
  const toned = lines.some((l) => l.tone !== 'tie');

  // Names: the page in the middle, the one under the pointer and its neighbours first, then the biggest. Each tries a few
  // spots round its page (around a page, the side facing away from the middle first) and takes the first that clears the
  // names already placed and, around a page, every other dot; names never sit on top of each other. In the whole
  // campaign a name may cross a dot (its halo keeps it readable), or the busiest part of the web would go unnamed.
  const hubPoint = graph.mode === 'around' ? point.get(graph.focus) : undefined;
  const placed: Box[] = [];
  const order = [...graph.ids].sort((a, b) => {
    const rank = (id: string) =>
      id === hover
        ? 0
        : id === graph.focus || id === centre
          ? 1
          : lit.has(id) || found?.has(id)
            ? 2
            : 3;
    return (
      rank(a) - rank(b) ||
      radius(b) - radius(a) ||
      (graph.degree.get(b) || 0) - (graph.degree.get(a) || 0)
    );
  });
  const labels: {
    id: string;
    x: number;
    y: number;
    anchor: 'start' | 'middle' | 'end';
    lines: string[];
    look: Look;
    size: number;
    lh: number;
    sub: string;
  }[] = [];
  // Zoomed well out, names shrink a little so more of them fit.
  const textScale = Math.min(1, Math.max(0.88, Math.sqrt(scale))),
    canvas = size;
  for (const id of order) {
    const look = graph.look.get(id)!,
      must =
        id === hover ||
        id === graph.focus ||
        (graph.mode === 'world' && id === centre) ||
        !!found?.has(id) ||
        (!!hover && lit.has(id));
    if (!must && graph.mode === 'world' && !graph.labeled.has(id) && view.k < 1.15) continue;
    const p = point.get(id)!,
      r = radius(id),
      text = wrap(nameOf(id), look.max),
      hub = look.tier === 'hub',
      size = hub ? look.size : look.size * textScale,
      lh = hub ? look.lh : look.lh * textScale,
      sub = hub
        ? focus.kind + ' · ' + graph.total + (graph.total === 1 ? ' connection' : ' connections')
        : '',
      w = Math.max(...text.map((l) => textWidth(l, size)), hub ? textWidth(sub, 11) : 0) + 6,
      h = text.length * lh + (hub ? 16 : 0);
    const below = { x0: p.x - w / 2, x1: p.x + w / 2, y0: p.y + r + 4, y1: p.y + r + 4 + h },
      above = { x0: p.x - w / 2, x1: p.x + w / 2, y0: p.y - r - 4 - h, y1: p.y - r - 4 },
      right = { x0: p.x + r + 5, x1: p.x + r + 5 + w, y0: p.y - h / 2, y1: p.y + h / 2 },
      left = { x0: p.x - r - 5 - w, x1: p.x - r - 5, y0: p.y - h / 2, y1: p.y + h / 2 };
    let spots = [below, right, left, above];
    if (hub) spots = [below];
    else if (hubPoint) {
      const dx = p.x - hubPoint.x,
        dy = p.y - hubPoint.y;
      spots =
        Math.abs(dx) > Math.abs(dy) * 1.4
          ? dx > 0
            ? [right, below, above, left]
            : [left, below, above, right]
          : dy > 0
            ? [below, right, left, above]
            : [above, right, left, below];
    }
    const clear = (b: Box) =>
      b.x0 >= 2 &&
      b.x1 <= canvas.w - 2 &&
      b.y1 <= canvas.h - 2 &&
      !placed.some((o) => overlaps(o, b)) &&
      (graph.mode === 'world' || !discs.some((d) => d.id !== id && overlaps(d.box, b)));
    const spot = spots.find(clear) ?? (must ? spots[0] : undefined);
    if (!spot) continue;
    placed.push(spot);
    const anchor = spot === right ? 'start' : spot === left ? 'end' : 'middle';
    labels.push({
      id,
      x: anchor === 'start' ? spot.x0 + 3 : anchor === 'end' ? spot.x1 - 3 : p.x,
      y: spot.y0 + size * 0.9,
      anchor,
      lines: text,
      look,
      size,
      lh,
      sub,
    });
  }
  // What a connection says, in a tag on its line: those of the page in the middle and of the page under the pointer.
  const tags: {
    key: string;
    x: number;
    y: number;
    w: number;
    text: string;
    full: string;
    tone: string;
    state: string;
  }[] = [];
  for (const l of [...lines].sort((a, b) => weight(b.e) - weight(a.e))) {
    const { e, mid } = l;
    if (!e.label || !(hover ? e.a === hover || e.b === hover : e.a === centre || e.b === centre))
      continue;
    const text = short(e.label, 28),
      w = textWidth(text, 11) + 16,
      box = { x0: mid.x - w / 2, x1: mid.x + w / 2, y0: mid.y - 10, y1: mid.y + 10 };
    if (placed.some((b) => overlaps(b, box)) || discs.some((d) => overlaps(d.box, box))) continue;
    placed.push(box);
    tags.push({
      key: e.a + '|' + e.b,
      x: mid.x,
      y: mid.y,
      w,
      text,
      full: e.label,
      tone: l.tone,
      state: l.state,
    });
  }

  // The page in the middle and its connections, for the panel beside the web (every one, strongest first).
  const near = allEdges
    .filter(
      (e) =>
        (e.a === focus.id || e.b === focus.id) &&
        (e.set || (mentions && e.mentions > 0)) &&
        shows(otherEnd(e, focus.id), focus.id),
    )
    .sort((x, y) => weight(y) - weight(x))
    .map((edge) => ({ page: byId.get(otherEnd(edge, focus.id))!, edge }));
  // Each chip counts, shown or not (so a hidden kind still says what it holds): around a page, that page's own
  // connections of the kind; in the whole campaign, the connected pages of the kind.
  const inWeb = new Map<string, Group>(),
    known = (id: string) => {
      const p = byId.get(id);
      return !!p && (!players || p.visibility === 'Party knows');
    };
  if (graph.mode === 'world')
    for (const e of allEdges)
      if ((e.set || (mentions && e.mentions > 0)) && known(e.a) && known(e.b))
        for (const id of [e.a, e.b]) inWeb.set(id, groupOf(byId.get(id)!.kind));
  const countOf = (g: Group) =>
    graph.mode === 'world'
      ? [...inWeb.values()].filter((x) => x === g).length
      : allEdges.filter(
          (e) =>
            (e.a === focus.id || e.b === focus.id) &&
            (e.set || (mentions && e.mentions > 0)) &&
            groupOf(byId.get(otherEnd(e, focus.id))?.kind) === g,
        ).length;
  const focusGroup = groupOf(focus.kind),
    preview = plainPreview(focus.body || '', 320),
    ring1Count = graph.ids.filter((id) => graph.look.get(id)!.tier === 'near').length;
  const nodeOrder = [...graph.ids].sort((a, b) => radius(a) - radius(b));
  const emptyNote =
    graph.mode === 'around'
      ? graph.ids.length > 1
        ? ''
        : hidden.length || players
          ? 'Nothing of the kinds shown connects to this page.'
          : 'Nothing connects to this page yet. Choose related pages in the wiki editor, or name it in another page’s text.'
      : graph.ids.length
        ? ''
        : players
          ? 'The party doesn’t know any connected pages yet. Mark pages Party knows in the wiki editor.'
          : 'No connections yet. Choose related pages in the wiki editor, or name pages in each other’s text.';

  return (
    <section className="paper relationship-web">
      <div className="web-head">
        <div>
          <h3>
            <Network size={17} /> Relationship web
          </h3>
          <p className="muted">
            How your wiki pages connect. Click a page to follow it, drag to look around, scroll to
            zoom.
          </p>
        </div>
        <div className="web-search">
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            role="combobox"
            aria-label="Find a page in the web"
            aria-expanded={listOpen && matches.length > 0}
            aria-controls={uid + 'list'}
            aria-autocomplete="list"
            aria-activedescendant={listOpen && matches[active] ? uid + 'opt' + active : undefined}
            placeholder="Find a page…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setListOpen(true);
              setActive(0);
            }}
            onFocus={() => setListOpen(true)}
            onBlur={() => setListOpen(false)}
            onKeyDown={searchKey}
          />
          {listOpen && matches.length > 0 && (
            <ul role="listbox" id={uid + 'list'} aria-label="Pages found">
              {matches.map(({ page, name }, i) => (
                <li
                  key={page.id}
                  id={uid + 'opt' + i}
                  role="option"
                  aria-selected={i === active}
                  className={'k-' + groupOf(page.kind)}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    pick(page.id);
                  }}
                  onPointerEnter={() => setActive(i)}
                >
                  <GroupIcon group={groupOf(page.kind)} size={14} />
                  <span>{name}</span>
                  <small>{page.kind}</small>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <div className="web-filters" role="group" aria-label="Show these kinds of page">
        {groups.map(({ id, label, Icon }) => {
          const on = !hidden.includes(id);
          return (
            <button
              key={id}
              className={'web-chip k-' + id + (on ? ' on' : '')}
              aria-pressed={on}
              onClick={() => setHidden(on ? [...hidden, id] : hidden.filter((g) => g !== id))}
            >
              <Icon size={13} />
              {label}
              <span className="count">{countOf(id)}</span>
            </button>
          );
        })}
        <button
          className={'web-chip k-named' + (mentions ? ' on' : '')}
          aria-pressed={mentions}
          onClick={() => setMentions(!mentions)}
        >
          <svg viewBox="0 0 18 4" aria-hidden="true">
            <line x1="1" y1="2" x2="17" y2="2" />
          </svg>
          Named in the text
        </button>
        <button
          className={'web-chip k-players' + (players ? ' on' : '')}
          aria-pressed={players}
          onClick={() => setPlayers(!players)}
          title="Only the pages the party knows"
        >
          <Eye size={13} />
          Players’ view
        </button>
      </div>
      <div className="web-body">
        <div className={'web-canvas' + (panning ? ' panning' : '')} ref={canvasRef}>
          <svg
            ref={svgRef}
            className={'web-map ' + graph.mode}
            width={size.w}
            height={size.h}
            role="group"
            aria-label={
              graph.mode === 'around'
                ? 'Connections around ' + pageName(focus)
                : 'Every connection in the campaign'
            }
            onPointerDown={pointerDown}
            onPointerMove={pointerMove}
            onPointerUp={pointerUp}
            onPointerCancel={pointerUp}
            onPointerLeave={() => !gesture.current && setHover('')}
            onDoubleClick={(e) => {
              const id = (e.target as Element).closest('[data-id]')?.getAttribute('data-id');
              if (id && mode === 'world') setMode('around');
            }}
            onKeyDown={canvasKey}
          >
            <defs>
              <pattern
                id={uid + 'dots'}
                width="28"
                height="28"
                patternUnits="userSpaceOnUse"
                patternTransform={`translate(${view.x.toFixed(1)} ${view.y.toFixed(1)}) scale(${view.k.toFixed(3)})`}
              >
                <circle className="grain" cx="14" cy="14" r="1.2" />
              </pattern>
              <radialGradient id={uid + 'glow'}>
                <stop offset="0" className="glow-in" />
                <stop offset="1" className="glow-out" />
              </radialGradient>
            </defs>
            <rect className="ground" width={size.w} height={size.h} fill={`url(#${uid}dots)`} />
            {hubPoint && (
              <ellipse
                cx={hubPoint.x}
                cy={hubPoint.y}
                rx={Math.max(160, 560 * view.k)}
                ry={Math.max(110, 380 * view.k)}
                fill={`url(#${uid}glow)`}
              />
            )}
            <g className="edges">
              {lines.map(({ e, d, tone, group, state }) => (
                <path
                  key={e.a + '|' + e.b}
                  className={
                    'edge k-' +
                    group +
                    ' tone-' +
                    tone +
                    (e.set ? ' set' : ' named') +
                    (e.label ? ' labeled' : '') +
                    (graph.cross.has(e) ? ' cross' : '') +
                    state
                  }
                  d={d}
                />
              ))}
            </g>
            <g className="tags" aria-hidden="true">
              {tags.map((t) => (
                <g key={t.key} className={'web-tag tone-' + t.tone + t.state}>
                  <title>{t.full}</title>
                  <rect x={t.x - t.w / 2} y={t.y - 10} width={t.w} height={20} rx={10} />
                  <text x={t.x} y={t.y + 4} textAnchor="middle">
                    {t.text}
                  </text>
                </g>
              ))}
            </g>
            <g className="nodes">
              {nodeOrder.map((id) => {
                const page = byId.get(id)!,
                  g = groupOf(page.kind),
                  look = graph.look.get(id)!,
                  p = point.get(id)!,
                  r = radius(id),
                  hub = look.tier === 'hub',
                  chosen = graph.mode === 'world' && id === centre,
                  // Only the bigger pages carry their kind's icon; in the whole campaign only the best connected.
                  icon = r >= (look.tier === 'world' ? 11 : 9.5);
                return (
                  <g
                    key={id}
                    data-id={id}
                    className={
                      'web-node t-' +
                      look.tier +
                      ' k-' +
                      g +
                      (hub ? ' hub' : '') +
                      (icon ? '' : ' small') +
                      (chosen ? ' chosen' : '') +
                      (id === hover ? ' hot' : '') +
                      (dimmed(id) ? ' dim' : '')
                    }
                    transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`}
                    {...(hub
                      ? {}
                      : {
                          role: 'button',
                          tabIndex: 0,
                          'aria-label': (mode === 'around' ? 'Move to ' : 'Choose ') + nameOf(id),
                          onFocus: () => setHover(id),
                          onBlur: () => setHover(''),
                        })}
                  >
                    <title>
                      {nameOf(id) +
                        ' · ' +
                        page.kind +
                        (page.visibility === 'Party knows' ? ' · the party knows' : '')}
                    </title>
                    {hub && <circle className="halo" r={r + 16} />}
                    {chosen && <circle className="ring" r={r + 7} />}
                    <circle className="hit" r={Math.max(r, 12)} />
                    {page.visibility === 'Party knows' && <circle className="known" r={r + 4} />}
                    <circle className="dot" r={r} />
                    {icon && (
                      <GroupIcon
                        group={g}
                        className="glyph"
                        x={-r * 0.5}
                        y={-r * 0.5}
                        width={r}
                        height={r}
                        strokeWidth={hub ? 1.8 : 2.2}
                      />
                    )}
                  </g>
                );
              })}
            </g>
            <g className="labels">
              {labels.map(({ id, x, y, anchor, lines: text, look, size, lh, sub }) => (
                <text
                  key={id}
                  data-id={id}
                  className={
                    'web-label t-' +
                    look.tier +
                    (id === hover ? ' hot' : '') +
                    (dimmed(id) ? ' dim' : '')
                  }
                  x={x}
                  y={y}
                  textAnchor={anchor}
                  style={{ fontSize: size }}
                >
                  {text.map((line, i) => (
                    <tspan key={i} x={x} dy={i ? lh : 0}>
                      {line}
                    </tspan>
                  ))}
                  {sub && (
                    <tspan className="sub" x={x} dy={17}>
                      {sub}
                    </tspan>
                  )}
                </text>
              ))}
            </g>
          </svg>
          <div className="web-modes" role="group" aria-label="What the web shows">
            <button
              className={mode === 'around' ? 'on' : ''}
              aria-pressed={mode === 'around'}
              onClick={() => setMode('around')}
            >
              <Crosshair size={14} /> Around a page
            </button>
            <button
              className={mode === 'world' ? 'on' : ''}
              aria-pressed={mode === 'world'}
              onClick={() => setMode('world')}
            >
              <Network size={14} /> Whole campaign
            </button>
          </div>
          <p className="web-count" aria-live="polite">
            {graph.mode === 'around'
              ? graph.total > ring1Count
                ? `Showing the ${ring1Count} strongest of ${graph.total} connections`
                : ''
              : `${graph.ids.length} pages · ${graph.total} connections`}
          </p>
          {emptyNote && <p className="web-empty">{emptyNote}</p>}
          <div className="web-zoom" role="group" aria-label="Zoom">
            <button
              aria-label="Zoom out"
              title="Zoom out"
              onClick={() => zoomBy(size.w / 2, size.h / 2, 0.8)}
            >
              <Minus size={15} />
            </button>
            <span>{Math.round(view.k * 100)}%</span>
            <button
              aria-label="Zoom in"
              title="Zoom in"
              onClick={() => zoomBy(size.w / 2, size.h / 2, 1.25)}
            >
              <Plus size={15} />
            </button>
            <button
              aria-label="Fit the web to the window"
              title="Fit the web to the window"
              onClick={() => glide(null)}
            >
              <Maximize2 size={14} />
            </button>
          </div>
          <div className="web-legend" aria-hidden="true">
            <span>
              <svg viewBox="0 0 22 6">
                <line x1="1" y1="3" x2="21" y2="3" className="solid" />
              </svg>
              Related
            </span>
            <span>
              <svg viewBox="0 0 22 6">
                <line x1="1" y1="3" x2="21" y2="3" className="dotted" />
              </svg>
              Named in the text
            </span>
            {toned && (
              <>
                <span className="tone-ally">
                  <i /> Allies
                </span>
                <span className="tone-foe">
                  <i /> Rivals
                </span>
                <span className="tone-kin">
                  <i /> Family
                </span>
              </>
            )}
            <span>
              <svg viewBox="0 0 14 14">
                <circle cx="7" cy="7" r="5.5" className="known" />
              </svg>
              Party knows
            </span>
          </div>
        </div>
        <aside className="web-side" aria-label="The page in the middle">
          {trail.length > 0 && (
            <nav className="web-trail" aria-label="Pages you came through">
              <button className="button" onClick={back}>
                <ArrowLeft size={14} /> Back
              </button>
              <ol>
                {trail.slice(-2).map((id) => (
                  <li key={id}>
                    <button className="text-button" onClick={() => move(id)}>
                      {short(nameOf(id), 20)}
                    </button>
                  </li>
                ))}
                <li aria-current="page">{short(pageName(focus), 20)}</li>
              </ol>
            </nav>
          )}
          <article className={'web-focus k-' + focusGroup}>
            <span className="web-kind">
              <GroupIcon group={focusGroup} size={13} /> {focus.kind}
              <span className="web-status">
                {focus.status} · {focus.visibility}
              </span>
            </span>
            <h4>{pageName(focus)}</h4>
            {preview && <p>{preview}</p>}
            <div className="web-focus-actions">
              {onOpenPage && (
                <button
                  className="button"
                  onClick={() =>
                    onOpenPage({
                      id: focus.id,
                      kind: 'Wiki',
                      title: focus.title,
                      body: '',
                      status: focus.status,
                      date: '',
                      pageKind: focus.kind,
                      score: 0,
                    })
                  }
                >
                  <PenLine size={14} /> Open in the wiki editor
                </button>
              )}
              {mode === 'world' && (
                <button className="button" onClick={() => setMode('around')}>
                  <Crosshair size={14} /> Show what’s around it
                </button>
              )}
            </div>
          </article>
          <div className="web-links">
            {groups.map(({ id, label, Icon }) => {
              const here = near.filter((n) => groupOf(n.page.kind) === id);
              if (!here.length) return null;
              return (
                <section key={id} className={'k-' + id}>
                  <h5>
                    <Icon size={13} /> {label} <span className="count">{here.length}</span>
                  </h5>
                  <ul>
                    {here.map(({ page, edge }) => (
                      <li key={page.id}>
                        <button
                          className={'web-link tone-' + toneOf(edge.label)}
                          onClick={() => choose(page.id)}
                          onMouseEnter={() => setHover(page.id)}
                          onMouseLeave={() => setHover('')}
                        >
                          <span className="name">{pageName(page)}</span>
                          <small>
                            {edge.label || (edge.set ? 'Related page' : 'Named in the text')}
                          </small>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
            {!near.length && (
              <p className="muted">
                {hidden.length || players
                  ? 'Nothing of the kinds shown connects to this page. Turn a kind back on above.'
                  : 'Nothing connects to this page yet. Choose related pages in the wiki editor, or name it in another page’s text.'}
              </p>
            )}
          </div>
        </aside>
      </div>
    </section>
  );
}
