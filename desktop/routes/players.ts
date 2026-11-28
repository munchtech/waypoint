// What the players see: the separate player display window, and the player site, one HTML file per campaign the DM shares.
import { app, BrowserWindow, dialog, shell } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { playerDocument } from '../../lib/player-display';
import { rememberSitePath, siteFileName, sitePathFor, type SiteStore } from '../../lib/site-file';
import { dataDir, smoke, state, type Route } from '../runtime';

export const playersRoute: Route = async (req) => {
  if (req.path === '/api/player/show' || req.path === '/api/player/clear') {
    if (req.method !== 'POST') throw new Error('Use POST for player display.');
    const html = playerDocument(
      req.path.endsWith('/clear')
        ? { title: 'The story continues…', body: 'Waiting for your dungeon master.' }
        : JSON.parse(req.body || '{}'),
    );
    if (!state.playerWin || state.playerWin.isDestroyed()) {
      if (req.path.endsWith('/clear')) return { status: 200, body: { ok: true } };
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
  // path, and rewrites the file on every send.
  if (req.path.startsWith('/api/site/') && req.method === 'POST') {
    const body = JSON.parse(req.body || '{}') as {
      html?: unknown;
      choose?: unknown;
      campaign?: { id?: unknown; name?: unknown };
      reveal?: unknown;
    };
    const id = typeof body.campaign?.id === 'string' ? body.campaign.id.slice(0, 120) : '';
    const name = typeof body.campaign?.name === 'string' ? body.campaign.name : '';
    if (!id) return { status: 400, body: { error: 'Choose a campaign first.' } };
    const file = path.join(dataDir, 'site.json');
    let store: SiteStore = {};
    try {
      store = JSON.parse(fs.readFileSync(file, 'utf8')) as SiteStore;
    } catch {}
    const legacy = () => {
      try {
        return store.path ? fs.readFileSync(store.path, 'utf8') : null;
      } catch {
        return null;
      }
    };
    if (req.path === '/api/site/where') {
      const own = store.campaigns?.[id] || '';
      return { status: 200, body: { path: own && fs.existsSync(own) ? own : '' } };
    }
    if (req.path === '/api/site/open') {
      const own = store.campaigns?.[id] || '';
      if (!own || !fs.existsSync(own))
        return { status: 404, body: { error: 'Write the site first, then open it.' } };
      if (body.reveal) shell.showItemInFolder(own);
      else {
        const failed = await shell.openPath(own);
        if (failed) return { status: 500, body: { error: failed } };
      }
      return { status: 200, body: { ok: true } };
    }
    if (req.path !== '/api/site/write') return;
    const html = body.html;
    if (typeof html !== 'string' || !html.startsWith('<!doctype html>') || html.length > 20000000)
      return { status: 400, body: { error: 'The site page could not be built.' } };
    const found = sitePathFor(store, id, html, legacy());
    let target = found.path;
    if (found.store !== store) {
      store = found.store;
      fs.writeFileSync(file, JSON.stringify(store));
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
      fs.writeFileSync(file, JSON.stringify(store));
    }
    fs.writeFileSync(target, html);
    return { status: 200, body: { saved: true, path: target } };
  }
};
