// The Foundry live link end to end: the window drives the app's real /api/foundry routes and bridge, and the real Waypoint
// Bridge module runs in a stand-in Foundry world (scripts/foundry-stand-in.ts) that talks to it over 127.0.0.1.
// Turning it on, pairing with a code, syncing (DM-only stays GM-only), Foundry chat into the table log and a line back,
// a roll, running an encounter as hidden tokens with their stat blocks (hit points and conditions coming back), showing
// a handout, a map and a wiki page, an edit made in Foundry, a pin moved and a note added there, bringing the party and a
// Foundry journal in, unpairing and turning it off.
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
  // One page the party knows, to show from the reader.
  const told = c.memory.pages.find((p) => p.status === 'Confirmed');
  told.visibility = 'Party knows';
  // Notes with two scenes, for moving the table (and the players' map) and playing a sound where the notes call for it.
  const session = c.sessions.find((x) => x.id === base.sessionId);
  session.plan =
    '## Running this session\n\n### Scene 1: The dock\n\nFog.\n\n### Scene 2: The quays\n\nPlay [Bell Toll](sound:bell-toll) as they land.\n';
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
    await W.openMenu('waypoint-bridge.pair');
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
    // Open game goes to the world's game page in the browser; the sidebar offers it only while the game is closed.
    assert.equal(
      await s.run("document.querySelector('.foundry-world a')?.getAttribute('href')"),
      'http://localhost:30000/game',
    );
    assert.equal(
      await s.run("document.querySelector('.foundry-world a')?.getAttribute('target')"),
      '_blank',
    );
    assert.equal(await s.run("!!document.querySelector('.sidebar .foundry-open')"), false);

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
    assert.deepEqual(
      [...scene.drawings.values()].map((d) => [d.text, d.hidden, key(d)]),
      [['Smugglers’ cave', true, 'pin:m-quays:p2']],
      'The DM pin is a label only the GM sees',
    );
    await shot('panel-connected', '.foundry-live .foundry-sync');

    // Token pictures go in as a batch, named for their creatures; the next sync puts each on its stat block's actor, once.
    const actor = W.store.Actor.contents.find((d) => /^actor:/.test(key(d) || ''));
    assert(actor, 'A stat block went over as an actor');
    assert.equal(
      await s.run(`(async()=>{const dt=new DataTransfer();
        for (const n of [${JSON.stringify(actor.name)}, 'Nobody Here']){const c=document.createElement('canvas');c.width=600;c.height=300;
          const g=c.getContext('2d');g.fillStyle='#8a3b2b';g.beginPath();g.arc(300,150,140,0,6.28);g.fill();
          const b=await new Promise(r=>c.toBlob(r,'image/png'));dt.items.add(new File([b],n+'.png',{type:'image/png'}))}
        dt.items.add(new File(['x'],'notes.txt',{type:'text/plain'}));
        const i=document.querySelector('input[aria-label="Token pictures to import"]');i.files=dt.files;
        i.dispatchEvent(new Event('change',{bubbles:true}));return 'ok'})()`),
      'ok',
    );
    await waitFor('the pictures added', async () =>
      /^2 token pictures added\. Sync to Foundry.*Not added: notes\.txt isn’t a PNG/.test(
        await text('.token-art .book-message'),
      ),
    );
    // The message shows before the campaign is saved; wait for the save.
    await waitFor('the pictures saved', async () =>
      (camp().memory.tokens || []).some((t) => t.name === actor.name),
    );
    const art = (camp().memory.tokens || []).find((t) => t.name === actor.name);
    assert(
      art && /^data:image\/(webp|png);base64,/.test(art.image),
      'The picture is kept, small and square',
    );
    assert.equal(await s.run("document.querySelectorAll('.token-art-list li').length"), 2);
    await shot('token-art', '.token-art');
    await click('Sync now', '.foundry-live');
    await waitFor(
      'the actor’s token picture',
      () =>
        /^waypoint\/tokens\//.test(W.store.Actor.get(actor.id)?.prototypeToken?.texture?.src || ''),
      60000,
    );
    assert.equal(
      W.store.Actor.get(actor.id).img,
      W.store.Actor.get(actor.id).prototypeToken.texture.src,
    );
    assert.equal(W.uploads.length, 2, 'The token picture uploads once');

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
    await waitFor('where to look first', async () =>
      /Look there first\./.test(await text('.foundry-fight .fight-where')),
    );
    await click('Run in Foundry', '.foundry-fight');
    await waitFor(
      'the fight in Foundry',
      async () => (await s.run("document.querySelectorAll('.foundry-turns li').length")) === 3,
      60000,
    );
    const fight = await text('.foundry-turns');
    assert.match(fight, /Wren/);
    assert.match(fight, /hidden from players/);
    // Round 1 waits for the player's initiative, then starts at the top of the order.
    assert.equal(W.game.combat.started, false);
    await waitFor('the wait for initiative', async () =>
      /Round 1 starts when everyone has rolled initiative \(waiting for Wren\)/.test(
        await text('.foundry-fight'),
      ),
    );
    const wren = W.game.combat.combatants.contents.find((x) => x.name === 'Wren');
    await W.game.combat.updateEmbeddedDocuments('Combatant', [{ _id: wren.id, initiative: 2 }]);
    await waitFor('round 1', async () => W.game.combat.started === true);
    // Its creatures are hidden tokens on the scene the GM is viewing, each with its stat block.
    const tavern = W.store.Scene.get('tavern0000000000');
    const tokens = tavern.tokens.contents.filter((t) => t.flags?.world?.waypointFight);
    assert(tokens.length > 0, 'Tokens placed');
    assert(
      tokens.every((t) => t.hidden && W.store.Actor.get(t.actorId)?.items?.size > 0),
      'Hidden, with their stat blocks',
    );
    assert.match(
      await text('.foundry-fight'),
      new RegExp(
        tokens.length + ' tokens? (is|are) on Tavern, hidden, beside where you were looking\\.',
      ),
    );
    // Reveal them shows the fight's tokens to the players.
    await click('Reveal them', '.foundry-fight');
    await waitFor('the reveal', async () =>
      /revealed: the players see/.test(await text('.foundry-fight')),
    );
    assert(
      tokens.every((t) => !t.hidden),
      'Revealed in Foundry',
    );
    // Damage and a condition in Foundry show on the turn.
    tokens[0].actor.system.attributes.hp.value = 1;
    tokens[0].actor.statuses.add('prone');
    W.Hooks.call('updateActorDelta', {}, {}, {}, 'gm1');
    await waitFor('the condition', async () =>
      /prone/.test(await text('.foundry-turns .foundry-conditions')),
    );
    assert(
      await s.run(
        "[...document.querySelectorAll('.foundry-turns .foundry-hp')].some(m=>m.value===1)",
      ),
      'The hit points follow Foundry',
    );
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
    // One started from Foundry's side while the game isn't on may only be a try: it isn't recorded, only asked about.
    const askFight = async () => {
        W.Hooks.call('chatMessage', {}, '/wp fight');
        await waitFor('the fight asked for in Foundry', () => W.game.combat, 60000);
      },
      foughtLines = () => camp().events.filter((e) => /^They fought: /.test(e.text)).length,
      endFight = async () => {
        await waitFor('the fight on the card', async () =>
          /End the fight/.test(await text('.foundry-fight')),
        );
        await click('End the fight', '.foundry-fight');
        await waitFor('it to end', () => W.game.combat === null);
      };
    const linesBefore = foughtLines();
    await askFight();
    await waitFor('it to be opened', () =>
      s.run(`(localStorage.getItem('waypoint-opened:${fx.sessionId}')||'').includes('fight:')`),
    );
    assert.equal(foughtLines(), linesBefore, 'A fight tried in prep is no part of the record');
    await endFight();
    // Tokens to the map only puts them out, with no fight; this encounter's are there already.
    await click('Tokens to the map', '.foundry-fight');
    await waitFor('the tokens note', async () =>
      /already on Tavern\. Run in Foundry uses them/.test(await text('.foundry-fight')),
    );
    assert.equal(W.game.combat, null);
    // A creature's name dragged onto the map: the drag carries an id, and the drop makes its token there.
    const dragged = await s.run(`(()=>{
      const el=document.querySelector('.combatant-toggle[data-foundry-drag]');
      if(!el)return '';
      const dt=new DataTransfer();
      el.dispatchEvent(new DragEvent('dragstart',{bubbles:true,cancelable:true,dataTransfer:dt}));
      return dt.getData('text/plain');
    })()`);
    const drag = JSON.parse(dragged || '{}');
    assert.equal(drag.type, 'WaypointCreature', dragged);
    const before = tavern.tokens.contents.length;
    W.setCanvas({ scene: tavern });
    W.Hooks.call(
      'dropCanvasData',
      {},
      { ...drag, x: 700, y: 700 },
      { altKey: false, shiftKey: false },
    );
    await waitFor('the dropped token', () => tavern.tokens.contents.length === before + 1);
    const droppedToken = tavern.tokens.contents.at(-1);
    // Named as Waypoint names it, numbered after the fight's own token of it.
    assert.equal(droppedToken.name, drag.name + ' 2');
    assert(W.store.Actor.get(droppedToken.actorId)?.items?.size > 0, 'With its stat block');
    W.setCanvas(null);

    // Reading ahead in the notes leaves the players' map alone; Show players is what changes it.
    await click('Notes', '.desk-main .tabs');
    await waitFor('the scene step', async () =>
      /No scene started yet/.test(await text('.scene-step')),
    );
    assert.match(await text('.scene-step button'), /Start Scene 1$/);
    assert.equal(await s.clickSelector('.scene-step button'), 'ok');
    await s.run(
      "(()=>{const l=[...document.querySelectorAll('.foundry-notes-row label')].find(l=>/Foundry follows/.test(l.textContent)),i=l?.querySelector('input');if(i&&!i.checked)i.click()})()",
    );
    // With the table in Scene 1, Scene 2 sits ready to show, quieter than a scene read ahead to.
    await waitFor('the next scene offered', async () =>
      /^Show players Scene 2$/.test(await text('.scene-step button')),
    );
    assert.doesNotMatch(await text('.scene-step'), /Reading only/);
    assert.equal(
      await s.run("document.querySelector('.scene-step button').classList.contains('primary')"),
      false,
    );
    const sent = W.activated.length;
    await waitFor('a jump to Scene 2', () =>
      s.run(
        "(()=>{const b=[...document.querySelectorAll('.plan-outline nav button')].find(b=>b.textContent.startsWith('Scene 2'));if(!b)return false;b.click();return true})()",
      ),
    );
    await waitFor('the note that the map has not changed', async () =>
      /Show players Scene 2Reading only\. The players’ map hasn’t changed\./.test(
        await text('.scene-step'),
      ),
    );
    await sleep(800);
    assert.equal(W.activated.length, sent, 'Reading ahead moves nothing in Foundry');
    // As it stands: scrolling it into view would change the scene being read.
    if (out) await s.shot(path.join(out, 'scene-step.png'));
    assert.match(await text('.scene-step button'), /Show players Scene 2$/);
    assert.equal(await s.clickSelector('.scene-step button'), 'ok');
    await waitFor('Scene 2 on the players’ map', () => W.activated.length > sent);
    assert.match(await text('.scene-step-now'), /^Scene 2/);
    // A sound named in the notes plays in Foundry from its button, and stops from it.
    const effects = await W.CONFIG.Playlist.documentClass.create({ name: 'Effects', mode: -1 });
    const [toll] = await effects.createEmbeddedDocuments('PlaylistSound', [
      { name: 'Bell Toll', path: 'bell.ogg', volume: 1 },
    ]);
    await click('Bell Toll', '.plan-guide');
    await waitFor('the sound', () => toll.playing);
    await waitFor('its stop button', async () => /Stop Bell Toll/.test(await text('.sound-link')));
    await click('Stop Bell Toll', '.plan-guide');
    await waitFor('the sound to stop', () => !toll.playing);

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

    // From the reader: a page the party knows can be shown to the players; a DM-only one can't.
    const known = camp().memory.pages.find(
      (p) => p.visibility === 'Party knows' && p.status !== 'Planned',
    );
    const secret = camp().memory.pages.find((p) => p.visibility !== 'Party knows');
    assert.equal(await doStep(s, ['nav', 'Campaign hub']), 'ok');
    const openPage = (title) =>
      waitFor('the page ' + title, () =>
        s.run(`(()=>{
          const e=document.querySelector('select[aria-label="Reader category"]');
          if(e&&e.value!=='Wiki'){e.value='Wiki';e.dispatchEvent(new Event('change',{bubbles:true}));return false}
          const t=${JSON.stringify(title)},all=[...document.querySelectorAll('.reader-contents button')];
          const b=all.find(b=>b.textContent.trim()===t)||all.find(b=>b.textContent.includes(t));
          if(!b)return false;
          b.click();
          return !!document.querySelector('.reader-page>h2')?.textContent.includes(t);
        })()`),
      );
    const showButton = (state) =>
      s.run(`document.querySelector('.reader-actions .foundry-show button')?.disabled===${state}`);
    await openPage(secret.title);
    await waitFor('the button off for a DM-only page', () => showButton(true));
    await openPage(known.title);
    await waitFor('the button on', () => showButton(false));
    assert.equal(await s.clickSelector('.reader-actions .foundry-show button'), 'ok');
    const knownEntry = W.store.JournalEntry.contents.find((d) => key(d) === 'page:' + known.id);
    await waitFor('the page shown', () => W.shown.includes(knownEntry.id));
    await shot('reader-show', '.reader-actions');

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

    // A shared pin's note moved in Foundry moves the pin; a note the GM adds there can become a party pin.
    const dock = [...scene.notes.values()].find((n) => n.text === 'Old dock');
    await dock.update({ x: 300, y: 400 }, {});
    await waitFor('the pin to move', () => {
      const p = camp().memory.maps[0].pins.find((x) => x.id === 'p1');
      return p.x === 0.3 && p.y === 0.5;
    });
    // So does the DM pin's hidden label, by its middle.
    const cave = [...scene.drawings.values()][0];
    await cave.update({ x: 700 - cave.shape.width / 2, y: 200 - cave.shape.height / 2 }, {});
    await waitFor('the DM pin to move', () => {
      const p = camp().memory.maps[0].pins.find((x) => x.id === 'p2');
      return p.x === 0.7 && p.y === 0.25;
    });
    await scene.createEmbeddedDocuments(
      'Note',
      [{ _id: 'gmStair000000001', text: 'Hidden stair', x: 500, y: 200, flags: {} }],
      { keepId: true },
    );
    const offers = '.modal [aria-label="Notes added in Foundry"]';
    await waitFor('the note offer', async () => /Hidden stair/.test(await text(offers)));
    await shot('note-offer', offers);
    await click('Pin for the party', offers);
    const stairPin = await waitFor('the party pin', () =>
      camp().memory.maps[0].pins.find((p) => p.id === 'fvtt-gmStair000000001'),
    );
    assert.deepEqual(
      [stairPin.label, stairPin.x, stairPin.y, stairPin.shared, foundry().pins.length],
      ['Hidden stair', 0.5, 0.25, true, 0],
    );
    await waitFor(
      'the note tagged as the pin',
      () => key(scene.notes.get('gmStair000000001')) === 'pin:m-quays:fvtt-gmStair000000001',
    );
    await sleep(2500);
    assert.equal(
      [...scene.notes.values()].filter((n) => n.text === 'Hidden stair').length,
      1,
      'The sync updates that note rather than adding another',
    );

    // The party comes from Foundry's player characters.
    await click('Bring the party from Foundry', '.modal');
    const party = '.modal [aria-label="Party from Foundry"]';
    await waitFor('the characters', async () => /Wren/.test(await text(party)));
    // A sheet that is nobody's character is listed but not ticked.
    assert.match(await text(party), /Character Creator · level 1 · not a player’s own character/);
    await click('Add 1 to the party', party);
    await waitFor('Wren in the roster', () =>
      (camp().memory.roster || []).some((r) => r.name === 'Wren' && r.level === 3),
    );
    await waitFor('the note', async () =>
      /Brought Wren into the party roster\./.test(await text('.modal .foundry-live')),
    );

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
    await waitFor('the list', async () =>
      /Tavern rumours/.test(await text('[aria-label="Journals from Foundry"]')),
    );
    assert.equal(
      await s.run(
        "(()=>{const l=[...document.querySelectorAll('.foundry-import label')].find(l=>/Tavern rumours/.test(l.textContent));l.querySelector('input').click();return l.textContent})()",
      ),
      'Tavern rumours · players can read it',
    );
    await click('Bring 1 into the wiki', '[aria-label="Journals from Foundry"]');
    await waitFor('the wiki page', () =>
      camp().memory.pages.find((p) => p.id === 'foundry-ownRumours000001'),
    );
    const rumours = camp().memory.pages.find((p) => p.id === 'foundry-ownRumours000001');
    assert.deepEqual(
      [rumours.title, rumours.visibility, rumours.body],
      ['Tavern rumours', 'Party knows', 'The mayor owes the smugglers.'],
    );

    // Wrap up: what Wren got goes onto the Foundry sheet in one click, and only once.
    await s.key('Escape');
    assert.equal(await doStep(s, ['nav', 'Session desk']), 'ok');
    assert.equal(await s.clickSelector('.session-guide li:nth-child(3) button'), 'ok');
    const gotBox = '[aria-label="What they got"]';
    await waitFor('the rewards', async () => /Wren/.test(await text(gotBox)));
    const wrenSheet = W.game.actors.get('pcWren0000000000'),
      gold = wrenSheet.system.currency.gp;
    assert.equal(await s.setValue('[aria-label="Gold for Wren"]', '12'), 'ok');
    assert.equal(
      await s.setValue('[aria-label="Items for Wren"]', 'Potion of Healing, a brass key'),
      'ok',
    );
    assert.equal(await s.setValue('[aria-label="Heroic Inspiration for Wren"]', 'Gained'), 'ok');
    await waitFor('the row saved', () =>
      (camp().memory.rewards || []).some((r) => r.name === 'Wren' && r.inspiration === 'Gained'),
    );
    await shot('rewards', gotBox);
    await click('Update the Foundry sheets', gotBox);
    await waitFor('the gold on the sheet', () => wrenSheet.system.currency.gp === gold + 12);
    assert.equal(wrenSheet.system.attributes.inspiration, true);
    assert.deepEqual(
      wrenSheet.items.contents
        .filter((i) => i.flags?.world?.waypointReward)
        .map((i) => [i.name, i.type]),
      [
        ['Potion of Healing', 'consumable'],
        ['a brass key', 'loot'],
      ],
    );
    await waitFor('the row marked sent', async () =>
      /Everything here is on the sheets/.test(await text(gotBox)),
    );
    assert.equal(
      await s.run('document.querySelector(\'[aria-label="Gold for Wren"]\').disabled'),
      true,
    );
    // A scene they never reached is kept for the next session, where it waits at the top of Paths.
    const keepBox = '[aria-label="Keep for a later session"]';
    await waitFor('the keep list', () => s.run(`!!document.querySelector('${keepBox} input')`));
    const keptScene = await s.run(
      `(()=>{const l=document.querySelector('${keepBox} label');l.querySelector('input').click();return l.querySelector('span').firstChild.textContent})()`,
    );
    await waitFor('the scene kept', () => (camp().memory.kept || []).length > 0);
    await shot('keep-for-later', keepBox);
    await s.key('Escape');
    const at = camp().sessions.findIndex((x) => x.id === fx.sessionId);
    assert.equal(await doStep(s, ['nav', 'Campaign']), 'ok');
    assert.equal(await s.clickSelector('.session-list-item', at + 1), 'ok');
    await s.settle(300);
    await click('Paths');
    const keptBox = '[aria-label="Kept from earlier sessions"]';
    await waitFor('the kept cards in Paths', async () => (await text(keptBox)).includes(keptScene));
    await shot('kept-in-paths', keptBox);
    const keptCount = camp().memory.kept.length;
    await click('Not needed any more', keptBox);
    await waitFor('one dropped', () => camp().memory.kept.length === keptCount - 1);
    // Starting the game opens the session's notes, whichever tab the desk was left on.
    await click('Start the game', '.session-toolbar');
    await waitFor('the notes tab', () =>
      s.run(
        "document.querySelector('.desk-main .tabs button[aria-pressed=\"true\"]')?.textContent==='Notes'",
      ),
    );
    // With the game on, a fight started in Foundry is one they fought.
    await askFight();
    await waitFor('the fight in the record', () => foughtLines() === linesBefore + 1);
    assert.equal(await s.clickSelector('.foundry-status'), 'ok');
    await waitFor('the Foundry window', () => s.run("!!document.querySelector('.foundry-worlds')"));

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
      'Foundry live UI passed: turning on, the module zip, pairing with a code, a sync that keeps DM-only pages and pins GM-only, Foundry chat in the table log and a line back, a GM roll, an encounter as hidden tokens with hit points and conditions coming back, a handout, a map and a wiki page shown, a Foundry edit reviewed and synced back, token pictures imported and put on their actor, a pin moved and a note pinned for the party, the party and a Foundry journal brought in, wrap-up rewards on the sheet, a scene kept for the next session, unpairing and turning off.',
    );
  } finally {
    s.close();
    await link.stop();
  }
});
