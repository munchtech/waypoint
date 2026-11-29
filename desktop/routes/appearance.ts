// The light or dark theme. Waypoint starts dark; the chosen theme is saved in appearance.json as { mode }.
// The older { theme } setting (which could follow Windows) is ignored, so everyone starts dark once unless they chose light.
// Electron's nativeTheme drives prefers-color-scheme in every window and the window frame, so the stylesheet's
// light-dark() colours follow it from the first paint.
import { nativeTheme } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { atomicWrite, dataDir, routeTable } from '../runtime';

type Theme = 'light' | 'dark';
const file = path.join(dataDir, 'appearance.json');
const isTheme = (t: unknown): t is Theme => t === 'light' || t === 'dark';

function savedTheme(): Theme {
  try {
    const { mode } = JSON.parse(fs.readFileSync(file, 'utf8')) as { mode?: unknown };
    return isTheme(mode) ? mode : 'dark';
  } catch {
    return 'dark';
  }
}

// Called once before the first window opens.
export function applySavedTheme() {
  nativeTheme.themeSource = savedTheme();
}

const current = () => ({
  status: 200,
  body: { theme: savedTheme(), dark: nativeTheme.shouldUseDarkColors },
});

export const appearanceRoute = routeTable({
  'GET /api/appearance': async () => current(),
  'POST /api/appearance': async (req) => {
    const { theme } = JSON.parse(req.body || '{}') as { theme?: unknown };
    if (!isTheme(theme)) return { status: 400, body: { error: 'Choose light or dark.' } };
    atomicWrite(file, { mode: theme });
    nativeTheme.themeSource = theme;
    return current();
  },
});
