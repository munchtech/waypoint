// What a trip nobody planned is made of when the campaign has nothing of its own for it (lib/detour): how they set off,
// something in the way, the first sight of the place, and a question that hands it to the player it belongs to. None of
// it names a person or a place, so it fits any campaign, and nothing here is asked of AI.
export type Trouble = {
  id: string;
  title: string;
  // What the road page calls it: a find, people, a fight.
  kind: string;
  say: string;
  going: string;
  todo: string;
  reward: string;
  // The page it came from, by name; '' for one from this list.
  source: string;
};
const own = (
  id: string,
  title: string,
  kind: string,
  say: string,
  going: string,
  todo: string,
  reward: string,
): Trouble => ({ id: 'own:' + id, title, kind, say, going, todo, reward, source: '' });

export const setOff = {
  far: [
    'You leave by the road you know, and by the time anyone looks back the last roof has gone. The bags settle. Somebody starts to hum, and stops.',
    'The first hour is easy walking. The second isn’t. By noon each of you has found the stone in your boot, and the sky ahead has made up its mind about rain.',
    'It’s a road like any other until the houses stop. After that it’s only you, the hedges, and a long line of somebody else’s wheel-ruts going your way.',
    'The light goes long and yellow. Your shadows walk ahead of you, and for a mile or two nobody has anything to say.',
  ],
  near: [
    'You turn the other way at the corner, the way nobody was expecting. It’s quieter on this side.',
    'It isn’t far. It would be ten minutes, if nobody stopped. Somebody always stops.',
    'You go the short way, between the backs of the houses, where the washing hangs and the cats have opinions.',
  ],
};

// On the road for hours or days.
export const roadTroubles: Trouble[] = [
  own(
    'bridge',
    'The bridge that isn’t there',
    'Find',
    'The road runs down to the river and stops. Where the bridge was there are two stone stumps and a lot of fast brown water. On the far bank, somebody is waving both arms at you.',
    'it went in the night, and not by itself: the ropes on this side were cut. The person waving saw who did it.',
    'swim it or string a rope (DC 12 Strength (Athletics) check; on a failure they’re across, but something they carried isn’t), go up to the ford and lose half a day, or shout across first and find out what happened.',
    'a grateful witness, and the name of somebody who didn’t want them to cross.',
  ),
  own(
    'cart',
    'The cart in the ditch',
    'People',
    'A cart lies on its side with one wheel still turning. An old man sits next to it on a sack of turnips, hands on his knees, as if he’d planned it this way. ‘I’m not hurt,’ he says. ‘I’m just not getting up.’',
    'there’s a strongbox under the turnips. It isn’t his, and he’s taking it back to the person it was stolen from.',
    'lift the cart (DC 12 Strength (Athletics) check, or no roll with two people and a pole), mend the wheel (DC 12 with the right tools), or get the truth out of him (DC 12 Charisma (Persuasion) check, or just sit down next to him).',
    'a ride as far as he’s going, and the name of the person the box belongs to.',
  ),
  own(
    'followed',
    'The footsteps behind them',
    'People',
    'You’ve seen them three times now. Once on the hill, once at the well, and now, when you stop, the footsteps behind you take a moment too long to stop as well.',
    'it’s one person, alone, and more frightened than the party are. They were paid to say where the party goes, and they’ve started to wonder why.',
    'lie in wait (DC 12 Dexterity (Stealth) check as a group), turn round and walk straight at them, or lose them (DC 13 Wisdom (Survival) check). Caught, they’ll talk for the price of a meal.',
    'who’s paying, how much, and where the money is handed over.',
  ),
  own(
    'toll',
    'The toll that wasn’t there yesterday',
    'Fight',
    'A pole lies across the road between two barrels. Three people get up from a fire beside it, not in a hurry. ‘Road’s closed,’ says the one with the good boots. ‘Unless you’d like it open.’',
    'they lost their farm this year and it’s their first day at this. The boots are stolen. The third one is about fifteen, and wants to go home.',
    'pay (a few silver is plenty), talk them down (DC 12 Charisma (Persuasion or Intimidation) check), or fight three Bandits, who run when the first one falls.',
    'the barrels hold everything they own. Let off kindly, they’ll tell everyone; beaten, they’ll tell everyone something else.',
  ),
  own(
    'storm',
    'The weather closing in',
    'Find',
    'The light goes the wrong color. Then the wind drops, all at once, and every bird in the hedge goes quiet. You have about as long as it takes to say so.',
    'it’s a real storm and it’ll last the night. The only roof in sight is a barn, and there’s already a light in it.',
    'push on (DC 12 Constitution saving throw each, or 1 level of Exhaustion), build a shelter (DC 12 Wisdom (Survival) check), or knock at the barn.',
    'whoever is in the barn has just come from where the party is going, and has an opinion about it.',
  ),
  own(
    'child',
    'The child on the wall',
    'People',
    'A girl of about six is sitting on a wall with a lantern that isn’t lit. ‘You’re late,’ she says. ‘I’ve been waiting for you since breakfast.’',
    'she isn’t lost. Everyone else is: her family went to look at a noise last night, and told her to wait for some grown-ups. She’s decided it’s you.',
    'follow the tracks (DC 12 Wisdom (Survival) check; she’ll help, and she’s better at it than they are), take her somewhere safe, or ask her what the noise sounded like.',
    'a family who’ll do almost anything for them, a day’s walk from where they’re going.',
  ),
  own(
    'signpost',
    'The signpost that’s been turned',
    'Oddity',
    'The road divides at a signpost. The arm with the name you want on it points left. The ruts, the hoofprints and every single footprint go right.',
    'somebody turned it this morning to send one traveler the wrong way. It wasn’t meant for the party.',
    'spot the fresh earth at the foot of the post (DC 11 Intelligence (Investigation) check), follow the ruts, or follow the sign and find out who else did.',
    'either road gets there. Down the left one, somebody is sitting on a trunk and would very much like company.',
  ),
  own(
    'funeral',
    'The funeral on the road',
    'People',
    'Twelve people in their best clothes are carrying a coffin toward you down the middle of the road, and they’ve stopped. The one in front takes off his hat. ‘Would one of you say something?’ he asks. ‘None of us liked him.’',
    'the dead man lent money, and half the people carrying him owed him some. The coffin is lighter than it ought to be.',
    'say a few words (let the player do it; no roll), notice the weight (DC 12 Wisdom (Perception) check), or stand aside with their hats off.',
    'a hot meal and a bed at the wake. If they noticed the weight, a very good question to ask there.',
  ),
  own(
    'beast',
    'Something big went through here',
    'Fight',
    'There’s a hole in the hedge the size of a barn door, and another in the hedge across the road. Between them, pressed into the mud, is one footprint. It’s still filling with water.',
    'whatever it was, it was running away, not hunting. What it was running from is coming the same way.',
    'hide and let it pass (DC 12 Dexterity (Stealth) check as a group), follow the first one (DC 12 Wisdom (Survival) check), or stand in the gap. If the table wants a fight, use one beast they can handle.',
    'something shiny in the second hedge, still on its broken chain.',
  ),
  own(
    'inn',
    'The inn with one room',
    'People',
    'The innkeeper counts you, counts you again, and puts one key on the bar. ‘There’s one room,’ she says. ‘And there’s somebody in it.’',
    'the somebody has given a name that isn’t theirs, and paid for the whole week in very old coins.',
    'share it (they’re good company and a bad liar: DC 12 Wisdom (Insight) check), win a second room at cards (DC 12 Charisma (Deception) check, or a gaming set), or sleep in the stable and hear who comes looking.',
    'a secret worth money, to keep or to sell.',
  ),
  own(
    'rider',
    'The rider who won’t stop',
    'News',
    'A rider comes the other way at a dead gallop, sees you, and doesn’t slow down. What she shouts as she goes past is mostly wind. You all hear the last word, and you all hear a different one.',
    'it’s news of the last big thing the party did, and it’s already wrong. Let each player say which word they heard, and use the one you like best.',
    'catch her at the next water (DC 13 Wisdom (Animal Handling) check on horseback), ask the next person who comes by, or argue about it for a mile.',
    'what people are saying about them, a day before they’d have liked to know.',
  ),
  own(
    'supper',
    'The fire that’s already lit',
    'Oddity',
    'Somebody has left a fire burning in the only good place to camp. There’s a pot on it, and it isn’t burnt. There are bowls. You count them, and there’s one for each of you.',
    'an old traveler does this for strangers, then sits up the hill in the dark to see what sort of people they are.',
    'eat (it’s good), look for whoever made it (DC 13 Wisdom (Perception) check), or leave something in return, which is what the watcher is hoping for.',
    'they sleep well either way. If they left something, in the morning there’s a map drawn in the ash.',
  ),
];
// Close by: across town, or down the lane.
export const nearTroubles: Trouble[] = [
  own(
    'door',
    'The wrong door',
    'People',
    'The door opens before you can knock. A woman with flour to the elbows says ‘Finally,’ and hands the nearest one of you a baby.',
    'she thinks they’re the people who were due an hour ago. Those people are late for a reason.',
    'put her right (she’s embarrassed, and then she talks), hold the baby and listen (DC 11 Wisdom (Insight) check: she’s frightened, not cross), or go and look for whoever’s late (DC 12 Wisdom (Perception) check).',
    'a friend on this street, and a name nobody was meant to say in front of them.',
  ),
  own(
    'shut',
    'The shop that’s shut',
    'Find',
    'The shutters are down. Somebody has chalked one word on them: No. Through the crack you can see a lamp burning, and a shadow walking up and down.',
    'the owner had a visitor last night, and is deciding whether to run.',
    'knock and be kind (DC 12 Charisma (Persuasion) check), go round the back (DC 12 Dexterity (Stealth) check), or ask next door, who’s dying to tell somebody.',
    'what the visitor wanted, and that he asked about them too.',
  ),
  own(
    'goose',
    'The man on the roof',
    'People',
    'The street is full, wall to wall, and everybody in it is looking up. On the roof of the tallest house stands a man in one shoe, holding a very angry goose.',
    'the goose has swallowed a ring. The ring is stolen, and two people in the crowd know who from.',
    'talk him down (DC 12 Charisma (Persuasion) check), go up after him (DC 12 Dexterity (Acrobatics) check), or watch the two people who aren’t laughing (DC 12 Wisdom (Perception) check).',
    'the ring, or the thanks of whoever it belongs to. Possibly a goose.',
  ),
  own(
    'watch',
    'The guard with a list',
    'People',
    'A guard is standing in the middle of the lane with a list, looking at the list, and looking at you. ‘Now that’s funny,’ she says. ‘You’re all on here twice.’',
    'somebody has been using their names, and paying their debts, which is the part nobody can explain.',
    'be charming (DC 12 Charisma (Persuasion) check), read the list upside down (DC 12 Intelligence (Investigation) check), or be somewhere else very quickly (DC 12 Dexterity (Stealth) check as a group).',
    'an address where the other ones are staying.',
  ),
  own(
    'game',
    'The game in the lane',
    'People',
    'Four old men are playing cards on an upturned crate that takes up the whole lane. None of them looks round. ‘There’s a stool,’ one says. ‘Nobody goes past without a hand.’',
    'they see everything that happens on this street, and they only talk to people who lose politely.',
    'play a hand (let them roll whatever they’re best at, DC 12; losing well counts as winning), climb over (DC 11 Dexterity (Acrobatics) check, and they boo), or go the long way round.',
    'one true answer about anybody who lives within sight of the crate.',
  ),
];

// The first sight of it, by the kind of place the words say it is.
export const arrivals: [RegExp, string[]][] = [
  [
    /\b(?:inn|tavern|pub|bar|alehouse|taproom)\b/i,
    [
      'Light, noise and the smell of onions. The talk drops as the door opens, only for a breath, and then one table picks it up again louder than before.',
      'It’s warmer in here than it looked from outside. Every seat by the fire is taken, and everyone in them has just stopped talking.',
    ],
  ],
  [
    /\b(?:shop|store|smith|smithy|forge|market|mill|workshop|bakery|stall|merchant)\b/i,
    [
      'The bell over the door doesn’t ring; somebody has tied it up with string. From the back a voice says, ‘If it’s about the noise, I’ve already apologized.’',
      'You hear the work before you see it, and then it stops. Someone wipes their hands, looks at each of you in turn, and puts something out of sight under the counter.',
    ],
  ],
  [
    /\b(?:temple|shrine|church|chapel|abbey|monastery|cathedral|graveyard|cemetery|grave|graves|tomb|crypt|convent)\b/i,
    [
      'It’s quieter here than it should be. The door stands open, the step is worn down in the middle by a great many feet, and one candle has been lit today.',
      'Somebody has left flowers, and they’re fresh. Past them the path goes in under an arch, and your own footsteps start coming back to you.',
    ],
  ],
  [
    /\b(?:castle|keep|fort|fortress|tower|citadel|garrison|barracks|prison|jail|gaol|palace)\b/i,
    [
      'It was built by somebody who expected trouble. The walls go straight up, the only door is small, and the face above it has been watching you for the last half mile.',
      'A flag you don’t recognize is halfway up the pole, as if whoever was raising it had been called away. The gate is open. Nobody is at it.',
    ],
  ],
  [
    /\b(?:caves?|caverns?|mines?|dungeon|ruins?|sewers?|tunnels?|vault|pit|cellar|barrow)\b/i,
    [
      'The way in is lower than you’d like, and the air coming out of it is cold and smells of old stone. Somebody has stood three lamps just inside. Two of them are empty.',
      'You find it because the ground sounds wrong. Then you see the edge, and the steps, and the rope that somebody has tied off very carefully and never come back for.',
    ],
  ],
  [
    /\b(?:home|house|manor|estate|farm|farmhouse|cottage|villa|mansion|homestead|family|parents|mother|father|sister|brother|aunt|uncle|grandmother|grandfather|cousin)(?:['’]s)?\b/i,
    [
      'The gate comes first, and then the house behind it, smaller than the way it was described to you. One window is lit. As you come up the path a dog starts barking, and somebody inside says a name.',
      'Smoke from one chimney out of four. The garden has been let go, but the step was swept this morning, and the door opens before anyone knocks.',
    ],
  ],
  [
    /\b(?:village|town|city|hamlet|port|harbou?r|crossing|crossroads|quarter|district|settlement|camp)\b/i,
    [
      'You smell it before you see it: bread, smoke and animals. Then the roofs come up over the rise, and the first children to spot you stop their game and run to tell somebody.',
      'The road turns into a street without saying so. People look up, look at your boots, look at your weapons, and go back to what they were doing, a little more slowly.',
    ],
  ],
  [
    /\b(?:sea|lake|river|island|isle|coast|beach|bay|falls|shore|marsh|swamp|bog|docks?|lighthouse)\b/i,
    [
      'The air changes first, cold and wet, and then the ground opens and there it is, wider than you’d thought. A small boat has been pulled up on the stones. One set of footprints leads away from it.',
      'Water, as far as the light goes, and a long way out something that could be a rock. While you’re deciding, it moves.',
    ],
  ],
  [
    /\b(?:forest|woods?|jungle|moors?|hills?|mountains?|peak|pass|valley|desert|plains?|steppe|grove|north|south|east|west)\b/i,
    [
      'The path gives out a little at a time, until you notice there isn’t one. Everything that was singing stops. Ahead, somebody has tied a strip of red cloth to a branch.',
      'It opens out all at once, bigger than anything you’ve walked through today, and very still. Far off, one thin line of smoke is going straight up.',
    ],
  ],
];
export const anywhere = [
  'The last bend, and there it is. For a moment nobody says anything. Then, somewhere ahead, a door closes.',
  'And then you’re there. It isn’t what you pictured: it’s smaller, and older, and somebody got here before you. The ash in the fire-ring is still warm.',
];

// Questions that give the place away. Whatever the player answers is true.
export const questions = {
  // It belongs to their character.
  theirs: [
    'You know this road. What’s the first thing you see that tells you you’re nearly there?',
    'Who’s the last person you’d want to meet at the gate?',
    'What did you leave behind when you went, and who has it now?',
    'What do they call you there that nobody here has ever heard?',
    'What’s changed since you left, and who would have changed it?',
    'Who there still thinks you owe them something?',
  ],
  anyone: [
    'You’ve heard one story about this place. What is it?',
    'What are you hoping to find there that you haven’t told the others?',
    'Who do you know who came this way before you, and what became of them?',
    'What did you pack that nobody else thought of?',
    'What’s the last thing you’d want to be true about this place?',
  ],
};
