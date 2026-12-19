// The window's view of the Foundry live link: what the bridge reports (polled from /api/foundry/poll), the fight in each
// world's combat tracker, and the answers worlds send to Waypoint's commands. One store for the whole window, read with
// useFoundryLive; the shell's FoundryKeeper (components/foundry-live.tsx) turns table events into campaign changes.
import { useSyncExternalStore } from 'react';
import type { BridgeEvent, BridgeStatus, PairingStatus } from '../desktop/foundry-bridge';
import type { Campaign } from './campaign';
import type { EncounterCreature } from './combat';
import type { DiceSpec } from './dice';
import { copilotNotes } from './foundry-director';
import { foundryRulesCreature, rulesActorFolder, type FoundryCreature } from './foundry-export';
import { foundryDocId, foundryOf, liveBundle, tokenArtFor } from './foundry-sync';
import type { RuleEntry } from './rules';
import { safeWebLink } from './safe-web-link';
import { appFetch } from './transport';

export type FoundryCombatant = {
  id: string;
  name: string;
  initiative: number | null;
  hidden: boolean;
  defeated: boolean;
  current: boolean;
  player: boolean;
  hp?: { value: number; max: number } | null;
  conditions?: string[];
};
export type FoundryCombat = {
  active: boolean;
  started?: boolean;
  round?: number;
  turn?: number;
  combatants: FoundryCombatant[];
};
export type FoundryAnswer = Record<string, unknown> & { ok: boolean; error?: string };
export type SyncState = {
  busy: boolean;
  at?: number;
  send?: number;
  retire?: number;
  error?: string;
};
export type LiveState = {
  status: BridgeStatus | null;
  error: string;
  combat: Record<string, FoundryCombat>;
  sync: Record<string, SyncState>;
  // What Foundry did when the scene changed in Waypoint (lib/scene-maps).
  follow: string;
  // Whether each world's game is paused, as its last word said.
  paused: Record<string, boolean>;
};

let state: LiveState = { status: null, error: '', combat: {}, sync: {}, follow: '', paused: {} };
const listeners = new Set<() => void>();
const eventListeners = new Set<(events: BridgeEvent[]) => void>();
const answers = new Map<string, FoundryAnswer>();
const waiting = new Map<string, (a: FoundryAnswer) => void>();
let timer: ReturnType<typeof setTimeout> | undefined;
let polling: Promise<void> | null = null;

const set = (change: Partial<LiveState>) => {
  state = { ...state, ...change };
  for (const l of listeners) l();
};
const message = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

export async function foundryCall<T = Record<string, unknown>>(
  at: string,
  body?: unknown,
): Promise<T> {
  const r = await appFetch(
    '/api/foundry/' + at,
    body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) },
  );
  const data = (await r.json()) as T & { error?: string };
  if (!r.ok) throw Error(data.error || 'The live link did not answer.');
  return data;
}

function take(events: BridgeEvent[]) {
  if (!events.length) return;
  let combat = state.combat,
    paused = state.paused;
  for (const e of events) {
    if (e.type === 'pause' && typeof e.paused === 'boolean')
      paused = { ...paused, [e.pairing]: e.paused };
    if (e.type === 'result' && typeof e.for === 'number') {
      const key = e.pairing + ':' + e.for,
        answer = e as unknown as FoundryAnswer;
      answers.set(key, answer);
      waiting.get(key)?.(answer);
      waiting.delete(key);
    }
    if (e.type === 'combat')
      combat = {
        ...combat,
        [e.pairing]: {
          active: e.active === true,
          started: e.started === true,
          round: typeof e.round === 'number' ? e.round : 0,
          turn: typeof e.turn === 'number' ? e.turn : 0,
          combatants: Array.isArray(e.combatants) ? (e.combatants as FoundryCombatant[]) : [],
        },
      };
  }
  while (answers.size > 200) answers.delete(answers.keys().next().value!);
  if (combat !== state.combat || paused !== state.paused) set({ combat, paused });
  for (const l of eventListeners) l(events);
}

// Polls quickly while the bridge listens and slowly while it is off; refreshFoundry polls now (after the DM acts).
let lastStatus = '';
async function poll() {
  try {
    const r = await foundryCall<{ events?: BridgeEvent[]; status?: BridgeStatus }>('poll');
    if (!Array.isArray(r.events) || !r.status) throw Error('The live link did not answer.');
    take(r.events);
    // Only a change re-renders what shows the link.
    const now = JSON.stringify(r.status);
    if (now !== lastStatus || state.error) {
      lastStatus = now;
      set({ status: r.status, error: '' });
    }
  } catch (e) {
    const error = message(e, 'The live link did not answer.');
    if (error !== state.error) set({ error });
  }
}
function schedule() {
  clearTimeout(timer);
  if (!listeners.size) return;
  timer = setTimeout(() => void refreshFoundry(), state.status?.on ? 1200 : 8000);
}
export function refreshFoundry() {
  if (!polling)
    polling = poll().finally(() => {
      polling = null;
      schedule();
    });
  return polling;
}
function subscribe(fn: () => void) {
  listeners.add(fn);
  if (listeners.size === 1) void refreshFoundry();
  return () => {
    listeners.delete(fn);
    if (!listeners.size) clearTimeout(timer);
  };
}
const snapshot = () => state;
export const useFoundryLive = () => useSyncExternalStore(subscribe, snapshot, snapshot);
export function onFoundryEvents(fn: (events: BridgeEvent[]) => void) {
  eventListeners.add(fn);
  return () => void eventListeners.delete(fn);
}

// The world a campaign is linked to: the one it names, or the only one paired.
export function pairingFor(status: BridgeStatus | null, c: Campaign): PairingStatus | null {
  const list = status?.pairings || [];
  const world = foundryOf(c).world;
  return (world ? list.find((p) => p.world === world) : list.length === 1 ? list[0] : null) || null;
}

// A paired world's game page, from the address of the Foundry page that paired it (the Forge or the DM's own server).
export function gameLink(p: { origin: string } | null | undefined) {
  return p?.origin ? safeWebLink(p.origin.replace(/\/+$/, '') + '/game') : null;
}

// Waits for a world's answer to a command. Commands sent while a world is closed are dropped when it opens again.
export function foundryAnswer(pairing: string, seq: number, ms = 20000) {
  const key = pairing + ':' + seq;
  const have = answers.get(key);
  if (have) return Promise.resolve(have);
  return new Promise<FoundryAnswer>((resolve, reject) => {
    const t = setTimeout(() => {
      waiting.delete(key);
      reject(Error('Foundry did not answer. Is the world open, with you signed in as the GM?'));
    }, ms);
    waiting.set(key, (a) => {
      clearTimeout(t);
      resolve(a);
    });
    void refreshFoundry();
  });
}

const closed = (pairing: string) => {
  const p = state.status?.pairings.find((x) => x.id === pairing);
  if (!p) throw Error('That world is not paired with Waypoint.');
  if (!p.online) throw Error('That world is not open in Foundry right now.');
};
// Sends commands to a world and waits for each answer; the first refusal becomes the error.
export async function foundryDo(pairing: string, commands: Record<string, unknown>[]) {
  closed(pairing);
  const { seqs } = await foundryCall<{ seqs: number[] }>('send', { pairing, commands });
  void refreshFoundry();
  const out = await Promise.all(seqs.map((s) => foundryAnswer(pairing, s)));
  const refused = out.find((a) => !a.ok);
  if (refused)
    throw Error(olderCore(refused.error) || refused.error || 'Foundry could not do that.');
  return out;
}
// A command the Foundry page doesn't know yet: it runs the Waypoint Bridge it was installed with, because it opened
// before Waypoint did, and a reload while Waypoint is open brings the current one.
function olderCore(error?: string) {
  return error && /does not know "/.test(error)
    ? 'Foundry is running an older Waypoint Bridge, because it opened before Waypoint. Reload the Foundry page (F5) while Waypoint is open.'
    : '';
}
// The world a campaign is linked to, when it is open in Foundry now.
export function openWorld(c: Campaign) {
  const p = pairingFor(state.status, c);
  return p && p.online ? p : null;
}
// Pauses or unpauses the game in Foundry; nothing when the campaign's world isn't open.
// Pauses or unpauses Foundry's game; with paused left out, only asks whether it is paused.
export async function pauseFoundry(c: Campaign, paused?: boolean) {
  const p = openWorld(c);
  if (!p) return null;
  const [r] = await foundryDo(p.id, [
    paused === undefined ? { type: 'pause' } : { type: 'pause', paused },
  ]);
  set({ paused: { ...state.paused, [p.id]: r.paused === true } });
  return r.paused === true;
}
export type FoundrySound = {
  playlist: string;
  list: string;
  board: boolean;
  id: string;
  name: string;
  playing: boolean;
};
// The words of a sound's name found in a scene's notes, for putting that scene's sounds first ("Overboard" in "Pim Rowe
// overboard", "Heart Hum" where the Heart hums). Short words don't count; a word may take an ending (hum, hums).
export function soundFits(name: string, notes: string) {
  const words = name
    .toLowerCase()
    .split(/[^a-z']+/)
    .filter((w) => w.length >= 3 && !['the', 'and', 'for', 'sfx', 'loop', 'with'].includes(w));
  if (!words.length) return false;
  const text = ' ' + notes.toLowerCase().replace(/[^a-z']+/g, ' ') + ' ';
  return words.every((w) =>
    new RegExp(' ' + w.replace(/'/g, "'?") + '(s|es|ed|ing|ings)? ').test(text),
  );
}

// The sound a `sound:<name>` link in the notes plays: its name in lower case with dashes ("sound:heart-hum").
const soundSlug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
export const soundNamed = (sounds: readonly FoundrySound[], name: string) =>
  sounds.find((x) => soundSlug(x.name) === soundSlug(name));
// Plays a sound for everyone in Foundry, found by its name in the world's playlists; with stop, stops it.
export async function playNamedSound(pairing: string, name: string, stop = false) {
  const [r] = await foundryDo(pairing, [{ type: 'sounds' }]);
  const snd = soundNamed(Array.isArray(r.sounds) ? (r.sounds as FoundrySound[]) : [], name);
  if (!snd) throw Error('Foundry has no sound called ' + name + '.');
  const toggle = { type: 'playsound', playlist: snd.playlist, id: snd.id };
  // The command turns a sound on or off, so one Foundry still lists as playing is turned off before it plays again.
  if (snd.playing) await foundryDo(pairing, [toggle]);
  if (stop) return;
  await foundryDo(pairing, [toggle]);
}

type SyncReply = {
  offline?: boolean;
  need?: string[];
  seq?: number;
  send?: number;
  same?: number;
  retire?: number;
};
// One sync per world at a time; asking again while one runs runs it once more afterwards with the newest campaign.
const running = new Map<string, { again: Campaign | null; done: Promise<SyncReply> }>();
export function syncCampaign(c: Campaign, pairing: string, full = false): Promise<SyncReply> {
  const now = running.get(pairing);
  if (now) {
    now.again = c;
    return now.done;
  }
  const job = { again: null as Campaign | null, done: Promise.resolve({} as SyncReply) };
  const setSync = (s: SyncState) => set({ sync: { ...state.sync, [pairing]: s } });
  job.done = (async () => {
    let next: Campaign | null = c,
      reply: SyncReply = {};
    while (next) {
      const camp: Campaign = next;
      job.again = null;
      setSync({ ...state.sync[pairing], busy: true, error: '' });
      try {
        reply = await syncOnce(camp, pairing, full);
        setSync({ busy: false, at: Date.now(), send: reply.send || 0, retire: reply.retire || 0 });
      } catch (e) {
        setSync({ busy: false, at: Date.now(), error: message(e, 'The sync did not finish.') });
        running.delete(pairing);
        throw e;
      }
      next = job.again;
    }
    running.delete(pairing);
    return reply;
  })();
  running.set(pairing, job);
  return job.done;
}
// Why Foundry refused a sync. A core that does not know the sync command is one the module was built with, run because
// the world opened before Waypoint did; it is not sent the bundle (lib/foundry-module.ts, syncCommand).
export function syncRefusal(error?: string) {
  if (error && /does not know "/.test(error))
    return (
      'Foundry is running the older Waypoint Bridge it was installed with, because it opened before Waypoint. ' +
      'Reload the Foundry page (F5) while Waypoint is open, then sync again.'
    );
  return error || 'Foundry could not take the changes.';
}
async function syncOnce(c: Campaign, pairing: string, full: boolean) {
  closed(pairing);
  const parts = foundryOf(c).parts;
  // A dnd5e world gets runnable checks, saves and damage in its pages (lib/foundry-enrich).
  const hello = state.status?.pairings.find((p) => p.id === pairing)?.hello;
  const { bundle, assets } = liveBundle(c, parts, undefined, { enrich: hello?.system === 'dnd5e' });
  const body = { pairing, bundle, parts, full };
  let r = await foundryCall<SyncReply>('sync', body);
  // Map images go over only when the bridge asks for them.
  if (r.need)
    r = await foundryCall<SyncReply>('sync', {
      ...body,
      assets: Object.fromEntries(r.need.filter((id) => assets[id]).map((id) => [id, assets[id]])),
    });
  if (r.offline) throw Error('That world is not open in Foundry right now.');
  if (r.need) throw Error('The map images could not be sent to Foundry.');
  if (!r.seq) return r;
  void refreshFoundry();
  const a = await foundryAnswer(pairing, r.seq, 90000);
  if (!a.ok) throw Error(syncRefusal(a.error));
  const failed = Array.isArray(a.failed) ? a.failed.length : 0;
  if (failed)
    throw Error(
      failed +
        ' document' +
        (failed === 1 ? '' : 's') +
        ' did not save in Foundry. See its console.',
    );
  return r;
}

// What showing it asks of Foundry: a map becomes the scene every player sees; a handout or page opens for each of them.
type ShowWhat = { handout?: string; page?: string; map?: string };
function showCommand(c: Campaign, what: ShowWhat) {
  if (what.map) return { type: 'scene', id: foundryDocId(c, 'scene:' + what.map), activate: true };
  const key = what.handout ? 'handout:' + what.handout : 'page:' + what.page;
  return { type: 'show', id: foundryDocId(c, key) };
}
// Shows a handout or party-known page to every player, or a map; syncs first, so it is there and current.
export async function showInFoundry(c: Campaign, pairing: string, what: ShowWhat) {
  await syncCampaign(c, pairing);
  return foundryDo(pairing, [showCommand(c, what)]);
}
// Foundry switching to the map of the scene the table moved to in Waypoint.
export function followScene(c: Campaign, pairing: string, map: { id: string; title: string }) {
  set({ follow: 'Switching Foundry to ' + map.title + '…' });
  return showInFoundry(c, pairing, { map: map.id }).then(
    () => set({ follow: 'Players see ' + map.title + '.' }),
    (e: unknown) =>
      set({ follow: 'Foundry did not switch maps: ' + message(e, 'it did not answer.') }),
  );
}
// The same, dragged onto Foundry: the drag carries only an id, and this syncs and then leaves what to show for the
// module to fetch on the drop.
export function readyShowDrop(c: Campaign, pairing: string, id: string, what: ShowWhat) {
  return syncCampaign(c, pairing)
    .then(
      () => ({ show: showCommand(c, what) }),
      (e: unknown) => ({ error: message(e, 'Waypoint could not send it to Foundry.') }),
    )
    .then((drop) => foundryCall('drop', { id, drop }));
}

// The combat command for an encounter: each creature with the actor Foundry should use, and those actors, so a fight
// has its stat blocks even when creatures aren't synced. A Waypoint stat block uses the campaign's actor; a creature
// with only a base uses the rules library's stat block for its first base (`base` loads it), under the encounter's
// name. Anything else goes by name, and Foundry uses an actor of that name if it has one. Each creature says where its
// actor came from (a world that has its own actor for a rules creature uses that one), and what the copilot should
// know of its stat block: legendary actions and resistances, recharges, lair actions. `extra` carries the encounter's
// notes for the copilot (tactics, the way out, its XP and the party's size), the scene to place it on, and its music.
export type FightNotes = {
  title?: string;
  tactics?: string;
  exit?: string;
  xp?: number;
  party?: number;
};
export async function fightCommand(
  c: Campaign,
  fight: string,
  creatures: EncounterCreature[],
  base: (name: string) => Promise<RuleEntry>,
  extra: { notes?: FightNotes; scene?: string; music?: string } = {},
) {
  const { bundle, assets: sheetArt } = liveBundle(c, ['creatures']);
  const actors: FoundryCreature[] = [];
  // Token pictures for these creatures, for the bridge to hand to Foundry (desktop/foundry-link takes them off).
  const assets: Record<string, string> = {};
  const list: {
    name: string;
    count: number;
    actor?: string;
    source: 'statblock' | 'rules' | 'name';
    base?: string;
    copilot?: Partial<ReturnType<typeof copilotNotes>>;
    art?: { id: string; name: string };
  }[] = [];
  for (const x of creatures) {
    const block = x.statblock
      ? bundle.actors.find((a) => a._id === foundryDocId(c, 'actor:' + x.statblock))
      : undefined;
    const first = x.base.split('+')[0].trim();
    let actor = block,
      source: 'statblock' | 'rules' | 'name' = block ? 'statblock' : 'name';
    if (!actor && first)
      try {
        actor = foundryRulesCreature(await base(first), x.name);
        source = 'rules';
      } catch {
        actor = undefined;
      }
    if (actor && source === 'rules') {
      const art = tokenArtFor(c, actor.name, first);
      if (art) {
        assets[art.ref.id] = art.image;
        actor = { ...actor, art: art.ref };
      }
    }
    if (actor?.art && sheetArt[actor.art.id]) assets[actor.art.id] = sheetArt[actor.art.id];
    if (actor && !actors.some((a) => a._id === actor._id)) actors.push(actor);
    // Its own picture, when it has one: Tobias Quill on his Hushman stat block.
    const own = tokenArtFor(c, x.name, actor?.name, first);
    if (own) assets[own.ref.id] = own.image;
    // Only what the stat block says: Foundry reads the rest from the actor itself.
    const notes = actor ? copilotNotes(actor.biography) : null;
    const copilot = notes
      ? Object.fromEntries(
          Object.entries(notes).filter(([, v]) => (Array.isArray(v) ? v.length : !!v)),
        )
      : {};
    list.push({
      name: x.name,
      count: x.count,
      ...(actor ? { actor: actor._id } : {}),
      source,
      ...(first ? { base: first } : {}),
      ...(Object.keys(copilot).length ? { copilot } : {}),
      ...(own ? { art: own.ref } : {}),
    });
  }
  const folders = [
    ...bundle.folders.filter((f) => f.type === 'Actor' && actors.some((a) => a.folder === f._id)),
    ...(actors.some((a) => a.folder === rulesActorFolder._id) ? [rulesActorFolder] : []),
  ];
  return {
    type: 'combat',
    start: true,
    fight,
    creatures: list,
    bundle: { folders, actors },
    ...(Object.keys(assets).length ? { assets } : {}),
    ...(extra.notes ? { notes: extra.notes } : {}),
    ...(extra.scene ? { scene: extra.scene } : {}),
    ...(extra.music ? { music: extra.music } : {}),
  };
}

// A dice tray roll as Foundry writes it: 2d6+3, or 2d20kh+5 with advantage.
export function foundryFormula(s: DiceSpec) {
  const dice =
    s.mode === 'Advantage'
      ? '2d20kh'
      : s.mode === 'Disadvantage'
        ? '2d20kl'
        : s.count + 'd' + s.sides;
  return dice + (s.modifier > 0 ? '+' + s.modifier : s.modifier < 0 ? String(s.modifier) : '');
}
