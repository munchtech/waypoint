import { foundryApplyCore } from './foundry-apply';
import { moduleCore } from './foundry-module-core';
import { tableCore } from './foundry-module-table';

// Waypoint Bridge, the Foundry VTT module that links a world to the Waypoint desktop app on the same computer. Waypoint
// serves it (desktop/foundry-bridge.ts), so Foundry installs it from a manifest URL on 127.0.0.1 and nothing comes from
// the internet. It runs only in the paired GM's browser.
//
// The module is a thin loader around a core. The core (lib/foundry-module-core.ts and lib/foundry-module-table.ts) does
// the work: the live link, the Director window, the combat copilot, sound, chat commands, regions and the session. When
// the world opens, the loader asks Waypoint on this computer for its current core (/v1/core.js), so a Waypoint update
// updates the module too without reinstalling it in Foundry; without Waypoint it runs the core it was built with. Both
// are JavaScript for Foundry 12 and newer, not Waypoint code.
export const bridgeModuleId = 'waypoint-bridge';
// Raise it whenever the core changes. A world opened before Waypoint runs the core its module was built with, and
// Waypoint tells the DM to reload Foundry only when that module's version is older than this one. The playbook tests
// hold the core's fingerprint at this version, so a changed core with the same version fails them.
export const bridgeModuleVersion = '1.1.3';
// The name of the sync command. It changes whenever an older core would get a newer bundle wrong, so that core answers
// that it does not know the command instead of applying it. A world opened before Waypoint runs the core its module was
// built with, and Waypoint Bridge 1.1.1's own core put a re-exported map's walls and lights next to the old ones.
export const syncCommand = 'sync-v2';

export function bridgeManifest(base: string) {
  return {
    id: bridgeModuleId,
    title: 'Waypoint Bridge',
    description:
      "Links this world to the Waypoint DM companion on the same computer: live sync of the wiki, handouts, maps, roll tables and creatures; the Waypoint Director (scene notes, plays, clocks, encounters, the session); a combat copilot; Waypoint's sound library; chat commands and tagged regions. Nothing leaves the computer.",
    version: bridgeModuleVersion,
    compatibility: { minimum: '12', verified: '14' },
    authors: [{ name: 'Waypoint' }],
    esmodules: ['scripts/waypoint-bridge.js'],
    manifest: base + '/module.json',
    download: base + '/waypoint-bridge.zip',
  };
}

// What the core is given, so the same code runs in Foundry and in the stand-in (scripts/foundry-stand-in.ts).
export const coreParams = [
  'game',
  'ui',
  'Hooks',
  'foundry',
  'CONFIG',
  'ChatMessage',
  'Roll',
  'fetch',
  'console',
];

const fill = (s: string, base: string) =>
  s
    .split('__WAYPOINT_URL__')
    .join(base)
    .split('__WAYPOINT_VERSION__')
    .join(bridgeModuleVersion)
    .split('__WAYPOINT_SYNC__')
    .join(syncCommand);

// The core as a function body: it returns what the loader boots.
function coreBody(base: string) {
  return fill(
    "'use strict';\n" +
      foundryApplyCore +
      '\n' +
      moduleCore +
      '\n' +
      tableCore +
      '\nconst api = { pair, pairDialog, reconnect: start, status, open: (tab) => table.director.open(tab), director: table.director, audio: table.audio };' +
      '\nreturn { version: VERSION, loader: LOADER, boot, pair, pairDialog, reconnect: start, status, upload, open: api.open, table, api };\n',
    base,
  );
}

// The current core, which Waypoint serves at /v1/core.js.
export function bridgeCore(base: string) {
  return { version: bridgeModuleVersion, code: coreBody(base) };
}

// The module's script: the loader, with the core it was built with.
export function bridgeScript(base: string) {
  return (
    fill(loaderScript, base) +
    '\nfunction bundledCore(' +
    coreParams.join(', ') +
    ') {\n' +
    coreBody(base) +
    '}\n'
  );
}

const loaderScript = String.raw`// Waypoint Bridge for Foundry VTT. It talks only to the Waypoint app on this computer (the address below).
const ID = 'waypoint-bridge';
// What a core needs of this loader; a core that needs more is not run.
const LOADER = 1;
const core = { now: null };
const loopback = /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?(\/|$)/i;
const gen = () => Number((game.release && game.release.generation) || String(game.version || '0').split('.')[0]);
// The page's own fetch, called as a plain function (a browser refuses it called as another object's method).
const globals = () => [game, ui, Hooks, foundry, CONFIG, ChatMessage, Roll, (...a) => fetch(...a), console];
const bundled = () => bundledCore(...globals());
const userScope = () => {
  const s = globalThis.CONST && CONST.SETTING_SCOPES;
  return (s && s.USER) || '';
};
// A pairing an earlier version kept in this browser moves to the GM's user once. Nothing to move: null, so the
// link starts at once.
function movePairing() {
  if (!userScope() || game.settings.get(ID, 'token')) return null;
  let old = '';
  try {
    old = JSON.parse(globalThis.localStorage.getItem(ID + '.token') || '""');
  } catch (e) {
    old = '';
  }
  if (typeof old !== 'string' || !old) return null;
  return game.settings.set(ID, 'token', old).then(() => {
    try {
      globalThis.localStorage.removeItem(ID + '.token');
    } catch (e) {
      // The browser's storage is not available; the pairing is moved all the same.
    }
  });
}

function useCore(c, from) {
  core.now = c;
  const mod = game.modules.get(ID);
  if (mod) mod.api = c.api;
  c.boot({ loader: LOADER, from });
}
// Waypoint's current core, if Waypoint is open on this computer; it waits a few seconds at most.
async function current(url, token) {
  const stop = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = stop ? setTimeout(() => stop.abort(), 3000) : null;
  const init = { headers: { Authorization: 'Bearer ' + token }, signal: stop ? stop.signal : undefined };
  let res;
  try {
    try {
      res = await fetch(url + '/v1/core.js', Object.assign({ targetAddressSpace: 'loopback' }, init));
    } catch (e) {
      if (!(e instanceof TypeError) || !/address ?space/i.test(String(e.message))) throw e;
      res = await fetch(url + '/v1/core.js', init);
    }
  } finally {
    if (timer) clearTimeout(timer);
  }
  if (!res.ok) throw new Error('Waypoint answered ' + res.status);
  const r = await res.json();
  if (!r || typeof r.code !== 'string') throw new Error('Waypoint sent no core');
  const c = new Function('game', 'ui', 'Hooks', 'foundry', 'CONFIG', 'ChatMessage', 'Roll', 'fetch', 'console', r.code)(...globals());
  if (!c || typeof c.boot !== 'function') throw new Error('that core does not start');
  if (Number(c.loader) > LOADER) throw new Error('that core needs a newer Waypoint Bridge; reinstall it from Waypoint');
  return c;
}

Hooks.once('init', () => {
  game.settings.register(ID, 'url', {
    name: 'Waypoint address',
    hint: 'Where the Waypoint app listens on this computer. Change it only if Waypoint shows another address.',
    scope: 'client',
    config: true,
    type: String,
    default: '__WAYPOINT_URL__',
    onChange: () => game.user && game.user.isGM && core.now && core.now.reconnect(),
  });
  // The pairing: on Foundry 13 and newer it is kept with the GM's Foundry user on the server, so it survives another
  // browser, a cleared cache and a module update; older Foundry keeps it in this browser. Only the GM uses it, and it
  // works only from this computer, because Waypoint answers only on 127.0.0.1.
  game.settings.register(ID, 'token', { scope: userScope() || 'client', config: false, type: String, default: '' });
  // The GM's choices, the session, and the GM's own notes (fight notes, region tags and their text): kept in this
  // browser, because world settings and document flags reach every player's browser.
  for (const name of ['options', 'session', 'notes']) game.settings.register(ID, name, { scope: 'client', config: false, type: Object, default: {} });
  // Where each of Waypoint's sounds is in the world's files, so it is copied once.
  game.settings.register(ID, 'sounds', { scope: 'world', config: false, type: Object, default: {} });
  // Buttons, not settings: saving the settings form can reload Foundry (other modules' settings ask for it), and a
  // reload would close the pairing dialog. Each button opens its window and saves nothing.
  const App = foundry.applications && foundry.applications.api && foundry.applications.api.ApplicationV2;
  const starting = () => ui.notifications.info('Waypoint Bridge is still starting. Try again in a moment.');
  if (App) {
    class PairMenu extends App {
      render() {
        if (core.now) core.now.pairDialog();
        else starting();
        return Promise.resolve(this);
      }
    }
    class DirectorMenu extends App {
      render() {
        if (core.now) core.now.open();
        else starting();
        return Promise.resolve(this);
      }
    }
    game.settings.registerMenu(ID, 'pair', {
      name: 'Pair with Waypoint',
      label: 'Pair',
      hint: 'Type the code Waypoint shows. You pair once: the pairing stays with your Foundry user (on Foundry 12, with this browser).',
      icon: 'fa-solid fa-link',
      type: PairMenu,
      restricted: true,
    });
    game.settings.registerMenu(ID, 'director', {
      name: 'Waypoint Director',
      label: 'Open',
      hint: 'The campaign as Waypoint knows it, for you alone: scene notes, plays, clocks, encounters, sound and the session. Alt+W opens it too.',
      icon: 'fa-solid fa-compass',
      type: DirectorMenu,
      restricted: true,
    });
  }
  if (game.keybindings)
    game.keybindings.register(ID, 'director', {
      name: 'Open the Waypoint Director',
      editable: [{ key: 'KeyW', modifiers: ['Alt'] }],
      restricted: true,
      onDown: () => {
        if (core.now) core.now.open();
        return true;
      },
    });
});
function begin() {
  const url = String(game.settings.get(ID, 'url') || '').replace(/\/+$/, '');
  const token = game.settings.get(ID, 'token') || '';
  // Only a paired browser, and only from this computer, runs a core Waypoint sends.
  if (!token || !loopback.test(url)) return useCore(bundled(), 'module');
  current(url, token)
    .then((c) => useCore(c, 'waypoint'))
    .catch((e) => {
      console.info('Waypoint Bridge: running the core it was installed with (' + e.message + ').');
      useCore(bundled(), 'module');
    });
}
Hooks.once('ready', () => {
  if (!game.user || !game.user.isGM) return;
  if (gen() < 12) return ui.notifications.error('Waypoint Bridge needs Foundry VTT 12 or newer.');
  const moving = movePairing();
  if (!moving) return begin();
  moving
    .catch((e) => console.info('Waypoint Bridge: the pairing stays in this browser (' + e.message + ').'))
    .then(begin);
});
`;
