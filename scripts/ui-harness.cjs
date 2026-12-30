// Shared Electron harness for the visual tools (ui-tour, ui-audit, ui-styles).
// Run the tools with the Electron binary, not node:
//   node_modules/electron/dist/electron.exe scripts/ui-tour.cjs --out <dir>
// Build first with `node scripts/build-desktop.mjs`; the tools load desktop/build/renderer.
const { app, BrowserWindow, ipcMain, nativeTheme } = require('electron');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const { destinations } = require('./ui-nav.cjs');
const root = path.resolve(__dirname, '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// A closed output pipe must never raise Electron's error dialog; the tools can outlive the shell that started them.
for (const stream of [process.stdout, process.stderr]) stream.on('error', () => {});
process.on('uncaughtException', (error) => {
  try {
    fs.writeSync(2, 'UI TOOL ERROR ' + ((error && error.stack) || error) + '\n');
  } catch {}
  app.exit(1);
});
// --key value pairs and bare --flags from the command line.
function parseArgs(argv = process.argv.slice(2)) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) continue;
    const key = argv[i].slice(2),
      next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) out[key] = true;
    else {
      out[key] = next;
      i++;
    }
  }
  return out;
}
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'waypoint-ui-')));
// Hidden windows do not repaint between steps, so windows are shown without focus and repainted by hand.
const states = new Map();
let rulesStore = null,
  rulesStoreLoaded = false;
async function loadRulesStore() {
  if (rulesStoreLoaded) return rulesStore;
  rulesStoreLoaded = true;
  const storeFile = path.join(root, '.sites-runtime/ui-harness/rules-store.mjs'),
    starter = path.join(root, 'desktop/data/srd-5etools.json');
  if (!fs.existsSync(storeFile)) {
    console.warn(
      'rules-store.mjs missing; run node scripts/build-desktop.mjs. Rules library will be empty.',
    );
    return null;
  }
  const { RulesStore } = await import(require('node:url').pathToFileURL(storeFile).href);
  rulesStore = new RulesStore(
    fs.mkdtempSync(path.join(os.tmpdir(), 'waypoint-ui-rules-')),
    starter,
  );
  return rulesStore;
}
// Campaign search runs on the real campaign store, filled with the window's current save.
let CampaignStore = null;
async function savedIn(state) {
  if (!state.snapshot) return null;
  if (!CampaignStore) {
    const file = path.join(root, '.sites-runtime/ui-harness/campaign-store.mjs');
    if (!fs.existsSync(file)) return null;
    ({ CampaignStore } = await import(require('node:url').pathToFileURL(file).href));
  }
  state.campaignStore ||= new CampaignStore(
    fs.mkdtempSync(path.join(os.tmpdir(), 'waypoint-ui-store-')),
  );
  state.campaignStore.save(state.snapshot);
  return state.campaignStore;
}
async function campaignSearch(state, input) {
  const store = await savedIn(state);
  if (!store) return [];
  return store.search(String(input.query || ''), {
    exclude: String(input.exclude || ''),
    limit: 8,
  });
}
// The automatic backup runs for real, on what the window last saved. It is off until a suite gives `state.backupTo`, the
// folder its dialog answers with (and stands for OneDrive), and has the window choose it. `state.today` moves its clock.
let Backup = null;
async function backupAnswer(state, r) {
  const answer = (body) => ({ status: 200, body }),
    what = r.path.slice('/api/backup/'.length);
  if (!state.backup) {
    if (what === 'fill' || (what === 'choose' && state.backupTo)) {
      if (!Backup) {
        const file = path.join(root, '.sites-runtime/ui-harness/backup.mjs');
        ({ Backup } = await import(require('node:url').pathToFileURL(file).href));
      }
      state.backup = new Backup(
        fs.mkdtempSync(path.join(os.tmpdir(), 'waypoint-ui-store-')),
        () => state.campaignStore || null,
        () => state.today || Date.now(),
      );
    } else return answer({ folder: '', current: false, copies: [], oneDrive: true });
  }
  await savedIn(state);
  if (what === 'fill') {
    const { document, file } = JSON.parse(r.body);
    return answer(state.backup.fill(document, file));
  }
  if (what === 'read') return answer(state.backup.read(JSON.parse(r.body).name));
  if (what === 'open') return answer({ ok: true });
  if (what === 'choose') state.backup.choose(state.backupTo);
  if (what === 'run') state.backup.run();
  if (what === 'stop') state.backup.stop();
  return answer({ ...state.backup.status(), oneDrive: true });
}
// Update packs come from the shipped packs folder through the app's own pack reader, with an empty user folder.
let packFolders = null;
async function packRoute(r) {
  if (!packFolders) {
    const file = path.join(root, '.sites-runtime/ui-harness/packs.mjs');
    if (!fs.existsSync(file)) return { status: 200, body: { packs: [] } };
    const { PackFolders } = await import(require('node:url').pathToFileURL(file).href);
    packFolders = new PackFolders(
      path.join(root, 'desktop/data/packs'),
      fs.mkdtempSync(path.join(os.tmpdir(), 'waypoint-ui-packs-')),
    );
  }
  if (r.path === '/api/packs') return { status: 200, body: { packs: packFolders.list() } };
  if (r.path === '/api/packs/read') {
    const pack = packFolders.get(String(JSON.parse(r.body || '{}').id || ''));
    return pack ? { status: 200, body: pack } : { status: 404, body: { error: 'Missing pack' } };
  }
  return { status: 200, body: { ok: true } };
}
// 'seventh-bell' is the campaign as it first shipped; 'seventh-bell-now' has the shipped update installed, as the app
// installs it, so its guides, cards and fights are the ones a table plays from. A suite can also hand over a save.
async function fixtureSnapshot(name) {
  if (typeof name === 'object') return name;
  if (!name || name === 'demo') return null;
  const file = name.startsWith('seventh-bell')
      ? path.join(root, 'scripts/fixtures/seventh-bell-v5.waypoint.json')
      : path.resolve(name),
    save = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (name !== 'seventh-bell-now') return save;
  const { applyUpdate, planUpdate, updatePackSchema } = await import(
      require('node:url').pathToFileURL(
        path.join(root, '.sites-runtime/ui-harness/update-pack.mjs'),
      ).href
    ),
    pack = updatePackSchema.parse(
      JSON.parse(
        fs.readFileSync(path.join(root, 'desktop/data/packs/seventh-bell-v7.json'), 'utf8'),
      ),
    );
  save.campaigns = save.campaigns.map((c) =>
    c.id === save.active
      ? applyUpdate(c, pack, new Set(planUpdate(c, pack).map((change) => change.id)))
      : c,
  );
  return save;
}
// The Foundry live link: a suite can hand it the app's real /api/foundry routes (scripts/ui-foundry-live.cjs); without
// that, the window sees a live link that is off and has never paired, as on a fresh install.
let foundryRoute = null;
const setFoundryRoute = (route) => void (foundryRoute = route);
const foundryOff = {
  on: false,
  port: 0,
  url: '',
  manifest: '',
  error: '',
  code: null,
  pairings: [],
};
async function foundryAnswer(r) {
  const routed = foundryRoute && (await foundryRoute(r));
  if (routed) return routed;
  if (r.path === '/api/foundry/status') return { status: 200, body: foundryOff };
  if (r.path === '/api/foundry/poll')
    return { status: 200, body: { events: [], status: foundryOff } };
  return { status: 400, body: { error: 'The live link is not on in this test.' } };
}
let handlerInstalled = false;
function installHandler() {
  if (handlerInstalled) return;
  handlerInstalled = true;
  ipcMain.handle('waypoint:request', async (e, r) => {
    const state = states.get(e.sender.id) || { snapshot: null };
    if (r.path === '/api/campaigns') {
      if (r.method === 'POST') {
        if (state.saveError) return { status: 502, body: { error: state.saveError } };
        state.snapshot = JSON.parse(r.body);
        return { status: 200, body: { saved: true } };
      }
      return { status: 200, body: state.snapshot };
    }
    if (r.path === '/api/campaigns/search')
      return {
        status: 200,
        body: { hits: await campaignSearch(state, JSON.parse(r.body || '{}')) },
      };
    if (r.path.startsWith('/api/packs')) return packRoute(r);
    if (r.path.startsWith('/api/backup'))
      return backupAnswer(state, r).catch((error) => ({
        status: 502,
        body: { error: error.message },
      }));
    if (r.path.startsWith('/api/foundry/')) return foundryAnswer(r);
    if (r.path === '/api/appearance') {
      if (r.method === 'POST') nativeTheme.themeSource = JSON.parse(r.body || '{}').theme;
      return { status: 200, body: { theme: nativeTheme.themeSource } };
    }
    // Two restore points that hold the current save, so the AI & backups panel has rows to show and restore.
    if (r.path === '/api/restore-points') {
      const campaigns = (state.snapshot?.campaigns || []).map((c) => ({
        name: c.name,
        sessions: c.sessions.length,
      }));
      return {
        status: 200,
        body: {
          points: [
            { id: 2, created: Date.now() - 60000, reason: 'autosave', campaigns, bytes: 4000 },
            { id: 1, created: Date.now() - 24 * 3600000, reason: 'opened', campaigns, bytes: 4000 },
          ],
        },
      };
    }
    if (r.path === '/api/restore-points/read')
      return state.snapshot && !state.restoreFail
        ? { status: 200, body: state.restorePoint || state.snapshot }
        : { status: 400, body: { error: 'That restore point is no longer available.' } };
    if (r.path === '/api/restore-points/export') return { status: 200, body: { saved: false } };
    // The campaign book prints the window the way the app does and saves the PDF in the temp folder, without asking.
    if (r.path === '/api/campaign-book') {
      const pdf = await e.sender.printToPDF({
        pageSize: 'Letter',
        printBackground: true,
        margins: { top: 0.7, bottom: 0.8, left: 0.75, right: 0.75 },
        displayHeaderFooter: true,
        headerTemplate: '<span></span>',
        footerTemplate:
          '<div style="width:100%;text-align:center;font-size:8pt"><span class="pageNumber"></span></div>',
        generateDocumentOutline: true,
      });
      const file = path.join(os.tmpdir(), 'waypoint-ui-book-' + process.pid + '.pdf');
      fs.writeFileSync(file, pdf);
      return { status: 200, body: { saved: true, path: file } };
    }
    // The Foundry export: keep the file in memory so a test can read it.
    if (r.path === '/api/foundry-export') {
      state.foundry = JSON.parse(r.body || '{}');
      return { status: 200, body: { saved: true, path: 'C:/Waypoint/' + state.foundry.fileName } };
    }
    if (r.path === '/api/campaign-book/open') return { status: 200, body: { ok: true } };
    // The player site: keep the written page in memory so a test can read what players would see.
    if (r.path === '/api/site/write') {
      state.siteHtml = JSON.parse(r.body).html;
      return { status: 200, body: { saved: true, path: 'C:\\test\\site.html' } };
    }
    if (r.path === '/api/site/where')
      return { status: 200, body: { path: state.siteHtml ? 'C:\\test\\site.html' : '' } };
    if (r.path === '/api/site/open') {
      state.siteOpened = JSON.parse(r.body || '{}');
      return { status: 200, body: { ok: true } };
    }
    // No Anthropic key is saved in the visual tools, so the AI panels show their "add a key" state and nothing can generate.
    // A suite that wants Claude on gives `state.claude`, which answers each request in its place.
    if (r.path === '/api/generate')
      return {
        status: 200,
        body:
          state.claude && r.method === 'POST'
            ? await state.claude(JSON.parse(r.body))
            : { ready: !!state.claude, provider: 'anthropic', model: 'claude-opus-5-6' },
      };
    if (r.path === '/api/ai-settings')
      return {
        status: 200,
        body: {
          provider: 'anthropic',
          model: 'claude-opus-5-6',
          models: [
            {
              id: 'claude-opus-5-6',
              label: 'Claude Opus 5.6',
              note: 'The most capable of the three. The default.',
            },
            {
              id: 'claude-sonnet-5-6',
              label: 'Claude Sonnet 5.6',
              note: 'Faster, at about half the cost of Opus.',
            },
            {
              id: 'claude-haiku-5-5',
              label: 'Claude Haiku 5.5',
              note: 'The fastest and by far the cheapest, with plainer writing.',
            },
          ],
          hasKey: false,
          canStoreKey: true,
        },
      };
    if (r.path === '/api/rules/creatures') {
      const store = await loadRulesStore(),
        { names } = JSON.parse(r.body || '{}');
      return { status: 200, body: { known: store ? store.creatures(names) : names } };
    }
    if (r.path === '/api/rules/search' || r.path === '/api/rules/entry') {
      const store = await loadRulesStore();
      if (!store)
        return {
          status: 200,
          body: r.path.endsWith('search')
            ? { entries: [], total: 0, offset: 0, facets: { kinds: [], sources: [], editions: [] } }
            : {},
        };
      const input = JSON.parse(r.body || '{}');
      try {
        return {
          status: 200,
          body: r.path.endsWith('search') ? store.search(input) : store.get(input.id),
        };
      } catch (error) {
        return { status: 500, body: { error: error.message } };
      }
    }
    // The player display: keeps what was sent, so a suite can check what the players would see.
    if (r.path === '/api/player/show') {
      state.player = JSON.parse(r.body || '{}');
      return { status: 200, body: { ok: true } };
    }
    // Recordings: keeps what was asked, so a suite can check it, and refuses audio while recordingFail is set.
    if (r.path.startsWith('/api/recordings/')) {
      const action = r.path.slice('/api/recordings/'.length);
      if (action === 'list') return { status: 200, body: { recordings: [] } };
      state.recordings = [
        ...(state.recordings || []),
        { action, body: JSON.parse(r.body || '{}') },
      ];
      if (action === 'chunk' && state.recordingFail)
        return { status: 502, body: { error: state.recordingFail } };
      const starts = state.recordings.filter((x) => x.action === 'start').length;
      return { status: 200, body: { id: 'recording-' + starts } };
    }
    return { status: 200, body: { recordings: [] } };
  });
}
// Opens one renderer window. `build` is a desktop/build folder (the baseline folder can be passed for before/after runs).
async function openSession({
  build = path.join(root, 'desktop/build'),
  width = 1420,
  height = 940,
  fixture = 'demo',
  reduceMotion = true,
  theme = 'dark',
  // The screen a game runs on. Most suites were written on the Run screen; the Play screen has its own (ui-play.cjs).
  runScreen = 'classic',
} = {}) {
  installHandler();
  // Suites run in the dark theme, the app's own default, whatever Windows uses. The layout is the same in both, so
  // light needs a run of its own (--theme light) only after a change of colours.
  nativeTheme.themeSource = theme;
  const win = new BrowserWindow({
    show: false,
    width,
    height,
    useContentSize: true,
    webPreferences: {
      preload: path.join(build, 'preload.cjs'),
      // Save each edit at once, so the suites can check what was saved straight after it.
      additionalArguments: ['--waypoint-save-delay=0'],
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });
  const state = { snapshot: await fixtureSnapshot(fixture) };
  states.set(win.webContents.id, state);
  const run = (code) => win.webContents.executeJavaScript(code);
  const page = path.join(build, 'renderer/index.html');
  await win.loadFile(page);
  // The app reads which screen to use as it starts, and keeps it on the computer.
  if (await run(`localStorage.getItem('waypoint-run-screen')!=='${runScreen}'`)) {
    await run(`localStorage.setItem('waypoint-run-screen','${runScreen}')`);
    await win.loadFile(page);
  }
  win.showInactive();
  const still = async () => {
    if (reduceMotion)
      await win.webContents.insertCSS(
        '*,*::before,*::after{transition:none!important;animation:none!important;scroll-behavior:auto!important;caret-color:transparent!important}',
      );
  };
  await still();
  for (let i = 0; i < 100; i++) {
    if (
      await run(
        "!!document.querySelector('.app .sidebar')&&!!document.querySelector('.page-heading h1')",
      )
    )
      break;
    await sleep(100);
  }
  await sleep(500);
  const session = {
    win,
    run,
    sleep,
    state,
    async settle(ms = 450) {
      await sleep(ms);
      win.webContents.invalidate();
      await sleep(250);
    },
    async resize(w, h) {
      win.setContentSize(w, h);
      await sleep(250);
      await session.settle(250);
    },
    // As if Waypoint had been closed and opened again: the saved campaigns, and what this computer keeps.
    async reopen() {
      await win.loadFile(page);
      await still();
    },
    async shot(file) {
      await session.settle(0);
      // A window that has just been loaded again may have no frame to give yet.
      let image;
      for (let tries = 0; !image; tries++)
        image = await win.webContents.capturePage().catch(async (e) => {
          if (tries > 9) throw e;
          await session.settle(100);
        });
      fs.writeFileSync(file, image.toPNG());
    },
    // Matches visible buttons or links by their text, ignoring a trailing count badge.
    async clickText(text, { within = 'body', nth = 0 } = {}) {
      return run(
        `(()=>{const T=${JSON.stringify(text)};const scope=document.querySelector(${JSON.stringify(within)});if(!scope)return 'MISSING-SCOPE';const hits=[...scope.querySelectorAll('button,a,summary,[role=button]')].filter(b=>b.offsetParent!==null&&b.textContent.trim().replace(/\\d+$/,'').trim()===T);const el=hits[${nth}];if(!el)return 'MISSING:'+T;el.click();return 'ok'})()`,
      );
    },
    async clickSelector(selector, nth = 0) {
      return run(
        `(()=>{const els=[...document.querySelectorAll(${JSON.stringify(selector)})].filter(e=>e.offsetParent!==null||e.getClientRects().length);const el=els[${nth}];if(!el)return 'MISSING:'+${JSON.stringify(selector)};(el.closest('button,a,summary')||el).click();return 'ok'})()`,
      );
    },
    async key(keyCode, modifiers = []) {
      const code =
        {
          Escape: 'Escape',
          Enter: 'Return',
          Tab: 'Tab',
          Space: 'Space',
          ArrowDown: 'Down',
          ArrowUp: 'Up',
          ArrowLeft: 'Left',
          ArrowRight: 'Right',
          Home: 'Home',
          End: 'End',
        }[keyCode] || keyCode;
      win.webContents.sendInputEvent({ type: 'keyDown', keyCode: code, modifiers });
      if (keyCode.length === 1)
        win.webContents.sendInputEvent({ type: 'char', keyCode: code, modifiers });
      win.webContents.sendInputEvent({ type: 'keyUp', keyCode: code, modifiers });
    },
    async setValue(selector, value) {
      return run(
        `(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)return 'MISSING:'+${JSON.stringify(selector)};const proto=e instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:e instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event(e instanceof HTMLSelectElement?'change':'input',{bubbles:true}));return 'ok'})()`,
      );
    },
    close() {
      states.delete(win.webContents.id);
      win.destroy();
    },
  };
  return session;
}
// One step is [kind, argument, extra]. Failures are returned, never thrown, so a tour reports every missing control.
async function doStep(s, step) {
  const [kind, arg, extra] = step;
  if (kind === 'nav') {
    const route = destinations[arg];
    if (!route) return 'MISSING-ROUTE:' + arg;
    const first = await s.clickText(route[0], { within: '.sidebar' });
    if (first !== 'ok') return first;
    await s.settle(100);
    // The Session area's guide steps carry their name in <strong> beside a status line.
    if (route[0] === 'Session')
      return s.run(
        `(()=>{const b=[...document.querySelectorAll('.session-guide button')].find(b=>b.querySelector('strong')?.textContent===${JSON.stringify(route[1])});if(!b)return 'MISSING:'+${JSON.stringify(route[1])};b.click();return 'ok'})()`,
      );
    return s.clickText(route[1], { within: '.workspace-tabs' });
  }
  if (kind === 'click') return s.clickText(arg, extra);
  if (kind === 'sel') return s.clickSelector(arg, extra || 0);
  if (kind === 'key') {
    const mods = extra || [];
    await s.key(arg, mods);
    return 'ok';
  }
  if (kind === 'type') return s.setValue(arg, extra);
  if (kind === 'js') return s.run(arg);
  if (kind === 'wait') {
    await s.sleep(arg);
    return 'ok';
  }
  if (kind === 'scroll')
    return s.run(
      `(()=>{const m=document.querySelector(${JSON.stringify(arg || 'main')});if(!m)return 'MISSING';m.scrollTop=${Number(extra) || 0};window.scrollTo(0,0);return 'ok'})()`,
    );
  return 'UNKNOWN-STEP:' + kind;
}
const views = [
  'Discoveries',
  'Player site',
  'Session desk',
  'Foresight',
  'Next session',
  'Saved material',
  'Rules library',
  'Campaign hub',
  'Campaign',
  'World wiki',
  'Relationship web',
  'Party & preferences',
  'Session journal',
  'Chronicle',
  'Player handouts',
  'Maps',
];
// Ordered tour. Each state continues from the previous one, so every modal ends with Escape.
const slug = (text) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
// Opens the Play screen's menu and presses the line that begins with these words.
const nightMenu = (label) => [
  ['sel', '.night-name'],
  [
    'js',
    `(()=>{const b=[...document.querySelectorAll('.night-menu button')].find(b=>b.textContent.startsWith(${JSON.stringify(label)}));if(!b)return 'MISSING:'+${JSON.stringify(label)};b.click();return 'ok'})()`,
  ],
  ['wait', 300],
];
const tourStates = [
  ...views.map((v) => ({
    name: 'view-' + slug(v),
    view: true,
    steps: [
      ['nav', v],
      ['wait', 350],
    ],
  })),
  // Who has no picture in the session being got ready.
  {
    name: 'prep-ready',
    steps: [
      ['nav', 'Foresight'],
      ['wait', 350],
      [
        'js',
        "[...document.querySelectorAll('.ready-parts button')].find(b=>/pictures/.test(b.innerText))?.click();'ok'",
      ],
      ['wait', 250],
    ],
  },
  {
    name: 'desk-path-open',
    steps: [
      ['nav', 'Session desk'],
      ['sel', '.branch-head'],
      ['wait', 250],
    ],
  },
  {
    name: 'desk-session-notes',
    steps: [
      ['click', 'Notes'],
      ['wait', 250],
    ],
  },
  {
    name: 'desk-at-the-table',
    steps: [
      ['click', 'Table log'],
      ['wait', 250],
    ],
  },
  {
    name: 'desk-combat',
    steps: [
      ['click', 'Combat'],
      ['wait', 350],
    ],
  },
  {
    name: 'desk-live-mode',
    steps: [
      ['click', 'Paths'],
      ['click', 'Live mode'],
      ['wait', 300],
    ],
  },
  {
    name: 'desk-live-table-tab',
    steps: [
      ['click', 'Table log'],
      ['wait', 250],
    ],
  },
  // The Play screen, from the button that opens it on the Run screen to the one that goes back.
  {
    name: 'play-scene',
    steps: [
      ['click', 'Use the new Play screen'],
      ['wait', 400],
    ],
  },
  { name: 'play-menu', steps: [['sel', '.night-name']], close: true },
  { name: 'play-day', steps: [['sel', '.night-day']], close: true },
  { name: 'play-clock', steps: [['sel', '.night-clock:not(.night-day)']], close: true },
  { name: 'play-trip', steps: [['sel', '.stage-moves button']], close: true },
  { name: 'play-mark', steps: [['sel', '.stage-moves button:last-child']], close: true },
  // Somebody made up, taken out again so the states after it see the scene's own people.
  {
    name: 'play-person',
    steps: [
      ['sel', '.cast-head button'],
      ['wait', 200],
    ],
    after: [['sel', '.person-page .stage-do button:last-child']],
  },
  { name: 'play-pull', steps: [['key', 'B']], close: true },
  {
    name: 'play-card',
    steps: [
      ['sel', '.stage-mid :is(.act, .also-ready > button)'],
      ['wait', 300],
    ],
    close: true,
  },
  {
    name: 'play-notes',
    steps: [
      ['sel', '.stage-bar [data-key=notes]'],
      ['wait', 400],
    ],
    close: true,
  },
  ...['All tonight', 'Everything recorded', 'Table card', 'Quick help', 'End the night'].map(
    (label) => ({ name: 'play-' + slug(label), steps: nightMenu(label), close: true }),
  ),
  {
    name: 'play-find',
    steps: [
      ['js', "document.querySelector('.find-box input').focus();'ok'"],
      ['type', '.find-box input', 'they ask'],
      ['wait', 600],
    ],
    close: true,
  },
  // A line that troubles a session to come, and the dialog that says so. The demo has no session to come.
  {
    name: 'play-clash',
    steps: [
      ['js', "document.querySelector('.find-box input').focus();'ok'"],
      ['type', '.find-box input', 'They kill Mother Sallow'],
      ['wait', 600],
      [
        'js',
        "(()=>{const l=[...document.querySelectorAll('.find-hits li')].find(l=>/Write it down/.test(l.innerText));if(!l)return 'MISSING:Write it down';l.click();return 'ok'})()",
      ],
      ['wait', 1300],
      ['js', "document.querySelector('.stage-clash')?.click();'ok'"],
      ['wait', 400],
    ],
    close: true,
  },
  {
    name: 'play-next',
    steps: [
      ['sel', '.stage-go'],
      ['wait', 400],
    ],
  },
  {
    name: 'desk-live-again',
    steps: [
      ...nightMenu('Use the old Run screen'),
      ['click', 'Exit live mode'],
      ['click', 'Paths'],
      ['wait', 250],
    ],
  },
  {
    name: 'rules-entry-open',
    steps: [
      ['nav', 'Rules library'],
      ['wait', 500],
      ['sel', '.rule-result'],
      ['wait', 500],
    ],
  },
  {
    name: 'rules-filtered',
    steps: [
      ['type', '.rules-library input[aria-label="Search rules"]', 'fire'],
      ['wait', 700],
    ],
  },
  {
    name: 'hub-reader-open',
    steps: [
      ['nav', 'Campaign hub'],
      ['wait', 500],
      ['sel', '.reader-contents button'],
      ['wait', 400],
    ],
  },
  {
    name: 'wiki-card-open',
    steps: [
      ['nav', 'World wiki'],
      ['wait', 400],
      ['sel', '.wiki-card'],
      ['wait', 400],
    ],
  },
  {
    name: 'journal-review',
    steps: [
      ['nav', 'Session journal'],
      ['wait', 500],
    ],
  },
  {
    name: 'modal-plan',
    steps: [
      ['nav', 'Session desk'],
      ['click', 'Edit session plan'],
      ['wait', 350],
    ],
    close: true,
  },
  {
    name: 'modal-outcome',
    steps: [
      ['nav', 'Chronicle'],
      ['click', 'Record an event'],
      ['wait', 350],
    ],
    close: true,
  },
  {
    name: 'modal-recap',
    steps: [
      ['click', 'Import recap'],
      ['wait', 350],
    ],
    close: true,
  },
  {
    name: 'modal-new-campaign',
    steps: [
      ['click', 'New campaign'],
      ['wait', 350],
    ],
    close: true,
  },
  {
    name: 'modal-data',
    steps: [
      ['click', 'AI & backups'],
      ['wait', 450],
    ],
    close: true,
  },
  {
    name: 'modal-dice',
    steps: [
      ['click', 'Dice'],
      ['wait', 450],
    ],
    close: true,
  },
  {
    name: 'modal-wrap-up',
    steps: [
      ['nav', 'Session desk'],
      // The step bar's Wrap up works whatever state the session is in, and leaves live mode alone.
      ['sel', '.session-guide li:nth-child(3) button'],
      ['wait', 350],
    ],
    close: true,
  },
  {
    name: 'quick-navigation',
    steps: [
      ['key', 'K', ['control']],
      ['wait', 350],
    ],
    close: true,
  },
];
const closeSteps = [
  ['key', 'Escape'],
  ['wait', 250],
];
async function runStates(s, list, each) {
  const results = [];
  for (const state of list) {
    const outcomes = [];
    for (const step of state.steps) outcomes.push(await doStep(s, step));
    await s.settle(150);
    const missing = outcomes.filter(
      (o) => typeof o === 'string' && (o.startsWith('MISSING') || o.startsWith('UNKNOWN')),
    );
    const alive = await s.run("!!document.querySelector('.app')");
    if (each) await each(state, { missing, alive });
    results.push({ name: state.name, missing, alive });
    for (const step of state.after || (state.close ? closeSteps : [])) await doStep(s, step);
  }
  return results;
}
// What the suites that play through a night share: waiting for something to show, pressing a button by how its words begin,
// and checks that all run before the suite fails.
function nightTools(s, out = '') {
  const errors = [],
    fails = [],
    js = JSON.stringify;
  s.win.webContents.on('console-message', (e) => {
    if (e.level === 'error') errors.push(e.message.slice(0, 300));
  });
  const waitFor = async (what, fn, ms = 20000) => {
    const end = Date.now() + ms;
    for (;;) {
      const v = await fn();
      if (v) return v;
      if (Date.now() > end) throw Error('Timed out waiting for ' + what);
      await sleep(60);
    }
  };
  const press = async (label, within = '.play-screen') => {
    await waitFor('“' + label + '” in ' + within, () =>
      s.run(
        `(()=>{const el=[...document.querySelectorAll(${js(within)}+' :is(button,summary)')].filter(b=>b.getClientRects().length).find(b=>b.innerText.replace(/\\s+/g,' ').trim().startsWith(${js(label)}));if(!el)return false;el.focus();el.click();return true})()`,
      ),
    );
    await s.settle(60);
  };
  return {
    errors,
    fails,
    waitFor,
    press,
    check(name, ok, detail = '') {
      console.log((ok ? 'ok  ' : 'FAIL') + ' ' + name + (ok || !detail ? '' : ' · ' + detail));
      if (!ok) fails.push(name);
    },
    text: (sel) =>
      s.run(`(document.querySelector(${js(sel)})?.innerText||'').replace(/\\s+/g,' ').trim()`),
    has: (sel) => s.run(`!!document.querySelector(${js(sel)})`),
    // What on the Play screen is wider than its place, or '' when nothing is.
    wide: () =>
      s.run(
        "[document.documentElement,...document.querySelectorAll('.play-screen, .play-screen > *')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className||'the page').join()",
      ),
    async key(k, mods) {
      await s.key(k, mods);
      await s.settle(60);
    },
    async menu(label) {
      await press('Session', '.stage-top');
      await press(label, '.night-menu');
    },
    // The button that moves on takes a second press for a slip, so one waits for the last to be past.
    async next() {
      await sleep(720);
      await s.run("document.querySelector('.stage-go').click()");
      await s.settle(60);
    },
    async shot(name) {
      if (out) await s.shot(path.join(out, name + '.png'));
    },
  };
}
function run(main) {
  // Electron quits with success when the last window closes, which would end a test early and count as a pass.
  app.on('window-all-closed', () => {});
  app.whenReady().then(async () => {
    let code = 0;
    try {
      await main(parseArgs());
    } catch (error) {
      console.error('UI TOOL ERROR', (error && error.stack) || error);
      code = 1;
    }
    app.exit(code || process.exitCode || 0);
  });
}
module.exports = {
  root,
  fixtureSnapshot,
  setFoundryRoute,
  sleep,
  parseArgs,
  openSession,
  doStep,
  runStates,
  views,
  tourStates,
  closeSteps,
  nightTools,
  run,
  slug,
};
