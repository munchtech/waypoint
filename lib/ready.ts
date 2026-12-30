import type { Campaign, Session } from './campaign';
import { creatureByName, pageCreatures, sessionEncounters } from './combat';
import { bestiaryOf } from './homebrew';
import { withGuests } from './made-up';
import type { CampaignMap } from './maps';
import { draftPage, memoryOf, type Memory } from './memory';
import { isPossible, type Playbook } from './playbook';
import { linkedMap, sceneMapFor } from './scene-maps';
import { sceneShort, sessionScenes } from './scene-now';
import { samePerson, scenePages } from './scene-page';
import { artFor, words } from './token-art';
import { mentionIndex, splitMentions } from './wiki-mentions';

// What a session still needs before it is played, for the top of Prep: a map for each of its scenes, and a stat block and
// a picture for whoever is in its scenes and its fights. None of it is a must: what the DM says isn't needed isn't asked
// for again.
export type Lack = {
  name: string;
  // Where they come up, the fights first.
  where: string[];
  fight: boolean;
  about: string;
  // Their wiki page.
  page?: string;
};
// `guessed` is a map found by its name, and `needed` is false where the DM says there is none.
export type SceneMap = { scene: string; map?: CampaignMap; guessed: boolean; needed: boolean };
export type Ready = { maps: SceneMap[]; stats: Lack[]; pictures: Lack[]; people: number };
type Who = Lack & { stats: boolean; picture: boolean };

// The everyday people of the rules library, for somebody with no numbers of their own.
export const everyday: [string, string][] = [
  ['Commoner', '0'],
  ['Guard', '1/8'],
  ['Noble', '1/8'],
  ['Bandit', '1/8'],
  ['Cultist', '1/8'],
  ['Scout', '1/2'],
  ['Tough', '1/2'],
  ['Spy', '1'],
  ['Pirate', '1'],
  ['Priest', '2'],
  ['Druid', '2'],
  ['Berserker', '2'],
  ['Bandit Captain', '2'],
  ['Knight', '3'],
  ['Warrior Veteran', '3'],
  ['Mage', '6'],
];
const basesOf = (base: string) =>
    base
      .split('+')
      .map((b) => b.trim())
      .filter(Boolean),
  fightsOf = (pb: Playbook | undefined, sessionId: string) =>
    sessionEncounters(pb, sessionId).filter((e) => isPossible(pb, e));
// The library creatures the session's fights are run with, to ask the library whether it has them.
export const libraryNames = (c: Campaign, sessionId: string) => [
  ...new Set(
    fightsOf(memoryOf(c).playbook, sessionId).flatMap((e) =>
      e.creatures.filter((x) => !x.statblock).flatMap((x) => basesOf(x.base)),
    ),
  ),
];
const key = (kind: 'stats' | 'picture', name: string) => kind + ':' + words(name);

export function readyFor(
  c: Campaign,
  session: Session,
  // Creatures the library was asked for and doesn't have.
  unknown: ReadonlySet<string> = new Set(),
): Ready {
  const m = memoryOf(c),
    pb = m.playbook,
    blocks = bestiaryOf(m),
    art = m.tokens || [],
    fine = new Set(m.unneeded || []),
    index = mentionIndex(m.pages),
    who: Who[] = [];
  // A creature is asked for by its kind, so one picture for the Hushmen covers them all; somebody named among them counts
  // again only where the scenes have them.
  const fighters = fightsOf(pb, session.id).flatMap((e) =>
    e.creatures.map((x) => {
      const block = blocks?.statblocks.find((b) => b.id === x.statblock),
        bases = basesOf(x.base);
      return {
        name: x.name,
        kind: block?.name || x.name,
        where: e.title,
        stats: !!block || (!!bases.length && !unknown.has(bases[0])),
        picture: !!artFor(art, x.name, block?.name, bases[0]),
      };
    }),
  );
  for (const f of fighters) {
    const had = who.find((w) => words(w.name) === words(f.kind));
    if (had) {
      if (!had.where.includes(f.where)) had.where.push(f.where);
      had.stats &&= f.stats;
      had.picture ||= f.picture;
    } else
      who.push({
        name: f.kind,
        where: [f.where],
        fight: true,
        about: '',
        stats: f.stats,
        picture: f.picture,
      });
  }
  const kinds = who.length;
  for (const page of withGuests(scenePages(session, []), c, session.id))
    for (const p of page.here) {
      const at = page.scene ? sceneShort(page.scene) : '',
        had = who.find((w, i) =>
          i < kinds ? words(w.name) === words(p.name) : samePerson(w.name, p.name),
        );
      if (had) {
        if (at && !had.where.includes(at)) had.where.push(at);
        continue;
      }
      const same = fighters.filter((f) => samePerson(f.name, p.name)),
        linked = splitMentions(p.name, index, new Set()).find((t) => t.pageId)?.pageId,
        wiki = m.pages.find((w) => w.id === (p.page || linked));
      who.push({
        name: p.name,
        where: at ? [at] : [],
        fight: same.length > 0,
        about: p.about,
        page: wiki?.id,
        stats:
          same.some((f) => f.stats) ||
          (!!wiki &&
            (pageCreatures(wiki, blocks).length > 0 ||
              /stat block:?\*\*:?\s*no(?:ne| stats)?\b/i.test(wiki.body))) ||
          everyday.some(([name]) => new RegExp('\\b' + name + '\\b').test(p.about)),
        picture: same.some((f) => f.picture) || !!artFor(art, p.name, wiki?.title),
      });
    }
  const lacking = (kind: 'stats' | 'picture') =>
    who
      .filter((w) => !w[kind] && !fine.has(key(kind, w.name)))
      .sort((a, b) => Number(b.fight) - Number(a.fight))
      .map(({ name, where, fight, about, page }) => ({ name, where, fight, about, page }));
  return {
    maps: sessionScenes(session).map((scene) => ({
      scene,
      map: sceneMapFor(c, session.id, scene),
      guessed: linkedMap(c, session.id, scene) === undefined,
      needed: linkedMap(c, session.id, scene) !== '',
    })),
    stats: lacking('stats'),
    pictures: lacking('picture'),
    people: who.length,
  };
}
export const withoutMap = (maps: readonly SceneMap[]) => maps.filter((s) => s.needed && !s.map);

const withMemory = (c: Campaign, change: (m: Memory) => Memory): Campaign => ({
  ...c,
  memory: change(memoryOf(c)),
});
// These people don't need one, or do after all.
export const notNeeded = (c: Campaign, kind: 'stats' | 'picture', names: readonly string[]) =>
  withMemory(c, (m) => ({
    ...m,
    unneeded: [...new Set([...(m.unneeded || []), ...names.map((n) => key(kind, n))])].slice(-1000),
  }));
export const neededAgain = (c: Campaign, kind: 'stats' | 'picture', names: readonly string[]) =>
  withMemory(c, ({ unneeded, ...m }) => {
    const left = (unneeded || []).filter((k) => !names.some((n) => key(kind, n) === k));
    return left.length ? { ...m, unneeded: left } : m;
  });

// The stat blocks to choose from: the campaign's own, then everyday people.
export function statChoices(c: Campaign) {
  const own = (bestiaryOf(memoryOf(c))?.statblocks || []).map((b) => ({ name: b.name, cr: b.cr }));
  return { own, everyday: everyday.map(([name, cr]) => ({ name, cr })) };
}
const blockFor = (c: Campaign, block: string) => {
  const found = creatureByName(
    block,
    bestiaryOf(memoryOf(c)),
    everyday.find(([n]) => n === block)?.[1],
  );
  return {
    found,
    line: '**Stat block:** ' + found.name + (found.cr ? ' (CR ' + found.cr + ')' : '') + '.',
  };
};
// Runs somebody with a stat block: a line on their page (made for them if they have none), and in the session's fights
// they are in.
export function giveStats(
  c: Campaign,
  sessionId: string,
  who: Pick<Lack, 'name' | 'about' | 'page' | 'fight'>,
  block: string,
): Campaign {
  const m = memoryOf(c),
    pb = m.playbook,
    { found, line } = blockFor(c, block),
    fights = new Set(fightsOf(pb, sessionId).map((e) => e.id)),
    inFight = pb?.encounters.some(
      (e) => fights.has(e.id) && e.creatures.some((x) => words(x.name) === words(who.name)),
    );
  return withMemory(c, (m) => ({
    ...m,
    ...(inFight && pb
      ? {
          playbook: {
            ...pb,
            encounters: pb.encounters.map((e) =>
              fights.has(e.id) && e.creatures.some((x) => words(x.name) === words(who.name))
                ? {
                    ...e,
                    creatures: e.creatures.map((x) =>
                      words(x.name) === words(who.name)
                        ? { ...found, name: x.name, count: x.count }
                        : x,
                    ),
                  }
                : e,
            ),
          },
        }
      : {}),
    pages: who.page
      ? m.pages.map((p) =>
          p.id === who.page ? { ...p, body: (p.body.trimEnd() + '\n\n' + line).trim() } : p,
        )
      : inFight
        ? m.pages
        : [
            ...m.pages,
            draftPage({
              title: who.name,
              kind: 'NPC',
              body: [who.about, line].filter(Boolean).join('\n\n'),
            }),
          ],
  }));
}
// Takes it back: the line on their page (the page too, where it was made for them) and who the fights use for them.
// Anything else changed since stays.
export function takeStats(
  c: Campaign,
  before: Campaign,
  sessionId: string,
  who: Pick<Lack, 'name' | 'page'>,
  block: string,
): Campaign {
  const was = memoryOf(before),
    { line } = blockFor(before, block),
    fights = new Map(fightsOf(was.playbook, sessionId).map((e) => [e.id, e.creatures])),
    them = (x: { name: string }) => words(x.name) === words(who.name);
  return withMemory(c, (m) => ({
    ...m,
    ...(m.playbook
      ? {
          playbook: {
            ...m.playbook,
            encounters: m.playbook.encounters.map((e) => {
              const old = fights.get(e.id)?.find(them);
              return old ? { ...e, creatures: e.creatures.map((x) => (them(x) ? old : x)) } : e;
            }),
          },
        }
      : {}),
    pages: m.pages.flatMap((p) => {
      const old = was.pages.find((x) => x.id === p.id);
      if (!p.body.includes(line)) return [p];
      if (!old) return p.title === who.name && p.body.endsWith(line) ? [] : [p];
      if (p.id !== who.page) return [p];
      const body = p.body.replace(p.body.startsWith(line) ? line : '\n\n' + line, '');
      return [{ ...p, body: body === old.body.trimEnd() ? old.body : body }];
    }),
  }));
}
