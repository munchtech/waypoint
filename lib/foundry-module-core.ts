// The link half of the Waypoint Bridge core (see lib/foundry-module.ts): talking to Waypoint on this computer, the
// commands Waypoint sends and what the table sends back. JavaScript for Foundry 12 and newer, inside a String.raw
// template, so it has no backticks and no dollar-brace. lib/foundry-module-table.ts holds the table half (the Director,
// the combat copilot, sound, chat commands, regions and the session tools); both run in one function scope.
export const moduleCore = String.raw`
// Waypoint Bridge core. It talks only to the Waypoint app on this computer.
const ID = 'waypoint-bridge';
const VERSION = '__WAYPOINT_VERSION__';
// The loader this core needs (the module's own script that fetches it).
const LOADER = 1;
const state = {
  url: '', token: '', after: 0, run: 0, online: false, backoff: 1000, outbox: [], flushing: false, timer: null,
  combatTimer: null, contact: 0, synced: 0, reason: '', warned: '', from: 'module', loader: 0, booted: false, tas: true,
};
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
const unref = (t) => (t && t.unref ? t.unref() : t);
const list = (coll) => (!coll ? [] : coll.contents || Array.from(coll.values ? coll.values() : coll));

// The GM's choices for this browser (Director › Prep › Options).
const defaults = { pill: true, copilot: true, music: true, autoAmbience: false, groupInit: false, reuse: true, regions: true, crits: false, breakAfter: 90, volume: 0.8 };
function opt(name) {
  let o = {};
  try {
    o = game.settings.get(ID, 'options') || {};
  } catch (e) {
    // An older module: no options yet.
  }
  return o[name] === undefined ? defaults[name] : o[name];
}
async function setOpt(name, value) {
  const o = Object.assign({}, game.settings.get(ID, 'options') || {});
  o[name] = value;
  await game.settings.set(ID, 'options', o);
}

// Chrome asks before a page on the internet (The Forge) may reach this computer, and needs to be told the address is
// this computer (targetAddressSpace). A browser that doesn't know that option is asked without it.
async function lfetch(url, init) {
  if (state.tas) {
    try {
      return await fetch(url, Object.assign({ targetAddressSpace: 'loopback' }, init));
    } catch (e) {
      if (!(e instanceof TypeError) || !/address ?space/i.test(String(e.message))) throw e;
      state.tas = false;
    }
  }
  return fetch(url, init);
}
// Why Waypoint can't be reached: the browser blocks this page from reaching this computer, is asking the GM, or
// Waypoint isn't running.
async function whyOffline() {
  const nav = globalThis.navigator;
  if (!nav || !nav.permissions || !nav.permissions.query) return 'offline';
  for (const name of ['loopback-network', 'local-network-access', 'local-network']) {
    try {
      const s = await nav.permissions.query({ name });
      if (s && s.state === 'denied') return 'blocked';
      if (s && s.state === 'prompt') return 'ask';
      if (s) return 'offline';
    } catch (e) {
      // This browser doesn't know that permission.
    }
  }
  return 'offline';
}
function offlineText() {
  if (state.reason === 'blocked')
    return 'Waypoint Bridge: this browser stops the page from reaching Waypoint on this computer. Click the icon left of the address, allow "Local network access" (or "Apps on this device"), then reload.';
  if (state.reason === 'ask') return 'Waypoint Bridge: when the browser asks, allow this page to reach apps on this device, so it can talk to Waypoint.';
  return 'Waypoint Bridge: lost Waypoint. Is it open on this computer? It tries again on its own.';
}

async function call(method, path, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (state.token) headers.Authorization = 'Bearer ' + state.token;
  let res;
  try {
    res = await lfetch(state.url + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch (e) {
    state.reason = await whyOffline();
    throw e;
  }
  state.reason = '';
  state.contact = Date.now();
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = new Error(data.error || 'Waypoint answered ' + res.status);
    e.status = res.status;
    throw e;
  }
  return data;
}
const authed = () => ({ headers: { Authorization: 'Bearer ' + state.token } });

function setOnline(on) {
  const was = state.online;
  state.online = on;
  if (on) {
    if (!was) ui.notifications.info('Waypoint Bridge: connected to Waypoint.');
    state.warned = '';
  } else if (was || (state.reason !== 'offline' && state.warned !== state.reason)) {
    state.warned = state.reason || 'offline';
    ui.notifications.warn(offlineText());
  }
  pill();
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
    loader: state.loader,
    core: state.from,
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
        // Waypoint shows the fight that is running, if one is, and sends what the Director shows.
        reportCombat();
        queue({ type: 'pause', paused: !!game.paused });
        queue({ type: 'want-brief' });
        sceneView();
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
        pill();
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
  pill();
  if (!state.token) {
    ui.notifications.info('Waypoint Bridge: not paired yet. In Configure Settings › Waypoint Bridge, click "Pair".');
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
    ui.notifications.error('Waypoint Bridge: ' + (state.reason && state.reason !== 'offline' ? offlineText() : e.message));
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
function status() {
  return { online: state.online, paired: !!state.token, version: VERSION, from: state.from, reason: state.reason, brief: !!table.brief };
}

// Files from Waypoint go into the world's data folder, once each.
function filePicker() {
  const FP = (foundry.applications && foundry.applications.apps && foundry.applications.apps.FilePicker) || globalThis.FilePicker;
  return FP.implementation || FP;
}
async function store(dir, file, what) {
  const picker = filePicker();
  let made = '';
  for (const part of dir.split('/')) {
    made = made ? made + '/' + part : part;
    try {
      await picker.createDirectory('data', made, {});
    } catch (e) {
      // It is there already.
    }
  }
  // A failed upload can answer false instead of throwing (The Forge does), so no path means it failed.
  const r = await picker.upload('data', dir, file, {}, { notify: false });
  if (!r || !r.path) throw new Error('Foundry did not take the ' + what + (r && r.message ? ': ' + r.message : '.'));
  return r.path;
}
// A picture from Waypoint (a map's, or a token's into waypoint/tokens). Its name changes with the picture, so one
// already in Foundry under that name is used as it is.
// Two drops of the same creature at once share one upload.
const uploaded = {};
function upload(asset, folder) {
  const dir = folder || 'waypoint';
  const path = dir + '/' + asset.name;
  if (!uploaded[path])
    uploaded[path] = uploadOnce(asset, dir, path).catch((e) => {
      delete uploaded[path];
      throw e;
    });
  return uploaded[path];
}
async function uploadOnce(asset, dir, path) {
  // Already in Foundry? On The Forge an upload lands in the Assets Library, at an address that ends with the same path.
  const same = (src) => typeof src === 'string' && (src === path || src.endsWith('/' + path));
  const imagesOf = (s) =>
    gen() >= 14
      ? (s.levels ? s.levels.contents : []).map((l) => l.background && l.background.src)
      : [s.background && s.background.src];
  const tokenOf = (a) => [a.img, a.prototypeToken && a.prototypeToken.texture && a.prototypeToken.texture.src];
  const have = game.scenes.contents.flatMap(imagesOf).concat(game.actors.contents.flatMap(tokenOf)).find(same);
  if (have) return have;
  const res = await lfetch(state.url + '/v1/asset/' + asset.id, authed());
  if (!res.ok) throw new Error('Waypoint did not send the image.');
  const blob = await res.blob();
  return store(dir, new File([blob], asset.name, { type: blob.type }), 'image');
}
// The creature's own picture from Waypoint for its token, when it has one (Quill's, though his stat block is a Hushman's).
async function tokenPicture(cr, t) {
  if (!cr || !cr.art) return;
  try {
    t.texture = { src: await upload(cr.art, 'waypoint/tokens') };
  } catch (e) {
    console.warn('Waypoint could not bring ' + cr.name + "'s token picture: " + e.message);
  }
}

const fromWaypoint = { [ID]: { fromWaypoint: true } };
const speaker = (alias) => (alias ? { alias } : ChatMessage.getSpeaker());
const gmIds = () => ChatMessage.getWhisperRecipients('GM').map((u) => u.id);
// A line for the GM alone, in chat.
function whisper(html, alias) {
  return (ChatMessage.implementation || ChatMessage).create(
    { content: html, speaker: { alias: alias || 'Waypoint' }, whisper: gmIds(), flags: fromWaypoint },
    { waypoint: true },
  );
}
// A line every player sees: only ever from a GM's click.
function say(html, alias) {
  return (ChatMessage.implementation || ChatMessage).create({ content: html, speaker: speaker(alias), flags: fromWaypoint }, { waypoint: true });
}

// A creature for a fight from the world itself: one the GM made or imported, else one in a compendium.
async function ownActor(name) {
  const n = String(name || '').trim().toLowerCase();
  if (!n) return null;
  const mine = game.actors.contents.find((a) => String(a.name).toLowerCase() === n && !key(a) && a.type !== 'character');
  if (mine) return mine;
  for (const pack of list(game.packs)) {
    if (pack.documentName !== 'Actor') continue;
    try {
      const index = pack.index && pack.index.size ? pack.index : await pack.getIndex();
      const hit = list(index).find((e) => String(e.name).toLowerCase() === n);
      if (hit) return await game.actors.importFromCompendium(pack, hit._id);
    } catch (e) {
      console.warn('Waypoint could not read ' + pack.collection + ': ' + e.message);
    }
  }
  return null;
}

// The actors a fight or a dragged creature uses. Waypoint's come along (c.bundle) and are made if Foundry doesn't have
// them yet; a creature that has only the rules library's stat block uses the world's own actor of that name (or a
// compendium's) when there is one. A creature known only by name uses the world's or a compendium's actor of that name.
async function readyActors(c) {
  const b = c.bundle || {};
  const swap = {};
  if (opt('reuse'))
    for (const cr of c.creatures || [])
      if (cr.source === 'rules' && cr.actor && !swap[cr.actor]) {
        const own = await ownActor(cr.base || cr.name);
        if (own) swap[cr.actor] = own;
      }
  const newActors = (b.actors || []).filter((a) => !game.actors.has(a._id) && !swap[a._id]);
  if (newActors.length) {
    const folders = (b.folders || []).filter((f) => !game.folders.has(f._id));
    const r = await waypointApply({ folders, actors: newActors }, { gen: gen(), options: { waypoint: true }, asset: upload });
    if (r.failed.length) console.warn('Waypoint fight problems:\n' + r.failed.join('\n'));
  }
  const byName = (cr) => game.actors.contents.find((a) => a.name.toLowerCase() === String(cr.name).toLowerCase());
  const actorFor = (cr) => swap[cr.actor] || (cr.actor && game.actors.get(cr.actor)) || byName(cr);
  return { actorFor, made: newActors.length, reused: Object.keys(swap).length };
}

// What Waypoint got ready for a drag, by the id the drag carries, waiting up to a quarter second a try for it.
async function dropped(d, name, tries) {
  for (let i = 0; i < tries; i++) {
    try {
      const c = (await call('GET', '/v1/drop/' + encodeURIComponent(String(d.id || '').slice(0, 40)))).drop;
      if (c && c.error) throw new Error(String(c.error).slice(0, 300));
      if (c) return c;
    } catch (e) {
      if (e.status !== 404) throw e;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Waypoint did not get ' + name + ' ready. Drag it again.');
}

// A map, handout or party-known page dragged from Waypoint onto the map: the map becomes the scene every player sees,
// and the rest opens for each of them, as Waypoint's Show in Foundry button does. Waypoint syncs it first, which can
// take a few seconds for a new map.
async function dropShow(d) {
  if (!state.token) throw new Error('Pair this world with Waypoint first (Game Settings, Waypoint Bridge).');
  const name = String(d.name || 'it').slice(0, 120);
  const c = await dropped(d, name, 160);
  const s = c.show || {};
  if (s.type !== 'scene' && s.type !== 'show') throw new Error('Waypoint sent something it cannot show.');
  const r = await handlers[s.type]({ id: s.id, activate: true });
  if (s.type === 'show') ui.notifications.info(r.shown + ' is open for every player.');
  return r;
}

// A creature dragged from Waypoint onto the map: a token where it landed, with its stat block, ready to roll. As with
// Foundry's own drops, Alt places it hidden and Shift leaves it off the grid. In a fight on this scene it joins the
// fight and rolls initiative. The drag carries only an id; Waypoint keeps the actor until the module asks for it.
async function dropCreature(d, event) {
  const scene = globalThis.canvas && canvas.scene;
  if (!scene) throw new Error('Open a scene, then drop ' + (d.name || 'the creature') + ' on it.');
  if (!state.token) throw new Error('Pair this world with Waypoint first (Game Settings, Waypoint Bridge).');
  const name = String(d.name || 'that creature').slice(0, 120);
  // Waypoint starts getting the actor ready as the drag begins; a very quick drop waits a moment for it.
  const c = await dropped(d, name, 24);
  const { actorFor } = await readyActors(c);
  const cr = (c.creatures || [])[0] || { name };
  const actor = actorFor(cr) || (await ownActor(cr.base || cr.name));
  if (!actor) throw new Error('Foundry has no stat block for ' + name + '.');
  const proto = actor.prototypeToken || {};
  const grid = (scene.grid && scene.grid.size) || 100;
  // Foundry puts where it landed on the map into the drop; the pointer is the fallback.
  const p =
    Number.isFinite(Number(d.x)) && Number.isFinite(Number(d.y))
      ? { x: Number(d.x), y: Number(d.y) }
      : canvas.canvasCoordinatesFromClient && event
        ? canvas.canvasCoordinatesFromClient({ x: event.clientX, y: event.clientY })
        : { x: canvas.stage.pivot.x, y: canvas.stage.pivot.y };
  const x0 = p.x - ((Number(proto.width) || 1) * grid) / 2;
  const y0 = p.y - ((Number(proto.height) || 1) * grid) / 2;
  const free = (event && event.shiftKey) || (scene.grid && scene.grid.type === 0);
  const at = free ? { x: Math.round(x0), y: Math.round(y0) } : { x: Math.round(x0 / grid) * grid, y: Math.round(y0 / grid) * grid };
  const hidden = !!(event && event.altKey);
  // Named as Waypoint names it (Quill, not his stat block's Hushman). A second of it on this scene is numbered, so
  // the tracker and the copilot can tell them apart.
  const base = String(cr.name || name).slice(0, 120);
  const same = scene.tokens.contents.filter(
    (t) => t.actorId === actor.id && (t.name === base || String(t.name || '').indexOf(base + ' ') === 0),
  ).length;
  const t = { x: at.x, y: at.y, hidden, name: same ? base + ' ' + (same + 1) : base };
  const level = table.levelFor(scene);
  if (level) t.level = level;
  await tokenPicture(cr, t);
  const doc = actor.getTokenDocument ? await actor.getTokenDocument(t) : null;
  const data = doc ? doc.toObject() : Object.assign({ actorId: actor.id, texture: { src: actor.img } }, t);
  const [token] = await scene.createEmbeddedDocuments('Token', [data], { waypoint: true });
  const combat = game.combat;
  const fightScene = combat && combat.scene && typeof combat.scene === 'object' ? combat.scene.id : combat && combat.scene;
  if (token && combat && (!fightScene || fightScene === scene.id)) {
    const [joined] = (await combat.createEmbeddedDocuments('Combatant', [{ tokenId: token.id, sceneId: scene.id, actorId: actor.id, hidden }], { waypoint: true })) || [];
    try {
      if (joined) await combat.rollInitiative([joined.id]);
    } catch (e) {
      // The GM can roll it from the tracker.
    }
    ui.notifications.info(token.name + ' joins the fight.');
  }
  return token;
}

// Whether a straight move from a to b on the scene in view would cross a wall; false when that can't be told.
function wallBetween(scene) {
  const backends = CONFIG.Canvas && CONFIG.Canvas.polygonBackends;
  const move = backends && backends.move;
  if (!(globalThis.canvas && canvas.scene && canvas.scene.id === scene.id) || !move || !move.testCollision) return () => false;
  return (a, b) => {
    try {
      return !!move.testCollision(a, b, { type: 'move', mode: 'any' });
    } catch (e) {
      return false;
    }
  };
}
// Squares for new tokens near a point, nearest first: on the map, on no other token, and not across a wall from the
// point, so a fight's tokens land beside each other where the GM is looking instead of on the party or in a house.
function freeSpots(scene, center, sizes) {
  const grid = (scene.grid && scene.grid.size) || 100;
  const d = scene.dimensions;
  const box = d && d.sceneWidth ? { x: d.sceneX, y: d.sceneY, w: d.sceneWidth, h: d.sceneHeight } : { x: 0, y: 0, w: scene.width || 0, h: scene.height || 0 };
  const taken = scene.tokens.contents.map((t) => ({ x: t.x, y: t.y, w: (Number(t.width) || 1) * grid, h: (Number(t.height) || 1) * grid }));
  const overlaps = (r) => taken.some((o) => r.x < o.x + o.w && o.x < r.x + r.w && r.y < o.y + o.h && o.y < r.y + r.h);
  const walled = wallBetween(scene);
  const cx = Math.floor(center.x / grid), cy = Math.floor(center.y / grid);
  const mid = { x: (cx + 0.5) * grid, y: (cy + 0.5) * grid };
  const rings = [];
  for (let ring = 0; ring <= 25; ring++) {
    const cells = [];
    for (let dx = -ring; dx <= ring; dx++) for (let dy = -ring; dy <= ring; dy++) if (Math.max(Math.abs(dx), Math.abs(dy)) === ring) cells.push([dx, dy]);
    // Nearest first; at the same distance, in a row (right, then left) before a column (below, then above).
    const rank = (c) => (c[0] * c[0] + c[1] * c[1]) * 8 + (c[1] ? 4 : 0) + (c[0] < 0 ? 2 : 0) + (c[1] < 0 ? 1 : 0);
    cells.sort((a, b) => rank(a) - rank(b));
    rings.push(cells);
  }
  return sizes.map((n) => {
    const size = Math.max(1, n) * grid;
    let found = null;
    for (const cells of rings) {
      for (const [dx, dy] of cells) {
        const r = { x: (cx + dx) * grid, y: (cy + dy) * grid, w: size, h: size };
        if (r.x < box.x || r.y < box.y || r.x + r.w > box.x + box.w || r.y + r.h > box.y + box.h) continue;
        if (overlaps(r) || walled(mid, { x: r.x + size / 2, y: r.y + size / 2 })) continue;
        found = r;
        break;
      }
      if (found) break;
    }
    if (!found) found = { x: cx * grid, y: cy * grid, w: size, h: size };
    taken.push(found);
    return { x: found.x, y: found.y };
  });
}
// The point the GM is looking at on a scene, or its middle when it is not the one in view.
function viewPoint(scene) {
  if (globalThis.canvas && canvas.scene && canvas.scene.id === scene.id && canvas.stage && canvas.stage.pivot)
    return { x: canvas.stage.pivot.x, y: canvas.stage.pivot.y };
  const d = scene.dimensions;
  return d && d.sceneWidth ? { x: d.sceneX + d.sceneWidth / 2, y: d.sceneY + d.sceneHeight / 2 } : { x: (scene.width || 0) / 2, y: (scene.height || 0) / 2 };
}
// The players' characters: those assigned to a player, or else every character a player owns.
function partyActors() {
  const assigned = game.users.contents.filter((u) => !u.isGM && u.character).map((u) => u.character);
  if (assigned.length) return assigned.filter((a, i) => assigned.indexOf(a) === i);
  return game.actors.contents.filter((a) => a.type === 'character' && a.hasPlayerOwner);
}
// Who of the party has no token on a scene.
function partyAway(scene) {
  if (!scene) return [];
  const here = new Set(scene.tokens.contents.map((t) => t.actorId));
  return partyActors().filter((a) => !here.has(a.id));
}
// Selects tokens on the scene in view, so the GM can drag them all at once.
function selectTokens(scene, docs) {
  if (!(globalThis.canvas && canvas.scene && canvas.scene.id === scene.id && canvas.tokens)) return;
  try {
    canvas.tokens.releaseAll();
    for (const d of docs) if (d.object) d.object.control({ releaseOthers: false });
  } catch (e) {
    // Selecting is only a help.
  }
}
// Every open window, for Foundry's older and newer window kinds.
function openWindows() {
  const old = Object.values(ui.windows || {});
  const apps = foundry.applications && foundry.applications.instances ? Array.from(foundry.applications.instances.values()) : [];
  return old.concat(apps);
}

const handlers = {
  async ['__WAYPOINT_SYNC__'](c) {
    const r = await waypointApply(c.bundle, { gen: gen(), options: { waypoint: true }, asset: upload });
    await hello(false);
    state.synced = Date.now();
    if (r.failed.length) console.warn('Waypoint sync problems:\n' + r.failed.join('\n'));
    pill();
    return r;
  },
  // A journal entry to every player, only when players may read it.
  async show(c) {
    const entry = game.journal.get(c.id);
    if (!entry) throw new Error('That is not in Foundry yet.');
    if (!(entry.ownership && entry.ownership.default >= 2)) throw new Error('Players cannot see that entry, so it was not shown.');
    const J = (foundry.documents && foundry.documents.collections && foundry.documents.collections.Journal) || globalThis.Journal;
    await J.show(entry, { force: true });
    if (c.sound) table.audio.play(c.sound).catch(() => {});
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
    if (c.whisper) data.whisper = gmIds();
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
  // have them yet; a creature that has only the rules library's stat block uses the world's own actor of that name
  // (or a compendium's) when there is one. Each creature gets a hidden, numbered token on the scene the GM is looking
  // at, on the scene's spawn region if it has one, else in a block in the middle of the view, and the party's tokens
  // there join too. The same encounter run again uses its tokens again. The copilot keeps the encounter's notes.
  // With c.place it only puts the tokens out, for the GM to arrange before the fight; running it later uses them.
  async combat(c) {
    const scene = (c.scene && game.scenes.get(c.scene)) || (globalThis.canvas && canvas.scene) || game.scenes.viewed || null;
    if (c.place && !scene) throw new Error('Open a scene in Foundry first, to put the tokens on.');
    const { actorFor, made, reused } = await readyActors(c);
    const hidden = c.hidden !== false;
    const fight = c.fight ? String(c.fight).slice(0, 80) : '';
    const missing = [];
    const notes = { creatures: {} };
    // One per creature, in the encounter's order; those with an actor get a token when there is a scene.
    const units = [];
    for (const cr of c.creatures || []) {
      const actor = actorFor(cr);
      if (!actor) missing.push(cr.name);
      if (actor) notes.creatures[actor.id] = Object.assign(table.actorNotes(actor), cr.copilot || {});
      const count = Math.max(1, Math.min(30, Number(cr.count) || 1));
      for (let i = 0; i < count; i++) {
        const name = count > 1 ? cr.name + ' ' + (i + 1) : cr.name;
        units.push(
          actor && scene
            ? { actor, name, slot: String(cr.name) + '#' + i, cr }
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
        const view = table.spawnPoint(scene, fight) || viewPoint(scene);
        const size = (a) => Math.max(1, Number((a.prototypeToken && a.prototypeToken.width) || 1));
        const spots = freeSpots(scene, view, fresh.map((w) => size(w.actor)));
        // On a Foundry 14 scene with levels, the tokens go on the level the GM is looking at.
        const level = table.levelFor(scene);
        const data = [];
        for (let i = 0; i < fresh.length; i++) {
          const w = fresh[i];
          const at = spots[i];
          const t = { name: w.name, x: at.x, y: at.y, hidden, flags: { world: { waypointFight: fight, waypointSlot: w.slot } } };
          if (level) t.level = level;
          await tokenPicture(w.cr, t);
          const doc = w.actor.getTokenDocument ? await w.actor.getTokenDocument(t) : null;
          data.push(doc ? doc.toObject() : Object.assign({ actorId: w.actor.id, texture: { src: w.actor.img } }, t));
        }
        const made = await scene.createEmbeddedDocuments('Token', data, { waypoint: true });
        placed = made.length;
        if (c.place) selectTokens(scene, made);
        made.forEach((t, i) => {
          if (fresh[i]) fresh[i].data = { tokenId: t.id, sceneId: scene.id, actorId: t.actorId, hidden };
        });
      }
    }
    // How many of this fight's tokens the players can't see yet, for Waypoint's Reveal them.
    const unseen = () => (scene ? scene.tokens.contents.filter((t) => t.hidden && t.flags && t.flags.world && t.flags.world.waypointFight === fight).length : 0);
    if (c.place) return { placed, already: want.length - placed, missing, made, reused, scene: scene.name, hidden, unseen: unseen() };
    const tokens = units.filter((u) => u.data).map((u) => u.data);
    if (scene)
      for (const t of scene.tokens.contents)
        if (t.actor && t.actor.hasPlayerOwner) tokens.push({ tokenId: t.id, sceneId: scene.id, actorId: t.actorId, hidden: false });
    // Round 1 starts once everyone has rolled (see listen), so the first turn is the top of the order, not whoever was
    // first before the players rolled.
    const combat = await CONFIG.Combat.documentClass.create(
      { scene: scene ? scene.id : null, active: true, flags: { world: { waypointStart: !!c.start } } },
      { waypoint: true },
    );
    // The copilot's notes go with the fight before it starts, so its first turn has them.
    table.remember(combat, Object.assign(notes, c.notes || {}, { fight, music: c.music || '' }));
    if (tokens.length) await combat.createEmbeddedDocuments('Combatant', tokens, { waypoint: true });
    let rolled = true;
    try {
      await combat.rollNPC();
      if (opt('groupInit')) await table.groupInitiative(combat);
    } catch (e) {
      rolled = false;
    }
    const unrolled = combat.combatants.contents.filter((x) => x.initiative === null || x.initiative === undefined);
    // Party members with no token on this map wait to be added (Waypoint offers it) before round 1.
    const away = partyAway(scene).map((a) => a.name);
    if (c.start && !unrolled.length && !away.length) await combat.startCombat();
    return {
      combatants: tokens.length,
      missing,
      rolled,
      placed,
      made,
      scene: scene ? scene.name : '',
      reused,
      waiting: unrolled.map((x) => x.name),
      away,
      unseen: unseen(),
    };
  },
  async turn(c) {
    const combat = game.combat;
    if (!combat) throw new Error('No fight is running in Foundry.');
    if (c.action === 'next') await combat.nextTurn();
    else if (c.action === 'previous') await combat.previousTurn();
    else if (c.action === 'start') await combat.startCombat();
    else if (c.action === 'end') {
      await combat.delete();
      // A module (Monk's TokenBar, for one) may open its own window to give out XP when a fight ends.
      await sleep(700);
      const xp = openWindows().find((w) => /assign ?xp|award|experience/i.test(String((w.constructor && w.constructor.name) || '') + ' ' + String(w.title || '')));
      return { xp: xp ? String(xp.title || 'Assign XP').slice(0, 80) : '' };
    }
    return {};
  },
  // Shows a fight's hidden tokens to the players, and their turns in the tracker.
  async reveal(c) {
    const fight = String(c.fight || '').slice(0, 80);
    const mine = (t) => t.hidden && t.flags && t.flags.world && t.flags.world.waypointFight === fight;
    let shown = 0;
    for (const scene of list(game.scenes)) {
      const up = scene.tokens.contents.filter(mine).map((t) => ({ _id: t.id, hidden: false }));
      if (!up.length) continue;
      await scene.updateEmbeddedDocuments('Token', up, { waypoint: true });
      shown += up.length;
    }
    const combat = game.combat;
    if (combat) {
      const ofFight = (x) => x.hidden && x.token && x.token.flags && x.token.flags.world && x.token.flags.world.waypointFight === fight;
      const up = combat.combatants.contents.filter(ofFight).map((x) => ({ _id: x.id, hidden: false }));
      if (up.length) await combat.updateEmbeddedDocuments('Combatant', up, { waypoint: true });
    }
    return { shown };
  },
  // The party's tokens onto the scene of the fight (or the one in view) beside where the GM is looking, and into the
  // fight if one runs there. Players roll their own initiative.
  async party(c) {
    const combat = game.combat;
    const fightScene = combat && combat.scene ? (typeof combat.scene === 'object' ? combat.scene : game.scenes.get(combat.scene)) : null;
    const scene = (c.scene && game.scenes.get(c.scene)) || fightScene || (globalThis.canvas && canvas.scene) || null;
    if (!scene) throw new Error('Open a scene in Foundry first.');
    const away = partyAway(scene);
    if (!away.length) return { added: [], scene: scene.name };
    const spots = freeSpots(scene, viewPoint(scene), away.map((a) => Math.max(1, Number((a.prototypeToken && a.prototypeToken.width) || 1))));
    const level = table.levelFor(scene);
    const data = [];
    for (let i = 0; i < away.length; i++) {
      const t = Object.assign({ hidden: false }, spots[i]);
      if (level) t.level = level;
      const doc = away[i].getTokenDocument ? await away[i].getTokenDocument(t) : null;
      data.push(doc ? doc.toObject() : Object.assign({ actorId: away[i].id, name: away[i].name, texture: { src: away[i].img } }, t));
    }
    const made = await scene.createEmbeddedDocuments('Token', data, { waypoint: true });
    if (combat && fightScene && fightScene.id === scene.id && made.length)
      await combat.createEmbeddedDocuments('Combatant', made.map((t) => ({ tokenId: t.id, sceneId: scene.id, actorId: t.actorId, hidden: false })), { waypoint: true });
    selectTokens(scene, made);
    return { added: made.map((t) => t.name), scene: scene.name };
  },
  // Pauses or unpauses the game for everyone (Start the game, or the Foundry row above the notes); with no paused,
  // only says whether it is paused.
  async pause(c) {
    const want = typeof c.paused === 'boolean' ? c.paused : !!game.paused;
    if (!!game.paused !== want) {
      if (gen() >= 13) await game.togglePause(want, { broadcast: true });
      else await game.togglePause(want, true);
    }
    return { paused: !!game.paused };
  },
  // Foundry's own playlists and their sounds, for the Sounds list above Waypoint's notes.
  async sounds() {
    const sounds = [];
    for (const pl of list(game.playlists)) {
      for (const snd of list(pl.sounds).slice(0, 80))
        sounds.push({ playlist: pl.id, list: String(pl.name || '').slice(0, 80), board: pl.mode === -1, id: snd.id, name: String(snd.name || '').slice(0, 80), playing: !!snd.playing });
      if (sounds.length >= 400) break;
    }
    return { sounds };
  },
  // Plays one of Foundry's own sounds for everyone, or stops it if it is playing.
  async playsound(c) {
    const pl = game.playlists.get(c.playlist);
    const snd = pl && pl.sounds.get(c.id);
    if (!snd) throw new Error('That sound is not in Foundry any more.');
    if (snd.playing) await pl.stopSound(snd);
    else await pl.playSound(snd);
    return { playing: !!(pl.sounds.get(c.id) || {}).playing, name: snd.name };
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
    const playedBy = (a) => players.find((u) => u.character === a || (u.character && u.character.id === a.id));
    const owner = (a) => {
      const u = playedBy(a) || players.find((u) => a.testUserPermission && a.testUserPermission(u, 'OWNER'));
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
          // A player's own character, not a helper sheet such as a summon or a character builder.
          assigned: !!playedBy(a),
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
  // What the Director shows: the campaign as Waypoint knows it, kept in memory for the GM alone.
  async brief(c) {
    if (!c.brief || typeof c.brief !== 'object') throw new Error('That brief is empty.');
    table.setBrief(c.brief);
    if (c.alert) whisper('<p><strong>Clock:</strong> ' + esc(c.alert) + '</p>', 'Waypoint Director');
    return { kept: true };
  },
  // A sound from Waypoint's library: a stinger for everyone, or a loop for the scene or the fight.
  async sound(c) {
    await table.audio.play(String(c.id || ''), c.action);
    return { played: c.id || '' };
  },
  // The session from Waypoint's side: the DM clicked Start or End there.
  async session(c) {
    if (c.action === 'start') await table.session.start(true);
    else if (c.action === 'end') await table.session.end(true);
    else if (c.action === 'open') table.director.open('session');
    return { session: table.session.now() ? table.session.now().id : '' };
  },
  // A roll for the whole table, with the DC kept for the GM.
  async request(c) {
    return table.request(c);
  },
  // What the party got, from Waypoint's wrap-up: gold added (or spent, never below 0), items given (a copy of the
  // world's item of that name, or plain loot), and Heroic Inspiration ticked or cleared, on each character's sheet.
  async rewards(c) {
    const done = [];
    for (const r of (Array.isArray(c.list) ? c.list : []).slice(0, 12)) {
      const name = String(r.name || '').slice(0, 120);
      const actor = (r.actor && game.actors.get(String(r.actor))) ||
        game.actors.contents.find((a) => a.type === 'character' && String(a.name).toLowerCase() === name.toLowerCase());
      if (!actor) {
        done.push({ name, missing: true });
        continue;
      }
      const s = actor.system || {};
      const sys = {};
      const gp = Math.trunc(Number(r.gp) || 0);
      if (gp) sys.currency = { gp: Math.max(0, (Number(s.currency && s.currency.gp) || 0) + gp) };
      if (typeof r.inspiration === 'boolean') sys.attributes = { inspiration: r.inspiration };
      if (Object.keys(sys).length)
        await CONFIG.Actor.documentClass.updateDocuments([{ _id: actor.id, system: sys }], { waypoint: true });
      const names = (Array.isArray(r.items) ? r.items : []).map((x) => String(x).trim().slice(0, 120)).filter(Boolean).slice(0, 12);
      if (names.length) {
        const worldItems = game.items ? list(game.items) : [];
        const data = names.map((n) => {
          const known = worldItems.find((i) => String(i.name).toLowerCase() === n.toLowerCase());
          const base = known && known.toObject ? known.toObject() : { name: n, type: 'loot', system: { quantity: 1 } };
          delete base.folder;
          delete base.ownership;
          delete base._stats;
          const world = Object.assign({}, base.flags && base.flags.world, { waypointReward: true });
          return Object.assign(base, { _id: newId(), flags: Object.assign({}, base.flags, { world }) });
        });
        await actor.createEmbeddedDocuments('Item', data, { keepId: true, waypoint: true });
      }
      done.push({ name: actor.name, gp: sys.currency ? sys.currency.gp : null, items: names.length, inspiration: typeof r.inspiration === 'boolean' ? r.inspiration : null });
    }
    return { done };
  },
};
// A new document id, as Foundry makes them.
function newId() {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let id = '';
  for (let i = 0; i < 16; i++) id += abc[Math.floor(Math.random() * abc.length)];
  return id;
}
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
const hpOf = (a) => {
  const h = a && a.system && a.system.attributes && a.system.attributes.hp;
  return h && typeof h.value === 'number' ? { value: h.value, max: h.max } : null;
};
function reportCombat() {
  clearTimeout(state.combatTimer);
  state.combatTimer = setTimeout(() => {
    const c = game.combat;
    if (!c) return queue({ type: 'combat', active: false });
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
        hp: hpOf(t.actor),
        conditions: t.actor && t.actor.statuses ? Array.from(t.actor.statuses).slice(0, 20).map(String) : [],
      })),
    });
  }, 150);
}
// The Waypoint map the GM is looking at, so Waypoint and the Director follow the scene.
function sceneView() {
  const scene = (globalThis.canvas && canvas.scene) || game.scenes.viewed;
  const k = key(scene);
  if (!scene || !state.token) return;
  queue({ type: 'scene-view', scene: scene.id, name: scene.name, map: k && k.indexOf('scene:') === 0 ? k.slice(6) : '' });
}
function listen() {
  // A creature, map, handout or page dragged from Waypoint: handled here, so Foundry doesn't look for one of its own.
  Hooks.on('dropCanvasData', (cv, data, event) => {
    if (!data || (data.type !== 'WaypointCreature' && data.type !== 'WaypointShow')) return;
    (data.type === 'WaypointShow' ? dropShow(data) : dropCreature(data, event)).catch((e) =>
      ui.notifications.warn('Waypoint: ' + (e && e.message ? e.message : String(e))),
    );
    return false;
  });
  Hooks.on('createChatMessage', (msg, options) => {
    if ((options && options.waypoint) || (msg.flags && msg.flags[ID] && msg.flags[ID].fromWaypoint)) return;
    table.heard(msg);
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
  Hooks.on('createCombat', (combat) => table.fightBegan(combat));
  Hooks.on('pauseGame', (paused) => queue({ type: 'pause', paused: !!paused }));
  // A fight Waypoint ran starts round 1 when the last of its combatants has rolled initiative.
  Hooks.on('updateCombatant', (cb, changed) => {
    const combat = cb && cb.parent;
    if (!combat || combat.started || !changed || changed.initiative === undefined) return;
    if (!(combat.flags && combat.flags.world && combat.flags.world.waypointStart)) return;
    const gm = game.users.activeGM;
    if (!game.user.isGM || (gm && gm.id !== game.user.id)) return;
    if (combat.combatants.contents.some((x) => x.initiative === null || x.initiative === undefined)) return;
    // Nor while party members are missing from the fight's map: Waypoint offers to add them, or Begin starts it.
    const scene = combat.scene && typeof combat.scene === 'object' ? combat.scene : game.scenes.get(combat.scene);
    if (scene && partyAway(scene).length) return;
    combat.startCombat().catch(() => {});
  });
  Hooks.on('updateCombat', (combat) => table.turn(combat));
  Hooks.on('deleteCombat', (combat) => table.fightOver(combat));
  // Hit points and conditions in a fight: on the actor, on an unlinked token's own copy, or as an effect.
  for (const hook of ['updateActor', 'updateToken', 'updateActorDelta', 'createActiveEffect', 'updateActiveEffect', 'deleteActiveEffect'])
    Hooks.on(hook, () => {
      if (!game.combat) return;
      reportCombat();
      table.morale(game.combat);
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
  // A DM-only pin is a hidden text drawing with the pin's key; where it is goes as its middle.
  Hooks.on('updateDrawing', (drawing, changed, options) => {
    if ((options && options.waypoint) || !changed || (changed.x === undefined && changed.y === undefined)) return;
    const k = key(drawing);
    if (!k || k.indexOf('pin:') !== 0 || !drawing.parent) return;
    const shape = drawing.shape || {};
    const middle = { parent: drawing.parent, x: drawing.x + (shape.width || 0) / 2, y: drawing.y + (shape.height || 0) / 2 };
    queue(Object.assign({ type: 'pin', key: k, campaign: campaignOf(drawing.parent) }, where(middle)));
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
  Hooks.on('canvasReady', () => {
    sceneView();
    table.sceneChanged();
  });
  table.listen();
}

function boot(o) {
  if (state.booted) return;
  state.booted = true;
  state.loader = (o && o.loader) || 0;
  state.from = (o && o.from) || 'module';
  listen();
  start();
  unref(setInterval(() => table.tick(), 15000));
}
`;
