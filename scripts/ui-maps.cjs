// Maps: add a map image, place, name, link, share, drag and nudge pins, set a pin's kind, zoom with the buttons and the
// wheel, measure and set the scale from a line, add a grid, place the party, paint fog of war, show the map to players,
// and follow a wiki page's "On the map" back to its pin. Checks the layout at 1420 and 900 wide.
//   node_modules/electron/dist/electron.exe scripts/ui-maps.cjs [--out dir]
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { openSession, run, sleep } = require('./ui-harness.cjs');
const { navigator } = require('./ui-nav.cjs');

run(async (args) => {
  const out = args.out ? path.resolve(args.out) : null;
  if (out) fs.mkdirSync(out, { recursive: true });
  const s = await openSession({ fixture: 'seventh-bell' });
  const wait = async (expr, what = expr, ms = 6000) => {
    for (let t = 0; t < ms; t += 100) {
      if (await s.run(expr)) return;
      await sleep(100);
    }
    throw new Error('Timed out waiting for ' + what);
  };
  const go = navigator(s.run, wait);
  const shot = async (name) => out && s.shot(path.join(out, name + '.png'));
  const campaign = () => s.state.snapshot.campaigns.find((c) => c.id === s.state.snapshot.active);
  const maps = () => campaign().memory.maps || [];
  const noOverflow = async (where) =>
    assert(
      await s.run(
        "document.documentElement.scrollWidth<=document.documentElement.clientWidth+2&&[...document.querySelectorAll('.map-side,.map-tools,.maps-bar')].every(e=>e.scrollWidth<=e.clientWidth+2)",
      ),
      'Horizontal overflow ' + where,
    );
  // A click or drag as real mouse input, at a point given as fractions of the map image.
  const stagePoint = async (fx, fy) => {
    const r = await s.run(
      "(()=>{const r=document.querySelector('.map-stage').getBoundingClientRect();return {x:r.left,y:r.top,w:r.width,h:r.height}})()",
    );
    return { x: Math.round(r.x + r.w * fx), y: Math.round(r.y + r.h * fy) };
  };
  const mouse = (type, p, modifiers = []) =>
    s.win.webContents.sendInputEvent({
      type,
      x: p.x,
      y: p.y,
      button: 'left',
      clickCount: 1,
      modifiers,
    });
  const tap = async (fx, fy) => {
    const at = await stagePoint(fx, fy);
    mouse('mouseDown', at);
    mouse('mouseUp', at);
    await s.settle(150);
  };
  // A left-button drag in steps, between two points on the screen.
  const drag = async (from, to, steps = 6) => {
    mouse('mouseDown', from);
    await sleep(50);
    for (let i = 1; i <= steps; i++) {
      mouse(
        'mouseMove',
        {
          x: Math.round(from.x + ((to.x - from.x) * i) / steps),
          y: Math.round(from.y + ((to.y - from.y) * i) / steps),
        },
        ['leftButtonDown'],
      );
      await sleep(40);
    }
    mouse('mouseUp', to);
    await s.settle(300);
  };
  const stageBox = () =>
    s.run(
      "(()=>{const r=document.querySelector('.map-stage').getBoundingClientRect();return {x:r.left,y:r.top,w:r.width,h:r.height}})()",
    );
  try {
    const page = campaign().memory.pages.find((p) => p.kind === 'NPC');
    assert(page, 'The fixture has an NPC page');
    await go('Maps');
    await wait("document.querySelector('.maps-empty h2')?.textContent==='Add your first map'");
    await noOverflow('on the empty page');
    await shot('maps-empty-1420');

    // Add a map: a 3000×1500 PNG drawn in the page, so it is shrunk to 2400 wide and stored as WebP.
    await s.run(`(()=>{const c=document.createElement('canvas');c.width=3000;c.height=1500;const g=c.getContext('2d');
      g.fillStyle='#d8cfb4';g.fillRect(0,0,3000,1500);g.fillStyle='#6f8fa3';g.fillRect(0,900,3000,600);
      g.strokeStyle='#4b3b26';g.lineWidth=12;for(let i=0;i<12;i++){g.beginPath();g.arc(400+i*220,500,90,0,6.28);g.stroke()}
      c.toBlob(b=>{const dt=new DataTransfer();dt.items.add(new File([b],'old_harbour-chart.png',{type:'image/png'}));
      const i=document.querySelector('input[type=file][accept^="image/png"]');i.files=dt.files;i.dispatchEvent(new Event('change',{bubbles:true}))},'image/png')})()`);
    await wait(
      "document.querySelector('.map-stage img')?.complete&&document.querySelector('.map-stage img').naturalWidth>0",
      'the map image',
    );
    assert.equal(
      await s.run('document.querySelector(\'input[aria-label="Map name"]\').value'),
      'old harbour chart',
    );
    await s.settle(300);
    let m = maps()[0];
    assert.match(m.image, /^data:image\/webp;base64,/);
    assert.deepEqual([m.width, m.height], [2400, 1200]);

    // Place a pin with Add pin and a click on the map.
    assert.equal(await s.clickText('Add pin'), 'ok');
    await s.settle(100);
    let at = await stagePoint(0.3, 0.4);
    mouse('mouseDown', at);
    mouse('mouseUp', at);
    await wait("!!document.querySelector('.pin-editor')", 'the pin editor');
    await s.settle(200);
    let p = maps()[0].pins[0];
    assert(
      Math.abs(p.x - 0.3) < 0.01 && Math.abs(p.y - 0.4) < 0.01,
      'Pin placed where clicked: ' + p.x + ',' + p.y,
    );
    assert.equal(p.shared, false, 'A new pin is hidden from players');
    assert(
      await s.run("document.activeElement===document.querySelector('.pin-editor input')"),
      'A new pin waits for its name',
    );

    // Name it, link the NPC page, and share it.
    assert.equal(
      await s.setValue('.pin-editor label:nth-of-type(1) input', 'Smugglers <quay>'),
      'ok',
    );
    assert.equal(await s.setValue('.pin-editor select', page.id), 'ok');
    assert.equal(
      await s.setValue('.pin-editor textarea', 'The tithe boat docks here at night.'),
      'ok',
    );
    await s.run("document.querySelector('.pin-editor input[type=checkbox]').click()");
    await s.settle(250);
    p = maps()[0].pins[0];
    assert.deepEqual([p.label, p.pageId, p.shared], ['Smugglers <quay>', page.id, true]);
    assert.equal(
      await s.run("document.querySelector('.map-pin.selected span').textContent"),
      'Smugglers <quay>',
    );

    // The pin takes its kind from the NPC page until one is chosen; choosing the same kind again goes back to automatic.
    const kindText = () => s.run("document.querySelector('.pin-kind-field span').textContent");
    assert.equal(await kindText(), 'Kind · Person (automatic)');
    await s.run('document.querySelector(\'.pin-kind[aria-label="Danger"]\').click()');
    await s.settle(150);
    assert.equal(maps()[0].pins[0].kind, 'danger');
    assert.equal(await kindText(), 'Kind · Danger');
    await s.run('document.querySelector(\'.pin-kind[aria-label="Danger"]\').click()');
    await s.settle(150);
    assert.equal(maps()[0].pins[0].kind, undefined);

    // A second pin stays hidden.
    await s.clickText('Add pin');
    await s.settle(100);
    at = await stagePoint(0.7, 0.75);
    mouse('mouseDown', at);
    mouse('mouseUp', at);
    await wait('document.querySelectorAll(".map-pin").length===2', 'the second pin');
    await s.settle(200);
    assert.equal(maps()[0].pins.length, 2);

    // Drag the first pin by its head: it moves as far as the pointer does, keeping its offset from it.
    const grab = await s.run(
      "(()=>{const r=document.querySelectorAll('.map-pin')[0].getBoundingClientRect();return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)}})()",
    );
    const box = await stageBox(),
      to = await stagePoint(0.5, 0.6),
      from = { x: maps()[0].pins[0].x, y: maps()[0].pins[0].y };
    await drag(grab, to);
    p = maps()[0].pins[0];
    const want = { x: from.x + (to.x - grab.x) / box.w, y: from.y + (to.y - grab.y) / box.h };
    assert(
      Math.abs(p.x - want.x) < 0.004 && Math.abs(p.y - want.y) < 0.004,
      'Pin dragged: ' + p.x + ',' + p.y + ' for ' + want.x + ',' + want.y,
    );
    const dragged = { x: p.x, y: p.y };

    // Nudge it with the arrow keys.
    await s.run("document.querySelectorAll('.map-pin')[0].focus()");
    await s.key('ArrowRight');
    await s.key('ArrowDown', ['shift']);
    // Saved a moment after the keys, and later than that on a busy computer.
    const nudged = () => {
      p = maps()[0].pins[0];
      return (
        Math.abs(p.x - (dragged.x + 0.005)) < 1e-6 && Math.abs(p.y - (dragged.y + 0.02)) < 1e-6
      );
    };
    for (let i = 0; i < 50 && !nudged(); i++) await s.settle(100);
    assert(nudged(), 'Arrow keys nudge: ' + JSON.stringify([dragged, p]));

    // Show to players: the image and the shared pin's name, and nothing of the hidden pin or the note.
    await s.clickText('Show to players');
    await wait(
      '/Showing old harbour chart/.test(document.querySelector(".maps-view [role=status]")?.textContent||"")',
      'the show message',
    );
    assert.equal(s.state.player.image, maps()[0].image);
    assert.deepEqual(s.state.player.pins, [
      { x: p.x, y: p.y, label: 'Smugglers <quay>', kind: 'person' },
    ]);
    assert.deepEqual([s.state.player.width, s.state.player.height], [2400, 1200]);
    assert(!JSON.stringify(s.state.player).includes('tithe boat'), 'DM notes stay hidden');

    // Zoom in: the map grows inside its view, and the page does not scroll sideways.
    const before = (await stageBox()).w;
    await s.run('document.querySelector(\'button[aria-label="Zoom in"]\').click()');
    await s.settle(150);
    const after = (await stageBox()).w;
    assert(Math.abs(after / before - 1.5) < 0.01, 'Zoom 150%: ' + after / before);
    assert(
      await s.run("!!document.querySelector('.map-minimap')"),
      'The overview shows when zoomed',
    );
    await noOverflow('at 150% zoom');
    await s.run('document.querySelector(\'button[aria-label="Zoom out"]\').click()');
    await s.settle(150);
    // The wheel zooms about the pointer: the spot of the map under it stays put.
    const under = await stagePoint(0.62, 0.35);
    await s.run(
      `document.querySelector('.map-viewport').dispatchEvent(new WheelEvent('wheel',{deltaY:-400,clientX:${under.x},clientY:${under.y},bubbles:true,cancelable:true}))`,
    );
    await s.settle(100);
    const wheeled = await stageBox();
    assert(wheeled.w / before > 1.5, 'The wheel zooms in: ' + wheeled.w / before);
    const spot = { x: (under.x - wheeled.x) / wheeled.w, y: (under.y - wheeled.y) / wheeled.h };
    assert(
      Math.abs(spot.x - 0.62) < 0.004 && Math.abs(spot.y - 0.35) < 0.004,
      'The spot under the pointer stays: ' + JSON.stringify(spot),
    );
    // 0 on the focused view shows the whole map again.
    await s.run("document.querySelector('.map-viewport').focus()");
    await s.key('0');
    await s.settle(200);
    assert(Math.abs((await stageBox()).w - before) < 1, 'Fit after 0');

    // With no pin selected, the map's settings: a square grid.
    await s.run("document.querySelector('.pin-editor .text-button').click()");
    await s.settle(100);
    assert.equal(await s.setValue('.map-settings > label:nth-of-type(1) select', 'square'), 'ok');
    await s.settle(150);
    assert.equal(maps()[0].grid.type, 'square');
    assert(await s.run("!!document.querySelector('.map-overlay pattern')"), 'The grid draws');

    // Measure a line with no scale set, then say how long it is: that sets the map's scale.
    assert.equal(await s.clickText('Measure'), 'ok');
    await s.settle(100);
    await tap(0.1, 0.5);
    await tap(0.6, 0.5);
    assert(
      await s.run("!!document.querySelector('.map-measure form')"),
      'Set the scale from the line',
    );
    assert.equal(await s.setValue('input[aria-label="Length of the line"]', '25'), 'ok');
    await s.run("document.querySelector('.map-measure form button').click()");
    await s.settle(150);
    const across = maps()[0].scale.across;
    assert(Math.abs(across - 50) < 0.5, 'Scale from the line: ' + across);
    assert.equal(
      await s.run("document.querySelector('.map-measure strong').textContent"),
      '25 miles',
    );
    assert(await s.run("!!document.querySelector('.map-scale span')"), 'The scale bar shows');
    assert.equal(await s.clickText('Measure'), 'ok');
    await s.settle(100);
    assert(await s.run("!document.querySelector('.map-measure')"), 'Measuring stops');

    // Place the party, then turn on fog of war and reveal a strip of the map.
    assert.equal(await s.clickText('Place party'), 'ok');
    await s.settle(100);
    await tap(0.2, 0.3);
    assert(Math.abs(maps()[0].party.x - 0.2) < 0.01, 'The party is placed');
    assert(await s.run("!!document.querySelector('.map-party')"));
    await s.run("document.querySelector('.map-settings input[type=checkbox]').click()");
    await s.settle(150);
    assert.equal(maps()[0].fog.on, true);
    assert.equal(await s.clickText('Reveal'), 'ok');
    await s.settle(100);
    await drag(await stagePoint(0.35, 0.55), await stagePoint(0.65, 0.55));
    const marks = maps()[0].fog.marks;
    assert(marks.length > 3 && marks.every((k) => !k.hide), 'Reveal marks: ' + marks.length);
    assert.equal(await s.clickText('Reveal'), 'ok');
    await s.clickText('Show to players');
    await wait(
      '/Fog of war is on/.test(document.querySelector(".maps-view [role=status]")?.textContent||"")',
      'the fog message',
    );
    assert.equal(s.state.player.fog.length, marks.length);
    assert.equal(s.state.player.grid.type, 'square');
    assert.deepEqual(s.state.player.party, maps()[0].party);
    await shot('maps-settings-1420');
    await s.run("[...document.querySelectorAll('.map-pin')][0].click()");
    await s.settle(200);
    await noOverflow('at 1420');
    await shot('maps-pins-1420');
    await s.resize(900, 760);
    await noOverflow('at 900');
    await shot('maps-pins-900');
    await s.resize(1420, 940);

    // Open page goes to the wiki page; the reader's "On the map" comes back to the pin.
    const shown = await s.run(
      "document.querySelector('.pin-editor select').selectedOptions[0].textContent.split(' · ')[0]",
    );
    assert.equal(await s.clickText('Open page'), 'ok');
    await wait(
      "document.querySelector('.breadcrumb span:last-of-type')?.textContent==='Wiki editor'",
      'the wiki editor',
    );
    await go('Campaign hub');
    await s.setValue('input[aria-label="Search campaign reader"]', shown);
    await s.settle(300);
    assert.equal(
      await s.run(
        `(()=>{const b=[...document.querySelectorAll('.reader-contents button')].find(b=>b.textContent.includes(${JSON.stringify(shown)}));if(!b)return 'MISSING';b.click();return 'ok'})()`,
      ),
      'ok',
    );
    await wait(
      "[...document.querySelectorAll('.reader-related h3')].some(h=>h.textContent==='On the map')",
      'On the map in the reader',
    );
    assert.equal(
      await s.clickText('old harbour chart · Smugglers <quay>', { within: '.campaign-reader' }),
      'ok',
    );
    await wait(
      "document.querySelector('.breadcrumb span:last-of-type')?.textContent==='Maps'&&!!document.querySelector('.map-pin.selected')",
      'the pin back on the map',
    );
    assert.equal(
      await s.run("document.querySelector('.pin-editor label:nth-of-type(1) input').value"),
      'Smugglers <quay>',
    );

    // Done closes the pin editor.
    await s.run("document.querySelector('.pin-editor .text-button').click()");
    // Remove a pin, then the map, with its confirmation.
    await s.run("[...document.querySelectorAll('.map-pin')][1].click()");
    await s.settle(100);
    assert.equal(await s.clickText('Remove pin'), 'ok');
    await s.settle(200);
    assert.equal(maps()[0].pins.length, 1);
    assert.equal(await s.clickText('Remove this map'), 'ok');
    await s.settle(100);
    assert.match(
      await s.run("document.querySelector('.map-remove p').textContent"),
      /A restore point can bring it back/,
    );
    assert.equal(await s.clickText('Keep it'), 'ok');
    await s.settle(100);
    assert.equal(maps().length, 1);
    await s.clickText('Remove this map');
    await s.settle(100);
    assert.equal(await s.clickText('Remove map'), 'ok');
    await wait("!!document.querySelector('.maps-empty')", 'the empty page after removing');
    await s.settle(200);
    assert.equal(maps().length, 0);

    // Dungeon Alchemist's Foundry export: two levels, each picture with its .json, picked at once with a stray .json.
    // Each becomes a map with its walls and grid; picked again, they update the same maps.
    const addDa = (dark) =>
      s.run(`(async()=>{const dt=new DataTransfer();
      const scene={name:'Belfry',width:2800,height:2100,grid:140,gridDistance:5,gridUnits:'ft',darkness:${dark},globalLight:false,
        walls:[{c:[0,0,140,0],move:1,sense:1,sound:1,door:0,ds:0},{c:[140,0,280,0],move:1,sense:2,sound:1,door:1,ds:0}],
        lights:[{x:700,y:700,dim:30,bright:15,tintColor:'#ff9900',tintAlpha:0.4}]};
      for (const n of ['Belfry_00','Belfry_01']){const c=document.createElement('canvas');c.width=2800;c.height=2100;
        const g=c.getContext('2d');g.fillStyle=n.endsWith('0')?'#7a6a55':'#556a7a';g.fillRect(0,0,2800,2100);
        const b=await new Promise(r=>c.toBlob(r,'image/jpeg',0.8));dt.items.add(new File([b],n+'.jpg',{type:'image/jpeg'}));
        dt.items.add(new File([JSON.stringify(scene)],n+'.json',{type:'application/json'}))}
      dt.items.add(new File(['{}'],'Lost.json',{type:'application/json'}));
      const i=document.querySelector('input[type=file][accept^="image/png"]');i.files=dt.files;i.dispatchEvent(new Event('change',{bubbles:true}));return 'ok'})()`);
    assert.equal(await addDa(0.4), 'ok');
    await wait(
      '/2 maps added, all with walls, doors and lights/.test(document.querySelector(".maps-view [role=status]")?.textContent||"")',
      'the DA message',
    );
    await s.settle(300);
    assert.deepEqual(
      maps().map((x) => [
        x.title,
        x.vtt.walls.length,
        x.vtt.lights.length,
        x.vtt.darkness,
        x.grid.type,
        x.width,
      ]),
      // Kept at full size, past the 2400 an ordinary map is shrunk to, so Foundry shows it sharp.
      [
        ['Belfry (level 1)', 2, 1, 0.4, 'square', 2800],
        ['Belfry (level 2)', 2, 1, 0.4, 'square', 2800],
      ],
    );
    assert.match(
      await s.run('document.querySelector(".maps-view [role=alert]")?.textContent||""'),
      /Lost\.json: no picture of the same name/,
    );
    const ids = maps().map((x) => x.id);
    assert.equal(await addDa(0.7), 'ok');
    await wait(
      '/2 maps updated/.test(document.querySelector(".maps-view [role=status]")?.textContent||"")',
      'the update message',
    );
    await s.settle(300);
    assert.deepEqual(
      [maps().map((x) => x.id), maps().map((x) => x.vtt.darkness)],
      [ids, [0.7, 0.7]],
    );
    await noOverflow('after adding Dungeon Alchemist maps');
    await shot('maps-da-1420');

    // Maps opens on the one last looked at.
    assert.equal(await s.setValue('select[aria-label="Choose map"]', ids[1]), 'ok');
    await s.settle(150);
    await go('Campaign hub');
    await go('Maps');
    await wait("!!document.querySelector('.map-stage img')", 'the map');
    assert.equal(
      await s.run('document.querySelector(\'select[aria-label="Choose map"]\').value'),
      ids[1],
    );
    console.log(
      'Maps passed: add and shrink an image, place, name, link, share, drag and nudge pins, pin kinds, show shared pins only, button, wheel and key zoom, grid, measure and scale, party marker, fog of war, open the page and come back from the reader, remove pin and map, add and update Dungeon Alchemist maps with walls, no overflow at 1420 or 900.',
    );
  } catch (error) {
    if (out) await s.shot(path.join(out, 'failure.png'));
    throw error;
  } finally {
    s.close();
  }
});
