// Playbook and update-pack checks: run `node .sites-runtime/playbook-tests/test-playbook.mjs [campaign-backup.json]` after build-desktop.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { PackFolders } from '../desktop/packs';
import { validateCampaign, demo, sessionLabel, type Campaign } from '../lib/campaign';
import { exampleCampaign } from '../lib/example-campaign';
import {
  cellCreatures,
  creatureByName,
  pageCreatures,
  playFights,
  sessionEncounters,
  statLine,
} from '../lib/combat';
import { markerKinds, memoryOf, wikiPage } from '../lib/memory';
import {
  doings,
  fightSent,
  learntText,
  scenePages,
  wordsOnly,
  type ScenePage,
} from '../lib/scene-page';
import {
  applyStanding,
  resolveStanding,
  shiftStanding,
  standingLabel,
  standingOf,
  standingText,
} from '../lib/standing';
import { addBeat, removeBeat, setGoal, threadOf, threadStatus, threadsDue } from '../lib/threads';
import { rosterSchema } from '../lib/playbook-schema';
import { bounds, neighborhood, settle, toneOf, webEdges, type Body } from '../lib/relationship-web';
import {
  ASSIST_BODY_LIMIT,
  applyProposal,
  attachmentType,
  canUndo,
  proposalsFor,
  undoProposal,
} from '../lib/assistant';
import { pageName } from '../lib/page-name';
import {
  FOG_LIMIT,
  PIN_LIMIT,
  distanceText,
  fogClear,
  fitted,
  gridTile,
  kindOfPage,
  newMap,
  newPin,
  niceLength,
  pairMapFiles,
  readVtt,
  withVtt,
  pathLength,
  pinKindOf,
  pinName,
  pinsForPage,
  playerMap,
  titleFromFile,
  travelText,
  withFog,
  withPin,
  withoutPin,
  type CampaignMap,
} from '../lib/maps';
import { searchCampaign } from '../lib/campaign-search';
import {
  bestiaryOf,
  homebrewFrom,
  homebrewReference,
  HOMEBREW_BODY,
  HOMEBREW_LIMIT,
  withHomebrew,
  withoutHomebrew,
} from '../lib/homebrew';
import { validRuleReferences, type RuleEntry } from '../lib/rules';
import { applyUpdate, planUpdate, updatePackSchema } from '../lib/update-pack';
import {
  ringsBell,
  tollWeight,
  applyChanges,
  blockers,
  clockAlerts,
  difficulty,
  echoes,
  encounterXP,
  forecast,
  isPossible,
  partyBudget,
  rankPlays,
  resolveEffects,
  ripple,
  scaleOptions,
  searchPlays,
  sessionByRef,
  sessionTag,
  setFlag,
  stateOf,
  undoEntry,
} from '../lib/playbook';
import packJson from '../desktop/data/packs/seventh-bell-v7.json';
import {
  dueAfter,
  entryStatus,
  sendEntry,
  sentEntries,
  siteHtml,
  knownUnsent,
  pageDraft,
  setSiteExtras,
  siteExtras,
  takeDown,
} from '../lib/player-site';
import { rememberSitePath, siteFileName, sitePathFor } from '../lib/site-file';
import { sketchPages } from '../lib/world-sketch';
import { docPages, docSections } from '../lib/doc-import';
import { setupSteps } from '../lib/setup-steps';
import {
  breakDue,
  breakNote,
  bringBacks,
  fightPlan,
  guidePart,
  leastSpotlit,
  minutesLeft,
  pace,
  planParts,
  rowScene,
  ruleUses,
  tableCard,
  timeline,
  withFightLinks,
  withFightRoster,
} from '../lib/session-notes';
import { corePlays, missedPlays } from '../lib/opened-plays';
import {
  firstScene,
  nextScene,
  savedScene,
  saveScene,
  sceneStates,
  sceneVisits,
  takeBackScene,
} from '../lib/scene-now';
import { curler, curly } from '../lib/curly';
import { carryOver, lastWeLeftOff, recapEmpty, recapText } from '../lib/recap';
import { keepable, keptFor, keptLines, setKept } from '../lib/kept-plays';
import {
  inspireParty,
  markSent,
  rewardCommand,
  rewardHints,
  rewardLines,
  rewardRows,
  setReward,
  splitGold,
} from '../lib/rewards';
import {
  beatClock,
  clockMs,
  closeClock,
  loadClock,
  pauseClock,
  saveClock,
  settleClock,
  startClock,
  stopClock,
} from '../lib/session-clock';
import { goingOn, lastAction, leftOpen, notePress, underWay } from '../lib/left-open';
import { changeWorld, jotDown, newStamp, recordPlay, takeBack } from '../lib/record-play';
import { tableSearch } from '../lib/table-search';
import { nearWord, travelling } from '../lib/word-match';
import { influenceDc, intelligenceOf } from '../lib/influence';
import { trackerStatus } from '../lib/trackers';
import { atQuery, backlinks, creatureEncounters, linkOptions, sharedIndex } from '../lib/backlinks';
import { splitMentions } from '../lib/wiki-mentions';
import { bookContents, bookFileName, bookParts } from '../lib/campaign-book';
import {
  dieInHead,
  dieInLabel,
  lootTemplate,
  rollOn,
  rollTable,
  rollText,
  rollTextPlain,
  rowRange,
} from '../lib/roll-tables';
import { campaignTables, tablesInText } from '../lib/campaign-tables';
import { diceLabel, diceSpec, parseDice, randomDie, rollAnnouncement, rollDice } from '../lib/dice';
import {
  NONE,
  OBSERVER,
  creatureStats,
  foundryBundle,
  foundryFileName,
  foundryId,
  foundryParts,
  foundryRulesCreature,
  foundrySummary,
  rulesActorFolder,
} from '../lib/foundry-export';
import { creatureSheet, dnd5eActor } from '../lib/foundry-actor';
import { fightCommand, gameLink, soundFits, soundNamed, syncRefusal } from '../lib/foundry-live';
import { findTallies } from '../components/skill-tally';
import {
  ambienceWords,
  copilotNotes,
  currentSessionOf,
  directorBrief,
  markFromTable,
  revealPage,
  sessionCapture,
  suggestAmbience,
  tickClock,
} from '../lib/foundry-director';
import { foundryMacro } from '../lib/foundry-macro';
import http from 'node:http';
import { mockWorld } from './foundry-stand-in';
import { artFor, tokenName, withArt, type TokenArt } from '../lib/token-art';
import { guessMap, linkSceneMap, sceneMapFor } from '../lib/scene-maps';
import { foundryApplyCore } from '../lib/foundry-apply';
import { bridgeCore, bridgeModuleVersion, syncCommand } from '../lib/foundry-module';
import { FoundryBridge, coreBehind, crc32, type BridgeSaved } from '../desktop/foundry-bridge';
import { foundryLink, moduleFiles } from '../desktop/foundry-link';
import { diffBundle, keyPart, type LiveBundle } from '../lib/foundry-diff';
import { htmlToMarkdown } from '../lib/foundry-html';
import {
  addFoundryEdit,
  addFoundryLog,
  addFoundryPin,
  foundryCharacters,
  foundryDocId,
  foundryOf,
  importFoundryCharacters,
  importFoundryEntries,
  liveBundle,
  liveParts,
  logEntryFrom,
  moveFoundryPin,
  resolveFoundryEdit,
  resolveFoundryPin,
  setFoundry,
} from '../lib/foundry-sync';

const pack = updatePackSchema.parse(packJson);
let failures = 0,
  skipped = 0;
// ONLY="Undo|scene" runs the checks whose names match, while working on them.
const only = process.env.ONLY ? new RegExp(process.env.ONLY, 'i') : null;
const passOver = (name: string) => !!only && !only.test(name) && ++skipped > 0;
const test = (name: string, fn: () => void) => {
  if (passOver(name)) return;
  try {
    fn();
    console.log('ok  ', name);
  } catch (e) {
    failures++;
    console.log('FAIL', name, '\n    ', e instanceof Error ? e.message : e);
  }
};
// Defaults to the v5 campaign in scripts/fixtures; pass a backup or restore-point export to check a live campaign.
const fallback = new URL('../../scripts/fixtures/seventh-bell-v5.waypoint.json', import.meta.url),
  backup = process.argv[2] || (fs.existsSync(fallback) ? fallback : '');
const base: Campaign = backup
  ? (JSON.parse(fs.readFileSync(backup, 'utf8')).campaigns as Campaign[]).find(
      (c) => c.id === 'the-seventh-bell-corvane-v5',
    )!
  : { ...demo, id: 'the-seventh-bell-corvane-v5', name: 'The Seventh Bell' };
const all = new Set(planUpdate(base, pack).map((p) => p.id));
const installed = applyUpdate(base, pack, all);
const pb = memoryOf(installed).playbook!;
// A live campaign may already have revision 7 installed and wiki entries sent; site checks that start from an empty wiki take those down first.
const fresh = !memoryOf(base).playbook,
  bare = sentEntries(installed).reduce((c, e) => takeDown(c, e.id), installed);
const guideHead = '## Running this session (new DM guide)';

test('the bundled pack parses and targets the Seventh Bell', () => {
  assert.equal(pack.id, 'seventh-bell-v7');
  assert.ok(pack.playbook);
});
test('installing produces a valid campaign', () => assert.ok(validateCampaign(installed)));
test('a session title that names its own session is its label', () => {
  assert.equal(sessionLabel('The Mere', 2), 'Session 2 · The Mere');
  assert.equal(sessionLabel('Session 2: The Mere at Night', 2), 'Session 2: The Mere at Night');
  assert.equal(
    sessionLabel('Session 16A: The Lightning Shafts', 16),
    'Session 16A: The Lightning Shafts',
  );
  assert.equal(sessionLabel('Sessions 28 to 30: Aftermath', 32), 'Sessions 28 to 30: Aftermath');
  assert.deepEqual(
    installed.sessions
      .map((x, i) => sessionLabel(x.title, i + 1))
      .filter((l) => /^Session \d+ · Sessions? \d/.test(l)),
    [],
  );
});
test('packs load from files, and a pack in the packs folder replaces the shipped one', () => {
  const user = fs.mkdtempSync(path.join(os.tmpdir(), 'waypoint-packs-'));
  try {
    const folders = new PackFolders(path.resolve('desktop/data/packs'), user);
    assert.deepEqual(
      folders.list().map((p) => [p.id, p.match.campaignIds]),
      [['seventh-bell-v7', ['the-seventh-bell-corvane-v5']]],
    );
    fs.writeFileSync(path.join(user, 'broken.json'), '{"kind":');
    fs.writeFileSync(path.join(user, 'notes.txt'), 'not a pack');
    fs.writeFileSync(
      path.join(user, 'override.json'),
      JSON.stringify({ ...pack, title: 'Revision 8' }),
    );
    fs.writeFileSync(
      path.join(user, 'other.json'),
      JSON.stringify({ ...pack, id: 'other', title: 'Other' }),
    );
    assert.deepEqual(
      folders.list().map((p) => p.title),
      ['Revision 8', 'Other'],
    );
    assert.equal(folders.get('seventh-bell-v7')?.title, 'Revision 8');
    assert.equal(folders.get('missing'), null);
    fs.rmSync(path.join(user, 'override.json'));
    assert.equal(folders.get('seventh-bell-v7')?.title, pack.title);
  } finally {
    fs.rmSync(user, { recursive: true, force: true });
  }
});
if (backup) {
  test('every planned change is ready on the live campaign (no conflicts)', () => {
    const plan = planUpdate(base, pack);
    assert.deepEqual(
      plan.filter((p) => p.status === 'conflict').map((p) => p.label + ': ' + p.detail),
      [],
    );
  });
  test('the IsoForge kits are gone, and the DM’s own text after them stays', () => {
    assert.doesNotMatch(
      JSON.stringify({
        s: installed.sessions.map((s) => s.plan),
        p: memoryOf(installed).pages,
        c: installed.cards,
      }),
      /isoforge/i,
    );
    const c = {
      ...base,
      sessions: base.sessions.map((s, i) =>
        i === 0 ? { ...s, plan: s.plan + '\n\nDM NOTE: Ila likes the fighter.' } : s,
      ),
    };
    const next = applyUpdate(c, pack, new Set(planUpdate(c, pack).map((p) => p.id)));
    assert.ok(next.sessions[0].plan.endsWith('DM NOTE: Ila likes the fighter.'));
    assert.doesNotMatch(next.sessions[0].plan, /IsoForge/);
  });
  test('Session 1 opens at Pellmoor Landing', () =>
    assert.match(installed.sessions[0].plan, /Pellmoor Landing comes into sight/));
  test('replaced wiki text moves to revision history', () => {
    const page = memoryOf(installed).pages.find((p) => p.id === 'sb-462b2b0d93fd03c2')!;
    assert.equal(page.title, 'PELLMOOR LANDING (Port)');
    assert.match(page.history[0].body, /About 300, mostly Ferry-folk/);
  });
  test('existing pages, cards and events are all kept, except what the pack retires', () => {
    const m0 = memoryOf(base),
      m1 = memoryOf(installed),
      gone = new Set([...(pack.remove?.pages || []), ...(pack.remove?.cards || [])]);
    for (const p of m0.pages)
      assert.equal(
        m1.pages.some((x) => x.id === p.id),
        !gone.has(p.id),
        p.title,
      );
    assert.equal(installed.cards.length, base.cards.filter((x) => !gone.has(x.id)).length);
    assert.equal(installed.events.length, base.events.length);
  });
  test('the DM’s own text says Heart, keeps the Tongues spell, and the chronicle keeps its words', () => {
    const words = (c: Campaign) =>
      JSON.stringify({
        p: memoryOf(c).pages.map((pg) => [pg.title, pg.body, pg.aliases]),
        s: c.sessions.map((s) => s.plan),
        k: c.cards,
      });
    if (fresh) assert.match(words(base), /Ossa's Tongue|Tongue/);
    assert.doesNotMatch(
      words(installed).replace(
        /Comprehend Languages or Tongues|Tongues spell|cast Tongues|casts Tongues/g,
        '',
      ),
      /Tongue/,
    );
    const c = {
      ...base,
      events: [
        {
          id: 'e',
          sessionId: base.sessions[0].id,
          text: 'They found the Tongue.',
          style: 'Roleplay' as const,
          enjoyment: 'Neutral' as const,
          date: '',
        },
      ],
    };
    const next = applyUpdate(c, pack, new Set(planUpdate(c, pack).map((p) => p.id)));
    assert.equal(next.events[0].text, 'They found the Tongue.');
  });
  test('unticking the rename leaves the DM’s text alone', () => {
    const ids = new Set(
      planUpdate(base, pack)
        .map((p) => p.id)
        .filter((id) => id !== 'terms'),
    );
    const next = applyUpdate(base, pack, ids);
    assert.match(JSON.stringify(memoryOf(next).pages), /Tongue/);
    assert.ok(validateCampaign(next));
  });
  // A table that installed revision 6 with Waypoint 1.34 and played on: revision 7 must install over it without conflicts and keep what they recorded.
  const v6file = new URL(
    '../../scripts/fixtures/seventh-bell-v6.waypoint-pack.json',
    import.meta.url,
  );
  if (fs.existsSync(v6file))
    test('installs cleanly over revision 6, keeping recorded state, history and the DM’s notes', () => {
      const v6 = updatePackSchema.parse(JSON.parse(fs.readFileSync(v6file, 'utf8')));
      let c = applyUpdate(base, v6, new Set(planUpdate(base, v6).map((p) => p.id)));
      const m = memoryOf(c);
      c = {
        ...c,
        sessions: c.sessions.map((s, i) =>
          i === 0 ? { ...s, plan: s.plan + '\n\nDM NOTE: Ila likes the fighter.' } : s,
        ),
        memory: {
          ...m,
          playbook: applyChanges(m.playbook!, [{ flag: 'quill', from: 'routine', to: 'bribed' }], {
            sessionId: c.sessions[0].id,
            title: 'They bribe Quill',
            playId: 's01-bribe-quill',
          }),
        },
      };
      const plan = planUpdate(c, pack);
      assert.deepEqual(
        plan.filter((p) => p.status === 'conflict').map((p) => p.label + ': ' + p.detail),
        [],
      );
      const next = applyUpdate(c, pack, new Set(plan.map((p) => p.id)));
      const pb7 = memoryOf(next).playbook!;
      assert.equal(pb7.version, '7.36');
      // The cold open carries its Ferry-folk step, and Session 1's plays name each scene once.
      const s1 = next.sessions.find((x) => x.id === 'sb-ce895de5912506a9')!;
      const rescue = s1.branches.find((b) => b.id === 'p727-act1-s01-man-overboard')!;
      assert.deepEqual(rescue.standing, [{ page: 'sb-bb6db9d171c44c8e', add: 1 }]);
      assert.deepEqual(resolveStanding(memoryOf(next).pages, rescue.standing), [
        { page: 'sb-bb6db9d171c44c8e', from: 0, to: 1 },
      ]);
      assert.ok(validateCampaign(next));
      for (const x of next.sessions)
        assert.deepEqual(
          x.branches.filter((b) => / \(optional\)$/.test(b.scene || '')).map((b) => b.id),
          [],
        );
      const kinds = new Map(memoryOf(next).pages.map((p) => [p.id, p.kind]));
      assert.equal(kinds.get('sb-a3f365d1e9b361a9'), 'Faction');
      assert.equal(kinds.get('sb-efcdea29187495d0'), 'Location');
      assert.equal(stateOf(pb7).quill, 'bribed');
      assert.equal(pb7.log.length, 1);
      assert.ok(next.sessions[0].plan.endsWith('DM NOTE: Ila likes the fighter.'));
      assert.ok(validateCampaign(next));
      assert.deepEqual(
        planUpdate(next, pack)
          .filter((p) => p.status === 'ready')
          .map((p) => p.id),
        [],
      );
    });
  test('installing twice changes nothing more', () => {
    const again = applyUpdate(
      installed,
      pack,
      new Set(planUpdate(installed, pack).map((p) => p.id)),
    );
    assert.deepEqual(
      planUpdate(installed, pack)
        .filter((p) => p.status === 'ready')
        .map((p) => p.id),
      [],
    );
    assert.equal(JSON.stringify(again), JSON.stringify(installed));
  });
  test('each Act I plan gets its new-DM guide once, after the plan', () => {
    for (const [i, end] of [
      [0, 'Who was singing?"'],
      [1, 'which opens Session 3.'],
      [2, 'Stormborn included.'],
    ] as const) {
      const plan = installed.sessions[i].plan,
        at = plan.indexOf(guideHead);
      assert.ok(at > plan.indexOf(end), installed.sessions[i].title);
      assert.equal(plan.split(guideHead).length, 2);
    }
  });
  // Revisions 7.9 and 7.13 to 7.15: Sessions 4 to 30 get the full guide, in the Act I format with its table card built in.
  test('Sessions 4 to 30 each get one guide with Bring it back lines, a break, a table card and real play links', () => {
    const plays = new Set(
      [...installed.sessions.flatMap((s) => s.branches), ...pb.anytime].map((p) => p.id),
    );
    const guided = [
      'sb-0408eb3a9ef383eb',
      'sb-879a0d8936c67231',
      'sb-173cd869f38cc637',
      'sb-159e9351d101d536',
      'sb-e6aca23e4a267d72',
      'sb-3b8d18ebd647c28a',
      'sb-578cbd5020d97b1f',
      'sb-0c7fc8fe12e71ad5',
      'sb-8a9134f39dcce6b4',
      'sb-f40bf272eb1b252f',
      'sb-7b8acacf7aaa51b8',
      'sb-897e70317077e42d',
      'sb-65a7d51b78a8d14d',
      'sb-4a1554713c1ac7c1',
      'sb-3b3f7af5135fd7d2',
      'sb-93be53f2a6747fe1',
      'sb-42bb15639f8889ad',
      'sb-f0b728a69d395cb2',
      'sb-ad6ec717a7e06917',
      'sb-abff956ca382268b',
      'sb-5a3ec12d1d59e95c',
      'sb-24c29d78b60ca13f',
      'sb-742e25b3e3af8fbf',
      'sb-007cc9c6ed7fecff',
      'sb-dce15a8ce35d16ab',
      'sb-8272ccffe0002037',
      'sb-2fce596a41a06436',
      'sb-b2b43775bb66b9c5',
      'sb-5c4fc37d597122e9',
    ].map((id) => installed.sessions.find((s) => s.id === id)!);
    // Act IV's roads share a number: 16A to 19A is Brassfall, 16B to 19B Vael Tor. Sessions 28 to 30 share one guide.
    const roads = ['16A', '16B', '17A', '17B', '18A', '18B', '19A', '19B'];
    for (const [i, s] of guided.entries()) {
      assert.equal(s.plan.split(guideHead).length, 2, s.title);
      assert.match(
        s.plan,
        new RegExp(
          '### Opening recap \\(Session ' + (roads[i - 12] ?? (i < 12 ? i + 4 : i)) + '\\)',
        ),
      );
      assert.ok(bringBacks(s.plan).length >= 3, s.title);
      assert.ok(breakNote(s.plan).length > 20, s.title);
      assert.ok(timeline(s.plan).length >= 5, s.title);
      const card = tableCard(s.plan);
      assert.match(card, /^## Table card/);
      assert.ok(card.length < 4000, s.title + ' card is ' + card.length);
      assert.doesNotMatch(card, /\(play:/);
      const links = [...s.plan.matchAll(/\]\(play:([^)\s]+)\)/g)].map((m) => m[1]);
      assert.ok(links.length >= 9, s.title);
      for (const id of links)
        assert.ok(plays.has(id) || plays.has(id.replace(/heart/g, 'tongue')), id);
    }
  });
  // The DM's table: revision 7 installed, wiki entries sent, choices recorded. 7.1 must offer only its new changes and keep all of that.
  // Revision 7.1 is this pack without the play links; 7.0 is it without the guides as well.
  const older = (version: string, keep: (e: { replace: string }) => boolean) => ({
    ...pack,
    sessions: pack.sessions!.map((s) => ({ ...s, edits: s.edits?.filter(keep) })),
    playbook: { ...pack.playbook!, version },
  });
  const v71 = older('7.1', (e) => !e.replace.includes('(play:')),
    v70 = older('7.0', (e) => !e.replace.includes('(play:') && !e.replace.includes(guideHead));
  test('every play link in the guides names a real play, and every If they… option has one; the links install over an installed 7.1', () => {
    const plays = new Set(
      [...installed.sessions.flatMap((s) => s.branches), ...pb.anytime].map((p) => p.id),
    );
    for (const s of installed.sessions.slice(0, 3))
      for (const [, id] of s.plan.matchAll(/\]\(play:([^)\s]+)\)/g))
        assert.ok(plays.has(id) || plays.has(id.replace(/heart/g, 'tongue')), id);
    assert.ok((installed.sessions[0].plan.match(/\(play:/g) || []).length > 20);
    for (const s of installed.sessions.slice(0, 3))
      assert.doesNotMatch(
        s.plan.slice(s.plan.indexOf(guideHead)),
        /^- \*\*…/m,
        s.title + ' has an If they… option with no play',
      );
    const c71 = applyUpdate(base, v71, new Set(planUpdate(base, v71).map((p) => p.id)));
    const plan = planUpdate(c71, pack);
    assert.deepEqual(
      plan.filter((p) => p.status === 'conflict').map((p) => p.label + ': ' + p.detail),
      [],
    );
    const next = applyUpdate(
      c71,
      pack,
      new Set(plan.filter((p) => p.status === 'ready').map((p) => p.id)),
    );
    for (const [i, s] of next.sessions.slice(0, 3).entries()) {
      assert.equal(s.plan.split(guideHead).length, 2);
      assert.equal(s.plan, installed.sessions[i].plan);
    }
  });
  test('the current revision installs over revision 7: the guides and the refresh are ready, sent wiki entries and recorded state stay', () => {
    let c = fresh ? applyUpdate(base, v70, new Set(planUpdate(base, v70).map((p) => p.id))) : base;
    const m = memoryOf(c);
    c = sendEntry(
      {
        ...c,
        memory: {
          ...m,
          playbook: applyChanges(
            m.playbook!,
            [{ flag: 'quill', from: String(stateOf(m.playbook!).quill), to: 'bribed' }],
            { sessionId: c.sessions[0].id, title: 'They bribe Quill', playId: 's01-bribe-quill' },
          ),
        },
      },
      { id: 'pw-test-sent', title: 'Ila Harrow', kind: 'Person', body: 'b' },
      c.sessions[0].id,
    );
    const sent = sentEntries(c).length,
      log = memoryOf(c).playbook!.log.length;
    const plan = planUpdate(c, pack);
    assert.deepEqual(
      plan.filter((p) => p.status === 'conflict').map((p) => p.label + ': ' + p.detail),
      [],
    );
    const ready = plan.filter((p) => p.status === 'ready').map((p) => p.id);
    assert.ok(ready.includes('playbook'));
    for (const s of c.sessions.slice(0, 3))
      assert.ok(
        ready.some((id) => id.startsWith('edit:' + s.id + ':')),
        s.title,
      );
    const next = applyUpdate(c, pack, new Set(ready));
    const pb71 = memoryOf(next).playbook!;
    assert.equal(pb71.version, '7.36');
    assert.equal(stateOf(pb71).quill, 'bribed');
    assert.equal(pb71.log.length, log);
    assert.equal(sentEntries(next).length, sent);
    for (const s of next.sessions.slice(0, 3)) assert.ok(s.plan.includes(guideHead), s.title);
    assert.ok(validateCampaign(next));
    assert.deepEqual(
      planUpdate(next, pack)
        .filter((p) => p.status === 'ready')
        .map((p) => p.id),
      [],
    );
  });
}
if (backup) {
  test('each Act I guide ends with one table card, and the notes bar finds it and the timeline', () => {
    for (const s of installed.sessions.slice(0, 3)) {
      assert.equal(s.plan.split('## Table card').length, 2, s.title);
      assert.ok(s.plan.indexOf('## Table card') > s.plan.indexOf(guideHead));
      const card = tableCard(s.plan);
      assert.match(card, /^## Table card/);
      assert.ok(card.length < 4000, s.title + ' card is ' + card.length);
      assert.doesNotMatch(card, /\(play:/);
    }
    const rows = timeline(installed.sessions[0].plan);
    assert.equal(rows.length, 6);
    assert.match(pace(rows, 30)!.now, /Scene 1/);
    assert.match(pace(rows, 30)!.next, /at 0:50$/);
    assert.ok(pace(rows, 215)!.over);
  });
  // Revision 7.8 and Waypoint 1.44 (docs/actual-play-study.md).
  test('each Act I guide has Bring it back lines and a break, and the notes bar reads them', () => {
    const [s1, s2, s3] = installed.sessions;
    assert.deepEqual(
      [s1, s2, s3].map((s) => bringBacks(s.plan).length),
      [5, 6, 7],
    );
    for (const s of [s1, s2, s3]) {
      for (const b of bringBacks(s.plan)) {
        assert.ok(b.scene && b.line, s.title);
        assert.doesNotMatch(b.line, /\*\*/);
      }
      assert.ok(breakNote(s.plan).length > 20, s.title);
      assert.equal(s.plan.split('**Bring it back.**').length - 1, bringBacks(s.plan).length);
    }
    assert.ok(bringBacks(s1.plan).every((b) => /^Scene \d+:/.test(b.scene)));
    const rows = timeline(s1.plan);
    assert.ok(!breakDue(rows, 30) && breakDue(rows, 100) && !breakDue(rows, 150));
    assert.equal(rowScene('Scenes 4 and 5: the crossing'), 4);
    assert.equal(rowScene('The closing question'), null);
    assert.match(s2.plan, /### Opening recap \(Session 2\)/);
    assert.match(s3.plan, /### Opening recap \(Session 3\)/);
    assert.equal(installed.sessions.filter((s) => /### Epilogue round/.test(s.plan)).length, 1);
    const zero = memoryOf(installed).pages.find((x) => x.id === 'sb-b61bdde01a01cdcf')!;
    assert.match(zero.body, /Silly and serious \(for you, not the players\)/);
  });
  test('session zero is a full guide in the wiki, within the page limit', () => {
    const p = memoryOf(installed).pages.find((x) => x.id === 'sb-b61bdde01a01cdcf')!;
    assert.match(p.body, /### Step 2: Safety and boundaries/);
    assert.match(p.body, /Off-limits/);
    assert.ok(p.body.length <= 12000);
    assert.equal(p.title, '1.4 Session Zero Script');
  });
}
test('Last we left off draws only from the session before, and names what was lost', () => {
  const at = '2026-11-20T21:05:00.000Z',
    c = {
      ...demo,
      events: [
        { id: 'e1', sessionId: 's1', text: 'The ferry burned', date: at },
        { id: 'e2', sessionId: 's0', text: 'Older news', date: at },
      ],
      memory: {
        ...memoryOf(demo),
        markers: [
          { id: 'm1', sessionId: 's1', kind: 'Heavy moment', text: '', created: at },
          {
            id: 'm2',
            sessionId: 's1',
            kind: 'Promise',
            text: 'Ila will find the boy',
            created: at,
          },
          {
            id: 'm3',
            sessionId: 's1',
            kind: 'Important moment',
            text: 'The ferry burned',
            created: at,
          },
        ],
        ledger: [
          {
            id: 'l1',
            character: 'Ila',
            kind: 'Toll',
            weight: 'Heavy',
            what: 'her mother’s name',
            bell: 'Ossa',
            sessionId: 's1',
            date: at,
          },
        ],
        bargains: [
          {
            id: 'b1',
            with: 'The Tidewarden',
            terms: 'one oar-stroke owed',
            status: 'Open',
            sessionId: 's1',
            date: at,
          },
          { id: 'b2', with: 'Mere', terms: 'settled', status: 'Kept', sessionId: 's1', date: at },
        ],
      },
    } as unknown as Campaign;
  const r = lastWeLeftOff(c, 's1');
  assert.deepEqual(r.happened, ['The ferry burned']);
  assert.equal(r.lost[0], 'Ila: her mother’s name (Ossa’s Toll)');
  assert.match(r.lost[1], /^A heavy moment you marked at .+, with no note$/);
  assert.deepEqual(r.owed, ['Ila will find the boy', 'The Tidewarden: one oar-stroke owed']);
  assert.match(recapText(r), /^Last we left off\n- The ferry burned\n\nWhat it cost\n/);
  assert.ok(recapEmpty(lastWeLeftOff(c, 'nothing')));
  const roster = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  assert.deepEqual(leastSpotlit(roster, { a: 2, b: 1 }), [{ id: 'c' }]);
  assert.deepEqual(leastSpotlit(roster, {}), roster);
});
// 1.46: the wrap-up's notes and the Follow up markers carry into the next prep brief, never into the read-aloud recap.
if (backup)
  test('the tracker cards follow the ledger, the bargain log and the Tithe Clock', () => {
    const card = (c: Campaign, id: string) => c.cards.find((k) => k.id === id)!;
    const toll = card(installed, 'sb-628326040ad473fd'),
      deal = card(installed, 'sb-0e8a67a6dabcf49c'),
      tithe = card(installed, 'sb-2d085aa1b2576d17');
    assert.equal(toll.title, 'Toll Tracker');
    assert.ok(!toll.body.includes('No character has paid a Toll'));
    assert.equal(trackerStatus(installed, toll), 'no losses recorded');
    assert.equal(trackerStatus(installed, deal), 'no bargains recorded');
    assert.equal(trackerStatus(installed, tithe), '0 / 12');
    const m = memoryOf(installed),
      played = {
        ...installed,
        memory: {
          ...m,
          ledger: [
            {
              id: 'l1',
              character: 'Wren',
              kind: 'Toll',
              weight: 'Heavy',
              what: 'Her name',
              bell: 'Ossa',
              sessionId: 's',
              date: '',
            },
            {
              id: 'l2',
              character: 'Bram',
              kind: 'Mere',
              weight: '',
              what: 'A song',
              bell: '',
              sessionId: 's',
              date: '',
            },
          ],
          bargains: [
            {
              id: 'b1',
              with: 'Mother Sallow',
              terms: 'A favour',
              status: 'Open',
              sessionId: 's',
              date: '',
            },
          ],
          playbook: { ...m.playbook!, state: { ...m.playbook!.state, tithe_clock: 4 } },
        },
      } as unknown as Campaign;
    assert.equal(trackerStatus(played, toll), '2 losses recorded · 1 Toll');
    assert.equal(trackerStatus(played, deal), '1 bargain · 1 open');
    assert.equal(trackerStatus(played, tithe), '4 / 12');
    // The paper copies stop showing as open threads, and their links open Waypoint's own trackers.
    for (const id of ['sb-1a80bcc5dfb81835', 'sb-7fb85235497d244d', 'sb-bc7e324cd9b20ac1']) {
      const page = memoryOf(installed).pages.find((p) => p.id === id)!;
      assert.equal(page.status, 'Confirmed', page.title);
      assert.ok(/\(go:(memory-ledger|bargains|world-state)\)/.test(page.body), page.title);
      assert.ok(!page.body.includes('Players →'), page.title);
    }
    // A card the DM renamed keeps its name; the rename shows as a conflict instead.
    const renamed = {
      ...base,
      cards: base.cards.map((k) => (k.id === toll.id ? { ...k, title: 'My Tolls' } : k)),
    };
    const plan = planUpdate(renamed, pack);
    assert.equal(plan.find((p) => p.id === 'ktitle:' + toll.id)?.status, 'conflict');
    assert.equal(
      card(applyUpdate(renamed, pack, new Set(plan.map((p) => p.id))), toll.id).title,
      'My Tolls',
    );
    // Installing again changes nothing.
    assert.ok(
      planUpdate(installed, pack)
        .filter((p) => /^(ktitle|kedit|ktrack|pstatus|pquote|paliases):/.test(p.id))
        .every((p) => p.status === 'applied'),
    );
  });
if (backup)
  test('every In Waypoint pointer names a menu that exists, and nothing says the campaign is unplayed', () => {
    const m = memoryOf(installed),
      texts = [
        ...m.pages.map((p) => [p.title, p.body, p.quote || '']),
        ...installed.sessions.map((s) => [s.title, s.plan]),
        ...installed.cards.map((k) => [k.title, k.body]),
        [JSON.stringify(m.playbook)],
      ].flat();
    for (const stale of [
      'Party & ledger',
      'Player handouts → Player site',
      'Foresight → World state',
      "party's compass",
      'unplayed campaign',
      'not yet entered.',
      'recorded yet',
    ])
      assert.ok(!texts.some((t) => t.includes(stale)), stale);
    const s1 = installed.sessions.find((s) => s.plan.includes('accept the three days'))!;
    assert.ok(s1.plan.includes('Record the bargain in the [Bargain log](go:bargains)'));
    const zero = m.pages.find((p) => p.id === 'sb-b61bdde01a01cdcf')!;
    assert.ok(
      zero.body.includes('**Campaign → Party & preferences → Roster:** press **Add character**'),
    );
    assert.ok(zero.body.includes('**Party & preferences → What your table enjoys**'));
    assert.ok(zero.body.includes('**Players → Player site → Send all**'));
  });
test('the carry-over keeps the DM notes and follow-ups out of the recap', () => {
  const at = '2026-11-20T21:05:00.000Z',
    c = {
      ...demo,
      events: [],
      sessions: [
        {
          ...demo.sessions[0],
          id: 's1',
          debrief: {
            remember: 'The duel landed',
            openQuestions: '',
            nextFocus: 'Give Ila a scene',
          },
        },
      ],
      memory: {
        ...memoryOf(demo),
        markers: [
          {
            id: 'f1',
            sessionId: 's1',
            kind: 'Follow up',
            text: 'Who paid the ferryman?',
            created: at,
          },
          { id: 'f2', sessionId: 's1', kind: 'Follow up', text: '', created: at },
          { id: 'f3', sessionId: 's2', kind: 'Follow up', text: 'Later', created: at },
        ],
      },
    } as unknown as Campaign;
  const k = carryOver(c, 's1');
  assert.deepEqual(k.notes, [
    ['What worked', 'The duel landed'],
    ['Next time', 'Give Ila a scene'],
  ]);
  assert.equal(k.followUps[0], 'Who paid the ferryman?');
  assert.match(k.followUps[1], /^A follow-up you marked at .+, with no note$/);
  assert.equal(k.followUps.length, 2);
  assert.ok(recapEmpty(lastWeLeftOff(c, 's1')));
});
// Revision 7.5: Tolls are warned (kind and weight), never stated exactly, and they escalate with every bell rung.
test('the Toll weight rises with the bells rung', () => {
  assert.deepEqual(tollWeight(pb), { rung: 0, weight: 'Heavy' });
  const two = ['ossa', 'vaer'].reduce((p, b) => setFlag(p, 'bell_' + b, 'rung', 'x'), pb);
  assert.equal(tollWeight(two).weight, 'Grievous');
  const four = ['calla', 'hieme'].reduce((p, b) => setFlag(p, 'bell_' + b, 'rung', 'x'), two);
  assert.equal(tollWeight(four).weight, 'Ruinous');
  assert.ok(ringsBell(installed.sessions[2].branches.find((b) => b.id === 's03-ring-ossa')!));
});
test('no play, brief or ending prices a Toll exactly or for a day', () => {
  const text = JSON.stringify({
    p: [
      ...installed.sessions.flatMap((s) => s.branches.filter((b) => b.origin === 'playbook')),
      ...pb.anytime,
    ],
    b: pb.briefs,
    e: pb.endings,
    w: pb.playerWiki,
  });
  for (const bad of [
    /state the Toll/i,
    /Toll[^"]{0,40}for (one|a) day/i,
    /Sense for one day/,
    /Fear for one day/,
    /tells you the price/i,
    /hear the price first/i,
  ])
    assert.doesNotMatch(text, bad);
});
if (backup)
  test('the Toll rules page, the Ring Table and the Act I guides warn rather than price', () => {
    const pages = memoryOf(installed).pages,
      page = (id: string) => pages.find((p) => p.id === id)!.body;
    assert.match(page('sb-579437dc048229b6'), /### The weight rises with every bell/);
    assert.match(page('sb-a23a83e518a41ee8'), /every morning for a year/);
    assert.doesNotMatch(page('sb-a23a83e518a41ee8'), /for one day/);
    for (const s of installed.sessions.slice(1, 3))
      assert.match(s.plan, /Ossa will take a memory of the dead from you, and it will be heavy/);
    assert.doesNotMatch(
      installed.sessions[2].plan,
      /The player chooses which memory; you never do/,
    );
  });
if (backup)
  test('every Act I play names a scene of its guide, so Possibilities can group them', () => {
    for (const s of installed.sessions.slice(0, 3))
      for (const b of s.branches.filter((b) => b.origin === 'playbook')) {
        assert.ok(b.scene, b.id + ' has no scene');
        assert.ok(s.plan.includes('### ' + b.scene), b.id + ': no heading ' + b.scene);
      }
  });
test('a refreshed playbook keeps recorded world state', () => {
  const played = applyChanges(pb, [{ flag: 't_ossa', from: 'ila', to: 'court' }], {
    sessionId: 'x',
    title: 'test',
  });
  const c = { ...installed, memory: { ...memoryOf(installed), playbook: played } };
  const refreshed = { ...pack, playbook: { ...pack.playbook!, version: '6.1' } };
  const next = applyUpdate(c, refreshed, new Set(['playbook']));
  assert.equal(stateOf(memoryOf(next).playbook!).t_ossa, 'court');
  assert.equal(memoryOf(next).playbook!.log.length, 1);
});
test('state starts at the campaign opening', () => {
  const s = stateOf(pb);
  assert.equal(s.t_ossa, 'ila');
  assert.equal(s.bell_ossa, 'unrung');
  assert.equal(s.tithe_clock, 0);
});
test('conditions hide plays that are no longer possible', () => {
  const play = installed.sessions[0].branches.find((b) => b.id === 's01-hand-to-quill')!;
  assert.ok(isPossible(pb, play));
  const moved = applyChanges(pb, [{ flag: 't_ossa', from: 'ila', to: 'court' }], {
    sessionId: 'x',
    title: 't',
  });
  assert.ok(!isPossible(moved, play));
  assert.match(blockers(moved, play.when).join(), /Ossa.s Heart is Maudrin/);
});
test('effects resolve against the current state and clocks clamp', () => {
  const play = installed.sessions[0].branches.find((b) => b.id === 's01-attack-quill')!;
  const ch = resolveEffects(pb, play.effects);
  assert.ok(ch.some((c) => c.flag === 'clock_court' && c.to === 1));
  const full = setFlag(pb, 'clock_court', 18, 'x');
  assert.ok(!resolveEffects(full, play.effects).some((c) => c.flag === 'clock_court'));
});
test('undo restores a flag unless it changed again', () => {
  const a = applyChanges(pb, [{ flag: 'quill', from: 'routine', to: 'bribed' }], {
    sessionId: 'x',
    title: 'bribe',
  });
  const b = setFlag(a, 'quill', 'ally', 'x');
  const u = undoEntry(b, a.log[0].id);
  assert.equal(stateOf(u.pb).quill, 'ally');
  assert.deepEqual(u.kept, ['Hushman Tobias Quill']);
  const u2 = undoEntry(a, a.log[0].id);
  assert.equal(stateOf(u2.pb).quill, 'routine');
});
test('a ripple reports plays that close later', () => {
  const r = ripple(installed, pb, [{ flag: 't_ossa', to: 'venn' }], 1);
  assert.ok(r.closed.some((d) => d.play.id === 's03-return-tongue'));
  assert.ok(r.opened.some((d) => d.play.id === 's03-recover-from-venn'));
});
test('the forecast tracks the Concord', () => {
  const f = forecast(pb).find((x) => x.ending.id === 'concord')!;
  assert.equal(f.open, false);
  assert.ok(f.reqs[0].routes.length > 0);
  const rung = ['vaer', 'ossa', 'calla', 'hieme', 'thrane', 'mirel'].reduce(
    (p, b) => setFlag(p, 'bell_' + b, 'rung', 'x'),
    setFlag(pb, 'key', 'party', 'x'),
  );
  assert.equal(forecast(rung).find((x) => x.ending.id === 'concord')!.open, false);
  const there = setFlag(rung, 'shrine', 'reached', 'x');
  assert.equal(forecast(there).find((x) => x.ending.id === 'concord')!.open, true);
  assert.equal(
    forecast(setFlag(there, 'ysh', 'concord', 'x')).find((x) => x.ending.id === 'concord')!.reached,
    true,
  );
});
test('no ending is open at the campaign opening, and the Empty Choir waits for the table’s choice', () => {
  assert.deepEqual(
    forecast(pb)
      .filter((f) => f.open || f.reached)
      .map((f) => f.ending.id),
    [],
  );
  const late = setFlag(setFlag(pb, 'shrine', 'reached', 'x'), 'key', 'maudrin', 'x');
  assert.ok(!forecast(late).find((f) => f.ending.id === 'empty-choir')!.open);
  assert.ok(
    forecast(setFlag(late, 'resistance', 'ended', 'x')).find((f) => f.ending.id === 'empty-choir')!
      .open,
  );
});
test('every ending can be reached by some play', () => {
  const plays = [...installed.sessions.flatMap((s) => s.branches), ...pb.anytime];
  for (const e of pb.endings)
    for (const c of e.reached || [])
      assert.ok(
        plays.some((p) =>
          p.effects?.some((x) => x.flag === c.flag && (!c.in || c.in.includes(String(x.set)))),
        ),
        e.id + ' needs a play that sets ' + c.flag,
      );
});
test('every Tongue, Key and bell state a play can set can be left again by a play', () => {
  const plays = [...installed.sessions.flatMap((s) => s.branches), ...pb.anytime];
  const ids = ['t_ossa', 't_vaer', 't_calla', 't_hieme', 't_thrane', 't_mirel', 'key'];
  const terminal = ['bell', 'sealed', 'spent'];
  for (const id of ids) {
    const set = new Set(
      plays.flatMap((p) =>
        (p.effects || []).filter((e) => e.flag === id).map((e) => String(e.set)),
      ),
    );
    for (const v of set)
      if (!terminal.includes(v) && v !== 'party')
        assert.ok(
          plays.some(
            (p) =>
              p.when?.some((c) => c.flag === id && c.in?.includes(v)) &&
              p.effects?.some((e) => (e.flag === id && e.set !== v) || e.flag.startsWith('bell_')),
          ),
          id + '=' + v + ' is a dead end',
        );
  }
});
test('clock alerts fire one tick before a threshold', () => {
  const near = setFlag(pb, 'tithe_clock', 5, 'x');
  assert.ok(clockAlerts(near).some((a) => a.flag.id === 'tithe_clock' && a.state === 'next'));
});
test('likely plays rank ahead of wildcards', () => {
  const ranked = rankPlays(installed, pb, installed.sessions[0].branches);
  assert.ok(ranked[0].play.likelihood === 'Likely');
});
test('Influence DCs follow the 2024 rule and read both stat block formats', () => {
  assert.equal(intelligenceOf('Ability scores\nSTR 15 (+2) · DEX 12 (+1) · INT 18 (+4)'), 18);
  assert.equal(
    intelligenceOf(
      '| STR | DEX | CON | INT | WIS | CHA |\n|---|---|---|---|---|---|\n| 10 (+0) | 14 (+2) | 12 (+1) | 7 (-2) | 11 (+0) | 9 (-1) |',
    ),
    7,
  );
  assert.equal(intelligenceOf('A plain note with no scores.'), undefined);
  assert.equal(influenceDc(7), 15);
  assert.equal(influenceDc(18), 18);
  const tabled = pb.statblocks.filter((b) => /\|\s*INT\s*\|/.test(b.body));
  assert.ok(tabled.length > 0);
  for (const b of tabled) assert.ok(intelligenceOf(b.body) !== undefined, b.name);
});
test('search finds a play from the words a player uses', () => {
  assert.equal(
    searchPlays('bribe the hushman', installed.sessions[0].branches)[0]?.id,
    's01-bribe-quill',
  );
  assert.ok(
    searchPlays('detect magic', installed.sessions[0].branches).some(
      (p) => p.id === 's01-detect-magic-tongue',
    ),
  );
});
test('2024 encounter budgets and difficulty', () => {
  assert.deepEqual(partyBudget([1, 1, 1, 1]), [200, 300, 400]);
  assert.deepEqual(partyBudget([5, 5, 5, 5]), [2000, 3000, 4400]);
  const enc = pb.encounters.find((e) => e.id === 'enc-s01-quill-patrol')!;
  assert.equal(encounterXP(enc), 500);
  assert.equal(difficulty(500, [3, 3, 3, 3]).band, 'Low');
  assert.equal(difficulty(200, [1, 1, 1, 1]).band, 'Low');
  assert.equal(difficulty(900, [1, 1, 1, 1]).band, 'Beyond High');
});
test('every brief, encounter and stat block reference resolves', () => {
  const enc = new Set(pb.encounters.map((e) => e.id)),
    blocks = new Set(pb.statblocks.map((s) => s.id));
  for (const b of pb.briefs) for (const id of b.encounters) assert.ok(enc.has(id), id);
  for (const e of pb.encounters)
    for (const c of e.creatures) if (c.statblock) assert.ok(blocks.has(c.statblock), c.statblock);
});
test('every condition and effect names a real flag and option', () => {
  const flags = new Map(pb.flags.map((f) => [f.id, f]));
  const plays = [...installed.sessions.flatMap((s) => s.branches), ...pb.anytime];
  for (const p of plays) {
    for (const c of p.when || []) {
      const f = flags.get(c.flag);
      assert.ok(f, p.id + ' ' + c.flag);
      for (const o of [...(c.in || []), ...(c.not || [])])
        assert.ok(
          f!.options?.some((x) => x.id === o),
          p.id + ' ' + c.flag + '=' + o,
        );
    }
    for (const e of p.effects || []) {
      const f = flags.get(e.flag);
      assert.ok(f, p.id + ' ' + e.flag);
      if (e.set)
        assert.ok(
          f!.options?.some((x) => x.id === e.set),
          p.id + ' ' + e.flag + '=' + e.set,
        );
    }
  }
});
test('AI-prepared paths never replace playbook plays', () => {
  const s = installed.sessions[0];
  const kept = s.branches.filter((b) => b.origin === 'playbook');
  assert.ok(kept.length > 5);
});
if (backup) {
  test('sessions go by their book numbers, and references find them', () => {
    assert.equal(sessionTag(installed, installed.sessions[16].id), 'S16B');
    assert.equal(sessionTag(installed, installed.sessions[26].id), 'S23');
    assert.equal(sessionByRef(installed, 'S23'), 26);
    assert.equal(sessionByRef(installed, 'S16'), 15);
    assert.equal(sessionByRef(installed, 'S29'), 31);
    assert.equal(sessionByRef(installed, 'S99'), -1);
  });
  test('a recorded choice comes back in the sessions its notes name', () => {
    const s1 = installed.sessions[0],
      play = s1.branches.find((b) => /S3:/.test(b.later || ''))!;
    const c = {
      ...installed,
      events: [
        {
          id: 'e1',
          sessionId: s1.id,
          text: 'x',
          style: play.style,
          enjoyment: 'Neutral' as const,
          date: '',
          branchId: play.id,
        },
      ],
    };
    const e = echoes(c, pb);
    assert.ok(
      e.some(
        (x) =>
          x.sessionId === installed.sessions[2].id && x.play.id === play.id && !/^S3:/.test(x.text),
      ),
    );
    assert.ok(e.every((x) => c.sessions.findIndex((s) => s.id === x.sessionId) > 0));
  });
  test('world changes applied from a play also count, until undone', () => {
    const s1 = installed.sessions[0],
      play = s1.branches.find((b) => b.effects?.length && /S\d/.test(b.later || ''))!;
    const changes = resolveEffects(pb, play.effects);
    const applied = applyChanges(pb, changes, {
      sessionId: s1.id,
      title: play.title,
      playId: play.id,
    });
    assert.equal(applied.log[0].playId, play.id);
    assert.ok(echoes(installed, applied).some((x) => x.play.id === play.id));
    assert.ok(
      !echoes(installed, undoEntry(applied, applied.log[0].id).pb).some(
        (x) => x.play.id === play.id,
      ),
    );
  });
  test('a play opened by earlier choices rises and says why', () => {
    const s3 = installed.sessions[2];
    const gated = s3.branches.find(
      (b) => b.when?.length === 1 && b.when[0].flag === 't_ossa' && b.when[0].in?.includes('venn'),
    )!;
    const moved = setFlag(pb, 't_ossa', 'venn', 'x');
    const r = rankPlays(installed, moved, s3.branches).find((x) => x.play.id === gated.id)!;
    assert.ok(r.possible);
    assert.match(r.reasons.join(), /^Because Ossa.s Heart is/);
  });
}
test('a pack gives a page other names, and leaves names the DM changed alone', () => {
  const page = memoryOf(installed).pages[0],
    p2 = updatePackSchema.parse({
      ...packJson,
      pages: [],
      cardEdits: [],
      sessions: [],
      cards: [],
      pageEdits: [{ id: page.id, edits: [], aliases: { from: page.aliases, to: 'Another Name' } }],
    }),
    named = (c: Campaign) => memoryOf(c).pages.find((p) => p.id === page.id)!.aliases,
    ids = (c: Campaign) => new Set(planUpdate(c, p2).map((p) => p.id));
  assert.equal(
    planUpdate(installed, p2).find((p) => p.id === 'paliases:' + page.id)?.status,
    'ready',
  );
  const done = applyUpdate(installed, p2, ids(installed));
  assert.equal(named(done), 'Another Name');
  assert.equal(planUpdate(done, p2).find((p) => p.id === 'paliases:' + page.id)?.status, 'applied');
  const mine = {
    ...installed,
    memory: {
      ...memoryOf(installed),
      pages: memoryOf(installed).pages.map((p) =>
        p.id === page.id ? { ...p, aliases: 'Mine' } : p,
      ),
    },
  } as Campaign;
  assert.equal(
    planUpdate(mine, p2).find((p) => p.id === 'paliases:' + page.id)?.status,
    'conflict',
  );
  assert.equal(named(applyUpdate(mine, p2, ids(mine))), 'Mine');
});
test('a pack edit can build on its own earlier edit, and reinstalling changes nothing', () => {
  const s = installed.sessions[0],
    tail = s.plan.slice(-40);
  const p2 = {
    ...pack,
    terms: undefined,
    playbook: undefined,
    pages: [],
    pageEdits: [],
    cardEdits: [],
    cards: [],
    campaign: undefined,
    planner: undefined,
    sessions: [
      {
        id: s.id,
        edits: [
          { find: tail, replace: tail + '\n\nFIRST EDIT' },
          { find: 'FIRST EDIT', replace: 'FIRST EDIT, THEN SECOND' },
        ],
      },
    ],
  };
  const plan = planUpdate(installed, p2);
  assert.deepEqual(
    plan.map((x) => x.status),
    ['ready', 'ready'],
  );
  const once = applyUpdate(installed, p2, new Set(plan.map((x) => x.id)));
  assert.ok(once.sessions[0].plan.endsWith('FIRST EDIT, THEN SECOND'));
  assert.deepEqual(
    planUpdate(once, p2).map((x) => x.status),
    ['applied', 'applied'],
  );
});
test('a refreshed playbook drops recorded values its flags no longer offer', () => {
  const c = {
    ...installed,
    memory: {
      ...memoryOf(installed),
      playbook: { ...pb, state: { ...pb.state, t_ossa: 'nowhere', tithe_clock: 99 } },
    },
  };
  const next = applyUpdate(
    c,
    { ...pack, playbook: { ...pack.playbook!, version: 'x' } },
    new Set(['playbook']),
  );
  const s = stateOf(memoryOf(next).playbook!);
  assert.equal(s.t_ossa, 'ila');
  assert.equal(s.tithe_clock, 12);
});
test('the player site starts with the handouts and map, and the wiki unlocks as you discover', () => {
  const html = siteHtml(bare, new Date('2026-11-01'));
  for (const id of ['start-here', 'the-seventh-bell', 'the-ringing-land', 'map', 'wiki'])
    assert.match(html, new RegExp('<section id="' + id + '"'));
  assert.match(html, /Unlocks as you discover/);
  assert.match(html, /src="data:image\/webp;base64,/);
  assert.doesNotMatch(html.replace(/Tongues spell|Comprehend Languages or Tongues/g, ''), /Tongue/);
  assert.doesNotMatch(html, /IMG:corvane-map|MAPSRC|<!--SET-->/);
});
test('Send to wiki publishes exactly the text sent, escaped, and Take down removes it', () => {
  const c = sendEntry(
    bare,
    {
      id: 'pw-test',
      title: 'Ila <Harrow>',
      kind: 'Person',
      body: 'A **fourteen**-year-old.\n\n- hears the hum\n- <script>x</script>',
    },
    installed.sessions[0].id,
  );
  const html = siteHtml(c);
  assert.match(html, /<article class="wiki-entry" id="pw-test"><h3>Ila &lt;Harrow&gt;<\/h3>/);
  assert.match(html, /<strong>fourteen<\/strong>/);
  assert.match(html, /<li>&lt;script&gt;x&lt;\/script&gt;<\/li>/);
  assert.doesNotMatch(html, /Unlocks as you discover\.<\/strong>/);
  assert.equal(sentEntries(takeDown(c, 'pw-test')).length, 0);
  assert.ok(validateCampaign(c));
});
test('a campaign without a pack still publishes a player site from the wiki pages the party knows', () => {
  const html = siteHtml(exampleCampaign, new Date('2026-11-01'));
  assert.match(html, /<title>The Hollow Crown<\/title>/);
  assert.match(html, /<section id="home">/);
  assert.match(html, /<section id="wiki">/);
  assert.match(html, /:root\{--bg:/);
  const offered = knownUnsent(exampleCampaign).map((p) => p.id);
  assert.ok(offered.includes('ex-briar-glen') && offered.includes('ex-mara'));
  // DM-only pages and planned reveals are never offered.
  for (const id of ['ex-voss', 'ex-tower', 'ex-oathkeeper']) assert.ok(!offered.includes(id), id);
  const glen = memoryOf(exampleCampaign).pages.find((p) => p.id === 'ex-briar-glen')!;
  const sent = sendEntry(exampleCampaign, pageDraft(glen), 'session-demo');
  assert.ok(!knownUnsent(sent).some((p) => p.id === 'ex-briar-glen'));
  assert.match(
    siteHtml(sent),
    /<article class="wiki-entry" id="dm-ex-briar-glen"><h3>Briar Glen<\/h3><p class="wiki-kind">Place<\/p>/,
  );
  assert.ok(validateCampaign(sent));
});
test('the example campaign has a combat to show: fight notes and two pinned homebrew creatures', () => {
  assert.ok(validateCampaign(exampleCampaign));
  const session = exampleCampaign.sessions[0],
    fights = fightPlan(session.plan);
  assert.match(fights, /Tower Warden/);
  assert.match(fights, /Grave Rats/);
  assert.match(fights, /Round 1/);
  const names = bestiaryOf(memoryOf(exampleCampaign))!.statblocks.map((b) => b.name);
  assert.deepEqual(names, ['Tower Warden', 'Grave Rats']);
  assert.deepEqual(
    session.ruleReferences?.map((r) => [r.id, r.kind, r.source]),
    [
      ['hb-ex-tower-warden', 'Creature', 'Homebrew'],
      ['hb-ex-grave-rats', 'Creature', 'Homebrew'],
    ],
  );
  // The session still reads as one guide, with the fights at the end.
  assert.ok(session.plan.startsWith(demo.sessions[0].plan));
});
test('wiki terms get a hover definition once, never in their own entry, linking only to public entries', () => {
  const c = sendEntry(
    sendEntry(
      bare,
      {
        id: 'pw-test',
        title: 'Test',
        kind: 'Lore',
        body: 'Ask a Reckoner. The Reckoner knows the Tithe.',
      },
      's',
    ),
    { id: 'pw-memory-money', title: 'Memory Money', kind: 'Lore', body: 'A Reckoner draws it.' },
    's',
  );
  const html = siteHtml(c);
  const art = (id: string) =>
    html.slice(
      html.indexOf('id="' + id + '"'),
      html.indexOf('</article>', html.indexOf('id="' + id + '"')),
    );
  assert.equal((art('pw-test').match(/class="term"/g) || []).length, 2);
  assert.match(
    art('pw-test'),
    /Reckoner<span class="tip" role="tooltip">[^<]*<a href="#pw-memory-money">More about Reckoner<\/a>/,
  );
  assert.doesNotMatch(art('pw-test'), /More about Tithe/);
  assert.doesNotMatch(art('pw-memory-money'), /class="term"[^>]*>Reckoner/);
});
test('prepared entries wait for their session and their world state', () => {
  const e = {
    id: 'pw-x',
    title: 'X',
    kind: 'Event' as const,
    body: 'b',
    revealAt: installed.sessions[2].id,
    when: [{ flag: 'bell_ossa', in: ['rung'] }],
  };
  const c = {
    ...installed,
    memory: { ...memoryOf(installed), playbook: { ...pb, playerWiki: [e] } },
  };
  assert.equal(entryStatus(c, e, 0), 'later');
  assert.equal(
    entryStatus(c, e, 2),
    'later',
    'an entry for a session is not due while that session is still being played',
  );
  assert.equal(entryStatus(c, e, 3), 'waiting');
  const rung = {
    ...c,
    memory: { ...memoryOf(c), playbook: setFlag(memoryOf(c).playbook!, 'bell_ossa', 'rung', 'x') },
  };
  assert.equal(entryStatus(rung, e, 3), 'due');
  const done = {
    ...rung,
    sessions: rung.sessions.map((s, i) => (i === 2 ? { ...s, done: true } : s)),
  };
  assert.equal(entryStatus(done, e, 2), 'due');
  assert.deepEqual(
    dueAfter(rung, installed.sessions[2].id).map((x) => x.id),
    ['pw-x'],
  );
  assert.equal(entryStatus(sendEntry(rung, e, 's'), e, 2), 'sent');
});
test('encounters suggest how to retune for the party', () => {
  const enc = pb.encounters.find((e) => e.id === 'enc-s01-quill-patrol')!;
  const o = scaleOptions(enc, [3, 3, 3, 3]);
  assert.deepEqual(
    o.map((x) => x.band + x.delta + x.name),
    ['Moderate4Hushman', 'High11Hushman'],
  );
  assert.deepEqual(scaleOptions(enc, []), []);
});
test('the notes fold the short plan, name the scenes a rule is for, and list the fight stat blocks', () => {
  for (const s of installed.sessions.filter((x) => /^## Running this session/m.test(x.plan))) {
    const { guide, book } = planParts(s.plan);
    assert.equal((book + guide).replace(/\s+/g, ''), s.plan.replace(/\s+/g, ''), s.title);
    // The links added to the rules list point at headings the guide has.
    const used = ruleUses(guide);
    const slugs = new Set(
      [...guide.matchAll(/^#{2,3} (.+)$/gm)].map((m) =>
        m[1]
          .toLowerCase()
          .trim()
          .replace(/[^\p{L}\p{N}\s_-]/gu, '')
          .replace(/\s+/g, '-'),
      ),
    );
    for (const line of used.split('\n').filter((l) => l.includes('*Tonight:*')))
      for (const m of line.split('*Tonight:*')[1].matchAll(/\]\(#([^)]+)\)/g))
        assert(slugs.has(m[1]), s.title + ': no heading ' + m[1]);
    assert.equal(used.replace(/ \*Tonight:\* .+$/gm, ''), guide, s.title + ': only links added');
  }
  const one = installed.sessions.find((x) => /^Session 1:/.test(x.title))!.plan;
  assert(planParts(one).book.length > 100);
  assert.match(ruleUses(planParts(one).guide), /\*Tonight:\* \[Scene \d\]\(#scene-/);
  assert.deepEqual(planParts('# Just a plan'), { guide: '# Just a plan', book: '' });
  assert.match(fightPlan(one), /Round 1/);
  assert.equal(fightPlan('# Just a plan'), '');
  const roster = withFightRoster(planParts(one).guide, ['Hushman', 'Hushman Sergeant']);
  assert.match(
    roster,
    /^### Running the fights[^\n]*\n\n?\*\*Stat blocks for tonight's fights:\*\* Hushman · Hushman Sergeant\./m,
  );
  assert.equal(withFightRoster('text', []), 'text');
});
test("a stat line in an NPC's entry opens that creature", () => {
  const first = (body: string) => statLine(body, pb)[0];
  assert.equal(first('**2024 stat block:** Druid (CR 2), with reed-healing.')?.name, 'Druid');
  assert.equal(first('**2024 stat block:** Druid (CR 2), with reed-healing.')?.cr, '2');
  assert.equal(first('**Stat-lite:** Use Scholar (CR 1) for talk.')?.name, 'Scholar');
  assert.equal(statLine('No numbers here.', pb).length, 0);
  const hushman = creatureByName('hushman', pb);
  assert(hushman.statblock, 'a campaign stat block is found whatever its capitals');
  assert.equal(creatureByName('Commoner (for talk)', pb).name, 'Commoner');
});
test('a stat block cell opens the campaign block it means, by a short name or an epithet', () => {
  const named = (name: string) => creatureByName(name, pb).name;
  assert.equal(named('Court Agent'), 'Court Agent (Isolde Drave, Tristan Vesk)');
  assert.equal(named('Keeper of the Seventh'), 'Maudrin Vesk, Keeper of the Seventh');
  assert.equal(named('Ondra Sallow'), 'Ondra Sallow, the Cantor');
  assert.equal(named('Captain Rook'), 'Captain Dessa Rook');
  // Two blocks fit "Maudrin Vesk" (the Chancellor and the Keeper), so it opens neither; one word never matches loosely.
  assert.equal(creatureByName('Maudrin Vesk', pb).statblock, undefined);
  assert.equal(creatureByName('Mage', pb).statblock, undefined);
  const names = (cell: string) => cellCreatures(cell).flatMap((c) => (c.name ? [c.name] : []));
  assert.deepEqual(names('Hush Cultist (Wat); no stats (Pip)'), ['Hush Cultist']);
  assert.deepEqual(names('Noble, two Toughs'), ['Noble', 'Tough']);
  assert.deepEqual(names('None'), []);
  assert.deepEqual(names('No stats tonight'), []);
});
if (backup)
  test('every stat block cell in the session plans opens a stat block', () => {
    const srd = JSON.parse(fs.readFileSync(path.resolve('desktop/data/srd-5etools.json'), 'utf8')),
      plain = (t: string) =>
        t
          .toLowerCase()
          .replace(/[^\p{L}\p{N}]+/gu, ' ')
          .trim(),
      library = new Set((srd.monster as { name: string }[]).map((m) => plain(m.name))),
      cells = (row: string) =>
        row
          .replace(/^\s*\||\|\s*$/g, '')
          .split('|')
          .map((c) => c.trim()),
      missing: string[] = [];
    for (const s of installed.sessions) {
      const lines = s.plan.split('\n');
      lines.forEach((line, i) => {
        if (!/^\|/.test(line) || !/^\|[\s:|-]+$/.test(lines[i + 1] || '')) return;
        const at = cells(line).findIndex((h) => /^stat block/i.test(h.replace(/\*/g, '')));
        if (at < 0) return;
        for (let j = i + 2; /^\|/.test(lines[j] || ''); j++) {
          const cell = (cells(lines[j])[at] || '')
            .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
            .replace(/[*_]/g, '');
          for (const { name } of cellCreatures(cell))
            if (name && !creatureByName(name, pb).statblock && !library.has(plain(name)))
              missing.push(s.title.slice(0, 12) + ': ' + name);
        }
      });
    }
    assert.deepEqual(missing, []);
  });
test('book headings read as names on screen, and section numbers stay', () => {
  const name = (title: string, kind = 'NPC') => pageName({ title, kind } as never);
  assert.equal(name('19. HUSHMAN TOBIAS QUILL'), 'Hushman Tobias Quill');
  assert.equal(name('THE QUIET COURT', 'Faction'), 'The Quiet Court');
  assert.equal(name('PELLMOOR (Village)', 'Location'), 'Pellmoor (Village)');
  assert.equal(name('1.4 Session Zero Script', 'Lore'), '1.4 Session Zero Script');
  assert.equal(name('Mother Sallow'), 'Mother Sallow');
});
test('search finds a page by another name without putting that name in its title', () => {
  const page = memoryOf(installed).pages[0],
    known = {
      ...installed,
      memory: {
        ...memoryOf(installed),
        pages: [{ ...page, title: 'Tobias Quill', aliases: 'the Zorvane clerk', body: '' }],
      },
    },
    hit = searchCampaign(known, 'Zorvane', 'Wiki')[0];
  assert.equal(hit?.title, 'Tobias Quill');
});
test('every numbered NPC has a look to read out and lines to say', () => {
  const npcs = memoryOf(installed).pages.filter((x) => x.kind === 'NPC' && /^\d+\. /.test(x.title));
  assert(npcs.length >= 25, 'found ' + npcs.length);
  for (const x of npcs) {
    assert.match(x.body, /First look \(read aloud\)/, x.title);
    assert.match(x.body, /Things to say/, x.title);
  }
});
test('a page lists every other page that names it, with the words around the mention', () => {
  const mem = memoryOf(installed),
    index = sharedIndex(
      mem.pages,
      pb.statblocks.map((b) => b.name),
    );
  const sallow = mem.pages.find((x) => /^\d+\. MOTHER SALLOW/.test(x.title))!;
  assert.ok(sallow, 'no Mother Sallow page');
  const links = backlinks(sallow.id, mem.pages, mem.notes, index);
  assert(links.length >= 3, 'found ' + links.length);
  assert(!links.some((l) => l.id === sallow.id), 'a page lists itself');
  for (const l of links) {
    assert.ok(l.match && l.count >= 1, l.title);
    const text =
      l.kind === 'Wiki'
        ? mem.pages.find((x) => x.id === l.id)?.body
        : mem.notes.find((x) => x.id === l.id)?.text;
    assert.ok(text?.includes(l.match), l.title + ' does not contain ' + l.match);
  }
  const note = {
    id: 'n1',
    title: 'Night four',
    text: 'Ila argued with Mother Sallow.',
    date: '2026-01-01',
  };
  const fromNote = backlinks(sallow.id, mem.pages, [note], index).find((l) => l.kind === 'Journal');
  assert.equal(fromNote?.match, 'Mother Sallow');
  assert.equal(fromNote?.before, 'Ila argued with ');
  assert.equal(fromNote?.after, '.');
  assert.deepEqual(sharedIndex(mem.pages, undefined), sharedIndex(mem.pages, undefined));
});
test('the @ picker offers names that link back to the page picked', () => {
  const mem = memoryOf(installed),
    creatures = pb.statblocks.map((b) => b.name),
    index = sharedIndex(mem.pages, creatures);
  const options = linkOptions('sall', mem.pages, index, creatures);
  assert.ok(options.length, 'nothing offered');
  for (const o of linkOptions('', mem.pages, index, creatures, 40).concat(options)) {
    const parts = splitMentions('We met ' + o.name + ' at dawn.', index, new Set());
    assert.equal(parts.find((p) => p.pageId)?.pageId, o.id, o.name + ' does not link back');
  }
  const block = creatures.find((name) =>
    linkOptions(name, mem.pages, index, creatures).some((o) => o.id === 'creature:' + name),
  );
  assert.ok(block, 'no stat block offered');
  assert.deepEqual(atQuery('Ask @Mot', 8), { start: 4, query: 'Mot' });
  assert.deepEqual(atQuery('@', 1), { start: 0, query: '' });
  assert.deepEqual(atQuery('(@Ila', 5), { start: 1, query: 'Ila' });
  assert.equal(atQuery('mail a@b', 8), null);
  assert.equal(atQuery('a @ b', 4), null);
  assert.equal(atQuery('@one\ntwo', 8), null);
});
test('a stat block lists the prepared fights it is in', () => {
  const fight = pb.encounters.find((e) => e.creatures.some((c) => c.statblock))!;
  const block = pb.statblocks.find((b) => fight.creatures.some((c) => c.statblock === b.id))!;
  assert.ok(creatureEncounters(block.name, pb).some((e) => e.id === fight.id));
  assert.equal(creatureEncounters('No Such Creature', pb).length, 0);
});
test('the campaign book holds everything for the DM and only known pages for players', () => {
  const dm = bookContents(installed, 'DM', [...bookParts]),
    mem = memoryOf(installed);
  assert.equal(dm.sessions.length, installed.sessions.length);
  assert.equal(
    dm.wiki.reduce((n, g) => n + g.pages.length, 0),
    mem.pages.length,
  );
  assert.equal(dm.statblocks.length, pb.statblocks.length);
  // Every encounter is printed once: with its session, or in the appendix.
  const printed = dm.sessions.flatMap((s) => s.encounters).concat(dm.encounters);
  assert.equal(printed.length, pb.encounters.length);
  assert.equal(new Set(printed.map((e) => e.id)).size, pb.encounters.length);
  assert.ok(dm.overview?.premise && dm.chapters.some((c) => c.id === 'sessions'));
  // Players: one page they know, one still planned, the rest DM only.
  const [known, planned] = mem.pages;
  const shared: Campaign = {
    ...installed,
    memory: {
      ...mem,
      pages: mem.pages.map((p) =>
        p === known
          ? { ...p, visibility: 'Party knows', status: 'Confirmed' }
          : p === planned
            ? { ...p, visibility: 'Party knows', status: 'Planned' }
            : { ...p, visibility: 'DM only' },
      ),
    },
  };
  const players = bookContents(shared, 'Players', [...bookParts]);
  assert.deepEqual(
    players.wiki.flatMap((g) => g.pages.map((p) => p.id)),
    [known.id],
  );
  assert.equal(players.sessions.length + players.encounters.length + players.statblocks.length, 0);
  assert.equal(players.cards.length, 0);
  assert.equal(players.overview?.premise, '');
  assert.equal(players.overview?.twist, '');
  assert.ok(!players.chapters.some((c) => ['sessions', 'appendix', 'cards'].includes(c.id)));
  assert.equal(bookContents(installed, 'DM', []).chapters.length, 0);
  assert.equal(bookFileName('The Seventh Bell!', 'DM'), 'the-seventh-bell-dm-book.pdf');
  assert.equal(bookFileName('***', 'Players'), 'campaign-players-guide.pdf');
});
test('die tables and die lists roll, with the dice in a row rolled too', () => {
  assert.equal(dieInHead('d6'), 6);
  assert.equal(dieInHead('1d20'), 20);
  assert.equal(dieInHead('d%'), 100);
  assert.equal(dieInHead('Roll (d8)'), 8);
  assert.equal(dieInHead('Name'), null);
  assert.equal(dieInLabel("**Rumours (d6), round Yara's fire:**"), 6);
  assert.equal(dieInLabel('The Hushmen hit for 1d6 + 2.'), null);
  assert.deepEqual(rowRange('2–3', 6), [2, 3]);
  assert.deepEqual(rowRange('96-00', 100), [96, 100]);
  assert.deepEqual(rowRange('0', 10), [10, 10]);
  assert.deepEqual(rowRange('19+', 20), [19, 20]);
  assert.equal(rowRange('7', 6), null);
  // Unnumbered rows count one per face, so they need one row per face.
  assert.equal(rollTable(4, ['a', 'b'], ['x', 'y']), null);
  assert.deepEqual(rollTable(2, ['a', 'b'], ['x', 'y'])?.ranges, [
    [1, 1],
    [2, 2],
  ]);
  const at = (v: number) => () => v;
  const loot = rollTable(20, ['1–5', '6–19', '20'], ['coins', 'gems', 'a crown'])!;
  assert.deepEqual(rollOn(loot, at(0)), { roll: 1, index: 0 });
  assert.deepEqual(rollOn(loot, at(0.5)), { roll: 11, index: 1 });
  assert.deepEqual(rollOn(loot, at(0.99)), { roll: 20, index: 2 });
  // Every die at its top face: 3d6 × 10 is 180, 1d4 + 1 is 5.
  assert.equal(
    rollTextPlain(rollText('3d6 × 10 gp and 1d4 + 1 potions', at(0.99))),
    '3d6 × 10 (180) gp and 1d4 + 1 (5) potions',
  );
  assert.equal(rollTextPlain(rollText('a d8 of rope', at(0))), 'a d8 (1) of rope');
  assert.equal(rollTextPlain(rollText('no dice here', at(0))), 'no dice here');
  const text = [
    '## The Glass Garden',
    '',
    "**Rumours (d6), round Yara's fire:**",
    '1. One.',
    '2. Two.',
    '3. Three.',
    '4. Four.',
    '5. Five.',
    '6. Six.',
    '',
    '| d4 | Find |',
    '| --- | --- |',
    '| 1–2 | 2d6 sp |',
    '| 3–4 | a map |',
    '',
    'Steps:',
    '1. Not a die list.',
  ].join('\n');
  const found = tablesInText(text);
  assert.deepEqual(
    found.map((f) => [f.title, f.table.sides, f.table.entries.length]),
    [
      ["Rumours (d6), round Yara's fire", 6, 6],
      ['The Glass Garden', 4, 2],
    ],
  );
  assert.equal(found[1].table.entries[0], '2d6 sp');
  assert.deepEqual(found[0].table.entries.slice(0, 2), ['One.', 'Two.']);
  // A die list has no numbers of its own, so each item is one face, and rolling it lands on an item.
  assert.deepEqual(
    found[0].table.ranges,
    [1, 2, 3, 4, 5, 6].map((n) => [n, n]),
  );
  assert.equal(rollOn(found[0].table, at(0.99)).index, 5);
  const withLoot = structuredClone(installed);
  memoryOf(withLoot).pages.push({
    ...memoryOf(withLoot).pages[0],
    id: 'loot',
    title: 'Loot',
    kind: 'Item',
    body: lootTemplate,
  });
  const tables = campaignTables(withLoot);
  const lootTable = tables.find((t) => t.id === 'page:loot:0');
  assert.equal(lootTable?.table.sides, 20);
  // Its opening line does not end in a colon and there is no heading, so it takes the page's name.
  assert.equal(lootTable?.title, 'Loot');
  // With no label or heading, a results column headed like a name titles the table.
  assert.equal(
    tablesInText('| d6 | What the docks whisper |\n| --- | --- |\n| 1–6 | Bells |')[0]?.title,
    'What the docks whisper',
  );
  assert.equal(lootTable?.table.entries.length, 6);
});
test('the dice tray rolls fair dice, typed rolls and advantage on a single d20', () => {
  // Typed rolls, with spaces, the unicode minus and d% for d100.
  assert.deepEqual(parseDice('2d6+3'), {
    spec: { count: 2, sides: 6, modifier: 3, mode: 'Normal' },
  });
  assert.deepEqual(parseDice(' D20 − 1  adv '), {
    spec: { count: 1, sides: 20, modifier: -1, mode: 'Advantage' },
  });
  assert.deepEqual(parseDice('d%'), {
    spec: { count: 1, sides: 100, modifier: 0, mode: 'Normal' },
  });
  assert.deepEqual(parseDice('1d20 disadvantage'), {
    spec: { count: 1, sides: 20, modifier: 0, mode: 'Disadvantage' },
  });
  for (const [text, why] of [
    ['', /Type a roll/],
    ['fireball', /Type a roll/],
    ['21d6', /1 to 20 dice/],
    ['0d6', /1 to 20 dice/],
    ['d1', /2 to 1000 sides/],
    ['d20+101', /between −100 and \+100/],
    ['2d20 adv', /single d20/],
    ['d6 dis', /single d20/],
  ] as const) {
    const parsed = parseDice(text);
    assert.ok('error' in parsed && why.test(parsed.error), text + ' is refused');
  }
  // The controls' spec: limits held, advantage only on a d20, and then on one die.
  assert.deepEqual(diceSpec(40, 6, -400, 'Advantage'), {
    count: 20,
    sides: 6,
    modifier: -100,
    mode: 'Normal',
  });
  assert.deepEqual(diceSpec(3, 20, 2, 'Advantage'), {
    count: 1,
    sides: 20,
    modifier: 2,
    mode: 'Advantage',
  });
  assert.equal(diceLabel(diceSpec(3, 8, -2, 'Normal')), '3d8−2');
  // Rolls: dice added, or the higher or lower of two d20s kept, then the modifier.
  const faces =
    (...v: number[]) =>
    () =>
      v.shift()!;
  const sum = rollDice(diceSpec(3, 6, 2, 'Normal'), faces(1, 5, 6), 'a');
  assert.deepEqual([sum.values, sum.kept, sum.total, sum.label], [[1, 5, 6], null, 14, '3d6+2']);
  const adv = rollDice(diceSpec(1, 20, 5, 'Advantage'), faces(14, 9), 'b');
  assert.deepEqual([adv.values, adv.kept, adv.total], [[14, 9], 14, 19]);
  assert.equal(rollAnnouncement(adv), 'Rolled 1d20+5 · Advantage: 19, dice 14 and 9');
  const dis = rollDice(diceSpec(1, 20, -1, 'Disadvantage'), faces(14, 9), 'c');
  assert.deepEqual([dis.kept, dis.total], [9, 8]);
  assert.equal(
    rollAnnouncement(rollDice(diceSpec(1, 20, 0, 'Normal'), faces(7))),
    'Rolled 1d20: 7',
  );
  // The real die stays on its faces and reaches every one of them.
  for (const sides of [2, 6, 20, 100]) {
    const seen = new Set<number>();
    for (let i = 0; i < sides * 60; i++) {
      const v = randomDie(sides);
      assert.ok(Number.isInteger(v) && v >= 1 && v <= sides, `d${sides} rolled ${v}`);
      seen.add(v);
    }
    assert.equal(seen.size, sides, `every face of a d${sides} comes up`);
  }
});

test('faction standing moves along its scale and logs why', () => {
  assert.equal(standingLabel(0), 'Neutral');
  assert.equal(standingLabel(-3), 'Enemies');
  assert.equal(standingLabel(9), 'Allied');
  assert.equal(standingText(1), 'Friendly (+1)');
  assert.equal(standingText(-2), 'Hostile (−2)');
  const date = '2026-11-25T10:00:00.000Z';
  let s = shiftStanding(
    undefined,
    { delta: 1, reason: '  They returned the bell ', sessionId: 's1' },
    date,
  );
  assert.deepEqual(s, {
    value: 1,
    log: [{ delta: 1, value: 1, reason: 'They returned the bell', date, sessionId: 's1' }],
  });
  s = shiftStanding(s, { to: 3 }, date);
  assert.equal(s.value, 3);
  assert.equal(s.log[0].delta, 2);
  // Already at the top: nothing moves, nothing is logged.
  assert.equal(shiftStanding(s, { delta: 1 }, date), s);
  s = shiftStanding(s, { delta: -9 }, date);
  assert.equal(s.value, -3);
  assert.equal(s.log[0].delta, -6);
  for (let i = 0; i < 60; i++) s = shiftStanding(s, { delta: i % 2 ? -1 : 1 }, date);
  assert.equal(s.log.length, 40);
  // It saves with the page.
  const c = structuredClone(installed);
  const page = memoryOf(c).pages.find((p) => p.kind === 'Faction') || memoryOf(c).pages[0];
  page.standing = shiftStanding(undefined, { delta: -1, reason: 'Spurned' }, date);
  assert.ok(wikiPage.safeParse(page).success);
  assert.equal(standingOf({}).value, 0);
  // A play's steps: a faction it names moves and logs the play; a page the campaign lacks, or one at the end of the scale, is left out.
  const pages = memoryOf(c).pages,
    moves = resolveStanding(pages, [
      { page: page.id, add: 1 },
      { page: 'no-such-page', add: 1 },
    ]);
  assert.deepEqual(moves, [{ page: page.id, from: -1, to: 0 }]);
  const after = applyStanding(pages, moves, { reason: 'The rescue', sessionId: 's1' }, date);
  const moved = after.find((p) => p.id === page.id)!;
  assert.equal(moved.standing!.value, 0);
  assert.equal(moved.standing!.log[0].reason, 'The rescue');
  assert.equal(applyStanding(pages, [], { reason: 'x' }, date), pages);
  page.standing = shiftStanding(undefined, { to: 3 }, date);
  assert.deepEqual(resolveStanding(pages, [{ page: page.id, add: 1 }]), []);
});
test('personal threads keep a goal and beats, and name characters who have gone five played sessions without one', () => {
  const date = '2026-11-28T10:00:00.000Z';
  const sessions = Array.from({ length: 9 }, (_, i) => ({ id: 's' + i, done: i < 7 }));
  const base = { id: 'r1', name: 'Wren', player: 'Sam', level: 5, notes: '' };
  assert.deepEqual(threadOf(base), { goal: '', beats: [] });
  let w = setGoal(base, 'Her brother back from the Choir');
  w = addBeat(w, { text: '  Heard his voice under the bell ', sessionId: 's1' }, date, 'b1');
  assert.deepEqual(w.thread, {
    goal: 'Her brother back from the Choir',
    beats: [{ id: 'b1', text: 'Heard his voice under the bell', date, sessionId: 's1' }],
  });
  assert.equal(addBeat(w, { text: '   ' }, date), w);
  const quiet = { ...base, id: 'r2', name: 'Osk' },
    unnamed = { ...base, id: 'r3', name: ' ' },
    roster = [w, quiet, unnamed],
    campaign = { sessions } as unknown as Parameters<typeof threadStatus>[0];
  // At s7: Wren's last beat was s1, then s2–s6 were played (5); Osk has had none since s0 (7).
  let st = threadStatus(campaign, roster, 's7');
  assert.equal(st.length, 2);
  assert.deepEqual(
    st.map((x) => [x.member.name, x.without, x.due]),
    [
      ['Wren', 5, true],
      ['Osk', 7, true],
    ],
  );
  // A beat tonight clears it; one from an unplayed later session doesn't count yet.
  w = addBeat(w, { text: 'Found his name on the bell', sessionId: 's7' }, date, 'b2');
  w = addBeat(w, { text: 'Not yet', sessionId: 's8' }, date, 'b3');
  st = threadStatus(campaign, [w, quiet], 's7');
  assert.equal(st[0].without, 0);
  assert.equal(st[0].last?.id, 'b2');
  assert.deepEqual(
    threadsDue(campaign, [w, quiet], 's7').map((x) => x.member.name),
    ['Osk'],
  );
  // Unplayed sessions (the road not taken) don't count toward the gap.
  const skipped = sessions.map((x, i) => ({ ...x, done: i < 7 && i !== 3 && i !== 4 }));
  assert.equal(
    threadStatus({ sessions: skipped } as typeof campaign, [setGoal(base, 'x')], 's7')[0].without,
    5,
  );
  w = removeBeat(w, 'b3');
  assert.equal(threadOf(w).beats.length, 2);
  for (let i = 0; i < 20; i++) w = addBeat(w, { text: 'beat ' + i }, date, 'x' + i);
  assert.equal(threadOf(w).beats.length, 12);
  assert.equal(threadOf(w).beats[11].text, 'beat 19');
  // It saves with the roster, and old rosters without threads still load.
  assert.ok(rosterSchema.safeParse([w, quiet]).success);
  assert.ok(rosterSchema.safeParse([base]).success);
});
test('the relationship web joins related pages and pages named in the text', () => {
  const base = memoryOf(installed).pages[0];
  const page = (id: string, title: string, body: string, extra = {}) => ({
    ...base,
    id,
    title,
    aliases: '',
    kind: 'NPC' as const,
    body,
    ...extra,
  });
  const pages = [
    page('yara', 'Yara Vell', 'Yara keeps the ferry and owes Oskar Brine.', {
      related: ['court'],
      relations: { court: 'informs on' },
    }),
    page('oskar', 'Oskar Brine', 'A smuggler.'),
    page('court', 'The Quiet Court', 'It watches the mere.', { kind: 'Faction' as const }),
    page('mere', 'The Mute Mere', 'Cold water. The Quiet Court patrols it.', {
      kind: 'Location' as const,
    }),
    page('lone', 'Lone Page', 'Nothing here.'),
  ];
  const edges = webEdges(pages, sharedIndex(pages));
  const find = (x: string, y: string) =>
    edges.find((e) => (e.a === x && e.b === y) || (e.a === y && e.b === x));
  assert.deepEqual(
    { set: find('yara', 'court')?.set, label: find('yara', 'court')?.label },
    { set: true, label: 'informs on' },
  );
  assert.equal(find('yara', 'oskar')?.mentions, 1);
  assert.equal(find('mere', 'court')?.set, false);
  assert.equal(find('lone', 'yara'), undefined);
  const web = neighborhood(edges, 'court');
  // The related page set in the editor comes first; Oskar is one step further out, through Yara.
  assert.deepEqual(web.ring1, ['yara', 'mere']);
  assert.deepEqual(web.ring2, [{ id: 'oskar', parent: 'yara' }]);
  assert.equal(web.links.length, 3);
  assert.deepEqual(neighborhood(edges, 'court', { mentions: false }).ring1, ['yara']);
  assert.equal(neighborhood(edges, 'lone').ring1.length, 0);
  // How two pages connect saves with the page.
  assert.ok(wikiPage.safeParse(pages[0]).success);
});

test('the relationship web reads how pages stand and lays them out without overlaps', () => {
  assert.equal(toneOf('her sworn enemy'), 'foe');
  // Hostile words win: a brother turned enemy is a rival.
  assert.equal(toneOf('his brother, now his enemy'), 'foe');
  assert.equal(toneOf('younger sister'), 'kin');
  assert.equal(toneOf('loyal to the crown'), 'ally');
  assert.equal(toneOf('owes money to'), 'tie');
  assert.equal(toneOf(''), 'tie');
  const make = (): Body[] =>
    Array.from({ length: 30 }, (_, i) => ({
      id: 'p' + i,
      x: (i % 5) * 4,
      y: Math.floor(i / 5) * 4,
      w: 80,
      h: 40,
      dy: 10,
    }));
  const springs = Array.from({ length: 29 }, (_, i) => ({
    a: i,
    b: i + 1,
    length: 90,
    strength: 0.4,
  }));
  const one = make(),
    two = make();
  settle(one, springs);
  settle(two, springs);
  // The same pages always land in the same places, so the web doesn't jump about between visits.
  assert.deepEqual(
    one.map((b) => [b.x, b.y]),
    two.map((b) => [b.x, b.y]),
  );
  // No two pages (names included) sit on top of each other.
  for (let i = 0; i < one.length; i++)
    for (let j = i + 1; j < one.length; j++) {
      const p = one[i],
        q = one[j],
        ox = (p.w + q.w) / 2 - Math.abs(p.x - q.x),
        oy = (p.h + q.h) / 2 - Math.abs(p.y + p.dy - (q.y + q.dy));
      assert.ok(ox <= 0.5 || oy <= 0.5, p.id + ' overlaps ' + q.id);
    }
  // A fixed page (the one in the middle) stays where it is.
  const pinned = make();
  pinned[0].fixed = true;
  settle(pinned, springs);
  assert.deepEqual([pinned[0].x, pinned[0].y], [0, 0]);
  assert.deepEqual(bounds([]), { x0: -100, y0: -100, x1: 100, y1: 100 });
});

test('make changes proposes, applies and undoes wiki changes one at a time', () => {
  const base = memoryOf(installed).pages[0];
  const page = (id: string, title: string, body: string, extra = {}) => ({
    ...base,
    id,
    title,
    aliases: '',
    kind: 'NPC' as const,
    body,
    history: [],
    related: [],
    ...extra,
  });
  const yara = page('yara', 'Yara Vell', 'Yara keeps the ferry.', { aliases: 'The Ferrywoman' });
  const long = page('long', 'The Long Road', 'x'.repeat(ASSIST_BODY_LIMIT + 1), { kind: 'Lore' });
  const unsent = page('unsent', 'Oskar Brine', 'A smuggler.');
  const court = page('court', 'Court of Gulls', 'A thieves guild.', { kind: 'Faction' });
  const c = {
    ...installed,
    memory: { ...memoryOf(installed), pages: [yara, long, unsent, court], pins: [] },
  } as Campaign;
  const change = (title: string, body: string, action: 'create' | 'update' = 'update') => ({
    action,
    title,
    kind: 'Location' as const,
    body,
    reason: 'r',
    quote: '',
  });
  let n = 0;
  const { proposals, left } = proposalsFor(
    [
      change('the ferrywoman', 'Yara keeps the ferry. She betrayed the party.'),
      change('Yara Vell', 'A second change to the same page.'),
      change('Gull Harbour', 'A harbour.', 'create'),
      change('Court of Gulls', 'A thieves guild that owns the docks.', 'create'),
      change('The Long Road', 'Rewritten.'),
      change('Oskar Brine', 'Rewritten.'),
      change('Empty', '  '),
    ],
    memoryOf(c).pages,
    () => 'p' + ++n,
    new Set(['yara', 'long', 'court']),
  );
  // An alias finds the page; a second change to it is dropped; a taken name becomes an update; long and unsent pages are left out.
  assert.deepEqual(
    proposals.map((p) => [p.action, p.title, p.kind, p.pageId]),
    [
      ['update', 'Yara Vell', 'NPC', 'yara'],
      ['create', 'Gull Harbour', 'Location', undefined],
      ['update', 'Court of Gulls', 'Faction', 'court'],
    ],
  );
  assert.equal(left, 2);
  assert.equal(proposals[0].before, 'Yara keeps the ferry.');
  // Approving an update keeps the old text in history; Undo brings it back while the page is untouched.
  const first = applyProposal(c, proposals[0], '2026-11-26T10:00:00.000Z', 'new1');
  const changed = memoryOf(first.campaign).pages.find((p) => p.id === 'yara')!;
  assert.equal(changed.body, 'Yara keeps the ferry. She betrayed the party.');
  assert.equal(changed.history[0].body, 'Yara keeps the ferry.');
  assert.ok(wikiPage.safeParse(changed).success);
  assert.ok(canUndo(first.campaign, first.undo));
  assert.deepEqual(
    memoryOf(undoProposal(first.campaign, first.undo)).pages.find((p) => p.id === 'yara'),
    yara,
  );
  // A new page starts DM only and Unresolved; Undo removes it and its links and pins.
  const second = applyProposal(first.campaign, proposals[1], '2026-11-26T10:01:00.000Z', 'new2');
  const created = memoryOf(second.campaign).pages.find((p) => p.id === 'new2')!;
  assert.deepEqual(
    [created.title, created.status, created.visibility],
    ['Gull Harbour', 'Unresolved', 'DM only'],
  );
  assert.ok(wikiPage.safeParse(created).success);
  const linked = {
    ...second.campaign,
    memory: {
      ...memoryOf(second.campaign),
      pins: ['new2'],
      pages: memoryOf(second.campaign).pages.map((p) =>
        p.id === 'court' ? { ...p, related: ['new2'] } : p,
      ),
    },
  };
  const removed = memoryOf(undoProposal(linked, second.undo));
  assert.equal(
    removed.pages.some((p) => p.id === 'new2'),
    false,
  );
  assert.deepEqual(removed.pins, []);
  assert.deepEqual(removed.pages.find((p) => p.id === 'court')!.related, []);
  // Once the DM edits the page, Undo is no longer offered and changes nothing.
  const edited = {
    ...first.campaign,
    memory: {
      ...memoryOf(first.campaign),
      pages: memoryOf(first.campaign).pages.map((p) =>
        p.id === 'yara' ? { ...p, body: 'Edited.', updated: '2026-11-26T11:00:00.000Z' } : p,
      ),
    },
  };
  assert.equal(canUndo(edited, first.undo), false);
  assert.equal(undoProposal(edited, first.undo), edited);
  // Only text, PDFs and the image types Claude reads can be attached; Markdown goes as text.
  assert.equal(attachmentType('notes.md', ''), 'text/plain');
  assert.equal(attachmentType('scan.pdf', 'application/pdf'), 'application/pdf');
  assert.equal(attachmentType('photo.heic', 'image/heic'), null);
  assert.equal(attachmentType('sheet.docx', 'application/msword'), null);
});

test('map pins stay on the image, name their pages, and only shared pins reach players', () => {
  const image = 'data:image/png;base64,iVBORw0KGgo=';
  const map = newMap(
    { title: '  Harbour chart ', image, width: 1200.4, height: 799.6 },
    'm1',
    '2026-11-26',
  );
  assert.equal(map.title, 'Harbour chart');
  assert.deepEqual([map.width, map.height], [1200, 800]);
  assert.equal(titleFromFile('old_harbour-map.final.png'), 'old harbour map.final');
  assert.equal(titleFromFile('.png'), 'Map');
  assert.deepEqual(fitted(4800, 2400), { width: 2400, height: 1200 });
  assert.deepEqual(fitted(800, 600), { width: 800, height: 600 }, 'Small images are not enlarged');
  const pages = [{ id: 'quay', title: 'The Quay' }];
  const quay = newPin({ x: 1.4, y: -0.2 }, 'p1', pages[0]);
  assert.deepEqual(
    [quay.x, quay.y, quay.label, quay.pageId, quay.shared],
    [1, 0, 'The Quay', 'quay', false],
  );
  const loose = newPin({ x: 0.25, y: 0.75 }, 'p2');
  assert.equal(loose.pageId, undefined);
  let m = withPin(withPin(map, quay, 't1'), loose, 't2');
  assert.equal(m.pins.length, 2);
  assert.equal(m.updated, 't2');
  m = withPin(m, { ...quay, x: 0.5, y: 2 }, 't3');
  assert.deepEqual(
    [m.pins[0].x, m.pins[0].y, m.pins.length],
    [0.5, 1, 2],
    'Moving a pin keeps it on the image',
  );
  assert.equal(pinName({ ...quay, label: '' }, pages), 'The Quay');
  assert.equal(pinName(loose, pages, 1), 'Pin 2');
  assert.deepEqual(
    pinsForPage([m], 'quay').map((x) => x.pin.id),
    ['p1'],
  );
  assert.deepEqual(pinsForPage(undefined, 'quay'), []);
  m = withPin(m, { ...loose, shared: true, note: 'The smugglers wait here.' }, 't4');
  const shown = playerMap(m, pages);
  assert.deepEqual(
    shown.pins,
    [{ x: 0.25, y: 0.75, label: 'Pin 2', kind: 'place' }],
    'Only shared pins, without notes',
  );
  assert(!JSON.stringify(shown).includes('smugglers'));
  assert.deepEqual(
    [shown.width, shown.height, 'fog' in shown, 'party' in shown],
    [1200, 800, false, false],
  );
  const full = {
    ...m,
    pins: Array.from({ length: PIN_LIMIT }, (_, i) => newPin({ x: 0, y: 0 }, 'f' + i)),
  };
  assert.equal(withPin(full, newPin({ x: 0, y: 0 }, 'extra'), 't5'), full, 'No pin past the limit');
  assert.equal(withoutPin(m, 'p1', 't6').pins.length, 1);
  const withMaps = (maps: unknown[]) =>
    validateCampaign({
      ...installed,
      memory: { ...memoryOf(installed), maps },
    } as unknown as Campaign);
  assert.equal(withMaps([m]), true);
  assert.equal(withMaps([{ ...m, image: 'data:image/svg+xml;base64,PHN2Zz4=' }]), false);
  assert.equal(withMaps([{ ...m, image: image + '"' }]), false);
});

test('map pins take a kind from their page, and maps measure, grid, mark the party and keep fog', () => {
  assert.deepEqual(
    ['NPC', 'Character', 'Faction', 'Quest', 'Item', 'Lore', 'Ruling', 'Location', undefined].map(
      kindOfPage,
    ),
    ['person', 'person', 'faction', 'quest', 'treasure', 'lore', 'lore', 'place', 'place'],
  );
  const pages = [{ id: 'mara', title: 'Mara', kind: 'NPC' }];
  const pin = newPin({ x: 0.5, y: 0.5 }, 'p1', pages[0]);
  assert.equal(pinKindOf(pin, pages), 'person', 'A pin takes its kind from its page');
  assert.equal(pinKindOf({ ...pin, kind: 'danger' }, pages), 'danger', 'Its own kind wins');
  const image = 'data:image/png;base64,iVBORw0KGgo=';
  let m = newMap({ title: 'Coast', image, width: 1000, height: 500 }, 'm1', 't0');
  // Three-four-five across a 1000 by 500 map: 300 then 400 pixels.
  const route = [
    { x: 0, y: 0 },
    { x: 0.3, y: 0 },
    { x: 0.3, y: 0.8 },
  ];
  assert.deepEqual(pathLength(m, route), { px: 700, distance: undefined });
  m = { ...m, scale: { across: 50, unit: 'miles' } };
  assert.equal(pathLength(m, route).distance, 35);
  assert.equal(pathLength(m, route.slice(0, 1)).px, 0);
  assert.equal(distanceText(35, 'miles'), '35 miles');
  assert.equal(distanceText(1, 'miles'), '1 mile');
  assert.equal(distanceText(2.345, 'km'), '2.3 km');
  assert.equal(distanceText(1, 'feet'), '1 foot');
  assert.equal(travelText(2, 'miles'), 'under an hour on foot');
  assert.equal(travelText(9, 'miles'), 'about 3 hours on foot');
  assert.equal(travelText(24, 'miles'), 'about a day on foot');
  assert.equal(travelText(60, 'miles'), 'about 2½ days on foot');
  assert.equal(travelText(48 * 1.609, 'km'), 'about 2 days on foot');
  assert.equal(travelText(25, 'feet'), 'one round of movement');
  assert.equal(travelText(95, 'feet'), '4 rounds of movement');
  assert.deepEqual([140, 99, 30, 7.5, 0.3, 0, -1].map(niceLength), [100, 50, 20, 5, 0.2, 0, 0]);
  const square = gridTile({ type: 'square', size: 0.05 }, 1000);
  assert.deepEqual([square.w, square.h, square.edges], [50, 50, true]);
  assert.equal(square.d, 'M0,0H50M0,0V50');
  const hex = gridTile({ type: 'hex', size: 0.05 }, 1000);
  assert.equal(hex.h, 50, 'A hex is its size across the flats');
  assert(Math.abs(hex.w - 86.6) < 0.01, 'and tiles every three radii');
  assert(!/NaN|undefined/.test(hex.d));
  m = withFog(
    m,
    [
      { x: 0.123456, y: 1.4, r: 0.050004 },
      { x: 0.2, y: 0.2, r: 0.1, hide: true },
    ],
    't1',
  );
  assert.deepEqual(m.fog, {
    on: true,
    marks: [
      { x: 0.1235, y: 1, r: 0.05 },
      { x: 0.2, y: 0.2, r: 0.1, hide: true },
    ],
  });
  const flood = Array.from({ length: FOG_LIMIT + 5 }, (_, i) => ({
    x: 0.5,
    y: 0.5,
    r: (i + 1) / 1e5,
  }));
  const fogged = withFog(m, flood, 't2');
  assert.equal(fogged.fog!.marks.length, FOG_LIMIT, 'Past the limit the oldest marks go');
  assert.equal(fogged.fog!.marks.at(-1)!.r, 0.0401, 'The newest mark stays, rounded');
  m = { ...m, party: { x: 0.4, y: 0.6 }, grid: { type: 'hex', size: 0.04 } };
  const shown = playerMap(m, pages);
  assert.deepEqual(
    [shown.party, shown.grid, shown.fog],
    [{ x: 0.4, y: 0.6 }, { type: 'hex', size: 0.04 }, m.fog!.marks],
  );
  assert(
    !('fog' in playerMap({ ...m, fog: { on: false, marks: m.fog!.marks } }, pages)),
    'Fog only when it is on',
  );
  // Shared pins under the fog stay hidden until their place is revealed; the newest mark over a point decides.
  const shared = (id: string, x: number, y: number) => ({
    id,
    x,
    y,
    label: id,
    note: '',
    shared: true,
  });
  const foggy: CampaignMap = {
    ...m,
    pins: [shared('Clear', 0.5, 0.5), shared('Dark', 0.9, 0.9), shared('Covered', 0.2, 0.2)],
    fog: {
      on: true,
      marks: [
        { x: 0.5, y: 0.5, r: 0.05 },
        { x: 0.2, y: 0.2, r: 0.1 },
        { x: 0.2, y: 0.2, r: 0.05, hide: true },
      ],
    },
  };
  assert.deepEqual(
    playerMap(foggy, pages).pins.map((p) => p.label),
    ['Clear'],
  );
  assert.deepEqual(
    playerMap({ ...foggy, fog: { ...foggy.fog!, on: false } }, pages).pins.map((p) => p.label),
    ['Clear', 'Dark', 'Covered'],
  );
  assert.deepEqual(
    [0.53, 0.56].map((x) => fogClear(foggy, foggy.fog!.marks, { x, y: 0.5 })),
    [true, false],
  );
  const withMaps = (maps: unknown[]) =>
    validateCampaign({
      ...installed,
      memory: { ...memoryOf(installed), maps },
    } as unknown as Campaign);
  assert.equal(withMaps([m]), true);
  assert.equal(withMaps([{ ...m, grid: { type: 'hex', size: 0.5 } }]), false);
  assert.equal(withMaps([{ ...m, pins: [{ ...pin, kind: 'dragon' }] }]), false);
});

test('a homebrew copy of a library creature is renamed, found by its own name only, and outlives update packs', () => {
  const entry: RuleEntry = {
    id: 'xmm-goblin-warrior',
    name: 'Goblin Warrior',
    kind: 'Creature',
    source: 'XMM',
    edition: '2024',
    page: '172',
    summary: 'Small fey (goblinoid) · CR 1/4',
    body: 'Armor class\n15\n\nHit points\n10 (3d6)\n\nActions\nScimitar. Melee attack: +4 to hit.',
    warnings: [],
  };
  const copy = homebrewFrom(entry, [], 'a1', '2026-11-26');
  assert.deepEqual(
    [copy.id, copy.name, copy.cr, copy.base, copy.from, copy.edition, copy.source],
    ['hb-a1', 'Goblin Warrior (homebrew)', '1/4', 'Goblin Warrior', entry.id, '2024', 'XMM'],
  );
  assert.ok(copy.body.startsWith('Small fey (goblinoid) · CR 1/4\n\nArmor class\n15'));
  assert.equal(homebrewFrom(entry, [copy], 'a2').name, 'Goblin Warrior (homebrew 2)');
  const long = homebrewFrom(
    { ...entry, body: ('Traits\n' + 'x'.repeat(900) + '\n\n').repeat(20) },
    [],
  );
  assert.ok(long.body.length <= HOMEBREW_BODY);
  assert.ok(/Open the original for the rest\.\]$/.test(long.body));

  // Renamed, it is the campaign's stat block for that exact name, and never for a shorter or plainer one.
  const reed = {
    ...copy,
    name: 'Reed Goblin Sneak',
    body: 'Armor class\n16\n\nTraits\nReed-step.',
  };
  const mine = (list: unknown[], from: Campaign = installed) =>
    ({ ...from, memory: { ...memoryOf(from), homebrew: list } }) as Campaign;
  const bare = {
    ...installed,
    memory: { ...memoryOf(installed), playbook: undefined },
  } as Campaign;
  assert.equal(bestiaryOf(memoryOf(installed)), pb, 'No homebrew: the playbook itself');
  const beasts = bestiaryOf(memoryOf(mine([reed])))!;
  assert.equal(beasts.statblocks.length, pb.statblocks.length + 1);
  assert.equal(creatureByName('Reed Goblin Sneak', beasts).statblock, 'hb-a1');
  assert.equal(creatureByName('Reed Sneak', beasts).statblock, undefined);
  assert.equal(creatureByName('Goblin Warrior', beasts).statblock, undefined);
  const alone = bestiaryOf(memoryOf(mine([reed], bare)))!;
  assert.deepEqual([alone.statblocks.length, alone.encounters.length], [1, 0]);
  const page = wikiPage.parse({
    id: 'p-reed',
    title: 'Reed Goblin Sneak',
    kind: 'NPC',
    body: 'Lurks in the reeds.',
    aliases: '',
    status: 'Confirmed',
    visibility: 'DM only',
    sourceId: '',
    quote: '',
    updated: '2026-11-26',
    history: [],
  });
  assert.equal(pageCreatures(page, alone)[0]?.statblock, 'hb-a1');

  // Saved, searched, printed and pinned.
  assert.equal(validateCampaign(mine([reed])), true);
  assert.equal(validateCampaign(mine([{ ...reed, body: 'x'.repeat(HOMEBREW_BODY + 1) }])), false);
  assert.equal(
    validateCampaign(
      mine(Array.from({ length: HOMEBREW_LIMIT + 1 }, (_, i) => ({ ...reed, id: 'hb-' + i }))),
    ),
    false,
  );
  const hit = searchCampaign(mine([reed]), 'reed goblin', 'Creature')[0];
  assert.deepEqual(
    [hit?.id, hit?.status],
    ['hb-a1', 'Homebrew · built on Goblin Warrior · CR 1/4'],
  );
  assert.ok(
    bookContents(mine([reed]), 'DM', [...bookParts]).statblocks.some((b) => b.id === 'hb-a1'),
  );
  const reference = homebrewReference(reed);
  assert.deepEqual([reference.kind, reference.source], ['Creature', 'Homebrew']);
  assert.ok(reference.body.startsWith('CR 1/4 · homebrew built on Goblin Warrior'));
  assert.equal(validRuleReferences([reference]), true);

  // Edits replace the copy in place; removing leaves the others.
  assert.deepEqual(
    withHomebrew([reed], copy).map((b) => b.name),
    ['Goblin Warrior (homebrew)'],
  );
  const two = withHomebrew([reed], { ...copy, id: 'hb-a2' });
  assert.deepEqual(
    withoutHomebrew(two, 'hb-a1').map((b) => b.id),
    ['hb-a2'],
  );

  // Applying the update pack again replaces the playbook and keeps the homebrew.
  assert.deepEqual(memoryOf(applyUpdate(mine([reed]), pack, all)).homebrew, [reed]);
});

test('the Foundry export makes journal entries, roll tables and creatures with ids that stay the same', () => {
  const mem = memoryOf(installed),
    bundle = foundryBundle(installed, [...foundryParts], 'T');
  assert.equal(bundle.format, 'waypoint-foundry');
  // One entry per wiki page and handout, one for the session plans and one for the stat blocks.
  assert.equal(bundle.journal.length, mem.pages.length + (mem.handouts || []).length + 2);
  assert.equal(bundle.tables.length, campaignTables(installed).length);
  assert.equal(bundle.actors.length, pb.statblocks.length);
  assert.deepEqual(foundrySummary(installed, [...foundryParts]), [
    bundle.journal.length + ' journal entries',
    bundle.tables.length + ' roll tables',
    bundle.actors.length + ' creatures',
  ]);
  // Foundry ids: 16 letters and digits, all different, and the same every time for the same campaign.
  const ids = [
    ...bundle.folders.map((f) => f._id),
    ...bundle.journal.flatMap((j) => [j._id, ...j.pages.map((p) => p._id)]),
    ...bundle.tables.flatMap((t) => [t._id, ...t.results.map((r) => r._id)]),
    ...bundle.actors.map((a) => a._id),
  ];
  assert.ok(ids.every((id) => /^[A-Za-z0-9]{16}$/.test(id)));
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(foundryBundle(installed, [...foundryParts], 'T'), bundle);
  assert.notEqual(
    foundryBundle({ ...installed, id: 'other' }, ['wiki'], 'T').journal[0]._id,
    bundle.journal[0]._id,
  );
  // Every folder sits in a folder of its own type, or at the top.
  for (const f of bundle.folders)
    assert.ok(!f.folder || bundle.folders.some((p) => p._id === f.folder && p.type === f.type));
  const sessions = bundle.journal.find((j) => j.name === 'Session plans')!;
  assert.equal(sessions.pages.length, installed.sessions.length);
  assert.equal(sessions.ownership.default, NONE);
  assert.equal(
    bundle.journal.find((j) => j.name === 'Stat blocks')!.pages.length,
    pb.statblocks.length,
  );
  // Names become Foundry links to entries and creature pages that are in the file, first mention only, never to itself.
  const pageIds = new Set(
      bundle.journal.flatMap((j) => j.pages.map((p) => j._id + '.JournalEntryPage.' + p._id)),
    ),
    entryIds = new Set(bundle.journal.map((j) => j._id));
  let toEntries = 0,
    toCreatures = 0;
  for (const j of bundle.journal)
    for (const p of j.pages) {
      const links = [...p.text.content.matchAll(/@UUID\[JournalEntry\.([^\]]+)\]\{([^}]*)\}/g)].map(
        (m) => m[1],
      );
      for (const to of links) {
        if (to.includes('.JournalEntryPage.')) {
          assert.ok(pageIds.has(to), 'creature link ' + to);
          toCreatures++;
        } else {
          assert.ok(entryIds.has(to) && to !== j._id, 'page link ' + to);
          toEntries++;
        }
      }
      if (j.name !== 'Session plans' && j.name !== 'Stat blocks')
        assert.equal(new Set(links).size, links.length, j.name + ' links each page once');
    }
  assert.ok(
    toEntries > 50 && toCreatures > 0,
    toEntries + ' page links, ' + toCreatures + ' creature links',
  );
  // Tables roll their own die and keep their rows' ranges.
  const found = campaignTables(installed);
  bundle.tables.forEach((t, i) => {
    assert.equal(t.formula, '1d' + found[i].table.sides);
    assert.deepEqual(
      t.results.map((r) => r.range),
      found[i].table.ranges,
    );
  });
  // A creature's numbers come out of its stat block, in the pack's shape and the rules library's.
  const hushman = pb.statblocks.find((b) =>
    /\*\*AC\*\* 12 \(leather coat\) · \*\*HP\*\* 32 \(5d8 \+ 10\)/.test(b.body),
  )!;
  assert.deepEqual(creatureStats(hushman), {
    cr: 0.5,
    ac: 12,
    hp: 32,
    hpFormula: '5d8 + 10',
    speed: 30,
    abilities: { str: 15, dex: 12, con: 14, int: 10, wis: 11, cha: 10 },
  });
  for (const a of bundle.actors)
    assert.ok(
      a.ac && a.hp && Object.keys(a.abilities).length === 6 && a.cr !== null,
      a.name + ' has its numbers',
    );
  assert.deepEqual(
    creatureStats({
      cr: '1/4',
      body: [
        'Small humanoid · CR 1/4',
        'Armor class\n15 (leather armor, shield)',
        'Hit points\n7 (2d6)',
        'Speed\nwalk 30',
        'Ability scores\nSTR 8 (-1) · DEX 14 (+2) · CON 10 (+0) · INT 10 (+0) · WIS 8 (-1) · CHA 8 (-1)',
      ].join('\n\n'),
    }),
    {
      cr: 0.25,
      ac: 15,
      hp: 7,
      hpFormula: '2d6',
      speed: 30,
      abilities: { str: 8, dex: 14, con: 10, int: 10, wis: 8, cha: 8 },
    },
  );
  assert.deepEqual(creatureStats({ cr: '?', body: 'Nothing here.' }), {
    cr: null,
    ac: null,
    hp: null,
    hpFormula: '',
    speed: null,
    abilities: {},
  });
  // Players can open a page the party knows; planned and DM-only pages stay hidden. Handouts are for players.
  const [known, planned, secret] = mem.pages;
  const shared: Campaign = {
    ...installed,
    memory: {
      ...mem,
      pages: mem.pages.map((p) =>
        p === known
          ? {
              ...p,
              visibility: 'Party knows',
              status: 'Confirmed',
              body: 'A <script>x</script> **bold** note. See [World state](go:world-state), [below](#notes) and [the map](https://example.com/map).',
            }
          : p === planned
            ? { ...p, visibility: 'Party knows', status: 'Planned' }
            : { ...p, visibility: 'DM only' },
      ),
      handouts: [
        { id: 'h1', title: 'A letter', body: 'Come alone.', sourcePageIds: [], updated: 'T' },
      ],
    },
  };
  const players = foundryBundle(shared, ['wiki', 'handouts'], 'T'),
    entry = (id: string) => players.journal.find((j) => j.flags.world.waypoint === id)!;
  assert.equal(entry('page:' + known.id).ownership.default, OBSERVER);
  assert.equal(entry('page:' + planned.id).ownership.default, NONE);
  assert.equal(entry('page:' + secret.id).ownership.default, NONE);
  assert.equal(entry('handout:h1').ownership.default, OBSERVER);
  assert.equal(entry('handout:h1').pages[0].text.content, '<p>Come alone.</p>');
  assert.equal(
    entry('page:' + known.id).pages[0].text.content,
    '<p>A &lt;script&gt;x&lt;/script&gt; <strong>bold</strong> note. See World state, below and <a href="https://example.com/map">the map</a>.</p>',
  );
  // Only what was chosen goes in, and links only go to what is in the file.
  const tablesOnly = foundryBundle(installed, ['tables'], 'T');
  assert.deepEqual(
    [tablesOnly.journal.length, tablesOnly.actors.length, tablesOnly.folders.map((f) => f.type)],
    [0, 0, ['RollTable']],
  );
  const noWiki = foundryBundle(installed, ['sessions'], 'T');
  assert.ok(!noWiki.journal[0].pages.some((p) => p.text.content.includes('@UUID')));
  assert.deepEqual(foundrySummary(installed, []), []);
  assert.equal(foundryFileName('The Seventh Bell!'), 'the-seventh-bell.foundry.json');
  assert.equal(foundryId('a'), foundryId('a'));
  assert.notEqual(foundryId('a'), foundryId('b'));
});

// A stand-in for the parts of Foundry the import macro uses. It checks the calls the way Foundry would: ids kept, no
// embedded arrays in an update, and text results in the shape of the Foundry version it pretends to be.
type Doc = Record<string, unknown> & { _id: string; id: string; name: string };
class Docs<T> extends Map<string, T> {
  get contents() {
    return [...this.values()];
  }
}
function mockFoundry(
  gen: number,
  system: string,
  file: string | null,
  opts: { gm?: boolean; broken?: string } = {},
) {
  const store: Record<string, Docs<Doc>> = {
    Folder: new Docs(),
    JournalEntry: new Docs(),
    RollTable: new Docs(),
    Actor: new Docs(),
  };
  const notes: [string, string][] = [],
    warnings: string[] = [];
  const nested = { JournalEntry: 'pages', RollTable: 'results', Actor: 'items' } as Record<
    string,
    string
  >;
  const checkResult = (r: Record<string, unknown>) => {
    if (gen >= 13)
      assert.ok(r.type === 'text' && typeof r.name === 'string' && !('text' in r), 'v13 result');
    else
      assert.ok(
        r.type === (gen >= 11 ? 'text' : 0) && typeof r.text === 'string' && !('name' in r),
        'old result',
      );
  };
  const make = (type: string, data: Doc) => {
    const doc: Doc = { ...structuredClone(data), id: data._id };
    const key = nested[type];
    if (key) {
      const list = new Docs<Doc>();
      for (const e of (data[key] as Doc[]) || []) {
        if (type === 'RollTable') checkResult(e);
        list.set(e._id, { ...structuredClone(e), id: e._id });
      }
      doc[key] = list;
      doc.createEmbeddedDocuments = async (_: string, add: Doc[], o: { keepId?: boolean }) => {
        assert.ok(o?.keepId, 'embedded ids kept');
        for (const e of add) {
          if (list.has(e._id)) throw Error('Duplicate ' + e._id);
          if (type === 'RollTable') checkResult(e);
          list.set(e._id, { ...structuredClone(e), id: e._id });
        }
      };
      doc.updateEmbeddedDocuments = async (_: string, change: Doc[]) => {
        for (const e of change) {
          const old = list.get(e._id);
          if (!old) throw Error('No ' + e._id);
          Object.assign(old, structuredClone(e));
        }
      };
      doc.deleteEmbeddedDocuments = async (_: string, ids: string[]) => {
        for (const id of ids) list.delete(id);
      };
    }
    return doc;
  };
  const documentClass = (type: string) => ({
    createDocuments: async (list: Doc[], o: { keepId?: boolean }) => {
      assert.ok(o?.keepId, 'ids kept');
      if (list.some((d) => d.name === opts.broken)) throw Error('Broken document');
      for (const d of list) {
        if (store[type].has(d._id)) throw Error('Duplicate ' + d._id);
        if (d.folder && !store.Folder.has(d.folder as string)) throw Error('No folder ' + d.folder);
        store[type].set(d._id, make(type, d));
      }
      return list;
    },
    updateDocuments: async (list: Doc[]) => {
      for (const d of list) {
        const doc = store[type].get(d._id);
        if (!doc) throw Error('No ' + d._id);
        if (nested[type] && nested[type] in d) throw Error('Embedded documents in an update');
        Object.assign(doc, structuredClone(d));
      }
      return list;
    },
  });
  const input: {
    files?: { text: () => Promise<string> }[];
    onchange?: () => void;
    click: () => void;
  } = {
    click: () =>
      queueMicrotask(() => {
        input.files = file === null ? [] : [{ text: async () => file }];
        input.onchange?.();
      }),
  };
  const globals = {
    game: {
      user: { isGM: opts.gm ?? true },
      release: { generation: gen },
      version: gen + '.300',
      system: { id: system },
      collections: { get: (type: string) => store[type] },
      journal: store.JournalEntry,
      tables: store.RollTable,
      actors: store.Actor,
    },
    CONFIG: Object.fromEntries(
      Object.keys(store).map((t) => [t, { documentClass: documentClass(t) }]),
    ),
    ui: {
      notifications: Object.fromEntries(
        ['info', 'warn', 'error'].map((level) => [
          level,
          (text: string) => notes.push([level, text]),
        ]),
      ),
    },
    document: { createElement: () => input },
    console: { warn: (text: string) => warnings.push(text) },
  };
  const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor as new (
    ...args: string[]
  ) => (...values: unknown[]) => Promise<void>;
  const run = () =>
    new AsyncFunction(...Object.keys(globals), foundryMacro)(...Object.values(globals));
  return { store, notes, warnings, run, last: () => notes[notes.length - 1] };
}
async function asyncTest(name: string, fn: () => Promise<void>) {
  if (passOver(name)) return;
  try {
    await fn();
    console.log('ok  ', name);
  } catch (e) {
    failures++;
    console.log(
      'FAIL',
      name,
      '\n    ',
      e instanceof Error ? (process.env.STACK ? e.stack : e.message) : e,
    );
  }
}
await asyncTest(
  'the Foundry import macro creates everything once, then updates the same documents',
  async () => {
    const bundle = foundryBundle(installed, [...foundryParts], 'T'),
      total =
        bundle.folders.length + bundle.journal.length + bundle.tables.length + bundle.actors.length;
    const world = mockFoundry(13, 'dnd5e', JSON.stringify(bundle));
    await world.run();
    assert.deepEqual(world.last(), ['info', 'Waypoint import: ' + total + ' created, 0 updated.']);
    assert.deepEqual(
      ['Folder', 'JournalEntry', 'RollTable', 'Actor'].map((t) => world.store[t].size),
      [bundle.folders.length, bundle.journal.length, bundle.tables.length, bundle.actors.length],
    );
    const actor = world.store.Actor.get(bundle.actors[0]._id)!,
      stats = bundle.actors[0];
    assert.equal(actor.type, 'npc');
    // The full dnd5e NPC: the stat block's numbers, with dnd5e's units and senses.
    const attributes = (actor.system as { attributes: Record<string, unknown> }).attributes;
    assert.deepEqual(attributes, stats.dnd5e!.system.attributes);
    assert.deepEqual(
      [attributes.ac, attributes.hp, (attributes.movement as { walk: number }).walk],
      [
        { flat: stats.ac, calc: 'flat' },
        { value: stats.hp, max: stats.hp, formula: stats.hpFormula },
        stats.speed,
      ],
    );
    // The DM adds a page in Foundry and changes a page in Waypoint, then imports again: the same documents are updated.
    const firstEntry = world.store.JournalEntry.get(bundle.journal[0]._id)!;
    (firstEntry.pages as Docs<Doc>).set('dmsOwnPage00000', {
      _id: 'dmsOwnPage00000',
      id: 'dmsOwnPage00000',
      name: 'Mine',
    });
    const changed = structuredClone(installed);
    memoryOf(changed).pages[0].body = 'Changed in Waypoint.';
    const again = foundryBundle(changed, [...foundryParts], 'T2');
    const second = mockFoundry(13, 'dnd5e', JSON.stringify(again));
    for (const t of Object.keys(world.store))
      for (const [k, v] of world.store[t]) second.store[t].set(k, v);
    await second.run();
    assert.deepEqual(second.last(), ['info', 'Waypoint import: 0 created, ' + total + ' updated.']);
    const pages = (second.store.JournalEntry.get(again.journal[0]._id)!.pages as Docs<Doc>)
      .contents;
    assert.deepEqual(
      pages.map((p) => p.name),
      [again.journal[0].pages[0].name, 'Mine'],
    );
    assert.equal((pages[0].text as { content: string }).content, '<p>Changed in Waypoint.</p>');
    const table = second.store.RollTable.get(again.tables[0]._id)!;
    assert.equal((table.results as Docs<Doc>).size, again.tables[0].results.length);
    // Foundry 11 in another system: text results, and no creatures, only their journal pages.
    const pf = mockFoundry(11, 'pf2e', JSON.stringify(bundle));
    await pf.run();
    assert.equal(pf.store.Actor.size, 0);
    assert.ok(!pf.store.Folder.contents.some((f) => f.type === 'Actor'));
    assert.match(pf.last()[1], /Creatures are made only in a dnd5e world/);
    // One document Foundry refuses doesn't stop the rest; it is named in the console.
    const broken = mockFoundry(12, 'dnd5e', JSON.stringify(bundle), {
      broken: bundle.journal[1].name,
    });
    await broken.run();
    assert.equal(broken.store.JournalEntry.size, bundle.journal.length - 1);
    assert.equal(broken.last()[0], 'warn');
    assert.match(broken.last()[1], /, 1 failed \(details in the console/);
    assert.ok(
      broken.warnings[0].includes('JournalEntry "' + bundle.journal[1].name + '": Broken document'),
      broken.warnings[0],
    );
    // Players can't import, other files are refused, and choosing nothing does nothing.
    const player = mockFoundry(13, 'dnd5e', JSON.stringify(bundle), { gm: false });
    await player.run();
    assert.deepEqual(
      [player.last(), player.store.JournalEntry.size],
      [['warn', 'Only a GM can import from Waypoint.'], 0],
    );
    const wrong = mockFoundry(13, 'dnd5e', '{"format":"something-else"}');
    await wrong.run();
    assert.deepEqual(wrong.last(), ['error', 'That file is not a Waypoint export for Foundry.']);
    const none = mockFoundry(13, 'dnd5e', null);
    await none.run();
    assert.deepEqual(none.notes, []);
    const old = mockFoundry(9, 'dnd5e', JSON.stringify(bundle));
    await old.run();
    assert.deepEqual(old.last(), ['error', 'Waypoint imports need Foundry VTT 10 or newer.']);
  },
);

// The Foundry live link: the campaign as a live bundle, what a sync sends, the bridge's pairing and the Waypoint Bridge
// module itself, run against a stand-in for the parts of Foundry it uses.
const PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
// One page the party knows, one only the DM does.
const liveSecret = memoryOf(installed).pages.find(
  (p) => p.visibility === 'DM only' && p.status === 'Confirmed',
)!;
const liveKnown = {
  ...memoryOf(installed).pages.find((p) => p.status === 'Confirmed' && p.id !== liveSecret.id)!,
  visibility: 'Party knows' as const,
};
const live: Campaign = {
  ...installed,
  memory: {
    ...memoryOf(installed),
    pages: memoryOf(installed).pages.map((p) => (p.id === liveKnown.id ? liveKnown : p)),
    handouts: [
      { id: 'h1', title: 'A letter', body: 'Come alone.', sourcePageIds: [], updated: 'T' },
    ],
    maps: [
      {
        id: 'm1',
        title: 'Harbour',
        image: 'data:image/png;base64,' + PNG,
        width: 1000,
        height: 800,
        updated: 'T',
        pins: [
          { id: 'p1', x: 0.1, y: 0.2, label: 'Dock', pageId: liveKnown.id, note: '', shared: true },
          {
            id: 'p2',
            x: 0.5,
            y: 0.5,
            label: 'Smugglers’ cave',
            note: 'The cult hides here.',
            shared: false,
          },
          { id: 'p3', x: 0.7, y: 0.3, label: 'Lighthouse', note: 'Tall.', shared: true },
          {
            id: 'p4',
            x: 0.9,
            y: 0.9,
            label: 'Old gate',
            pageId: liveSecret.id,
            note: '',
            shared: true,
          },
        ],
      },
    ],
  },
};
type AnyBundle = ReturnType<typeof liveBundle>['bundle'];
const docsOf = (b: AnyBundle) =>
  (
    [
      ['Folder', b.folders],
      ['JournalEntry', b.journal],
      ['RollTable', b.tables],
      ['Actor', b.actors],
      ['Scene', b.scenes],
    ] as const
  ).flatMap(([type, list]) =>
    (list as LiveBundle['journal']).map((d) => ({
      id: d._id,
      type,
      key: d.flags.world.waypoint,
      hash: d.flags.world.waypointHash || '',
      campaign: d.flags.world.waypointCampaign || '',
    })),
  );

test('a live sync keeps DM-only pages and pins GM-only, and puts only shared pins on the scene', () => {
  assert.ok(liveKnown && liveSecret);
  const { bundle, assets } = liveBundle(live, [...liveParts], 'T');
  const entries = new Map(bundle.journal.map((j) => [j._id, j]));
  const byKey = (b: AnyBundle, key: string) =>
    b.journal.find((j) => j.flags.world.waypoint === key)!;
  assert.equal(byKey(bundle, 'page:' + liveSecret.id).ownership.default, NONE);
  assert.equal(byKey(bundle, 'page:' + liveKnown.id).ownership.default, OBSERVER);
  const dm = byKey(bundle, 'mapdm:m1'),
    pins = byKey(bundle, 'mappins:m1');
  assert.equal(dm.ownership.default, NONE);
  assert.deepEqual(
    dm.pages.map((p) => p.name),
    ['Dock', 'Smugglers’ cave', 'Lighthouse', 'Old gate'],
  );
  assert.match(dm.pages[1].text.content, /Only you see this pin[^]*The cult hides here/);
  assert.equal(pins.ownership.default, OBSERVER);
  // A shared pin on a DM-only page gets a page of its own with only its name.
  assert.deepEqual(
    pins.pages.map((p) => [p.name, p.text.content]),
    [
      ['Lighthouse', '<p>Lighthouse</p>'],
      ['Old gate', '<p>Old gate</p>'],
    ],
  );
  const scene = bundle.scenes[0];
  assert.deepEqual(
    scene.notes.map((n) => [n.text, n.x, n.y]),
    [
      ['Dock', 100, 160],
      ['Lighthouse', 700, 240],
      ['Old gate', 900, 720],
    ],
  );
  // The DM's own pin is a label only the GM sees, centred on the pin, with the pin's key so dragging it moves the pin.
  assert.deepEqual(
    scene.drawings.map((d) => [d.text, d.hidden, d.flags.world.waypoint]),
    [['Smugglers’ cave', true, 'pin:m1:' + memoryOf(live).maps![0].pins[1].id]],
  );
  const label = scene.drawings[0];
  assert.deepEqual(
    [label.x + label.shape.width / 2, label.y + label.shape.height / 2].map(Math.round),
    [
      Math.round(memoryOf(live).maps![0].pins[1].x * scene.width),
      Math.round(memoryOf(live).maps![0].pins[1].y * scene.height),
    ],
  );
  // Every note opens an entry players may read, so no note shows what they shouldn't see.
  for (const n of scene.notes) assert.equal(entries.get(n.entryId)!.ownership.default, OBSERVER);
  assert.equal(scene.notes[0].entryId, byKey(bundle, 'page:' + liveKnown.id)._id);
  assert.equal(scene.notes[0].pageId, foundryDocId(live, 'page:' + liveKnown.id + ':text'));
  assert.ok(!JSON.stringify([scene, pins]).includes('cult'));
  assert.deepEqual(
    [scene.ownership.default, scene.navigation, scene.background.src],
    [NONE, false, null],
  );
  assert.deepEqual(Object.keys(assets), [scene.asset!.id]);
  assert.equal(scene.asset!.name, scene.asset!.id + '.png');
  assert.equal(scene._id, foundryDocId(live, 'scene:m1'));
  // Hashes don't depend on when, so an unchanged campaign sends nothing.
  const later = liveBundle(live, [...liveParts], 'T2').bundle;
  assert.deepEqual(docsOf(later), docsOf(bundle));
  assert.ok(docsOf(bundle).every((d) => d.campaign === live.id && d.hash.length === 16));
  // Without the wiki, shared pins open the map's own pin entry.
  const mapsOnly = liveBundle(live, ['maps'], 'T').bundle;
  assert.ok(mapsOnly.scenes[0].notes.every((n) => n.entryId === byKey(mapsOnly, 'mappins:m1')._id));
  assert.equal(mapsOnly.tables.length + mapsOnly.actors.length, 0);
  assert.equal(liveBundle(live, ['wiki'], 'T').bundle.scenes.length, 0);
});

test('a live sync sends only what changed and retires only what Waypoint dropped', () => {
  const { bundle } = liveBundle(live, [...liveParts], 'T');
  const have = docsOf(bundle);
  assert.equal(diffBundle(bundle, [], liveParts).send, have.length);
  const same = diffBundle(bundle, have, liveParts);
  assert.deepEqual([same.empty, same.same, same.send, same.retire], [true, have.length, 0, 0]);
  assert.equal(diffBundle(bundle, have, liveParts, true).send, have.length);
  const changed = structuredClone(live);
  const cm = memoryOf(changed);
  cm.pages = cm.pages
    .filter((p) => p.id !== liveSecret.id)
    .map((p) => (p.id === liveKnown.id ? { ...p, body: 'Changed.' } : p));
  const next = liveBundle(changed, [...liveParts], 'T').bundle;
  const d = diffBundle(next, have, liveParts);
  assert.ok(d.bundle.journal.some((j) => j.flags.world.waypoint === 'page:' + liveKnown.id));
  assert.ok(d.send < have.length / 2, 'only the changed documents: ' + d.send);
  assert.deepEqual(d.bundle.retire, [
    { type: 'JournalEntry', id: foundryDocId(live, 'page:' + liveSecret.id) },
  ]);
  assert.deepEqual(
    d.bundle.retiredFolders.map((f) => (f as unknown as { type: string }).type),
    ['JournalEntry'],
  );
  // Turning the wiki off doesn't retire it, nor are another campaign's documents touched.
  assert.equal(diffBundle(liveBundle(changed, ['maps'], 'T').bundle, have, ['maps']).retire, 0);
  assert.equal(
    diffBundle(
      next,
      have.map((h) => ({ ...h, campaign: 'other' })),
      liveParts,
    ).retire,
    0,
  );
  // What was retired and comes back is sent again.
  const secretId = foundryDocId(live, 'page:' + liveSecret.id);
  const back = diffBundle(
    bundle,
    have.map((h) => (h.id === secretId ? { ...h, retired: true } : h)),
    liveParts,
  );
  assert.deepEqual(
    back.bundle.journal.map((j) => j._id),
    [secretId],
  );
  assert.deepEqual(
    ['page:x', 'handout:x', 'sessions', 'actor:x', 'table:x', 'mapdm:x', 'folder:x'].map(keyPart),
    ['wiki', 'handouts', 'sessions', 'creatures', 'tables', 'maps', null],
  );
});

await asyncTest(
  'on Foundry 14 a map’s image goes on its scene’s level, and an image upload that fails keeps the one there',
  async () => {
    const { bundle } = liveBundle(live, ['maps'], 'T');
    const id = foundryDocId(live, 'scene:m1');
    const asset = bundle.scenes[0].asset;
    const forge = 'https://assets.forge-vtt.com/u1/waypoint/' + asset.name;
    const fail = async () => {
      throw Error('Foundry did not take the image.');
    };
    const W = mockWorld('http://localhost:30000', { generation: 14 });
    const apply = W.load(foundryApplyCore + '\nreturn waypointApply;');
    assert.deepEqual((await apply(bundle, { gen: 14, asset: async () => forge })).failed, []);
    const scene = W.store.Scene.get(id);
    assert.equal('background' in scene, false);
    assert.deepEqual([...scene.levels.keys()], ['defaultLevel0000']);
    assert.equal(scene.initialLevel.background.src, forge);
    await apply(bundle, { gen: 14, asset: async () => 'waypoint/new.png' });
    assert.equal(scene.initialLevel.background.src, 'waypoint/new.png');
    const failed = (await apply(bundle, { gen: 14, asset: fail })).failed;
    assert.deepEqual(failed, ['Scene "Harbour" image: Foundry did not take the image.']);
    assert.deepEqual(
      [scene.levels.size, scene.initialLevel.background.src],
      [1, 'waypoint/new.png'],
    );
    // The scene keeps no hash then, so the next sync sends it and its image again; one that works records it.
    assert.equal(scene.flags.world.waypointHash, '');
    const seen = [{ id, type: 'Scene', key: 'scene:m1', hash: '', campaign: live.id }];
    assert.deepEqual(
      diffBundle(bundle, seen, ['maps']).bundle.scenes.map((s) => s._id),
      [id],
    );
    await apply(bundle, { gen: 14, asset: async () => 'waypoint/new.png' });
    assert.equal(scene.flags.world.waypointHash, bundle.scenes[0].flags.world.waypointHash);

    // Older Foundry keeps the image on the scene, and keeps it too when an upload fails.
    const W13 = mockWorld('http://localhost:30000');
    const apply13 = W13.load(foundryApplyCore + '\nreturn waypointApply;');
    await apply13(bundle, { gen: 13, asset: async () => 'waypoint/a.png' });
    await apply13(bundle, { gen: 13, asset: fail });
    assert.equal(W13.store.Scene.get(id).background.src, 'waypoint/a.png');

    // The module's upload: an image already on a level (at its Forge address) isn't sent again, and an upload that
    // answers false (as The Forge's does) is a failure rather than a path to a missing image.
    // The module's core: the code Waypoint serves at /v1/core.js and the module carries too.
    const script = bridgeCore('http://127.0.0.1:30120').code;
    // Its fingerprint at this module version. A changed core needs a new bridgeModuleVersion: a world opened before
    // Waypoint runs the core its module was built with, and Waypoint asks for a reload only when the versions differ.
    const coreSeal = {
      version: '1.1.3',
      sha256: 'e6b3b08081de61ab81fbff1290dcf31164575737e13745acc23482657ed0b845',
    };
    const coreSha = crypto.createHash('sha256').update(script).digest('hex');
    if (bridgeModuleVersion === coreSeal.version)
      assert.equal(
        coreSha,
        coreSeal.sha256,
        "Waypoint Bridge's core changed: raise bridgeModuleVersion in lib/foundry-module.ts",
      );
    else
      assert.fail(
        'Waypoint Bridge is now ' +
          bridgeModuleVersion +
          ": set coreSeal to { version: '" +
          bridgeModuleVersion +
          "', sha256: '" +
          coreSha +
          "' }",
      );
    scene.initialLevel.background.src = forge;
    assert.equal(await W.load(script).upload(asset), forge);
    assert.equal(W.uploads.length, 0);
    const png = Buffer.from(PNG, 'base64');
    const Wf = mockWorld('http://localhost:30000', {
      generation: 14,
      upload: () => false,
      fetch: async () => new Response(png, { headers: { 'Content-Type': 'image/png' } }),
    });
    await assert.rejects(Wf.load(script).upload(asset), /did not take the image/);
    assert.equal(Wf.uploads.length, 1);
  },
);

// Dungeon Alchemist's Foundry export: a picture and a scene file of the same name. Its walls (Foundry 9 numbers) and
// lights come along with the map, and its Foundry scene is the export's size, so they line up.
const daScene = {
  name: 'Belfry',
  width: 2800,
  height: 2100,
  grid: 140,
  gridDistance: 5,
  gridUnits: 'ft',
  darkness: 0.4,
  globalLight: false,
  walls: [
    { c: [0, 0, 140, 0], move: 1, sense: 1, sound: 1, door: 0, ds: 0 },
    { c: [140, 0, 280, 0], move: 1, sense: 2, sound: 1, door: 1, ds: 0 },
    { c: [1, 2, 3] },
  ],
  lights: [
    { x: 700, y: 700, dim: 30, bright: 15, tintColor: '#ff9900', tintAlpha: 0.4 },
    { x: 'a' },
  ],
};
test('a Dungeon Alchemist export reads as walls, doors and lights, and its files pair by name', () => {
  const vtt = readVtt(daScene);
  assert.deepEqual(vtt.walls, [
    [0, 0, 140, 0, 20, 20, 20, 20, 0, 0],
    [140, 0, 280, 0, 20, 10, 10, 20, 1, 0],
  ]);
  assert.deepEqual(vtt.lights, [
    { x: 700, y: 700, dim: 30, bright: 15, color: '#ff9900', alpha: 0.4 },
  ]);
  assert.deepEqual(
    [vtt.width, vtt.height, vtt.grid, vtt.distance, vtt.units, vtt.darkness],
    [2800, 2100, 140, 5, 'ft', 0.4],
  );
  // A Foundry 10 or newer scene file reads the same.
  const v10 = readVtt({
    width: 2800,
    height: 2100,
    grid: { size: 140, distance: 5, units: 'ft' },
    environment: { darknessLevel: 0.4, globalLight: { enabled: false } },
    walls: [{ c: [140, 0, 280, 0], move: 20, light: 10, sight: 10, sound: 20, door: 1, ds: 0 }],
    lights: [{ x: 700, y: 700, config: { dim: 30, bright: 15, color: '#ff9900', alpha: 0.4 } }],
  });
  assert.deepEqual([v10.walls, v10.lights, v10.darkness], [[vtt.walls[1]], vtt.lights, 0.4]);
  assert.throws(() => readVtt({ width: 10 }), /not a Foundry scene file/);
  assert.throws(() => readVtt({ width: 900, height: 900, pages: [] }), /not a Foundry scene file/);
  // The map takes the export's grid and size, unless the DM set their own.
  const harbour = memoryOf(live).maps![0];
  const map = withVtt(harbour, vtt);
  assert.deepEqual(
    [map.grid, map.scale],
    [
      { type: 'square', size: 0.05 },
      { across: 100, unit: 'feet' },
    ],
  );
  const own = withVtt({ ...harbour, scale: { across: 300, unit: 'feet' } }, vtt);
  assert.deepEqual(own.scale, { across: 300, unit: 'feet' });
  // Picked together: each picture with its scene file; a level of a map is named for its level.
  const files = [
    'Belfry_00.jpg',
    'Belfry_00.json',
    'Belfry_01.jpg',
    'BELFRY_01.JSON',
    'Crypt.png',
    'Crypt.json',
    'Port.webp',
    'Lost.json',
    'notes.txt',
  ];
  const p = pairMapFiles(files.map((name) => ({ name })));
  assert.deepEqual(
    p.pairs.map((x) => [x.image.name, x.scene?.name ?? null, x.title]),
    [
      ['Belfry_00.jpg', 'Belfry_00.json', 'Belfry (level 1)'],
      ['Belfry_01.jpg', 'BELFRY_01.JSON', 'Belfry (level 2)'],
      ['Crypt.png', 'Crypt.json', 'Crypt'],
      ['Port.webp', null, 'Port'],
    ],
  );
  assert.deepEqual(p.alone, ['Lost.json']);
});

await asyncTest(
  'a Dungeon Alchemist map brings its walls, doors, lights and grid to its scene, and a new export replaces only those',
  async () => {
    const harbour = memoryOf(live).maps![0];
    const withMap = (m: CampaignMap): Campaign => ({
      ...live,
      memory: { ...memoryOf(live), maps: [m] },
    });
    const { bundle } = liveBundle(withMap(withVtt(harbour, readVtt(daScene))), ['maps'], 'T');
    const id = foundryDocId(live, 'scene:m1');
    const s0 = bundle.scenes.find((s) => s._id === id)!;
    assert.deepEqual(
      [s0.width, s0.height, s0.grid, s0.tokenVision],
      [2800, 2100, { type: 1, size: 140, distance: 5, units: 'ft' }, true],
    );
    const W = mockWorld('http://localhost:30000');
    const apply = W.load(foundryApplyCore + '\nreturn waypointApply;');
    const asset = async () => 'waypoint/belfry.webp';
    assert.deepEqual((await apply(bundle, { gen: 13, asset })).failed, []);
    const scene = W.store.Scene.get(id);
    const walls = () =>
      scene.walls.contents.map(
        (w: {
          c: number[];
          door: number;
          sight: number;
          flags?: { world?: { waypoint?: string } };
        }) => (w.flags?.world?.waypoint === 'vtt' ? [w.c, w.door, w.sight] : 'mine'),
      );
    assert.deepEqual(walls(), [
      [[0, 0, 140, 0], 0, 20],
      [[140, 0, 280, 0], 1, 10],
    ]);
    assert.deepEqual(
      scene.lights.contents.map(
        (l: { x: number; y: number; config: { dim: number; bright: number; color: string } }) => [
          l.x,
          l.y,
          l.config.dim,
          l.config.bright,
          l.config.color,
        ],
      ),
      [[700, 700, 30, 15, '#ff9900']],
    );
    assert.deepEqual(
      [
        scene.environment.darknessLevel,
        scene.environment.globalLight.enabled,
        scene.grid.size,
        scene.tokenVision,
      ],
      [0.4, false, 140, true],
    );
    // Pins sit where they do on the picture, at the export's size.
    assert.equal(scene.notes.contents.find((n: { text: string }) => n.text === 'Dock').x, 280);
    // Synced again: the DM's own wall and grid stay. A new export replaces Waypoint's walls and lights, not the DM's.
    await scene.createEmbeddedDocuments('Wall', [{ c: [5, 5, 6, 6], flags: {} }], {});
    scene.grid.size = 150;
    scene.environment.darknessLevel = 0.9;
    assert.deepEqual((await apply(bundle, { gen: 13, asset })).failed, []);
    assert.deepEqual(
      [walls().length, scene.grid.size, scene.environment.darknessLevel],
      [3, 150, 0.9],
    );
    const next = liveBundle(
      withMap(withVtt(harbour, readVtt({ ...daScene, walls: [daScene.walls[0]], lights: [] }))),
      ['maps'],
      'T',
    ).bundle;
    assert.deepEqual((await apply(next, { gen: 13, asset })).failed, []);
    assert.deepEqual(walls(), ['mine', [[0, 0, 140, 0], 0, 20]]);
    assert.deepEqual(
      [scene.lights.size, scene.grid.size, scene.environment.darknessLevel],
      [0, 140, 0.4],
    );
    // Foundry 11 keeps the lighting on the scene itself.
    const W11 = mockWorld('http://localhost:30000');
    await W11.load(foundryApplyCore + '\nreturn waypointApply;')(bundle, { gen: 11, asset });
    const old = W11.store.Scene.get(id);
    assert.deepEqual([old.darkness, old.globalLight, 'environment' in old], [0.4, false, false]);
  },
);

// Token pictures: named for their creatures, one for a kind covers them all.
test('a token picture goes with its creature by name, and a new one of the same name replaces it', () => {
  const art = (name: string): TokenArt => ({
    id: name,
    name,
    image: 'data:image/png;base64,' + PNG,
    updated: 'T',
  });
  const arts = ['Hushman', 'Tobias Quill', 'Memory-eel', 'Bell'].map(art);
  const name = (...n: (string | undefined)[]) => artFor(arts, ...n)?.name;
  assert.equal(name('Tobias Quill'), 'Tobias Quill');
  assert.equal(name('Gate Hushman 2'), 'Hushman');
  assert.equal(name('Hushman Tobias Quill', 'Hushman'), 'Tobias Quill');
  assert.equal(name('Quill’s escort', 'Hushman'), 'Hushman');
  assert.equal(name('memory eel'), 'Memory-eel');
  assert.equal(name('Bellows'), undefined);
  assert.equal(name('Goblin'), undefined);
  assert.deepEqual(['Tobias Quill.png', 'Gate_Hushman.webp', ' x .png'].map(tokenName), [
    'Tobias Quill',
    'Gate Hushman',
    'x',
  ]);
  const next = withArt(arts, [{ ...art('HUSHMAN'), id: 'new' }, art('Ghoul')]);
  assert.deepEqual(
    next.map((a) => [a.id, a.name]),
    [
      ['Hushman', 'HUSHMAN'],
      ['Tobias Quill', 'Tobias Quill'],
      ['Memory-eel', 'Memory-eel'],
      ['Bell', 'Bell'],
      ['Ghoul', 'Ghoul'],
    ],
  );
});

await asyncTest(
  'a token picture goes on its stat block’s actor, and only a new one replaces the DM’s choice',
  async () => {
    const first = liveBundle(live, ['creatures'], 'T').bundle.actors[0];
    assert.ok(first, 'the campaign has a stat block');
    const tokens = (image: string): Campaign => ({
      ...live,
      memory: { ...memoryOf(live), tokens: [{ id: 'a1', name: first.name, image, updated: 'T' }] },
    });
    const { bundle, assets } = liveBundle(
      tokens('data:image/png;base64,' + PNG),
      ['creatures'],
      'T',
    );
    const a = bundle.actors.find((x) => x._id === first._id)!;
    assert.ok(a.art && assets[a.art.id]);
    assert.match(a.art.name, /^[a-z0-9-]+-[a-z0-9]{6}\.png$/);
    const W = mockWorld('http://localhost:30000');
    const apply = W.load(foundryApplyCore + '\nreturn waypointApply;');
    const asked: string[] = [];
    const asset = async (x: { name: string }, dir: string) => {
      asked.push(dir + '/' + x.name);
      return dir + '/' + x.name;
    };
    assert.deepEqual((await apply(bundle, { gen: 13, asset })).failed, []);
    const doc = W.store.Actor.get(a._id);
    const src = 'waypoint/tokens/' + a.art.name;
    assert.deepEqual([doc.img, doc.prototypeToken.texture.src], [src, src]);
    // The same picture again isn't sent again, and a token picture the DM chose in Foundry stays.
    doc.prototypeToken.texture.src = 'mine.png';
    assert.deepEqual((await apply(bundle, { gen: 13, asset })).failed, []);
    assert.deepEqual([asked.length, doc.prototypeToken.texture.src], [1, 'mine.png']);
    // A new picture from Waypoint replaces it.
    const next = liveBundle(tokens('data:image/webp;base64,UklGRg=='), ['creatures'], 'T').bundle;
    assert.deepEqual((await apply(next, { gen: 13, asset })).failed, []);
    const art2 = next.actors.find((x) => x._id === a._id)!.art!;
    assert.match(art2.name, /\.webp$/);
    assert.deepEqual(
      [doc.img, doc.prototypeToken.texture.src],
      ['waypoint/tokens/' + art2.name, 'waypoint/tokens/' + art2.name],
    );
    // An upload that fails is said, and the actor is still made.
    const W2 = mockWorld('http://localhost:30000');
    const r = await W2.load(foundryApplyCore + '\nreturn waypointApply;')(bundle, {
      gen: 13,
      asset: async () => {
        throw Error('Foundry did not take the image.');
      },
    });
    assert.deepEqual(r.failed, [
      'Actor "' + a.name + '" token picture: Foundry did not take the image.',
    ]);
    assert.ok(W2.store.Actor.get(a._id));
  },
);

// Foundry following the scene: each session's scene has a map, the DM's pick or the one whose name fits.
test('a scene’s map is the DM’s pick, or else the map whose name fits the scene’s', () => {
  const m = (id: string, title: string) => ({ ...memoryOf(live).maps![0], id, title });
  const maps = [
    m('a', 'Seventh Bell (level 1)'),
    m('b', 'Seventh Bell (level 2)'),
    m('c', 'The Hollow Docks'),
    m('d', 'Old Mill Road'),
  ];
  const fit = (scene: string) => guessMap(maps, scene)?.id;
  assert.equal(fit('Scene 3: Under the Seventh Bell'), 'a');
  assert.equal(fit('Scene 1: Hollow docks at dusk'), 'c');
  assert.equal(fit('Scene 2: The road'), undefined);
  assert.equal(fit('Scene 4: The mill'), undefined);
  const c: Campaign = { ...live, memory: { ...memoryOf(live), maps } };
  assert.equal(sceneMapFor(c, 's1', 'Scene 1: Hollow docks at dusk')?.id, 'c');
  const picked = linkSceneMap(c, 's1', 'Scene 1: Hollow docks at dusk', 'd');
  assert.equal(sceneMapFor(picked, 's1', 'Scene 1: Hollow docks at dusk')?.id, 'd');
  assert.equal(sceneMapFor(picked, 's2', 'Scene 1: Hollow docks at dusk')?.id, 'c');
  const none = linkSceneMap(c, 's1', 'Scene 1: Hollow docks at dusk', '');
  assert.equal(sceneMapFor(none, 's1', 'Scene 1: Hollow docks at dusk'), undefined);
  const back = linkSceneMap(none, 's1', 'Scene 1: Hollow docks at dusk', null);
  assert.equal(sceneMapFor(back, 's1', 'Scene 1: Hollow docks at dusk')?.id, 'c');
  // A pick of a map since removed goes back to the fit by name.
  const gone = {
    ...picked,
    memory: { ...memoryOf(picked), maps: maps.filter((x) => x.id !== 'd') },
  };
  assert.equal(sceneMapFor(gone, 's1', 'Scene 1: Hollow docks at dusk')?.id, 'c');
  assert.equal(sceneMapFor(c, 's1', ''), undefined);
});

test('Foundry journal HTML comes back as Markdown, without scripts or unsafe links', () => {
  assert.equal(
    htmlToMarkdown(
      '<h2>The Dock</h2><p>Smells of <strong>tar</strong> &amp; <em>fish</em>.<br>Ask @UUID[JournalEntry.abc]{Mara}.</p>' +
        '<ul><li>One<ul><li>Inner</li></ul></li><li>Two</li></ul><script>alert(1)</script>' +
        '<p><a href="javascript:alert(1)">bad</a> and <a href="https://example.com/a b">good</a></p>',
    ),
    '## The Dock\n\nSmells of **tar** & *fish*.  \nAsk Mara.\n\n- One\n  - Inner\n- Two\n\nbad and [good](https://example.com/a%20b)',
  );
  assert.equal(
    htmlToMarkdown(
      '<blockquote><p>Quoted</p></blockquote><ol><li>a</li><li>b</li></ol><hr><p>&#8212;end&nbsp;</p>',
    ),
    '> Quoted\n\n1. a\n2. b\n\n---\n\n—end',
  );
  assert.equal(htmlToMarkdown(''), '');
});

// A request to the bridge as a browser would send it, with the Host and Origin it sets.
type Answer = {
  status: number;
  body: Record<string, unknown> & { error?: string };
  raw: Buffer;
  headers: http.IncomingHttpHeaders;
};
const bridgeCall = (
  port: number,
  method: string,
  at: string,
  o: { body?: unknown; headers?: Record<string, string>; host?: string } = {},
) =>
  new Promise<Answer>((resolve, reject) => {
    const data = o.body === undefined ? undefined : Buffer.from(JSON.stringify(o.body));
    const r = http.request(
      {
        host: '127.0.0.1',
        port,
        method,
        path: at,
        headers: {
          Host: o.host ?? '127.0.0.1:' + port,
          ...(data ? { 'Content-Type': 'application/json', 'Content-Length': data.length } : {}),
          ...o.headers,
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => {
          const raw = Buffer.concat(chunks);
          let body = {};
          try {
            body = JSON.parse(raw.toString('utf8'));
          } catch {
            // Not JSON.
          }
          resolve({ status: res.statusCode || 0, body, raw, headers: res.headers });
        });
      },
    );
    r.on('error', reject);
    r.end(data);
  });
const readZip = (zip: Buffer) => {
  const out: Record<string, string> = {};
  let at = 0;
  while (zip.readUInt32LE(at) === 0x04034b50) {
    const crc = zip.readUInt32LE(at + 14),
      size = zip.readUInt32LE(at + 18),
      n = zip.readUInt16LE(at + 26),
      extra = zip.readUInt16LE(at + 28);
    const name = zip.subarray(at + 30, at + 30 + n).toString('utf8');
    const data = zip.subarray(at + 30 + n + extra, at + 30 + n + extra + size);
    assert.equal(crc32(data), crc, 'crc of ' + name);
    out[name] = data.toString('utf8');
    at += 30 + n + extra + size;
  }
  assert.equal(zip.readUInt32LE(zip.length - 22), 0x06054b50);
  assert.equal(zip.readUInt16LE(zip.length - 12), Object.keys(out).length);
  return out;
};
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

await asyncTest(
  'the Foundry bridge answers only on 127.0.0.1 and pairs a world once, with a short-lived code',
  async () => {
    let clock = 1_000_000;
    let saved: BridgeSaved | null = null;
    const bridge = new FoundryBridge({
      save: (s) => (saved = structuredClone(s)),
      version: '9.9',
      module: moduleFiles,
      wait: 60,
      now: () => clock,
    });
    const started = await bridge.start(0);
    const port = started.port,
      O = 'http://localhost:30000';
    try {
      assert.deepEqual([started.on, started.url], [true, 'http://127.0.0.1:' + port]);
      assert.equal(crc32(Buffer.from('123456789')), 0xcbf43926);
      assert.deepEqual((await bridgeCall(port, 'GET', '/v1/ping')).body, {
        app: 'waypoint',
        bridge: 1,
        version: '9.9',
      });
      // A page on another name for this computer (DNS rebinding) gets nothing.
      assert.equal(
        (await bridgeCall(port, 'GET', '/v1/ping', { host: 'evil.example:' + port })).status,
        421,
      );
      const pre = await bridgeCall(port, 'OPTIONS', '/v1/hello', { headers: { Origin: O } });
      assert.deepEqual(
        [
          pre.status,
          pre.headers['access-control-allow-origin'],
          pre.headers['access-control-allow-private-network'],
        ],
        [204, O, 'true'],
      );
      const pair = (code: string, origin = O) =>
        bridgeCall(port, 'POST', '/v1/pair', {
          headers: origin ? { Origin: origin } : {},
          body: { code, world: 'bell', title: 'The Seventh Bell', user: 'Gamemaster' },
        });
      assert.match((await pair('AAAA-AAAA')).body.error!, /No pairing code/);
      // Five wrong tries end the code.
      const first = bridge.pairCode().code;
      assert.match(first, /^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);
      for (let i = 0; i < 4; i++)
        assert.match((await pair('WRON-GCOD')).body.error!, /not the code/);
      assert.match((await pair('WRON-GCOD')).body.error!, /Too many/);
      assert.match((await pair(first)).body.error!, /No pairing code/);
      // A code lasts ten minutes.
      const second = bridge.pairCode().code;
      clock += 10 * 60 * 1000;
      assert.equal(bridge.status().code, null);
      assert.match((await pair(second)).body.error!, /No pairing code/);
      // Only from a page, typed in any case, and once.
      const third = bridge.pairCode().code;
      assert.match((await pair(third, '')).body.error!, /in a browser/);
      const ok = await pair(third.toLowerCase().replace('-', ' '));
      assert.equal(ok.status, 200);
      const token = ok.body.token as string;
      assert.match(token, /^[a-f0-9]{16}\.[\w-]{43}$/);
      assert.match((await pair(third)).body.error!, /No pairing code/);
      // Waypoint keeps a hash of the token, never the token.
      assert.equal(saved!.pairings.length, 1);
      assert.ok(!JSON.stringify(saved).includes(token.split('.')[1]));
      const auth = (t = token, origin = O) => ({ Authorization: 'Bearer ' + t, Origin: origin });
      const hello = {
        fresh: true,
        world: 'bell',
        title: 'The Seventh Bell',
        system: 'dnd5e',
        foundry: '13.350',
        module: '1.0.0',
        user: 'Gamemaster',
        docs: [{ id: 'a', type: 'JournalEntry', key: 'page:x:text', hash: 'h', campaign: 'c' }],
      };
      const helloWith = (headers: Record<string, string>) =>
        bridgeCall(port, 'POST', '/v1/hello', { headers, body: hello });
      assert.equal((await helloWith({ Origin: O })).status, 401);
      assert.equal((await helloWith(auth(token, 'http://evil.example'))).status, 401);
      assert.equal((await helloWith(auth(token.slice(0, -3) + 'abc'))).status, 401);
      assert.deepEqual((await helloWith(auth())).body, { seq: 0 });
      const p = bridge.status().pairings[0];
      assert.deepEqual(
        [p.online, p.world, p.docs, p.hello?.system, 'hash' in p],
        [true, 'bell', 1, 'dnd5e', false],
      );
      assert.equal(bridge.hello(p.id)!.docs[0].key, 'page:x:text');
      // A world that booted its module's own core is behind only when that module is another version than Waypoint's.
      assert.deepEqual(
        [
          coreBehind({ core: 'module', module: '1.1.1' }, '1.1.2'),
          coreBehind({ core: 'module', module: '1.1.2' }, '1.1.2'),
          coreBehind({ core: 'waypoint', module: '1.1.1' }, '1.1.2'),
          coreBehind({ core: 'module', module: '1.1.1' }),
          bridge.hello(p.id)!.behind,
        ],
        [true, false, false, false, false],
      );
      // Commands wait for the world, which long-polls for them.
      const waiting = bridgeCall(port, 'GET', '/v1/next?after=0', { headers: auth() });
      await pause(15);
      assert.deepEqual(bridge.send(p.id, [{ type: 'chat', text: 'Hi' }]), [1]);
      assert.deepEqual((await waiting).body.commands, [{ type: 'chat', text: 'Hi', seq: 1 }]);
      assert.deepEqual(
        (await bridgeCall(port, 'GET', '/v1/next?after=1', { headers: auth() })).body.commands,
        [],
      );
      assert.throws(() => bridge.send('nobody', [{ type: 'chat' }]), /not paired/);
      await bridgeCall(port, 'POST', '/v1/events', {
        headers: auth(),
        body: { events: [{ type: 'chat', text: 'Hello' }, { nope: 1 }] },
      });
      assert.deepEqual(
        bridge.drain().map((e) => [e.type, e.world, e.pairing]),
        [
          ['paired', 'bell', p.id],
          ['hello', 'bell', p.id],
          ['chat', 'bell', p.id],
        ],
      );
      assert.deepEqual(bridge.drain(), []);
      // The module installs from the bridge: its manifest and a zip Foundry can unpack.
      const manifest = (await bridgeCall(port, 'GET', '/module.json')).body;
      assert.deepEqual(
        [manifest.id, manifest.manifest, manifest.download],
        [
          'waypoint-bridge',
          'http://127.0.0.1:' + port + '/module.json',
          'http://127.0.0.1:' + port + '/waypoint-bridge.zip',
        ],
      );
      const zip = await bridgeCall(port, 'GET', '/waypoint-bridge.zip');
      assert.equal(zip.headers['content-type'], 'application/zip');
      const files = readZip(zip.raw);
      assert.deepEqual(Object.keys(files), ['module.json', 'scripts/waypoint-bridge.js']);
      assert.deepEqual(JSON.parse(files['module.json']), manifest);
      assert.ok(files['scripts/waypoint-bridge.js'].includes("'http://127.0.0.1:" + port + "'"));
      assert.ok(!files['scripts/waypoint-bridge.js'].includes('__WAYPOINT_URL__'));
      new Function(files['scripts/waypoint-bridge.js']);
      // Map images, only to the paired world.
      assert.equal(bridge.putAsset('img1', 'data:image/png;base64,' + PNG), true);
      assert.equal(bridge.putAsset('bad id!', 'data:image/png;base64,' + PNG), false);
      assert.equal(bridge.putAsset('img2', 'data:text/html;base64,PGI+'), false);
      const img = await bridgeCall(port, 'GET', '/v1/asset/img1', { headers: auth() });
      assert.deepEqual(
        [img.headers['content-type'], img.raw.equals(Buffer.from(PNG, 'base64'))],
        ['image/png', true],
      );
      assert.equal((await bridgeCall(port, 'GET', '/v1/asset/img1')).status, 401);
      // Unpairing ends the token.
      assert.equal(bridge.unpair(p.id), true);
      assert.equal((await helloWith(auth())).status, 401);
      assert.equal(saved!.pairings.length, 0);
      // A taken port moves the bridge to the next one.
      const other = new FoundryBridge({ version: '9.9', module: moduleFiles });
      const moved = await other.start(port);
      assert.ok(moved.port > port && moved.port < port + 10, String(moved.port));
      await other.stop();
    } finally {
      await bridge.stop();
    }
    assert.deepEqual([bridge.status().on, saved!.on], [false, false]);
    // The saved pairings and the choice to listen come back with the app.
    const again = new FoundryBridge({ load: () => saved, version: '9.9', module: moduleFiles });
    assert.equal(again.wantsOn, false);
  },
);

/* eslint-disable @typescript-eslint/no-explicit-any */

const goblinEntry = {
  id: 'xmm-goblin-warrior',
  name: 'Goblin Warrior',
  summary: 'Small fey (goblinoid) · CR 1/4',
  body: 'Armor class\n15\n\nHit points\n10 (3d6)\n\nSpeed\n30 ft.\n\nAbility scores\nSTR 8 (-1) · DEX 15 (+2) · CON 10 (+0) · INT 10 (+0) · WIS 8 (-1) · CHA 8 (-1)\n\nSkills\nStealth +6\n\nActions\nScimitar\nMelee Attack Roll: +4, reach 5 ft. Hit: 5 (1d6 + 2) Slashing damage.',
};
const sheetIds = {
  id: (k: string) => foundryId('t:' + k),
  html: (t: string) => '<p>' + t + '</p>',
};

test('a stat block becomes a dnd5e NPC: its numbers, traits, attacks, saves and a hostile token', () => {
  const block = (id: string) => pb.statblocks.find((b) => b.id === id)!;
  const warden = creatureSheet(block('sb_hushman_warden'));
  assert.deepEqual(
    [warden.size, warden.type, warden.alignment, warden.cr, warden.pb, warden.ac, warden.hp],
    ['med', 'humanoid', 'Lawful Neutral', 4, 2, 16, 82],
  );
  assert.deepEqual([warden.hpFormula, warden.init, warden.passive], ['11d8 + 33', 2, 13]);
  assert.deepEqual(warden.movement, { walk: 30 });
  assert.deepEqual(warden.abilities, { str: 17, dex: 14, con: 16, int: 11, wis: 12, cha: 12 });
  assert.deepEqual(warden.saves, { str: 5, con: 5, wis: 3 });
  assert.deepEqual(warden.skills, { ath: 5, itm: 3, prc: 3 });
  assert.deepEqual([warden.languages, warden.languageNotes], [['common'], 'Hesk']);
  const act = (s: typeof warden, name: string) => s.actions.find((a) => a.name === name)!;
  assert.deepEqual(
    warden.actions.slice(0, 6).map((a) => [a.section, a.name]),
    [
      ['trait', 'Pack Tactics'],
      ['trait', 'Silent Hands'],
      ['trait', "Warden's Stone"],
      ['action', 'Multiattack'],
      ['action', 'Silence Maul'],
      ['action', 'Heavy Crossbow'],
    ],
  );
  assert.deepEqual(act(warden, 'Silence Maul').attack, {
    type: 'melee',
    spell: false,
    bonus: 5,
    reach: 5,
    range: null,
    long: null,
  });
  assert.deepEqual(act(warden, 'Silence Maul').damage, [
    { formula: '2d8 + 3', type: 'bludgeoning' },
  ]);
  const bow = act(warden, 'Heavy Crossbow');
  assert.deepEqual(
    [bow.attack!.type, bow.attack!.range, bow.attack!.long, bow.damage],
    ['ranged', 100, 400, [{ formula: '2d10 + 2', type: 'piercing' }]],
  );
  assert.deepEqual(
    [act(warden, 'Expose the Stone').section, act(warden, 'Expose the Stone').perDay],
    ['bonus', 1],
  );

  const singer = creatureSheet(block('sb_drowned_singer'));
  assert.deepEqual(
    [singer.type, singer.ac, singer.hp, singer.hpFormula, singer.movement],
    ['undead', 12, 22, '5d8', { walk: 20, swim: 40 }],
  );
  assert.deepEqual(
    [singer.di, singer.ci, singer.senses, singer.passive],
    [['poison'], ['charmed', 'exhaustion', 'poisoned'], { darkvision: 60 }, 11],
  );
  assert.deepEqual(act(singer, 'Cold Grasp').damage, [
    { formula: '1d6 + 2', type: 'bludgeoning' },
    { formula: '1d6', type: 'cold' },
  ]);
  const wail = act(singer, 'Wail of Names');
  assert.deepEqual(
    [wail.recharge, wail.save, wail.damage],
    [5, { ability: 'wis', dc: 11, half: true }, [{ formula: '2d4', type: 'psychic' }]],
  );

  // Both item shapes (dnd5e before 4.0, and its activities after), with the same ids every time.
  const npc = dnd5eActor(warden, 'Hushman Warden', sheetIds);
  const old = npc.items.v3.find((i) => i.name === 'Silence Maul')!.system as any;
  assert.deepEqual(
    [old.actionType, old.attack.bonus, old.damage.parts],
    ['mwak', '5', [['2d8 + 3', 'bludgeoning']]],
  );
  const maul = npc.items.v4.find((i) => i.name === 'Silence Maul')!.system as any;
  assert.deepEqual(
    Object.values(maul.activities).map((a: any) => [
      a.type,
      a.attack.bonus,
      a.damage.parts[0].number,
      a.damage.parts[0].denomination,
      a.damage.parts[0].bonus,
      a.damage.parts[0].types,
    ]),
    [['attack', '5', 2, 8, '3', ['bludgeoning']]],
  );
  const wailItem = dnd5eActor(singer, 'Drowned Singer', sheetIds).items.v4.find(
    (i) => i.name === 'Wail of Names',
  )!.system as any;
  assert.deepEqual(
    Object.values(wailItem.activities).map((a: any) => [
      a.type,
      a.save.ability,
      a.save.dc.formula,
      a.damage.onSave,
    ]),
    [['save', ['wis'], '11', 'half']],
  );
  assert.deepEqual(wailItem.uses, {
    max: '1',
    spent: 0,
    recovery: [{ period: 'recharge', formula: '5', type: 'recoverAll' }],
  });
  assert.equal((npc.system.attributes as any).ac.flat, 16);
  assert.deepEqual(
    [npc.token.name, npc.token.disposition, npc.token.actorLink, npc.token.width],
    ['Hushman Warden', -1, false, 1],
  );
  assert.deepEqual(
    dnd5eActor(warden, 'Hushman Warden', sheetIds).items.v4.map((i) => i._id),
    npc.items.v4.map((i) => i._id),
  );

  // The rules library's text reads the same way.
  const goblin = creatureSheet({ body: goblinEntry.body, cr: '1/4', summary: goblinEntry.summary });
  assert.deepEqual(
    [goblin.size, goblin.type, goblin.subtype, goblin.cr, goblin.ac, goblin.hp, goblin.hpFormula],
    ['sm', 'fey', 'goblinoid', 0.25, 15, 10, '3d6'],
  );
  assert.deepEqual(
    [goblin.movement, goblin.abilities.dex, goblin.skills],
    [{ walk: 30 }, 15, { ste: 6 }],
  );
  assert.deepEqual(
    goblin.actions.map((a) => [a.name, a.attack?.bonus, a.damage]),
    [['Scimitar', 4, [{ formula: '1d6 + 2', type: 'slashing' }]]],
  );
  const lookout = foundryRulesCreature(goblinEntry, 'Goblin Lookout');
  assert.deepEqual(
    [lookout.name, lookout.folder, lookout.dnd5e!.token.name, lookout._id],
    [
      'Goblin Lookout',
      rulesActorFolder._id,
      'Goblin Lookout',
      foundryId('rules:xmm-goblin-warrior:Goblin Lookout'),
    ],
  );
});

await asyncTest(
  'a fight command brings its actors: the campaign’s stat blocks, else the rules library’s, else a name',
  async () => {
    const asked: string[] = [];
    const cmd = await fightCommand(
      installed,
      'enc-x',
      [
        { name: 'Warden', count: 1, statblock: 'sb_hushman_warden', base: 'Tough Boss' },
        { name: 'Goblin Lookout', count: 2, base: 'Goblin Warrior + Scout' },
        { name: 'Mystery', count: 1, base: 'Nothing Known' },
        { name: 'Crowd', count: 3, base: '' },
      ] as unknown as Parameters<typeof fightCommand>[2],
      async (name) => {
        asked.push(name);
        if (name === 'Goblin Warrior') return goblinEntry as RuleEntry;
        throw Error('Not in the library');
      },
      { notes: { title: 'The gate', tactics: 'Hold the arch.', xp: 450, party: 4 }, scene: 'sc1' },
    );
    const warden = foundryDocId(installed, 'actor:sb_hushman_warden');
    const lookout = foundryRulesCreature(goblinEntry, 'Goblin Lookout')._id;
    assert.deepEqual([cmd.type, cmd.start, cmd.fight], ['combat', true, 'enc-x']);
    // Where each actor came from (a world with its own Goblin Warrior uses that), and the encounter's notes for the
    // copilot.
    assert.deepEqual(
      cmd.creatures.map(({ copilot: _, ...x }) => x),
      [
        { name: 'Warden', count: 1, actor: warden, source: 'statblock', base: 'Tough Boss' },
        {
          name: 'Goblin Lookout',
          count: 2,
          actor: lookout,
          source: 'rules',
          base: 'Goblin Warrior',
        },
        { name: 'Mystery', count: 1, source: 'name', base: 'Nothing Known' },
        { name: 'Crowd', count: 3, source: 'name' },
      ],
    );
    assert.deepEqual(
      [cmd.notes, cmd.scene],
      [{ title: 'The gate', tactics: 'Hold the arch.', xp: 450, party: 4 }, 'sc1'],
    );
    assert.ok(
      cmd.creatures.every(
        (x) =>
          !x.copilot || Object.values(x.copilot).every((v) => (Array.isArray(v) ? v.length : v)),
      ),
    );
    assert.deepEqual(asked, ['Goblin Warrior', 'Nothing Known']);
    assert.deepEqual(
      cmd.bundle.actors.map((a) => [a.name, (a.flags.world as any).waypointCampaign || '']),
      [
        ['Hushman Warden', installed.id],
        ['Goblin Lookout', ''],
      ],
    );
    assert.ok(cmd.bundle.folders.every((f) => f.type === 'Actor'));
    assert.deepEqual(
      cmd.bundle.folders.map((f) => f._id).sort(),
      [cmd.bundle.actors[0].folder, rulesActorFolder._id].sort(),
    );
  },
);

await asyncTest(
  'the Waypoint Bridge module pairs, syncs, shows, talks and runs a fight in a stand-in Foundry',
  async () => {
    let savedZip: Buffer | null = null;
    const link = foundryLink({
      version: '9.9',
      port: 0,
      wait: 150,
      saveZip: async (zip, name) => {
        savedZip = zip;
        return 'C:/Downloads/' + name;
      },
    });
    const api = async (at: string, body?: unknown) =>
      (await link.route({
        path: '/api/foundry/' + at,
        method: body === undefined ? 'GET' : 'POST',
        body: body === undefined ? undefined : JSON.stringify(body),
      }))!.body as any;
    const got: any[] = [];
    const until = async <T>(
      what: string,
      fn: () => T | Promise<T>,
      ms = 5000,
    ): Promise<NonNullable<T>> => {
      const end = Date.now() + ms;
      for (;;) {
        got.push(...(await api('poll')).events);
        const v = await fn();
        if (v) return v as NonNullable<T>;
        if (Date.now() > end) throw Error('Timed out waiting for ' + what);
        await pause(20);
      }
    };
    const result = (seq: number) =>
      until('the answer to ' + seq, () => got.find((e) => e.type === 'result' && e.for === seq));
    const send = async (commands: unknown[]) =>
      (await api('send', { pairing, commands })).seqs as number[];
    const lastCombat = () => got.filter((e) => e.type === 'combat').at(-1);
    let pairing = '';
    try {
      const on = await api('bridge', { on: true });
      assert.equal(on.on, true);
      assert.deepEqual(await api('module', {}), {
        saved: true,
        path: 'C:/Downloads/waypoint-bridge.zip',
      });
      assert.deepEqual(Object.keys(readZip(savedZip!)), [
        'module.json',
        'scripts/waypoint-bridge.js',
      ]);
      const W = mockWorld('http://localhost:30000');
      W.load(moduleFiles(on.url).files['scripts/waypoint-bridge.js']);
      W.Hooks.call('init');
      W.Hooks.call('ready');
      assert.match(W.notes.at(-1)![1], /not paired yet/);
      assert.equal(typeof W.game.modules.get('waypoint-bridge').api.pair, 'function');
      // Pairing is a button for the GM, not a setting: saving the settings form can reload Foundry and lose the dialog.
      const menu = W.game.settings.menus.get('waypoint-bridge.pair');
      assert.deepEqual(
        [menu.name, menu.label, menu.restricted],
        ['Pair with Waypoint', 'Pair', true],
      );
      // The DM makes a code in Waypoint, clicks Pair in Foundry and types it in.
      W.setCode((await api('pair-code', {})).code.code);
      await W.openMenu('waypoint-bridge.pair');
      const st = await until('the world to come online', async () => {
        const s = await api('status');
        return s.pairings[0]?.online && s.pairings[0].hello && s;
      });
      pairing = st.pairings[0].id;
      assert.deepEqual(
        [st.pairings[0].world, st.pairings[0].hello.foundry],
        ['seventh-bell', '13.350'],
      );
      assert.match(W.game.settings.get('waypoint-bridge', 'token'), /^[a-f0-9]{16}\./);
      await until('paired and hello', () =>
        ['paired', 'hello'].every((t) => got.some((e) => e.type === t)),
      );
      await until('the word that it is connected', () =>
        W.notes.some(([l, t]) => l === 'info' && /connected to Waypoint/.test(t)),
      );

      // The first sync: the map image goes over once, when the bridge asks for it.
      const parts = [...liveParts];
      const { bundle, assets } = liveBundle(live, parts, 'T');
      const total = docsOf(bundle).length;
      assert.deepEqual(await api('sync', { pairing, bundle, parts }), {
        need: Object.keys(assets),
      });
      const sent = await api('sync', { pairing, bundle, parts, assets });
      assert.deepEqual([sent.send, sent.same, sent.retire], [total, 0, 0]);
      const r1 = await result(sent.seq);
      assert.deepEqual([r1.ok, r1.error, r1.created, r1.failed], [true, undefined, total, []]);
      const entry = (key: string) =>
        W.store.JournalEntry.contents.find((j) => j.flags.world.waypoint === key);
      assert.equal(entry('page:' + liveSecret.id).ownership.default, NONE);
      assert.equal(entry('page:' + liveKnown.id).ownership.default, OBSERVER);
      assert.equal(entry('mapdm:m1').ownership.default, NONE);
      const scene = W.store.Scene.get(foundryDocId(live, 'scene:m1'));
      assert.equal(scene.background.src, 'waypoint/' + Object.keys(assets)[0] + '.png');
      assert.deepEqual(W.uploads, [
        { path: scene.background.src, size: Buffer.from(PNG, 'base64').length, type: 'image/png' },
      ]);
      assert.deepEqual(
        scene.notes.contents.map((n: any) => n.text),
        ['Dock', 'Lighthouse', 'Old gate'],
      );
      for (const n of scene.notes.contents)
        assert.equal(W.store.JournalEntry.get(n.entryId).ownership.default, OBSERVER);
      // Nothing changed, nothing sent.
      await until(
        'the world to report',
        async () => (await api('status')).pairings[0].docs === total,
      );
      assert.deepEqual(await api('sync', { pairing, bundle, parts }), {
        seq: 0,
        send: 0,
        same: total,
        retire: 0,
      });

      // The DM gives the scene a grid and puts it in the scene bar; Waypoint changes keep both.
      scene.navigation = true;
      scene.grid = { type: 1, size: 70 };
      const changed = structuredClone(live);
      const cm = memoryOf(changed);
      cm.pages = cm.pages
        .filter((p) => p.id !== liveSecret.id)
        .map((p) => (p.id === liveKnown.id ? { ...p, body: 'The dock is **busy**.' } : p));
      cm.maps = cm.maps!.map((m) => ({
        ...m,
        title: 'Harbour at night',
        pins: m.pins.filter((p) => p.id !== 'p3'),
      }));
      const s2 = await api('sync', {
        pairing,
        bundle: liveBundle(changed, parts, 'T2').bundle,
        parts,
      });
      assert.equal(s2.retire, 1);
      const r2 = await result(s2.seq);
      assert.deepEqual([r2.ok, r2.retired, r2.failed], [true, 1, []]);
      const gone = W.store.JournalEntry.get(foundryDocId(live, 'page:' + liveSecret.id));
      assert.deepEqual(
        [
          gone.ownership.default,
          gone.flags.world.waypointRetired,
          gone.flags.world.waypoint,
          W.store.Folder.get(gone.folder).name,
        ],
        [NONE, true, 'page:' + liveSecret.id, 'Removed from Waypoint'],
      );
      assert.equal(
        entry('page:' + liveKnown.id).pages.contents[0].text.content,
        '<p>The dock is <strong>busy</strong>.</p>',
      );
      assert.deepEqual(
        [scene.name, scene.navigation, scene.grid.type],
        ['Harbour at night', true, 1],
      );
      assert.deepEqual(
        scene.notes.contents.map((n: any) => n.text),
        ['Dock', 'Old gate'],
      );
      assert.equal(W.uploads.length, 1);

      // Show a handout to everyone; Foundry refuses to show a GM-only entry too.
      const [show, refuse] = await send([
        { type: 'show', id: foundryDocId(live, 'handout:h1') },
        { type: 'show', id: foundryDocId(live, 'mapdm:m1') },
      ]);
      assert.equal((await result(show)).ok, true);
      assert.match((await result(refuse)).error, /Players cannot see/);
      assert.deepEqual(W.shown, [foundryDocId(live, 'handout:h1')]);
      const [map] = await send([{ type: 'scene', id: scene.id, activate: true }]);
      assert.equal((await result(map)).shown, 'Harbour at night');
      assert.deepEqual(W.activated, [scene.id]);

      // Chat both ways; Waypoint's own lines don't come back to it.
      const [, whisper] = await send([
        { type: 'chat', text: 'The bell <tolls>.', alias: 'Narrator' },
        { type: 'chat', text: 'Only you.', whisper: true },
      ]);
      await result(whisper);
      assert.deepEqual(
        W.messages.map(({ msg }) => [msg.content, msg.speaker, msg.whisper]),
        [
          ['<p>The bell &lt;tolls&gt;.</p>', { alias: 'Narrator' }, []],
          ['<p>Only you.</p>', { alias: 'Gamemaster' }, ['gm1']],
        ],
      );
      await W.say('Sam', 'I search the <em>crates</em>.');
      await W.say('Sam', '', {
        flavor: 'Perception check',
        rolls: [{ formula: '1d20 + 3', total: 17 }],
      });
      const [roll] = await send([{ type: 'roll', formula: '2d6+1', flavor: 'Falling rocks' }]);
      const rolled = await result(roll);
      assert.deepEqual([rolled.total, rolled.formula, rolled.dice], [7, '2d6+1', [[3, 3]]]);
      assert.equal(W.messages.at(-1)!.msg.rollMode, 'gmroll');
      const chats = got.filter((e) => e.type === 'chat');
      assert.equal(chats.length, 2);
      const logged = addFoundryLog(
        live,
        chats.map((e) => logEntryFrom(e, 'session-1')!),
      );
      assert.deepEqual(
        foundryOf(logged).log.map((l) => [l.who, l.text, l.roll ?? '', l.sessionId]),
        [
          ['Sam', 'I search the crates.', '', 'session-1'],
          ['Sam', 'Perception check', '1d20 + 3 = 17', 'session-1'],
        ],
      );
      assert.equal(foundryOf(addFoundryLog(logged, [logEntryFrom(chats[0])!])).log.length, 2);

      // A fight: Waypoint's creature as hidden tokens on the viewed scene (rolled), one Foundry doesn't have, and the
      // party's token. The synced actor is a full dnd5e NPC: items with activities (this world runs dnd5e 5) and a token.
      const beast = bundle.actors[0];
      const synced = W.store.Actor.get(beast._id);
      assert.deepEqual(
        synced.items.contents.map((i: any) => i.name),
        beast.dnd5e!.items.v4.map((i) => i.name),
      );
      assert.ok(
        synced.items.contents.every((i: any) => i.system.activities && !i.system.actionType),
      );
      assert.deepEqual(
        [
          synced.prototypeToken.name,
          synced.prototypeToken.disposition,
          synced.system.details.biography.value,
        ],
        [beast.name, -1, beast.biography],
      );
      const fightOne = {
        type: 'combat',
        fight: 'enc-1',
        creatures: [
          { name: beast.name, actor: beast._id, count: 2 },
          { name: 'Bandit', count: 1 },
        ],
        start: true,
      };
      const [fight] = await send([fightOne]);
      const fr = await result(fight);
      assert.deepEqual(
        [fr.ok, fr.combatants, fr.missing, fr.rolled, fr.placed, fr.made, fr.scene],
        [true, 4, ['Bandit'], true, 2, 0, 'Tavern'],
      );
      const tavern = W.store.Scene.get('tavern0000000000');
      const tokensOf = (f: string) =>
        tavern.tokens.contents.filter((t: any) => t.flags?.world?.waypointFight === f);
      const placed = tokensOf('enc-1');
      assert.deepEqual(
        placed.map((t: any) => [
          t.name,
          t.hidden,
          t.actorId,
          t.disposition,
          t.flags.world.waypointSlot,
        ]),
        [
          [beast.name + ' 1', true, beast._id, -1, beast.name + '#0'],
          [beast.name + ' 2', true, beast._id, -1, beast.name + '#1'],
        ],
      );
      // Side by side on the grid, in the middle of the scene.
      const side = synced.prototypeToken.width;
      assert.equal(placed[1].x - placed[0].x, 100 * side);
      assert.ok(
        placed.every((t: any) => t.x % 100 === 0 && t.y % 100 === 0 && Math.abs(t.x - 1000) <= 300),
      );
      // Round 1 waits for the players' initiative, then starts at the top of the order.
      const waiting = await until(
        'the unstarted fight',
        () => lastCombat()?.active && lastCombat(),
      );
      assert.equal(waiting.started, false);
      assert.deepEqual(fr.waiting, ['Wren']);
      const wrenTurn = W.game.combat.combatants.contents.find((x: any) => x.name === 'Wren');
      await W.game.combat.updateEmbeddedDocuments('Combatant', [
        { _id: wrenTurn.id, initiative: 3 },
      ]);
      const tracker = await until('the tracker', () => lastCombat()?.started && lastCombat());
      assert.deepEqual(
        tracker.combatants.map((c: any) => [c.name, c.hidden, c.player, c.current, c.initiative]),
        [
          [beast.name + ' 1', true, false, true, 20],
          [beast.name + ' 2', true, false, false, 19],
          ['Bandit', true, false, false, 18],
          ['Wren', false, true, false, 3],
        ],
      );
      assert.deepEqual(tracker.combatants[3].hp, { value: 9, max: 12 });
      // Damage and a condition on one token come back; its twin keeps its own hit points.
      const full = synced.system.attributes.hp.max;
      assert.deepEqual(tracker.combatants[0].hp, { value: full, max: full });
      placed[0].actor.system.attributes.hp.value = full - 5;
      placed[0].actor.statuses.add('prone');
      W.Hooks.call('updateActorDelta', {}, {}, {}, 'gm1');
      const hurt = await until(
        'the damage',
        () => lastCombat()?.combatants?.[0]?.conditions?.includes('prone') && lastCombat(),
      );
      assert.deepEqual(
        hurt.combatants.map((c: any) => [c.hp?.value ?? null, c.conditions]),
        [
          [full - 5, ['prone']],
          [full, []],
          [null, []],
          [9, []],
        ],
      );
      const [next] = await send([{ type: 'turn', action: 'next' }]);
      await result(next);
      await until('the next turn', () => lastCombat()?.combatants?.[1]?.current);
      const [end] = await send([{ type: 'turn', action: 'end' }]);
      await result(end);
      await until('the fight to end', () => lastCombat()?.active === false);
      // The same encounter again uses its tokens; a rules library creature it brings is made first, in its folder.
      const goblin = foundryRulesCreature(goblinEntry, 'Goblin Lookout');
      const [again] = await send([
        {
          ...fightOne,
          creatures: [
            ...fightOne.creatures,
            { name: 'Goblin Lookout', actor: goblin._id, count: 1 },
          ],
          bundle: { folders: [rulesActorFolder], actors: [goblin] },
        },
      ]);
      const ar = await result(again);
      assert.deepEqual(
        [ar.ok, ar.combatants, ar.placed, ar.made, ar.missing],
        [true, 5, 1, 1, ['Bandit']],
      );
      assert.deepEqual(
        tokensOf('enc-1').map((t: any) => t.name),
        [beast.name + ' 1', beast.name + ' 2', 'Goblin Lookout'],
      );
      const madeGoblin = W.store.Actor.get(goblin._id);
      assert.deepEqual(
        [
          madeGoblin.folder,
          W.store.Folder.get(rulesActorFolder._id).name,
          madeGoblin.items.contents.length,
        ],
        [rulesActorFolder._id, 'Waypoint rules library', 1],
      );
      await until(
        'the second fight',
        () => lastCombat()?.active && lastCombat()?.combatants?.length === 5,
      );
      const [end2] = await send([{ type: 'turn', action: 'end' }]);
      await result(end2);
      await until('the second fight to end', () => lastCombat()?.active === false);
      const [none] = await send([{ type: 'turn', action: 'next' }]);
      assert.match((await result(none)).error, /No fight/);
      // Reveal shows a fight's hidden tokens; Pause and Unpause reach Foundry; its own sounds play from Waypoint.
      assert.ok(tokensOf('enc-1').every((t: any) => t.hidden));
      const [revealIt] = await send([{ type: 'reveal', fight: 'enc-1' }]);
      assert.equal((await result(revealIt)).shown, 3);
      assert.ok(tokensOf('enc-1').every((t: any) => !t.hidden));
      const [unpauseIt] = await send([{ type: 'pause', paused: false }]);
      assert.deepEqual([(await result(unpauseIt)).paused, W.game.paused], [false, false]);
      const effects = await W.CONFIG.Playlist.documentClass.create({
        name: 'Effects',
        mode: -1,
      });
      const [bellSound] = await effects.createEmbeddedDocuments('PlaylistSound', [
        { name: 'Bell toll', path: 'sounds/bell.ogg' },
      ]);
      const [soundList] = await send([{ type: 'sounds' }]);
      assert.deepEqual(
        (await result(soundList)).sounds.find((x: any) => x.id === bellSound.id),
        {
          playlist: effects.id,
          list: 'Effects',
          board: true,
          id: bellSound.id,
          name: 'Bell toll',
          playing: false,
        },
      );
      const [playIt] = await send([{ type: 'playsound', playlist: effects.id, id: bellSound.id }]);
      const played = await result(playIt);
      assert.deepEqual([played.playing, played.name, bellSound.playing], [true, 'Bell toll', true]);

      // A creature dragged from Waypoint onto the map: the drag carries only an id, Waypoint keeps the actor for the
      // module, and the drop makes the actor and a token where it landed, snapped to the grid, ready to roll. The
      // second of it is numbered, Alt hides it, and in a running fight it joins.
      W.setCanvas({ scene: tavern });
      const archer = await fightCommand(
        live,
        '',
        [{ name: 'Goblin Archer', base: 'Goblin', cr: '1/4', count: 1 }],
        async () => goblinEntry as RuleEntry,
      );
      assert.deepEqual(
        await api('drop', {
          id: 'drag1',
          drop: { creatures: archer.creatures, bundle: archer.bundle },
        }),
        { kept: true },
      );
      assert.match((await api('drop', { id: 'bad id!', drop: {} })).error, /no id/);
      const dropped = (id: string, name: string, x: number, y: number, keys = {}) =>
        W.Hooks.call(
          'dropCanvasData',
          {},
          { type: 'WaypointCreature', id, name, x, y },
          { altKey: false, shiftKey: false, ...keys },
        );
      const archers = () =>
        tavern.tokens.contents.filter((t: any) => /^Goblin Archer/.test(t.name));
      assert.equal(dropped('drag1', 'Goblin Archer', 1234, 567), false);
      await until('the dropped token', () => archers().length === 1);
      const archerActor = W.store.Actor.get(archer.bundle.actors[0]._id);
      assert.deepEqual(
        [
          archers()[0].x,
          archers()[0].y,
          archers()[0].hidden,
          archers()[0].actorId,
          archers()[0].disposition,
        ],
        [1200, 500, false, archerActor.id, -1],
      );
      assert.equal(archerActor.folder, rulesActorFolder._id);
      dropped('drag1', 'Goblin Archer', 300, 300, { altKey: true });
      await until('the second archer', () => archers().length === 2);
      assert.deepEqual(
        archers().map((t: any) => [t.name, t.hidden]),
        [
          ['Goblin Archer', false],
          ['Goblin Archer 2', true],
        ],
      );
      assert.equal(W.store.Actor.contents.filter((a: any) => a.name === 'Goblin Archer').length, 1);
      // Waypoint's reason, when it could not get the creature ready.
      await api('drop', {
        id: 'drag2',
        drop: { error: 'No exact stat block for “Ghoul” is installed.' },
      });
      dropped('drag2', 'Ghoul', 0, 0);
      await until('the warning', () =>
        W.notes.some(
          ([l, t]) => l === 'warn' && /Waypoint: No exact stat block for “Ghoul”/.test(t),
        ),
      );
      // A dropped creature joins the fight on this scene.
      const [third] = await send([
        {
          type: 'combat',
          fight: 'enc-3',
          creatures: [{ name: beast.name, actor: beast._id, count: 1 }],
        },
      ]);
      await result(third);
      dropped('drag1', 'Goblin Archer', 600, 600);
      await until('the archer to join', () =>
        W.game.combat?.combatants.contents.some((c: any) => c.name === 'Goblin Archer 3'),
      );
      await until('the GM to be told', () =>
        W.notes.some(([l, t]) => l === 'info' && /Goblin Archer 3 joins the fight/.test(t)),
      );
      const [end3] = await send([{ type: 'turn', action: 'end' }]);
      await result(end3);
      // A creature with its own token picture: the picture goes over with the drag, into waypoint/tokens, once.
      const pictured: Campaign = {
        ...live,
        memory: {
          ...memoryOf(live),
          tokens: [
            { id: 'art1', name: 'Goblin', image: 'data:image/png;base64,' + PNG, updated: 'T' },
          ],
        },
      };
      const archer2 = await fightCommand(
        pictured,
        '',
        [{ name: 'Goblin Archer', base: 'Goblin', cr: '1/4', count: 1 }],
        async () => goblinEntry as RuleEntry,
      );
      const art = archer2.creatures[0].art!;
      assert.deepEqual(Object.keys(archer2.assets || {}), [art.id]);
      const uploads = W.uploads.length;
      for (const id of ['drag3', 'drag4']) {
        await api('drop', {
          id,
          drop: { creatures: archer2.creatures, bundle: archer2.bundle, assets: archer2.assets },
        });
        dropped(id, 'Goblin Archer', 900, 900);
      }
      await until(
        'the pictured archers',
        () =>
          archers().filter((t: any) => t.texture?.src === 'waypoint/tokens/' + art.name).length ===
          2,
      );
      assert.deepEqual(
        W.uploads.slice(uploads).map((u: any) => u.path),
        ['waypoint/tokens/' + art.name],
      );
      // A map, handout or page dragged from Waypoint's Show in Foundry button: the map becomes the players' scene,
      // the handout opens for each of them.
      const activated = W.activated.length;
      await api('drop', {
        id: 'show1',
        drop: { show: { type: 'scene', id: scene.id, activate: true } },
      });
      W.Hooks.call(
        'dropCanvasData',
        {},
        { type: 'WaypointShow', id: 'show1', name: 'Harbour' },
        {},
      );
      await until(
        'the map shown',
        () => W.activated.length > activated && W.activated.at(-1) === scene.id,
      );
      const letter = entry('handout:h1');
      await api('drop', { id: 'show2', drop: { show: { type: 'show', id: letter.id } } });
      assert.equal(
        W.Hooks.call(
          'dropCanvasData',
          {},
          { type: 'WaypointShow', id: 'show2', name: 'A letter' },
          {},
        ),
        false,
      );
      await until('the letter shown', () => W.shown.at(-1) === letter.id);
      await api('drop', {
        id: 'show3',
        drop: { error: 'That world is not open in Foundry right now.' },
      });
      W.Hooks.call(
        'dropCanvasData',
        {},
        { type: 'WaypointShow', id: 'show3', name: 'A letter' },
        {},
      );
      await until('the show warning', () =>
        W.notes.some(([l, t]) => l === 'warn' && /Waypoint: That world is not open/.test(t)),
      );
      // Tokens to the map: the encounter's tokens go out with no fight, once; running it then uses them.
      const wolves = [{ name: beast.name, actor: beast._id, count: 2 }];
      const staged = () =>
        tavern.tokens.contents.filter((t: any) => t.flags?.world?.waypointFight === 'enc-5');
      const [put] = await send([
        { type: 'combat', fight: 'enc-5', place: true, creatures: wolves },
      ]);
      const putR = await result(put);
      assert.deepEqual([putR.placed, putR.already, putR.scene], [2, 0, tavern.name]);
      assert.equal(W.game.combat, null);
      assert.deepEqual(
        staged().map((t: any) => t.hidden),
        [true, true],
      );
      const [putAgain] = await send([
        { type: 'combat', fight: 'enc-5', place: true, creatures: wolves },
      ]);
      const againR = await result(putAgain);
      assert.deepEqual([againR.placed, againR.already], [0, 2]);
      const [run5] = await send([{ type: 'combat', fight: 'enc-5', creatures: wolves }]);
      await result(run5);
      const ids = staged().map((t: any) => t.id);
      await until('the staged tokens in the fight', () =>
        ids.every((id: string) =>
          W.game.combat?.combatants.contents.some((c: any) => c.tokenId === id),
        ),
      );
      assert.equal(staged().length, 2);
      const [end5] = await send([{ type: 'turn', action: 'end' }]);
      await result(end5);
      W.setCanvas(null);

      // Pins: moving a shared pin's note in Foundry moves the pin; a note the GM adds comes in for the DM to take.
      const dock = scene.notes.contents.find((n: any) => n.text === 'Dock');
      assert.equal(dock.flags.world.waypoint, 'pin:m1:p1');
      await dock.update({ x: 250, y: 400 }, {});
      const moved = await until('the pin move', () => got.find((e) => e.type === 'pin'));
      assert.deepEqual(
        [moved.key, moved.campaign, moved.x, moved.y],
        ['pin:m1:p1', live.id, 0.25, 0.5],
      );
      const movedPin = memoryOf(moveFoundryPin(live, moved)).maps![0].pins[0];
      assert.deepEqual([movedPin.id, movedPin.x, movedPin.y], ['p1', 0.25, 0.5]);
      assert.equal(moveFoundryPin(live, { ...moved, campaign: 'other' }), live);
      await scene.createEmbeddedDocuments(
        'Note',
        [{ _id: 'gmNote0000000000', text: 'Hidden stair', x: 600, y: 200, flags: {} }],
        { keepId: true },
      );
      const added = await until('the new note', () => got.find((e) => e.type === 'note'));
      assert.deepEqual(
        [added.id, added.scene, added.map, added.campaign, added.text, added.x, added.y],
        ['gmNote0000000000', scene.id, 'm1', live.id, 'Hidden stair', 0.6, 0.25],
      );
      const offered = addFoundryPin(live, added);
      const offer = foundryOf(offered).pins![0];
      assert.equal(foundryOf(addFoundryPin(offered, added)).pins!.length, 1);
      const took = resolveFoundryPin(offered, offer.id, 'party');
      const newPin = memoryOf(took.campaign).maps![0].pins.at(-1)!;
      assert.deepEqual(
        [
          newPin.id,
          newPin.label,
          newPin.x,
          newPin.y,
          newPin.shared,
          foundryOf(took.campaign).pins!.length,
        ],
        ['fvtt-gmNote0000000000', 'Hidden stair', 0.6, 0.25, true, 0],
      );
      const forDm = memoryOf(resolveFoundryPin(offered, offer.id, 'dm').campaign).maps![0].pins;
      assert.deepEqual(
        [forDm.at(-1)!.id, forDm.at(-1)!.shared],
        ['fvtt-dm-gmNote0000000000', false],
      );
      assert.equal(
        memoryOf(resolveFoundryPin(offered, offer.id, null).campaign).maps![0].pins.length,
        4,
      );
      // The next sync makes the GM's own note that pin rather than adding another. One that was already on its way when
      // the pin was made, and doesn't have it, leaves the note alone.
      for (const [c, key] of [
        [offered, undefined],
        [took.campaign, 'pin:m1:' + newPin.id],
      ] as const) {
        const { bundle } = liveBundle(c, parts, 'T');
        const s = await api('sync', { pairing, bundle, parts, full: true });
        assert.deepEqual((await result(s.seq)).failed, []);
        assert.deepEqual(
          scene.notes.contents
            .filter((n: any) => n.text === 'Hidden stair')
            .map((n: any) => [n.id, n.flags.world?.waypoint]),
          [['gmNote0000000000', key]],
        );
      }
      // An older Waypoint tags the note itself.
      const [tag, badTag] = await send([
        { type: 'tag', scene: scene.id, id: 'gmNote0000000000', key: 'pin:m1:' + newPin.id },
        { type: 'tag', scene: scene.id, id: 'gmNote0000000000', key: 'page:x' },
      ]);
      assert.equal((await result(tag)).ok, true);
      assert.match((await result(badTag)).error, /not a Waypoint pin/);
      assert.equal(scene.notes.get('gmNote0000000000').flags.world.waypoint, 'pin:m1:' + newPin.id);
      assert.equal(got.filter((e) => e.type === 'pin').length, 1);

      // The party comes from Foundry's player characters, with who plays them.
      const [chars] = await send([{ type: 'characters' }]);
      const heroes = (await result(chars)).characters;
      assert.deepEqual(heroes, [
        {
          id: 'pcWren0000000000',
          name: 'Wren',
          player: 'Sam',
          level: 3,
          classes: 'Rogue 3',
          ac: 15,
          hp: 12,
          assigned: true,
        },
        {
          id: 'pcBuilder0000000',
          name: 'Character Creator',
          player: '',
          level: 1,
          classes: '',
          ac: 10,
          hp: 0,
          assigned: false,
        },
      ]);
      // What the party got at wrap-up goes onto the sheets: gold added, items given (the world's copy when there is
      // one), Heroic Inspiration ticked; a name with no sheet is reported, not guessed.
      const reward = rewardCommand([
        {
          id: 'r1',
          sessionId: 's1',
          character: 'fvtt-pcWren0000000000',
          name: 'Wren',
          gp: 12,
          items: 'potion of healing, the ferryman’s oar',
          inspiration: 'Gained',
        },
        {
          id: 'r2',
          sessionId: 's1',
          character: 'x',
          name: 'Nobody',
          gp: 3,
          items: '',
          inspiration: '',
        },
        {
          id: 'r3',
          sessionId: 's1',
          character: 'y',
          name: 'Sent',
          gp: 3,
          items: '',
          inspiration: '',
          sent: 'yesterday',
        },
      ]);
      assert.equal(reward.list.length, 2);
      const [given] = await send([reward]);
      const gave = await result(given);
      assert.equal(gave.ok, true, gave.error);
      assert.deepEqual(gave.done, [
        { name: 'Wren', gp: 17, items: 2, inspiration: true },
        { name: 'Nobody', missing: true },
      ]);
      const wrenSheet = W.game.actors.get('pcWren0000000000');
      assert.equal(wrenSheet.system.currency.gp, 17);
      assert.equal(wrenSheet.system.attributes.inspiration, true);
      assert.equal(wrenSheet.system.attributes.hp.value, 9);
      const newItems = wrenSheet.items.contents.filter((i: any) => i.flags?.world?.waypointReward);
      assert.deepEqual(
        newItems.map((i: any) => [i.name, i.type, i.folder]),
        [
          ['Potion of Healing', 'consumable', undefined],
          ['the ferryman’s oar', 'loot', undefined],
        ],
      );
      assert.ok(newItems.every((i: any) => /^[A-Za-z0-9]{16}$/.test(i._id)));
      const [spend] = await send([
        {
          type: 'rewards',
          list: [{ actor: '', name: 'wren', gp: -40, items: [], inspiration: false }],
        },
      ]);
      assert.deepEqual((await result(spend)).done, [
        { name: 'Wren', gp: 0, items: 0, inspiration: false },
      ]);
      assert.equal(wrenSheet.system.attributes.inspiration, false);

      // Waypoint ticks only the players' own characters; an older module doesn't say, so all of its count.
      const mine = foundryCharacters(heroes).filter((h) => h.assigned);
      assert.deepEqual(
        mine.map((h) => h.name),
        ['Wren'],
      );
      assert.equal(foundryCharacters([{ id: 'a', name: 'Old' }])[0].assigned, true);
      const before = (memoryOf(live).roster || []).length;
      const party = memoryOf(importFoundryCharacters(live, mine)).roster!;
      assert.equal(party.length, before + 1);
      const wren = party.at(-1)!;
      assert.deepEqual(
        [wren.id, wren.name, wren.player, wren.level, wren.notes],
        ['fvtt-pcWren0000000000', 'Wren', 'Sam', 3, 'From Foundry: Rogue 3 · AC 15 · 12 hp.'],
      );
      const levelled = memoryOf(
        importFoundryCharacters({ ...live, memory: { ...memoryOf(live), roster: party } }, [
          { ...mine[0], level: 4 },
        ]),
      ).roster!;
      assert.deepEqual(
        [levelled.length, levelled.at(-1)!.level, levelled.at(-1)!.id],
        [before + 1, 4, wren.id],
      );

      // An edit in Foundry to a page Waypoint made comes back for the DM to accept; sync's own updates don't.
      assert.equal(got.filter((e) => e.type === 'page').length, 0);
      const knownEntry = entry('page:' + liveKnown.id);
      await knownEntry.updateEmbeddedDocuments(
        'JournalEntryPage',
        [
          {
            _id: knownEntry.pages.contents[0].id,
            text: { content: '<p>The dock is <em>quiet</em>.</p>' },
          },
        ],
        {},
      );
      const edited = await until('the edit', () => got.find((e) => e.type === 'page'));
      assert.deepEqual([edited.key, edited.campaign], ['page:' + liveKnown.id + ':text', live.id]);
      const withEdit = addFoundryEdit(changed, edited);
      const edit = foundryOf(withEdit).edits[0];
      assert.equal(edit.key, edited.key);
      const accepted = resolveFoundryEdit(withEdit, edit.id, true, 'T3');
      const page = memoryOf(accepted).pages.find((p) => p.id === liveKnown.id)!;
      assert.deepEqual(
        [page.body, page.history[0].body, page.updated, foundryOf(accepted).edits.length],
        ['The dock is *quiet*.', 'The dock is **busy**.', 'T3', 0],
      );
      const dismissed = resolveFoundryEdit(withEdit, edit.id, false);
      assert.equal(
        memoryOf(dismissed).pages.find((p) => p.id === liveKnown.id)!.body,
        'The dock is **busy**.',
      );
      assert.equal(foundryOf(dismissed).edits.length, 0);
      assert.equal(foundryOf(addFoundryEdit(accepted, edited)).edits.length, 0);
      assert.equal(foundryOf(addFoundryEdit({ ...changed, id: 'other' }, edited)).edits.length, 0);

      // The DM's own Foundry journals come into the wiki, players' ones as Party knows.
      await W.create('JournalEntry', {
        _id: 'dmOwnEntry000000',
        name: 'Rumours',
        ownership: { default: 2 },
        flags: {},
        pages: [
          {
            _id: 'pg1',
            name: 'Rumours',
            type: 'text',
            text: { content: '<p>The <strong>bell</strong> rang twice.</p>' },
          },
          { _id: 'pg2', name: 'Sketch', type: 'image', src: 'x.png' },
        ],
      });
      await W.create('JournalEntry', {
        _id: 'dmSecret00000000',
        name: 'Twist',
        ownership: { default: 0 },
        flags: {},
        pages: [
          { _id: 'pg3', name: 'Notes', type: 'text', text: { content: '<p>The abbess lies.</p>' } },
        ],
      });
      const [list] = await send([{ type: 'list' }]);
      const listed = await result(list);
      assert.deepEqual(
        listed.entries.map((e: any) => [e.name, e.players, e.pages.length]),
        [
          ['Rumours', true, 1],
          ['Twist', false, 1],
        ],
      );
      const imported = importFoundryEntries(changed, listed.entries, 'T4');
      const brought = (id: string) =>
        memoryOf(imported).pages.find((p) => p.id === 'foundry-' + id)!;
      assert.deepEqual(
        [brought('dmOwnEntry000000').body, brought('dmOwnEntry000000').visibility],
        ['The **bell** rang twice.', 'Party knows'],
      );
      assert.deepEqual(
        [brought('dmSecret00000000').body, brought('dmSecret00000000').visibility],
        ['## Notes\n\nThe abbess lies.', 'DM only'],
      );
      assert.ok(wikiPage.safeParse(brought('dmOwnEntry000000')).success);
      // The same entry again changes nothing; one rewritten in either place keeps the wiki's text in its history.
      assert.deepEqual(
        memoryOf(importFoundryEntries(imported, listed.entries, 'T5')).pages,
        memoryOf(imported).pages,
      );
      const reworded: Campaign = {
        ...imported,
        memory: {
          ...memoryOf(imported),
          pages: memoryOf(imported).pages.map((p) =>
            p.id === 'foundry-dmOwnEntry000000' ? { ...p, body: 'The bell never rang.' } : p,
          ),
        },
      };
      const back = memoryOf(importFoundryEntries(reworded, listed.entries, 'T5')).pages.find(
        (p) => p.id === 'foundry-dmOwnEntry000000',
      )!;
      assert.deepEqual(
        [back.body, back.updated, back.history.map((h) => [h.body, h.date])],
        ['The **bell** rang twice.', 'T5', [['The bell never rang.', 'T4']]],
      );
      assert.ok(wikiPage.safeParse(back).success);

      // Waypoint sends only the commands it knows.
      assert.match(
        (await api('send', { pairing, commands: [{ type: 'eval', code: '1' }] })).error,
        /Nothing/,
      );
      // Unpairing in Waypoint ends the link; the module asks to pair again.
      await api('unpair', { pairing });
      await until('the module to notice', () =>
        W.notes.some(([, t]) => /no longer knows this world/.test(t)),
      );
      assert.equal(W.game.settings.get('waypoint-bridge', 'token'), '');
      assert.equal((await api('status')).pairings.length, 0);
      assert.equal((await api('bridge', { on: false })).on, false);
    } finally {
      await link.stop();
    }
  },
);

await asyncTest(
  'the pairing is kept with the GM’s Foundry user, and one an earlier version kept in the browser moves there',
  async () => {
    const g = globalThis as any;
    const had = {
      CONST: Object.getOwnPropertyDescriptor(g, 'CONST'),
      localStorage: Object.getOwnPropertyDescriptor(g, 'localStorage'),
    };
    const kept = new Map<string, string>([['waypoint-bridge.token', JSON.stringify('old-token')]]);
    Object.defineProperty(g, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => kept.get(k) ?? null,
        removeItem: (k: string) => void kept.delete(k),
      },
    });
    // Nothing listens here, so the world runs the core it came with and stays offline.
    const script = moduleFiles('http://127.0.0.1:9').files['scripts/waypoint-bridge.js'];
    const world = async (scopes: boolean) => {
      if (scopes) g.CONST = { SETTING_SCOPES: { CLIENT: 'client', USER: 'user', WORLD: 'world' } };
      else delete g.CONST;
      const W = mockWorld('http://localhost:30000');
      W.load(script);
      W.Hooks.call('init');
      W.Hooks.call('ready');
      const api = await (async () => {
        for (let i = 0; i < 100; i++) {
          const a = W.game.modules.get('waypoint-bridge').api;
          if (a) return a;
          await pause(10);
        }
        throw Error('The module did not start');
      })();
      return { W, api };
    };
    try {
      // Foundry 13 and newer: on the user, and the browser's copy moves over once.
      const a = await world(true);
      assert.equal(a.W.game.settings.scopeOf('waypoint-bridge', 'token'), 'user');
      assert.equal(a.W.game.settings.get('waypoint-bridge', 'token'), 'old-token');
      assert.equal(a.api.status().paired, true);
      assert.equal(kept.has('waypoint-bridge.token'), false);
      await a.W.game.settings.set('waypoint-bridge', 'token', '');
      a.api.reconnect();
      // Foundry 12: in the browser, as before.
      kept.set('waypoint-bridge.token', JSON.stringify('old-token'));
      const b = await world(false);
      assert.equal(b.W.game.settings.scopeOf('waypoint-bridge', 'token'), 'client');
      assert.equal(kept.has('waypoint-bridge.token'), true);
      b.api.reconnect();
    } finally {
      for (const [k, v] of Object.entries(had)) {
        delete g[k];
        if (v) Object.defineProperty(g, k, v);
      }
    }
  },
);

// The Waypoint Director (lib/foundry-director): what Waypoint sends the table, and what the table's clicks change.
test('the Director brief has the session, scenes, pages and clocks, and the table’s clicks change the campaign once', () => {
  const s = currentSessionOf(live)!;
  assert.ok(s, 'the campaign has a session');
  const m0 = memoryOf(live);
  const other = m0.pages.find((p) => p.id !== liveSecret.id && p.id !== liveKnown.id)!;
  // A page with a clock, and a planned page the party hasn't met yet.
  const c0: Campaign = {
    ...live,
    memory: {
      ...m0,
      pages: m0.pages.map((p) =>
        p.id === liveKnown.id
          ? { ...p, clock: { progress: 5, stakes: 'The bell falls.' } }
          : p.id === other.id
            ? { ...p, status: 'Planned' as const, visibility: 'DM only' as const }
            : p,
      ),
    },
  };
  const b = directorBrief(c0, 'T');
  assert.deepEqual(
    [b.v, b.at, b.campaign.id, b.session!.id, b.session!.n, b.session!.started],
    [1, 'T', live.id, s.id, live.sessions.indexOf(s) + 1, ''],
  );
  assert.ok(b.plays.length <= 8);
  // The harbour sounds like the coast; the DM's own pick (or none) wins.
  assert.equal(b.scenes.m1.ambience, 'coast');
  assert.equal(
    directorBrief(setFoundry(c0, { ambience: { m1: 'tavern' } })).scenes.m1.ambience,
    'tavern',
  );
  assert.equal(directorBrief(setFoundry(c0, { ambience: { m1: '' } })).scenes.m1.ambience, '');
  assert.equal(
    directorBrief(setFoundry(c0, { session: { id: s.id, started: 'S' } })).session!.started,
    'S',
  );
  assert.deepEqual(
    b.scenes.m1.pins.map((p) => [p.label, p.pageId ?? '', p.note, p.shared]),
    [
      ['Dock', liveKnown.id, '', true],
      ['Smugglers’ cave', '', 'The cult hides here.', false],
      ['Lighthouse', '', 'Tall.', true],
      ['Old gate', liveSecret.id, '', true],
    ],
  );
  // Pinned pages come first; the DM-only ones say so.
  assert.deepEqual(Object.keys(b.pages).slice(0, 2).sort(), [liveKnown.id, liveSecret.id].sort());
  assert.deepEqual([b.pages[liveSecret.id].dmOnly, b.pages[liveKnown.id].dmOnly], [true, false]);
  assert.deepEqual([b.words, b.markers], [ambienceWords, [...markerKinds]]);
  assert.deepEqual(
    [
      suggestAmbience('The Drowned Crypt'),
      suggestAmbience('Storm over the harbour lighthouse'),
      suggestAmbience('A room'),
    ],
    ['crypt', 'coast', ''],
  );
  const church = b.clocks.find((x) => x.id === 'clock_church')!;
  assert.deepEqual(
    [church.kind, church.label, church.group, church.value, church.max, church.next?.at],
    ['flag', 'Ninefold Church', 'Clocks', 0, 6, 6],
  );
  const pageClock = b.clocks.find((x) => x.kind === 'page')!;
  assert.deepEqual(
    [pageClock.id, pageClock.value, pageClock.max, (pageClock as any).stakes],
    [liveKnown.id, 5, 6, 'The bell falls.'],
  );

  // A clock ticked at the table: the alert comes once, as it gets close and when it is reached.
  const church2 = (c: Campaign) =>
    directorBrief(c).clocks.find((x) => x.id === 'clock_church')!.value;
  const t1 = tickClock(c0, { kind: 'flag', id: 'clock_church', delta: 5 });
  assert.deepEqual(
    [church2(t1.campaign), t1.alert],
    [5, 'Ninefold Church is one tick from 6: ' + church.next!.text],
  );
  const t2 = tickClock(t1.campaign, { kind: 'flag', id: 'clock_church', delta: 1 });
  assert.deepEqual(
    [church2(t2.campaign), t2.alert],
    [6, 'Ninefold Church reached 6: ' + church.next!.text],
  );
  const t3 = tickClock(t2.campaign, { kind: 'flag', id: 'clock_church', delta: 1 });
  assert.deepEqual([church2(t3.campaign), t3.alert], [6, '']);
  assert.equal(church2(tickClock(c0, { kind: 'flag', id: 'clock_church', delta: 40 }).campaign), 6);
  const back = tickClock(t2.campaign, { kind: 'flag', id: 'clock_church', delta: -2 });
  assert.deepEqual([church2(back.campaign), back.alert], [4, '']);
  for (const e of [
    { kind: 'flag', id: 'clock_church', delta: 0 },
    { kind: 'flag', id: 'no_such_clock', delta: 1 },
    { kind: 'page', id: other.id, delta: 1 },
    { kind: 'flag', delta: 1 },
  ])
    assert.deepEqual(tickClock(c0, e), { campaign: c0, alert: '' });
  const done = tickClock(c0, { kind: 'page', id: liveKnown.id, delta: 3 });
  assert.equal(done.alert, pageName(liveKnown) + ' is complete: The bell falls.');
  assert.equal(
    memoryOf(done.campaign).pages.find((p) => p.id === liveKnown.id)!.clock!.progress,
    6,
  );
  assert.equal(
    tickClock(done.campaign, { kind: 'page', id: liveKnown.id, delta: 1 }).campaign,
    done.campaign,
  );

  // A page revealed at the table: the party knows it, and a planned one has happened.
  const shown = revealPage(c0, other.id);
  const o = memoryOf(shown).pages.find((p) => p.id === other.id)!;
  assert.deepEqual([o.visibility, o.status], ['Party knows', 'Confirmed']);
  const secretShown = memoryOf(revealPage(c0, liveSecret.id)).pages.find(
    (p) => p.id === liveSecret.id,
  )!;
  assert.deepEqual([secretShown.visibility, secretShown.status], ['Party knows', 'Confirmed']);
  assert.equal(revealPage(c0, liveKnown.id), c0);
  assert.equal(revealPage(c0, 'no-such-page'), c0);

  // A marker typed in Foundry's chat goes on the current session.
  const marked = markFromTable(c0, { kind: 'Ruling', text: '  Dash is a bonus action.  ' });
  const mark = memoryOf(marked).markers!.at(-1)!;
  assert.deepEqual(
    [mark.sessionId, mark.kind, mark.text],
    [s.id, 'Ruling', 'Dash is a bonus action.'],
  );
  assert.equal(markFromTable(c0, { kind: 'Nonsense', text: 'x' }), c0);

  // The session ended in Foundry: its record goes in the session's notes once, and the running session is cleared.
  const ended = '2026-11-29T20:05:00.000Z';
  const e = {
    session: s.id,
    started: '2026-11-29T18:00:00.000Z',
    ended,
    stats: {
      messages: 12,
      rolls: 30,
      fights: 1,
      spotlight: [{ name: 'Sam', messages: 12, rolls: 30 }],
    },
  };
  const captured = sessionCapture(setFoundry(c0, { session: { id: s.id, started: e.started } }), e);
  const note = memoryOf(captured).notes.at(-1)!;
  assert.deepEqual(
    [note.sessionId, note.title, note.text],
    [
      s.id,
      'From Foundry · ' + new Date(ended).toLocaleDateString(),
      'Played for 2 h 5 min in Foundry.\n1 fight, 30 rolls, 12 chat messages.\nSpotlight: Sam: 12 messages, 30 rolls.',
    ],
  );
  assert.equal(foundryOf(captured).session, undefined);
  assert.equal(sessionCapture(captured, e), captured);
  // Ended by mistake and started again that evening: the second end closes the session too, with a note of its own.
  const resumed = setFoundry(captured, { session: { id: s.id, started: ended } });
  assert.equal(sessionCapture(resumed, e), resumed, 'the first end, heard again, changes nothing');
  const later = { ...e, started: ended, ended: '2026-11-29T21:35:00.000Z' };
  const twice = sessionCapture(resumed, later);
  assert.equal(foundryOf(twice).session, undefined);
  assert.deepEqual(
    memoryOf(twice)
      .notes.slice(-2)
      .map((n) => [n.title, n.text.split('\n')[0]]),
    [
      [note.title, 'Played for 2 h 5 min in Foundry.'],
      [note.title + ' (2)', 'Played for 1 h 30 min in Foundry.'],
    ],
  );

  // What the copilot reads from a stat block.
  assert.deepEqual(
    copilotNotes(
      '<p>The drake can take 3 legendary actions.</p><p><strong>Fire Breath (Recharge 5–6).</strong> A cone of ash.</p>' +
        '<p><strong>Legendary Resistance (3/Day).</strong></p><h3>Lair Actions</h3>',
    ),
    { legendary: 3, recharge: [{ name: 'Fire Breath', min: 5 }], lair: true, resistances: 3 },
  );
  assert.deepEqual(copilotNotes('<p>Bite. Melee attack.</p>'), {
    legendary: 0,
    recharge: [],
    lair: false,
    resistances: 0,
  });
});

await asyncTest(
  'on Waypoint’s own core, the Director, chat commands, tagged regions, the copilot and the session work in a stand-in Foundry',
  async () => {
    const soundDir = path.resolve('desktop/data/sounds');
    const link = foundryLink({
      version: '9.9',
      port: 0,
      wait: 150,
      soundDir,
      saveZip: async (_zip, name) => name,
    });
    const api = async (at: string, body?: unknown) =>
      (await link.route({
        path: '/api/foundry/' + at,
        method: body === undefined ? 'GET' : 'POST',
        body: body === undefined ? undefined : JSON.stringify(body),
      }))!.body as any;
    const got: any[] = [];
    const until = async <T>(
      what: string,
      fn: () => T | Promise<T>,
      ms = 5000,
    ): Promise<NonNullable<T>> => {
      const end = Date.now() + ms;
      for (;;) {
        got.push(...(await api('poll')).events);
        const v = await fn();
        if (v) return v as NonNullable<T>;
        if (Date.now() > end) throw Error('Timed out waiting for ' + what);
        await pause(20);
      }
    };
    const result = (seq: number) =>
      until('the answer to ' + seq, () => got.find((e) => e.type === 'result' && e.for === seq));
    const send = async (commands: unknown[]) =>
      (await api('send', { pairing, commands })).seqs as number[];
    const events = (type: string) => got.filter((e) => e.type === type);
    let pairing = '';
    try {
      const on = await api('bridge', { on: true });
      const script = moduleFiles(on.url).files['scripts/waypoint-bridge.js'];
      // Paired the usual way; a world opened before pairing runs the core the module was built with.
      const W1 = mockWorld('http://localhost:30000');
      W1.load(script);
      W1.Hooks.call('init');
      W1.Hooks.call('ready');
      W1.setCode((await api('pair-code', {})).code.code);
      await W1.openMenu('waypoint-bridge.pair');
      const st = await until('the world to come online', async () => {
        const s = await api('status');
        return s.pairings[0]?.online && s;
      });
      pairing = st.pairings[0].id;
      assert.equal(W1.game.modules.get('waypoint-bridge').api.status().from, 'module');
      assert.deepEqual(
        [st.pairings[0].hello?.core, st.pairings[0].hello?.behind],
        ['module', false],
      );
      const token = W1.game.settings.get('waypoint-bridge', 'token');

      // What Waypoint serves a paired browser: its current core and its sound library.
      const at = (p: string, auth = true) =>
        fetch(on.url + p, {
          headers: {
            Origin: 'http://localhost:30000',
            ...(auth ? { Authorization: 'Bearer ' + token } : {}),
          },
        });
      const coreRes = await at('/v1/core.js');
      assert.equal(coreRes.status, 200);
      assert.deepEqual(await coreRes.json(), bridgeCore(on.url));
      assert.equal((await at('/v1/core.js', false)).status, 401);
      const sounds = (await (await at('/v1/sounds')).json()).sounds;
      assert.deepEqual(
        sounds.map((x: any) => x.id),
        JSON.parse(fs.readFileSync(path.join(soundDir, 'catalog.json'), 'utf8')).sounds.map(
          (x: any) => x.id,
        ),
      );
      for (const id of [
        'tavern',
        'coast',
        'combat-start',
        'music-boss',
        'trap',
        'clock-tick',
        'session-start',
      ])
        assert.ok(
          sounds.some((x: any) => x.id === id),
          id,
        );
      const trap = await at('/v1/sound/trap');
      assert.deepEqual([trap.status, trap.headers.get('content-type')], [200, 'audio/mpeg']);
      assert.equal(
        Buffer.from(await trap.arrayBuffer()).length,
        fs.statSync(path.join(soundDir, 'trap.mp3')).size,
      );
      assert.equal((await at('/v1/sound/no-such-sound')).status, 404);
      assert.equal((await at('/v1/sounds', false)).status, 401);

      // The world opens again, paired: the loader runs the core Waypoint sends, so a Waypoint update needs no reinstall.
      // The first world stops: no token, and it reconnects (the GM's Pair button does the same).
      await W1.game.settings.set('waypoint-bridge', 'token', '');
      W1.game.modules.get('waypoint-bridge').api.reconnect();
      assert.equal(W1.game.modules.get('waypoint-bridge').api.status().paired, false);
      const W = mockWorld('http://localhost:30000');
      W.load(script);
      W.Hooks.call('init');
      await W.game.settings.set('waypoint-bridge', 'token', token);
      W.Hooks.call('ready');
      const bridgeApi = () => W.game.modules.get('waypoint-bridge').api;
      await until('Waypoint’s core to run', () => {
        const s = bridgeApi()?.status();
        return s?.online && s.from === 'waypoint';
      });
      const D = bridgeApi().director;
      assert.match(D.html('now'), /Waypoint has not sent the campaign yet/);
      await until('the brief to be asked for', () => events('want-brief').length);

      // Waypoint sends the Director's brief, with a clock's alert for the GM.
      const brief = directorBrief(live);
      const whispers = () =>
        W.messages
          .filter(({ msg }) => msg.whisper?.length)
          .map(({ msg }) => [msg.speaker.alias, msg.content]);
      const [b1] = await send([
        { type: 'brief', brief, alert: 'Ninefold Church is one tick from 6.' },
      ]);
      assert.equal((await result(b1)).kept, true);
      assert.deepEqual(whispers().at(-1), [
        'Waypoint Director',
        '<p><strong>Clock:</strong> Ninefold Church is one tick from 6.</p>',
      ]);
      // Each tab of the Director.
      const now = D.html('now');
      assert.ok(now.startsWith('<nav>') && now.includes('<section class="wp-now">'));
      assert.match(now, new RegExp('<h3>Session ' + brief.session!.n));
      assert.ok(D.html('no-such-tab').includes('<section class="wp-now">'));
      const clocks = D.html('clocks');
      assert.match(clocks, /<h3>World time<\/h3>/);
      assert.match(clocks, /Ninefold Church/);
      assert.match(clocks, /data-wp="clock"/);
      assert.match(D.html('fight'), /<h3>Encounters<\/h3>/);
      await bridgeApi().audio.list();
      const sound = D.html('sound');
      for (const group of ['Ambience (loops)', 'Music (loops)', 'Stingers (once, for everyone)'])
        assert.ok(sound.includes(group), group);
      const sess = D.html('session');
      assert.match(sess, /Start the session/);
      assert.match(sess, /Ask everyone for a roll/);
      const prep = D.html('prep');
      for (const part of [
        '<h3>This scene</h3>',
        '<h3>Regions</h3>',
        '<h3>Options (this browser)</h3>',
      ])
        assert.ok(prep.includes(part), part);
      assert.ok(
        prep.endsWith(
          'Waypoint Bridge ' + bridgeModuleVersion + ', kept up to date by Waypoint.</p></section>',
        ),
        prep,
      );
      // Alt+W and the settings button open it.
      const key = W.keybindings.get('waypoint-bridge.director');
      assert.deepEqual(key.editable, [{ key: 'KeyW', modifiers: ['Alt'] }]);
      key.onDown();
      assert.equal(D.app.rendered, true);
      await D.app.close();
      await W.openMenu('waypoint-bridge.director');
      assert.equal(D.app.rendered, true);

      // Chat commands: Foundry doesn't post them, and the answers are for the GM alone.
      const chat = (text: string) => W.Hooks.call('chatMessage', {}, text, {});
      const answer = async (what: string, from = W.messages.length) => {
        await until(what, () => W.messages.length > from);
        return W.messages.at(-1)!.msg;
      };
      let from = W.messages.length;
      assert.equal(chat('/wp help'), false);
      const help = await answer('the help', from);
      assert.match(help.content, /^<p><strong>Waypoint commands<\/strong>/);
      assert.deepEqual(help.whisper, ['gm1']);
      assert.notEqual(chat('Just talking.'), false);
      from = W.messages.length;
      assert.equal(chat('/ruling Dash is a bonus action'), false);
      assert.equal(
        (await answer('the marker', from)).content,
        '<p>Marked for Waypoint: <strong>Ruling</strong>: Dash is a bonus action</p>',
      );
      const mark = await until('the marker to reach Waypoint', () => events('mark')[0]);
      assert.deepEqual([mark.kind, mark.text], ['Ruling', 'Dash is a bonus action']);
      from = W.messages.length;
      chat('/wp npc ' + brief.pages[liveSecret.id].title);
      assert.ok((await answer('the NPC', from)).content.includes(', DM only)</p><p>'));
      from = W.messages.length;
      chat('/wp time +1h');
      assert.equal((await answer('the time', from)).content, '<p>Time moves on: Day 1, 01:00.</p>');
      assert.equal(W.game.time.worldTime, 3600);
      assert.equal(
        (await until('the time to reach Waypoint', () => events('time')[0])).worldTime,
        3600,
      );
      chat('/wp clock Ninefold Church +1');
      const tick = await until('the clock', () => events('clock')[0]);
      assert.deepEqual([tick.kind, tick.id, tick.delta], ['flag', 'clock_church', 1]);
      await until('the clock’s tick', () =>
        W.played.some((p: any) => p.src.endsWith('/clock-tick.mp3')),
      );
      from = W.messages.length;
      chat('/wp ask stealth 14');
      const asked = await answer('the roll request', from);
      assert.deepEqual(
        [asked.content, asked.whisper],
        ['<p><strong>Everyone: Stealth check.</strong> [[/skill ste]]</p>', []],
      );
      await D.act('ask-close', {});
      chat('/wp nope');
      await until('the error', () =>
        W.notes.some(
          ([l, t]) =>
            l === 'error' && t === 'Waypoint: Waypoint does not know "/wp nope". Try /wp help.',
        ),
      );

      // Tagged regions: the tags are the GM's own, kept in this browser and never on the region, which every player's
      // browser has.
      const tavern = W.store.Scene.get('tavern0000000000');
      await tavern.createEmbeddedDocuments(
        'Region',
        [
          {
            _id: 'regAltar00000000',
            name: 'Altar',
            shapes: [{ type: 'rectangle', x: 400, y: 400, width: 200, height: 200 }],
            flags: {},
          },
          {
            _id: 'regStep000000000',
            name: 'Loose step',
            shapes: [{ type: 'circle', x: 1050, y: 1050, radius: 100 }],
            flags: {},
          },
        ],
        { keepId: true },
      );
      const form = (values: Record<string, string>) => ({
        querySelector: (sel: string) => {
          const name = /name="([^"]+)"/.exec(sel)![1];
          return name in values ? { value: values[name] } : null;
        },
      });
      await D.act(
        'region',
        { id: 'regAltar00000000' },
        form({
          'tag-regAltar00000000': 'secret',
          'text-regAltar00000000': 'The altar is hollow.',
          'dc-regAltar00000000': '15',
        }),
      );
      await D.act(
        'region',
        { id: 'regStep000000000' },
        form({
          'tag-regStep000000000': 'trap',
          'save-regStep000000000': 'dex',
          'dc-regStep000000000': '13',
        }),
      );
      for (const r of tavern.regions.contents) assert.deepEqual(r.flags, {});
      assert.deepEqual(W.game.settings.get('waypoint-bridge', 'notes').regions.regAltar00000000, {
        tag: 'secret',
        encounter: '',
        save: '',
        sound: '',
        text: 'The altar is hollow.',
        dc: '15',
        fired: false,
      });
      assert.match(D.html('prep'), /Altar/);
      // Wren walks onto the altar: the secret is told once.
      const wren = tavern.tokens.get('tokWren');
      from = W.messages.length;
      await wren.update({ x: 450, y: 450 });
      assert.equal(
        (await answer('the secret', from)).content,
        '<p><strong>Secret:</strong> Wren walked into <strong>Altar</strong>. The altar is hollow. (DC 15)</p>',
      );
      await wren.update({ x: 0, y: 0 });
      await wren.update({ x: 450, y: 450 });
      await pause(100);
      assert.equal(W.messages.length, from + 1);
      // The loose step asks the GM first, then springs.
      W.setAnswer(true);
      await wren.update({ x: 1000, y: 1000 });
      await until('the trap', () => W.messages.length >= from + 3);
      assert.equal(W.confirms.at(-1)!.title, 'Trap');
      assert.deepEqual(
        W.messages.slice(from + 1).map(({ msg }) => [msg.content, msg.whisper]),
        [
          ['<p><strong>A trap!</strong> Wren, roll a saving throw. [[/save dex]]</p>', []],
          ['<p>Trap at Loose step: DC 13.</p>', ['gm1']],
        ],
      );
      await until('the trap’s sound', () => W.played.some((p: any) => p.src.endsWith('/trap.mp3')));

      // The copilot: a legendary creature with a lair and a recharge ability.
      await W.create('Actor', {
        _id: 'ashDrake00000000',
        name: 'Ash Drake',
        type: 'npc',
        img: 'drake.webp',
        flags: {},
        prototypeToken: { name: 'Ash Drake', width: 2, height: 2, disposition: -1 },
        system: {
          resources: {
            legact: { value: 3, max: 3 },
            legres: { value: 3, max: 3 },
            lair: { value: true },
          },
          details: { xp: { value: 1800 } },
          attributes: { hp: { value: 120, max: 120 } },
        },
        items: [
          {
            _id: 'fireBreath000000',
            name: 'Fire Breath',
            type: 'feat',
            system: { recharge: { value: 5 } },
          },
        ],
      });
      const copilot = () =>
        W.messages
          .filter(({ msg }) => msg.speaker?.alias === 'Waypoint copilot')
          .map(({ msg }) => msg.content);
      const [fight] = await send([
        {
          type: 'combat',
          fight: 'drake',
          creatures: [{ name: 'Ash Drake', actor: 'ashDrake00000000', count: 1 }],
          notes: {
            title: 'The drake wakes',
            tactics: 'It stays in the air.',
            exit: 'It flees when bloodied.',
          },
          start: true,
        },
      ]);
      const fr = await result(fight);
      assert.deepEqual([fr.ok, fr.combatants, fr.placed], [true, 2, 1], JSON.stringify(fr));
      // Round 1 starts once the player has rolled too.
      const pcTurn = W.game.combat.combatants.contents.find((x: any) => x.actor?.hasPlayerOwner);
      await W.game.combat.updateEmbeddedDocuments('Combatant', [{ _id: pcTurn.id, initiative: 4 }]);
      const used =
        '<button type="button" data-wp-act="spent" data-combatant="cb1" data-name="Fire Breath">Used Fire Breath</button>';
      assert.equal(
        await until('the first turn', () => copilot()[0]),
        '<strong>The drake wakes</strong><p><em>Tactics:</em> It stays in the air.</p><p><em>Way out:</em> It flees when bloodied.</p>' +
          '<p><strong>Round 1:</strong> lair action on initiative 20 (losing ties).</p>' +
          '<p><strong>Ash Drake</strong></p><p>Legendary actions back to 3.<br>Legendary Resistance left: 3.<br>Fire Breath: ready.</p>' +
          used,
      );
      // Boss music for a legendary creature, after the fight's stinger.
      await until('the fight music', () =>
        W.played.some((p: any) => p.src.endsWith('/music-boss.mp3') && p.loop && p.everyone),
      );
      assert.ok(W.played.some((p: any) => p.src.endsWith('/combat-start.mp3') && !p.loop));
      const music = W.game.playlists.contents.find((p: any) => p.name === 'Waypoint Music');
      assert.equal(music.playing, true);
      // The drake breathes; between turns it can still act; on its next turn the breath rolls to recharge.
      W.Hooks.call('dnd5e.useItem', { name: 'Fire Breath', actor: { id: 'ashDrake00000000' } });
      const [n1] = await send([{ type: 'turn', action: 'next' }]);
      await result(n1);
      assert.equal(
        await until('Wren’s turn', () => copilot()[1]),
        '<p>Ash Drake has 3 legendary actions <button type="button" data-wp-act="legact" data-combatant="cb1">Spend 1</button></p>',
      );
      const [n2] = await send([{ type: 'turn', action: 'next' }]);
      await result(n2);
      assert.equal(
        await until('round 2', () => copilot()[2]),
        '<p><strong>Round 2:</strong> lair action on initiative 20 (losing ties).</p>' +
          '<p><strong>Ash Drake</strong></p><p>Legendary actions back to 3.<br>Legendary Resistance left: 3.<br>' +
          'Fire Breath: recharge 5–6, rolled 3, not yet.</p>' +
          used,
      );
      // It falls; the fight ends with the XP and the music stops.
      tavern.tokens.contents.find(
        (t: any) => t.flags?.world?.waypointFight === 'drake',
      ).actor.system.attributes.hp.value = 0;
      const [end] = await send([{ type: 'turn', action: 'end' }]);
      await result(end);
      assert.equal(
        await until('the fight to end', () => copilot()[3]),
        '<p><strong>Fight over.</strong> 1 of 1 foes beaten.</p><p>1800 XP, 1800 each for 1. [[/award 1800xp]]</p>' +
          '<p>Loot? <code>/wp loot</code></p>',
      );
      await until('the music to stop', () => !music.playing);

      // The session, started and ended in the Director: what the table said and rolled goes back to Waypoint.
      await W.say('Sam', 'Before we start.');
      await D.act('session-start', {});
      const started = await until('the session to start', () =>
        events('session').find((x) => x.action === 'start'),
      );
      assert.equal(started.session, brief.session!.id);
      await until('the start sound', () =>
        W.played.some((p: any) => p.src.endsWith('/session-start.mp3')),
      );
      assert.match(D.html('session'), /Playing for/);
      await W.say('Sam', 'I search the altar.');
      await W.say('Sam', '', { rolls: [{ formula: '1d20', total: 12 }] });
      W.setAnswer(false);
      await D.act('session-end', {});
      assert.equal(W.confirms.at(-1)!.title, 'End the session');
      W.setAnswer(true);
      await D.act('session-end', {});
      const ended = await until('the session to end', () =>
        events('session').find((x) => x.action === 'end'),
      );
      assert.equal(events('session').length, 2);
      assert.deepEqual(
        [ended.session, ended.started, ended.stats],
        [
          brief.session!.id,
          started.started,
          { messages: 1, rolls: 1, fights: 0, spotlight: [{ name: 'Sam', messages: 1, rolls: 1 }] },
        ],
      );
      assert.match(
        memoryOf(sessionCapture(live, ended)).notes.at(-1)!.text,
        /^0 fights, 1 rolls, 1 chat messages\.\nSpotlight: Sam: 1 messages, 1 rolls\.$/,
      );
    } finally {
      await link.stop();
    }
  },
);
await asyncTest(
  'a Foundry world running an older core is refused the sync, so a re-exported map does not get its walls twice',
  async () => {
    const link = foundryLink({
      version: '9.9',
      port: 0,
      wait: 150,
      saveZip: async (_zip, name) => name,
    });
    const api = async (at: string, body?: unknown) =>
      (await link.route({
        path: '/api/foundry/' + at,
        method: body === undefined ? 'GET' : 'POST',
        body: body === undefined ? undefined : JSON.stringify(body),
      }))!.body as any;
    const got: any[] = [];
    const until = async <T>(
      what: string,
      fn: () => T | Promise<T>,
      ms = 5000,
    ): Promise<NonNullable<T>> => {
      const end = Date.now() + ms;
      for (;;) {
        got.push(...(await api('poll')).events);
        const v = await fn();
        if (v) return v as NonNullable<T>;
        if (Date.now() > end) throw Error('Timed out waiting for ' + what);
        await pause(20);
      }
    };
    try {
      const on = await api('bridge', { on: true });
      // The world opened before Waypoint, so it runs the core its module was built with: one that knew the command
      // as "sync", and added a map's walls and lights next to the ones already there.
      const script = moduleFiles(on.url).files['scripts/waypoint-bridge.js'];
      const name = "['" + syncCommand + "']";
      assert.ok(script.includes(name));
      const W = mockWorld('http://localhost:30000');
      W.load(script.split(name).join("['sync']"));
      W.Hooks.call('init');
      W.Hooks.call('ready');
      W.setCode((await api('pair-code', {})).code.code);
      await W.openMenu('waypoint-bridge.pair');
      const st = await until('the world to come online', async () => {
        const s = await api('status');
        return s.pairings[0]?.online && s.pairings[0].hello && s;
      });
      const harbour = memoryOf(live).maps![0];
      const camp: Campaign = {
        ...live,
        memory: { ...memoryOf(live), maps: [withVtt(harbour, readVtt(daScene))] },
      };
      const { bundle, assets } = liveBundle(camp, ['maps'], 'T');
      const sent = await api('sync', {
        pairing: st.pairings[0].id,
        bundle,
        parts: ['maps'],
        assets,
      });
      assert.ok(sent.seq > 0);
      const r = await until('the answer', () =>
        got.find((e) => e.type === 'result' && e.for === sent.seq),
      );
      assert.deepEqual(
        [r.ok, r.error],
        [false, 'This module does not know "' + syncCommand + '". Update Waypoint Bridge.'],
      );
      assert.equal(W.store.Scene.get(foundryDocId(live, 'scene:m1')), undefined);
      // What the DM reads in Waypoint.
      assert.match(
        syncRefusal(r.error),
        /^Foundry is running the older Waypoint Bridge .*Reload the Foundry page \(F5\)/,
      );
      assert.equal(syncRefusal('Boom'), 'Boom');
      assert.equal(syncRefusal(), 'Foundry could not take the changes.');
    } finally {
      await link.stop();
    }
  },
);
/* eslint-enable @typescript-eslint/no-explicit-any */

test('each campaign keeps its own site file, and the old single file goes only to the campaign it holds', () => {
  assert.equal(siteFileName('The Drowned Coast'), 'the-drowned-coast.html');
  assert.equal(siteFileName('Élan & the Sea!'), 'elan-the-sea.html');
  assert.equal(siteFileName('***'), 'player-site.html');
  const legacy = { path: 'C:/sites/site.html' },
    bell = '<title>The Seventh Bell</title>',
    other = '<title>The Drowned Coast</title>';
  const mine = sitePathFor(legacy, 'bell', bell, bell);
  assert.equal(mine.path, 'C:/sites/site.html');
  assert.deepEqual(mine.store, { campaigns: { bell: 'C:/sites/site.html' } });
  assert.deepEqual(sitePathFor(legacy, 'coast', other, bell), { path: '', store: legacy });
  assert.equal(sitePathFor(mine.store, 'coast', bell, bell).path, '');
  assert.equal(sitePathFor(legacy, 'coast', other, null).path, '');
  const both = rememberSitePath(mine.store, 'coast', 'C:/sites/the-drowned-coast.html');
  assert.equal(sitePathFor(both, 'coast', other, null).path, 'C:/sites/the-drowned-coast.html');
  assert.equal(sitePathFor(both, 'bell', bell, null).path, 'C:/sites/site.html');
});
test('a player site without a pack shows the welcome, the DM’s own pages and the party', () => {
  const withParty: Campaign = {
    ...exampleCampaign,
    memory: {
      ...memoryOf(exampleCampaign),
      roster: [
        { id: 'r1', name: 'Wren', player: 'Sam', level: 3, notes: 'secret: owes the guild' },
        { id: 'r2', name: ' ', player: '', level: 1, notes: '' },
      ],
    },
  };
  const c = setSiteExtras(withParty, {
    intro: 'We play **Fridays**.',
    pages: [
      { id: 'rules', title: 'House rules', body: 'Flanking is on.\n\n- <b>no</b> crits on 1s' },
    ],
    party: true,
  });
  assert.ok(validateCampaign(c));
  const html = siteHtml(c, new Date('2026-11-01'));
  assert.match(html, /<div class="intro"><p>We play <strong>Fridays<\/strong>\.<\/p><\/div>/);
  assert.match(html, /<a href="#page-rules">House rules<\/a>/);
  assert.match(html, /<section id="page-rules"><h1>House rules<\/h1>/);
  assert.match(html, /<li>&lt;b&gt;no&lt;\/b&gt; crits on 1s<\/li>/);
  assert.match(
    html,
    /<section id="party">[^]*<strong>Wren<\/strong><p>Level 3 · played by Sam<\/p>/,
  );
  assert.match(html, /One adventurer so far/);
  assert.doesNotMatch(html, /owes the guild/);
  assert.doesNotMatch(siteHtml(setSiteExtras(c, { party: false })), /<section id="party">/);
  const sent = sendEntry(c, pageDraft(memoryOf(c).pages[0]), 'session-demo');
  assert.deepEqual(siteExtras(sent), siteExtras(c));
  assert.deepEqual(siteExtras(takeDown(sent, sentEntries(sent)[0].id)), siteExtras(c));
});
test('A campaign document becomes wiki pages, one for each heading, without Claude', () => {
  const fresh: Campaign = { ...demo, id: 'fresh', memory: undefined },
    NL = String.fromCharCode(10);
  const doc = [
    '---',
    'title: front matter is skipped',
    '---',
    'The Bell Below',
    '==============',
    'A drowned bell rings under a marsh town.',
    '',
    '## People',
    '### Mira',
    'The lamplighter who hires the party.',
    '',
    '### Old Tam',
    '## Places',
    '### Saltmarsh',
    'A marsh town.',
    '',
    '```',
    '# not a heading inside code',
    '```',
    '### The Rusty Anchor Inn',
    'Where the party sleeps.',
    '',
    '***',
    '## Factions',
    '### The Tide Cult',
    'Want the bell rung.',
    '## House rules',
    '### Flanking',
    'Flanking gives advantage.',
    '',
    'Hooks',
    '-----',
    '### Find the bell',
    'Mira pays 50 gp.',
    '## Mira',
    'Also keeps the lighthouse.',
  ].join(NL);
  const { sections, more } = docSections(fresh, doc);
  assert.equal(more, 0);
  assert.deepEqual(
    sections.map((s) => [s.title, s.kind, s.group]),
    [
      ['The Bell Below', 'Lore', ''],
      ['Mira', 'NPC', 'People'],
      ['Old Tam', 'NPC', 'People'],
      ['Saltmarsh', 'Location', 'Places'],
      ['The Rusty Anchor Inn', 'Location', 'Places'],
      ['The Tide Cult', 'Faction', 'Factions'],
      ['Flanking', 'Ruling', 'House rules'],
      ['Find the bell', 'Quest', 'Hooks'],
    ],
  );
  const mira = sections.find((s) => s.title === 'Mira')!;
  assert.equal(
    mira.body,
    'The lamplighter who hires the party.' + NL + NL + 'Also keeps the lighthouse.',
  );
  assert.equal(sections.find((s) => s.title === 'Saltmarsh')!.body.includes('not a heading'), true);
  assert.equal(
    sections.find((s) => s.title === 'The Rusty Anchor Inn')!.body,
    'Where the party sleeps.',
  );
  // Plain text, as copied from a word processor: capitals or a colon make a group heading.
  const plain = docSections(
    fresh,
    [
      'PEOPLE',
      '',
      'Mira',
      'The lamplighter.',
      '',
      'Places:',
      'Saltmarsh',
      'A marsh town.',
      'It floods.',
    ].join(NL),
  ).sections;
  assert.deepEqual(
    plain.map((s) => [s.title, s.kind]),
    [
      ['Mira', 'NPC'],
      ['Saltmarsh', 'Location'],
    ],
  );
  assert.equal(
    docSections(fresh, 'Just one paragraph with no headings at all.').sections.length,
    0,
  );
  let n = 0;
  const pages = docPages(
    fresh,
    sections.map((s) => ({ ...s, known: s.title === 'Saltmarsh' })),
    '2026-11-28T00:00:00.000Z',
    () => 'doc' + ++n,
  );
  assert.equal(pages.length, 8);
  for (const p of pages) assert.ok(wikiPage.safeParse(p).success);
  assert.deepEqual(
    pages
      .filter((p) => ['Saltmarsh', 'Mira', 'Find the bell'].includes(p.title))
      .map((p) => [p.title, p.status, p.visibility]),
    [
      ['Mira', 'Planned', 'DM only'],
      ['Saltmarsh', 'Confirmed', 'Party knows'],
      ['Find the bell', 'Unresolved', 'DM only'],
    ],
  );
  // A title the wiki already has is marked and never added again.
  const filled: Campaign = { ...fresh, memory: { ...memoryOf(fresh), pages } };
  const again = docSections(
    filled,
    '## mira' + NL + 'Again.' + NL + '## Pellmoor' + NL + 'A new town.',
  ).sections;
  assert.deepEqual(
    again.map((s) => [s.title, s.existing]),
    [
      ['mira', true],
      ['Pellmoor', false],
    ],
  );
  assert.deepEqual(
    docPages(
      filled,
      again.map((s) => ({ ...s, known: false })),
      '2026-11-28T00:00:00.000Z',
      () => 'x',
    ).map((p) => p.title),
    ['Pellmoor'],
  );
});
test('Sketch your world adds linked pages, with what players know marked Party knows', () => {
  const fresh: Campaign = { ...demo, id: 'fresh', memory: undefined };
  let n = 0;
  const pages = sketchPages(
    fresh,
    {
      home: { name: 'Saltmere', line: 'A fishing town.', known: true },
      patron: { name: 'Abbess Rhee', line: 'Pays in favours.', known: true },
      quest: { name: 'The lost bell', line: '', known: true },
      villain: { name: 'The Tidewife', line: 'Wants the town drowned.', known: false },
      faction: { name: '', line: 'ignored without a name', known: false },
    },
    '2026-11-28T00:00:00.000Z',
    () => 'id' + ++n,
  );
  assert.deepEqual(
    pages.map((p) => [p.title, p.kind, p.status, p.visibility]),
    [
      ['Saltmere', 'Location', 'Confirmed', 'Party knows'],
      ['Abbess Rhee', 'NPC', 'Confirmed', 'Party knows'],
      ['The lost bell', 'Quest', 'Unresolved', 'Party knows'],
      ['The Tidewife', 'NPC', 'Planned', 'DM only'],
    ],
  );
  assert.deepEqual(pages[1].relations, { id1: 'based in', id3: 'offers' });
  assert.deepEqual(pages[3].related, ['id3']);
  for (const p of pages) assert.ok(wikiPage.safeParse(p).success);
  const again = sketchPages(
    { ...fresh, memory: { ...memoryOf(fresh), pages } },
    {
      home: { name: 'saltmere', line: '', known: true },
      patron: { name: 'Old Tam', line: '', known: true },
    },
    '2026-11-28T00:00:00.000Z',
    () => 'new',
  );
  assert.deepEqual(
    again.map((p) => [p.title, p.relations]),
    [['Old Tam', { id1: 'based in' }]],
  );
});
test('a skill challenge in the notes gets a tally, and the scene’s notes pick out Foundry’s sounds for it', () => {
  assert.deepEqual(
    findTallies(
      'Rescue: three successes before two failures. Then 5 successes before 3 failures.',
    ).map((t) => [t.need, t.fails]),
    [
      [3, 2],
      [5, 3],
    ],
  );
  assert.deepEqual(findTallies('No challenge here, just success.'), []);
  const notes = 'The bell tolls over the dock while the rain falls.';
  assert.deepEqual(
    ['Bell Toll', 'Rain loop', 'Thunder', 'The Dock'].map((n) => soundFits(n, notes)),
    [true, true, false, true],
  );
});

test('every fight can be started from its session’s notes, and a play that runs one names it', () => {
  const pb = memoryOf(installed).playbook!;
  for (const s of installed.sessions) {
    const fights = sessionEncounters(pb, s.id),
      guide = withFightLinks(planParts(s.plan).guide, fights),
      linked = [...guide.matchAll(/\]\(fight:([^)]+)\)/g)].map((m) => m[1]);
    assert.deepEqual(
      fights.map((e) => e.id).filter((id) => !linked.includes(id)),
      [],
      s.title + ' has a fight its notes can’t start',
    );
    assert.deepEqual(
      linked.filter((id) => !fights.some((e) => e.id === id)),
      [],
      s.title + ' links a fight it doesn’t have',
    );
  }
  const one = installed.sessions[0],
    fights = sessionEncounters(pb, one.id),
    of = (id: string) =>
      playFights(
        one.branches.find((b) => b.id === id)!,
        fights,
        pb,
      ).map((e) => e.id);
  assert.deepEqual(of('s01-attack-quill'), ['enc-s01-quill-patrol']);
  assert.deepEqual(of('s01-defend-the-raid'), ['enc-s01-night-raid']);
  assert.deepEqual(of('s01-kind-to-ila'), []);
  assert(fights.find((e) => e.id === 'enc-s01-night-raid')!.where);
});

test('leaving a scene asks about its opened and core plays that were never recorded', () => {
  const one = installed.sessions[0],
    core = corePlays(one.plan),
    dock = one.branches.find((b) => b.id === 's01-kind-to-ila')!,
    ids = (opened: string[], scene = '', c: Campaign = installed) =>
      missedPlays(c, one, opened, scene).map((p) => p.id);
  assert(core.includes(dock.id));
  assert(ids([], dock.scene).includes(dock.id));
  assert(
    ids([], dock.scene).every((id) => one.branches.find((b) => b.id === id)!.scene === dock.scene),
  );
  // The cards opened tonight come first, a link to nothing is ignored, and what is recorded isn't asked about.
  const rude = one.branches.find((b) => b.id === 's01-rude-to-ila')!;
  assert.equal(ids(['gone', rude.id], rude.scene)[0], rude.id);
  const recorded = {
    ...installed,
    events: [{ ...installed.events[0], id: 'e1', branchId: dock.id }],
  } as Campaign;
  assert(!ids([dock.id], dock.scene, recorded).includes(dock.id));
  // One the DM said didn't happen isn't asked about again.
  assert(!ids(['-' + dock.id], dock.scene).includes(dock.id));
});

// 1.52: Wrap up keeps the scenes the table never reached, and the cards that didn't happen, for a later session.
test('prep the table didn’t get to waits at the top of the next session until it is played', () => {
  const [one, two] = installed.sessions,
    dock = one.branches.find((b) => b.id === 's01-kind-to-ila')!,
    rude = one.branches.find((b) => b.id === 's01-rude-to-ila')!,
    played = {
      ...installed,
      events: [{ id: 'e1', sessionId: one.id, branchId: dock.id }],
    } as unknown as Campaign;
  const offer = keepable(played, one, ['-' + rude.id, '-' + rude.id, 'other']);
  // The dock was played, so only its unplayed card is offered; every scene offered had nothing recorded.
  assert(!offer.scenes.some((g) => g.scene === dock.scene));
  assert(offer.scenes.length > 0);
  assert(offer.scenes.every((g) => g.plays.every((p) => (p.scene || '') === g.scene)));
  assert.deepEqual(
    offer.cards.map((p) => p.id),
    [rude.id],
  );
  const later = offer.scenes.findLast((g) => g.plays.length)!,
    ids = [...later.plays.map((p) => p.id), rude.id];
  let c = setKept(played, one.id, ids, true, 'now');
  c = setKept(c, one.id, ids, true, 'now');
  assert.equal(memoryOf(c).kept!.length, ids.length);
  // Kept in session 1, it shows in session 2 (and later ones), never in session 1 itself.
  assert.deepEqual(keptFor(c, one), []);
  const waiting = keptFor(c, two);
  assert.deepEqual(waiting.flatMap((g) => g.plays.map((p) => p.id)).sort(), [...ids].sort());
  assert(waiting.every((g) => g.from.id === one.id));
  assert.equal(keptLines(waiting).length, waiting.length);
  assert.ok(keptLines(waiting).some((l) => l.startsWith((later.scene || one.title) + ': ')));
  // Played next session (recorded there), it stops waiting; dropped, it goes.
  const playedLater = {
    ...c,
    events: [...c.events, { id: 'e2', sessionId: two.id, branchId: rude.id }],
  } as unknown as Campaign;
  assert(!keptFor(playedLater, two).some((g) => g.plays.some((p) => p.id === rude.id)));
  assert.deepEqual(keptFor(setKept(c, one.id, ids, false), two), []);
  // Nothing opened, nothing recorded: every scene with a card that can still happen is offered.
  assert.equal(keepable(installed, one, []).cards.length, 0);
});

// 1.53: the session clock starts with the game and stops when the session is finished.
test('the session clock starts with the game, keeps a pause, and forgets a night it was left on', () => {
  const kept = new Map<string, string>(),
    g = globalThis as Record<string, unknown>,
    was = Object.getOwnPropertyDescriptor(g, 'localStorage');
  Object.defineProperty(g, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => void kept.set(k, v),
    },
  });
  try {
    const minute = 60000,
      day = 24 * 60 * minute;
    startClock('s1', 1000);
    assert.deepEqual(loadClock('s1'), { start: 1000, banked: 0 });
    // Starting again (back at the table after a look at the wiki) changes nothing, and neither does a pause.
    startClock('s1', 1000 + 30 * minute);
    assert.equal(loadClock('s1').start, 1000);
    saveClock('s1', { start: null, banked: 30 * minute, broke: true });
    startClock('s1', 1000 + 40 * minute);
    assert.deepEqual(loadClock('s1'), { start: null, banked: 30 * minute, broke: true });
    // Finishing banks the time; finishing again leaves it.
    saveClock('s1', { start: 1000, banked: 30 * minute });
    stopClock('s1', 1000 + 60 * minute);
    stopClock('s1', 1000 + 90 * minute);
    assert.deepEqual(loadClock('s1'), { start: null, banked: 90 * minute });
    // Left on since another day: the next game starts from zero, and a late finish keeps no made-up time.
    saveClock('s1', { start: 1000, banked: 0 });
    startClock('s1', 1000 + 7 * day);
    assert.deepEqual(loadClock('s1'), { start: 1000 + 7 * day, banked: 0 });
    stopClock('s1', 1000 + 9 * day);
    assert.deepEqual(loadClock('s1'), { start: null, banked: 0 });
    // Something unreadable counts as a clock that never ran.
    kept.set('waypoint-clock:s2', 'x');
    assert.deepEqual(loadClock('s2'), { start: null, banked: 0 });
  } finally {
    if (was) Object.defineProperty(g, 'localStorage', was);
    else delete g.localStorage;
  }
});

// 1.52: what each character got, noted at Wrap up, recapped next time and sent to the Foundry sheets once.
test('rewards are kept per character, recapped, and sent to Foundry only once', () => {
  const party = [
      { id: 'fvtt-a1', name: 'Ila', player: 'Sam', level: 3, notes: '' },
      { id: 'b2', name: 'Bo', player: '', level: 3, notes: '' },
    ],
    base = { ...demo, memory: { ...memoryOf(demo), roster: party } } as Campaign;
  assert.deepEqual(
    rewardRows(base, 's1').map((r) => [r.name, r.gp, r.items, r.inspiration]),
    [
      ['Ila', 0, '', ''],
      ['Bo', 0, '', ''],
    ],
  );
  let c = setReward(base, 's1', party[0], { gp: 12, items: 'rope; Potion of healing,' });
  c = setReward(c, 's1', party[0], { inspiration: 'Gained' });
  c = setReward(c, 's1', party[1], { gp: -5 });
  c = setReward(c, 's2', party[1], { items: 'later' });
  assert.equal(memoryOf(c).rewards!.length, 3);
  assert.deepEqual(rewardLines(c, 's1'), [
    'Ila: +12 gp, rope, Potion of healing, Heroic Inspiration',
    'Bo: \u22125 gp',
  ]);
  // Cleared back to nothing, a row is forgotten.
  assert.equal(memoryOf(setReward(c, 's1', party[1], { gp: 0 })).rewards!.length, 2);
  const cmd = rewardCommand(rewardRows(c, 's1'));
  assert.deepEqual(cmd, {
    type: 'rewards',
    list: [
      { actor: 'a1', name: 'Ila', gp: 12, items: ['rope', 'Potion of healing'], inspiration: true },
      { actor: '', name: 'Bo', gp: -5, items: [], inspiration: null },
    ],
  });
  const sent = markSent(c, 's1', ['Ila'], 'now');
  assert.deepEqual(
    rewardCommand(rewardRows(sent, 's1')).list.map((r) => r.name),
    ['Bo'],
  );
  assert.equal(setReward(sent, 's1', party[0], { gp: 99 }), sent);
  // A character who left the party keeps their row.
  const left = { ...sent, memory: { ...memoryOf(sent), roster: [party[1]] } } as Campaign;
  assert.deepEqual(
    rewardRows(left, 's1').map((r) => r.name),
    ['Bo', 'Ila'],
  );
  // Gold for the party lands on top of what each has, and what doesn't divide is left over.
  const split = splitGold(c, 's1', 51);
  assert.deepEqual([split.each, split.left], [25, 1]);
  assert.deepEqual(
    rewardRows(split.campaign, 's1').map((r) => [r.name, r.gp, r.inspiration]),
    [
      ['Ila', 37, 'Gained'],
      ['Bo', 20, ''],
    ],
  );
  assert.deepEqual([splitGold(c, 's1', 1).each, splitGold(demo, 's1', 10).each], [0, 0]);
  assert.deepEqual(
    rewardRows(inspireParty(c, 's1'), 's1').map((r) => [r.gp, r.inspiration]),
    [
      [12, 'Gained'],
      [-5, 'Gained'],
    ],
  );
  // A slip of the keyboard stays within what a save accepts.
  assert.equal(rewardRows(setReward(c, 's1', party[1], { gp: 1e12 }), 's1')[1].gp, 1000000);
  const recap = lastWeLeftOff(c, 's1');
  assert.deepEqual(recap.got, rewardLines(c, 's1'));
  assert.ok(!recapEmpty(recap));
  assert.match(recapText(recap), /What they got\n- Ila: \+12 gp/);
  // Hints come from tonight's recorded cards that hand something out.
  const all = installed.sessions.flatMap((s) => s.branches.map((p) => ({ s, p }))),
    giving = all.find(({ p }) => /\b\d+ gp\b/.test(p.response + p.consequence + p.readAloud))!;
  assert(giving, 'a card that pays out');
  const tonight = {
    ...installed,
    events: [{ id: 'e1', sessionId: giving.s.id, branchId: giving.p.id }],
  } as unknown as Campaign;
  const hints = rewardHints(tonight, giving.s);
  assert(hints.length > 0);
  assert(hints.every((h) => h.play === giving.p.title));
  assert(hints.some((h) => /\b\d+ gp\b/.test(h.text)));
  assert.deepEqual(rewardHints(installed, giving.s), []);
});

test('a sound link finds Foundry’s sound by its name', () => {
  const sounds = [
    { name: 'Heart Hum', id: 'a' },
    { name: 'Door Creak', id: 'b' },
  ].map((x) => ({ ...x, playlist: 'p', list: 'Effects', board: false, playing: false }));
  assert.equal(soundNamed(sounds, 'heart-hum')?.id, 'a');
  assert.equal(soundNamed(sounds, 'Door Creak')?.id, 'b');
  assert.equal(soundNamed(sounds, 'heart'), undefined);
});

test('the scene bar starts on Scene 1 and moves on to the next numbered scene', () => {
  const scenes = [
    'If Ila was taken: the Mere road cart',
    'Scene 1: The Night Song',
    'Scene 2: The Pilots’ Hall',
    'Scene 3: The sandbank',
  ];
  assert.equal(firstScene(scenes), 'Scene 1: The Night Song');
  assert.equal(nextScene(scenes, 'Scene 1: The Night Song'), 'Scene 2: The Pilots’ Hall');
  // The side branch, if run, leads into Scene 1; the last scene has none after it.
  assert.equal(nextScene(scenes, scenes[0]), 'Scene 1: The Night Song');
  assert.equal(nextScene(scenes, 'Scene 3: The sandbank'), '');
  // Scenes with no numbers run in their own order.
  assert.equal(firstScene(['The dock', 'The tavern']), 'The dock');
  assert.equal(nextScene(['The dock', 'The tavern'], 'The dock'), 'The tavern');
  assert.equal(firstScene([]), '');
  // A scene already played is passed over.
  assert.equal(
    nextScene(scenes, 'Scene 1: The Night Song', new Set(['Scene 2: The Pilots’ Hall'])),
    'Scene 3: The sandbank',
  );
});

test('the scene list says what was played, what comes next and what was skipped', () => {
  const [cart, one, two, three, four] = [
      'If Ila was taken',
      'Scene 1',
      'Scene 2',
      'Scene 3',
      'Scene 4',
    ],
    scenes = [cart, one, two, three, four],
    min = 60000,
    at = (...visits: [string, number][]) =>
      visits.map(([scene, minutes]) => ({ scene, at: minutes * min }));
  const states = (now: string, ...visits: [string, number][]) =>
    scenes.map((s) => sceneStates(scenes, now, at(...visits)).get(s));
  // Before the game, and in its first scene. The side branch waits until the table goes there.
  assert.deepEqual(states(''), ['aside', 'next', 'later', 'later', 'later']);
  assert.deepEqual(states(one, [one, 0]), ['aside', 'now', 'next', 'later', 'later']);
  // Scene 2 was passed over: it can still be played, and it isn't called played.
  assert.deepEqual(states(three, [one, 0], [three, 30]), [
    'aside',
    'played',
    'skipped',
    'now',
    'next',
  ]);
  // A scene opened by mistake and left within a minute doesn't count.
  assert.deepEqual(states(one, [one, 0], [two, 20], [one, 20.5]), [
    'aside',
    'now',
    'next',
    'later',
    'later',
  ]);
  // Going back to a scene, the ones played since are passed over for what comes next.
  assert.deepEqual(states(one, [one, 0], [two, 20], [one, 50]), [
    'aside',
    'now',
    'played',
    'next',
    'later',
  ]);
  // Waypoint opened halfway through a night: what comes before is taken as played.
  assert.deepEqual(states(three, [three, 0]), ['aside', 'played', 'played', 'now', 'next']);
  assert.deepEqual(states(cart, [cart, 0]), ['now', 'next', 'later', 'later', 'later']);
});

test('a scene pressed by mistake is taken back, with the visit it made', () => {
  const kept = new Map<string, string>(),
    g = globalThis as Record<string, unknown>,
    was = ['localStorage', 'window'].map(
      (k) => [k, Object.getOwnPropertyDescriptor(g, k)] as const,
    );
  Object.defineProperty(g, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => void kept.set(k, v),
      removeItem: (k: string) => void kept.delete(k),
    },
  });
  Object.defineProperty(g, 'window', { configurable: true, value: new EventTarget() });
  try {
    saveScene('s1', 'Scene 1', 1000);
    const visits = sceneVisits('s1');
    saveScene('s1', 'Scene 2', 2000);
    assert.equal(sceneVisits('s1').length, 2);
    takeBackScene('s1', 'Scene 1', visits);
    assert.equal(savedScene('s1'), 'Scene 1');
    assert.deepEqual(sceneVisits('s1'), [{ scene: 'Scene 1', at: 1000 }]);
    // The night's first press taken back: nothing has started.
    takeBackScene('s1', '', []);
    assert.equal(savedScene('s1'), '');
    assert.deepEqual(sceneVisits('s1'), []);
  } finally {
    for (const [k, own] of was)
      if (own) Object.defineProperty(g, k, own);
      else delete g[k];
  }
});

test('the time the night ends is counted from the scene the table is in', () => {
  const [one, two] = installed.sessions.map((s) => timeline(s.plan)),
    port = 'Scene 3: The port';
  assert.equal(minutesLeft(one, 0, ''), 210);
  assert.equal(minutesLeft(one, 100, port), 110);
  // Reached late, everything after it is still to come; reached early, so is the whole of it.
  assert.equal(minutesLeft(one, 170, port), 75);
  assert.equal(minutesLeft(one, 30, port), 120);
  // One line for two scenes ("Scenes 4 and 5") counts for both.
  assert.equal(minutesLeft(two, 140, 'Scene 5: Down to the bell'), 70);
  // A scene the timeline doesn't name leaves the plan's own time, which never goes below nothing.
  assert.equal(minutesLeft(one, 100, 'The tavern'), 110);
  assert.equal(minutesLeft(one, 300, ''), 0);
  assert.equal(minutesLeft([], 10, port), 0);
});

test('the night opens and ends with the guide’s own words for it', () => {
  const [s1, s2] = installed.sessions,
    end = guidePart(s1.plan, /^End of session\b/i);
  assert.match(guidePart(s2.plan, /^Opening recap\b/i), /^Start with a recap/);
  assert.match(end, /^\*\*The closing question:\*\*/);
  assert.ok(!/^#{2,3} /m.test(end), 'only that part');
  assert.equal(guidePart(s1.plan, /^Opening recap\b/i), '', 'the first night has none');
});

test('typed quotation marks turn the right way, whatever pieces the text comes in', () => {
  const whole = (text: string) => curler()(text);
  assert.equal(whole('"Rest your oar," she says.'), '“Rest your oar,” she says.');
  assert.equal(whole("It's the Hushmen's lamp."), 'It’s the Hushmen’s lamp.');
  assert.equal(whole('He said, "She told me \'go\'."'), 'He said, “She told me ‘go’.”');
  assert.equal(whole("'Tis late, and the '90s are gone."), '’Tis late, and the ’90s are gone.');
  assert.equal(whole('("Who?")'), '(“Who?”)');
  // A name or an italic word is shown as its own piece: the marks beside it still know where they are.
  const curl = curler();
  assert.equal(
    curl('"') + curl('Ila') + curl('," he says, "') + curl('wait') + curl('."'),
    '“Ila,” he says, “wait.”',
  );
  // A name by itself never leans on the one before it.
  assert.deepEqual(['"Still" water', '"Tea" at Sallow\'s'].map(curly), [
    '“Still” water',
    '“Tea” at Sallow’s',
  ]);
  // The length never changes, so what was found in the text is still where it was.
  for (const s of installed.sessions) assert.equal(whole(s.plan).length, s.plan.length);
});

test('Open game goes to the paired world’s game page', () => {
  assert.equal(
    gameLink({ origin: 'https://dnd-z.forge-vtt.com' }),
    'https://dnd-z.forge-vtt.com/game',
  );
  assert.equal(gameLink({ origin: 'http://localhost:30000/' }), 'http://localhost:30000/game');
  assert.equal(gameLink({ origin: '' }), null);
  assert.equal(gameLink({ origin: 'javascript:alert(1)' }), null);
  assert.equal(gameLink(null), null);
});

test('the setup checklist ticks off what a new campaign already has', () => {
  const fresh: Campaign = {
    ...demo,
    id: 'fresh',
    memory: undefined,
    sessions: [{ ...demo.sessions[0], plan: ' ' }],
  };
  assert.deepEqual(
    setupSteps(fresh).map((s) => s.done),
    [false, false, false, false, false],
  );
  assert.deepEqual(
    setupSteps(exampleCampaign).map((s) => [s.id, s.done]),
    [
      ['party', false],
      ['world', true],
      ['plan', true],
      ['known', true],
      ['site', false],
    ],
  );
  assert.equal(setupSteps(setSiteExtras(fresh, { intro: 'Hi' }))[4].done, true);
});

// What the DM typed at the first real game (20 December 2026), as the campaign stood that afternoon.
const played = {
  ...installed,
  memory: {
    ...memoryOf(installed),
    roster: [
      { id: 'r1', name: 'Osgar Lionheart', player: 'A', level: 3, notes: 'Paladin 3' },
      { id: 'r2', name: 'Zharra "Swift" Swiftwater', player: 'B', level: 3, notes: 'Monk 3' },
      { id: 'r3', name: 'Skarth', player: 'C', level: 3, notes: 'Rogue 3' },
      { id: 'r4', name: 'Jelmar Oakwick', player: 'D', level: 3, notes: 'Artificer 3' },
    ],
  },
} as Campaign;
const typed = (query: string, scene = 'Scene 3: The port') =>
  tableSearch(played, played.sessions[0], query, scene);
test('a plain question finds the page that answers it, with the answer on its line', () => {
  for (const query of ['WHAT ARE THE DAYS OF', 'days of the week']) {
    const [first] = typed(query);
    assert.equal(first.title, '2.5 The Calendar and the Notation', query);
    assert.match(first.line, /days of the week.*Vaerday, Ossday, Hiemeday, Calladay/, query);
  }
  assert.equal(typed('calendar')[0].title, '2.5 The Calendar and the Notation');
  assert.equal(typed('calandar')[0].title, '2.5 The Calendar and the Notation');
  // Ctrl K asks the same search.
  assert.equal(
    searchCampaign(played, 'what are the days of')[0].title,
    '2.5 The Calendar and the Notation',
  );
});
test('setting off somewhere finds the travel cards first', () => {
  const road = ['any-road-travel', 'p727-dnd-any-journey'];
  for (const query of [
    "They decide to go north to Jelmor's family estate",
    'they go north',
    'go north',
    'leave town',
    'leave Pellmoor',
    'they set off',
  ])
    assert.deepEqual(
      typed(query)
        .slice(0, 2)
        .map((h) => h.id)
        .sort(),
      road,
      query,
    );
  assert.ok(road.includes(searchPlays('they go north', pb.anytime)[0].id));
  // Doing something else in the same words is not a journey.
  for (const query of [
    'they go for Cobb’s box',
    'they run away from Quill',
    'leave Cobb to drown',
    'they walk away',
    'they get out of the water',
  ])
    assert.equal(travelling(query, new Set(['pellmoor'])), 0, query);
  assert.equal(typed("They go for Cobb's box")[0].id, 'p727-act1-s01-cobbs-box');
  // A place across town comes before the road.
  assert.match(typed('they go to the Landing House')[0].title, /Landing House/);
});
test('a name is found however it is spelt', () => {
  for (const query of ['Jelmor', 'jelmr', 'Jelmar', 'oakwik'])
    assert.equal(typed(query)[0].title, 'Jelmar Oakwick', query);
  assert.equal(typed('mother salow')[0].title, 'Mother Sallow');
  assert.equal(typed('who is mother sallow')[0].title, 'Mother Sallow');
  assert.equal(typed('Ila')[0].title, 'Ila Harrow');
  assert.ok(
    nearWord('jelmar', 'jelmor') && nearWord('quill', 'qiull') && nearWord('ila', 'ila') === false,
  );
  assert.ok(nearWord('stillwater', 'stilwatter') && nearWord('bell', 'ball'));
  assert.equal(nearWord('cat', 'car'), false);
  assert.equal(nearWord('harrow', 'barrow'), false);
});
test('the lookup says what each find is, tonight’s first', () => {
  const found = typed('quill');
  assert.ok(found.some((h) => h.label === 'This scene') && found.some((h) => h.label === 'NPC'));
  assert.ok(found.every((h) => h.play || h.line || h.kind !== 'Wiki'));
  assert.equal(typed('Skarth')[0].label, 'Your party');
  assert.deepEqual(typed('q'), []);
  assert.deepEqual(typed('zzzzzzz'), []);
  // Another night's card is still found, after tonight's.
  const dive = typed('dive to the belfry');
  assert.ok(dive.some((h) => h.label === 'S2'));
});

test('the clock stops with the app and goes on with the game', () => {
  const kept = new Map<string, string>(),
    g = globalThis as Record<string, unknown>,
    was = Object.getOwnPropertyDescriptor(g, 'localStorage'),
    minute = 60000,
    hour = 60 * minute;
  Object.defineProperty(g, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => void kept.set(k, v),
    },
  });
  try {
    // Closed mid-game: it stops where the app was last open, and goes on from there.
    startClock('n1', 1000);
    for (let t = 1000; t <= 1000 + 40 * minute; t += 15000) beatClock('n1', t);
    settleClock('n1');
    assert.equal(clockMs(loadClock('n1'), 1000 + 9 * hour), 40 * minute);
    startClock('n1', 1000 + 5 * hour);
    assert.equal(clockMs(loadClock('n1'), 1000 + 5 * hour + 10 * minute), 50 * minute);
    assert.equal(loadClock('n1').closed, undefined);
    // Asleep for an hour with the game open: the hour doesn't count.
    beatClock('n1', 1000 + 5 * hour + 10 * minute);
    beatClock('n1', 1000 + 6 * hour + 10 * minute);
    assert.equal(clockMs(loadClock('n1'), 1000 + 6 * hour + 20 * minute), 60 * minute);
    // One the DM paused stays paused when they come back.
    pauseClock('n1', 1000 + 6 * hour + 20 * minute);
    startClock('n1', 1000 + 7 * hour);
    assert.deepEqual(loadClock('n1'), { start: null, banked: 60 * minute });
    // Closed at an earlier time than it had already stopped: the time between comes off.
    saveClock('n1', { start: null, banked: 3 * hour, closed: 10 * hour });
    closeClock('n1', 8 * hour);
    assert.deepEqual(loadClock('n1'), { start: null, banked: hour, closed: 8 * hour });
    // A clock from before the app noted the time stops at the last thing that happened; with nothing known it is left.
    saveClock('n2', { start: 1000, banked: 0 });
    settleClock('n2');
    assert.equal(loadClock('n2').start, 1000);
    settleClock('n2', 1000 + 146 * minute);
    assert.equal(clockMs(loadClock('n2'), 1000 + 130 * hour), 146 * minute);

    // The night of 20 December: started, four things recorded, never wrapped up.
    const at = (t: string) => Date.parse('2026-12-20T' + t + ':00.000Z'),
      s1 = played.sessions[0],
      night = {
        ...played,
        events: [
          {
            id: 'e1',
            sessionId: s1.id,
            text: 'They speak gently to Ila.',
            style: 'Roleplay',
            enjoyment: 'Neutral',
            date: '2026-12-20T19:57:00.000Z',
          },
        ],
        memory: {
          ...memoryOf(played),
          foundry: {
            ...foundryOf(played),
            log: [
              { id: 'l1', at: '2026-12-20T22:03:00.000Z', sessionId: s1.id, who: 'Oak', text: 'x' },
            ],
          },
        },
      } as Campaign;
    assert.equal(leftOpen(night, s1, at('23:59')), null, 'never run here');
    saveClock(s1.id, { start: at('19:37'), banked: 0 });
    assert.equal(lastAction(night, s1.id), at('22:03'));
    assert.equal(leftOpen(night, s1, at('23:59')), null, 'a break at the table');
    const later = at('22:03') + 5 * 24 * hour;
    assert.deepEqual(leftOpen(night, s1, later), { at: at('22:03') });
    assert.equal(leftOpen(night, { ...s1, done: true }, later), null);
    // Pressing something days later is the DM coming back, not the night going on.
    notePress(night, s1.id, later);
    assert.deepEqual(leftOpen(night, s1, later), { at: at('22:03') });
    closeClock(s1.id, at('22:03'));
    assert.equal(clockMs(loadClock(s1.id), later), 146 * minute);
    // Carrying on: not asked again until something more happens and it is left once more.
    goingOn(s1.id, at('22:03'));
    assert.equal(leftOpen(night, s1, later), null);
    notePress(night, s1.id, later, true);
    assert.equal(lastAction(night, s1.id), later);
    assert.deepEqual(leftOpen(night, s1, later + 9 * hour), { at: later });
    // Under way, and so where Waypoint opens: something recorded or a scene started, until it is wrapped up.
    const fresh = { ...night, events: [], memory: { ...memoryOf(night), markers: [] } } as Campaign;
    assert(underWay(night, s1) && !underWay(night, { ...s1, done: true }));
    assert(!underWay(fresh, s1) && !underWay(night, played.sessions[1]));
    localStorage.setItem('waypoint-scene:' + s1.id, 'Scene 1: The old dock');
    assert(underWay(fresh, s1));
    localStorage.setItem('waypoint-scene:' + s1.id, '');
    const marked = { id: 'm', sessionId: s1.id, kind: 'Promise', text: '', created: '' };
    assert(underWay({ ...fresh, memory: { ...fresh.memory, markers: [marked] } } as Campaign, s1));
  } finally {
    if (was) Object.defineProperty(g, 'localStorage', was);
    else delete g.localStorage;
  }
});

test('every scene of the guides is cut into one page, and no part of it is lost', () => {
  const anytime = memoryOf(installed).playbook!.anytime || [],
    nights = installed.sessions.map((s) => ({ s, pages: scenePages(s, anytime) })),
    pages = nights.flatMap((n) => n.pages),
    having = (part: (p: ScenePage) => unknown) => pages.filter(part).length;
  assert.equal(pages.length, 155);
  assert.equal(
    having((p) => p.plain),
    0,
  );
  assert.equal(
    having((p) => p.optional),
    6,
  );
  // The guides label nearly every scene the same way; most of the rest have nothing to say there.
  for (const [part, least] of [
    ['where', 150],
    ['going', 120],
    ['bring', 150],
    ['ends', 150],
  ] as const)
    assert.ok(having((p) => p[part]) >= least, part);
  assert.ok(having((p) => p.says.length) >= 135);
  assert.ok(having((p) => p.groups.some((g) => g.title === 'If they…')) >= 130);
  for (const { s, pages } of nights)
    for (const p of pages) {
      const at = s.title + ', ' + p.scene;
      // Every word of the scene is somewhere on its page, or is one of the labels it was cut by.
      const shown = wordsOnly(
        [
          'Where and why. What’s really going on. What they can learn here. Bring it back. How it ends.',
          'Voice Mannerism Wants First words Sample lines',
          p.where,
          p.going,
          p.bring,
          p.ends,
          ...p.says.flatMap((b) => [b.when, b.text, b.note]),
          ...p.groups.flatMap((g) => [
            g.title,
            g.note,
            ...g.items.flatMap((i) => [
              i.label,
              i.text,
              i.then,
              ...i.says.flatMap((b) => [b.text, b.note]),
            ]),
          ]),
          ...p.facts.flatMap((f) => [f.label, f.text]),
          ...p.notes.flatMap((n) => [n.title, n.text]),
          ...p.here.flatMap((h) => [
            h.name,
            h.about,
            h.voice,
            h.manner,
            h.wants,
            h.firstWhen,
            h.first,
            ...h.lines,
            h.more,
          ]),
        ].join(' '),
      ).toLowerCase();
      const words =
          wordsOnly(p.text)
            .toLowerCase()
            .match(/\p{L}{5,}/gu) || [],
        lost = words.filter((w) => !shown.includes(w));
      assert.ok(lost.length < 2, at + ' lost ' + lost.join(' '));
      // A box or a list in the scene stays one: none is squeezed into a line of another part.
      for (const t of [p.where, p.going, p.bring, p.ends, ...p.says.map((b) => b.note)])
        assert.ok(!/>\s*\*\*SAY|(?:^|\s)- \*\*/.test(t), at + ': ' + t.slice(0, 80));
      for (const [n, b] of p.says.entries()) assert.ok(b.text && (b.when || !n), at + ' box ' + n);
      for (const g of p.groups)
        for (const i of g.items) assert.ok(i.label && i.label.length < 90, at + ': ' + i.label);
      // Every card it opens is one of the night's or the playbook's.
      for (const id of [...p.groups.flatMap((g) => g.items.map((i) => i.play)), ...p.ready])
        assert.ok(!id || [...s.branches, ...anytime].some((b) => b.id === id), at + ': ' + id);
    }
});

test('the first night’s pages have what the table needs, in the guide’s own words', () => {
  const s1 = installed.sessions[0],
    [dock, tea, port, quill, shore] = scenePages(s1, memoryOf(installed).playbook!.anytime);
  assert.deepEqual(
    [dock, tea, port, quill, shore].map((p) => p.title + (p.optional ? '?' : '')),
    [
      'The old dock',
      "Tea at Mother Sallow's",
      'The port?',
      'Quill comes for the quota',
      'Night on the Old Shore',
    ],
  );
  assert.deepEqual(
    dock.says.map((b) => b.when),
    ['', 'When Ila shows the Heart'],
  );
  assert.ok(!/^["“]/.test(dock.says[0].text));
  assert.equal(dock.groups.length, 1);
  assert.deepEqual(
    dock.groups[0].items.map((i) => i.label),
    [
      'Are kind',
      'Are rude or demand the Heart',
      'Try to take it',
      'Ask her along',
      'Walk past to the Quays',
    ],
  );
  assert.equal(dock.facts[2].dc, 'DC 13');
  assert.equal(dock.facts[3].label, 'Her mother, Nessa, lives far north');
  assert.equal(dock.here[0].name, 'Ila Harrow');
  assert.ok(dock.here[0].voice && dock.here[0].first && dock.here[0].lines.length);
  // People described in a list are in the scene, and the list still offers them.
  assert.ok(port.here.some((p) => /Orsolo Venn/.test(p.name) && p.lines.length));
  assert.equal(port.groups[1].title, 'People they can meet');
  // What the guide says about reading a box goes with it.
  assert.equal(shore.says[0].when, 'The song');
  assert.match(shore.says[0].note, /^Every night, raid or not\. Read this as/);
  // A box inside a list belongs to the thing above it, and the list goes on after it.
  const armory = scenePages(installed.sessions[8])[0].groups[0].items,
    ring = armory.find((i) => i.label === 'Ring Vaer')!;
  assert.equal(ring.says.length, 1);
  assert.equal(armory.at(-1)!.label, 'After it rings');
  // A side scene has a page of its own, before the night's first numbered one.
  assert.match(scenePages(installed.sessions[1])[0].title, /^If Ila was taken/);
});

test('a line that sends the DM to a box or a fight brings it along', () => {
  const session = (n: string) => installed.sessions.find((s) => s.title.startsWith(n + ':'))!,
    page = (n: string, title: string) =>
      scenePages(session(n)).find((p) => p.title === title) || assert.fail(title),
    choice = (p: ScenePage, label: string) =>
      p.groups.flatMap((g) => g.items).find((i) => i.label === label) || assert.fail(label);
  // "Read the box below": the scene's next box, without taking it from the scene.
  const dock = page('Session 1', 'The old dock');
  assert.match(choice(dock, 'Are kind').says[0].text, /^She folds back the oilskin/);
  assert.equal(dock.says.length, 2);
  assert.match(
    choice(page('Session 14', 'The climb'), 'Fly or use magic').says[0].text,
    /^The last ten feet are a lip of ice/,
  );
  // "Read Rook's box from the plan above": the plan's own box is how the scene opens.
  assert.match(
    page('Session 6', "Rook's commission").says[0].text,
    /^I don't have time for pleasantries/,
  );
  assert.match(page('Session 3', 'The letter').says[0].text, /^To those who carried the Heart/);
  assert.deepEqual(choice(dock, 'Ask her along').says, [], 'nothing to read there');

  // A fight its words send to, by name where they give one; '' when they don't; none where they send to none.
  const sent = (n: string, title: string, label: string) => {
    const p = page(n, title),
      c = choice(p, label),
      tonight = sessionEncounters(pb, session(n).id),
      id = fightSent(c.text + ' ' + c.then, c.label + ' ' + p.title, tonight, pb);
    return id ? tonight.find((e) => e.id === id)!.title : id;
  };
  assert.equal(sent('Session 9', "Vaer's Belfry", 'Go up to ring'), 'Chain-room knights');
  assert.equal(
    sent('Session 7', 'The Blanks at the Hall of Tithes', 'Fight the line'),
    'Hushmen Line at the Hall of Tithes',
  );
  assert.equal(sent('Session 19A', 'Grey riders', "Won't, three times"), '');
  assert.equal(sent('Session 1', 'The old dock', 'Are kind'), undefined);
});

test('pressing what they did records that, and makes a card’s changes only when the card is about it', () => {
  const s1 = installed.sessions[0],
    cards = [...s1.branches, ...(memoryOf(installed).playbook!.anytime || [])],
    [dock, tea, port, quill] = scenePages(s1, cards),
    did = (page: ScenePage, label: string) => {
      const choice = page.groups.flatMap((g) => g.items).find((i) => i.label === label);
      assert.ok(choice, label);
      return doings(page, choice, cards);
    };
  // The guide opens the bargain's card beside "charm her": charming her isn't taking the bargain.
  const charm = did(tea, 'Charm her');
  assert.deepEqual(charm.did, { text: "They charm her (Tea at Mother Sallow's)." });
  assert.equal(charm.card!.play!.title, "They accept Mother Sallow's three-day bargain");
  const lie = did(quill, 'Lie to him');
  assert.equal(lie.did.text, 'They lie to Quill.');
  assert.ok(lie.did.play && !lie.card);
  // Two choices open one card: each is recorded in its own words, with the card's changes.
  assert.equal(did(quill, 'Bribe him').did.text, 'They bribe him (Quill comes for the quota).');
  assert.ok(did(quill, 'Bribe him').did.play);
  // Under "If they…" the guide's "If they split up" is only "Split up", and is recorded whole.
  assert.equal(did(port, 'Split up').did.text, 'They split up (The port).');
  assert.match(did(port, 'Master Orsolo Venn').did.text, /^They met Master Orsolo Venn/);
  assert.equal(learntText(dock.facts[3]), 'They learned: Her mother, Nessa, lives far north.');
});

test('a plan with no scenes, or none of the guides’ labels, still makes a page', () => {
  const bare = scenePages({
    plan: 'They meet a stranger on the bridge.\n\nThen it rains.',
    branches: [],
  });
  assert.equal(bare.length, 1);
  assert.deepEqual([bare[0].title, bare[0].plain], ['Tonight', true]);
  assert.match(bare[0].text, /^They meet a stranger[^]*rains\.$/);
  // Its cards are what they might do.
  const s = demo.sessions[0],
    night = scenePages(s);
  assert.ok(night.length >= 1);
  assert.ok(night.some((p) => p.groups.some((g) => g.items.length)));
  assert.deepEqual(scenePages({ plan: '', branches: [] })[0].groups, []);
  // Scenes in the DM's own words keep them.
  const own = scenePages({
    plan: '## Running this session\n\n### Scene 1: The bridge\n\nA stranger waits.\n\n- He wants a coin.\n- He knows the way.\n\n### Scene 2: Rain\n\n> **SAY:** "It rains."',
    branches: [],
  });
  assert.deepEqual(
    own.map((p) => [p.title, p.plain]),
    [
      ['The bridge', true],
      ['Rain', false],
    ],
  );
  assert.equal(own[1].says[0].text, 'It rains.');
});

test('Undo takes back exactly what one press recorded', () => {
  const s1 = played.sessions[0],
    overboard = s1.branches.find((p) => p.id === 'p727-act1-s01-man-overboard')!,
    gentle = s1.branches.find((p) => p.id !== overboard.id && p.effects?.length)!,
    faction = overboard.standing![0].page,
    standing = (c: Campaign) => memoryOf(c).pages.find((p) => p.id === faction)!.standing,
    state = (c: Campaign) => stateOf(memoryOf(c).playbook!),
    first = newStamp(),
    second = { ...newStamp(), date: '2030-01-01T00:00:00.000Z' };
  let c = recordPlay(played, overboard, s1.id, first);
  assert.equal(c.events.at(-1)!.text, overboard.title + '.');
  assert.equal(state(c).a1_crossing, 'owed');
  assert.equal(standing(c)!.value, (standing(played)?.value || 0) + 1);
  c = recordPlay(c, gentle, s1.id, second);
  // Something else recorded since stays recorded.
  const back = takeBack(c, first);
  assert.deepEqual(back.kept, []);
  assert.deepEqual(
    back.campaign.events.map((e) => e.id),
    [...played.events.map((e) => e.id), second.event],
  );
  assert.equal(state(back.campaign).a1_crossing, state(played).a1_crossing);
  assert.deepEqual(standing(back.campaign), standing(played));
  assert.ok(memoryOf(back.campaign).playbook!.log.find((l) => l.id === first.log)!.undone);
  assert.ok(validateCampaign(back.campaign));
  // A flag changed again since keeps its later value, and is named.
  const moved = recordPlay(played, overboard, s1.id, first),
    m = memoryOf(moved),
    set = {
      ...moved,
      memory: { ...m, playbook: setFlag(m.playbook!, 'a1_crossing', 'none', s1.id) },
    };
  assert.equal(takeBack(set, first).kept.length, 1);
  assert.equal(state(takeBack(set, first).campaign).a1_crossing, 'none');
  // A card recorded in the words the DM pressed still belongs to its card.
  const said = recordPlay(played, overboard, s1.id, first, 'They jumped in after Pim.').events.at(
    -1,
  )!;
  assert.deepEqual([said.text, said.branchId], ['They jumped in after Pim.', overboard.id]);
  // A line no card covers changes nothing else, and comes back alone.
  const noted = jotDown(played, 'They named the boat.', s1.id, second);
  assert.equal(noted.events.at(-1)!.text, 'They named the boat.');
  assert.equal(noted.events.at(-1)!.branchId, undefined);
  assert.ok(validateCampaign(noted));
  assert.deepEqual(takeBack(noted, second).campaign.events, played.events);
  // Only the changes the DM kept in the review are made, and they come back the same way.
  const some = changeWorld(played, overboard, s1.id, first, { changes: [], standing: [] });
  assert.deepEqual(state(some), state(played));
  assert.deepEqual(standing(some), standing(played));
});

// WAYPOINT_SITE_OUT=<file> also writes the player site from the installed campaign, as it should stand now.
// Entries sent before their session was played are left out, so the file shows what the party should know right now.
if (process.env.WAYPOINT_SITE_OUT) {
  const now = installed.sessions.findIndex((x) => !x.done);
  const early = sentEntries(installed)
    .filter((e) => {
      const p = pb.playerWiki?.find((x) => x.id === e.id);
      return p && entryStatus(takeDown(installed, e.id), p, Math.max(0, now)) === 'later';
    })
    .map((e) => e.id);
  fs.writeFileSync(process.env.WAYPOINT_SITE_OUT, siteHtml(early.reduce(takeDown, installed)));
  console.log('site written without', early.length ? early.join(', ') : 'nothing');
}
if (skipped) console.log(skipped + ' checks left out (ONLY=' + process.env.ONLY + ').');
console.log(
  failures
    ? failures + ' failed'
    : skipped
      ? 'The checks that ran passed.'
      : 'All playbook checks passed.',
);
process.exit(failures ? 1 : 0);
