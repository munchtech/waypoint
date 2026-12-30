// A save that takes long to open, as an older one does while it is upgraded: the window is there first and says so, and is
// never left blank (desktop/main.ts). Starts the built app itself on an empty data folder, with a wait put into a copy of
// it that is longer than Chromium gives its own helpers.
//   node scripts/ui-slow-open.mjs [--seconds 17]
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const i = process.argv.indexOf('--seconds'),
  wait = 1000 * (i < 0 ? 17 : Number(process.argv[i + 1])),
  root = path.resolve(import.meta.dirname, '..'),
  sleep = (ms) => new Promise((done) => setTimeout(done, ms)),
  folder = (name) => fs.mkdtempSync(path.join(os.tmpdir(), 'waypoint-ui-slow-' + name + '-')),
  build = folder('build'),
  data = folder('data'),
  main = path.join(build, 'main.cjs');
fs.cpSync(path.join(root, 'desktop', 'build'), build, { recursive: true });
const code = fs.readFileSync(main, 'utf8'),
  opens = 'new CampaignStore(dataDir)';
if (code.split(opens).length !== 2)
  throw new Error('main.cjs no longer opens the save once, as ' + opens);
fs.writeFileSync(
  main,
  code.replace(
    opens,
    `(console.log('SAVE '+Date.now()),Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,${wait}),${opens})`,
  ),
);

let said = '';
const app = spawn(
    path.join(root, 'node_modules/electron/dist/electron.exe'),
    [main, '--user-data-dir=' + data, '--remote-debugging-port=0'],
    { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true },
  ),
  fails = [],
  check = (what, ok, saw = '') => {
    console.log((ok ? 'ok   ' : 'FAIL ') + what + (ok || !saw ? '' : ' · ' + saw));
    if (!ok) fails.push(what);
  };
app.stdout.on('data', (d) => (said += d));
app.stderr.on('data', (d) => (said += d));
// Asks the page something. While the save is being opened nothing answers, so each try has its own time.
async function ask(expression) {
  const port = fs.readFileSync(path.join(data, 'DevToolsActivePort'), 'utf8').split('\n')[0],
    pages = await fetch(`http://127.0.0.1:${port}/json/list`, {
      signal: AbortSignal.timeout(3000),
    }).then((r) => r.json()),
    page = pages.find((p) => p.type === 'page'),
    socket = new WebSocket(page.webSocketDebuggerUrl);
  try {
    return await Promise.race([
      new Promise((done, fail) => {
        socket.onerror = fail;
        socket.onopen = () =>
          socket.send(
            JSON.stringify({
              id: 1,
              method: 'Runtime.evaluate',
              params: { expression, returnByValue: true },
            }),
          );
        socket.onmessage = (e) => done(JSON.parse(e.data).result?.result?.value);
      }),
      sleep(3000),
    ]);
  } finally {
    socket.close();
  }
}
try {
  let page;
  for (const end = Date.now() + wait + 60000; !page && Date.now() < end; await sleep(300))
    page = await ask(
      "document.querySelector('.app')?JSON.stringify(performance.timeOrigin+performance.getEntriesByName('first-contentful-paint')[0].startTime):''",
    ).catch(() => '');
  const began = Number(/SAVE (\d+)/.exec(said)?.[1]);
  check('the app opens after a long wait for the save', !!page && !!began, said.slice(-400));
  check(
    'the window says so before the save is opened',
    Number(page) < began + 1500,
    `drawn ${Math.round(Number(page) - began)} ms after`,
  );
  check(
    'none of its helpers gave up on it',
    !/crashed or was terminated/.test(said),
    said.slice(-400),
  );
} finally {
  spawnSync('taskkill', ['/pid', String(app.pid), '/t', '/f'], { stdio: 'ignore' });
  for (const dir of [build, data])
    for (let n = 0; n < 20 && fs.existsSync(dir); n++) {
      try {
        fs.rmSync(dir, { recursive: true, force: true });
      } catch {
        await sleep(300);
      }
    }
}
console.log(
  fails.length ? fails.length + ' failed: ' + fails.join('; ') : 'A slow save opens well.',
);
process.exit(fails.length ? 1 : 0);
