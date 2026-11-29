// What the players see: the separate player display window, and the player site, one HTML file per campaign the DM shares.
import { app, BrowserWindow, dialog, shell } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { rememberSitePath, siteFileName, sitePathFor, type SiteStore } from '../../lib/site-file';
import {
  dataDir,
  routeTable,
  smoke,
  state,
  type LocalRequest,
  type LocalResponse,
} from '../runtime';

async function playerDisplay(req: LocalRequest, clear: boolean): Promise<LocalResponse> {
  // Loaded on first use, with its Markdown renderer, so a launch that never shows the players skips them.
  const { playerDocument } = await import('../../lib/player-display');
  const html = playerDocument(
    clear
      ? { title: 'The story continues…', body: 'Waiting for your dungeon master.' }
      : JSON.parse(req.body || '{}'),
  );
  if (!state.playerWin || state.playerWin.isDestroyed()) {
    if (clear) return { status: 200, body: { ok: true } };
    const playerWin = (state.playerWin = new BrowserWindow({
      width: 1000,
      height: 760,
      show: !smoke,
      title: 'Waypoint · Player display',
      autoHideMenuBar: true,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        partition: 'waypoint-player',
      },
    }));
    playerWin.setMenu(null);
    playerWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    playerWin.webContents.on('will-navigate', (e) => e.preventDefault());
    playerWin.webContents.session.setPermissionRequestHandler((_w, _p, cb) => cb(false));
    playerWin.on('closed', () => {
      state.playerWin = null;
    });
  }
  // A map image makes the page too long for a data: URL (Chromium stops near 2MB), so a large page goes through a file.
  const url = 'data:text/html;charset=utf-8,' + encodeURIComponent(html);
  if (url.length > 1_500_000) {
    const file = path.join(dataDir, 'player-display.html');
    fs.writeFileSync(file, html, 'utf8');
    await state.playerWin.loadFile(file);
  } else await state.playerWin.loadURL(url);
  if (!smoke) state.playerWin.show();
  return { status: 200, body: { ok: true } };
}

// The player site: each campaign keeps its own site file. Waypoint asks where to keep it the first time, remembers the
// path, and rewrites the file on every send. Every site request names its campaign; this reads the request and the
// remembered paths, or returns null when no campaign is named.
const siteFile = path.join(dataDir, 'site.json');
function siteRequest(req: LocalRequest) {
  const body = JSON.parse(req.body || '{}') as {
    html?: unknown;
    choose?: unknown;
    campaign?: { id?: unknown; name?: unknown };
    reveal?: unknown;
  };
  const id = typeof body.campaign?.id === 'string' ? body.campaign.id.slice(0, 120) : '';
  if (!id) return null;
  let store: SiteStore = {};
  try {
    store = JSON.parse(fs.readFileSync(siteFile, 'utf8')) as SiteStore;
  } catch {}
  return { body, id, store };
}
const noCampaign = () => ({ status: 400, body: { error: 'Choose a campaign first.' } });

export const playersRoute = routeTable({
  'POST /api/player/show': (req) => playerDisplay(req, false),
  'POST /api/player/clear': (req) => playerDisplay(req, true),
  'POST /api/site/where': async (req) => {
    const site = siteRequest(req);
    if (!site) return noCampaign();
    const own = site.store.campaigns?.[site.id] || '';
    return { status: 200, body: { path: own && fs.existsSync(own) ? own : '' } };
  },
  'POST /api/site/open': async (req) => {
    const site = siteRequest(req);
    if (!site) return noCampaign();
    const own = site.store.campaigns?.[site.id] || '';
    if (!own || !fs.existsSync(own))
      return { status: 404, body: { error: 'Write the site first, then open it.' } };
    if (site.body.reveal) shell.showItemInFolder(own);
    else {
      const failed = await shell.openPath(own);
      if (failed) return { status: 500, body: { error: failed } };
    }
    return { status: 200, body: { ok: true } };
  },
  'POST /api/site/write': async (req) => {
    const site = siteRequest(req);
    if (!site) return noCampaign();
    const { body, id } = site;
    let { store } = site;
    const name = typeof body.campaign?.name === 'string' ? body.campaign.name : '';
    const legacy = () => {
      try {
        return store.path ? fs.readFileSync(store.path, 'utf8') : null;
      } catch {
        return null;
      }
    };
    const html = body.html;
    if (typeof html !== 'string' || !html.startsWith('<!doctype html>') || html.length > 20000000)
      return { status: 400, body: { error: 'The site page could not be built.' } };
    const found = sitePathFor(store, id, html, legacy());
    let target = found.path;
    if (found.store !== store) {
      store = found.store;
      fs.writeFileSync(siteFile, JSON.stringify(store));
    }
    if (body.choose || !target || !fs.existsSync(path.dirname(target))) {
      const folder = target
        ? path.dirname(target)
        : store.path
          ? path.dirname(store.path)
          : app.getPath('documents');
      const result = await dialog.showSaveDialog({
        title: 'Where should Waypoint keep this campaign’s player site?',
        defaultPath: target || path.join(folder, siteFileName(name)),
        filters: [{ name: 'Web page', extensions: ['html'] }],
      });
      if (result.canceled || !result.filePath) return { status: 200, body: { saved: false } };
      target = result.filePath;
      store = rememberSitePath(store, id, target);
      fs.writeFileSync(siteFile, JSON.stringify(store));
    }
    fs.writeFileSync(target, html);
    return { status: 200, body: { saved: true, path: target } };
  },
});
