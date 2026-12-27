// The Director: what Waypoint knows that the DM needs at the table, sent to the paired GM's Foundry as one `brief`
// command. The Waypoint Bridge module keeps it in memory and shows it only to the GM (its Director window, whispers and
// chat commands); nothing in it is written to a document players can open. Built from the campaign alone, with no AI and
// nothing from the internet. Table events that change the campaign (a clock ticked, a page revealed, a marker) come back
// through FoundryKeeper (components/foundry-live.tsx), which applies them with the functions below.
import type { Campaign, Session } from './campaign';
import { partyKnows } from './campaign-book';
import { campaignTables } from './campaign-tables';
import { sessionEncounters } from './combat';
import { foundryOf } from './foundry-sync';
import { addTableMarker, markerKinds, memoryOf, type MarkerKind, type WikiPage } from './memory';
import { pageName } from './page-name';
import {
  difficulty,
  encounterXP,
  partyLevels,
  rankPlays,
  setFlag,
  stateOf,
  valueLabel,
  type Playbook,
} from './playbook';
import { lastWeLeftOff, recapText } from './recap';

// Words in a map's name or its pins' pages that suggest one of the library's ambience loops (desktop/data/sounds).
export const ambienceWords: Record<string, string[]> = {
  tavern: ['tavern', 'inn', 'pub', 'alehouse', 'taproom', 'brewery', 'common room'],
  village: ['village', 'hamlet', 'farm', 'market', 'square', 'fair'],
  city: ['city', 'street', 'streets', 'district', 'ward', 'docks', 'bazaar', 'quarter', 'town'],
  'forest-day': ['forest', 'wood', 'woods', 'grove', 'glade', 'meadow', 'road', 'trail'],
  'forest-night': ['night', 'moonlit', 'midnight', 'dusk'],
  campfire: ['camp', 'campfire', 'bonfire', 'fireside', 'rest'],
  dungeon: ['dungeon', 'prison', 'cell', 'cells', 'vault', 'sewer', 'sewers', 'oubliette'],
  cave: ['cave', 'cavern', 'caves', 'grotto', 'mine', 'mines', 'underdark', 'tunnel', 'tunnels'],
  crypt: [
    'crypt',
    'tomb',
    'catacomb',
    'catacombs',
    'barrow',
    'ossuary',
    'mausoleum',
    'graveyard',
    'cemetery',
  ],
  storm: ['storm', 'tempest', 'thunder', 'gale', 'blizzard'],
  rain: ['rain', 'rainy', 'drizzle', 'downpour', 'wet'],
  coast: ['coast', 'beach', 'shore', 'cliff', 'cliffs', 'harbor', 'harbour', 'lighthouse', 'bay'],
  ship: ['ship', 'boat', 'deck', 'galleon', 'voyage', 'sea', 'ocean', 'sail'],
  swamp: ['swamp', 'marsh', 'bog', 'fen', 'mire', 'bayou'],
  mountain: ['mountain', 'mountains', 'peak', 'pass', 'summit', 'highlands', 'ridge'],
  temple: [
    'temple',
    'shrine',
    'chapel',
    'cathedral',
    'church',
    'monastery',
    'abbey',
    'sanctum',
    'bell',
  ],
  castle: ['castle', 'keep', 'fortress', 'hall', 'throne', 'palace', 'manor', 'court', 'citadel'],
  arcane: [
    'tower',
    'library',
    'laboratory',
    'sanctum',
    'arcane',
    'wizard',
    'observatory',
    'planar',
    'portal',
  ],
  desert: ['desert', 'dune', 'dunes', 'sand', 'oasis', 'wastes', 'badlands'],
  'war-camp': ['war', 'army', 'siege', 'battlefield', 'barracks', 'garrison', 'encampment'],
};

// The loop that best fits some text, or '' when nothing does.
export function suggestAmbience(text: string) {
  const t = ' ' + text.toLowerCase().replace(/[^a-z\s]+/g, ' ') + ' ';
  let best = '',
    most = 0;
  for (const [id, words] of Object.entries(ambienceWords)) {
    const n = words.filter((w) => t.includes(' ' + w + ' ')).length;
    if (n > most) {
      best = id;
      most = n;
    }
  }
  return best;
}

const plain = (md: string, max: number) =>
  md
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[#*_`>|]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
const firstPara = (md: string, max: number) =>
  plain(
    md
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .find((p) => p && !/^#/.test(p)) || '',
    max,
  );

export const currentSessionOf = (c: Campaign): Session | undefined =>
  c.sessions.find((s) => !s.done) || c.sessions.at(-1);

// Stat block lines the combat copilot reads: legendary actions, recharge abilities and lair actions.
export function copilotNotes(statblock: string) {
  const text = statblock.replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ');
  const legendary = Number(/can take (\d+) legendary actions/i.exec(text)?.[1] || 0);
  const recharge: { name: string; min: number }[] = [];
  for (const m of text.matchAll(/([A-Z][\w' -]{1,40}?)\s*\(Recharge (\d)(?:\s*[–-]\s*6)?\)/g))
    if (!recharge.some((r) => r.name === m[1].trim()))
      recharge.push({ name: m[1].trim().replace(/^\W+/, ''), min: Number(m[2]) });
  const lair = /\blair actions?\b/i.test(text);
  const resist = /Legendary Resistance \((\d)\/Day\)/i.exec(text);
  return {
    legendary,
    recharge: recharge.slice(0, 6),
    lair,
    resistances: resist ? Number(resist[1]) : 0,
  };
}

export type DirectorBrief = ReturnType<typeof directorBrief>;

export function directorBrief(c: Campaign, now = new Date().toISOString()) {
  const m = memoryOf(c),
    pb: Playbook | undefined = m.playbook,
    f = foundryOf(c);
  const s = currentSessionOf(c);
  const index = c.sessions.findIndex((x) => x.id === s?.id);
  const prev = index > 0 ? c.sessions[index - 1] : undefined;
  const brief = s && pb ? pb.briefs.find((b) => b.sessionId === s.id) : undefined;
  const levels = partyLevels(m.roster, brief);
  const state = pb ? stateOf(pb) : {};
  const pageById = new Map(m.pages.map((p) => [p.id, p]));
  const pageInfo = (p: WikiPage) => ({
    title: pageName(p),
    kind: p.kind,
    status: p.status,
    summary: firstPara(p.body, 280),
    dmOnly: !partyKnows(p),
  });
  // Plays for now: the session's own and the campaign-wide ones, best first.
  const plays = rankPlays(c, pb, [...(s?.branches || []), ...(pb?.anytime || [])])
    .slice(0, 8)
    .map(({ play, possible, reasons }) => ({
      id: play.id,
      title: play.title,
      style: play.style,
      likelihood: play.likelihood,
      why: plain(play.why || '', 300),
      readAloud: (play.readAloud || '').trim().slice(0, 2000),
      response: plain(play.response || '', 500),
      consequence: plain(play.consequence || '', 400),
      fallback: plain(play.fallback || '', 300),
      possible,
      reasons,
    }));
  const flagClocks = (pb?.flags || [])
    .filter((fl) => !fl.options && typeof fl.initial === 'number')
    .map((fl) => {
      const value = Number(state[fl.id] ?? fl.initial) || 0;
      const marks = fl.thresholds || [];
      const max = fl.max ?? (marks.length ? Math.max(...marks.map((t) => t.at)) : 0);
      const next = marks.find((t) => t.at > value);
      const reached = [...marks].reverse().find((t) => t.at <= value);
      return {
        kind: 'flag' as const,
        id: fl.id,
        label: fl.label,
        group: fl.group,
        value,
        max,
        next: next ? { at: next.at, text: plain(next.text, 300) } : null,
        reached: reached ? { at: reached.at, text: plain(reached.text, 300) } : null,
      };
    })
    .filter((x) => x.max > 0 || x.next || x.reached)
    .slice(0, 60);
  const pageClocks = m.pages
    .filter((p) => p.clock)
    .slice(0, 40)
    .map((p) => ({
      kind: 'page' as const,
      id: p.id,
      label: pageName(p),
      group: p.kind,
      value: p.clock!.progress,
      max: 6,
      next: null,
      reached: null,
      stakes: plain(p.clock!.stakes || '', 300),
    }));
  const encounterInfo = (e: Playbook['encounters'][number], here: boolean) => {
    const xp = encounterXP(e);
    return {
      id: e.id,
      title: e.title,
      here,
      xp,
      band: difficulty(xp, levels).band,
      tactics: plain(e.tactics, 600),
      exit: plain(e.exit, 400),
      scale: plain(e.scale, 300),
      creatures: e.creatures.map((x) => ({ name: x.name, count: x.count, cr: x.cr })),
    };
  };
  const sessionFights = s && pb ? sessionEncounters(pb, s.id) : [];
  const encounters = [
    ...sessionFights.map((e) => encounterInfo(e, true)),
    ...(pb?.encounters || [])
      .filter((e) => !sessionFights.includes(e))
      .slice(0, 40)
      .map((e) => encounterInfo(e, false)),
  ];
  const scenes: Record<
    string,
    {
      title: string;
      ambience: string;
      pins: { label: string; pageId?: string; note: string; shared: boolean }[];
    }
  > = {};
  const linked = new Set<string>();
  for (const map of m.maps || []) {
    const pages = map.pins
      .map((p) => (p.pageId ? pageById.get(p.pageId) : undefined))
      .filter((p): p is WikiPage => !!p);
    pages.forEach((p) => linked.add(p.id));
    const picked = f.ambience?.[map.id];
    scenes[map.id] = {
      title: map.title,
      ambience:
        picked !== undefined
          ? picked
          : suggestAmbience(map.title) ||
            suggestAmbience(pages.map((p) => p.title + ' ' + firstPara(p.body, 200)).join(' ')),
      pins: map.pins.slice(0, 80).map((p) => ({
        label: p.label,
        ...(p.pageId && pageById.has(p.pageId) ? { pageId: p.pageId } : {}),
        note: plain(p.note, 300),
        shared: p.shared,
      })),
    };
  }
  // The pages the Director can name: the ones pinned on maps, then people, places, factions and quests.
  const order = ['NPC', 'Location', 'Faction', 'Quest', 'Item', 'Character', 'Lore', 'Ruling'];
  const listed = [
    ...m.pages.filter((p) => linked.has(p.id)),
    ...m.pages
      .filter((p) => !linked.has(p.id))
      .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)),
  ].slice(0, 300);
  const pages = Object.fromEntries(listed.map((p) => [p.id, pageInfo(p)]));
  const sent = new Set((m.site?.entries || []).map((e) => e.id));
  const secrets = (pb?.playerWiki || [])
    .filter((e) => !sent.has(e.id))
    .slice(0, 30)
    .map((e) => ({ id: e.id, title: e.title, revealAt: e.revealAt || '' }));
  const tables = campaignTables(c)
    .slice(0, 40)
    .map((t) => ({
      id: t.id,
      title: plain(t.title, 120),
      sides: t.table.sides,
      ranges: t.table.ranges,
      entries: t.table.entries.map((e) => plain(e, 300)),
    }));
  const recap = prev ? recapText(lastWeLeftOff(c, prev.id)) : '';
  return {
    v: 1,
    at: now,
    campaign: { id: c.id, name: c.name },
    session: s
      ? {
          id: s.id,
          title: s.title,
          n: index + 1,
          started: f.session?.id === s.id ? f.session.started : '',
        }
      : null,
    pressure: plain(brief?.pressure || '', 600),
    endOn: plain(brief?.endOn || '', 400),
    npcs: plain(brief?.npcs || '', 1000),
    checklist: (brief?.checklist || []).map((t) => plain(t, 300)),
    plays,
    clocks: [...flagClocks, ...pageClocks],
    encounters,
    scenes,
    pages,
    secrets,
    tables,
    recap,
    party: (m.roster || []).map((r) => ({ name: r.name, player: r.player, level: r.level })),
    levels,
    markers: [...markerKinds],
    // What the module listens for in a scene's name and notes to suggest ambience for a map Waypoint didn't send.
    words: ambienceWords,
    state: pb
      ? pb.flags
          .filter((fl) => fl.options)
          .slice(0, 40)
          .map((fl) => ({ label: fl.label, value: valueLabel(pb, fl.id, state[fl.id]) }))
      : [],
  };
}

// What the table sends back, applied to the campaign. Each returns the campaign unchanged when the event doesn't fit.
export function tickClock(
  c: Campaign,
  e: { kind?: unknown; id?: unknown; delta?: unknown },
): { campaign: Campaign; alert: string } {
  const m = memoryOf(c),
    delta = Math.max(-6, Math.min(6, Math.round(Number(e.delta) || 0))),
    id = typeof e.id === 'string' ? e.id : '';
  if (!delta || !id) return { campaign: c, alert: '' };
  if (e.kind === 'page') {
    const page = m.pages.find((p) => p.id === id);
    if (!page?.clock) return { campaign: c, alert: '' };
    const progress = Math.max(0, Math.min(6, page.clock.progress + delta));
    if (progress === page.clock.progress) return { campaign: c, alert: '' };
    const pages = m.pages.map((p) =>
      p.id === id ? { ...p, clock: { ...p.clock!, progress } } : p,
    );
    return {
      campaign: { ...c, memory: { ...m, pages } },
      alert: progress === 6 ? pageName(page) + ' is complete: ' + page.clock.stakes : '',
    };
  }
  const pb = m.playbook,
    flag = pb?.flags.find((fl) => fl.id === id);
  if (!pb || !flag || flag.options) return { campaign: c, alert: '' };
  const from = Number(stateOf(pb)[id]) || 0;
  const to = Math.max(0, flag.max !== undefined ? Math.min(flag.max, from + delta) : from + delta);
  const s = currentSessionOf(c);
  const next = setFlag(pb, id, to, s?.id || '');
  if (next === pb) return { campaign: c, alert: '' };
  // A threshold the clock just reached, said once.
  const hit = (flag.thresholds || []).find((t) => t.at > from && t.at <= to);
  const soon = (flag.thresholds || []).find((t) => t.at === to + 1);
  return {
    campaign: { ...c, memory: { ...m, playbook: next } },
    alert: hit
      ? flag.label + ' reached ' + hit.at + ': ' + hit.text
      : soon && delta > 0
        ? flag.label + ' is one tick from ' + soon.at + ': ' + soon.text
        : '',
  };
}

// A page the GM revealed at the table: the party knows it now. A planned page that is revealed has happened.
export function revealPage(c: Campaign, id: unknown) {
  const m = memoryOf(c),
    page = m.pages.find((p) => p.id === id);
  if (!page || partyKnows(page)) return c;
  const pages = m.pages.map((p) =>
    p.id === page.id
      ? {
          ...p,
          visibility: 'Party knows' as const,
          status: p.status === 'Planned' ? ('Confirmed' as const) : p.status,
          updated: new Date().toISOString(),
        }
      : p,
  );
  return { ...c, memory: { ...m, pages } };
}

// A table marker typed in Foundry's chat (/ruling, /promise, /note …), for the current session.
export function markFromTable(c: Campaign, e: { kind?: unknown; text?: unknown }) {
  const kind = markerKinds.find((k) => k === e.kind) as MarkerKind | undefined;
  const s = currentSessionOf(c);
  if (!kind || !s) return c;
  const text = typeof e.text === 'string' ? e.text.trim().slice(0, 500) : '';
  return {
    ...c,
    memory: addTableMarker(memoryOf(c), {
      id: crypto.randomUUID(),
      sessionId: s.id,
      kind,
      text,
      created: new Date().toISOString(),
    }),
  };
}

// The table's own record of a session, from the Director's End session: added once to the session's notes. A session
// ended by mistake and started again the same evening gives two.
export function sessionCapture(
  c: Campaign,
  e: { session?: unknown; stats?: unknown; started?: unknown; ended?: unknown },
) {
  const m = memoryOf(c),
    s = c.sessions.find((x) => x.id === e.session) || currentSessionOf(c);
  if (!s) return c;
  const stats = (e.stats && typeof e.stats === 'object' ? e.stats : {}) as Record<string, unknown>;
  const num = (k: string) => (typeof stats[k] === 'number' ? (stats[k] as number) : 0);
  const talk = Array.isArray(stats.spotlight)
    ? (stats.spotlight as { name?: unknown; messages?: unknown; rolls?: unknown }[])
        .filter((x) => typeof x.name === 'string')
        .slice(0, 12)
        .map((x) => `${x.name}: ${Number(x.messages) || 0} messages, ${Number(x.rolls) || 0} rolls`)
    : [];
  const started = typeof e.started === 'string' ? e.started : '',
    ended = typeof e.ended === 'string' ? e.ended : new Date().toISOString();
  const minutes = started ? Math.round((Date.parse(ended) - Date.parse(started)) / 60000) : 0;
  const lines = [
    minutes > 0 ? `Played for ${Math.floor(minutes / 60)} h ${minutes % 60} min in Foundry.` : '',
    `${num('fights')} fight${num('fights') === 1 ? '' : 's'}, ${num('rolls')} rolls, ${num('messages')} chat messages.`,
    talk.length ? 'Spotlight: ' + talk.join('; ') + '.' : '',
  ].filter(Boolean);
  const day = 'From Foundry · ' + new Date(ended).toLocaleDateString();
  const earlier = m.notes.filter((n) => n.sessionId === s.id && n.title.startsWith(day));
  if (earlier.some((n) => n.date === ended)) return c;
  const title = earlier.length ? day + ' (' + (earlier.length + 1) + ')' : day;
  const notes = [
    ...m.notes,
    {
      id: crypto.randomUUID(),
      sessionId: s.id,
      title,
      text: lines.join('\n'),
      date: ended,
      summary: '',
      proposals: [],
    },
  ];
  return {
    ...c,
    memory: { ...m, notes, foundry: { ...m.foundry, session: undefined } },
  };
}
