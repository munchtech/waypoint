import { demo, type Campaign } from './campaign';
import { emptyMemory, type WikiPage } from './memory';

// The example campaign a new DM opens on first run: The Hollow Crown with a small wiki that links to itself, so the reader,
// the relationship web, standing and clocks have something to show. Nothing here is played yet: no events, no notes.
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
export const exampleCampaign: Campaign = {
  ...demo,
  memory: { ...emptyMemory(), pages, pins: ['ex-briar-glen', 'ex-voss'] },
};
