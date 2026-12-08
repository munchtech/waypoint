// Revision 7.27, Act II (Sessions 4-9): new stat blocks. Same shape as `list` in statblocks.cjs.
const silentHands=['Silent Hands','The creature’s attacks make no sound, and Tonework that senses sound or tone (a Bell-Touched character’s hearing, a Tone-Scholar’s listening) can’t detect them. The gloves suppress only their own strikes, not nearby spellcasting (house rule, 2.6).'];
module.exports=[
 {id:'sb_archive_keeper',name:'Archive Keeper',cr:'1',base:'Spy',size:'Medium',type:'Humanoid',align:'Lawful Neutral',ac:'13 (grey robes over leather)',hp:'27 (6d8)',speed:'30 ft., Climb 30 ft.',abil:[11,15,10,14,13,10],
  skills:'History +4, Perception +3, Stealth +4',senses:'Passive Perception 13',lang:'Hesk, Common, and the keepers’ finger-cant',
  traits:[['Stack-Walker','The keeper ignores Difficult Terrain made by fallen books, carts and ladders, and climbing a ladder or shelf costs it no extra movement.'],
   ['Never Upstairs','The keeper won’t climb the stair into the Sealed Stacks for any reason. A creature on that stair is safe from it.']],
  actions:[['Multiattack','The keeper makes two Shelf-Hook attacks.'],
   ['Shelf-Hook','*Melee Attack Roll:* +4, reach 10 ft. *Hit:* 6 (1d8 + 2) Piercing damage. If the target is Medium or smaller, the keeper pulls it up to 5 feet straight toward itself.'],
   ['Hushing Ink (Recharge 5–6)','*Dexterity Saving Throw:* DC 12, one creature the keeper can see within 20 feet. *Failure:* Ink fills the target’s mouth, and it can’t speak or cast spells with a Verbal component until the end of its next turn.']],
  bonus:[['Ladder Slide','While on a ladder or shelf, the keeper moves up to 15 feet along it without provoking Opportunity Attacks.']],
  notes:'The Archive’s own keepers: clerks with hooks, not soldiers. They want Lysse Carrow and the books back, not blood, and they surrender when two of them are down (7.27, Session 5).'},
 {id:'sb_tithe_collector',name:'Tithe Collector',cr:'2',base:'Priest',size:'Medium',type:'Humanoid',align:'Lawful Neutral',ac:'13 (grey coat)',hp:'45 (10d8)',speed:'30 ft.',abil:[10,12,12,13,16,14],
  saves:'Wis +5',skills:'Insight +5, Intimidation +4',senses:'Passive Perception 13',lang:'Hesk, Common',
  traits:[silentHands,
   ['The Ledger','The collector carries a Tithe-ledger (an object, AC 11, HP 5) that it holds in its off hand. If the ledger is taken or destroyed, the collector can’t use Draw a Tithe, and any Tithe it took this day can be undone by the owner opening the jar.']],
  actions:[['Multiattack','The collector makes two Grey Glove attacks, or one Grey Glove attack and uses Draw a Tithe if it is available.'],
   ['Grey Glove','*Melee Attack Roll:* +3, reach 5 ft. *Hit:* 4 (1d6 + 1) Bludgeoning damage plus 5 (2d4) Psychic damage.'],
   ['Draw a Tithe (Recharge 5–6)','*Wisdom Saving Throw:* DC 13, one creature the collector can see within 10 feet. *Failure:* 14 (4d6) Psychic damage, and a recent memory goes grey: the target has Disadvantage on Intelligence checks until it finishes a Short or Long Rest or opens the small jar that now glows on the collector’s belt (a Utilize action once the jar is in hand). *Success:* Half damage only.']],
  notes:'Court Tithe-men who collect in the field with jars, a ledger and a wagon. They want the harvest or the name in the ledger, not a corpse, and they retreat when their wagon is lost (7.27, Sessions 8-9).'}
];
