import type { WikiPage } from './memory';
import type { StandingStep } from './playbook-schema';

// How a faction regards the party, from −3 (enemies) to +3 (allies), with a short log of what moved it.
export const standingLevels = [
  'Enemies',
  'Hostile',
  'Wary',
  'Neutral',
  'Friendly',
  'Trusted',
  'Allied',
] as const;
export const standingMin = -3,
  standingMax = 3;
const standingLogLimit = 40;
type Standing = NonNullable<WikiPage['standing']>;
type StandingChange = Standing['log'][number];

const clamp = (v: number) => Math.max(standingMin, Math.min(standingMax, Math.round(v)));
export const standingLabel = (value: number) => standingLevels[clamp(value) - standingMin];
export const signed = (n: number) => (n > 0 ? '+' + n : n < 0 ? '−' + -n : '0');
export const standingOf = (page: Pick<WikiPage, 'standing'>): Standing =>
  page.standing || { value: 0, log: [] };

// Move a faction's standing by `delta` steps (or set it with `to`), newest change first. A change that would not move it
// (already at the end of the scale) is not logged.
export function shiftStanding(
  standing: Standing | undefined,
  change: { delta?: number; to?: number; reason?: string; sessionId?: string },
  date: string,
): Standing {
  const now = standing || { value: 0, log: [] },
    value = clamp(change.to ?? now.value + (change.delta || 0)),
    delta = value - now.value;
  if (!delta) return now;
  const entry: StandingChange = {
    delta,
    value,
    reason: (change.reason || '').trim().slice(0, 300),
    date,
  };
  if (change.sessionId) entry.sessionId = change.sessionId;
  return { value, log: [entry, ...now.log].slice(0, standingLogLimit) };
}

// "Friendly (+1)".
export const standingText = (value: number) =>
  standingLabel(value) + ' (' + signed(clamp(value)) + ')';

// A play's standing steps against the campaign's faction pages, as the review shows them: from and to. A step for a page
// the campaign does not have, or one that would not move (already at the end of the scale), is left out.
export function resolveStanding(pages: WikiPage[], steps: StandingStep[] | undefined) {
  return (steps || []).flatMap((s) => {
    const page = pages.find((p) => p.id === s.page);
    if (!page) return [];
    const from = standingOf(page).value,
      to = clamp(from + s.add);
    return from === to ? [] : [{ page: page.id, from, to }];
  });
}
// The pages with those steps made, each logged with the play as its reason.
export function applyStanding(
  pages: WikiPage[],
  moves: { page: string; from: number; to: number }[],
  meta: { reason: string; sessionId?: string },
  date: string,
) {
  if (!moves.length) return pages;
  return pages.map((p) => {
    const m = moves.find((x) => x.page === p.id);
    return m
      ? { ...p, standing: shiftStanding(p.standing, { delta: m.to - m.from, ...meta }, date) }
      : p;
  });
}
// Takes back the steps made at `date`: each faction goes back by that much, and the line leaves its log.
export function undoStanding(pages: WikiPage[], date: string) {
  if (!pages.some((p) => p.standing?.log.some((l) => l.date === date))) return pages;
  return pages.map((p) => {
    const made = p.standing?.log.find((l) => l.date === date);
    if (!p.standing || !made) return p;
    const value = clamp(p.standing.value - made.delta),
      log = p.standing.log.filter((l) => l !== made);
    return { ...p, standing: value || log.length ? { value, log } : undefined };
  });
}
