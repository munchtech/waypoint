// The night writes itself up (lib/write-up, app/wrap-up): Wrap up filled in from what was played, checked by mouse and by
// keyboard, the players' recap made and sent from it, and the next session opening on it. Run on The Seventh Bell.
//   node_modules/electron/dist/electron.exe scripts/ui-write-up.cjs [--out <dir>] [--theme light]
const fs = require('node:fs'),
  path = require('node:path');
const { openSession, doStep, fixtureSnapshot, nightTools, run } = require('./ui-harness.cjs');

const dock = 'Scene 1: The old dock',
  tea = "Scene 2: Tea at Mother Sallow's",
  port = 'Scene 3: The port',
  quill = 'Scene 4: Quill comes for the quota',
  shore = 'Scene 5: Night on the Old Shore';
run(async (args) => {
  const out = args.out ? path.resolve(args.out) : '',
    theme = args.theme === 'light' ? 'light' : 'dark';
  if (out) fs.mkdirSync(out, { recursive: true });
  const save = await fixtureSnapshot('seventh-bell-now'),
    start = save.campaigns.find((c) => c.id === save.active),
    [first, second] = start.sessions,
    began = Date.parse('2026-12-29T19:00:00'),
    at = (minutes) => new Date(began + minutes * 60000).toISOString(),
    said = (id, minutes, text, more) => ({
      id,
      sessionId: first.id,
      text,
      style: 'Roleplay',
      enjoyment: 'Neutral',
      date: at(minutes),
      ...more,
    });
  save.sessionId = first.id;
  start.memory.roster = ['Kessa Example', 'Bram Example'].map((name, i) => ({
    id: 'r' + i,
    name,
    player: '',
    level: 3,
    notes: '',
  }));
  // A night: two cards, something learned, a line the DM typed, a promise, a follow-up and somebody made up.
  start.events = [
    said('kind', 12, 'They speak gently to Ila.', { branchId: 's01-kind-to-ila' }),
    said('cord', 20, 'They learned: What the knot-cord is for.'),
    said('cup', 60, 'Kessa asks whose name is on the empty cup.'),
    said('lie', 128, 'They lie to him (Quill comes for the quota).', {
      branchId: 's01-lie-to-quill',
    }),
  ];
  start.memory.markers = [
    ['vow', 'Promise', 'Bring Ila home before the third bell', 30],
    ['who', 'Follow up', 'Who paid for the empty cup?', 62],
  ].map(([id, kind, text, minutes]) => ({
    id,
    sessionId: first.id,
    kind,
    text,
    created: at(minutes),
  }));
  start.memory.pages.push({
    ...start.memory.pages.find((p) => p.kind === 'NPC'),
    id: 'made-up',
    title: 'Osk Example',
    aliases: '',
    body: '- **Role:** The ferryman',
    history: [],
  });
  start.memory.guests = [{ id: 'made-up', sessionId: first.id, scene: dock, date: at(25) }];
  const s = await openSession({ fixture: save, runScreen: 'play', theme });
  const { check, errors, fails, has, key, menu, next, press, shot, text, waitFor } = nightTools(
    s,
    out,
  );
  const camp = () => s.state.snapshot.campaigns.find((c) => c.id === start.id),
    night = (id = first.id) => (camp().memory.nights || []).find((n) => n.sessionId === id) || {},
    session = (i) => camp().sessions[i],
    // Presses something inside the dialog, by its words.
    on = (label, within = '.wrap-up') => press(label, within),
    recap = () => s.run("document.querySelector('.players-recap textarea').value"),
    // The scenes with their lines and what each offers, as they are read.
    scenes = () =>
      s.run(
        `[...document.querySelectorAll('.night-scene:not(.night-missed)')].map(e=>[e.querySelector('h4').innerText,[...e.querySelectorAll('.night-words')].map(x=>x.innerText.replace(/\\s+/g,' ').trim()),[...e.querySelectorAll('.night-chip')].map(x=>x.innerText.trim())])`,
      ),
    scene = async (title) => (await scenes()).find(([t]) => t === title) || ['', [], []],
    focused = () =>
      s.run(
        "document.activeElement===document.body?'':(document.activeElement.getAttribute('aria-label')||document.activeElement.innerText||document.activeElement.placeholder).replace(/\\s+/g,' ')",
      ),
    byLabel = (label) =>
      s.run(
        `(()=>{const e=[...document.querySelectorAll('.wrap-up [aria-label]')].find(e=>e.getAttribute('aria-label').startsWith(${JSON.stringify(label)}));if(!e)return false;e.focus();e.click();return true})()`,
      ),
    toast = () => text('.toast'),
    type = async (words) => {
      await s.win.webContents.insertText(words);
      await s.settle(60);
    },
    write = (selector, value) => s.setValue(selector, value),
    // A press as the mouse makes it: the keyboard goes there before the press is over.
    mouse = async (label) => {
      const [x, y] = await s.run(
        `(()=>{const e=[...document.querySelectorAll('.wrap-up [aria-label]')].find(e=>e.getAttribute('aria-label').startsWith(${JSON.stringify(label)}));e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2].map(Math.round)})()`,
      );
      for (const type of ['mouseMove', 'mouseDown', 'mouseUp'])
        s.win.webContents.sendInputEvent({ type, x, y, button: 'left', clickCount: 1 });
      await s.settle(120);
    };
  try {
    // A window that isn't shown tells its page nothing of the keyboard coming and going, unless it is made to.
    s.win.webContents.debugger.attach('1.3');
    await s.win.webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled', {
      enabled: true,
    });
    await s.run(
      `localStorage.setItem('waypoint-scene-visits:${first.id}',${JSON.stringify(
        JSON.stringify(
          [
            [dock, 5],
            [tea, 40],
            [port, 90],
            [quill, 110],
          ].map(([scene, minutes]) => ({ scene, at: began + minutes * 60000 })),
        ),
      )});localStorage.setItem('waypoint-scene:${first.id}',${JSON.stringify(quill)});localStorage.setItem('waypoint-opened:${first.id}',${JSON.stringify(JSON.stringify(['s01-attack-quill', 'fight:enc-s01-quill-patrol']))})`,
    );
    await s.reopen();
    await doStep(s, ['nav', 'Session desk']);
    await waitFor('the Play screen', () => has('.play-screen'));
    // Worked out from the scenes: Quill comes on the second evening.
    const day = await text('.night-day');
    await menu('End the night');
    await next();
    await waitFor('the wrap-up', () => has('.wrap-up'));

    // It is filled in already.
    await waitFor('the keyboard', async () =>
      /Where are they headed|Up the pass/.test(await focused()),
    );
    check('the night is written up', (await text('#modal-title')) === 'The night, written up');
    check(
      'with how much there is of it',
      (await text('.wrap-head > p')) === '4 scenes played · 7 things written down',
      await text('.wrap-head > p'),
    );
    check(
      'every scene played has its own lines, in the order they were played',
      JSON.stringify((await scenes()).map(([title, lines]) => [title, lines])) ===
        JSON.stringify([
          [
            'The old dock',
            [
              'They speak gently to Ila.',
              'They learned: What the knot-cord is for.',
              'New Osk Example, the ferryman',
              'Promise Bring Ila home before the third bell',
            ],
          ],
          [
            'Tea at Mother Sallow’s',
            ['Kessa asks whose name is on the empty cup.', 'Follow up Who paid for the empty cup?'],
          ],
          ['The port', []],
          ['Quill comes for the quota', ['They lie to him (Quill comes for the quota).']],
        ]),
      JSON.stringify(await scenes()),
    );
    check(
      'and the players’ recap is made from it',
      (await recap()) ===
        [
          'Session 1: Arrival at Pellmoor',
          'The old dock: you speak gently to Ila. You meet Osk Example, the ferryman.',
          "Tea at Mother Sallow's: Kessa asks whose name is on the empty cup.",
          'Quill comes for the quota: you lie to him.',
          'You learned\n- What the knot-cord is for',
          'You still owe\n- Bring Ila home before the third bell',
        ].join('\n\n'),
      await recap(),
    );
    check('Claude isn’t offered while it is off', !(await text('.recap-acts')).includes('Claude'));
    await shot('01-wrap-up');

    // Where they're headed, in one press.
    await on('Night on the Old Shore', '.wrap-headed');
    await waitFor('where they’re headed', () => session(0).debrief?.headed);
    check(
      'where they’re headed is one press',
      session(0).debrief.headed === 'Night on the Old Shore',
    );
    check('and ends the recap', (await recap()).endsWith('\n\nNext time: Night on the Old Shore.'));

    // What goes to the players.
    await byLabel('In the players’ recap: They learned');
    await waitFor('the tick', () => night().tell?.cord === false);
    check('a line unticked stays out of the recap', !(await recap()).includes('knot-cord'));
    check(
      'and stays in the record',
      camp().events.some((e) => e.id === 'cord'),
    );

    // Changing a line where it stands.
    await on('Kessa asks whose name', '.night-record');
    check('pressing a line opens its words', (await focused()) === 'What happened');
    await type(' Nobody answers.');
    await key('Escape');
    check(
      'Escape leaves them as they were, and the dialog open',
      (await has('.wrap-up')) && (await scene('Tea at Mother Sallow’s'))[1][0].endsWith('cup.'),
    );
    await on('Kessa asks whose name', '.night-record');
    await type(' Nobody answers.');
    await key('Enter');
    await waitFor('the new words', () =>
      camp().events.some((e) => e.id === 'cup' && e.text.endsWith('Nobody answers.')),
    );
    check('Enter keeps them', (await recap()).includes('the empty cup. Nobody answers.'));
    check(
      'and the keyboard stays on the line',
      (await focused()).startsWith('Kessa asks'),
      await focused(),
    );

    // Adding what was never written down.
    await byLabel('Add a line to The port');
    await type('They sell the boat to a Harper');
    await key('Enter');
    await waitFor('the added line', () => camp().events.some((e) => /sell the boat/.test(e.text)));
    check(
      'a line added goes under its own scene',
      (await scene('The port'))[1][0] === 'They sell the boat to a Harper',
      JSON.stringify(await scene('The port')),
    );
    check('with the box open for the next', (await focused()) === 'What happened in The port');
    check(
      'and into the recap where it happened',
      (await recap()).indexOf('The port: you sell the boat to a Harper.') <
        (await recap()).indexOf('Quill comes for the quota'),
      await recap(),
    );
    await key('Escape');
    check(
      'Escape closes the box only',
      (await focused()) === 'Add a line to The port',
      await focused(),
    );

    // Going elsewhere keeps what was typed, and what was pressed to go there still gets its press.
    await byLabel('Add a line to The old dock');
    await mouse('Add a line to Tea at');
    check(
      'an empty box gives way to another',
      (await focused()).startsWith('What happened in Tea at'),
      await focused(),
    );
    await type('She pours a third cup');
    await mouse('Add a line to Quill comes for the quota');
    await waitFor('the line left behind', () =>
      camp().events.some((e) => e.text === 'She pours a third cup'),
    );
    check(
      'a line typed and left is written down',
      (await scene('Tea at Mother Sallow’s'))[1].includes('She pours a third cup'),
      JSON.stringify(await scene('Tea at Mother Sallow’s')),
    );
    check(
      'and the box pressed for is open',
      (await focused()) === 'What happened in Quill comes for the quota',
      await focused(),
    );
    await key('Escape');
    await byLabel('Take it off: She pours');
    await waitFor('it gone', () => !camp().events.some((e) => /third cup/.test(e.text)));

    // What clashes later is looked at from here, and closes back to here.
    await byLabel('Add a line to The port');
    await type('They kill Mother Sallow');
    await key('Enter');
    await key('Escape');
    await waitFor('the clash', async () => /May clash later/.test(await toast()));
    await press('May clash later', '.toast');
    await waitFor('what clashes', () => has('.clash-dialog'));
    await press('Close', '.clash-dialog');
    await waitFor('the wrap-up back', () => has('.wrap-up'));
    check('closing what clashes comes back to the wrap-up', !(await has('.clash-dialog')));
    await byLabel('Take it off: They kill Mother Sallow');
    await waitFor('her alive', () => !camp().events.some((e) => /kill Mother/.test(e.text)));

    // What the plan had them do, for what was opened and never recorded.
    check(
      'a card they opened is asked about in its scene',
      (await scene('Quill comes for the quota'))[2].includes('Attack Quill'),
      JSON.stringify(await scenes()),
    );
    check(
      'and a fight they opened after the scenes',
      (await text('.night-missed')).includes('Quill’s patrol'),
    );
    await shot('02-asked');
    await on('Attack Quill', '.night-record');
    await waitFor('the card', () => camp().events.some((e) => e.branchId === 's01-attack-quill'));
    check(
      'pressing one writes it down, with a way back',
      /Written down.*Undo/.test(await toast()),
      await toast(),
    );
    check(
      'the keyboard goes to the new line',
      /^In the players’ recap: They attack Quill/i.test(await focused()),
      await focused(),
    );
    await press('Undo', '.toast');
    await waitFor('the undo', () => !camp().events.some((e) => e.branchId === 's01-attack-quill'));
    check(
      'and Undo takes it off again',
      (await scene('Quill comes for the quota'))[1].length === 1,
    );
    await on('The fight: Quill', '.night-missed');
    await waitFor('the fight', () => camp().events.some((e) => /^They fought: /.test(e.text)));
    check(
      'a fight goes under the scene it was in',
      (await scene('Quill comes for the quota'))[1].some((t) =>
        /^They fought: Quill’s patrol/.test(t),
      ),
      JSON.stringify(await scene('Quill comes for the quota')),
    );
    check('and isn’t asked about again', !(await has('.night-missed')));

    // Loved, not for them, and off.
    await byLabel('They loved this: They lie to him');
    await waitFor(
      'the heart',
      () => camp().events.find((e) => e.id === 'lie').enjoyment === 'Loved it',
    );
    check(
      'a heart is counted',
      (await text('.wrap-head > p')).endsWith('1 loved'),
      await text('.wrap-head > p'),
    );
    await byLabel('Take it off: They fought');
    await waitFor('it gone', () => !camp().events.some((e) => /^They fought/.test(e.text)));
    check(
      'a line taken off leaves the keyboard on the one beside it',
      (await focused()).startsWith('In the players’ recap: They lie to him'),
      await focused(),
    );
    await press('Undo', '.toast');
    await waitFor('it back', () => camp().events.some((e) => /^They fought/.test(e.text)));
    await byLabel('Take it off: Promise');
    await waitFor('the promise gone', () => !camp().memory.markers.some((k) => k.id === 'vow'));
    await press('Undo', '.toast');
    await waitFor('the promise back', () => camp().memory.markers.some((k) => k.id === 'vow'));
    check(
      'and both come back with Undo',
      (await recap()).includes('- Bring Ila home before the third bell'),
    );

    // The DM's own version stays theirs.
    const mine =
      'Session 1: Arrival at Pellmoor\n\nYou came ashore at Pellmoor, and a girl gave you her name.\n\nYou still owe\n- Bring Ila home';
    await write('.players-recap textarea', mine);
    await waitFor('the recap', () => night().recap === mine);
    check(
      'nothing asks to be written again while the list is as it was',
      !(await text('.recap-stale')).includes('has changed'),
    );
    await byLabel('In the players’ recap: They learned');
    await waitFor('the tick back', () => night().tell?.cord === true);
    check(
      'a list changed since says so, and leaves the DM’s words alone',
      /The list has changed since/.test(await text('.recap-stale')) && (await recap()) === mine,
      await text('.recap-stale'),
    );
    await on('Write it again from the list');
    await waitFor('the list’s own', () => night().recap === undefined);
    check('it can be written again from the list', /What the knot-cord is for/.test(await recap()));
    await press('Undo', '.toast');
    await waitFor('the DM’s words back', () => night().recap === mine);
    check('and Undo brings the DM’s words back', (await recap()) === mine);

    // To the players, only when it is sent.
    check(
      'nothing is on the player site by itself',
      !s.state.siteHtml && !camp().memory.site?.recaps,
    );
    await on('Put it on the player site');
    await waitFor('the site', () => /a girl gave you her name/.test(s.state.siteHtml || ''));
    check(
      'the recap goes in “The story so far”',
      /<h1>The story so far<\/h1>/.test(s.state.siteHtml) &&
        /<h3>Session 1: Arrival at Pellmoor<\/h3>/.test(s.state.siteHtml),
    );
    check(
      'and only the recap: no follow-up, no unsent page',
      !/Who paid for the empty cup|Mother Sallow is/.test(s.state.siteHtml),
    );
    check(
      'the button says it is there',
      (await text('.recap-acts')).includes('On the player site'),
    );
    await write('.players-recap textarea', mine + '\n- Pay the ferryman');
    check(
      'and when it isn’t the same any more',
      (await text('.recap-acts')).includes('Update the player site'),
    );
    await on('Take it down');
    await waitFor('the site without it', () => !/a girl gave you her name/.test(s.state.siteHtml));
    check('and it can be taken down', !camp().memory.site.recaps.length);
    await on('Put it on the player site');
    await waitFor('it sent again', () => /Pay the ferryman/.test(s.state.siteHtml));
    await s.run(
      "Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async t=>{window.copied=t}}})",
    );
    await on('Copy for the group chat');
    check(
      'or copied for the group chat',
      (await s.run('window.copied')) === mine + '\n- Pay the ferryman',
    );

    // What waits for next time.
    check(
      'the scene they didn’t get to waits for next session',
      (await s.run(
        "[...document.querySelectorAll('.keep-later label')].map(l=>[l.innerText.trim(),l.querySelector('input').checked].join('|')).join()",
      )) === 'Night on the Old Shore|true',
    );
    check(
      'the DM’s own notes are folded until they are wanted',
      await s.run("!document.querySelector('.own-notes').open"),
    );
    await s.run("document.querySelector('.own-notes').scrollIntoView({block:'center'})");
    await shot('03-recap-and-next');
    await byLabel('In the players’ recap: They learned');
    await waitFor('kept from the players', () => night().tell?.cord === false);

    // It fits a small window.
    for (const [width, height] of [
      [900, 760],
      [850, 650],
    ]) {
      await s.resize(width, height);
      const wide = await s.run(
        "[...document.querySelectorAll('.modal, .modal *')].filter(e=>e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).overflowX!=='visible').map(e=>e.className||e.tagName).slice(0,5)",
      );
      check(`it keeps to its width at ${width}×${height}`, !wide.length, JSON.stringify(wide));
      check(
        'with the button that closes the night in sight',
        await s.run(
          "(()=>{const r=document.querySelector('.finish-session').getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight})()",
        ),
      );
      if (width === 900) await shot('04-narrow');
    }
    await s.resize(1420, 940);

    // Closing the night.
    await s.run("document.querySelector('.modal').scrollTop=0");
    check(
      'the button names what comes next',
      (await text('.finish-session')) === 'Close the night and prep Session 2',
    );
    await on('Close the night');
    await waitFor('the finished session', () => session(0).done);
    await waitFor('the next prep', () => has('.last-time-card, .recap-draft'));
    check(
      'the scenes played and the one kept are written down',
      JSON.stringify(night().scenes) === JSON.stringify([dock, tea, port, quill]) &&
        (camp().memory.kept || []).some((k) => k.scene === shore && k.from === first.id),
      JSON.stringify([night().scenes, camp().memory.kept]),
    );
    const prep = await text('.foresight');
    check(
      'the next session’s prep opens with the DM’s recap',
      prep.includes('a girl gave you her name'),
    );
    check(
      'and with what only the DM knows',
      /They’re headed for Night on the Old Shore/i.test(prep) &&
        /You stopped in Scene 4: Quill comes for the quota/i.test(prep) &&
        /New people Osk Example, the ferryman/i.test(prep) &&
        /Your players don’t know They learned: What the knot-cord is for\./i.test(prep) &&
        prep.includes('Who paid for the empty cup?'),
      prep.slice(0, 1500),
    );
    await s.run("document.querySelector('.recap-draft').scrollIntoView({block:'center'})");
    await shot('05-next-prep');

    // Going back to a night that is closed.
    const turnTo = async (i) => {
      await s.run(
        `(()=>{const e=document.querySelector('select[aria-label="Current session"]');e.selectedIndex=${i};e.dispatchEvent(new Event('change',{bubbles:true}))})()`,
      );
      await s.settle(150);
    };
    await turnTo(0);
    await doStep(s, ['nav', 'Session desk']);
    await waitFor('the finished night', () => has('.wrap-session'));
    await press('Review session', 'body');
    await waitFor('its wrap-up', () => has('.wrap-up'));
    check('a closed night is only looked at', (await text('.finish-session')) === 'Open Session 2');
    check('and asks nothing more', !(await has('.night-missed')) && !(await has('.night-maybe')));
    check(
      'with its recap and what was kept as they were left',
      (await recap()) === mine + '\n- Pay the ferryman' &&
        (await s.run("document.querySelector('.keep-later input').checked")),
    );
    await key('Escape');
    await turnTo(1);

    // The next night opens on it, with the kept scene after its own.
    await doStep(s, ['nav', 'Session desk']);
    await waitFor(
      'the next night',
      async () =>
        (await text('.play-screen')).includes(second.title.replace(/'/g, '’')) ||
        (await has('.night-page')),
    );
    check(
      'the next night opens by reading it out',
      (await text('.night-page .say-box')) ===
        'You came ashore at Pellmoor, and a girl gave you her name.',
      await text('.night-page .say-box'),
    );
    check('with what they still owe', (await text('.night-page')).includes('Pay the ferryman'));
    check(
      'on the day the last one ended',
      /^Day 2\b.*evening/.test(day) && (await text('.night-day')) === day,
      day + ' | ' + (await text('.night-day')),
    );
    await shot('06-next-opening');
    const list = await s.run(
      "[...document.querySelectorAll('.scene-item')].map(e=>e.innerText.replace(/\\s+/g,' ').trim())",
    );
    check(
      'the kept scene is there after tonight’s own',
      /Night on the Old Shore/.test(list.at(-1)) && /From last time/.test(list.at(-1)),
      JSON.stringify(list),
    );
    await s.run("[...document.querySelectorAll('.scene-item')].at(-1).click()");
    await s.settle(100);
    check(
      'and opens like any other',
      (await text('.stage-mid h2')) === 'Night on the Old Shore',
      await text('.stage-mid h2'),
    );
    await shot('07-kept-scene');

    // With Claude on, it can tell the night; it is asked only with what the players may know.
    const asked = [];
    let answer;
    s.state.claude = (body) => {
      asked.push(body);
      return new Promise((done) => {
        answer = () => done({ recap: 'Session 2\n\nThe tide went out, and you went with it.' });
      });
    };
    camp().events.push({ ...said('tide', 5, 'They row out with the tide.'), sessionId: second.id });
    s.state.snapshot.sessionId = second.id;
    await s.reopen();
    await doStep(s, ['nav', 'Session desk']);
    await waitFor('the Play screen again', () => has('.play-screen'));
    await menu('End the night');
    await next();
    await waitFor('the wrap-up again', () => has('.wrap-up'));
    check(
      'an unplayed plan is no scene of the night',
      /1 thing written down/.test(await text('.wrap-head > p')),
      await text('.wrap-head > p'),
    );
    await on('Let Claude write it');
    await waitFor('the request', () => answer);
    check(
      'the recap isn’t typed over while it is being written',
      await s.run("document.querySelector('.players-recap textarea').readOnly"),
    );
    answer();
    await waitFor('Claude’s version', () => night(second.id).recap);
    check(
      'Claude can tell it',
      (await recap()) === 'Session 2\n\nThe tide went out, and you went with it.',
    );
    const sentTo = JSON.stringify(asked[0]);
    check(
      'and is told only what the players may know',
      asked[0].mode === 'tale' &&
        sentTo.includes('You row out with the tide') &&
        !/knot-cord|empty cup|wiki|branches|"plan"/i.test(sentTo),
      sentTo.slice(0, 900),
    );
    await press('Undo', '.toast');
    await waitFor('the list’s own again', () => night(second.id).recap === undefined);
    check('and Undo takes it back', /You row out with the tide/i.test(await recap()));
    check('it is never sent by itself', !/tide/.test(s.state.siteHtml));

    // A night begun before Waypoint kept count of scenes: those before where they stopped were played too.
    const [, stopped, unseen] = [...new Set(second.branches.map((b) => b.scene))]
      .filter((x) => /^Scene \d/.test(x))
      .sort();
    await s.run(
      `localStorage.removeItem('waypoint-scene-visits:${second.id}');localStorage.setItem('waypoint-scene:${second.id}',${JSON.stringify(stopped)})`,
    );
    await s.reopen();
    await doStep(s, ['nav', 'Session desk']);
    await waitFor('the Play screen once more', () => has('.play-screen'));
    await menu('End the night');
    await next();
    await waitFor('the wrap-up once more', () => has('.wrap-up'));
    check(
      'scenes passed before Waypoint kept count are played',
      /^2 scenes played/.test(await text('.wrap-head > p')),
      await text('.wrap-head > p'),
    );
    check(
      'and the next one waits for next session',
      await s.run(
        `[...document.querySelectorAll('.keep-later label')].some(l=>l.innerText.replace(/’/g,"'").includes(${JSON.stringify(unseen.replace(/^Scene \d+: /, '').replace(/’/g, "'"))})&&l.querySelector('input').checked)`,
      ),
      await text('.keep-later'),
    );

    check('no console errors', !errors.length, errors.join(' | '));
  } finally {
    s.close();
  }
  console.log(
    fails.length ? `${fails.length} failed: ${fails.join('; ')}` : 'The write-up passed.',
  );
  if (fails.length) process.exitCode = 1;
});
