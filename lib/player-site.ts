import type { appFetch } from './transport';
import type { Campaign } from './campaign';
import { memoryOf, type Memory, type SitePage, type WikiPage } from './memory';
import { plainPreview } from './plain-text';
import { partyKnows } from './campaign-book';
import { holds, stateOf } from './playbook';
import { wikiKinds, type PlayerEntry } from './playbook-schema';
import { nameOf, recapHeading } from './recap';

// The player site is one self-contained site.html the DM uploads: the wiki entries the DM has sent, plus the fixed pages (handouts,
// map) when an installed pack ships them. Nothing reaches it unless the DM pressed "Send to wiki"; the text sent is exactly the text shown.
type SentEntry = NonNullable<Memory['site']>['entries'][number];
export type WikiDraft = Pick<SentEntry, 'id' | 'title' | 'kind' | 'body'>;

const esc = (t: string) =>
  t.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
const inline = (t: string) =>
  esc(t)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>');
// Plain paragraphs, **bold**, *italic* and "- " lists: all a wiki entry needs, and everything is escaped first.
function markdown(md: string) {
  return md
    .trim()
    .split(/\n\s*\n/)
    .map((block) => {
      const lines = block
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      return lines.every((l) => /^[-*] /.test(l))
        ? '<ul>' + lines.map((l) => '<li>' + inline(l.slice(2)) + '</li>').join('') + '</ul>'
        : '<p>' + lines.map(inline).join('<br>') + '</p>';
    })
    .join('\n');
}

// A recap: paragraphs and lists as above, where the line a list hangs from ("You got") is its heading.
const story = (text: string) =>
  text
    .replace(/^(?![-*] )(.+)\n(?=[-*] )/gm, '#$1\n\n')
    .split(/\n\s*\n/)
    .map((block) =>
      block.startsWith('#') ? '<h4>' + inline(block.slice(1).trim()) + '</h4>' : markdown(block),
    )
    .join('\n');

// Hover definitions: the first use of each glossary term in an entry gets a short, player-safe definition, and a link to its own
// wiki entry once that entry is public. Only text between tags is touched, and an entry never defines its own subject.
type Glossary = NonNullable<NonNullable<NonNullable<Memory['playbook']>['site']>['glossary']>;
function withTerms(html: string, glossary: Glossary, entryId: string, publicIds: Set<string>) {
  const words = glossary
    .flatMap((g) => (g.entry === entryId ? [] : g.match.map((m) => ({ m, g }))))
    .sort((a, b) => b.m.length - a.m.length);
  if (!words.length) return html;
  const used = new Set<string>(),
    re = new RegExp(
      '(?<![\\w-])(' +
        words.map((w) => w.m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') +
        ')(?![\\w-])',
      'g',
    );
  return html
    .split(/(<[^>]+>)/)
    .map((part) =>
      part.startsWith('<')
        ? part
        : part.replace(re, (word) => {
            const hit = words.find((w) => w.m === word)!;
            if (used.has(hit.g.term)) return word;
            used.add(hit.g.term);
            const more =
              hit.g.entry && publicIds.has(hit.g.entry)
                ? `<a href="#${esc(hit.g.entry)}">More about ${esc(hit.g.term)}</a>`
                : '';
            return `<span class="term" tabindex="0">${word}<span class="tip" role="tooltip">${esc(hit.g.text)}${more}</span></span>`;
          }),
    )
    .join('');
}
export const sentEntries = (c: Campaign) => memoryOf(c).site?.entries || [];
// A DM wiki page's kind, as the player wiki files it.
const wikiKindOf = (k: string): WikiDraft['kind'] =>
  k === 'NPC' || k === 'Character'
    ? 'Person'
    : k === 'Location'
      ? 'Place'
      : k === 'Faction'
        ? 'Group'
        : k === 'Item'
          ? 'Thing'
          : 'Lore';
// A DM wiki page as a player wiki draft. The id keeps the page's own, so the same page is never listed twice.
export const pageDraft = (p: Pick<WikiPage, 'id' | 'title' | 'kind' | 'body'>): WikiDraft => ({
  id: 'dm-' + p.id,
  title: p.title,
  kind: wikiKindOf(p.kind),
  body: p.body,
});
// A campaign without prepared player entries offers its own wiki: pages the party knows that are not on the site yet.
export function knownUnsent(c: Campaign) {
  const sent = new Set(sentEntries(c).map((e) => e.id));
  return memoryOf(c).pages.filter((p) => partyKnows(p) && p.body.trim() && !sent.has('dm-' + p.id));
}
export function sendEntry(c: Campaign, draft: WikiDraft, sessionId: string): Campaign {
  const m = memoryOf(c),
    entry: SentEntry = {
      ...draft,
      title: draft.title.trim().slice(0, 200),
      body: draft.body.trim().slice(0, 6000),
      sentAt: new Date().toISOString(),
      sessionId,
    };
  return {
    ...c,
    memory: {
      ...m,
      site: {
        ...m.site,
        entries: [entry, ...sentEntries(c).filter((e) => e.id !== draft.id)].slice(0, 600),
      },
    },
  };
}
export function takeDown(c: Campaign, id: string): Campaign {
  const m = memoryOf(c);
  return {
    ...c,
    memory: { ...m, site: { ...m.site, entries: sentEntries(c).filter((e) => e.id !== id) } },
  };
}
// The story so far: the recap of a night, as the players will read it. Sent again, it takes the place of the one before;
// the last session comes first.
export function sentRecaps(c: Campaign) {
  const at = new Map(c.sessions.map((s, i) => [s.id, i]));
  return [...(memoryOf(c).site?.recaps || [])].sort(
    (a, b) => (at.get(b.sessionId) ?? -1) - (at.get(a.sessionId) ?? -1),
  );
}
// A recap as the site has it, under its own heading or its session's name.
export function asRecap(c: Campaign, sessionId: string, text: string) {
  const said = text.trim(),
    title = recapHeading(c, sessionId, said);
  return {
    title: (title || nameOf(c, sessionId)).slice(0, 200),
    body: (title ? said.slice(said.indexOf('\n')) : said).trim().slice(0, 6000),
  };
}
export function sendRecap(c: Campaign, sessionId: string, text: string): Campaign {
  const m = memoryOf(c),
    recap = { sessionId, ...asRecap(c, sessionId, text), sentAt: new Date().toISOString() };
  return {
    ...c,
    memory: {
      ...m,
      site: {
        ...m.site,
        entries: sentEntries(c),
        recaps: [...sentRecaps(c).filter((r) => r.sessionId !== sessionId), recap].slice(-400),
      },
    },
  };
}
export function takeRecapDown(c: Campaign, sessionId: string): Campaign {
  const m = memoryOf(c),
    recaps = sentRecaps(c).filter((r) => r.sessionId !== sessionId);
  return {
    ...c,
    memory: { ...m, site: { ...m.site, entries: sentEntries(c), recaps } },
  };
}
// What the DM writes for the site itself: the welcome on the home page, their own pages and whether the party is listed.
type SiteExtras = { intro?: string; pages?: SitePage[]; party?: boolean };
export const siteExtras = (c: Campaign): SiteExtras => {
  const s = memoryOf(c).site;
  return { intro: s?.intro, pages: s?.pages, party: s?.party };
};
export function setSiteExtras(c: Campaign, change: SiteExtras): Campaign {
  const m = memoryOf(c);
  return { ...c, memory: { ...m, site: { ...m.site, entries: sentEntries(c), ...change } } };
}
// The party as players see it: names, players and levels only. Notes and character goals stay with the DM.
export function partyList(c: Campaign) {
  return (memoryOf(c).roster || []).filter((r) => r.name.trim());
}

// Where a prepared entry stands: already public, due, or not yet. An entry belongs AFTER its session, so it is due only once that
// session is marked done or the DM has moved on to a later one; entries with no session are session-zero knowledge.
type EntryStatus = 'sent' | 'due' | 'later' | 'waiting';
const holdsNow = (c: Campaign, e: PlayerEntry) => {
  const pb = memoryOf(c).playbook;
  return !pb || !e.when?.length || e.when.every((w) => holds(w, stateOf(pb)));
};
export function entryStatus(c: Campaign, e: PlayerEntry, currentIndex: number): EntryStatus {
  if (sentEntries(c).some((x) => x.id === e.id)) return 'sent';
  const at = e.revealAt ? c.sessions.findIndex((s) => s.id === e.revealAt) : -1;
  if (at > currentIndex || (at >= 0 && at === currentIndex && !c.sessions[at].done)) return 'later';
  return holdsNow(c, e) ? 'due' : 'waiting';
}
// What the prep brief offers to send after this session: entries suggested for it, plus earlier ones still unsent.
export function dueAfter(c: Campaign, sessionId: string) {
  const pb = memoryOf(c).playbook,
    i = c.sessions.findIndex((s) => s.id === sessionId),
    sent = new Set(sentEntries(c).map((e) => e.id));
  return (pb?.playerWiki || []).filter((e) => {
    if (sent.has(e.id) || !holdsNow(c, e)) return false;
    const at = e.revealAt ? c.sessions.findIndex((s) => s.id === e.revealAt) : -1;
    return e.revealAt === sessionId || (at >= 0 && at < i);
  });
}

const siteCss = `.site-nav{position:sticky;top:0;z-index:2;background:var(--bg);border-bottom:1px solid var(--line);margin:0 calc(-1*max(16px,env(safe-area-inset-left,0px))) 1.5rem;padding:.6rem max(16px,env(safe-area-inset-left,0px))}
.site-nav ul{list-style:none;margin:0 auto;padding:0;max-width:46rem;display:flex;flex-wrap:wrap;gap:.2rem 1.1rem}.site-nav li{margin:0}.site-nav a{text-decoration:none;font-weight:600}
main>section{display:none}main>section:target,main>section:has(:target){display:block}body:not(:has(main :target)) #home{display:block}
.cards{display:grid;gap:.8rem;margin:0 0 1rem;padding:0;list-style:none}.cards li{background:var(--surface);border:1px solid var(--line);border-radius:8px;padding:.9rem 1.1rem;margin:0}.cards a{font-family:var(--serif);font-size:1.15rem;font-weight:700}
.wiki-index{columns:2 14rem}.wiki-entry{border-top:1px solid var(--line);padding-top:.8rem;margin-top:1.2rem}.wiki-entry h3{margin:0 0 .2rem}.wiki-kind{color:var(--muted);font-size:.9rem;margin:0 0 .5rem}.updated{color:var(--muted);font-size:.95rem}.intro{margin:0 0 1.5rem}.cards strong{font-family:var(--serif);font-size:1.15rem}
.term{border-bottom:1px dotted currentColor;cursor:help;position:relative}.term:focus{outline:2px solid var(--accent);outline-offset:2px}
.term .tip{display:none;position:absolute;left:0;top:100%;z-index:5;width:max-content;max-width:min(22rem,70vw);margin-top:2px;padding:.55rem .7rem;border-radius:6px;background:var(--text);color:var(--bg);font-size:.9rem;line-height:1.45;font-weight:400;font-style:normal;box-shadow:0 4px 14px #0003}
.term:hover .tip,.term:focus .tip,.term:focus-within .tip{display:block}.tip a{display:block;margin-top:.35rem;color:inherit;text-decoration:underline}`;

// Keeps a hover definition on screen: shifts it left when it would run past the right edge. The site works without it.
const fitTips =
  "function fit(e){var t=e.target&&e.target.closest&&e.target.closest('.term');if(!t)return;var tip=t.querySelector('.tip');if(!tip)return;tip.style.left='0px';var over=tip.getBoundingClientRect().right-(document.documentElement.clientWidth-12);if(over>0)tip.style.left=(-over)+'px'}document.addEventListener('mouseover',fit);document.addEventListener('focusin',fit);";
// The look of a player site whose campaign has no pack pages: one readable column, standard fonts, light and dark.
const plainCss = `:root{--bg:#fbfaf6;--surface:#f1efe8;--text:#1f2326;--muted:#596068;--line:#d9d5ca;--accent:#2f6b70;--serif:Georgia,"Times New Roman",serif;--sans:system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}
@media (prefers-color-scheme:dark){:root{--bg:#161a1d;--surface:#1f2427;--text:#e6e4de;--muted:#a9aca6;--line:#363c41;--accent:#8fcfd4;color-scheme:dark}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:17px/1.6 var(--sans);padding:2.5rem max(16px,env(safe-area-inset-right,0px)) 4rem max(16px,env(safe-area-inset-left,0px))}
main{max-width:46rem;margin:0 auto}h1,h2,h3{font-family:var(--serif);line-height:1.2;text-wrap:balance}h1{font-size:2.4rem;margin:0 0 .4rem}
h2{font-size:1.5rem;margin:2.4rem 0 .8rem;padding-top:1.3rem;border-top:1px solid var(--line)}h3{font-size:1.15rem;margin:1.5rem 0 .3rem}
p{margin:0 0 1rem}ul{margin:0 0 1rem;padding-left:1.3rem}li{margin-bottom:.35rem}a{color:var(--accent)}.subtitle{color:var(--muted);margin-bottom:1.5rem}
.box{background:var(--surface);border:1px solid var(--line);border-radius:8px;padding:1rem 1.2rem;margin:0 0 1rem}.box p:last-child{margin-bottom:0}
footer{margin-top:3rem;padding-top:1rem;border-top:1px solid var(--line);color:var(--muted);font-size:.9rem}`;
// The site a campaign publishes: its pack's pages and look when a pack ships them, otherwise a plain site named after the campaign.
function siteOf(c: Campaign): NonNullable<NonNullable<Memory['playbook']>['site']> {
  return memoryOf(c).playbook?.site || { title: c.name, css: plainCss, pages: [] };
}
// The whole site as one HTML file. Pack page bodies come from the installed pack; wiki entries are escaped Markdown.
export function siteHtml(c: Campaign, now = new Date()) {
  const site = siteOf(c),
    extra = siteExtras(c),
    party = extra.party ? partyList(c) : [];
  const own = (extra.pages || [])
    .filter((p) => p.title.trim() && p.body.trim())
    .map((p) => ({ id: 'page-' + p.id, title: p.title, body: p.body }));
  const entries = [...sentEntries(c)].sort((a, b) => a.title.localeCompare(b.title));
  const img = (html: string) =>
    (site.images || []).reduce((h, i) => h.split('IMG:' + i.name).join(i.dataUrl), html);
  const recaps = sentRecaps(c);
  const nav = [
    ['home', 'Home'],
    ...(recaps.length ? [['story', 'The story so far']] : []),
    ...site.pages.map((p) => [p.id, p.title]),
    ...own.map((p) => [p.id, p.title]),
    ...(party.length ? [['party', 'The party']] : []),
    ['wiki', 'Wiki'],
  ]
    .map(([id, t]) => `<li><a href="#${id}">${esc(t)}</a></li>`)
    .join('');
  const recent = [...sentEntries(c)].slice(0, 6),
    publicIds = new Set(entries.map((e) => e.id));
  const home = `<section id="home"><h1>${esc(site.title)}</h1>${extra.intro?.trim() ? `<div class="intro">${markdown(extra.intro)}</div>` : `<p class="subtitle">The players' site for our campaign. Everything here is safe to read: no spoilers.</p>`}<ul class="cards">${recaps.length ? `<li><a href="#story">The story so far</a><p>${esc(recaps[0].title)}</p></li>` : ''}${site.pages.map((p) => `<li><a href="#${p.id}">${esc(p.title)}</a><p>${esc(p.summary)}</p></li>`).join('')}${own.map((p) => `<li><a href="#${p.id}">${esc(p.title)}</a><p>${esc(plainPreview(p.body, 140))}</p></li>`).join('')}${party.length ? `<li><a href="#party">The party</a><p>${party.length === 1 ? 'One adventurer' : party.length + ' adventurers'} so far.</p></li>` : ''}<li><a href="#wiki">The wiki</a><p>${entries.length ? `${entries.length} entries so far. More unlock as you discover them.` : 'Unlocks as you discover.'}</p></li></ul>${recent.length ? `<h2>New in the wiki</h2><ul>${recent.map((e) => `<li><a href="#${esc(e.id)}">${esc(e.title)}</a></li>`).join('')}</ul>` : ''}<p class="updated">Updated ${esc(now.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }))}.</p></section>`;
  const byKind = wikiKinds
    .map((k) => ({ k, list: entries.filter((e) => e.kind === k) }))
    .filter((g) => g.list.length);
  const wiki = `<section id="wiki"><h1>The wiki</h1><p class="subtitle">What your characters have learned so far. Entries unlock as you discover them.</p>${entries.length ? byKind.map((g) => `<h2>${g.k === 'Person' ? 'People' : g.k === 'Lore' ? 'Lore' : g.k + 's'}</h2><ul class="wiki-index">${g.list.map((e) => `<li><a href="#${esc(e.id)}">${esc(e.title)}</a></li>`).join('')}</ul>`).join('') + entries.map((e) => `<article class="wiki-entry" id="${esc(e.id)}"><h3>${esc(e.title)}</h3><p class="wiki-kind">${esc(e.kind)}</p>${withTerms(markdown(e.body), site.glossary || [], e.id, publicIds)}</article>`).join('') : '<div class="box"><p><strong>Unlocks as you discover.</strong> People, places and secrets appear here as your characters find them.</p></div>'}</section>`;
  return `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n<title>${esc(site.title)}</title>\n<style>\n${site.css}\n${siteCss}\n</style>\n</head>\n<body>\n<nav class="site-nav" aria-label="Site"><ul>${nav}</ul></nav>\n<main>\n${home}\n${recaps.length ? `<section id="story"><h1>The story so far</h1>${recaps.map((r) => `<article class="wiki-entry"><h3>${esc(r.title)}</h3>${withTerms(story(r.body), site.glossary || [], '', publicIds)}</article>`).join('')}</section>\n` : ''}${site.pages.map((p) => `<section id="${p.id}">${img(p.body)}</section>`).join('\n')}\n${own.map((p) => `<section id="${esc(p.id)}"><h1>${esc(p.title)}</h1>${markdown(p.body)}</section>`).join('\n')}\n${party.length ? `<section id="party"><h1>The party</h1><ul class="cards">${party.map((r) => `<li><strong>${esc(r.name)}</strong><p>Level ${r.level}${r.player.trim() ? ` · played by ${esc(r.player)}` : ''}</p></li>`).join('')}</ul></section>` : ''}\n${wiki}\n<footer>${esc(site.title)} · player site · no spoilers</footer>\n</main>\n<script>${fitTips}</script>\n</body>\n</html>\n`;
}

// Writes the campaign's site file where the DM chose (asked once per campaign); the desktop app keeps each campaign's path.
type Fetcher = typeof appFetch;
type Named = Pick<Campaign, 'id' | 'name'>;
const who = (c: Named) => ({ id: c.id, name: c.name });
export async function publishSite(c: Campaign, fetcher: Fetcher, choose = false) {
  const html = siteHtml(c);
  const r = await fetcher('/api/site/write', {
    method: 'POST',
    body: JSON.stringify({ html, choose, campaign: who(c) }),
  });
  const data = (await r.json()) as { path?: string; saved?: boolean; error?: string };
  if (!r.ok) throw new Error(data.error || 'The player site could not be written.');
  return data;
}
// Where this campaign's site file is, or '' before its first write.
export async function siteWhere(c: Named, fetcher: Fetcher) {
  const r = await fetcher('/api/site/where', {
    method: 'POST',
    body: JSON.stringify({ campaign: who(c) }),
  });
  return ((await r.json()) as { path?: string }).path || '';
}
// Opens the written site in the default browser, or shows it in its folder.
export async function openSite(c: Named, fetcher: Fetcher, reveal = false) {
  const r = await fetcher('/api/site/open', {
    method: 'POST',
    body: JSON.stringify({ campaign: who(c), reveal }),
  });
  const data = (await r.json()) as { error?: string };
  if (!r.ok) throw new Error(data.error || 'The player site could not be opened.');
}
