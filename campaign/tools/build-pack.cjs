// Assembles the Seventh Bell update pack (revision 7.36) from the authored files and checks every edit anchor against the live campaign.
// node tools/build-pack.cjs  →  waypoint/desktop/data/packs/seventh-bell-v7.json and outputs/The-Seventh-Bell-v7.waypoint-pack.json
const fs = require('fs'),
  path = require('path');
const P = require(path.join(__dirname, '../paths.cjs'));
const root = path.join(__dirname, '..'),
  pack = (p) => path.join(root, 'pack', p);
const campaignIn = (file) =>
  JSON.parse(fs.readFileSync(file, 'utf8')).campaigns.find(
    (c) => c.id === 'the-seventh-bell-corvane-v5',
  );
const live = campaignIn(P.snapshot),
  baseline = campaignIn(P.baseline);
const { rename } = require(pack('terms.cjs'));
const flags = require(pack('flags-all.cjs'));
const lore = require(pack('lore.cjs')),
  statblocks = require(pack('statblocks.cjs')),
  endings = require(pack('endings.cjs'));
const files = fs
  .readdirSync(path.join(root, 'pack'))
  .filter((f) => /^(act.*|anytime.*)\.json$/.test(f))
  // Revision files (act-7.27-*.json) come after the originals, so each session lists its first-written plays and fights first.
  .sort((a, b) => a.includes('-7.27-') - b.includes('-7.27-') || (a < b ? -1 : a > b ? 1 : 0));
const plays = [],
  briefs = [],
  encounters = [];
for (const f of files) {
  const d = JSON.parse(fs.readFileSync(pack(f), 'utf8'));
  plays.push(...(d.plays || []));
  briefs.push(...(d.briefs || []));
  encounters.push(...(d.encounters || []));
}
// Expected party level at the start of each chapter (v5 milestones), in session order.
// The table starts at level 3 with four players (DM, 2026-10-31): early chapters use max(3, the v5 milestone).
const levels = [
  3, 3, 3, 3, 3, 3, 4, 4, 4, 5, 5, 5, 5, 6, 6, 7, 7, 7, 7, 7, 7, 7, 7, 8, 8, 9, 9, 10, 11, 11, 11,
  11,
];
const problems = [];
const warn = (m) => problems.push(m);
const keep = [
  'id',
  'title',
  'style',
  'likelihood',
  'why',
  'readAloud',
  'response',
  'consequence',
  'fallback',
  'tells',
  'rules',
  'later',
  'keywords',
  'scene',
  'when',
  'effects',
  'standing',
];
const required = [
  'id',
  'title',
  'style',
  'likelihood',
  'why',
  'readAloud',
  'response',
  'consequence',
  'fallback',
];
// Required Branch fields are always present (possibly empty); optional ones are dropped when empty.
const clean = (p) => {
  const o = {};
  for (const k of keep)
    if (required.includes(k)) o[k] = p[k] ?? '';
    else if (p[k] !== undefined && p[k] !== '') o[k] = p[k];
  o.origin = 'playbook';
  return o;
};
const bySession = new Map();
for (const p of plays.filter((p) => p.sessionId)) {
  if (!live.sessions.some((s) => s.id === p.sessionId))
    warn('play ' + p.id + ' has unknown session');
  if (!bySession.has(p.sessionId)) bySession.set(p.sessionId, []);
  bySession.get(p.sessionId).push(clean(p));
}
const anytime = plays.filter((p) => !p.sessionId).map(clean);
const loreSessions = new Map(lore.sessions.map((s) => [s.id, s]));
// Checks edits as Waypoint places them: in order, on the renamed text; an edit whose replacement is already there counts as placed.
// The live campaign already has revision 7, so its earlier edits are found by their replacements and the new ones by their anchors.
const placeable = (text, edits, label) => {
  let t = rename(text);
  for (const e of edits) {
    const f = rename(e.find),
      r = rename(e.replace);
    if ((r && t.includes(r)) || (e.unless && t.includes(e.unless))) continue;
    if (t.includes(f)) t = t.replace(f, r);
    else warn(label + ': anchor not found: ' + e.find.slice(0, 70));
  }
};
const sessions = live.sessions
  .map((s) => {
    const out = { id: s.id };
    const l = loreSessions.get(s.id);
    if (bySession.has(s.id)) {
      out.plays = bySession.get(s.id);
      const base = baseline.sessions.find((x) => x.id === s.id) || s;
      const guide = [
        ...new Set(
          [...base.branches, ...s.branches]
            .filter((br) => br.likelihood === 'Scenario from the guide')
            .map((br) => br.id),
        ),
      ];
      if (guide.length) out.retire = guide;
    }
    if (l) {
      out.edits = l.edits.map(({ find, replace, unless }) => ({
        find,
        replace,
        ...(unless ? { unless } : {}),
      }));
      out.summary = l.summary;
      placeable(s.plan, l.edits, 'session ' + s.title);
    }
    return out;
  })
  .filter((s) => s.plays || s.edits);
const cardEdits = lore.cardEdits.map((x) => {
  const card = live.cards.find((c) => c.id === x.id);
  if (!card) warn('card edit target missing: ' + x.id);
  else {
    if (x.title && card.title !== x.title.from && card.title !== x.title.to)
      warn('card ' + x.id + ': title is ' + card.title);
    placeable(card.body, x.edits || [], 'card ' + card.title);
  }
  return x;
});
const pageEdits = lore.pageEdits.map((x) => {
  const page = live.memory.pages.find((p) => p.id === x.id);
  if (!page) {
    warn('page edit target missing: ' + x.id);
    return x;
  }
  const edits = x.edits.map((e) =>
    e.find === '__WHOLE__'
      ? { ...e, find: (baseline.memory.pages.find((p) => p.id === x.id) || page).body }
      : e,
  );
  placeable(page.body, edits, 'page ' + page.title);
  if (x.quote && page.quote !== x.quote.from && page.quote !== x.quote.to)
    warn('page ' + page.title + ': source note is ' + page.quote);
  if (x.aliases && page.aliases !== x.aliases.from && page.aliases !== x.aliases.to)
    warn('page ' + page.title + ': other names are ' + page.aliases);
  if (x.kind && page.kind !== x.kind.from && page.kind !== x.kind.to)
    warn('page ' + page.title + ': kind is ' + page.kind);
  return { ...x, edits };
});
for (const field of new Set(lore.campaign.edits.map((e) => e.field)))
  placeable(
    live[field],
    lore.campaign.edits.filter((e) => e.field === field),
    'campaign ' + field,
  );
placeable(live.memory.planner.locked, lore.planner.locked, 'planner');
const briefOut = briefs.map((b) => ({
  ...b,
  level: levels[live.sessions.findIndex((s) => s.id === b.sessionId)] || undefined,
}));
const statIds = new Set(statblocks.map((s) => s.id));
for (const e of encounters)
  for (const c of e.creatures)
    if (c.statblock && !statIds.has(c.statblock))
      warn('encounter ' + e.id + ' uses unknown statblock ' + c.statblock);
const encIds = new Set(encounters.map((e) => e.id));
for (const b of briefs)
  for (const id of b.encounters)
    if (!encIds.has(id)) warn('brief ' + b.sessionId + ' lists missing encounter ' + id);
// Waypoint's update-pack limits (lib/update-pack.ts, lib/playbook-schema.ts).
for (const s of sessions) {
  if ((s.plays || []).length > 60)
    warn('session ' + s.id + ' has ' + s.plays.length + ' plays; Waypoint accepts 60');
  if ((s.edits || []).length > 120)
    warn('session ' + s.id + ' has ' + s.edits.length + ' edits; Waypoint accepts 120');
}
for (const x of pageEdits)
  if (x.edits.length > 40)
    warn('page ' + x.id + ' has ' + x.edits.length + ' edits; Waypoint accepts 40');
for (const p of lore.pages)
  if (p.body.length > 12000)
    warn('page ' + p.id + ' body is ' + p.body.length + ' characters; Waypoint accepts 12000');
if (lore.pages.length > 200) warn(lore.pages.length + ' pages; Waypoint accepts 200');
if (pageEdits.length > 200) warn(pageEdits.length + ' page edits; Waypoint accepts 200');
if (anytime.length > 300) warn(anytime.length + ' anytime plays; Waypoint accepts 300');
if (encounters.length > 200) warn(encounters.length + ' encounters; Waypoint accepts 200');
if (flags.length > 200) warn(flags.length + ' flags; Waypoint accepts 200');
const memoryPage = lore.pages.find((p) => p.id === 'v6-memory-money');
const sessionCount = sessions.filter((s) => s.plays).length,
  playCount = [...bySession.values()].reduce((n, l) => n + l.length, 0);
const result = {
  kind: 'waypoint-update-pack',
  version: 1,
  id: 'seventh-bell-v7',
  title: 'The Seventh Bell · revision 7.36',
  summary: `Revision 7.36 of The Seventh Bell, for Waypoint 1.51.33. It installs over revisions 7.35 to 7, revision 6 or the original campaign, and keeps your world state, notes and the wiki entries you have sent.

- **Buttons in the notes (7.36).** Session 1's notes start its fights and play its sounds in Foundry.
- **Lighter prep (7.31–7.35).** Shorter guides and cards that keep their rules and NPC voices; each guide names what to track tonight.
- **Growth and fun (7.29, 7.30).** Growth in every session; seven items that grow in three tiers; a laugh and a toy every session; an Aftermath Bell-Fair.
- **Core tonight (7.28).** Each guide names the plays a session can't do without; one rule per clock; a five-step arc for each character.
- **Choices come home (7.27).** What the table chose in each act returns later; a 2024 Bastion, downtime, crafting, heirlooms, chases, heists and hazards; boss lair actions.
- **Polish and audit (7.24 to 7.26).** If it stalls lines on every play; read-alouds and epilogues.
- **Shapes and threads (7.23).** Skip Glassreach, or run Sessions 10 and 11 in one evening; a Shapes of the campaign page; personal threads on the Roster.
- **Dungeons, roads and markets (7.21 to 7.23).** Seven side dungeons and big dungeons in Sessions 8, 14 and 22; road tables, random magic, wayshrines, a peddler, puzzles and every trader's stock.
- **Pacing, treasure and growth (7.20).** A Glassreach clock; Sessions 12 and 13 in one evening; a fight in each talking session; two Rare items each by level 9; a personal beat per character per act; Toll-marks and bell boons.
- **Reshape and quick wins (7.18, 7.19).** Work for or reform the Court, back a claimant, open the Seam or swear to the Hush; faction clocks act at 6; Act I debts return in Sessions 22 and 23.
- **Plain speech (7.12, 7.17).** Guides, plays, wiki and handouts say each thing once; each NPC page gains a first look and lines to say.
- **Pop-outs (7.16).** Wiki pages for the bells, the endings and seventeen people; names in plans open their pages.
- **Run Acts II to V from the page (7.9 to 7.15).** Sessions 4 to 30 gain the full new-DM guide and table card; their plans match the play cards.
- **Silly and serious (7.8).** **Bring it back** lines for jokes that run on, **Where to break**, recaps that name what was lost, session zero's **Silly and serious**, and an **Epilogue round**.
- **Know who is in the room (7.7).** **Key people tonight**, **Places at a glance**, a rumour table and **Table jobs**.
- **Tolls that cost (7.5).** Before a ringing the DM warns of the kind and the weight, never exactly what. Tolls last and escalate: Heavy, then Grievous, then Ruinous.
- **Run Act I from the page (7.1 to 7.6).** Sessions 1 to 3 each gain a new-DM guide and a table card; every "If they…" option opens its play; session zero becomes a full guide.
- **Tongues are now Hearts** (Ossa's Heart, the Heart-Hound). One review item renames it in your notes and cards.
- **Built for your table: four characters starting at level 3.** Every encounter is rebudgeted with the 2024 XP rules for the level each chapter expects.
- **The finale.** Acts IV and V have full sets of prepared plays, and every ending can be reached and recorded. Maudrin as Keeper of the Seventh (CR 12, legendary actions).
- **Nothing gets stranded.** Every place a Tongue, the Key or a person can end up has a play that moves it on, and "Down the line" notes point at the sessions that deliver them.
- **A player site.** The handouts, the painted map and a player wiki in one site.html you upload. Prepared wiki entries wait in Waypoint until you press **Send to wiki**.
- **Foresight playbook.** ${playCount} prepared plays across ${sessionCount} chapters and ${anytime.length} anytime plays; ${flags.length} tracked world-state facts; ${briefOut.length} session prep briefs; ${encounters.length} encounters; ${statblocks.length} Corvane stat blocks built on the 2024 Monster Manual; and an ending forecast.

Your notes, chronicle and any world state you have recorded are kept. Replaced wiki text moves to each page's revision history.`,
  match: { campaignIds: ['the-seventh-bell-corvane-v5'], names: ['The Seventh Bell'] },
  campaign: { edits: lore.campaign.edits },
  planner: lore.planner,
  sessions,
  remove: lore.remove,
  pages: lore.pages.map((page) => ({ mode: 'replace', page })),
  pageEdits,
  cardEdits,
  playbook: {
    id: 'seventh-bell',
    title: 'The Seventh Bell playbook',
    version: '7.36',
    flags,
    anytime,
    encounters,
    statblocks,
    briefs: briefOut,
    endings,
    references: [{ title: 'Memory money: rates and table rules', body: memoryPage.body }],
  },
};
// "Tongue" becomes "Heart" in everything the pack carries; the pack also asks Waypoint to rename the DM's own text the same way.
const { terms, deep } = require(pack('terms.cjs'));
Object.assign(result, deep(result, ''));
result.terms = terms;
// The player site: prepared player-safe wiki entries and the site's fixed pages (handouts and map, built by tools/build-handouts.cjs).
// The pages are added after the rename (they were renamed when built), so the map image's data is never touched.
const wikiFile = pack('player-wiki.json');
result.playbook.playerWiki = deep(
  fs.existsSync(wikiFile) ? JSON.parse(fs.readFileSync(wikiFile, 'utf8')).entries : [],
  '',
);
result.playbook.site = JSON.parse(fs.readFileSync(path.join(root, 'handouts/site.json'), 'utf8'));
if (result.summary.length > 4000)
  warn('summary is ' + result.summary.length + ' characters; Waypoint accepts 4000');
const json = JSON.stringify(result);
fs.writeFileSync(path.join(P.packs, 'seventh-bell-v7.json'), json);
fs.mkdirSync(P.outputs, { recursive: true });
fs.writeFileSync(
  path.join(P.outputs, 'The-Seventh-Bell-v7.waypoint-pack.json'),
  JSON.stringify(result, null, 1),
);
console.log(
  `plays ${playCount} in ${sessionCount} sessions, anytime ${anytime.length}, briefs ${briefOut.length}, encounters ${encounters.length}, statblocks ${statblocks.length}, pages +${lore.pages.length}, page edits ${pageEdits.reduce((n, x) => n + x.edits.length, 0)}, size ${(json.length / 1024).toFixed(0)} KB`,
);
const missingBriefs = live.sessions
  .filter((s) => !briefs.some((b) => b.sessionId === s.id))
  .map((s) => s.title);
if (missingBriefs.length) console.log('sessions without a brief yet: ' + missingBriefs.length);
for (const p of problems) console.log('PROBLEM', p);
process.exit(problems.length ? 1 : 0);
