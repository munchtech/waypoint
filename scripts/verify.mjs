// One entry for every routine check. Runs the steps side by side, keeps going after a failure, writes full logs and
// prints one summary.
//   node scripts/verify.mjs [--skip-build] [--quick] [--tour] [--only name,name] [--jobs n] [--logs dir]
//   --quick skips the Electron steps; --tour adds a picture of every screen; --only runs steps whose name contains any given text.
//   --jobs sets how many steps run at once (a third of the processor's threads, up to 6, unless given); --jobs 1 runs them in turn.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { unitSuites } from './test-unit.mjs';

const root = path.resolve(
  path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')),
  '..',
);
const argv = process.argv.slice(2),
  flag = (name) => argv.includes('--' + name),
  value = (name) => {
    const i = argv.indexOf('--' + name);
    return i >= 0 ? argv[i + 1] : undefined;
  };
const electron = path.join(root, 'node_modules/electron/dist/electron.exe');
const logs = path.resolve(
  value('logs') ||
    path.join(os.tmpdir(), 'waypoint-verify-' + new Date().toISOString().replace(/[:.]/g, '-')),
);
fs.mkdirSync(logs, { recursive: true });
const jobs = Math.max(
  1,
  Math.floor(Number(value('jobs'))) || Math.min(6, Math.floor(os.availableParallelism() / 3)),
);
const lintIgnores = ['dist', 'desktop/build/**', 'campaign/**', '.sites-runtime/**'].flatMap(
  (p) => ['--ignore-pattern', p],
);
const node = (name, args, opts = {}) => ({ name, cmd: process.execPath, args, ...opts });
const ui = (name, script, args = [], opts = {}) => ({
  name,
  cmd: electron,
  args: [path.join('scripts', script), ...args],
  electron: true,
  ...opts,
});
const audit = (name, args) => ui(name, 'ui-audit.cjs', args.split(' '), { long: true });
// Every suite has its own data folder and asks for a free port, so steps don't meet. The later ones read what the build
// writes, so the build (with the two checks that don't need it) finishes first. The long ones start first: the run
// then ends with short steps filling the gaps rather than one long step on its own.
const first = { first: true, timeout: 300000 },
  long = { long: true };
const steps = [
  node('typescript', ['node_modules/typescript/bin/tsc', '--noEmit'], first),
  node('eslint', ['node_modules/eslint/bin/eslint.js', '.', ...lintIgnores], first),
  node('build', ['scripts/build-desktop.mjs'], { ...first, build: true }),
  ...unitSuites.map(([name, file, slow]) => node(name, [file], slow ? long : {})),
  ui('ai ui', 'test-ai-ui.cjs'),
  ui('workspaces', 'test-workspaces.cjs', ['--out', path.join(logs, 'workspace-shots')], long),
  ui('seventh bell', 'test-seventh-bell.cjs'),
  ui('session editor ui', 'test-session-editor-ui.cjs'),
  ui('history ui', 'test-history-ui.cjs', ['--disable-gpu']),
  audit('audit demo 1420', '--width 1420 --height 940 --fixture demo'),
  audit('audit demo 900', '--width 900 --height 760 --fixture demo'),
  audit('audit seventh bell 1420', '--width 1420 --height 940 --fixture seventh-bell'),
  audit('audit seventh bell 900', '--width 900 --height 760 --fixture seventh-bell'),
  ui('focus', 'ui-focus.cjs'),
  ui('announce', 'ui-announce.cjs'),
  ui('player', 'ui-player.cjs'),
  ui('maps', 'ui-maps.cjs', ['--out', path.join(logs, 'maps')]),
  ui('homebrew', 'ui-homebrew.cjs', ['--out', path.join(logs, 'homebrew')]),
  ui('restore points', 'ui-restore.cjs'),
  node('slow to open', ['scripts/ui-slow-open.mjs'], { electron: true }),
  ui('automatic backup', 'ui-backup.cjs', ['--out', path.join(logs, 'backup')]),
  ui('are we ready', 'ui-ready.cjs', ['--out', path.join(logs, 'ready')]),
  ui('night written up', 'ui-write-up.cjs', ['--out', path.join(logs, 'write-up')]),
  ui('recorder', 'ui-recorder.cjs', ['--out', path.join(logs, 'recorder')]),
  ui('foundry export', 'ui-foundry.cjs'),
  ui('foundry live', 'ui-foundry-live.cjs', ['--out', path.join(logs, 'foundry-live')], long),
  ui('play screen', 'ui-play.cjs', ['--out', path.join(logs, 'play')], long),
  ui('made up', 'ui-made-up.cjs', ['--out', path.join(logs, 'made-up')]),
  ui('may clash', 'ui-clash.cjs', ['--out', path.join(logs, 'clash')]),
  ui(
    'foresight',
    'ui-foresight.cjs',
    [
      '--fixture',
      path.join(root, 'scripts/fixtures/seventh-bell-v5.waypoint.json'),
      '--out',
      path.join(logs, 'foresight'),
    ],
    long,
  ),
  // The tour runs on The Seventh Bell: the demo campaign has no wiki pages, so two reader states cannot be reached there.
  ...(flag('tour')
    ? [
        ui(
          'tour seventh bell',
          'ui-tour.cjs',
          ['--fixture', 'seventh-bell', '--out', path.join(logs, 'tour-seventh-bell')],
          { timeout: 600000, long: true },
        ),
      ]
    : []),
];
const only = value('only')
  ?.split(',')
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);
const selected = steps.filter(
  (s) =>
    !(flag('skip-build') && s.build) &&
    !(flag('quick') && s.electron) &&
    (!only || only.some((o) => s.name.includes(o))),
);

function runStep(step) {
  return new Promise((resolve) => {
    const started = Date.now(),
      file = path.join(logs, step.name.replace(/\W+/g, '-') + '.log'),
      chunks = [];
    const child = spawn(step.cmd, step.args, {
      cwd: root,
      windowsHide: true,
      env: { ...process.env, ELECTRON_RUN_AS_NODE: undefined },
    });
    const timer = setTimeout(() => {
      chunks.push('\nVERIFY: timed out after ' + (step.timeout || 180000) / 1000 + ' s\n');
      child.kill();
    }, step.timeout || 180000);
    child.stdout.on('data', (d) => chunks.push(d.toString()));
    child.stderr.on('data', (d) => chunks.push(d.toString()));
    child.on('error', (e) => chunks.push('\nVERIFY: could not start: ' + e.message + '\n'));
    child.on('close', (code) => {
      clearTimeout(timer);
      const text = chunks.join('');
      fs.writeFileSync(file, text);
      const lines = text
        .replace(/\x1b\[[0-9;]*m/g, '')
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(
          (l) => l && !/^\(node:\d+\)|ExperimentalWarning|--trace-warnings|^Node\.js v/.test(l),
        );
      // A failing step shows its first error line; a passing one shows its closing summary.
      const last =
        (code !== 0 && lines.find((l) => /error|assert|fail|timed out/i.test(l))) ||
        lines.pop() ||
        '';
      resolve({
        name: step.name,
        ok: code === 0,
        code,
        seconds: (Date.now() - started) / 1000,
        last,
        file,
      });
    });
  });
}

// The suites keep throwaway data folders in the temp folder. A folder is in use until its step exits, so the ones made
// during this run are removed once every step has finished. The logs of this run and the two before it are kept.
const runStarted = Date.now();
const scratch =
  /^(seventh-bell-ui|waypoint-(ui|ui-foundry|ui-packs|ui-rules|ui-store|ai-ui|editor-ui|history-ui|migration-test|packs|pdf-test|pictures|restore|rows|rules-legacy|rules-test|rules-upgrade|save-audit))-[A-Za-z0-9]{6}$/;
function removeScratch() {
  let removed = 0;
  for (const name of fs.readdirSync(os.tmpdir())) {
    if (!scratch.test(name)) continue;
    const dir = path.join(os.tmpdir(), name);
    try {
      if (fs.statSync(dir).birthtimeMs < runStarted - 1000) continue;
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
      removed++;
    } catch {
      // Still in use, or already gone: leave it.
    }
  }
  return removed;
}

function removeOldLogs() {
  const runs = fs
    .readdirSync(os.tmpdir())
    .filter((name) => /^waypoint-verify-\d{4}-\d\d-\d\dT[\d-]+Z$/.test(name))
    .sort();
  for (const name of runs.slice(0, -3))
    try {
      fs.rmSync(path.join(os.tmpdir(), name), { recursive: true, force: true, maxRetries: 3 });
    } catch {
      // Open in another program: leave it for the next run.
    }
}

// npm installs Electron without its program, which comes the first time it is asked for.
if (selected.some((s) => s.electron) && !fs.existsSync(electron)) {
  console.log('Fetching Electron…');
  spawnSync(process.execPath, ['node_modules/electron/install.js'], {
    cwd: root,
    stdio: 'inherit',
  });
}

const results = new Map();
// Prints each step as it finishes, so a failure shows at once.
async function runAll(steps) {
  const waiting = [...steps].sort((a, b) => Number(!!b.long) - Number(!!a.long));
  const worker = async () => {
    for (let step = waiting.shift(); step; step = waiting.shift()) {
      const r = await runStep(step);
      results.set(step, r);
      console.log(
        step.name.padEnd(26) +
          ' ' +
          (r.ok ? 'pass' : 'FAIL (exit ' + r.code + ')').padEnd(14) +
          r.seconds.toFixed(1).padStart(6) +
          ' s  ' +
          r.last.slice(0, 110),
      );
    }
  };
  await Promise.all(Array.from({ length: Math.min(jobs, steps.length) }, worker));
}
await runAll(selected.filter((s) => s.first));
await runAll(selected.filter((s) => !s.first));
const failed = selected.map((s) => results.get(s)).filter((r) => !r.ok);
console.log(
  '\n' +
    (failed.length
      ? failed.length + ' of ' + selected.length + ' steps failed'
      : 'All ' + selected.length + ' steps passed') +
    ' in ' +
    Math.round((Date.now() - runStarted) / 1000) +
    ' s. Logs: ' +
    logs +
    '. Removed ' +
    removeScratch() +
    ' temp data folders.',
);
for (const r of failed) console.log('  ' + r.name + ': ' + r.file);
removeOldLogs();
process.exitCode = failed.length ? 1 : 0;
