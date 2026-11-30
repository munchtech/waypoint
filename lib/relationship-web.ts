import type { WikiPage } from './memory';
import { splitMentions, type mentionIndex } from './wiki-mentions';

// The relationship web: every connection between wiki pages, and the part of it around one page.
// A connection is a related page set in the editor (with how they connect, if written) or a page named in another's text.
type Index = ReturnType<typeof mentionIndex>;
export type WebEdge = { a: string; b: string; set: boolean; mentions: number; label: string };

export function webEdges(pages: WikiPage[], index: Index): WebEdge[] {
  const ids = new Set(pages.map((p) => p.id)),
    edges = new Map<string, WebEdge>();
  const edge = (x: string, y: string) => {
    const [a, b] = x < y ? [x, y] : [y, x],
      key = a + '\n' + b;
    let e = edges.get(key);
    if (!e) edges.set(key, (e = { a, b, set: false, mentions: 0, label: '' }));
    return e;
  };
  for (const p of pages) {
    for (const id of p.related || []) {
      if (id === p.id || !ids.has(id)) continue;
      const e = edge(p.id, id),
        label = (p.relations?.[id] || '').trim();
      e.set = true;
      if (label && !e.label) e.label = label;
    }
    const named = new Set<string>();
    for (const part of splitMentions(p.body, index, new Set(), true))
      if (part.pageId && part.pageId !== p.id && ids.has(part.pageId)) named.add(part.pageId);
    for (const id of named) edge(p.id, id).mentions++;
  }
  return [...edges.values()];
}

export const otherEnd = (e: WebEdge, id: string) => (e.a === id ? e.b : e.a);
const weight = (e: WebEdge) => (e.set ? 100 : 0) + (e.label ? 50 : 0) + e.mentions;

// The pages around `focus`: its own connections (ring 1, strongest first) and a few of theirs (ring 2), with the line
// that joins each one to the web (only those, so a busy page stays readable). `mentions: false` keeps only the related pages set in the editor.
export function neighborhood(
  edges: WebEdge[],
  focus: string,
  { mentions = true, near = 12, far = 18, perPage = 3 } = {},
) {
  const used = edges.filter((e) => e.set || (mentions && e.mentions > 0)),
    links = new Map<string, WebEdge[]>();
  for (const e of used) for (const id of [e.a, e.b]) links.set(id, [...(links.get(id) || []), e]);
  const around = (id: string) => [...(links.get(id) || [])].sort((x, y) => weight(y) - weight(x));
  const all = around(focus),
    lines = all.slice(0, near),
    ring1 = lines.map((e) => otherEnd(e, focus)),
    shown = new Set([focus, ...ring1]),
    ring2: { id: string; parent: string }[] = [];
  // Ring 2 is dealt out a page at a time, one to each ring-1 page in turn, so the outer ring fills evenly all the way round.
  const queues = ring1.map((parent) => ({ parent, next: around(parent) }));
  for (let round = 0; round < perPage; round++)
    for (const { parent, next } of queues) {
      if (ring2.length === far) break;
      for (let e = next.shift(); e; e = next.shift()) {
        const id = otherEnd(e, parent);
        if (shown.has(id)) continue;
        shown.add(id);
        ring2.push({ id, parent });
        lines.push(e);
        break;
      }
    }
  return {
    ring1,
    ring2,
    links: lines,
    total: all.length,
  };
}

// How a written connection reads: rivals and enemies, family, allies and friends, or anything else. The web colours each
// line by it. Hostile words win over the rest ("her brother, now her enemy" is a rival).
export type Tone = 'foe' | 'kin' | 'ally' | 'tie';
const toneWords: [Tone, RegExp][] = [
  [
    'foe',
    /\b(enem(y|ies)|rivals?|riva?lry|hates?|hated|hunts?|hunted|hunting|feuds?|feuding|betray\w*|traitor|murder\w*|kill\w*|nemesis|grudge|vendetta|blackmail\w*|at war|war with|plots? against|against|opposes?|opposed|captor|threaten\w*|wants? \w+ dead|stole|robbed|cursed|exiled|spies on|spying on)\b/i,
  ],
  [
    'kin',
    /\b(sisters?|brothers?|siblings?|mother|father|mum|mom|dad|parents?|sons?|daughters?|child(ren)?|cousins?|uncle|aunt|niece|nephew|grand\w+|wife|husband|spouse|married|widow(er)?|twins?|kin|kinsman|kinswoman|family|heir|ancestor|descendant|betrothed|fianc[ée]e?)\b/i,
  ],
  [
    'ally',
    /\b(all(y|ies|ied)|friends?|friendly|loves?|lover|protects?|protector|guards?|serves?|servant|loyal|mentor|student|apprentice|patron|employer|employs?|works? (for|with)|members?|trusts?|partners?|sworn|followers?|agent|helps?|aids?|sponsors?|supports?|shelters?|hires?|hired)\b/i,
  ],
];
export const toneOf = (label: string): Tone =>
  (label && toneWords.find(([, words]) => words.test(label))?.[0]) || 'tie';

// Laying the web out. Every page is a body: a point with the box it and its name take up (centred `dy` below the point).
// Pages push each other apart, connected pages pull together, ringed pages keep to their ring round the middle, and no two
// boxes overlap. The same pages always land in the same places, so the web does not jump about between visits.
export type Body = {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  dy: number;
  fixed?: boolean;
  ring?: number;
};
export type Spring = { a: number; b: number; length: number; strength: number };

export function settle(
  bodies: Body[],
  springs: Spring[],
  { iterations = 260, repel = 420, gravity = 0.02, radial = 0, squash = 0.62, gap = 6 } = {},
) {
  const n = bodies.length,
    vx = new Float64Array(n),
    vy = new Float64Array(n),
    mass = bodies.map((b) => Math.max(1, Math.sqrt(b.w * b.h) / 36));
  for (let it = 0; it < iterations; it++) {
    const alpha = 1 - it / iterations;
    // Pushing apart. Distances count heights more than widths (`squash`), so the web spreads wide like the window.
    for (let i = 0; i < n; i++) {
      const p = bodies[i];
      for (let j = i + 1; j < n; j++) {
        const q = bodies[j];
        let dx = q.x - p.x,
          dy = (q.y - p.y) / squash,
          d2 = dx * dx + dy * dy;
        if (d2 > 810000) continue;
        if (d2 < 1) {
          dx = ((j - i) % 7) + 0.5;
          dy = ((i + j) % 5) - 2;
          d2 = dx * dx + dy * dy;
        }
        const f = (repel * alpha * mass[i] * mass[j]) / d2;
        vx[i] -= (dx * f) / mass[i];
        vy[i] -= (dy * f) / mass[i];
        vx[j] += (dx * f) / mass[j];
        vy[j] += (dy * f) / mass[j];
      }
    }
    // Pulling connected pages together.
    for (const s of springs) {
      const p = bodies[s.a],
        q = bodies[s.b],
        dx = q.x - p.x,
        dy = q.y - p.y,
        d = Math.sqrt(dx * dx + dy * dy) || 1,
        l = ((d - s.length) / d) * s.strength * alpha * 0.5;
      vx[s.a] += dx * l;
      vy[s.a] += dy * l;
      vx[s.b] -= dx * l;
      vy[s.b] -= dy * l;
    }
    for (let i = 0; i < n; i++) {
      const b = bodies[i];
      if (b.fixed) {
        vx[i] = vy[i] = 0;
        continue;
      }
      vx[i] -= b.x * gravity * alpha;
      vy[i] -= (b.y * gravity * alpha) / squash;
      if (b.ring) {
        const e = Math.sqrt(b.x * b.x + (b.y / squash) ** 2) || 1,
          k = ((b.ring - e) / e) * radial;
        vx[i] += b.x * k;
        vy[i] += b.y * k;
      }
      b.x += vx[i];
      b.y += vy[i];
      vx[i] *= 0.6;
      vy[i] *= 0.6;
    }
    separate(bodies, gap, it < iterations - 20 ? 0.6 : 1);
  }
  separate(bodies, gap, 1);
  separate(bodies, gap, 1);
}

// Pushes overlapping boxes apart, each pair the shorter way out (sideways when it is close, as the web is wide).
function separate(bodies: Body[], gap: number, strength: number) {
  const order = [...bodies].sort((p, q) => p.x - p.w / 2 - (q.x - q.w / 2));
  for (let s = 0; s < order.length; s++) {
    const p = order[s];
    for (let t = s + 1; t < order.length; t++) {
      const q = order[t];
      if (q.x - q.w / 2 >= p.x + p.w / 2 + gap) break;
      const ox = (p.w + q.w) / 2 + gap - Math.abs(q.x - p.x),
        oy = (p.h + q.h) / 2 + gap - Math.abs(q.y + q.dy - (p.y + p.dy));
      if (ox <= 0 || oy <= 0) continue;
      const [sp, sq] = p.fixed ? [0, 1] : q.fixed ? [1, 0] : [0.5, 0.5];
      if (ox < oy * 1.6) {
        const dir = q.x > p.x || (q.x === p.x && q.id > p.id) ? 1 : -1;
        p.x -= dir * ox * sp * strength;
        q.x += dir * ox * sq * strength;
      } else {
        const dir = q.y + q.dy > p.y + p.dy || (q.y + q.dy === p.y + p.dy && q.id > p.id) ? 1 : -1;
        p.y -= dir * oy * sp * strength;
        q.y += dir * oy * sq * strength;
      }
    }
  }
}

// The area the bodies and their names cover.
export function bounds(bodies: Body[]) {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const b of bodies) {
    x0 = Math.min(x0, b.x - b.w / 2);
    x1 = Math.max(x1, b.x + b.w / 2);
    y0 = Math.min(y0, b.y + b.dy - b.h / 2);
    y1 = Math.max(y1, b.y + b.dy + b.h / 2);
  }
  return bodies.length ? { x0, y0, x1, y1 } : { x0: -100, y0: -100, x1: 100, y1: 100 };
}
