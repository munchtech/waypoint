import type { Campaign, Session } from './campaign';
import { playFights, sessionEncounters } from './combat';
import { memoryOf } from './memory';
import { fightKey } from './opened-plays';
import type { Encounter } from './playbook';
import { jotDown, type Stamp } from './record-play';

// The night's fights in the record. One run in Foundry is written down as it starts, once a night; one that was only
// opened here is asked about at Wrap up. A card that leads to the fight says it better, so its line stands for both.

export const foughtText = (title: string) => 'They fought: ' + title.replace(/[.!?]$/, '') + '.';
const recorded = (c: Campaign, sessionId: string) =>
  c.events.filter((e) => e.sessionId === sessionId);
// The fights the cards recorded in a session lead to.
function byCard(c: Campaign, sessionId: string): Encounter[] {
  const pb = memoryOf(c).playbook,
    done = new Set(recorded(c, sessionId).flatMap((e) => e.branchId || [])),
    tonight = sessionEncounters(pb, sessionId);
  return [...c.sessions.flatMap((s) => s.branches), ...(pb?.anytime || [])]
    .filter((p) => done.has(p.id))
    .flatMap((p) => playFights(p, tonight, pb));
}
export const wasFought = (c: Campaign, sessionId: string, fight: Encounter) =>
  recorded(c, sessionId).some((e) => e.text === foughtText(fight.title)) ||
  byCard(c, sessionId).some((x) => x.id === fight.id);
// The lines about a fight that a card's own line already covers.
export function saidTwice(c: Campaign, sessionId: string): Set<string> {
  const texts = new Set(byCard(c, sessionId).map((f) => foughtText(f.title)));
  return new Set(
    recorded(c, sessionId)
      .filter((e) => !e.branchId && texts.has(e.text))
      .map((e) => e.id),
  );
}
export const recordFight = (c: Campaign, sessionId: string, fight: Encounter, stamp: Stamp) =>
  wasFought(c, sessionId, fight)
    ? c
    : jotDown(c, foughtText(fight.title), sessionId, stamp, 'Combat');
// The fights opened while the game ran that nothing says happened.
export const fightsLeft = (c: Campaign, session: Session, opened: readonly string[]) =>
  (memoryOf(c).playbook?.encounters || []).filter(
    (f) => opened.includes(fightKey(f.id)) && !wasFought(c, session.id, f),
  );
