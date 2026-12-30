import { useSyncExternalStore } from 'react';
import type { Campaign, Session } from './campaign';
import { memoryOf } from './memory';
import { isPossible, type Play } from './playbook';

// The play cards opened while a session was being run, kept per session on this computer, so leaving a scene (and the
// wrap-up) can ask about the ones that were never recorded. One the DM has said didn't happen is kept as "-<id>", so it
// isn't asked about again unless its card is opened again.
const key = (sessionId: string) => 'waypoint-opened:' + sessionId;
const none: string[] = [];
const kept = new Map<string, string[]>();
const listeners = new Set<() => void>();
export function openedPlays(sessionId: string): string[] {
  const have = kept.get(sessionId);
  if (have) return have;
  let ids = none;
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key(sessionId)) || '[]');
    if (Array.isArray(saved) && saved.length) ids = saved.filter((x) => typeof x === 'string');
  } catch {}
  kept.set(sessionId, ids);
  return ids;
}
const keep = (sessionId: string, ids: string[]) => {
  kept.set(sessionId, ids);
  try {
    if (ids.length) localStorage.setItem(key(sessionId), JSON.stringify(ids));
    else localStorage.removeItem(key(sessionId));
  } catch {}
  for (const tell of listeners) tell();
};
export function markOpened(sessionId: string, playId: string) {
  const ids = openedPlays(sessionId);
  if (!ids.includes(playId))
    keep(sessionId, [...ids.filter((id) => id !== '-' + playId), playId].slice(-200));
}
// The DM says these didn't happen.
export function notPlayed(sessionId: string, playIds: readonly string[]) {
  const rest = openedPlays(sessionId).filter(
    (id) => !playIds.includes(id) && !playIds.includes(id.slice(1)),
  );
  keep(sessionId, [...rest, ...playIds.map((id) => '-' + id)].slice(-200));
}
// The session is over.
export function forgetOpened(sessionId: string) {
  if (openedPlays(sessionId).length) keep(sessionId, none);
}
// A fight opened while the game ran, kept with them under its own name.
export const fightKey = (encounterId: string) => 'fight:' + encounterId;
const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => listeners.delete(tell);
};
export const useOpenedPlays = (sessionId: string) =>
  useSyncExternalStore(subscribe, () => openedPlays(sessionId));

// A play a session plan links to. Ids may have been renamed with the DM's text (Tongue → Heart).
export const playById = <T extends Play>(plays: readonly T[], id: string) =>
  plays.find((p) => p.id === id) || plays.find((p) => p.id === id.replace(/heart/g, 'tongue'));
// The plays the guide says a session can't do without: the links on its "Core tonight" line.
export function corePlays(plan: string) {
  const line = plan.match(/\*\*Core tonight:\*\*[^\n]*/)?.[0] || '';
  return [...line.matchAll(/\]\(play:([^)\s]+)\)/g)].map((m) => m[1]);
}
// Plays that may have happened without being recorded: the cards opened tonight, then the guide's core plays that are
// still possible, without the ones the DM said didn't happen. With a scene, only that scene's.
export function missedPlays(
  campaign: Campaign,
  session: Session,
  opened: readonly string[],
  scene = '',
  max = 6,
) {
  const pb = memoryOf(campaign).playbook,
    recorded = new Set(campaign.events.map((e) => e.branchId)),
    all = [...session.branches, ...(pb?.anytime || [])],
    core = corePlays(session.plan)
      .map((id) => playById(session.branches, id))
      .filter((p) => !!p && isPossible(pb, p)),
    out: Play[] = [];
  for (const p of [...opened.map((id) => playById(all, id)), ...core])
    if (
      p &&
      !recorded.has(p.id) &&
      !opened.includes('-' + p.id) &&
      !out.includes(p) &&
      (!scene || (p.scene || '') === scene)
    )
      out.push(p);
  return out.slice(0, max);
}
