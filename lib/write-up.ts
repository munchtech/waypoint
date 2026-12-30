import type { Campaign, Event, Session } from './campaign';
import { saidTwice } from './fought';
import { firstDays, withDays } from './game-days';
import { guestsOf } from './made-up';
import { memoryOf } from './memory';
import { isKept, isSceneKept, keepable, keepScene, keptFor } from './kept-plays';
import type { Play } from './playbook';
import { nameAndRole, nameOf, nightOf, type Night } from './recap';
import { rewardLines } from './rewards';
import { byPlan, nextScene, numbered, sceneStates, sessionScenes, type Visit } from './scene-now';
import { doings, scenePages, type ScenePage } from './scene-page';

// The night, written up. Wrap up opens with what Waypoint took down as it was played, scene by scene, for the DM to
// check. From that come the recap the players get and what the next session's prep starts with. None of it is asked of AI,
// and nothing goes to the players until the DM sends it.

export function setNight(
  c: Campaign,
  sessionId: string,
  change: Partial<Omit<Night, 'sessionId'>>,
): Campaign {
  const m = memoryOf(c),
    night = { ...nightOf(c, sessionId), ...change },
    rest = (m.nights || []).filter((n) => n.sessionId !== sessionId);
  return { ...c, memory: { ...m, nights: [...rest, night].slice(-400) } };
}

export type NightLine = {
  id: string;
  at: number;
  scene: string;
  text: string;
  // What it is, when it isn't something recorded: "New", "Promise", "Follow up".
  kind: string;
  event?: Event;
  // The page of somebody made up on the night.
  person?: string;
  // Whether the players' recap says it, and whether there are words to say.
  tell: boolean;
  words: boolean;
};
// What the players are told without being asked for: a follow-up, a ruling or what a moment meant is the DM's own.
const told = new Set(['', 'New', 'Important moment', 'Promise']);
export function nightLines(c: Campaign, session: Session, visits: readonly Visit[]): NightLine[] {
  const m = memoryOf(c),
    { tell } = nightOf(c, session.id),
    twice = saidTwice(c, session.id),
    sceneOf = new Map(session.branches.map((p) => [p.id, p.scene])),
    // The scene a line names itself: "They charm her (Tea at Mother Sallow's)."
    titled = new Map(
      [...visits.map((v) => v.scene), ...sessionScenes(session)].map((s) => [sceneTitle(s), s]),
    ),
    named = (text: string) => titled.get(text.match(/\(([^()]+)\)\.?$/)?.[1] || ''),
    // The scene the table was in then.
    sceneAt = (at: number) => (visits.findLast((v) => v.at <= at) || visits[0])?.scene || '',
    line = (
      l: Pick<NightLine, 'id' | 'text' | 'kind' | 'event' | 'person'> & {
        date: string;
        scene?: string;
      },
    ): NightLine => {
      const at = Date.parse(l.date) || 0,
        words = !!l.text.trim();
      return {
        id: l.id,
        at,
        scene: named(l.text) || l.scene || sceneAt(at),
        text: l.text.trim(),
        kind: l.kind,
        event: l.event,
        person: l.person,
        words,
        tell: words && (tell?.[l.id] ?? told.has(l.kind)),
      };
    };
  return [
    ...c.events
      .filter((e) => e.sessionId === session.id && !twice.has(e.id))
      .map((e) =>
        line({
          id: e.id,
          text: e.text,
          kind: '',
          date: e.date,
          event: e,
          scene: e.branchId && sceneOf.get(e.branchId),
        }),
      ),
    ...(m.markers || [])
      .filter((k) => k.sessionId === session.id)
      .map((k) => line({ id: k.id, text: k.text, kind: k.kind, date: k.created })),
    ...guestsOf(c, session.id).map(({ guest, page }) =>
      line({
        id: page.id,
        text: nameAndRole(page),
        kind: 'New',
        date: guest.date,
        person: page.id,
        scene: guest.scene,
      }),
    ),
  ].sort((a, b) => a.at - b.at);
}
export const tellIt = (c: Campaign, sessionId: string, id: string, on: boolean) =>
  setNight(c, sessionId, { tell: { ...nightOf(c, sessionId).tell, [id]: on } });

const MINUTE = 60000;
// Where the table has been from the start of the night. A scene it passed before Waypoint kept count has no time of its
// own: it starts with the first card recorded in it, after the scene before.
export function wholeNight(
  c: Campaign,
  session: Session,
  scenes: readonly string[],
  now: string,
  visits: readonly Visit[],
  clock = Date.now(),
): Visit[] {
  const states = sceneStates(scenes, now, visits),
    been = new Set(visits.map((v) => v.scene)),
    passed = now
      ? scenes.filter((s) => !been.has(s) && ['now', 'played'].includes(states.get(s) || ''))
      : [],
    sceneOf = new Map(session.branches.map((p) => [p.id, p.scene])),
    lines = c.events
      .filter((e) => e.sessionId === session.id)
      .map((e) => ({ at: Date.parse(e.date) || clock, scene: sceneOf.get(e.branchId || '') })),
    first = (of: typeof lines) => Math.min(...of.map((l) => l.at)),
    until = visits.length ? visits[0].at : Infinity;
  let at = Math.min(until, first(lines), clock) - (passed.length + 1) * MINUTE;
  return [
    ...passed.map((scene, i) => {
      const own = first(lines.filter((l) => l.scene === scene));
      at = Math.max(at + MINUTE, own < Infinity ? own - 1 : 0);
      at = Math.min(at, until - (passed.length - i) * MINUTE);
      return { scene, at };
    }),
    ...visits,
  ];
}
// The scenes the table played, by where it has been, in the order it got to them.
export function scenesPlayed(
  scenes: readonly string[],
  now: string,
  visits: readonly Visit[],
): string[] {
  const all = [...new Set([...scenes, ...visits.map((v) => v.scene)])],
    states = sceneStates(all, now, visits);
  return [...new Set(visits.map((v) => v.scene))].filter((s) =>
    ['now', 'played'].includes(states.get(s) || ''),
  );
}
// The lines under their scenes: the ones played, in that order, then any other a line belongs to.
export function byScene(lines: readonly NightLine[], played: readonly string[], plan: string) {
  const more = [...new Set(lines.map((l) => l.scene))]
    .filter((s) => !played.includes(s))
    .sort(byPlan(plan));
  return [...played, ...more].map((scene) => ({
    scene,
    lines: lines.filter((l) => l.scene === scene),
  }));
}
// "Tea at Mother Sallow's" for "Scene 2: Tea at Mother Sallow's (optional)".
export const sceneTitle = (scene: string) =>
  scene
    .replace(/^(?:scene|part|act)\s+[\dA-Z]+[a-z]?\s*[:.]\s*/i, '')
    .replace(/\s*\(optional\)\s*$/i, '');

// A line as the players would hear it. The DM's record calls the party "they", which is "you" to them; "them" and
// "their" can be the party too, by who the sentence is about.
const labels =
    /^(?:cold open|side dungeon|social contest|puzzle|skill challenge|chase|heist|downtime|verdict|the loud route|personal beat(?: \([^)]*\))?):\s*/i,
  // What the DM's cards say in brackets about the game rather than the story.
  gameWords =
    /\s*\([^()]*\b(?:act [ivx\d]+|beat|clock|DC \d+|lair|optional|rounds?|XP|CR \d+)\b[^()]*\)/gi,
  // Somebody else there is more than one of: "the guards", "two riders".
  others =
    /\b(?:the|some|two|three|four|five|six|both|all|these|those|other)\s+(?:\p{L}+\s+)?\p{L}*(?:[^\Wsui]s|men|folk|people|children)(?![\p{L}])/iu,
  keepCase = (from: string, to: string) => (/^[A-Z]/.test(from) ? capital(to) : to),
  capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
export function toPlayers(said: string, card = false) {
  const line = said
    .trim()
    .replace(labels, '')
    .replace(gameWords, '')
    .replace(/^treasure:\s*/i, 'They find ');
  return line
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => {
      const s = capital(sentence);
      if (/^They\b/.test(s))
        return (
          s
            // "They ask the guards what they want": the last is the guards.
            .replace(/(\b(?:who|what|where|why|how|when)\s+)?\bthey\b/gi, (all, asks, at) =>
              asks && others.test(s.slice(0, at))
                ? all
                : all.replace(/they$/i, (w: string) => keepCase(w, 'you')),
            )
            // Whoever they do it to is "them"; what they do it with is theirs, unless it is somebody else's just named.
            .replace(
              /(\bthe\s+\S*(?:[^\Wsu]s|men|folk|people|children))?(\s+)their(s?)\b/g,
              (all, other, gap, s) => (other ? all : gap + 'your' + s),
            )
        );
      // In the DM's own words, "them" after somebody else was named may be those.
      if (!card && others.test(line)) return s;
      const theirs = /^(?:The|An?|Some|Two|Three)\b/.test(s);
      return s
        .replace(/\bthey\b/gi, (w) => keepCase(w, 'you'))
        .replace(/\bthem\b/g, 'you')
        .replace(/\bthemselves\b/g, 'yourselves')
        .replace(/\btheir(s?)\b/g, (all, s) => (theirs ? all : 'your' + s));
    })
    .join(' ');
}
const stop = (t: string) => (/[.!?…”"]$/.test(t) ? t : t + '.'),
  learnt = /^They learned:\s*/i,
  // "The port: you ask for payment."
  under = (title: string, said: string) =>
    title ? title + ': ' + said.replace(/^(?:You|The|An?)\b/, (w) => w.toLowerCase()) : said;

// The recap for the players, from the lines the DM left ticked: what happened, a paragraph a scene; then what they
// learned, got, lost and owe; then where they are headed. Its first line is its heading. Nothing to tell, no recap.
export function playersRecap(c: Campaign, session: Session, visits: readonly Visit[]): string {
  const m = memoryOf(c),
    lines = nightLines(c, session, visits).filter((l) => l.tell),
    of = (kind: string) => lines.filter((l) => l.kind === kind).map((l) => l.text),
    list = (title: string, items: readonly string[]) =>
      items.length ? title + '\n' + [...new Set(items)].map((t) => '- ' + t).join('\n') : '';
  const said = lines.filter((l) => !['Promise', 'Heavy moment'].includes(l.kind)),
    story = byScene(
      said.filter((l) => !learnt.test(l.text)),
      [...new Set(visits.map((v) => v.scene))],
      session.plan,
    )
      .filter((g) => g.lines.length)
      .map(({ scene, lines }) => {
        const title = sceneTitle(scene);
        return under(
          title,
          lines
            .map((l) =>
              stop(
                l.kind === 'New'
                  ? 'You meet ' + l.text
                  : toPlayers(l.text.replace(' (' + title + ')', ''), !!l.event?.branchId),
              ),
            )
            .join(' '),
        );
      }),
    headed = session.debrief?.headed?.trim() || '';
  const parts = [
    ...story,
    list(
      'You learned',
      said
        .filter((l) => learnt.test(l.text))
        .map((l) => {
          const t = l.text.replace(learnt, '').replace(/\.$/, '');
          return t.charAt(0).toUpperCase() + t.slice(1);
        }),
    ),
    list('You got', rewardLines(c, session.id)),
    list('What it cost you', [
      ...(m.ledger || [])
        .filter((l) => l.sessionId === session.id)
        .map((l) => (l.character ? l.character + ': ' : '') + l.what),
      ...of('Heavy moment'),
    ]),
    list('You still owe', [
      ...of('Promise'),
      ...(m.bargains || [])
        .filter((b) => b.sessionId === session.id && b.status === 'Open')
        .map((b) => b.with + ': ' + b.terms),
    ]),
    headed && stop('Next time: ' + headed),
  ].filter(Boolean);
  return parts.length ? [nameOf(c, session.id), ...parts].join('\n\n').slice(0, 6000) : '';
}

// The recap as it stands: made from the lines until the DM or Claude writes over it. `stale` is when the lines have
// changed since.
const mark = (text: string) => {
  let n = 5381;
  for (let i = 0; i < text.length; i++) n = (Math.imul(n, 33) ^ text.charCodeAt(i)) >>> 0;
  return n.toString(36);
};
export function recapOf(c: Campaign, session: Session, visits: readonly Visit[]) {
  const made = playersRecap(c, session, visits),
    { recap, base } = nightOf(c, session.id);
  return {
    made,
    text: recap ?? made,
    written: recap !== undefined,
    stale: recap !== undefined && base !== mark(made),
  };
}
// Null goes back to the one made from the lines. `from` is the one it was written from, for a reply that took a while.
export const writeRecap = (
  c: Campaign,
  session: Session,
  visits: readonly Visit[],
  recap: string | null,
  from = playersRecap(c, session, visits),
) =>
  setNight(
    c,
    session.id,
    recap === null
      ? { recap: undefined, base: undefined }
      : { recap: recap.slice(0, 6000), base: mark(from) },
  );
// What Claude is told when it writes the recap: only what the players may hear, never the plan or the wiki.
export const taleContext = (c: Campaign) => ({
  campaign: {
    name: c.name,
    tone: c.tone,
    boundaries: c.boundaries,
    playerCharacters: (memoryOf(c).roster || [])
      .filter((r) => r.name.trim())
      .map((r) => ({ name: r.name, level: r.level })),
  },
});

// A line added afterwards goes at the end of its scene, not at the end of the night.
export function dateIn(
  c: Campaign,
  session: Session,
  visits: readonly Visit[],
  scene: string,
  now = Date.now(),
): string {
  const inScene = (at: number) =>
      (visits.findLast((v) => v.at <= at) || visits[0])?.scene === scene,
    last = nightLines(c, session, visits).findLast((l) => l.scene === scene && inScene(l.at + 1)),
    visit = visits.findLast((v) => v.scene === scene),
    at = [last && last.at + 1, visit && visit.at + 1].find((t) => t && inScene(t));
  return new Date(at || now).toISOString();
}
// What the plan had them do in a scene, for one nothing was written down in: its choices, each as it would be recorded.
export function mayHaveDone(page: ScenePage, cards: readonly Play[]) {
  const group = page.groups.find((g) => g.title === 'If they…') || page.groups[0];
  return (group?.items || []).slice(0, 8).map((choice) => {
    const { text, play } = doings(page, choice, cards).did;
    return { label: choice.label.replace(/[.!?:]$/, ''), text, play };
  });
}

// Where they may be headed: the next scene they didn't get to, then the next session.
export function headings(c: Campaign, session: Session, played: readonly string[]) {
  const scenes = sessionScenes(session),
    after = c.sessions[c.sessions.findIndex((s) => s.id === session.id) + 1],
    next = played.length ? nextScene(scenes, played.at(-1)!, new Set(played)) : '';
  return [
    ...new Set(
      [
        next && sceneTitle(next),
        after && after.title.replace(/^Sessions?\s+[\dA-Z]+\s*[:.·]\s*/i, ''),
      ]
        .map((t) => (t || '').trim().slice(0, 300))
        .filter(Boolean),
    ),
  ];
}

export type LeftOver = { scene: string; plays: Play[]; keep: boolean };
// The scenes nobody got to, each kept for next time unless it is one the plan could do without: an optional one, or a
// side branch that didn't come up. Until the night is closed nothing says they are kept but this.
export function leftOver(
  c: Campaign,
  session: Session,
  opened: readonly string[],
  played: readonly string[],
): { scenes: LeftOver[]; cards: Play[] } {
  const { scenes, cards } = keepable(c, session, opened, new Set(played)),
    { leave } = nightOf(c, session.id),
    optional = new Set(
      scenePages(session)
        .filter((p) => p.optional)
        .map((p) => p.scene),
    ),
    plain = !sessionScenes(session).some(numbered);
  return {
    scenes: scenes.map((g) => ({
      ...g,
      keep:
        isSceneKept(c, session.id, g.scene) ||
        (g.plays.length > 0 && g.plays.every((p) => isKept(c, p.id))) ||
        (!session.done &&
          played.length > 0 &&
          !!g.scene &&
          !leave?.includes(g.scene) &&
          !optional.has(g.scene) &&
          (plain || numbered(g.scene))),
    })),
    cards,
  };
}
// The DM's word on one of them.
export function keepLeft(c: Campaign, session: Session, g: LeftOver, on: boolean): Campaign {
  const leave = (nightOf(c, session.id).leave || []).filter((s) => s !== g.scene);
  return setNight(keepScene(c, session.id, g, on), session.id, {
    leave: on ? leave : [...leave, g.scene],
  });
}

// The night is over: what was left is kept, the scenes played are written down, and a scene kept from before that came
// up tonight has had its turn. So has one of tonight's own, kept when the night was closed too early. The campaign's day,
// worked out from the first night's scenes until the DM sets it, is written down too: the next night goes on from it.
export function closeNight(
  c: Campaign,
  session: Session,
  opened: readonly string[],
  played: readonly string[],
): Campaign {
  let next = c;
  for (const g of leftOver(c, session, opened, played).scenes)
    if (g.keep && !isSceneKept(c, session.id, g.scene)) next = keepScene(next, session.id, g, true);
  const over = [
    ...keptFor(c, session).filter((g) => g.whole && !g.waits),
    ...played
      .filter((s) => isSceneKept(c, session.id, s))
      .map((scene) => ({ from: session, scene })),
  ];
  for (const { from, scene } of over)
    if (played.includes(scene))
      next = keepScene(
        next,
        from.id,
        { scene, plays: from.branches.filter((p) => p.scene === scene) },
        false,
      );
  next = setNight(next, session.id, { scenes: [...played] });
  if (played.length && !memoryOf(c).days && c.sessions[0]?.id === session.id) {
    const wheres = scenePages(session)
      .filter((p) => played.includes(p.scene))
      .map((p) => p.where);
    next = withDays(next, firstDays(session.id, wheres));
  }
  return {
    ...next,
    sessions: next.sessions.map((s) => (s.id === session.id ? { ...s, done: true } : s)),
  };
}
