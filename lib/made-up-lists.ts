// What a person made up at the table is put together from (lib/made-up). The names are real old ones that are easy to say
// aloud. Nothing here says he or she, and nothing depends on the setting. Quotation marks are printed ones or single.

export const firsts =
  'Abel, Agnes, Alder, Amity, Anwen, Barnaby, Beck, Bertram, Blythe, Bramwell, Briony, Caro, Clemence, Corwin, Cuthbert, Dagny, Darrow, Delia, Dorcas, Dunstan, Ebba, Elspeth, Emmot, Enoch, Esme, Faron, Fenella, Flora, Garrick, Gwenna, Hale, Hesper, Hob, Idony, Ingram, Jasper, Jessamy, Jory, Kester, Kit, Lambert, Lettice, Lorcan, Lowen, Marigold, Merrin, Milo, Morwenna, Nell, Nye, Odo, Oswin, Perrin, Petra, Piers, Quennel, Ralf, Rhoswen, Rosamund, Rufus, Sabin, Sanna, Silas, Sorrel, Tamsin, Thea, Tibb, Ulric, Una, Verity, Wilmot, Winifred, Ysolt, Zillah'.split(
    ', ',
  );
export const lasts =
  'Ashdown, Attwater, Barrow, Bellwether, Birdsall, Bracken, Burr, Candlish, Chandler, Cobbold, Copperwick, Cray, Crumb, Dace, Dearlove, Drabble, Eddowes, Fallow, Farthing, Fennimore, Fletcher, Fogg, Gage, Garland, Gathercole, Godbold, Greaves, Hathersage, Hazard, Hollis, Honeychurch, Inkpen, Jarrow, Kettle, Kimber, Lackland, Larkin, Latch, Lightfoot, Makepeace, Marl, Merriweather, Mudge, Nettle, Nightingale, Oldacre, Parrish, Peascod, Penhallow, Pettibone, Pike, Plum, Quince, Raikes, Reddaway, Rudge, Sedge, Sparrow, Spindle, Stoker, Swann, Tallow, Thatcher, Thrupp, Tiller, Tolliver, Twelvetrees, Underhill, Vane, Wainscott, Weatherby, Whitlock, Winterbourne, Yarrow'.split(
    ', ',
  );
// What anyone notices first.
export const looks = [
  'Tall and stooped, as if every ceiling has been too low.',
  'One sleeve pinned up, and very quick with the other hand.',
  'Freckled all over, and sunburnt on top of the freckles.',
  'Soot to the elbows, and a clean white collar.',
  'A good coat, mended so often it’s mostly thread.',
  'White hair, cut short with what must have been a bread knife.',
  'Broad and slow, and very light on the stairs.',
  'Spectacles with one lens in them.',
  'A burn scar on one cheek, shaped a little like a fish.',
  'Boots far too fine for the rest of the clothes.',
  'Ink on the fingers, the chin and one ear.',
  'Small and round, under the largest hat in the room.',
  'Grey eyes, grey coat, and a bright red scarf nobody mentions.',
  'A nose that’s been broken twice, and looks ready for a third.',
  'Long plaits, with a small key tied into one of them.',
  'Young, until you see the hands.',
  'A ring on every finger but one.',
  'Thin as a rake, and eating the whole time.',
  'Flour in the eyebrows.',
  'Smells of pipe smoke and wet dog. There’s no dog.',
  'Two front teeth missing, and proud of it.',
  'Dressed for a funeral, or possibly a wedding.',
  'Carries a walking stick that never once touches the ground.',
  'Swallows tattooed up one arm, one for each crossing.',
  'An apron full of pockets, and every pocket full.',
  'Very upright. A soldier once, or somebody’s teacher.',
  'Dripping wet, whatever the weather’s doing.',
  'An eyepatch. It was on the other eye a minute ago.',
  'Hair so red that people use it to give directions.',
  'A baby asleep in a sling, and no wish to explain it.',
  'Two coats on, and a third over one arm.',
  'Old, tiny, and somehow in everybody’s way.',
];
// How to do the voice.
export const voices = [
  'Low and slow, with a gap before every answer.',
  'Fast. Starts the next sentence before the last one’s done.',
  'A whisper, even out of doors.',
  'Loud, as if everyone’s a little deaf.',
  'Every sentence goes up at the end, like a question.',
  'Clipped. Never three words where one will do.',
  'Warm and sing-song, like a bedtime story.',
  'Dry. Never laughs at their own jokes.',
  'Hoarse, as if they shouted all day yesterday.',
  'Very correct. No slang, and nothing shortened.',
  'Talks to your shoulder, not your eyes.',
  'Sighs first, then answers.',
  'Calls everybody ‘friend’, and means it about half the time.',
  'Answers a question with a question.',
  'Says your last few words back to you before replying.',
  'Flat and exact, like someone reading a list.',
  'Cheerful. The worse the news, the more cheerful.',
  'Out of breath, as if they’ve just run here.',
  'Soft, with every hard sound bitten off.',
  'Says ‘obviously’ far too often.',
  'Trails off right before the important part.',
  'Talks to you as if you’re about nine.',
];
// What the hands are doing.
export const manners = [
  'Counts things: coins, steps, ways out.',
  'Wipes the same spot over and over.',
  'Never sits down.',
  'Folds everything: paper, cloth, their own hands.',
  'Looks at the door whenever it goes quiet.',
  'Eats while they talk, and offers you some.',
  'Rubs an old ache in one shoulder.',
  'Straightens whatever’s crooked, your collar included.',
  'Knocks on wood before saying anything hopeful.',
  'Laughs half a second late.',
  'Keeps one hand in a pocket, round something small.',
  'Writes down what you say.',
  'Stands a little too close.',
  'Asks the cat what it thinks.',
  'Winds a watch that doesn’t go.',
  'Leans in, then checks who heard.',
  'Turns a coin over and over, and never spends it.',
  'Picks threads off other people’s clothes.',
  'Shuts their eyes to think.',
  'Points with a spoon, a pen, or whatever’s there.',
  'Blows on their hands, even in summer.',
  'Starts to leave, then thinks of one more thing.',
];
// What they're after, and the first thing out of their mouth, which gives some of it away.
export const wants: readonly (readonly [want: string, first: string])[] = [
  ['To be home before dark.', 'Be quick, would you? It’s a long walk and a short candle.'],
  [
    'A witness, for something nobody else believes.',
    'You look like people who’d believe a thing if they saw it.',
  ],
  [
    'To sell something that isn’t quite theirs.',
    'You didn’t get this from me. You haven’t got it yet. But when you do.',
  ],
  [
    'News of a brother who went to sea.',
    'You’ve been on the road. Did you pass anyone who looks like me?',
  ],
  [
    'To keep their place, whatever it costs.',
    'I only work here. I’d like to go on only working here.',
  ],
  [
    'One particular person to say sorry.',
    'Don’t sit there. That’s where my father sits, and we’re not speaking.',
  ],
  ['A better story than the one they’ve got.', 'Stop. Go back. How many of them did you say?'],
  [
    'To pay off a debt by the end of the week.',
    'If you’re buying, we’re open. If you’re collecting, I’m ill.',
  ],
  [
    'To find out what’s in the locked room upstairs.',
    'You look the sort who’s good with locks. No reason.',
  ],
  [
    'Someone to walk with as far as the bridge.',
    'Which way are you going? Good. I’m going that way.',
  ],
  ['To be asked what’s wrong.', 'I’m fine. Everybody keeps not asking, and I’m fine.'],
  [
    'Their daughter to marry anyone else.',
    'You’re not married, are you? Pity. What about your friend?',
  ],
  ['An honest opinion of the soup.', 'Sit down. Taste this. Don’t be kind.'],
  [
    'To give back something they stole as a child.',
    'If I gave you a thing and a name, could you not say who sent it?',
  ],
  ['To leave, and for someone to ask them to stay.', 'I’ve packed. I’ve packed three times.'],
  ['To have been right all along.', 'I said so. Nobody wrote it down, but I said so.'],
  ['A quiet day, and it isn’t one now.', 'No. Whatever it is, no. Oh, go on, then.'],
  [
    'To pass on a message they don’t understand.',
    'Are you the ones? They told me I’d know. I don’t.',
  ],
  [
    'Help getting a cart out of a ditch.',
    'How many of you are there? And how many of you can lift?',
  ],
  [
    'To be paid for last time.',
    'Good, you’re back. No? You’ve the look of someone who owes me money.',
  ],
  ['A friend. They’d never say so.', 'That seat’s taken. It isn’t, really. Sit down if you like.'],
  ['Nobody to look under the counter.', 'We’re shut. The door was only open because it sticks.'],
  [
    'To learn to read before anyone finds out they can’t.',
    'Lovely notice, that. What do you make of it? Out loud, I mean.',
  ],
  [
    'To win a bet about strangers.',
    'Say something. Anything at all. Ha! That’s two silver you’ve made me.',
  ],
  ['To do one brave thing.', 'Is it always like this, where you go?'],
  ['Their dog back.', 'Brown. Big ears. Answers to Bishop, when he answers.'],
  [
    'To buy back the house they were born in.',
    'See that window? The one with somebody else’s curtains.',
  ],
  ['The truth about a fire, years ago.', 'You’re not from here. Good. Then it wasn’t you.'],
  [
    'To be remembered by somebody important.',
    'You’ll want my name. People always want it afterwards.',
  ],
  ['To keep somebody else out of trouble.', 'Whatever the boy’s told you, he was here all night.'],
];
// Somebody a player asks after by what they do, so the find box can offer to make them up.
export const trades =
  'actor|alchemist|apothecary|apprentice|archer|armou?rer|artist|baker|bandit|barber|bargeman|barkeep(?:er)?|barmaid|barman|bartender|bailiff|beggar|blacksmith|boatman|bouncer|brewer|butcher|butler|captain|carpenter|carter|clerk|coachman|cook|courier|dockhand|doctor|driver|drunk|farmer|farmhand|farrier|ferryman|fence|fisherman|fishwife|fortune[- ]teller|gambler|gardener|gravedigger|grocer|groom|guard|guide|harbou?rmaster|healer|herald|herbalist|hermit|hunter|innkeep(?:er)?|jailer|jewell?er|judge|knight|laundress|lawyer|librarian|locksmith|maid|mason|mayor|merchant|messenger|midwife|miller|miner|minstrel|musician|noble(?:man|woman)?|nurse|orphan|passer-?by|peddler|pickpocket|pilgrim|pilot|porter|priest(?:ess)?|prisoner|publican|sailor|scholar|scout|scribe|sergeant|servant|shepherd|shopkeeper|singer|smith|smuggler|soldier|spy|squire|stable(?:hand|boy|girl)|steward|stranger|student|tailor|tanner|teacher|thief|tinker|torchbearer|trader|undertaker|urchin|vendor|villager|waiter|waitress|watchman|weaver|widow(?:er)?|witness';
