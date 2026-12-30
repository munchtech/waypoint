// The session recorder, with a simulated microphone: a recording that stops by itself says so on every page, starts again
// from there, takes the moments marked at the table as bookmarks, runs on as a tile while the Play screen is open, and
// keeps its setup for next time.
//   node_modules/electron/dist/electron.exe scripts/ui-recorder.cjs [--out dir]
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path');
const { app } = require('electron');
const { openSession, doStep, run, sleep } = require('./ui-harness.cjs');
app.commandLine.appendSwitch('use-fake-device-for-media-stream');

run(async (args) => {
  const out = args.out ? path.resolve(args.out) : null;
  if (out) fs.mkdirSync(out, { recursive: true });
  const s = await openSession({ fixture: 'demo' });
  const wait = async (expr, what, ms = 9000) => {
    for (let t = 0; t < ms; t += 100) {
      if (await s.run(expr)) return;
      await sleep(100);
    }
    throw new Error('Timed out waiting for ' + what);
  };
  const click = async (label, within = 'body') =>
    assert.equal(await s.clickText(label, { within }), 'ok', label);
  const nav = async (view) => assert.equal(await doStep(s, ['nav', view]), 'ok', view);
  const text = (selector) =>
    s.run(`document.querySelector(${JSON.stringify(selector)})?.innerText||''`);
  const recording = "/● REC/.test(document.querySelector('.recording-indicator')?.textContent||'')";
  const sent = (action) => s.state.recordings.filter((r) => r.action === action);
  try {
    s.state.recordings = [];
    await nav('Session journal');
    await s.run("document.querySelector('.recorder-panel').open=true");
    assert.equal(
      await s.run(
        "(()=>{const e=[...document.querySelectorAll('.recorder-panel select')].find(e=>e.querySelector('option[value=mic]'));e.value='mic';e.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('.recorder-panel input[type=checkbox]').click();return e.value})()",
      ),
      'mic',
    );
    await s.settle(150);
    await click('Start recording');
    await wait(recording, 'the recording to start');

    // The disk fills up while the DM is on another page.
    await nav('Session desk');
    s.state.recordingFail = 'The disk is full.';
    await wait("!!document.querySelector('.recorder-stopped')", 'the stopped message');
    assert.match(await text('.recorder-panel summary'), /Recording stopped/);
    assert.match(
      await text('.recorder-stopped'),
      /The audio could not be saved: The disk is full\. What was saved before is kept\./,
    );
    assert.deepEqual(sent('stop').at(-1).body, { id: 'recording-1', failed: true });
    if (out) await s.shot(path.join(out, 'recorder-stopped.png'));
    await nav('World wiki');
    assert.match(await text('.recorder-stopped'), /The disk is full\./, 'It follows to every page');

    // Recording starts again from there, and a moment marked at the table is bookmarked in it.
    s.state.recordingFail = '';
    await click('Record again');
    await wait(recording, 'the recording to start again');
    assert.equal(await s.run("!!document.querySelector('.recorder-stopped')"), false);
    await nav('Session desk');
    await click('Table log');
    await s.settle(150);
    await click('Promise', '.table-markers');
    for (let i = 0; i < 30 && !sent('marker').length; i++) await sleep(100);
    assert.match(sent('marker')[0].body.label, /^Promise/);
    assert.equal(sent('marker')[0].body.id, 'recording-2');
    if (out) await s.shot(path.join(out, 'recorder-recording.png'));

    // On the Play screen it runs on as a tile in the strip across the top, covering nothing until it is pressed.
    await click('Live mode');
    await click('Use the new Play screen');
    await wait("!!document.querySelector('.stage-top .recorder-tile')", 'the tile');
    assert(await s.run(recording), 'The recording runs on');
    const tile = () =>
      s.run(
        "(()=>{const e=document.querySelector('.recorder-tile'),r=e.getBoundingClientRect(),t=document.querySelector('.stage-top').getBoundingClientRect();return {open:e.open,inside:r.height>0&&r.top>=t.top&&r.bottom<=t.bottom,floating:!!document.querySelector('.recorder-floating')}})()",
      );
    assert.deepEqual(await tile(), { open: false, inside: true, floating: false });
    await s.clickSelector('.recorder-tile summary');
    assert.equal((await tile()).open, true);
    assert.match(await text('.recorder-tile'), /Pause[\s\S]*Stop & save/);
    if (out) await s.shot(path.join(out, 'recorder-tile.png'));
    await s.key('Escape');
    await s.settle(100);
    assert.equal((await tile()).open, false, 'Escape closes its controls');
    await s.clickSelector('.night-name');
    await s.settle(100);
    assert.equal(
      await s.run(
        "(()=>{const b=[...document.querySelectorAll('.night-menu button')].find(b=>b.textContent.startsWith('Use the old Run screen'));b?.click();return !!b})()",
      ),
      true,
    );
    await wait("!!document.querySelector('.recorder-floating')", 'the panel on the old Run screen');
    assert(await s.run(recording), 'And runs on after it');
    assert.equal(sent('start').length, 2);
    assert.equal(sent('stop').length, 1);
    await click('Stop & save');
    await wait("!document.querySelector('.recording-indicator')", 'the recording to stop');
    assert.deepEqual(sent('stop').at(-1).body, { id: 'recording-2', failed: false });
    assert(sent('chunk').length > 0, 'Audio was saved');

    // The next recording starts from the same setup, but everyone agrees again only after a restart.
    await nav('Session journal');
    assert.deepEqual(await s.run("JSON.parse(localStorage.getItem('waypoint-recorder'))"), {
      device: '',
      system: false,
    });
    console.log(
      'Recorder passed: a recording that stops by itself shows on every page and starts again from there, marked moments are bookmarked, stopping saves, and the setup is remembered.',
    );
  } catch (error) {
    if (out) await s.shot(path.join(out, 'failure.png'));
    throw error;
  } finally {
    s.close();
  }
});
