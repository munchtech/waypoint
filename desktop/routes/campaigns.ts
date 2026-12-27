// Campaign data: the saved campaigns, the previous save, restore points, recordings, and opening the data folder.
import { app, dialog, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { PictureMissing } from '../campaign-store';
import { dataDir, routeTable, state, type LocalRequest } from '../runtime';

// The last campaign book saved, the only file the window may ask to open.
let savedBook = '';

function campaignStore() {
  if (!state.store) throw new Error(state.storeError || 'Campaign store unavailable');
  return state.store;
}
// The restore point a request names, or null when it names none.
function pointId(req: LocalRequest) {
  const id = Number((JSON.parse(req.body || '{}') as { id?: unknown }).id);
  return Number.isInteger(id) ? id : null;
}
const noPoint = () => ({ status: 400, body: { error: 'Choose a restore point.' } });

export const campaignsRoute = routeTable({
  // The campaign book: the window lays the book out for print, then this prints it to a PDF and asks where to save it.
  'POST /api/campaign-book': async (req) => {
    const win = state.win;
    if (!win) throw new Error('The Waypoint window is not open.');
    const { fileName } = JSON.parse(req.body || '{}') as { fileName?: unknown };
    const name =
      typeof fileName === 'string' && /^[\w.-]{1,100}\.pdf$/.test(fileName)
        ? fileName
        : 'campaign-book.pdf';
    const pdf = await win.webContents.printToPDF({
      pageSize: 'Letter',
      printBackground: true,
      margins: { top: 0.7, bottom: 0.8, left: 0.75, right: 0.75 },
      displayHeaderFooter: true,
      headerTemplate: '<span></span>',
      footerTemplate:
        '<div style="width:100%;text-align:center;font:8pt Georgia,serif;color:#777"><span class="pageNumber"></span></div>',
      generateDocumentOutline: true,
      generateTaggedPDF: true,
    });
    const result = await dialog.showSaveDialog(win, {
      title: 'Save campaign book',
      defaultPath: path.join(app.getPath('documents'), name),
      filters: [{ name: 'PDF document', extensions: ['pdf'] }],
    });
    if (result.canceled || !result.filePath) return { status: 200, body: { saved: false } };
    fs.writeFileSync(result.filePath, pdf);
    savedBook = result.filePath;
    return { status: 200, body: { saved: true, path: result.filePath } };
  },
  'POST /api/campaign-book/open': async (req) => {
    const { path: file } = JSON.parse(req.body || '{}') as { path?: unknown };
    if (!savedBook || file !== savedBook || !fs.existsSync(savedBook))
      return { status: 400, body: { error: 'That book is no longer where it was saved.' } };
    const failed = await shell.openPath(savedBook);
    return failed ? { status: 400, body: { error: failed } } : { status: 200, body: { ok: true } };
  },
  // A Foundry VTT export: the window builds the file (lib/foundry-export.ts) and this asks where to save it.
  'POST /api/foundry-export': async (req) => {
    const win = state.win;
    if (!win) throw new Error('The Waypoint window is not open.');
    const { fileName, bundle } = JSON.parse(req.body || '{}') as {
      fileName?: unknown;
      bundle?: { format?: unknown };
    };
    if (!bundle || bundle.format !== 'waypoint-foundry')
      return { status: 400, body: { error: 'That is not a Foundry export.' } };
    const name =
      typeof fileName === 'string' && /^[\w.-]{1,100}\.foundry\.json$/.test(fileName)
        ? fileName
        : 'campaign.foundry.json';
    const result = await dialog.showSaveDialog(win, {
      title: 'Save for Foundry VTT',
      defaultPath: path.join(app.getPath('documents'), name),
      filters: [{ name: 'Foundry import file', extensions: ['json'] }],
    });
    if (result.canceled || !result.filePath) return { status: 200, body: { saved: false } };
    fs.writeFileSync(result.filePath, JSON.stringify(bundle));
    return { status: 200, body: { saved: true, path: result.filePath } };
  },
  'POST /api/open-data': async () => {
    await shell.openPath(dataDir);
    return { status: 200, body: { ok: true } };
  },
  'POST /api/recordings/*': async (req) => {
    if (!state.library) throw new Error('Recording library unavailable');
    return {
      status: 200,
      body: await state.library.route(
        req.path.slice('/api/recordings/'.length),
        JSON.parse(req.body || '{}'),
      ),
    };
  },
  'POST /api/export-previous': async () => {
    const previous = state.store?.previous();
    if (!previous) throw new Error('No previous save is available yet.');
    const result = await dialog.showSaveDialog({
      title: 'Export previous campaign save',
      defaultPath: 'waypoint-previous-save.json',
      filters: [{ name: 'Campaign backup', extensions: ['json'] }],
    });
    if (!result.canceled && result.filePath)
      fs.writeFileSync(result.filePath, JSON.stringify(previous, null, 2));
    return { status: 200, body: { saved: !result.canceled } };
  },
  'GET /api/restore-points': async () => ({
    status: 200,
    body: { points: campaignStore().restorePoints() },
  }),
  'POST /api/restore-points/keep': async () => ({
    status: 200,
    body: { kept: campaignStore().keepPoint('update') },
  }),
  'POST /api/restore-points/read': async (req) => {
    const store = campaignStore(),
      id = pointId(req);
    return id === null ? noPoint() : { status: 200, body: store.restorePoint(id) };
  },
  'POST /api/restore-points/export': async (req) => {
    const store = campaignStore(),
      id = pointId(req);
    if (id === null) return noPoint();
    const point = store.restorePoint(id),
      created = store.restorePoints().find((p) => p.id === id)?.created || Date.now();
    const result = await dialog.showSaveDialog({
      title: 'Export restore point',
      defaultPath:
        'waypoint-restore-point-' +
        new Date(created).toISOString().slice(0, 16).replace(/[T:]/g, '-') +
        '.json',
      filters: [{ name: 'Campaign backup', extensions: ['json'] }],
    });
    if (!result.canceled && result.filePath)
      fs.writeFileSync(result.filePath, JSON.stringify(point, null, 2));
    return { status: 200, body: { saved: !result.canceled } };
  },
  // Full-text search over the saved campaigns, for matches in campaigns other than the open one.
  'POST /api/campaigns/search': async (req) => {
    const store = campaignStore();
    const { query, exclude } = JSON.parse(req.body || '{}') as {
      query?: unknown;
      exclude?: unknown;
    };
    return {
      status: 200,
      body: {
        hits: store.search(typeof query === 'string' ? query : '', {
          exclude: typeof exclude === 'string' ? exclude : '',
          limit: 8,
        }),
      },
    };
  },
  // `keepsPictures` tells the window its next save may leave out the pictures it has loaded or saved (lib/pictures.ts).
  'GET /api/campaigns': async () => {
    const saved = campaignStore().read() as object | null;
    return { status: 200, body: saved && { ...saved, keepsPictures: true } };
  },
  'POST /api/campaigns': async (req) => {
    const store = campaignStore();
    try {
      store.save(JSON.parse(req.body || '{}'));
    } catch (e) {
      if (e instanceof PictureMissing) return { status: 409, body: { error: e.message } };
      throw e;
    }
    return { status: 200, body: { saved: true, keepsPictures: true } };
  },
});
