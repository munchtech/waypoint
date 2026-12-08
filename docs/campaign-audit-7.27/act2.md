# Act II (Sessions 4–9): 7.27 audit and changes

Scope: S4–S9 plays, briefs, encounters and guides. Party level 3 (S4–6), 4 (S7–9). Validate: 0 errors, 0 warnings. Build: clean (no warn lines).

## 1. Audit findings, by session

**Across the act**
- Most big scenes were one roll against one DC (the gate, the crowd, the oath-hearing, Isolde). There were no social contests with a score, so a scene's outcome rarely felt earned.
- There were no chase rules, although four scenes end in "it's a chase" (the gate run, Tessa's dormitory, the courier snatch, the Warrant).
- Only two encounters in the act had terrain or an objective. The rest were "Hushmen grapple, then withdraw".
- 21 set-but-never-read flag options belong in this act: writ ×3, quill=dead, court_eye ×2, eld ×2, maudrin_favor=none, haldric=dead, ansel=dead, tessa=rescued, jonah=reunited, ilam=dead, diary=read, verse=sung, blanks=turned, pellmoor ×2, aurelie=ally and tithe_clock. Act I's new seeds were not read anywhere after S3: a1_keep, a1_promise=mother, a1_crossing, a1_cobb, a1_line, a1_families.
- Several Act II NPCs (Cole, Isolde, Gaunt, Lysse, Bet) had a strong first scene and no consequence flag, so later acts couldn't remember what the party did to them.

**S4 (The Grey City)**
- The writ that Act I tracks (invited, forged or true) made no difference at the gate.
- Cole and Oswin had lines but no arc.
- Isolde "sells information" but had no mechanism for it.
- Haldric at the masque was a silhouette.
- Eld's flight to Hallowmere was one line in the plan.
- Quill's death (Act I) never reached Hallowmere.

**S5 (The Bone Archive)**
- The heist had no planning phase.
- The vault was a list of shelves, with no hazard and no puzzle; Calla's Heart could only be grabbed (alarm) or left.
- Lysse's arc stopped at "find the diary".
- The Harrow family (Ila's spine in Act I) was absent from the vault.

**S6 (The Oath-Duel)**
- The "duel" was all talk: there was no physical rite.
- The three questions had no tally rules.
- Killing Haldric, or Ansel's death, had no aftermath.
- Ila hearing Wren's confession, the emotional peak, had no play.
- A failed Tessa rescue "is a chase", with no chase.

**S7 (Blanks in the Street)**
- The crowd was a single DC 16.
- The line fight was a slog with no clock.
- Gaunt was a stat line, not a person.
- The release verse (S2–S3) was never used.
- Ilam's death had no aftermath.
- The Court had no counter-move.
- Pellmoor's pilots, the evacuation and Act I's crossing debt were all unused.

**S8 (The Glass Letter)**
- It's a quiet session, but the letter could never actually be lost.
- Maudrin's message didn't change if Haldric was dead or the favor was refused.
- The goodbyes gave Bet and Lysse no forward hook.

**S9 (Leaving Hallowmere)**
- The Belfry is the city's prison, but its cells had no content.
- The bell chamber was a flat room.
- "The collectors will raid Kell's Crossing" was a sentence, not a scene.
- Bet ringing Calla herself was one line.
- Nessa had one line, and Act I's promise to find her never resolved.
- Eld (who flees to Kell's, per Act I) wasn't there.

## 2. Every change

**New files**
- campaign/pack/act-7.27-act2.json: 65 plays (S4 13, S5 7, S6 8, S7 11, S8 11, S9 15) and 6 encounters. Listed below.
- campaign/pack/flags-7.27-act2.json: 9 flags, all "People" group except a2_harrow. They are a2_masque, a2_cole, a2_lysse, a2_harrow, a2_bet, a2_gaunt, a2_belfry, a2_kells and a2_letter (options in act2-seeds.md).
- campaign/pack/statblocks-7.27-act2.cjs: 2 stat blocks.
  - sb_archive_keeper: CR 1, Spy base. Shelf-Hook with reach and pull, Hushing Ink, Ladder Slide.
  - sb_tithe_collector: CR 2, Priest base. Silent Hands, a Ledger object, Draw a Tithe.
- campaign/pack/wiki-7.27-act2.json: 5 pages, all with play links. They are v727-act2-vault (Location, the vault shelf by shelf), v727-act2-contests (Lore, social contests), v727-act2-chases (Lore, chase rules plus a d10 complication table), v727-act2-belfry (Location, floor by floor plus lair actions) and v727-act2-kells (Location, the raid: ground, preparation, waves, who is there).
- Frozen copies: campaign/pack/guide-s4-7.26.md … guide-s9-7.26.md.

**New plays and encounters** (ids are p727-act2-…; encounters as listed)

**S4**
- s04-forged-wax (Mischief): Sergeant Cole tests a forged writ; when writ=forged
- s04-invited-letter (Roleplay): They quote the Chancellor's invitation at the gate; when writ=invited
- s04-true-writ (Roleplay): Cole recognises Quill's hand on a true writ; when writ=writ, quill≠dead
- s04-cole-knew-quill (Roleplay): Sergeant Cole asks after Toby Quill; when quill=dead, a2_cole=gate; sets a2_cole=grudge
- s04-oswin-forgets (Roleplay): Clerk Oswin forgets his own name; when a2_cole=gate; sets a2_cole=owes
- s04-isolde-game (Roleplay): Isolde's game of three secrets (they win); when a2_masque=none; sets a2_masque=won
- s04-isolde-game-lost (Roleplay): Isolde's game of three secrets (she wins); when a2_masque=none; sets a2_masque=lost, clock_court+1
- s04-silent-galliard (Roleplay): They dance the silent galliard with Ser Haldric; when haldric=knight
- s04-eld-chaplain (Roleplay): A Court priest asks after Brother Eld; when eld=gone/dead
- s04-maudrin-asks-names (Roleplay): Maudrin learns their names; when court_eye=unknown; sets court_eye=recorded
- s04-maudrin-quotes-report (Roleplay): Maudrin quotes Quill's report back to them; when court_eye=recorded
- s04-ila-at-masque (Roleplay): Ila Harrow at the masque; when ila=party
- s04-fog-chase (Exploration): Chase through the lamp-lit fog lanes

**S5**
- s05-heist-legwork (Mischief): Casing the vault: legwork and flashbacks
- s05-vault-hum (Exploration): The vault's hum steals what they learn
- s05-weighing-shelf (Exploration): The weighing shelf: a memory for a memory; when t_calla=vault; sets t_calla=party
- s05-lysse-inquiries (Roleplay): Lysse opens her own jars; when a2_lysse=archive; sets a2_lysse=restored
- s05-harrow-jars (Roleplay): The Harrow jars; when a2_harrow=vault; sets a2_harrow=party
- s05-quota-shelf (Roleplay): The Pellmoor quota shelf; when quill=routine/bribed
- s05-keepers-come-for-lysse (Combat): The Archive Keepers come for Lysse; when a2_lysse=archive/restored

**S6**
- s06-three-questions (Roleplay): The oath-hearing: three questions for Haldric; when duel=pending
- s06-ansel-empty-chair (Roleplay): Haldric asks where Ansel Quay is; when ansel=dead
- s06-champion-rite (Combat): The rite of three touches (their champion wins); when duel=pending, t_vaer=armory; sets duel=rook, t_vaer=rook, clock_dawn+1
- s06-champion-rite-lost (Combat): The rite of three touches (Haldric wins); when duel=pending; sets duel=haldric, clock_dawn+1
- s06-haldric-dead-aftermath (Roleplay): Midnight on the Dawn Steps: Maudrin kneels; when haldric=dead; sets clock_court+2
- s06-tessa-knows-rota (Roleplay): Tessa knows the dormitory rota; when tessa=rescued
- s06-ila-hears-wren (Roleplay): Ila hears Wren's confession; when ila=party/free/hidden, wren≠exposed
- s06-roof-chase (Exploration): Chase across the Hall of Tithes roofs; when tessa=rescued

**S7**
- s07-release-verse-crowd (Roleplay): They sing the release verse to the Blanks; when verse=learned/sung
- s07-ferry-folk (Exploration): Pellmoor's pilots take the Blanks out by water; when pellmoor=evacuated/changed; sets blanks=yes
- s07-gaunt-parley (Roleplay): Parley with Sergeant Gaunt; when a2_gaunt=line; sets a2_gaunt=stood_down, blanks=yes
- s07-gaunt-shamed (Roleplay): They break Sergeant Gaunt in front of her line; when a2_gaunt=line; sets a2_gaunt=shamed
- s07-prisoner-carts (Combat): The prisoner carts roll at the fifth bell; sets blanks=yes
- s07-ilam-dead-aftermath (Roleplay): Gaunt sends back Ilam's gloves; when ilam=dead
- s07-blanks-take-offer (Roleplay): The Blanks take the Court's offer; when blanks≠turned; sets blanks=turned, clock_court+1
- s07-tessa-and-jonah (Roleplay): Tessa teaches Jonah the bell rhyme; when tessa=rescued, jonah=safe/reunited
- s07-night-knock (Mischief): A knock at Bet's door in the night; when tithe_clock≥3
- s07-pim-rowe-crossing (Exploration): Pim Rowe calls in the crossing; when a1_crossing=owed; sets a1_crossing=spent, blanks=yes
- s07-cobb-in-the-line (Roleplay): Hushman Cobb Stillwell is in the line; when a1_cobb=mercy/grudge

**S8**
- s08-rooftop-chase (Exploration): Rooftop chase after Isolde's agent; sets a2_letter=kept
- s08-letter-taken (Mischief): Isolde's agent escapes with the letter; sets a2_letter=taken, clock_court+1
- s08-haldric-dead-word (Roleplay): Maudrin's message, after Haldric; when haldric=dead
- s08-no-favor-word (Roleplay): Maudrin's message to people who owe her nothing; when maudrin_favor=none/refused
- s08-isolde-remembers-game (Roleplay): Isolde remembers the Quiet game; when a2_masque=won/lost
- s08-diary-from-memory (Exploration): Rebuilding Edda's diary from memory; when diary=read
- s08-blanks-informer (Mischief): A Blank follows them through the market; when blanks=turned
- s08-blanks-lamps (Roleplay): The Blanks light their lamps; when blanks=yes
- s08-bet-remembers (Roleplay): Bet remembers ringing Calla; when a2_bet=baker; sets a2_bet=remembers
- s08-lysse-goodbye (Roleplay): Lysse goes into hiding to write it all down; when a2_lysse=archive/restored; sets a2_lysse=hidden
- s08-third-tithe (Combat): The Court comes for Lysse a third time; when clock_court≥6, a2_lysse=archive/restored; sets a2_lysse=taken

**S9**
- s09-belfry-cells (Combat): They empty the Belfry cells; sets a2_belfry=freed, tithe_clock+1
- s09-belfry-lair (Combat): The Belfry fights back
- s09-cole-at-gate (Roleplay): Sergeant Cole has the north gate; when a2_cole=owes/grudge
- s09-promise-mother-kept (Roleplay): They find Nessa Harrow, as they promised Ila; when a1_promise=mother; sets a1_promise=kept
- s09-blanks-sit-down (Roleplay): The Blanks sit down at the north gate; when blanks=yes
- s09-gaunt-at-gate (Roleplay): Sergeant Gaunt at the north gate; when a2_gaunt=stood_down/shamed
- s09-kells-defense (Combat): Defend Kell's Crossing from the collectors; when bell_calla=rung, a2_kells=quiet; sets a2_kells=defended, allies+1
- s09-kells-raided (Exploration): The collectors raid Kell's Crossing; when bell_calla=rung, a2_kells=quiet; sets a2_kells=raided
- s09-leave-calla-in-frame (Roleplay): They leave Calla's Heart in the Granary; when bell_calla=rung, t_calla=party; sets t_calla=bell
- s09-leave-vaer-in-bell (Roleplay): They leave Vaer's Heart in the Belfry; when bell_vaer=rung, t_vaer=party/rook; sets t_vaer=bell
- s09-eld-at-kells (Roleplay): Brother Eld in the ash fields; when eld=gone
- s09-bet-comes-north (Roleplay): Bet Ostrow comes north; when a2_bet=remembers; sets a2_bet=north
- s09-bet-rings-calla (Roleplay): Bet rings Calla herself; when a2_bet=remembers/north, t_calla=party, bell_calla=unrung; sets bell_calla=rung, a2_bet=rang, clock_court+1
- s09-harrow-jar-to-nessa (Roleplay): They give Nessa Harrow her jar; when a2_harrow=party; sets a2_harrow=given
- s09-aurelie-blesses-harvest (Roleplay): Aurelie sings over the first harvest; when aurelie=ally, bell_calla=rung

**Encounters**
- enc-s05-p727-act2-keepers: Archive Keepers in the Lower Stacks (4× Archive Keeper)
- enc-s06-p727-act2-champion: The rite of three touches (1× Ser Haldric Mose (no shield, one attack a turn))
- enc-s07-p727-act2-carts: The prisoner carts (1× Cart Sergeant, 6× Cart Hushman)
- enc-s08-p727-act2-third-tithe: The third Tithe in Copper Street (1× Tithe Collector, 1× Wagon Sergeant, 3× Wagon Hushman)
- enc-s09-p727-act2-belfry-cells: The Belfry cell floor (1× Cell Warden, 3× Turnkey Hushman)
- enc-s09-p727-act2-kells-collectors: The collectors at Kell's Crossing (2× Tithe Collector, 1× Collectors' Sergeant, 4× Wagon Hushman)


Encounter XP for four characters at the party's level:
- keepers: 800, just under Moderate at level 3.
- champion: a one-on-one duel.
- carts: 1,050, Low, but on a 5-round clock.
- third-tithe: 1,200, with a moving wagon and the ledger as an objective.
- belfry-cells: 1,400, with the Warden's silence-stone field.
- kells-collectors: 1,750 before preparation, with two waves and grain-store objectives.

Every encounter has a non-lethal exit and scaling for 3 and 5 PCs.

**D&D set pieces added**
- Heist with legwork and flashbacks (S5).
- Hazard: the vault's hum (S5).
- Puzzle: the weighing shelf (S5).
- Objective and terrain fights: the Lower Stacks (S5), the prisoner carts (S7), Copper Street (S8), the Belfry cells (S9) and the Kell's Crossing raid (S9).
- Lair actions: Vaer's bell chamber (S9).
- Three chases: the fog lanes (S4), the Hall of Tithes roofs (S6) and the rooftop letter (S8).
- Three social contests: Isolde's three secrets (S4), Haldric's three questions (S6) and Gaunt's Resolve (S7).
- A ritual duel: the rite of three touches (S6).
- Skill challenges: Kell's Crossing preparation (S9) and the night knock (S7).
- A water escape: Pim's chain drop (S7).

**Edits to act2-3.json** (Edit tool; `later` fields only, each with a "7.27:" pointer appended)
- s05-export-column: points to the Gaunt parley and the Court's offer.
- s05-free-other-jars: points to Lysse's jars and the Harrow jars.
- s06-bet-bread: points to bet-remembers, bet-comes-north and bet-rings-calla.
- s07-calm-crowd: points to release-verse-crowd, cobb-in-the-line and gaunt-parley.
- s09-ring-calla: points to kells-defense and kells-raided.
- s09-free-aurelie: points to belfry-cells.
- No brief or encounter lists were touched.

**Guide lines changed** (append-only; line counts unchanged: s4 251, s5 224, s6 221, s7 197, s8 189, s9 273). 60 lines in all:
- guide-s4.md (11): 14, 15, 90, 92, 99, 111, 113, 115, 118, 204, 247.
  - Writ plays, Eld chaplain, Oswin, Cole/Quill, fog chase, Ila at the masque, Isolde's game, Maudrin names/report, galliard, running short, table card.
- guide-s5.md (8): 22, 34, 36, 79, 132, 153, 177, 222.
  - Legwork, the hum, the weighing shelf, Lysse's jars and keepers, Harrow and quota shelves, keepers fight, running short, table card.
- guide-s6.md (8): 94, 96, 104, 121, 140, 144, 217, 219.
  - Ansel's chair, three cracks and the rite, Haldric dead, Ila and Wren, roof chase, Tessa's rota, table card ×2.
- guide-s7.md (11): 14, 33, 38, 79, 82, 85, 87, 110, 125, 154, 193.
  - Export as parley argument, release verse, night knock, Cobb, Gaunt parley and shamed, carts, pilots and Pim, Ilam's gloves, rhyme, Court's offer, table card.
- guide-s8.md (10): 13, 81, 91, 95, 112, 114, 121, 134, 155, 189.
  - Diary from memory, rooftop chase and letter taken, Maudrin variants, Isolde remembers, Bet remembers, Lysse hidden or third Tithe, Blanks' lamps, third Tithe fight, informer, table card.
- guide-s9.md (12): 15, 38, 94, 99, 119, 127, 156, 162, 163, 164, 165, 273.
  - Aurelie in the cells, lair actions, cells, leave Vaer's Heart, Cole at the gate, Blanks and Gaunt at the gate, Bet north and Eld, leave Calla's Heart and Aurelie's blessing, Nessa promise and jar, collectors, Bet rings, table card.

**Consistency fixes made along the way**
- Encounter ids were renamed to enc-sNN-p727-act2-… (lore.cjs regex).
- Names that clashed with existing NPCs were changed:
  - Tobin (an S5 apprentice) became Agnes Reach.
  - Hanne and Tomas (the S7 locksmith's family) became Lida Quay, and Eld's alias "Mattias".
  - Hob became Tamsel Annet.
- The old Bellwright is now a woman, to match Act V's p727-act5-s27-belfry-bellwright.
- Gaunt's shamed and stood-down outcomes were aligned with Act III (S15 envoy-camp Sergeant) and Act IV (posted to the Tor).
- Cobb's "later" was aligned with Act III (S11 snare line).
- The two S9 Cole plays were merged into p727-act2-s09-cole-at-gate, to stay at 15 plays and make room for p727-act2-s09-promise-mother-kept.

## 3. Never-read flags paid off

**From the brief's list (21 options)**
- writ=invited/forged/writ: s04-invited-letter, -forged-wax, -true-writ.
- quill=dead: s04-cole-knew-quill.
- court_eye=unknown/recorded: s04-maudrin-asks-names, -maudrin-quotes-report.
- eld=gone/dead: s04-eld-chaplain; eld=gone also s09-eld-at-kells.
- maudrin_favor=none: s08-no-favor-word.
- haldric=dead: s06-haldric-dead-aftermath, s08-haldric-dead-word.
- ansel=dead: s06-ansel-empty-chair.
- tessa=rescued: s06-tessa-knows-rota, -roof-chase, s07-tessa-and-jonah.
- jonah=reunited: s07-tessa-and-jonah.
- ilam=dead: s07-ilam-dead-aftermath.
- diary=read: s08-diary-from-memory.
- verse=sung: s07-release-verse-crowd.
- blanks=turned: s08-blanks-informer.
- pellmoor=changed/evacuated: s07-ferry-folk.
- aurelie=ally: s09-aurelie-blesses-harvest.
- tithe_clock (clock): s07-night-knock (≥3).

**Act I seeds**
- a1_keep: court/ila.
- a1_promise=mother, which now resolves to kept.
- a1_crossing=owed, which is now spent.
- a1_cobb=mercy/grudge.
- a1_line and a1_families: in text.

**New a2 flags**
All nine are already read downstream:
- Act III reads a2_letter, a2_kells, a2_bet, a2_lysse, a2_masque and a2_gaunt.
- Act IV reads a2_gaunt.
- Act V reads a2_kells, a2_masque, a2_gaunt, a2_cole, a2_lysse and a2_belfry.
- a2_harrow is read by Act V (s28-ila-goes-north).

## 4. Honest score view (Act II only; self-estimate, so the blind re-score should be done by the lead's independent scorers)

| Score | Before | After | Why |
|---|---|---|---|
| Fun | 8 | 9 | Every session now has a set piece with a clock or a score, and there's a warm or funny beat in each (the rhyme, Bet's lies, Pim's chain). |
| Proper D&D things to do | 8 | 9 | Heist, hazard, puzzle, 3 chases, 3 contests, a ritual duel, lair actions, a 2-wave defence with prep, and 5 objective fights. There are still no new magic items in Act II. |
| Room for improv | 8 | 9 | Flashbacks, open argument lists in contests, d10 complications, and multiple answers to every gate and counter-move. |
| Ways to grow | 8 | 8.5 | NPC arcs now move (Lysse, Bet, Gaunt, Cole, Cobb), with Heroic Inspiration for sacrifice and generosity. There's no new treasure, items or downtime. |
| Can it change completely | 8 | 9 | 9 new flags with distinct outcomes, all read by Acts III–V. Act I's promise and crossing now resolve. |
| Pacing | 8 | 8.5 | Guides link plays inline rather than adding scenes, and every chase or contest is five rounds or three checks. But S9 is dense (15 plays, five possible visitors at Kell's), so the DM must choose. |

## 5. Not done, or left for others
- t_calla=bell and t_vaer=bell are set by the new "leave the Heart" plays and mentioned in the Kell's raid text, but no Act II play gates on them. Later acts could.
- a1_crossing can now be spent in S7 (p727-act2-s07-pim-rowe-crossing, a Possible play). Act IV left it open for Act V, so if the table spends it in S7, any Act V crossing play gated on owed won't fire. That is intended for a one-time debt, but the lead should know.
- blanks=no, a1_cord, a1_hadrik and a1_tidewarden aren't read in Act II.
  - Candidates: Hadrik blessing the Ringer at Vaer, and the cord in the S7 pilots scene.
- No new magic items or treasure with stories for S4–S9 (the D&D agent's scope may cover this).
- No table-card-sN.md edits.
- New encounters aren't added to brief encounter lists (by rule).
- The prisoner carts and night knock use existing Hushman stat blocks. There are no tokens or art for the two new stat blocks.
- S9 is at the 15-play cap for this agent.
- scripts/verify.mjs was not run (the lead runs it).
