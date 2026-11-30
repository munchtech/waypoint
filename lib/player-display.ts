import { z } from 'zod';
import MarkdownIt from 'markdown-it';
import {
  FOG_LIMIT,
  MAP_IMAGE_MAX,
  PIN_LIMIT,
  gridTile,
  mapImage,
  pinColors,
  pinKinds,
} from './maps';
const fraction = z.number().min(0).max(1);
// A map (lib/maps playerMap) adds its image, the pins the DM chose to show, and its party marker, grid and fog of war.
const displaySchema = z
  .object({
    title: z.string().max(200),
    body: z.string().max(30000),
    image: z.string().max(MAP_IMAGE_MAX).regex(mapImage).optional(),
    width: z.number().int().positive().max(100000).optional(),
    height: z.number().int().positive().max(100000).optional(),
    pins: z
      .array(
        z
          .object({
            x: fraction,
            y: fraction,
            label: z.string().max(120),
            kind: z.enum(pinKinds).optional(),
          })
          .strict(),
      )
      .max(PIN_LIMIT)
      .optional(),
    party: z.object({ x: fraction, y: fraction }).strict().optional(),
    grid: z
      .object({ type: z.enum(['square', 'hex']), size: z.number().min(0.004).max(0.25) })
      .strict()
      .optional(),
    fog: z
      .array(
        z
          .object({
            x: fraction,
            y: fraction,
            r: z.number().positive().max(1),
            hide: z.literal(true).optional(),
          })
          .strict(),
      )
      .max(FOG_LIMIT)
      .optional(),
  })
  .strict();
type Display = z.infer<typeof displaySchema>;
const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
// Players see formatted words only: raw HTML stays escaped, links show as plain text, and images show their alt text.
const markdown = new MarkdownIt({ html: false, linkify: false, breaks: true });
markdown.renderer.rules.link_open = () => '';
markdown.renderer.rules.link_close = () => '';
markdown.renderer.rules.image = (tokens, index) => escape(tokens[index].content);
const pct = (v: number) => (v * 100).toFixed(3) + '%';
const px = (v: number) => v.toFixed(1);
// The grid and the fog of war, drawn over the image in its own pixels. Fog covers everything but the circles the DM
// revealed, with soft edges; a circle marked hide covers its place again.
function mapOverlay({ width: w, height: h, grid, fog }: Display) {
  if (!w || !h || (!grid && !fog)) return '';
  let defs = '',
    layers = '';
  if (grid) {
    // A light line under a dark one, so the grid reads on both pale and dark parts of the map.
    const tile = gridTile(grid, w),
      line = ((tile.edges ? 2 : 1) * w) / 1100;
    defs += `<pattern id="grid" width="${tile.w}" height="${tile.h}" patternUnits="userSpaceOnUse"><path d="${tile.d}" fill="none" stroke="#fffaf0" stroke-opacity=".35" stroke-width="${px(line * 2.5)}"/><path d="${tile.d}" fill="none" stroke="#1d1a14" stroke-opacity=".45" stroke-width="${px(line)}"/></pattern>`;
    layers += `<rect width="${w}" height="${h}" fill="url(#grid)"/>`;
  }
  if (fog) {
    const holes = fog
      .map(
        (m) =>
          `<circle cx="${px(m.x * w)}" cy="${px(m.y * h)}" r="${px(m.r * w)}" fill="${m.hide ? '#fff' : '#000'}"/>`,
      )
      .join('');
    defs += `<filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${px(w * 0.006)}"/></filter><mask id="fog" maskUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#fff"/><g filter="url(#soft)">${holes}</g></mask>`;
    layers += `<rect width="${w}" height="${h}" fill="#0e1d19" mask="url(#fog)"/>`;
  }
  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><defs>${defs}</defs>${layers}</svg>`;
}
function mapFigure(data: Display & { image: string }) {
  const pins = (data.pins || [])
    .map(
      (p) =>
        `<span style="left:${pct(p.x)};top:${pct(p.y)}${p.kind ? ';--k:' + pinColors[p.kind] : ''}">${p.label ? '<em>' + escape(p.label) + '</em>' : ''}<b></b></span>`,
    )
    .join('');
  const party = data.party
    ? `<div class="party" style="left:${pct(data.party.x)};top:${pct(data.party.y)}"></div>`
    : '';
  return `<figure><div><img src="${data.image}" alt="">${mapOverlay(data)}${party}${pins}</div></figure>`;
}
const style =
  "body{margin:0;background:#152b25;color:#edf1e4;font:20px/1.8 Georgia,serif}main{max-width:900px;margin:auto;padding:70px 55px}small{font:12px system-ui;letter-spacing:3px;color:#bacb9c}h1{font-weight:normal;font-size:46px;line-height:1.2}article{overflow-wrap:anywhere}article p{margin:0 0 .9em}article h2,article h3{font-weight:normal;color:#f4e7c1;margin:1.2em 0 .4em}article blockquote{margin:0 0 .9em;padding-left:20px;border-left:3px solid #6f8f6a;color:#dbe5c9;font-style:italic}article ul,article ol{margin:0 0 .9em;padding-left:1.4em}article strong{color:#ffffff}article table{border-collapse:collapse;margin:0 0 1em;font-size:.9em}article th,article td{border:1px solid #3f5d52;padding:6px 14px;text-align:left}article th{background:#1d3a32;color:#f4e7c1;font-weight:normal}footer{margin-top:70px;color:#a6b795;font:12px system-ui}main.wide{max-width:1500px;padding:40px 40px}figure{margin:24px 0 0}figure>div{position:relative;border-radius:6px;overflow:hidden;box-shadow:0 10px 40px #0007}figure img{display:block;width:100%;height:auto}figure svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}figure span{position:absolute;transform:translate(-50%,-100%);display:flex;flex-direction:column;align-items:center;pointer-events:none;filter:drop-shadow(0 2px 3px #0009)}figure b{position:relative;width:18px;height:18px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:var(--k,#f4e7c1);border:2px solid #f4e7c1;margin-bottom:7px}figure b::after{content:'';position:absolute;inset:4px;border-radius:50%;background:#f4e7c1}figure em{font:600 15px Georgia,serif;font-style:normal;color:#1d1a14;background:#f4e7c1f2;padding:1px 9px;border-radius:4px;margin-bottom:5px;white-space:nowrap;box-shadow:inset 0 -2px 0 var(--k,#c9b98f)}figure .party{position:absolute;width:20px;height:20px;margin:-10px 0 0 -10px;border-radius:50%;background:#f4e7c1;border:4px solid #b4532a;box-shadow:0 2px 8px #000a}figure .party::after{content:'';position:absolute;inset:-14px;border-radius:50%;border:2px solid #f4e7c1;animation:ring 2.4s ease-out infinite}@keyframes ring{from{transform:scale(.4);opacity:.9}to{transform:scale(1.5);opacity:0}}@media (prefers-reduced-motion:reduce){figure .party::after{animation:none;opacity:.5}}";
export function playerDocument(value: unknown) {
  const data = displaySchema.parse(value);
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'"><title>Waypoint · Player display</title><style>${style}</style></head><body><main${data.image ? ' class="wide"' : ''}><small>WAYPOINT · YOUR SHARED STORY</small><h1>${escape(data.title)}</h1>${data.image ? mapFigure({ ...data, image: data.image }) : ''}<article>${markdown.render(data.body)}</article><footer>Presented by your dungeon master</footer></main></body></html>`;
}
