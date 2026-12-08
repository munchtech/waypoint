// Revision 7.27, Act III (Sessions 10-15): new stat blocks. Same shape as `list` in statblocks.cjs.
const silentHands=['Silent Hands','The creature’s attacks make no sound, and Tonework that senses sound or tone (a Bell-Touched character’s hearing, a Tone-Scholar’s listening) can’t detect them. The gloves suppress only their own strikes, not nearby spellcasting (house rule, 2.6).'];
module.exports=[
 {id:'sb_rime_mother',name:'The Rime-Mother',cr:'5',base:'Winter Wolf',size:'Large',type:'Monstrosity',align:'Unaligned',ac:'15 (glass hide)',hp:'104 (11d10 + 44)',speed:'50 ft.',abil:[19,14,18,7,14,9],
  skills:'Perception +5, Stealth +5',vuln:'Thunder',imm:'Cold',senses:'Darkvision 60 ft., Passive Perception 15',lang:'None',
  traits:[['Hunts by Sound','The Rime-Mother has Advantage on Wisdom (Perception) checks that rely on hearing. A creature that speaks above a whisper or casts a spell with a Verbal component can’t be hidden from her until the start of its next turn.'],
   ['Hates the High Note','If a creature within 30 feet of her uses an action to hold a high, steady note (a whistle, a sung note, a wet finger round a glass rim), she has Disadvantage on attack rolls against that creature until the start of its next turn.'],
   ['Mother of the Pack','Glass-Wolves within 60 feet of her that can hear her have Advantage on saving throws against the Frightened condition. When she flees, they flee with her.'],
   ['Shatter Burst','When she drops to 0 Hit Points she bursts. *Dexterity Saving Throw:* DC 14, each creature in a 10-foot Emanation originating from her. *Failure:* 10 (3d6) Piercing damage. *Success:* Half damage.']],
  actions:[['Multiattack','The Rime-Mother makes two Bite attacks, or uses Rime Breath and makes one Bite attack.'],
   ['Bite','*Melee Attack Roll:* +7, reach 5 ft. *Hit:* 13 (2d8 + 4) Piercing damage plus 4 (1d8) Cold damage. If the target is a Large or smaller creature, it has the Prone condition.'],
   ['Rime Breath (Recharge 5–6)','*Constitution Saving Throw:* DC 14, each creature in a 15-foot Cone. *Failure:* 22 (5d8) Cold damage, and the target’s Speed is halved until the end of its next turn. *Success:* Half damage only.']],
  bonus:[['Pack Howl (Recharge 6)','Up to two Glass-Wolves within 60 feet that can hear her each take a Reaction to move up to half their Speed without provoking Opportunity Attacks.']],
  reactions:[['Glass Hide','*Trigger:* A creature within 5 feet hits her with a melee attack. *Response:* Shards fly; the attacker takes 3 (1d6) Piercing damage.']],
  notes:'The pack’s matriarch: older than Yara’s grandmother, white as a snowfield, with a crack down her flank that sings when she runs. She flees when Bloodied unless she is cornered or guarding the Spire crown, and the pack goes with her. If she dies in Session 10, her eldest daughter (same block) holds the crown in Session 14.'},
 {id:'sb_hush_snarewright',name:'Hushman Snarewright',cr:'2',base:'Bandit Captain',size:'Medium',type:'Humanoid',align:'Lawful Neutral',ac:'14 (padded coat over mail)',hp:'52 (8d8 + 16)',speed:'30 ft.',abil:[12,16,14,12,14,10],
  saves:'Dex +5, Wis +4',skills:'Perception +4, Stealth +5, Survival +4',senses:'Passive Perception 14',lang:'Hesk, Common',
  traits:[silentHands,
   ['Snare Line','The snarewright sets silence-snares: grey stone beads on a waxed line across a path. A creature that walks into one (Wisdom (Perception) DC 14 to spot it, Intelligence (Investigation) DC 12 to understand it) snaps it: for 1 minute no sound can be made or heard within a 20-foot Emanation of the snapped bead, and spells with a Verbal component can’t be cast there. Thieves’ tools or a blade, DC 13 Dexterity (Sleight of Hand), lifts a line without snapping it.'],
   ['Hush Lantern','The snarewright carries a shuttered lantern with a silence-stone lens. While it is unshuttered, the snarewright and allies within 10 feet of it have Advantage on Dexterity (Stealth) checks, and it can’t be heard approaching.']],
  actions:[['Multiattack','The snarewright makes two attacks, using Silence-Glove Strike or Light Crossbow in any combination.'],
   ['Silence-Glove Strike','*Melee Attack Roll:* +5, reach 5 ft. *Hit:* 6 (1d6 + 3) Bludgeoning damage plus 3 (1d6) Necrotic damage.'],
   ['Light Crossbow','*Ranged Attack Roll:* +5, range 80/320 ft. *Hit:* 7 (1d8 + 3) Piercing damage.'],
   ['Throw Snare','*Dexterity Saving Throw:* DC 13, one creature within 30 feet. *Failure:* The bead snaps at the target’s feet: the target has the Restrained condition until the end of its next turn, and the Snare Line silence surrounds it for 1 minute.']],
  bonus:[['Shutter','The snarewright opens or closes the Hush Lantern.']],
  notes:'The Court’s trapper. Snarewrights lay lines for Hushmen to collect what they catch; they never stand and fight alone, and they surrender to anyone who cuts their lines and lets them keep their kit.'}
];
