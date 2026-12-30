import { build } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { builtinModules } from 'node:module';
const root = process.cwd(),
  out = path.join(root, 'desktop/build');
// The app version lives in package.json only; the packaged app reads it from the manifest written below.
const { version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const builtins = [...builtinModules, ...builtinModules.map((m) => 'node:' + m)];
fs.mkdirSync(out, { recursive: true });
// The main process runs in Node, so packages must resolve to their Node entry points: without this, a package's `browser` field
// swaps in browser stubs. It must also be one file, because the packaged app ships main.cjs and nothing beside it.
const nodeResolve = {
  mainFields: ['module', 'main'],
  conditions: ['node', 'import', 'module', 'default'],
};
await build({
  configFile: false,
  root,
  publicDir: false,
  resolve: nodeResolve,
  build: {
    outDir: out,
    emptyOutDir: true,
    lib: {
      entry: path.join(root, 'desktop/main.ts'),
      formats: ['cjs'],
      fileName: () => 'main.cjs',
    },
    rolldownOptions: {
      external: ['electron', ...builtins],
      output: { codeSplitting: false },
    },
    target: 'node22',
    minify: false,
  },
});
const stray = fs.readdirSync(out).filter((file) => file !== 'main.cjs');
if (stray.length)
  throw new Error(
    'The main process must build to main.cjs alone, but the build also wrote: ' + stray.join(', '),
  );
fs.copyFileSync('desktop/speech-worker.py', path.join(out, 'speech-worker.py'));
fs.copyFileSync('desktop/preload.cjs', path.join(out, 'preload.cjs'));
fs.cpSync('desktop/data', path.join(out, 'data'), { recursive: true });
fs.writeFileSync(
  path.join(out, 'package.json'),
  JSON.stringify(
    {
      name: 'waypoint',
      productName: 'Waypoint',
      version,
      description: 'A local companion for your D&D campaign',
      author: 'Waypoint',
      license: 'UNLICENSED',
      main: 'main.cjs',
    },
    null,
    2,
  ),
);

// A Node module for the tests or the UI harness, built into its own folder under .sites-runtime.
const nodeModule = (dir, lib, { external = builtins, rolldownOptions, ...options } = {}) =>
  build({
    configFile: false,
    root,
    publicDir: false,
    logLevel: 'warn',
    ...options,
    build: {
      outDir: path.join(root, '.sites-runtime', dir),
      emptyOutDir: true,
      lib: { formats: ['es'], ...lib },
      rolldownOptions: { external, ...rolldownOptions },
      target: 'node22',
      minify: false,
    },
  });
const one = (entry, name) => ({ entry: path.join(root, entry), fileName: () => name });
// The renderer and the modules write to separate folders, so they build side by side.
await Promise.all([
  build({
    configFile: false,
    root: path.join(root, 'desktop/renderer'),
    base: './',
    publicDir: path.join(root, 'public'),
    plugins: [react()],
    build: { outDir: path.join(out, 'renderer'), emptyOutDir: true, target: 'chrome130' },
  }),
  // The cloud engine resolves packages as the main process does, into one file.
  nodeModule('desktop-tests', one('desktop/cloud-engine.ts', 'cloud-engine.mjs'), {
    resolve: nodeResolve,
    rolldownOptions: { output: { codeSplitting: false } },
  }),
  nodeModule('memory-tests', one('scripts/test-memory.ts', 'test-memory.mjs')),
  nodeModule('playbook-tests', one('scripts/test-playbook.ts', 'test-playbook.mjs')),
  nodeModule('night-tests', one('scripts/test-night.ts', 'test-night.mjs')),
  nodeModule('clash-tests', one('scripts/test-clash.ts', 'test-clash.mjs')),
  nodeModule('backup-tests', one('scripts/test-backup.ts', 'test-backup.mjs')),
  nodeModule('ready-tests', one('scripts/test-ready.ts', 'test-ready.mjs')),
  nodeModule('write-up-tests', one('scripts/test-write-up.ts', 'test-write-up.mjs')),
  nodeModule('campaign-tests', one('lib/campaign.ts', 'campaign.mjs')),
  nodeModule('rules-tests', one('scripts/test-rules.ts', 'test-rules.mjs')),
  nodeModule('book-tests', one('scripts/test-book-text.tsx', 'test-book-text.mjs'), {
    external: ['react', 'react/jsx-runtime', 'react-dom/server', ...builtins],
    esbuild: { jsx: 'automatic' },
  }),
  // The UI harness runs these for real: the rules library, the player display, campaign search from the full-text
  // index, the automatic backup, and the packs and how they install.
  nodeModule('ui-harness', {
    entry: {
      'rules-store': path.join(root, 'desktop/rules-store.ts'),
      'player-display': path.join(root, 'lib/player-display.ts'),
      'campaign-store': path.join(root, 'desktop/campaign-store.ts'),
      backup: path.join(root, 'desktop/backup.ts'),
      packs: path.join(root, 'desktop/packs.ts'),
      'update-pack': path.join(root, 'lib/update-pack.ts'),
      // The Foundry live link's routes and a stand-in Foundry world, for scripts/ui-foundry-live.cjs.
      'foundry-link': path.join(root, 'desktop/foundry-link.ts'),
      'foundry-stand-in': path.join(root, 'scripts/foundry-stand-in.ts'),
    },
    fileName: (_format, name) => name + '.mjs',
  }),
]);
console.log('Desktop app, test modules and UI harness modules built.');
