// The Electron main process: the app window, the local request bridge, the audio protocol and the quit sequence.
// The paths the renderer asks for are answered in routes/, and the packaged self-check lives in smoke-test.ts.
import { dataDir, smoke, state, closeRules } from './runtime';
import { route } from './routes';
import { cancelGeneration } from './routes/ai';
import { applySavedTheme } from './routes/appearance';
import { backUp, startBackups } from './routes/backup';
import { startFoundryLink, stopFoundryLink } from './routes/foundry';
import { runSmokeTest } from './smoke-test';
import { cancelRestart, installOnQuit, startUpdates } from './updater';
import { safeWebLink } from '../lib/safe-web-link';
import { audioRange } from '../lib/transcript';
import { Readable } from 'node:stream';
import { CampaignStore } from './campaign-store';
import { RecordingLibrary } from './recordings';
import {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  shell,
  desktopCapturer,
  dialog,
  nativeTheme,
  protocol,
} from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'waypoint-audio',
    privileges: {
      standard: true,
      secure: true,
      stream: true,
      supportFetchAPI: true,
      corsEnabled: true,
    },
  },
]);
function trusted(event: Electron.IpcMainInvokeEvent) {
  const { win } = state;
  if (!win || event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame)
    throw new Error('Unknown application window.');
}
// The page saves edits once typing pauses, so before the window closes it is asked to write the ones still waiting.
// A crashed page is not asked, and one that does not answer within a few seconds is not waited for.
function flushEdits(win: BrowserWindow) {
  return new Promise<void>((resolve) => {
    if (win.webContents.isCrashed()) return resolve();
    const answered = (event: Electron.IpcMainEvent) => {
      if (event.sender === win.webContents) finish();
    };
    const timer = setTimeout(finish, 4000);
    function finish() {
      clearTimeout(timer);
      ipcMain.removeListener('waypoint:flushed', answered);
      resolve();
    }
    ipcMain.on('waypoint:flushed', answered);
    win.webContents.send('waypoint:flush');
  });
}
// Opening the save holds up everything in this process, and for long when an older one is upgraded first. So it waits until
// the window says "Opening your campaigns…". Done any sooner, the helpers Chromium starts beside this process give up on
// it after 15 seconds, and the window can stay blank.
let openSave = () => {};
const saveOpen = new Promise<void>((done) => {
  openSave = () => {
    if (!state.store && !state.storeError)
      try {
        state.store = new CampaignStore(dataDir);
      } catch (e) {
        state.storeError = e instanceof Error ? e.message : 'Campaign migration failed';
      }
    done();
  };
});
// Until the page's first words are on the screen, which takes seconds on a busy computer. A window that is out of sight
// draws nothing, and is not waited for.
const drawn = (win: BrowserWindow) =>
  Promise.race([
    win.webContents
      .executeJavaScript(
        `new Promise((done) => {
          new PerformanceObserver((seen) => {
            if (seen.getEntriesByName('first-contentful-paint').length) done(0);
          }).observe({ type: 'paint', buffered: true });
          document.addEventListener('visibilitychange', () => done(0), { once: true });
          if (document.hidden) done(0);
        })`,
      )
      .catch(() => {}),
    sleep(10_000),
  ]);
ipcMain.handle('waypoint:request', async (event, req) => {
  trusted(event);
  await saveOpen;
  try {
    return await route(req);
  } catch (e) {
    return {
      status: 502,
      body: {
        error:
          e instanceof Error
            ? e.message
            : 'The local engine could not finish. Your campaign is safe.',
      },
    };
  }
});
// The first time Waypoint opens after storage version 3, the older restore points are made small one at a time.
async function slimOldPoints() {
  try {
    while (await state.store?.slimOldPoint()) await sleep(1000);
  } catch (e) {
    console.error('An old restore point could not be made smaller', e);
  }
}
ipcMain.handle('waypoint:cancel', (event) => {
  trusted(event);
  cancelGeneration();
});
const locked = app.requestSingleInstanceLock();
if (!locked) app.quit();
else {
  app.on('second-instance', () => {
    state.win?.restore();
    state.win?.focus();
  });
  app.whenReady().then(() => {
    applySavedTheme();
    void startFoundryLink();
    // The speech helper is too large to ship inside the app. The installed app looks in %LOCALAPPDATA%\Waypoint, because
    // an update replaces everything in its install folder.
    const speechRoots = [
      path.join(process.env.LOCALAPPDATA || app.getPath('appData'), 'Waypoint'),
      app.isPackaged
        ? path.dirname(app.getPath('exe'))
        : path.resolve(__dirname, '..', '..', '..', '..', 'outputs'),
    ]
      .filter((dir): dir is string => Boolean(dir))
      .map((dir) => path.join(dir, 'Waypoint-Speech'));
    const speechScript = path.join(dataDir, 'speech-worker.py');
    // Rewritten only when this version ships a different helper, so a normal launch does not write it.
    const speechSource = fs.readFileSync(path.join(__dirname, 'speech-worker.py'));
    let speechWritten: Buffer | undefined;
    try {
      speechWritten = fs.readFileSync(speechScript);
    } catch {}
    if (!speechWritten?.equals(speechSource)) fs.writeFileSync(speechScript, speechSource);
    const library = (state.library = new RecordingLibrary(dataDir, speechRoots, speechScript));
    protocol.handle('waypoint-audio', (request) => {
      try {
        const url = new URL(request.url);
        if (url.hostname !== 'recording' || !['GET', 'HEAD'].includes(request.method))
          return new Response(null, { status: 403 });
        const file = library.audioFile(url.pathname.slice(1)),
          size = fs.statSync(file).size;
        let range;
        try {
          range = audioRange(request.headers.get('range'), size);
        } catch {
          return new Response(null, {
            status: 416,
            headers: { 'Content-Range': 'bytes */' + size },
          });
        }
        const types: Record<string, string> = {
          '.webm': 'audio/webm',
          '.wav': 'audio/wav',
          '.mp3': 'audio/mpeg',
          '.m4a': 'audio/mp4',
          '.ogg': 'audio/ogg',
          '.flac': 'audio/flac',
        };
        const headers: Record<string, string> = {
          'Access-Control-Allow-Origin': 'null',
          'Content-Type': types[path.extname(file)],
          'Accept-Ranges': 'bytes',
          'Content-Length': String(Math.max(0, range.end - range.start + 1)),
          'Cache-Control': 'no-store',
        };
        if (range.status === 206)
          headers['Content-Range'] = `bytes ${range.start}-${range.end}/${size}`;
        return new Response(
          request.method === 'HEAD' || !size
            ? null
            : (Readable.toWeb(
                fs.createReadStream(file, { start: range.start, end: range.end }),
              ) as ReadableStream),
          { status: range.status, headers },
        );
      } catch {
        return new Response(null, { status: 404 });
      }
    });
    const win = (state.win = new BrowserWindow({
      width: 1420,
      height: 940,
      minWidth: 850,
      minHeight: 650,
      title: 'Waypoint',
      icon: path.join(__dirname, 'renderer', 'waypoint-icon.png'),
      backgroundColor: nativeTheme.shouldUseDarkColors ? '#111920' : '#f1eee7',
      show: !smoke,
      autoHideMenuBar: true,
      webPreferences: {
        preload: path.join(__dirname, 'preload.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    }));
    // Whether the page has written its waiting edits for this close, and whether it is writing them now.
    let flushed = false,
      flushing = false;
    Menu.setApplicationMenu(
      Menu.buildFromTemplate([
        {
          label: 'Waypoint',
          submenu: [
            { label: 'Open app data folder', click: () => shell.openPath(dataDir) },
            { type: 'separator' },
            { role: 'quit' },
          ],
        },
        {
          label: 'View',
          submenu: [
            { role: 'resetZoom' },
            { role: 'zoomIn' },
            { role: 'zoomOut' },
            { type: 'separator' },
            { role: 'togglefullscreen' },
          ],
        },
      ]),
    );
    win.webContents.setWindowOpenHandler(({ url }) => {
      const safe = safeWebLink(url);
      if (safe)
        void shell
          .openExternal(safe)
          .catch(() =>
            dialog.showErrorBox(
              'Could not open link',
              'Open this address in your browser: ' + safe,
            ),
          );
      return { action: 'deny' };
    });
    win.webContents.on('will-prevent-unload', (event) => {
      if (smoke) {
        event.preventDefault();
        return;
      }
      const choice = dialog.showMessageBoxSync(win, {
        type: 'warning',
        buttons: ['Keep Waypoint open', 'Close without saving'],
        defaultId: 0,
        cancelId: 0,
        message: 'Some campaign changes are not saved yet.',
        detail:
          'Keep Waypoint open until saving finishes. If saving has failed, export a backup first.',
      });
      if (choice === 1) event.preventDefault();
      else {
        flushed = false;
        cancelRestart();
      }
    });
    win.webContents.on('will-navigate', (e) => e.preventDefault());
    win.webContents.session.setPermissionRequestHandler((wc, permission, callback) =>
      callback(
        wc === state.win?.webContents &&
          (permission === 'media' || permission === 'display-capture'),
      ),
    );
    win.webContents.session.setPermissionCheckHandler(
      (wc, permission) =>
        wc === state.win?.webContents &&
        (permission === 'media' || permission === 'display-capture'),
    );
    win.webContents.session.setDisplayMediaRequestHandler(async (request, callback) => {
      if (request.frame !== state.win?.webContents.mainFrame) {
        callback({});
        return;
      }
      try {
        const screens = await desktopCapturer.getSources({
          types: ['screen'],
          thumbnailSize: { width: 0, height: 0 },
        });
        if (!screens.length) {
          callback({});
          return;
        }
        callback({ video: screens[0], audio: 'loopback' });
      } catch {
        callback({});
      }
    });
    win.on('closed', () => {
      state.playerWin?.destroy();
      state.win = null;
    });
    win.on('close', (event) => {
      if (library.isRecording || library.isTranscribing) {
        event.preventDefault();
        dialog.showMessageBoxSync(win, {
          type: 'info',
          message: 'Stop recording or transcription before closing Waypoint.',
          detail: 'Your saved audio stays on disk. Use Stop & save or Stop transcription first.',
        });
        return;
      }
      if (flushed) return;
      event.preventDefault();
      if (flushing) return;
      flushing = true;
      void flushEdits(win).then(() => {
        flushing = false;
        flushed = true;
        backUp();
        if (!win.isDestroyed()) win.close();
      });
    });

    win.webContents.on('did-fail-load', (_e, code, description) => {
      console.error('Renderer load failed', code, description);
      if (smoke) app.exit(1);
    });
    win.webContents.on('render-process-gone', () => {
      console.error('Renderer process failed');
      if (smoke) app.exit(1);
    });
    win.webContents.on('did-finish-load', () => {
      console.log('Waypoint desktop renderer loaded.');
      void drawn(win).then(() => {
        openSave();
        if (smoke) void runSmokeTest(win);
        else {
          void sleep(10_000).then(slimOldPoints);
          startBackups();
        }
      });
    });
    win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
    startUpdates();
  });
}
let quitting = false;
app.on('before-quit', (event) => {
  if (!quitting && locked && state.win) {
    event.preventDefault();
    state.win.close();
  }
});
app.on('window-all-closed', () => {
  cancelGeneration();
  quitting = true;
  app.quit();
});
app.on('will-quit', () => {
  cancelGeneration();
  void stopFoundryLink();
  state.library?.close();
  state.store?.close();
  closeRules();
  installOnQuit();
});
