// "Last we left off": a recap draft for the start of a session, from what the table recorded in the session before.
// Half of long-running actual-play tables open with a recap, and a good one names what was lost plainly (docs/actual-play-study.md).
// Everything here is the DM's own record: recorded outcomes, table markers, the Memory ledger and the Bargain log.
import type { Campaign } from './campaign';
import { saidTwice } from './fought';
import { guestsOf, personOn } from './made-up';
import { memoryOf, type Memory } from './memory';
import { rewardLines } from './rewards';
import { nextScene, sessionScenes } from './scene-now';

type Recap = { happened: string[]; got: string[]; lost: string[]; owed: string[] };
const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const unique = (list: string[]) => [...new Set(list.map((t) => t.trim()).filter(Boolean))];

// What the DM made of a night at Wrap up (lib/write-up).
export type Night = NonNullable<Memory['nights']>[number];
export const nightOf = (c: Campaign, sessionId: string): Night =>
  memoryOf(c).nights?.find((n) => n.sessionId === sessionId) || { sessionId };

export function lastWeLeftOff(campaign: Campaign, sessionId: string): Recap {
  const m = memoryOf(campaign),
    // What the DM kept out of the players' recap isn't read out to them either.
    { tell } = nightOf(campaign, sessionId),
    twice = saidTwice(campaign, sessionId),
    told = (x: { id: string }) => tell?.[x.id] !== false && !twice.has(x.id),
    markers = (m.markers || []).filter((k) => k.sessionId === sessionId && told(k)),
    noted = (kind: string) => markers.filter((k) => k.kind === kind && k.text.trim());
  return {
    happened: unique([
      ...campaign.events.filter((e) => e.sessionId === sessionId && told(e)).map((e) => e.text),
      ...noted('Important moment').map((k) => k.text),
    ]),
    got: rewardLines(campaign, sessionId),
    lost: unique([
      ...(m.ledger || [])
        .filter((l) => l.sessionId === sessionId)
        .map(
          (l) =>
            `${l.character || 'The party'}: ${l.what} (${l.kind === 'Toll' && l.bell ? l.bell + '’s Toll' : l.kind})`,
        ),
      ...markers
        .filter((k) => k.kind === 'Heavy moment')
        .map(
          (k) => k.text.trim() || `A heavy moment you marked at ${clock(k.created)}, with no note`,
        ),
    ]),
    owed: unique([
      ...noted('Promise').map((k) => k.text),
      ...(m.bargains || [])
        .filter((b) => b.sessionId === sessionId && b.status === 'Open')
        .map((b) => `${b.with}: ${b.terms}`),
    ]),
  };
}

export const recapEmpty = (r: Recap) =>
  !r.happened.length && !r.got.length && !r.lost.length && !r.owed.length;

// Plain text to read from or paste into the player handouts.
export function recapText(r: Recap) {
  const part = (title: string, list: string[]) =>
    list.length ? title + '\n' + list.map((t) => '- ' + t).join('\n') : '';
  return [
    part('Last we left off', r.happened),
    part('What they got', r.got),
    part('What it cost', r.lost),
    part('Still owed', r.owed),
  ]
    .filter(Boolean)
    .join('\n\n');
}

// "Old Meg, the ferrywoman", for somebody made up at the table.
export function nameAndRole(page: Parameters<typeof personOn>[0]) {
  const { who } = personOn(page);
  return page.title + (who ? ', ' + who.replace(/^The\b/, 'the') : '');
}

// What the DM left for themself last time: where the party is headed and the night stopped, the wrap-up reflections, who
// was made up on the night, and the open Follow up markers.
// Not read aloud; the prep brief shows it under the recap, and the wrap-up previews it.
type CarryOver = { notes: [string, string][]; followUps: string[] };
export function carryOver(campaign: Campaign, sessionId: string): CarryOver {
  const session = campaign.sessions.find((s) => s.id === sessionId),
    d = session?.debrief,
    played = nightOf(campaign, sessionId).scenes || [],
    last = played.at(-1) || '',
    // Where the night stopped says something only when the plan went on.
    stopped =
      session && last && nextScene(sessionScenes(session), last, new Set(played)) ? last : '',
    people = guestsOf(campaign, sessionId).map(({ page }) => nameAndRole(page));
  return {
    notes: (
      [
        ['They’re headed for', d?.headed || ''],
        ['You stopped in', stopped],
        ['What worked', d?.remember || ''],
        ['Open questions', d?.openQuestions || ''],
        ['Next time', d?.nextFocus || ''],
        ['New people', people.join('. ')],
      ] as [string, string][]
    ).filter(([, t]) => t.trim()),
    followUps: unique(
      (memoryOf(campaign).markers || [])
        .filter((k) => k.sessionId === sessionId && k.kind === 'Follow up')
        .map((k) => k.text.trim() || `A follow-up you marked at ${clock(k.created)}, with no note`),
    ),
  };
}
