// The automatic backup (desktop/backup.ts): where it goes, when it last ran, and getting a copy back.
import { app, dialog, shell } from 'electron';
import fs from 'node:fs';
import { Backup } from '../backup';
import { dataDir, routeTable, state } from '../runtime';

const backup = new Backup(dataDir, () => state.store);
const EVERY = 30 * 60 * 1000;

// Run a while after Waypoint opens, every half hour while it is open, and as it closes. A copy is only written when
// something has changed, and a failure is kept for the window to show rather than stopping anything.
export function backUp() {
  try {
    backup.run();
  } catch (e) {
    console.error('The automatic backup could not run', e);
  }
}
export function startBackups() {
  setTimeout(backUp, 20_000).unref();
  setInterval(backUp, EVERY).unref();
}

const oneDrive = () => {
  const folder = process.env.OneDrive || process.env.OneDriveConsumer || '';
  return folder && fs.existsSync(folder) ? folder : '';
};
const status = () => ({ status: 200, body: { ...backup.status(), oneDrive: !!oneDrive() } });

export const backupRoute = routeTable({
  'GET /api/backup': async () => status(),
  // The folder comes from a dialog the DM answers, or is their OneDrive. The window never names one.
  'POST /api/backup/choose': async (req) => {
    const asked = JSON.parse(req.body || '{}') as { oneDrive?: unknown };
    let folder = asked.oneDrive ? oneDrive() : '';
    if (!folder) {
      const options = {
        title: 'Choose where backups go',
        buttonLabel: 'Back up here',
        defaultPath: backup.folder || oneDrive() || app.getPath('documents'),
        properties: ['openDirectory' as const, 'createDirectory' as const],
      };
      const result = await (state.win
        ? dialog.showOpenDialog(state.win, options)
        : dialog.showOpenDialog(options));
      folder = (!result.canceled && result.filePaths[0]) || '';
    }
    if (folder) backup.choose(folder);
    return status();
  },
  'POST /api/backup/run': async () => {
    backup.run();
    return status();
  },
  'POST /api/backup/stop': async () => {
    backup.stop();
    return status();
  },
  'POST /api/backup/open': async () => {
    const failed = backup.folder
      ? await shell.openPath(backup.folder)
      : 'No backup folder is chosen.';
    return failed ? { status: 400, body: { error: failed } } : { status: 200, body: { ok: true } };
  },
  'POST /api/backup/read': async (req) => {
    const { name } = JSON.parse(req.body || '{}') as { name?: unknown };
    return { status: 200, body: backup.read(String(name || '')) };
  },
  // A copy the window opened from a file, given its pictures back. Only a picture that is the one the copy names is ever
  // read from beside it (its name is its hash).
  'POST /api/backup/fill': async (req) => {
    const { document, file } = JSON.parse(req.body || '{}') as {
      document?: unknown;
      file?: unknown;
    };
    return { status: 200, body: backup.fill(document, typeof file === 'string' ? file : '') };
  },
});
