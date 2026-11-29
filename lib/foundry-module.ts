import { foundryApplyCore } from './foundry-apply';

// Waypoint Bridge, the Foundry VTT module that links a world to the Waypoint desktop app on the same computer. Waypoint
// serves it (desktop/foundry-bridge.ts), so Foundry installs it from a manifest URL on 127.0.0.1 and nothing comes from
// the internet. It runs only in the paired GM's browser: it asks Waypoint for commands (sync the campaign, show a handout
// or a map, speak or roll in chat, start a fight) and tells Waypoint what happens at the table (chat, rolls, the combat
// tracker, journal edits on Waypoint's pages). The script below is JavaScript for Foundry 12 and newer, not Waypoint code.
export const bridgeModuleId = 'waypoint-bridge';
export const bridgeModuleVersion = '1.0.0';

export function bridgeManifest(base: string) {
  return {
    id: bridgeModuleId,
    title: 'Waypoint Bridge',
    description:
      'Links this world to the Waypoint DM companion on the same computer: live sync of the wiki, handouts, maps, roll tables and creatures, show handouts and maps to players, chat, rolls and the combat tracker. Nothing leaves the computer.',
    version: bridgeModuleVersion,
    compatibility: { minimum: '12', verified: '13' },
    authors: [{ name: 'Waypoint' }],
    esmodules: ['scripts/waypoint-bridge.js'],
    manifest: base + '/module.json',
    download: base + '/waypoint-bridge.zip',
  };
}

export function bridgeScript(base: string) {
  return moduleScript.replace('__WAYPOINT_URL__', base) + '\n' + foundryApplyCore;
}

const moduleScript = String.raw`// Waypoint Bridge for Foundry VTT. It talks only to the Waypoint app on this computer (the address below).
const ID = 'waypoint-bridge';
const VERSION = '1.0.0';
const state = { url: '', token: '', after: 0, run: 0, online: false, backoff: 1000, outbox: [], flushing: false, timer: null, combatTimer: null };
const gen = () => Number((game.release && game.release.generation) || String(game.version || '0').split('.')[0]);
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const plain = (html) =>
  String(html == null ? '' : html)
    .replace(/<(br|\/p|\/div|\/li|\/h\d)[^>]*>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
    .replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
const key = (doc) => (doc && doc.flags && doc.flags.world ? doc.flags.world.waypoint : undefined);
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function call(method, path, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (state.token) headers.Authorization = 'Bearer ' + state.token;
  const res = await fetch(state.url + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = new Error(data.error || 'Waypoint answered ' + res.status);
    e.status = res.status;
    throw e;
  }
  return data;
}

function setOnline(on) {
  if (on === state.online) return;
  state.online = on;
  if (on) ui.notifications.info('Waypoint Bridge: connected to Waypoint.');
  else ui.notifications.warn('Waypoint Bridge: lost Waypoint. It tries again on its own.');
}

// What this world holds from Waypoint, so Waypoint sends only what changed.
function reportDocs() {
  const out = [];
  for (const type of ['Folder', 'JournalEntry', 'RollTable', 'Actor', 'Scene']) {
    const coll = game.collections.get(type);
    if (!coll) continue;
    for (const d of coll.contents) {
      const w = d.flags && d.flags.world;
      if (w && w.waypoint && w.waypointCampaign)
        out.push({ id: d.id, type, key: w.waypoint, hash: w.waypointHash || '', campaign: w.waypointCampaign, retired: !!w.waypointRetired });
    }
  }
  return out;
}
async function hello(fresh) {
  const r = await call('POST', '/v1/hello', {
    fresh,
    world: game.world.id,
    title: game.world.title,
    system: game.system.id,
    systemVersion: game.system.version,
    foundry: game.version,
    module: VERSION,
    user: game.user.name,
    docs: reportDocs(),
  });
  if (fresh) state.after = r.seq || 0;
}

// Events for Waypoint wait in an outbox, so a short drop in the connection loses nothing.
function queue(event) {
  if (!state.token) return;
  state.outbox.push(Object.assign({ time: Date.now() }, event));
  if (state.outbox.length > 200) state.outbox.splice(0, state.outbox.length - 200);
  clearTimeout(state.timer);
  state.timer = setTimeout(flush, 250);
}
async function flush() {
  state.timer = null;
  if (state.flushing || !state.outbox.length) return;
  state.flushing = true;
  const batch = state.outbox.splice(0, 50);
  try {
    await call('POST', '/v1/events', { events: batch });
  } catch (e) {
    state.outbox.unshift(...batch);
    if (e.status !== 401) state.timer = setTimeout(flush, 3000);
  } finally {
    state.flushing = false;
  }
  if (state.outbox.length && !state.timer) state.timer = setTimeout(flush, 250);
}

async function loop(run) {
  while (run === state.run) {
    try {
      if (!state.online) {
        await hello(true);
        setOnline(true);
        // Waypoint shows the fight that is running, if one is.
        reportCombat();
        flush();
      }
      const r = await call('GET', '/v1/next?after=' + state.after);
      if (run !== state.run) return;
      for (const c of r.commands || []) {
        if (c.seq <= state.after) continue;
        state.after = c.seq;
        await perform(c);
      }
      state.backoff = 1000;
    } catch (e) {
      if (run !== state.run) return;
      if (e.status === 401) {
        state.run++;
        setOnline(false);
        state.token = '';
        await game.settings.set(ID, 'token', '');
        ui.notifications.warn('Waypoint Bridge: Waypoint no longer knows this world. Pair again in Settings › Waypoint Bridge.');
        return;
      }
      setOnline(false);
      await sleep(state.backoff);
      state.backoff = Math.min(state.backoff * 2, 30000);
    }
  }
}
function start() {
  state.url = String(game.settings.get(ID, 'url') || '').replace(/\/+$/, '');
  state.token = game.settings.get(ID, 'token') || '';
  state.run++;
  state.online = false;
  if (!state.token) {
    ui.notifications.info('Waypoint Bridge: not paired yet. In Settings › Waypoint Bridge, tick "Pair with Waypoint".');
    return;
  }
  loop(state.run);
}

async function pair(code) {
  state.url = String(game.settings.get(ID, 'url') || '').replace(/\/+$/, '');
  state.run++;
  state.token = '';
  try {
    const r = await call('POST', '/v1/pair', { code, world: game.world.id, title: game.world.title, user: game.user.name });
    await game.settings.set(ID, 'token', r.token);
    ui.notifications.info('Waypoint Bridge: paired with Waypoint.');
    start();
    return true;
  } catch (e) {
    ui.notifications.error('Waypoint Bridge: ' + e.message);
    start();
    return false;
  }
}
async function pairDialog() {
  const D = foundry.applications && foundry.applications.api && foundry.applications.api.DialogV2;
  if (!D) return ui.notifications.error('Waypoint Bridge needs Foundry VTT 12 or newer.');
  const code = await D.prompt({
    window: { title: 'Pair with Waypoint' },
    content:
      '<p>In Waypoint, open the Campaign hub, choose Foundry VTT and turn on the live link. Type the pairing code it shows.</p>' +
      '<input type="text" name="code" placeholder="ABCD-2345" autocomplete="off" autofocus>',
    ok: { label: 'Pair', callback: (event, button) => button.form.elements.code.value },
    rejectClose: false,
  });
  if (code) return pair(code);
}

// Images come from Waypoint and go into the world's data folder, once per image.
async function upload(asset) {
  const dir = 'waypoint';
  const path = dir + '/' + asset.name;
  if (game.scenes.contents.some((s) => s.background && s.background.src === path)) return path;
  const res = await fetch(state.url + '/v1/asset/' + asset.id, { headers: { Authorization: 'Bearer ' + state.token } });
  if (!res.ok) throw new Error('Waypoint did not send the image.');
  const blob = await res.blob();
  const file = new File([blob], asset.name, { type: blob.type });
  const FP = (foundry.applications && foundry.applications.apps && foundry.applications.apps.FilePicker) || globalThis.FilePicker;
  const picker = FP.implementation || FP;
  try {
    await picker.createDirectory('data', dir, {});
  } catch (e) {
    // It is there already.
  }
  const r = await picker.upload('data', dir, file, {}, { notify: false });
  return (r && r.path) || path;
}

const fromWaypoint = { [ID]: { fromWaypoint: true } };
const speaker = (alias) => (alias ? { alias } : ChatMessage.getSpeaker());
const handlers = {
  async sync(c) {
    const r = await waypointApply(c.bundle, { gen: gen(), options: { waypoint: true }, asset: upload });
    await hello(false);
    if (r.failed.length) console.warn('Waypoint sync problems:\n' + r.failed.join('\n'));
    return r;
  },
  // A journal entry to every player, only when players may read it.
  async show(c) {
    const entry = game.journal.get(c.id);
    if (!entry) throw new Error('That is not in Foundry yet.');
    if (!(entry.ownership && entry.ownership.default >= 2)) throw new Error('Players cannot see that entry, so it was not shown.');
    const J = (foundry.documents && foundry.documents.collections && foundry.documents.collections.Journal) || globalThis.Journal;
    await J.show(entry, { force: true });
    return { shown: entry.name };
  },
  async scene(c) {
    const scene = game.scenes.get(c.id);
    if (!scene) throw new Error('That map is not in Foundry yet.');
    if (c.activate) await scene.activate();
    else await scene.view();
    return { shown: scene.name };
  },
  async chat(c) {
    const data = { content: '<p>' + esc(c.text).replace(/\n/g, '<br>') + '</p>', speaker: speaker(c.alias), flags: fromWaypoint };
    if (c.whisper) data.whisper = ChatMessage.getWhisperRecipients('GM').map((u) => u.id);
    await (ChatMessage.implementation || ChatMessage).create(data, { waypoint: true });
    return {};
  },
  async roll(c) {
    const roll = new Roll(c.formula);
    await roll.evaluate();
    await roll.toMessage(
      { flavor: c.flavor ? esc(c.flavor) : undefined, speaker: speaker(c.alias), flags: fromWaypoint },
      { rollMode: c.public ? 'publicroll' : 'gmroll' },
    );
    return { formula: roll.formula, total: roll.total, dice: roll.dice.map((d) => d.results.map((r) => r.result)) };
  },
  // A fight from a Waypoint encounter. Waypoint's actors for it come along (c.bundle) and are made if Foundry doesn't
  // have them yet; each creature gets a hidden, numbered token on the scene the GM is looking at, in a block in the
  // middle of the view, and the party's tokens there join too. The same encounter run again uses its tokens again.
  async combat(c) {
    const scene = (c.scene && game.scenes.get(c.scene)) || (globalThis.canvas && canvas.scene) || game.scenes.viewed || null;
    const b = c.bundle || {};
    const newActors = (b.actors || []).filter((a) => !game.actors.has(a._id));
    if (newActors.length) {
      const folders = (b.folders || []).filter((f) => !game.folders.has(f._id));
      const r = await waypointApply({ folders, actors: newActors }, { gen: gen(), options: { waypoint: true } });
      if (r.failed.length) console.warn('Waypoint fight problems:\n' + r.failed.join('\n'));
    }
    const hidden = c.hidden !== false;
    const fight = c.fight ? String(c.fight).slice(0, 80) : '';
    const missing = [];
    // One per creature, in the encounter's order; those with an actor get a token when there is a scene.
    const units = [];
    for (const cr of c.creatures || []) {
      const actor = (cr.actor && game.actors.get(cr.actor)) || game.actors.contents.find((a) => a.name.toLowerCase() === String(cr.name).toLowerCase());
      if (!actor) missing.push(cr.name);
      const count = Math.max(1, Math.min(30, Number(cr.count) || 1));
      for (let i = 0; i < count; i++) {
        const name = count > 1 ? cr.name + ' ' + (i + 1) : cr.name;
        units.push(
          actor && scene
            ? { actor, name, slot: String(cr.name) + '#' + i }
            : { data: { actorId: actor ? actor.id : null, name, img: actor ? actor.img : undefined, hidden } },
        );
      }
    }
    let placed = 0;
    const want = units.filter((u) => u.actor);
    if (scene && want.length) {
      const flag = (t) => (t.flags && t.flags.world) || {};
      const mine = fight ? scene.tokens.contents.filter((t) => flag(t).waypointFight === fight) : [];
      const fresh = [];
      for (const w of want) {
        const have = mine.find((t) => flag(t).waypointSlot === w.slot);
        if (have) w.data = { tokenId: have.id, sceneId: scene.id, actorId: have.actorId, hidden: !!have.hidden };
        else fresh.push(w);
      }
      if (fresh.length) {
        const grid = (scene.grid && scene.grid.size) || 100;
        const d = scene.dimensions;
        const view =
          globalThis.canvas && canvas.scene && canvas.scene.id === scene.id && canvas.stage && canvas.stage.pivot
            ? { x: canvas.stage.pivot.x, y: canvas.stage.pivot.y }
            : d && d.sceneWidth
              ? { x: d.sceneX + d.sceneWidth / 2, y: d.sceneY + d.sceneHeight / 2 }
              : { x: (scene.width || 0) / 2, y: (scene.height || 0) / 2 };
        const size = (a) => Math.max(1, Number((a.prototypeToken && a.prototypeToken.width) || 1));
        const cell = grid * Math.max(...fresh.map((w) => size(w.actor)));
        const cols = Math.ceil(Math.sqrt(fresh.length));
        const rows = Math.ceil(fresh.length / cols);
        const x0 = Math.round((view.x - (cols * cell) / 2) / grid) * grid;
        const y0 = Math.round((view.y - (rows * cell) / 2) / grid) * grid;
        const data = [];
        for (let i = 0; i < fresh.length; i++) {
          const w = fresh[i];
          const at = { x: x0 + (i % cols) * cell, y: y0 + Math.floor(i / cols) * cell };
          const t = { name: w.name, x: at.x, y: at.y, hidden, flags: { world: { waypointFight: fight, waypointSlot: w.slot } } };
          const doc = w.actor.getTokenDocument ? await w.actor.getTokenDocument(t) : null;
          data.push(doc ? doc.toObject() : Object.assign({ actorId: w.actor.id, texture: { src: w.actor.img } }, t));
        }
        const made = await scene.createEmbeddedDocuments('Token', data, { waypoint: true });
        placed = made.length;
        made.forEach((t, i) => {
          if (fresh[i]) fresh[i].data = { tokenId: t.id, sceneId: scene.id, actorId: t.actorId, hidden };
        });
      }
    }
    const list = units.filter((u) => u.data).map((u) => u.data);
    if (scene)
      for (const t of scene.tokens.contents)
        if (t.actor && t.actor.hasPlayerOwner) list.push({ tokenId: t.id, sceneId: scene.id, actorId: t.actorId, hidden: false });
    const combat = await CONFIG.Combat.documentClass.create({ scene: scene ? scene.id : null, active: true }, { waypoint: true });
    if (list.length) await combat.createEmbeddedDocuments('Combatant', list, { waypoint: true });
    let rolled = true;
    try {
      await combat.rollNPC();
    } catch (e) {
      rolled = false;
    }
    if (c.start) await combat.startCombat();
    return { combatants: list.length, missing, rolled, placed, made: newActors.length, scene: scene ? scene.name : '' };
  },
  async turn(c) {
    const combat = game.combat;
    if (!combat) throw new Error('No fight is running in Foundry.');
    if (c.action === 'next') await combat.nextTurn();
    else if (c.action === 'previous') await combat.previousTurn();
    else if (c.action === 'start') await combat.startCombat();
    else if (c.action === 'end') await combat.delete();
    return {};
  },
  // A note the GM added that Waypoint took as a shared pin: tagged as that pin, so the next sync updates it in place.
  async tag(c) {
    const scene = game.scenes.get(c.scene);
    const note = scene && scene.notes.get(c.id);
    if (!note) throw new Error('That note is not on the scene any more.');
    if (typeof c.key !== 'string' || c.key.indexOf('pin:') !== 0) throw new Error('That is not a Waypoint pin.');
    await note.update({ flags: { world: { waypoint: c.key } } }, { waypoint: true });
    return {};
  },
  // The player characters in this world, for Waypoint's party roster.
  async characters() {
    const players = game.users.contents.filter((u) => !u.isGM);
    const owner = (a) => {
      const u = players.find((u) => u.character === a || (u.character && u.character.id === a.id)) || players.find((u) => a.testUserPermission && a.testUserPermission(u, 'OWNER'));
      return u ? u.name : '';
    };
    const characters = game.actors.contents
      .filter((a) => a.type === 'character')
      .slice(0, 40)
      .map((a) => {
        const s = a.system || {};
        const at = s.attributes || {};
        const classes = a.items ? a.items.contents.filter((i) => i.type === 'class') : [];
        const levels = classes.reduce((n, i) => n + (Number(i.system && i.system.levels) || 0), 0);
        return {
          id: a.id,
          name: a.name,
          player: owner(a),
          level: Number(s.details && s.details.level) || levels || 1,
          classes: classes.map((i) => i.name + ' ' + ((i.system && i.system.levels) || 1)).join(' / '),
          ac: at.ac && typeof at.ac.value === 'number' ? at.ac.value : null,
          hp: at.hp && typeof at.hp.max === 'number' ? at.hp.max : null,
        };
      });
    return { characters };
  },
  // The journal entries made in Foundry, for Waypoint to bring into the wiki.
  async list() {
    const entries = game.journal.contents
      .filter((j) => !key(j))
      .slice(0, 300)
      .map((j) => ({
        id: j.id,
        name: j.name,
        players: !!(j.ownership && j.ownership.default >= 2),
        pages: j.pages.contents
          .filter((p) => p.type === 'text')
          .slice(0, 20)
          .map((p) => ({ name: p.name, html: String((p.text && p.text.content) || '').slice(0, 20000) })),
      }));
    return { entries };
  },
};
async function perform(c) {
  let out;
  try {
    const run = handlers[c.type];
    if (!run) throw new Error('This module does not know "' + c.type + '". Update Waypoint Bridge.');
    out = Object.assign({ ok: true }, await run(c));
  } catch (e) {
    out = { ok: false, error: e && e.message ? e.message : String(e) };
  }
  queue(Object.assign({ type: 'result', for: c.seq, command: c.type }, out));
}

// The table, as it happens: chat and rolls, the combat tracker, and edits to the pages Waypoint made.
function reportCombat() {
  clearTimeout(state.combatTimer);
  state.combatTimer = setTimeout(() => {
    const c = game.combat;
    if (!c) return queue({ type: 'combat', active: false });
    const hp = (a) => {
      const h = a && a.system && a.system.attributes && a.system.attributes.hp;
      return h && typeof h.value === 'number' ? { value: h.value, max: h.max } : null;
    };
    queue({
      type: 'combat',
      active: true,
      id: c.id,
      started: !!c.started,
      round: c.round,
      turn: c.turn,
      combatants: c.turns.map((t) => ({
        id: t.id,
        name: t.name,
        initiative: t.initiative,
        hidden: !!t.hidden,
        defeated: !!(t.isDefeated || t.defeated),
        current: !!(c.combatant && c.combatant.id === t.id),
        player: !!(t.actor && t.actor.hasPlayerOwner),
        hp: hp(t.actor),
        conditions: t.actor && t.actor.statuses ? Array.from(t.actor.statuses).slice(0, 20).map(String) : [],
      })),
    });
  }, 150);
}
function listen() {
  Hooks.on('createChatMessage', (msg, options) => {
    if ((options && options.waypoint) || (msg.flags && msg.flags[ID] && msg.flags[ID].fromWaypoint)) return;
    const author = msg.author || msg.user || {};
    queue({
      type: 'chat',
      id: msg.id,
      who: (msg.speaker && msg.speaker.alias) || author.name || '',
      user: author.name || '',
      text: plain(msg.content).slice(0, 2000),
      flavor: plain(msg.flavor).slice(0, 300),
      whisper: (msg.whisper || []).length > 0,
      blind: !!msg.blind,
      rolls: (msg.rolls || []).map((r) => ({ formula: r.formula, total: r.total })),
    });
  });
  for (const hook of ['createCombat', 'updateCombat', 'deleteCombat', 'createCombatant', 'updateCombatant', 'deleteCombatant'])
    Hooks.on(hook, reportCombat);
  // Hit points and conditions in a fight: on the actor, on an unlinked token's own copy, or as an effect.
  for (const hook of ['updateActor', 'updateToken', 'updateActorDelta', 'createActiveEffect', 'updateActiveEffect', 'deleteActiveEffect'])
    Hooks.on(hook, () => {
      if (game.combat) reportCombat();
    });
  // Notes on Waypoint's scenes: a pin the GM drags moves on Waypoint's map too, and a note the GM adds is offered to
  // Waypoint as a new pin. Where a note is goes as a share of the map, 0 to 1.
  const campaignOf = (scene) => (scene && scene.flags && scene.flags.world && scene.flags.world.waypointCampaign) || '';
  const where = (note) => {
    const scene = note.parent;
    const d = scene && scene.dimensions && scene.dimensions.sceneWidth ? scene.dimensions : { sceneX: 0, sceneY: 0, sceneWidth: (scene && scene.width) || 1, sceneHeight: (scene && scene.height) || 1 };
    const share = (v) => Math.max(0, Math.min(1, Math.round(v * 10000) / 10000));
    return { x: share((note.x - d.sceneX) / d.sceneWidth), y: share((note.y - d.sceneY) / d.sceneHeight) };
  };
  Hooks.on('updateNote', (note, changed, options) => {
    if ((options && options.waypoint) || !changed || (changed.x === undefined && changed.y === undefined)) return;
    const k = key(note);
    if (!k || k.indexOf('pin:') !== 0 || !note.parent) return;
    queue(Object.assign({ type: 'pin', key: k, campaign: campaignOf(note.parent) }, where(note)));
  });
  Hooks.on('createNote', (note, options) => {
    if ((options && options.waypoint) || key(note)) return;
    const scene = note.parent;
    const sk = key(scene);
    if (!sk || sk.indexOf('scene:') !== 0) return;
    const entry = note.entryId ? game.journal.get(note.entryId) : null;
    const text = String(note.text || (entry && entry.name) || '').slice(0, 120);
    queue(Object.assign({ type: 'note', id: note.id, scene: scene.id, map: sk.slice(6), campaign: campaignOf(scene), text }, where(note)));
  });
  Hooks.on('updateJournalEntryPage', (page, changed, options) => {
    if (options && options.waypoint) return;
    if (!key(page) || !changed || !changed.text || changed.text.content === undefined) return;
    const entry = page.parent;
    const w = (entry && entry.flags && entry.flags.world) || {};
    queue({ type: 'page', key: key(page), id: page.id, entry: entry ? entry.id : '', campaign: w.waypointCampaign || '', name: page.name, html: String((page.text && page.text.content) || '').slice(0, 60000) });
  });
}

Hooks.once('init', () => {
  game.settings.register(ID, 'url', {
    name: 'Waypoint address',
    hint: 'Where the Waypoint app listens on this computer. Change it only if Waypoint shows another address.',
    scope: 'client',
    config: true,
    type: String,
    default: '__WAYPOINT_URL__',
    onChange: () => game.user && game.user.isGM && start(),
  });
  game.settings.register(ID, 'token', { scope: 'client', config: false, type: String, default: '' });
  game.settings.register(ID, 'pair', {
    name: 'Pair with Waypoint',
    hint: 'Tick this and save, then type the code Waypoint shows. Only this browser is paired.',
    scope: 'client',
    config: true,
    type: Boolean,
    default: false,
    onChange: (on) => {
      if (!on) return;
      game.settings.set(ID, 'pair', false);
      pairDialog();
    },
  });
});
Hooks.once('ready', () => {
  if (!game.user || !game.user.isGM) return;
  if (gen() < 12) return ui.notifications.error('Waypoint Bridge needs Foundry VTT 12 or newer.');
  const mod = game.modules.get(ID);
  if (mod) mod.api = { pair, pairDialog, reconnect: start, status: () => ({ online: state.online, paired: !!state.token }) };
  listen();
  start();
});
`;
