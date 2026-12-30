// What a generation sends to Claude about the campaign. Each task gets only what it can use: the most recent history,
// plus the events, saved material and sessions whose words match the request, so a long campaign does not send
// hundreds of unrelated events with every quick card.
import type { Campaign, Session } from './campaign';
import { relevanceTo } from './campaign-search';
import { ASSIST_BODY_LIMIT } from './assistant';
import { stillDue, timeName, whenDue } from './game-days';
import { memoryContext, memoryOf } from './memory';
import { partySignals } from './party-signals';
import { stateSummary } from './playbook';

type Budget = {
  events: number; // events in all, the most recent first
  recent: number; // of which always the latest, whatever they say
  cards: number;
  sessions: number;
  pages: number;
};
const budgets: Record<string, Budget> = {
  prepare: { events: 60, recent: 25, cards: 8, sessions: 12, pages: 40 },
  next: { events: 100, recent: 40, cards: 8, sessions: 20, pages: 40 },
  improvise: { events: 30, recent: 12, cards: 5, sessions: 4, pages: 20 },
  path: { events: 40, recent: 15, cards: 4, sessions: 6, pages: 25 },
  ask: { events: 80, recent: 15, cards: 6, sessions: 20, pages: 30 },
  recap: { events: 40, recent: 20, cards: 0, sessions: 6, pages: 25 },
  memory: { events: 30, recent: 10, cards: 0, sessions: 4, pages: 40 },
  assist: { events: 40, recent: 10, cards: 0, sessions: 6, pages: 16 },
  // Asked for in the middle of a game: the scene the table is in says more than the rest of the plan would.
  trip: { events: 25, recent: 12, cards: 0, sessions: 3, pages: 14 },
  person: { events: 15, recent: 8, cards: 0, sessions: 2, pages: 12 },
  // What is still to be played goes along by itself (lib/conflicts).
  clash: { events: 60, recent: 30, cards: 0, sessions: 0, pages: 20 },
};
const atTable = new Set(['trip', 'person', 'clash']);
const fallback = budgets.prepare;

// The latest `recent` items, then the best matches for the query among the rest, kept in their original order.
function pick<T>(
  items: T[],
  text: (item: T) => string,
  query: string,
  total: number,
  recent: number,
) {
  if (!total) return [];
  if (items.length <= total) return items;
  const latest = new Set(items.slice(-recent)),
    score = relevanceTo(query);
  const scored = items
    .filter((item) => !latest.has(item))
    .map((item, at) => ({ item, at, score: score(text(item)) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || b.at - a.at)
    .slice(0, total - latest.size);
  const chosen = new Set([...latest, ...scored.map((entry) => entry.item)]);
  return items.filter((item) => chosen.has(item));
}

// Saved material: newest first in the campaign, so the matching cards come first and the newest fill the rest.
function pickCards(cards: Campaign['cards'], query: string, total: number) {
  if (!total) return [];
  const score = relevanceTo(query);
  const matching = cards
    .map((card, at) => ({ card, at, score: score(card.title + ' ' + card.body) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.at - b.at)
    .map((entry) => entry.card);
  return [...new Set([...matching, ...cards])].slice(0, total);
}

// Make changes sends whole pages, so Claude can rewrite one without losing text, and names the pages it did not send,
// so it never proposes a duplicate of one.
function assistMemory(campaign: Campaign, query: string, pages: number) {
  const context = memoryContext(campaign, false, query, pages, ASSIST_BODY_LIMIT);
  const sent = new Set(context.wiki.map((p) => p.id));
  return {
    ...context,
    otherPages: memoryOf(campaign)
      .pages.filter((p) => !sent.has(p.id))
      .slice(0, 400)
      .map((p) => p.title),
  };
}

// The desktop app turns away a request over 180,000 characters, not counting an attachment (desktop/routes/ai.ts). A
// long campaign with full session guides can pass that, so the context gives way, least needed first, until the
// request fits. The prompt counts too: prepare sends the whole session plan as its prompt.
export const REQUEST_LIMIT = 175000;
// While it is fitted the context is handled as plain JSON data; what goes out keeps the shape fullContext gives it.
type Loose = Record<string, unknown>;
type Context = Loose & { currentSession: Loose; wiki?: Loose[] };
const clip = (text: unknown, max: number) =>
  typeof text === 'string' && text.length > max ? text.slice(0, max) + ' […]' : text;
// Every long text field of a record cut to `max` characters.
const clipFields = (item: unknown, max: number) =>
  Object.fromEntries(Object.entries(item as Loose).map(([k, v]) => [k, clip(v, max)]));
const list = (value: unknown) => (Array.isArray(value) ? value : []);
const shortWiki = (c: Context, pages: number, body: number): Context =>
  c.wiki
    ? {
        ...c,
        wiki: c.wiki
          .slice(0, pages)
          .map((p) =>
            String(p.body).length > body ? { ...p, body: clip(p.body, body), truncated: true } : p,
          ),
      }
    : c;
const shortSession = (c: Context, plan: number, branch: number): Context => ({
  ...c,
  currentSession: {
    ...c.currentSession,
    plan: clip(c.currentSession.plan, plan),
    ...(c.currentSession.branches
      ? { branches: list(c.currentSession.branches).map((b) => clipFields(b, branch)) }
      : {}),
  },
});
const steps: ((c: Context, prompt: string) => Context)[] = [
  // The plan is already the prompt (prepare, path).
  (c, prompt) =>
    c.currentSession.plan === prompt
      ? { ...c, currentSession: { ...c.currentSession, plan: '(The session plan is the prompt.)' } }
      : c,
  (c) => shortWiki(c, 40, 1000),
  (c) => ({
    ...c,
    savedDraftMaterial: list(c.savedDraftMaterial)
      .slice(0, 3)
      .map((card) => clipFields(card, 800)),
    priorSessions: list(c.priorSessions).map((s) => clipFields(s, 600)),
  }),
  (c) => shortSession(c, 40000, 600),
  (c) => shortWiki(c, 20, 700),
  (c) => shortSession(c, 24000, 300),
  (c) => ({ ...c, confirmedEvents: list(c.confirmedEvents).slice(-20) }),
  (c) => shortWiki(c, 10, 500),
  (c) => shortSession(c, 12000, 200),
];
function fit<T extends object>(context: T, prompt: string): T {
  const room = REQUEST_LIMIT - JSON.stringify(prompt).length;
  let fitted = context as unknown as Context;
  for (const step of steps) {
    if (JSON.stringify(fitted).length <= room) break;
    fitted = step(fitted, prompt);
  }
  return fitted as unknown as T;
}

// Who plays, for every task and never trimmed: the characters under Party, without their players' own names. They win over
// the campaign's description of its party, which one made from a guide starts with "Roster not yet entered".
function partyOf(campaign: Campaign): {
  party?: string;
  playerCharacters?: { name: string; level: number; notes?: string }[];
} {
  const characters = (memoryOf(campaign).roster || [])
    .filter((r) => r.name.trim())
    .map((r) => ({ name: r.name, level: r.level, notes: r.notes || undefined }));
  return characters.length
    ? {
        playerCharacters: characters,
        party: /\broster (?:is |has )?not (?:yet |been )*entered/i.test(campaign.party)
          ? undefined
          : campaign.party,
      }
    : { party: campaign.party };
}

// The context for every mode except campaign, which sends only the new campaign's own fields.
export function generationContext(
  campaign: Campaign,
  session: Session,
  mode: string,
  prompt: string,
  extra: Record<string, unknown> = {},
  more = '', // other text whose words pick what is relevant, such as attached notes
) {
  return fit(fullContext(campaign, session, mode, prompt, extra, more), prompt);
}
function fullContext(
  campaign: Campaign,
  session: Session,
  mode: string,
  prompt: string,
  extra: Record<string, unknown>,
  more: string,
) {
  const budget = budgets[mode] || fallback,
    memory = memoryOf(campaign);
  const query = [
    prompt,
    memory.planner.focus,
    session.title,
    atTable.has(mode)
      ? String((extra.currentScene as { notes?: string } | undefined)?.notes || '').slice(0, 4000)
      : session.plan.slice(0, 4000),
    more.slice(0, 20000),
  ].join(' ');
  const events = pick(campaign.events, (e) => e.text, query, budget.events, budget.recent);
  const others = campaign.sessions.filter((s) => s.id !== session.id);
  const sessions = pick(
    others,
    (s) => [s.title, s.summary, ...Object.values(s.debrief || {})].join(' '),
    query,
    budget.sessions,
    Math.ceil(budget.sessions / 2),
  );
  const cards = pickCards(campaign.cards, query, budget.cards);
  // A new path only needs to know which intentions are already covered; ask may be about any path, so it keeps them.
  const { ruleReferences, branches, ...rest } = session;
  const currentSession = atTable.has(mode)
    ? { title: session.title, summary: session.summary }
    : mode === 'path' || mode === 'assist'
      ? rest
      : mode === 'improvise'
        ? { ...rest, branches: branches.map((b) => ({ title: b.title, style: b.style })) }
        : { ...rest, branches };
  return {
    campaign: {
      name: campaign.name,
      premise: campaign.premise,
      tone: campaign.tone,
      ...partyOf(campaign),
      boundaries: campaign.boundaries,
      twist: campaign.twist,
      arc: campaign.arc,
      preferences: campaign.preferences,
    },
    currentSession,
    ...(mode === 'path' ? { existingPaths: branches.slice(0, 80).map((b) => b.title) } : {}),
    confirmedEvents: events,
    playerSignals: partySignals(campaign),
    ...(mode === 'assist'
      ? assistMemory(campaign, query, budget.pages)
      : memoryContext(campaign, false, query, budget.pages)),
    rulesReferences: ruleReferences || [],
    worldState: memory.playbook ? stateSummary(memory.playbook) : undefined,
    // The day in the story and what is due, once the DM keeps count (lib/game-days).
    inGameTime: memory.days && {
      now: timeName(memory.days),
      due: stillDue(campaign)
        .slice(0, 12)
        .map((d) => ({ what: d.text, when: whenDue(d, memory.days!) })),
    },
    savedDraftMaterial: cards,
    priorSessions: sessions.map((s) => ({
      title: s.title,
      summary: s.summary,
      done: s.done,
      debrief: s.debrief,
    })),
    contextSelection: {
      confirmedEvents: { included: events.length, total: campaign.events.length },
      priorSessions: { included: sessions.length, total: others.length },
      savedDraftMaterial: { included: cards.length, total: campaign.cards.length },
      method: 'The most recent entries, plus older ones whose words match this request',
    },
    ...extra,
  };
}
