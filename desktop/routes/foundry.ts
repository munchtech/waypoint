// The Foundry VTT live link (desktop/foundry-link.ts) with the app's own pieces: where its settings live, the app version
// for the module, and the save dialog for the module's zip. It starts with the window if the DM left it on.
import { app, dialog } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { foundryLink } from '../foundry-link';
import { atomicWrite, dataDir, smoke, state, type Route } from '../runtime';

const file = path.join(dataDir, 'foundry-bridge.json');
const link = foundryLink({
  load: () => {
    try {
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      return null;
    }
  },
  save: (saved) => atomicWrite(file, saved),
  version: app.getVersion(),
  soundDir: path.join(__dirname, 'data', 'sounds'),
  saveZip: async (zip, name) => {
    const options = {
      title: 'Save the Waypoint Bridge module',
      defaultPath: path.join(app.getPath('downloads'), name),
      filters: [{ name: 'Zip archive', extensions: ['zip'] }],
    };
    const result = state.win
      ? await dialog.showSaveDialog(state.win, options)
      : await dialog.showSaveDialog(options);
    if (result.canceled || !result.filePath) return null;
    fs.writeFileSync(result.filePath, zip);
    return result.filePath;
  },
});

export const foundryRoute: Route = (req) => link.route(req);
export async function startFoundryLink() {
  if (!smoke) await link.autostart();
}
export function stopFoundryLink() {
  return link.stop();
}
