// The Foundry VTT script macro that imports a Waypoint export (lib/foundry-export.ts). The DM pastes it into a new Script
// macro and runs it as a GM. It works on Foundry 10 and newer: folders, journal entries with their pages, roll tables, and,
// in a dnd5e world, NPC actors. Ids come from the file, so running it again updates the same documents; journal pages and
// actor items the DM added in Foundry stay. The text below runs inside Foundry, not Waypoint.
import { foundryApplyCore } from './foundry-apply';

export const foundryMacro =
  String.raw`// Waypoint import for Foundry VTT. Run as a GM, then choose the .foundry.json file Waypoint saved.
// Running it again with a newer file updates what Waypoint made and keeps what you added in Foundry.
if (!game.user || !game.user.isGM) return ui.notifications.warn('Only a GM can import from Waypoint.');
const gen = Number(
  (game.release && game.release.generation) || String(game.version || '0').split('.')[0],
);
if (gen < 10) return ui.notifications.error('Waypoint imports need Foundry VTT 10 or newer.');
const file = await new Promise((resolve) => {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,application/json';
  input.onchange = () => resolve(input.files && input.files[0] ? input.files[0] : null);
  input.oncancel = () => resolve(null);
  input.click();
});
if (!file) return;
let data = null;
try {
  data = JSON.parse(await file.text());
} catch (e) {
  data = null;
}
if (!data || data.format !== 'waypoint-foundry' || (data.version !== 1 && data.version !== 2))
  return ui.notifications.error('That file is not a Waypoint export for Foundry.');
ui.notifications.info('Importing ' + data.campaign + ' from Waypoint…');
const { created, updated, failed, skipped } = await waypointApply(data, { gen });
if (failed.length) console.warn('Waypoint import problems:\n' + failed.join('\n'));
ui.notifications[failed.length ? 'warn' : 'info'](
  'Waypoint import: ' +
    created +
    ' created, ' +
    updated +
    ' updated' +
    (failed.length ? ', ' + failed.length + ' failed (details in the console, F12)' : '') +
    (skipped ? '. Creatures are made only in a dnd5e world; their stat blocks are in the journal.' : '.'),
  { permanent: true },
);

` + foundryApplyCore;
