// What each character got in a session: gold, items and Heroic Inspiration, filled in at Wrap up from what the cards
// played tonight say, then sent to the Foundry sheets in one go (memory.rewards). Once on a sheet a row is not sent
// again, so a correction is made in Foundry.
import { uid, type Campaign, type Session } from './campaign';
import { memoryOf } from './memory';
import type { Play } from './playbook';

export type Reward = NonNullable<ReturnType<typeof memoryOf>['rewards']>[number];
export type RewardPatch = Partial<Pick<Reward, 'gp' | 'items' | 'inspiration'>>;
type Member = { id: string; name: string };
// The most gold one row can hold (rewardSchema).
const GP_LIMIT = 1000000;

const blank = (sessionId: string, m: Member): Reward => ({
  id: '',
  sessionId,
  character: m.id,
  name: m.name,
  gp: 0,
  items: '',
  inspiration: '',
});
export const rewardEmpty = (r: Reward) => !r.gp && !r.items.trim() && !r.inspiration;
const savedFor = (c: Campaign, sessionId: string) =>
  (memoryOf(c).rewards || []).filter((r) => r.sessionId === sessionId);

// One row per party member: the saved one, or an empty one; then saved rows of characters no longer in the party.
export function rewardRows(c: Campaign, sessionId: string): Reward[] {
  const saved = savedFor(c, sessionId),
    roster = memoryOf(c).roster || [];
  return [
    ...roster.map(
      (m) =>
        saved.find((r) => r.character === m.id) || blank(sessionId, { id: m.id, name: m.name }),
    ),
    ...saved.filter((r) => !roster.some((m) => m.id === r.character)),
  ];
}

export function setReward(
  c: Campaign,
  sessionId: string,
  member: Member,
  patch: RewardPatch,
): Campaign {
  const m = memoryOf(c),
    all = m.rewards || [],
    old = all.find((r) => r.sessionId === sessionId && r.character === member.id);
  if (old?.sent) return c;
  const row: Reward = { ...(old || blank(sessionId, member)), ...patch, name: member.name };
  row.gp = Math.max(-GP_LIMIT, Math.min(GP_LIMIT, Math.trunc(row.gp) || 0));
  row.id = old?.id || uid();
  const rest = all.filter((r) => r !== old);
  return {
    ...c,
    memory: { ...m, rewards: rewardEmpty(row) ? rest : [...rest, row].slice(-2000) },
  };
}

// Gold shared evenly by the party, on top of what each already has. What doesn't divide is left over for the table.
export function splitGold(c: Campaign, sessionId: string, total: number) {
  const party = memoryOf(c).roster || [],
    each = party.length ? Math.trunc(total / party.length) : 0;
  return {
    each,
    left: total - each * party.length,
    campaign: party.reduce((at, m) => {
      const gp = savedFor(at, sessionId).find((r) => r.character === m.id)?.gp || 0;
      return setReward(at, sessionId, m, { gp: gp + each });
    }, c),
  };
}
export const inspireParty = (c: Campaign, sessionId: string) =>
  (memoryOf(c).roster || []).reduce(
    (at, m) => setReward(at, sessionId, m, { inspiration: 'Gained' }),
    c,
  );

export const splitItems = (text: string) =>
  text
    .split(/[,;\n]/)
    .map((t) => t.trim().slice(0, 120))
    .filter(Boolean)
    .slice(0, 12);

const signed = (gp: number) => (gp > 0 ? '+' + gp : '−' + Math.abs(gp)) + ' gp';
// "Kreech: +12 gp, the ferryman's oar, Heroic Inspiration", for the recap and the chronicle.
export function rewardLine(r: Reward) {
  const parts = [
    r.gp ? signed(r.gp) : '',
    ...splitItems(r.items),
    r.inspiration === 'Gained' ? 'Heroic Inspiration' : '',
    r.inspiration === 'Used' ? 'used Heroic Inspiration' : '',
  ].filter(Boolean);
  return parts.length ? r.name + ': ' + parts.join(', ') : '';
}
export const rewardLines = (c: Campaign, sessionId: string) =>
  savedFor(c, sessionId).map(rewardLine).filter(Boolean);

// The rows still to go to Foundry, as the bridge's rewards command. A character imported from Foundry is found by its
// actor id, any other by name.
export function rewardCommand(rows: readonly Reward[]) {
  return {
    type: 'rewards',
    list: rows
      .filter((r) => !r.sent && !rewardEmpty(r))
      .map((r) => ({
        actor: r.character.startsWith('fvtt-') ? r.character.slice(5) : '',
        name: r.name,
        gp: r.gp,
        items: splitItems(r.items),
        inspiration: r.inspiration === 'Gained' ? true : r.inspiration === 'Used' ? false : null,
      })),
  };
}
export function markSent(
  c: Campaign,
  sessionId: string,
  names: readonly string[],
  at: string,
): Campaign {
  const m = memoryOf(c);
  return {
    ...c,
    memory: {
      ...m,
      rewards: (m.rewards || []).map((r) =>
        r.sessionId === sessionId && !r.sent && names.includes(r.name) ? { ...r, sent: at } : r,
      ),
    },
  };
}

// Sentences from tonight's recorded cards that hand something out: gold, items, Heroic Inspiration.
const GIVES =
  /\b\d[\d,]*\s?(?:gp|sp|pp|cp|gold)\b|\bInspiration\b|\btreasure\b|\bpotions?\b|\bscrolls?\b|\+[1-3]\b|\bmagic item|\breward|\bpays?\b|\bpurse\b|\bcoins?\b/i;
const plainText = (t: string) =>
  t
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`>#]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
export function rewardHints(c: Campaign, session: Session, max = 10) {
  const pb = memoryOf(c).playbook,
    all: Play[] = [...c.sessions.flatMap((s) => s.branches), ...(pb?.anytime || [])],
    out: { play: string; text: string }[] = [];
  for (const e of c.events.filter((x) => x.sessionId === session.id && x.branchId)) {
    const p = all.find((x) => x.id === e.branchId);
    if (!p) continue;
    const text = [p.readAloud, p.response, p.consequence, p.later || ''].join('\n');
    for (const s of text.split(/(?<=[.!?])\s+|\n+/)) {
      const t = plainText(s);
      if (t && GIVES.test(t) && !out.some((h) => h.text === t))
        out.push({ play: p.title, text: t.length > 240 ? t.slice(0, 239) + '…' : t });
      if (out.length >= max) return out;
    }
  }
  return out;
}
