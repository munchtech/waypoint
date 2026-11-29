import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { referenceOf, validRuleReferences } from '../lib/rules';
import { normalizeRules, ruleText } from '../lib/rules-import';
import { RulesStore } from '../desktop/rules-store';
import { validateCampaign, demo } from '../lib/campaign';
const pack = {
  spell: [
    {
      name: 'Test Beacon',
      source: 'TEST',
      level: 1,
      school: 'V',
      time: [{ number: 1, unit: 'action' }],
      range: { type: 'point', distance: { type: 'feet', amount: 60 } },
      components: { v: true, s: true },
      duration: [{ type: 'timed', concentration: true, duration: { type: 'minute', amount: 1 } }],
      entries: [
        'Deal {@damage 2d6} light damage. See {@condition blinded|PHB|blindness}.',
        {
          type: 'table',
          colLabels: ['Roll', 'Result'],
          rows: [
            ['1', 'Bright'],
            ['2', 'Dim'],
          ],
        },
      ],
    },
  ],
};
const normalized = normalizeRules(pack);
assert.equal(normalized.entries.length, 1);
const spell = normalized.entries[0];
assert(spell.body.includes('2d6'));
assert(spell.body.includes('blindness'));
assert(spell.body.includes('60 feet'));
assert(spell.body.includes('Concentration, 1 minute'));
assert(spell.body.includes('Roll | Result'));
assert(!spell.body.includes('{@'));
assert.equal(
  ruleText('{@atk mw} {@hit 4} to hit. {@h}7 damage. {@dc 12}'),
  'Melee Weapon Attack: +4 to hit. Hit: 7 damage. DC 12',
);
assert.equal(
  ruleText('{@actSave dex} {@dc 14}. {@actSaveFail} Burn. {@actSaveSuccess} Half.'),
  'Dexterity Saving Throw: DC 14. Failure: Burn. Success: Half.',
);
assert.equal(
  ruleText('{@quickref Cover||3||half cover} and {@filter beasts|bestiary|type=beast}'),
  'half cover and beasts',
);
assert.equal(
  normalizeRules({ monster: [{ name: 'Inherited', source: 'T', _copy: { name: 'Other' } }, null] })
    .skipped,
  2,
);
assert(validRuleReferences([referenceOf(spell)]));
assert(!validRuleReferences([null]));
assert(!validRuleReferences(Array(7).fill(referenceOf(spell))));
assert(
  validateCampaign({
    ...demo,
    sessions: demo.sessions.map((s) => ({ ...s, ruleReferences: [referenceOf(spell)] })),
  }),
);
assert(
  !validateCampaign({
    ...demo,
    sessions: demo.sessions.map((s) => ({ ...s, ruleReferences: [null] })),
  }),
);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'waypoint-rules-test-'));
let store = new RulesStore(dir, path.resolve('desktop/data/srd-5etools.json'));
const starter = store.search({});
assert(starter.total > 2000);
assert.equal(starter.entries.length, 50);
assert(starter.facets.editions.some((e) => e.value === '2014'));
assert(starter.facets.editions.some((e) => e.value === '2024'));
const goblins = store.search({ query: 'goblin', kind: 'Creature' });
assert(goblins.total > 0);
assert(store.get(goblins.entries[0].id).body.includes('Ability scores'));
for (const kind of [
  'Background',
  'Species',
  'Feature',
  'Trap',
  'Hazard',
  'Rule',
  'Sense',
  'Skill',
  'Language',
  'Object',
  'Table',
  'Vehicle',
  'Weapon mastery',
  'Class',
  'Subclass',
  'Class feature',
  'Subclass feature',
])
  assert(store.search({ kind }).total > 0, 'Missing expanded category: ' + kind);
const features = normalizeRules({
  classFeature: [
    { name: 'Training', source: 'TEST', className: 'Fighter', level: 1, entries: ['A'] },
    { name: 'Training', source: 'TEST', className: 'Wizard', level: 1, entries: ['B'] },
    { name: 'Training', source: 'TEST', className: 'Fighter', level: 2, entries: ['C'] },
  ],
});
assert.equal(
  new Set(features.entries.map((e) => e.id)).size,
  3,
  'Class features must not collide across classes and levels',
);
const fire = store.search({ query: 'fireball', kind: 'Spell', edition: '2014' });
assert(fire.total > 0);
const fireEntry = store.get(fire.entries[0].id);
assert(fireEntry.body.includes('Casting time'));
assert.equal(fireEntry.edition, '2014');
assert.equal(
  store.search({ query: 'fireball' }).entries[0].name,
  'Fireball',
  'An exact rule name must lead body mentions across all categories',
);
assert.equal(store.search({ query: '  FIREBALL  ' }).entries[0].name, 'Fireball');
const secondPage = store.search({ query: 'fire', offset: 50 });
assert(
  secondPage.entries.every(
    (entry) => !store.search({ query: 'fire' }).entries.some((first) => first.id === entry.id),
  ),
  'Ranked pages must not overlap',
);
assert.equal(store.importData([pack]).written, 1);
assert.equal(store.search({ query: 'Test Beacon', source: 'TEST' }).total, 1);
assert.equal(
  store
    .search({ query: '%' })
    .entries.every((e) => store.get(e.id).body.includes('%') || e.name.includes('%')),
  true,
);
const total = store.search({}).total;
store.importData([pack]);
assert.equal(store.search({}).total, total, 'Reimport must deduplicate');
assert.throws(() => store.importData([pack, null]));
assert.equal(store.search({}).total, total, 'Invalid batch must not partially import');
store.close();
store = new RulesStore(dir, path.resolve('desktop/data/srd-5etools.json'));
assert.equal(store.search({ query: 'Test Beacon' }).total, 1);
assert.equal(store.search({}).total, total);
store.close();
const upgradeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'waypoint-rules-upgrade-')),
  seed = path.join(upgradeDir, 'seed.json');
fs.writeFileSync(seed, JSON.stringify(pack));
let upgrade = new RulesStore(upgradeDir, seed);
upgrade.importData([{ spell: [{ ...pack.spell[0], entries: ['My imported custom version'] }] }]);
upgrade.close();
fs.writeFileSync(
  seed,
  JSON.stringify({ spell: [...pack.spell, { ...pack.spell[0], name: 'New Beacon' }] }),
);
upgrade = new RulesStore(upgradeDir, seed);
assert.equal(upgrade.search({}).total, 2);
assert(
  upgrade.get(spell.id).body.includes('My imported custom version'),
  'Bundled updates must preserve user imports',
);
upgrade.close();
// A library saved before the word index gains it on open, and overwriting an entry re-indexes its words.
const legacyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'waypoint-rules-legacy-'));
const legacy = new DatabaseSync(path.join(legacyDir, 'rules.sqlite'));
legacy.exec(
  'CREATE TABLE entries(id TEXT PRIMARY KEY,name TEXT,kind TEXT,source TEXT,edition TEXT,search TEXT,content TEXT)',
);
legacy
  .prepare('INSERT INTO entries VALUES(?,?,?,?,?,?,?)')
  .run(
    spell.id,
    spell.name,
    spell.kind,
    spell.source,
    spell.edition,
    'test beacon lantern',
    JSON.stringify(spell),
  );
legacy.close();
const migrated = new RulesStore(legacyDir);
assert.equal(migrated.search({ query: 'lant' }).total, 1, 'Old libraries must be indexed on open');
migrated.importData([{ spell: [{ ...pack.spell[0], entries: ['A quartz glow'] }] }]);
assert.equal(
  migrated.search({ query: 'quartz' }).total,
  1,
  'Overwritten entries must be re-indexed',
);
assert.equal(migrated.search({ query: 'lantern' }).total, 0, 'Replaced words must leave the index');
assert.equal(
  migrated.search({ query: 'Test-Beacon' }).total,
  1,
  'Punctuated words match as a phrase',
);
migrated.close();
console.log(
  `Rules passed: ${starter.total} starter entries, edition filters, structured formatting, inheritance skipping, reference validation, search escaping, atomic imports, deduplication and restart persistence.`,
);
console.log(
  'Expanded categories and additive library upgrades passed; user-imported overrides preserved.',
);

const record = {
  name: 'Test',
  description: 'Readable description',
  properties: { Category: 'Spells', Level: 2, 'data-datarecords': 'hidden blob' },
  publisher: 'Test publisher',
  book: 'Test Book (2024)',
};
const collection = normalizeRules([record, { ...record, publisher: 'Another publisher' }, null]);
assert.equal(collection.entries.length, 2);
assert.equal(collection.skipped, 1);
assert.equal(collection.entries[0].edition, '2024');
assert.notEqual(collection.entries[0].id, collection.entries[1].id);
assert(!collection.entries[0].body.includes('hidden blob'));
assert.equal(
  normalizeRules([{ ...record, book: 'Unknown book' }]).entries[0].edition,
  'Unspecified',
);
