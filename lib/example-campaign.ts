import { demo, type Campaign } from './campaign';
import { homebrewReference, type HomebrewBlock } from './homebrew';
import { emptyMemory, type WikiPage } from './memory';

// The example campaign a new DM opens on first run: The Hollow Crown with a small wiki that links to itself, so the reader,
// the relationship web, standing and clocks have something to show, and two homebrew creatures with fight notes, so the
// Combat tab and the Rules library do too. Nothing here is played yet: no events, no notes.
const at = '2026-11-01T18:00:00.000Z';
const page = (
  p: Partial<WikiPage> & Pick<WikiPage, 'id' | 'title' | 'kind' | 'body'>,
): WikiPage => ({
  aliases: '',
  status: 'Confirmed',
  visibility: 'Party knows',
  sourceId: '',
  quote: '',
  updated: at,
  history: [],
  ...p,
});
const pages: WikiPage[] = [
  page({
    id: 'ex-briar-glen',
    title: 'Briar Glen',
    kind: 'Location',
    aliases: 'the village',
    body: 'A rain-soaked village of slate roofs and apple orchards on the edge of the Thornwood. Travellers sleep at the Lantern & Thorn, where Mara Ashdown pours the cider. Captain Voss keeps the peace. The old bell tower has stood empty for a century, and its bell still rings at midnight.',
    related: ['ex-mara', 'ex-voss', 'ex-tower'],
    relations: { 'ex-mara': 'home of', 'ex-voss': 'guarded by', 'ex-tower': 'overlooked by' },
  }),
  page({
    id: 'ex-mara',
    title: 'Mara Ashdown',
    kind: 'NPC',
    aliases: 'Mara, innkeeper',
    body: 'Keeps the Lantern & Thorn in Briar Glen. Warm, nosy and never forgets a face. She was the last to see the missing courier, and she kept the torn blue cloak he left behind. She will trade gossip for news from the road.',
    related: ['ex-courier'],
    relations: { 'ex-courier': 'last saw' },
  }),
  page({
    id: 'ex-voss',
    title: 'Captain Voss',
    kind: 'NPC',
    aliases: 'Voss',
    body: 'Commands the Glen Watch. Sealed the old bell tower the night the courier vanished and turns everyone away. He is not hiding a crime: on the stairs he heard his dead brother call his name, and he is afraid of what answered.',
    status: 'Confirmed',
    visibility: 'DM only',
    related: ['ex-watch', 'ex-tower'],
    relations: { 'ex-watch': 'commands', 'ex-tower': 'sealed' },
  }),
  page({
    id: 'ex-pell',
    title: 'Pell',
    kind: 'NPC',
    aliases: 'gravedigger',
    body: 'Briar Glen’s nervous gravedigger. Swears a grave in the old cemetery was opened from below. He knows the tunnel that runs from the cemetery to the foot of the old bell tower, and an old verse that holds the oathkeeper’s name.',
    status: 'Rumor',
    related: ['ex-tower', 'ex-oathkeeper'],
    relations: { 'ex-tower': 'knows a way into', 'ex-oathkeeper': 'remembers' },
  }),
  page({
    id: 'ex-tower',
    title: 'The old bell tower',
    kind: 'Location',
    aliases: 'bell tower',
    body: 'Empty for a hundred years, sealed now by Captain Voss. At midnight blue light rises from the well beside it and silver dust settles on the stones. The courier is hiding in the chamber beneath it with the Hollow Crown.',
    status: 'Unresolved',
    visibility: 'DM only',
    related: ['ex-crown', 'ex-oathkeeper'],
    relations: { 'ex-crown': 'hides', 'ex-oathkeeper': 'haunted by' },
  }),
  page({
    id: 'ex-oathkeeper',
    title: 'The oathkeeper',
    kind: 'NPC',
    aliases: 'oathkeeper, Ser Aldous Wren',
    body: 'A restless knight sworn to guard the Hollow Crown, long dead and still on duty. It wants its forgotten name, Ser Aldous Wren, spoken aloud, not a fight. The name is carved on a cracked grave in the cemetery.',
    status: 'Planned',
    visibility: 'DM only',
    related: ['ex-crown'],
    relations: { 'ex-crown': 'guards' },
  }),
  page({
    id: 'ex-crown',
    title: 'The Hollow Crown',
    kind: 'Item',
    aliases: 'silver crown',
    body: 'A crown of tarnished silver that remembers its last wearer. Whoever holds it hears that wearer’s voice. Rival claimants beneath the roots of the Thornwood want it back, and each will offer the party a different price.',
    status: 'Unresolved',
    visibility: 'DM only',
  }),
  page({
    id: 'ex-courier',
    title: 'The missing courier',
    kind: 'Quest',
    aliases: 'courier',
    body: 'A royal courier rode into Briar Glen with a sealed box and never rode out. Mara Ashdown has his cloak. Captain Voss will not say what he found in the tower.',
    status: 'Unresolved',
    clock: {
      progress: 2,
      stakes:
        'When it fills, the oathkeeper takes the crown back underground, and the courier with it.',
    },
    related: ['ex-tower', 'ex-crown'],
    relations: { 'ex-tower': 'leads to', 'ex-crown': 'carried' },
  }),
  page({
    id: 'ex-watch',
    title: 'The Glen Watch',
    kind: 'Faction',
    aliases: 'watch',
    body: 'Six tired villagers with spears and one captain. They trust Captain Voss, distrust strangers, and would rather keep the peace than learn the truth about the tower.',
    standing: { value: 0, log: [] },
    related: ['ex-briar-glen'],
    relations: { 'ex-briar-glen': 'protects' },
  }),
];
// Reskinned from the SRD Specter and Swarm of Rats, with the numbers unchanged and a way out of each fight.
const warden: HomebrewBlock = {
  id: 'hb-ex-tower-warden',
  name: 'Tower Warden',
  cr: '1',
  base: 'Specter',
  body: [
    'Medium undead. The oathkeeper’s shadow in rusted mail, left to hold the tower stairs.',
    'Armor class\n12',
    'Hit points\n22 (5d8)',
    'Speed\nwalk 0 ft., fly 50 ft. (hover)',
    'Ability scores\nSTR 1 (-5) · DEX 14 (+2) · CON 11 (+0) · INT 10 (+0) · WIS 10 (+0) · CHA 11 (+0)',
    'Resistances\nAcid, cold, fire, lightning, thunder; bludgeoning, piercing and slashing from nonmagical attacks',
    'Damage immunities\nNecrotic, poison',
    'Condition immunities\nCharmed, exhaustion, grappled, paralyzed, petrified, poisoned, prone, restrained, unconscious',
    'Senses\nDarkvision 60 ft.',
    'Passive perception\n10',
    'Languages\nUnderstands Common but can’t speak',
    'Traits\nIncorporeal Movement. The warden can move through other creatures and objects as if they were difficult terrain. It takes 5 (1d10) force damage if it ends its turn inside an object.\nBound to the Stairs. The warden can’t leave the tower.\nIts True Name. If a creature speaks the name Ser Aldous Wren where the warden can hear it, the warden lowers its blade and the fight ends.',
    'Actions\nCold Grip. Melee Spell Attack: +4 to hit, reach 5 ft., one creature. Hit: 10 (3d6) necrotic damage. The target must succeed on a DC 10 Constitution saving throw or its hit point maximum is reduced by the damage taken until it finishes a long rest. The target dies if this reduces its hit point maximum to 0.',
  ].join('\n\n'),
  from: JSON.stringify(['Creature', 'MM', 'Specter']),
  edition: '2014',
  source: 'MM',
  updated: at,
};
const rats: HomebrewBlock = {
  id: 'hb-ex-grave-rats',
  name: 'Grave Rats',
  cr: '1/4',
  base: 'Swarm of Rats',
  body: [
    'Medium swarm of Tiny beasts. Cemetery rats that nest in the tunnel walls and hate the light.',
    'Armor class\n10',
    'Hit points\n24 (7d8 - 7)',
    'Speed\nwalk 30 ft.',
    'Ability scores\nSTR 9 (-1) · DEX 11 (+0) · CON 9 (-1) · INT 2 (-4) · WIS 10 (+0) · CHA 3 (-4)',
    'Resistances\nBludgeoning, piercing, slashing',
    'Condition immunities\nCharmed, frightened, grappled, paralyzed, petrified, prone, restrained, stunned',
    'Senses\nDarkvision 30 ft.',
    'Passive perception\n10',
    'Traits\nKeen Smell. The swarm has advantage on Wisdom (Perception) checks that rely on smell.\nSwarm. The swarm can occupy another creature’s space and vice versa, and can move through any opening large enough for a Tiny rat. It can’t regain hit points or gain temporary hit points.\nLight-shy. A thrown torch or a sudden bright light makes the swarm back off 15 feet.',
    'Actions\nBites. Melee Weapon Attack: +2 to hit, reach 0 ft., one target in the swarm’s space. Hit: 7 (2d6) piercing damage, or 3 (1d6) piercing damage if the swarm has half of its hit points or fewer.',
  ].join('\n\n'),
  from: JSON.stringify(['Creature', 'MM', 'Swarm of Rats']),
  edition: '2014',
  source: 'MM',
  updated: at,
};
const fights = `### Running the fights

Neither fight has to happen. Most tables reach the courier by talking or searching, and both fights have a way out.

**If they force the tower.** The Tower Warden waits on the stairs. Round 1: it asks why they have come and bars the way, and it strikes only someone who pushes past it or attacks first. After that it drains the nearest intruder, then drifts through the wall to come at whoever hangs back. It never follows anyone out of the tower. Speaking the name Ser Aldous Wren ends the fight at once; Pell or the grave in the cemetery can give it to them.

**If a search in the tunnel goes wrong.** Grave Rats pour out of a broken coffin wall, two swarms for a party of four. They go for light and noise, not the strongest hero. A thrown torch turns them, and they scatter when one swarm is gone. The real cost is time: the next midnight draws closer.`;
export const exampleCampaign: Campaign = {
  ...demo,
  sessions: demo.sessions.map((s) => ({
    ...s,
    plan: s.plan + '\n\n' + fights,
    ruleReferences: [homebrewReference(warden), homebrewReference(rats)],
  })),
  memory: {
    ...emptyMemory(),
    pages,
    pins: ['ex-briar-glen', 'ex-voss'],
    homebrew: [warden, rats],
  },
};
