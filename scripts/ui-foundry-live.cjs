// The Foundry live link end to end: the window drives the app's real /api/foundry routes and bridge, and the real Waypoint
// Bridge module runs in a stand-in Foundry world (scripts/foundry-stand-in.ts) that talks to it over 127.0.0.1.
// Turning it on, pairing with a code, syncing (DM-only stays GM-only), Foundry chat into the table log and a line back,
// a roll, showing a handout and a map, running an encounter in the tracker, an edit made in Foundry, bringing a
// Foundry journal into the wiki, unpairing and turning it off.
//   node_modules/electron/dist/electron.exe scripts/ui-foundry-live.cjs [--out <dir>]
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const { pathToFileURL } = require('node:url');
const { openSession, doStep, run, sleep, root, setFoundryRoute } = require('./ui-harness.cjs');

const PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

// The Seventh Bell with its playbook (encounters and stat blocks), a handout and a map with a shared and a DM pin.
function fixture() {
  const base = JSON.parse(
    fs.readFileSync(path.join(root, 'scripts/fixtures/seventh-bell-v5.waypoint.json'), 'utf8'),
  );
  const pack = JSON.parse(
    fs.readFileSync(path.join(root, 'scripts/fixtures/seventh-bell-v6.waypoint-pack.json'), 'utf8'),
  );
  const c = base.campaigns.find((x) => x.id === base.active);
  const at = '2026-11-28T00:00:00.000Z';
  c.memory = {
    ...c.memory,
    playbook: { ...pack.playbook, state: pack.playbook.state || {}, log: pack.playbook.log || [] },
    handouts: [
      {
        id: 'h-letter',
        title: 'A letter for the party',
        body: 'Meet me at the Old Shore at dusk. Come alone.',
        sourcePageIds: [],
        updated: at,
      },
    ],
    maps: [
      {
        id: 'm-quays',
        title: 'The Quays',
        image: 'data:image/png;base64,' + PNG,
        width: 1000,
        height: 800,
        updated: at,
        pins: [
          { id: 'p1', x: 0.2, y: 0.3, label: 'Old dock', note: '', shared: true },
          {
            id: 'p2',
            x: 0.6,
            y: 0.5,
            label: 'Smugglers’ cave',
            note: 'The cult hides here.',
            shared: false,
          },
        ],
      },
    ],
  };
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'waypoint-ui-foundry-')), 'c.json');
  fs.writeFileSync(file, JSON.stringify(base));
  return { file, id: c.id, sessionId: base.sessionId };
}

run(async (args) => {
  const out = args.out ? path.resolve(args.out) : '';
  if (out) fs.mkdirSync(out, { recursive: true });
  const built = path.join(root, '.sites-runtime/ui-harness');
  const { foundryLink, moduleFiles } = await import(
    pathToFileURL(path.join(built, 'foundry-link.mjs')).href
  );
  const { mockWorld } = await import(pathToFileURL(path.join(built, 'foundry-stand-in.mjs')).href);
  const link = foundryLink({
    version: '9.9',
    port: 0,
    wait: 300,
    saveZip: async (_zip, name) => 'C:/Downloads/' + name,
  });
  setFoundryRoute(link.route);
  const fx = fixture();
  const s = await openSession({ fixture: fx.file });
  try {
    for (let i = 0; i < 50 && !s.state.snapshot?.campaigns?.length; i++) await sleep(100);
    const waitFor = async (what, fn, ms = 12000) => {
      const end = Date.now() + ms;
      for (;;) {
        const v = await fn();
        if (v) return v;
        if (Date.now() > end) throw Error('Timed out waiting for ' + what);
        await sleep(100);
      }
    };
    const text = (sel) => s.run(`document.querySelector(${JSON.stringify(sel)})?.textContent||''`);
    // Each picture scrolls its subject to the middle of the window first.
    const shot = async (name, sel) => {
      if (!out) return;
      await s.run(
        `document.querySelector(${JSON.stringify(sel)})?.scrollIntoView({block:'center'})`,
      );
      await s.shot(path.join(out, name + '.png'));
    };
    const camp = () => s.state.snapshot.campaigns.find((c) => c.id === fx.id);
    const foundry = () => camp().memory.foundry || {};
    const click = async (label, within = 'body') => {
      await waitFor('“' + label + '”', async () => (await s.clickText(label, { within })) === 'ok');
    };
    const key = (d) => d.flags?.world?.waypoint;
    const pill = () => text('.foundry-live .foundry-pill');

    // Nothing in the sidebar until the live link is on.
    assert.equal(await s.run("!!document.querySelector('.foundry-status')"), false);
    assert.equal(await doStep(s, ['nav', 'Campaign hub']), 'ok');
    await click('Foundry VTT', '.share-export');
    await waitFor('the live panel', () => s.run("!!document.querySelector('.foundry-live')"));
    await waitFor('the link to read off', async () => (await pill()) === 'Off');
    await click('Turn on the live link', '.foundry-live');
    await waitFor(
      'the bridge to listen',
      async () => (await pill()) === 'Listening on this computer',
    );
    const manifest = await text('.foundry-manifest code');
    assert.match(manifest, /^http:\/\/127\.0\.0\.1:\d+\/module\.json$/, manifest);
    await waitFor('the sidebar button', async () =>
      /Waiting to pair/.test(
        await s.run("document.querySelector('.foundry-status')?.getAttribute('aria-label')||''"),
      ),
    );
    await click('Save the module as a zip', '.foundry-live');
    await waitFor('the zip to be saved', async () =>
      /Saved C:\/Downloads\/waypoint-bridge\.zip/.test(await text('.foundry-live > .book-message')),
    );

    // Pairing: the DM makes a code in Waypoint and types it into the module's dialog in Foundry.
    await click('Make a pairing code', '.foundry-live');
    const code = await waitFor('the code', () => text('.foundry-code'));
    assert.match(code, /^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    const W = mockWorld('http://localhost:30000');
    W.load(moduleFiles(link.bridge.status().url).files['scripts/waypoint-bridge.js']);
    W.Hooks.call('init');
    W.Hooks.call('ready');
    W.setCode(code);
    await W.game.settings.set('waypoint-bridge', 'pair', true);
    await waitFor(
      'the world to connect',
      async () => (await pill()) === 'Connected to The Seventh Bell',
    );
    assert.equal(
      await s.run("!!document.querySelector('.foundry-code')"),
      false,
      'The code is used up',
    );
    await waitFor('the campaign to take the world', () => foundry().world === 'seventh-bell');
    assert.equal(
      await s.run("document.querySelector('.foundry-status')?.getAttribute('aria-label')"),
      'Foundry VTT: The Seventh Bell',
    );
    assert.match(await text('.foundry-world'), /Open now · Foundry 13\.350 · dnd5e/);

    // The first sync sends the campaign; the map image goes over once, when the bridge asks for it.
    await click('Sync now', '.foundry-live');
    await waitFor(
      'the sync to finish',
      async () => /^Synced at /.test(await text('.foundry-sync .book-actions .muted')),
      60000,
    );
    assert.match(await text('.foundry-live > .book-message'), /^Sent \d+ to Foundry\.$/);
    assert.equal(foundry().auto, true, 'The first sync keeps Foundry up to date from then on');
    assert.equal(W.uploads.length, 1, 'The map image uploads once');
    const pages = new Map(camp().memory.pages.map((p) => [p.id, p]));
    const journal = W.store.JournalEntry.contents;
    assert(journal.length > 50, 'The wiki went over: ' + journal.length);
    let gmOnly = 0;
    for (const e of journal) {
      const k = key(e) || '';
      const page = /^page:(.+)$/.exec(k);
      const open = (e.ownership?.default ?? 0) >= 2;
      if (page) {
        const p = pages.get(page[1]);
        assert(p, 'A Waypoint page for ' + k);
        assert.equal(
          open,
          p.visibility === 'Party knows',
          'Players see only what the party knows: ' + p.title,
        );
        if (!open) gmOnly++;
      } else if (open)
        assert(/^(handout:|mappins:)/.test(k), 'Only handouts and shared pins are open: ' + k);
    }
    assert(gmOnly > 0, 'DM-only pages went over GM-only');
    const scene = W.store.Scene.contents.find((d) => key(d) === 'scene:m-quays');
    assert(scene, 'The map is a scene');
    assert.deepEqual(
      [...scene.notes.values()].map((n) => n.text),
      ['Old dock'],
      'Only the shared pin is on the scene',
    );
    await shot('panel-connected', '.foundry-live .foundry-sync');

    // Foundry's chat comes into this session's table log; the DM can say a line back.
    await W.say('Wren', 'I check the bell tower door.');
    assert.equal(await doStep(s, ['nav', 'Session desk']), 'ok');
    await click('Table log');
    await waitFor('the chat line in the table log', async () =>
      /Wren\s*I check the bell tower door\./.test(await text('.foundry-log')),
    );
    assert(
      foundry().log.some((l) => l.sessionId === fx.sessionId && l.who === 'Wren'),
      'The line is kept with this session',
    );
    assert.equal(
      await s.setValue('.foundry-say input:not([type])', 'The bell tolls seven times.'),
      'ok',
    );
    await click('Send', '.foundry-say');
    await waitFor('the line in Foundry', () =>
      W.messages.some((m) => /The bell tolls seven times\./.test(m.msg.content)),
    );
    await waitFor('the confirmation', async () =>
      /Said in Foundry\./.test(await text('.foundry-say')),
    );
    await sleep(1500);
    assert.doesNotMatch(
      await text('.foundry-lines'),
      /bell tolls/,
      'Waypoint’s own line does not come back',
    );
    await shot('table-log', '.foundry-log');

    // The dice tray rolls in Foundry, to the GM only unless the players should see it.
    assert.equal(await s.clickSelector('.dice-launch'), 'ok');
    await click('Roll 1d20 in Foundry', '.foundry-roll');
    await waitFor('the roll', async () =>
      /Foundry rolled 10 \(1d20\)\./.test(await text('.foundry-roll')),
    );
    assert.equal(W.messages.at(-1).msg.rollMode, 'gmroll');
    await s.key('Escape');
    await sleep(300);

    // An encounter runs in Foundry's combat tracker, with the party's token, and the DM steps through it.
    await click('Combat');
    await click('Run in Foundry', '.foundry-fight');
    await waitFor(
      'the fight in Foundry',
      async () => (await s.run("document.querySelectorAll('.foundry-turns li').length")) === 3,
      60000,
    );
    const fight = await text('.foundry-turns');
    assert.match(fight, /Wren/);
    assert.match(fight, /hidden from players/);
    assert.equal(W.game.combat.started, true);
    const current = () => text('.foundry-turns li.current strong');
    const first = await current();
    await click('Next turn', '.foundry-fight');
    await waitFor('the next turn', async () => (await current()) && (await current()) !== first);
    await shot('fight', '.foundry-fight');
    await click('End the fight', '.foundry-fight');
    await waitFor('the fight to end', async () =>
      /Run in Foundry/.test(await text('.foundry-fight')),
    );
    assert.equal(W.game.combat, null);

    // A handout and a map shown to the players.
    assert.equal(await doStep(s, ['nav', 'Player handouts']), 'ok');
    await waitFor(
      'the handout',
      async () =>
        await s.run(
          "(()=>{const b=[...document.querySelectorAll('.session-list-item')].find(b=>/A letter for the party/.test(b.textContent));if(!b)return false;b.click();return true})()",
        ),
    );
    await waitFor('the Foundry button', () =>
      s.run("!!document.querySelector('.foundry-show button')"),
    );
    assert.equal(
      await s.run("document.querySelector('.foundry-show button').disabled"),
      true,
      'Review first',
    );
    assert.equal(await s.clickSelector('.review-handout input'), 'ok');
    await waitFor('the button to enable', () =>
      s.run("document.querySelector('.foundry-show button').disabled===false"),
    );
    assert.equal(await s.clickSelector('.foundry-show button'), 'ok');
    const letter = W.store.JournalEntry.contents.find((d) => key(d) === 'handout:h-letter');
    await waitFor('the handout shown', () => W.shown.includes(letter.id));
    await waitFor('the note', async () => /Shown to players\./.test(await text('.foundry-show')));
    assert.equal(await doStep(s, ['nav', 'Maps']), 'ok');
    await waitFor('the map button', () =>
      s.run("!!document.querySelector('.foundry-show button')"),
    );
    assert.equal(await s.clickSelector('.foundry-show button'), 'ok');
    await waitFor('the scene active', () => W.activated.includes(scene.id));

    // An edit made in Foundry waits for the DM in the live panel (opened from the sidebar).
    const page = [...letter.pages.values()][0];
    await letter.updateEmbeddedDocuments(
      'JournalEntryPage',
      [
        {
          _id: page.id,
          text: { content: '<p>Meet me at the <strong>lighthouse</strong> at dusk.</p>' },
        },
      ],
      {},
    );
    assert.equal(await s.clickSelector('.foundry-status'), 'ok');
    await waitFor('the edit to wait', async () =>
      /A letter for the party/.test(await text('.foundry-edits')),
    );
    await click('Use in Waypoint', '.foundry-edits');
    await waitFor(
      'the handout to change',
      () => camp().memory.handouts[0].body === 'Meet me at the **lighthouse** at dusk.',
    );
    assert.equal(foundry().edits.length, 0);
    // Keeping Foundry up to date sends the accepted text back without asking again.
    await waitFor(
      'Foundry to have it',
      () => /lighthouse/.test([...letter.pages.values()][0].text.content),
      20000,
    );
    await sleep(800);
    assert.equal(foundry().edits.length, 0, 'Waypoint’s own sync is not an edit to review');

    // A journal made in Foundry comes into the wiki; the players' one as Party knows.
    await W.create('JournalEntry', {
      _id: 'ownRumours000001',
      name: 'Tavern rumours',
      ownership: { default: 2 },
      flags: {},
      pages: [
        {
          _id: 'pgRumours0000001',
          name: 'Tavern rumours',
          type: 'text',
          text: { content: '<p>The mayor owes the smugglers.</p>' },
        },
      ],
    });
    await click('Bring Foundry journals into the wiki', '.modal');
    await waitFor('the list', async () => /Tavern rumours/.test(await text('.foundry-import')));
    assert.equal(
      await s.run(
        "(()=>{const l=[...document.querySelectorAll('.foundry-import label')].find(l=>/Tavern rumours/.test(l.textContent));l.querySelector('input').click();return l.textContent})()",
      ),
      'Tavern rumours · players can read it',
    );
    await click('Bring 1 into the wiki', '.foundry-import');
    await waitFor('the wiki page', () =>
      camp().memory.pages.find((p) => p.id === 'foundry-ownRumours000001'),
    );
    const rumours = camp().memory.pages.find((p) => p.id === 'foundry-ownRumours000001');
    assert.deepEqual(
      [rumours.title, rumours.visibility, rumours.body],
      ['Tavern rumours', 'Party knows', 'The mayor owes the smugglers.'],
    );

    // Unpairing forgets the world; turning the link off closes it.
    await click('Unpair', '.foundry-worlds');
    await waitFor(
      'the world gone',
      async () => !(await s.run("!!document.querySelector('.foundry-world')")),
    );
    await waitFor('the module told', () =>
      W.notes.some(([, t]) => /no longer knows this world/.test(t)),
    );
    await click('Turn off', '.modal .foundry-live');
    await waitFor('the link off', async () => (await text('.modal .foundry-pill')) === 'Off');
    assert.equal(link.bridge.status().on, false);
    await s.key('Escape');
    await waitFor(
      'the sidebar button to go',
      async () => !(await s.run("!!document.querySelector('.foundry-status')")),
    );
    console.log(
      'Foundry live UI passed: turning on, the module zip, pairing with a code, a sync that keeps DM-only pages and pins GM-only, Foundry chat in the table log and a line back, a GM roll, an encounter in the tracker, a handout and a map shown, a Foundry edit reviewed and synced back, a Foundry journal brought into the wiki, unpairing and turning off.',
    );
  } finally {
    s.close();
    await link.stop();
  }
});
