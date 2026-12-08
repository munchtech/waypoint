# Act V and finale audit, revision 7.27 (Sessions 22–28 and the Aftermath)

Written by the Act V agent. All new content is real table text: read-aloud, response, rules with DCs, consequence, later, fallback. Party level 9 (S22–23), 10 (S24), 11 (S25–28). Validator: 0 errors, 0 warnings. Pack build: blocked by other scopes' encounter ids (see section 5).

## 1. Audit findings by session

- **S22 (the muster).** Allies came from a fixed list. Almost nothing the table did in Acts I–IV changed who came: Kessa's oath, Rook's death, Tessa, the Warm House, Osk, the Blanks, Pellmoor and every Act I/II/IV debt were set and never read. The Isolde/Ansel check line had no follow-ups.
- **S23 (the Strike).** One battle in three versions. No named enemies from earlier acts. The board of faces, the writ, the stolen orders and the court_path choice were all unread. There was no use for allies beyond a count.
- **S24 (the summit).** Haldric was a talking head, never a fight. The negotiation ignored the bargain the party took or broke. If Maudrin was captured or dead, the remnant scene (Tristan) was one paragraph with no stat block. The road up had no terrain.
- **S25 (the steps).** A strong scene that only showed the party's own payments. The steps hold every Tithed memory, yet the dead NPCs (Haldric, Rook, Ilam, Quill) never appeared.
- **S26 (the bell).** The boss was the standard Archmage-type with no lair, no phases and no objectives except "hit her". Rung bells did nothing in the fight. Edda's Notes and diary, Corin's death and the second verse were unread.
- **S27 (endings).** The Key-recovery "rescue chapter" was a single paragraph. The Tongues left in their bells (t_vaer/t_calla/t_mirel/t_thrane=bell) were never read. A broken oath to the Hush had no consequence. Mirel unrung had no cost at the sealing.
- **S28 and the Aftermath.** It's a long list of "check the world state", but most entries had no play. Several plays were one line long with no read-aloud (last night, remake, court rules, fleets, Maudrin trial or exile, Kessa, Corin, Ilam and Jonah, Haldric and Rook).
- **Endings.** The forecasts didn't mention the grey vault, Tristan holding the Key, a sealed or spent Key, Haldric at the bend, a broken oath, a loosened Stormwall, or an evacuated Pellmoor.

## 2. Every change

### New files
- `campaign/pack/act-7.27-act5.json`: 88 plays and 5 encounters, listed below with their gates and effects. The plays are S22 15, S23 13, S24 7, S25 6, S26 5, S27 16 and S28 26. 54 call back existing flags and Act III seeds; 34 call back the Act I, II and IV seeds.
- `campaign/pack/statblocks-7.27-act5.cjs`: 5 stat blocks:
  - `sb_keeper_at_ysh`: Maudrin at the Seventh Bell. CR 14, two phases, lair actions on count 20, *the Six Answer* on count 10 (one boon per rung bell), 3 legendary actions, and a strike clock with the Key-grab at DC 18.
  - `sb_haldric_commander`: CR 8 named duel. At Bloodied the truth calls for a Wisdom save (DC 15) or he yields; otherwise he becomes "the Son".
  - `sb_tristan_acting`: CR 9. Seal of Office, the List, bargains at Bloodied.
  - `sb_last_fear`: CR 11. It wears the kneeler's fear, and the fight is "the sealer's minute".
  - `sb_quiet_engine`: CR 10 vault golem. It is fed by jars, has a pass-word, and seals the Key Room.
- `campaign/pack/flags-7.27-act5.json`: 1 clock, `act5_vault_alarm` (0–6). At 2 the guards are alerted, at 4 there's a lockdown, at 6 Tristan comes down.
- `campaign/pack/wiki-7.27-act5.json`: 3 pages:
  - `v727-act5-hush-shrine` THE ROAD UP AND THE HUSH SHRINE, AS LAIRS: the third bend, the ring of stones, the Hush chamber, lair actions, a Six Answer table, a d6 complications table and rewards.
  - `v727-act5-grey-vault` THE GREY VAULT, AREA BY AREA: 7 areas, the alarm clock, planning edges, a d6 table of complications and rewards.
  - `v727-act5-finale-ledger` FINALE LEDGER: WHO COMES BACK: every person, choice, song and object, with the fact that tracks it and the play where it returns.
- `campaign/pack/guide-s22..s28-7.26.md`: unedited copies, as the guide rule requires.

### Encounters (2024 XP, four characters)
| Id | Session | Core | XP | Budget |
|---|---|---|---|---|
| enc-s24-p727-third-bend | S24 | Haldric CR 8, 2 Dawn Order knights, 2 Wardens, 4 Hushmen | 7,900 | Low (L10) |
| enc-s24-p727-tristan-stand | S24 | Tristan CR 9, 3 Wardens, 2 Sergeants, 6 Hushmen | 9,800 | Moderate (L10) |
| enc-s26-p727-ysh-lair | S26 | Keeper CR 14, 3 Wardens, 4 Hushmen | 15,200 | Moderate+ (L11) |
| enc-s27-p727-last-fear | S27 | Last Fear CR 11, 3 Sleepless | 12,600 | Moderate (L11) |
| enc-s27-p727-grey-vault | S27 | Quiet Engine CR 10, 2 Wardens, 4 Hushmen | 8,500 | Low (L11) |
Each has gates, terrain, objectives, tactics, a way to end it without killing, and a scale line.

### Edits to existing files
- `campaign/pack/endings.cjs` (6 edits; 10 new route texts and 2 rewritten, route objects 42→65; every flag option valid):
  - Concord Key routes: the grey vault heist (key=court), plus new routes for key=tristan and key=sealed/spent.
  - Shrine routes: Haldric at the bend; Maudrin captured or dead (Tristan seals the Stairs); the Court holds the Key.
  - Unbound: Tristan holding the Key.
  - Empty Choir: maudrin_favor broken; court_path agent/reformer.
  - Dreamer's Sleep: hush_side broken closes it.
  - Far Shore Seam: stormwall loosened; pellmoor evacuated.
- `campaign/pack/act5.json` (16 edits): new read-alouds for s28-last-night, s28-remake-rebuild, s28-court-rules, s28-landing-fleets, s28-maudrin-trial, s28-maudrin-exile, s28-kessa-storm, s28-corin-epilogue, s28-ilam-jonah and s28-haldric-rook. New "later" lines for six of them: the finale ledger, the next-campaign hook, the diary and Haldric's hall, the torn ledger page, and the unsworn callback.
- Guides: 13 lines changed in total, each by appending to the end of an existing line. Line counts are unchanged (s22 339, s23 403, s24 376, s25 331, s26 350, s27 348, s28 335). Every one of the 88 act5 plays is linked from its session's guide.
  - guide-s22.md line 15 (the Isolde/Ansel check): the route-book, eight ally checks, and six old debts.
  - guide-s23.md line 212 (Where and why, the battle): six "before the battle" plays and seven faces from earlier acts.
  - guide-s24.md line 81 (the climb): the third bend and the lair page. Line 110 (the last conversation): her ledger, how he died, Imber, Rushe, the widow. Line 114: Tristan holds the ring.
  - guide-s25.md line 156: the four steps of the dead, Tam's route, Hadrik's Inquisitor.
  - guide-s26.md line 113: the Keeper lair fight, and the ribbon. Line 180: the Notes, Corin's hammer, the rising note.
  - guide-s27.md line 109: the four bells answer, and Ossa's knot. Line 140: the Last Fear. Line 214: climbing up, Teo's rose, the oath-breakers. Line 234: the grey vault heist, Imber in the cells, Cole (both versions), Cobb, the Bellwright, Lysse's jar.
  - guide-s28.md line 18: the 15 world-state plays, the ledger page, and 11 first-act callbacks.

### Plays and encounters in act-7.27-act5.json (id without the `p727-act5-` prefix)
**S22**
- s22-kessa-owes-nothing (gate: kessa_oath=none & kessa=alive/eased; sets: allies +1)
- s22-order-without-rook (gate: rook=dead; sets: allies +1)
- s22-wren-and-tessa (gate: tessa=rescued; sets: allies +1)
- s22-ansel-route-book (gate: ansel=dead)
- s22-blanks-informed (gate: blanks=turned; sets: clock_court +1)
- s22-nobody-from-the-vault (gate: blanks=no)
- s22-word-from-pellmoor (gate: pellmoor=whole/changed/evacuated)
- s22-warm-house-muster (gate: act3_warmhouse=raised; sets: allies +1)
- s22-osk-brings-two (gate: act3_deserter=joined; sets: allies +1)

**S23**
- s23-faces-on-the-board (gate: court_eye=recorded; sets: court_eye := unknown)
- s23-nobody-knows-your-faces (gate: court_eye=unknown & warrant=no)
- s23-grey-paper (gate: writ=invited/forged/writ)
- s23-blanks-in-column (gate: blanks=turned)
- s23-you-were-ours (gate: court_path=turned)
- s23-orders-read-aloud (gate: act3_orders=stolen)

**S24**
- s24-third-bend (gate: haldric=knight/disgraced & maudrin=summit)
- s24-tristan-stand (gate: maudrin=captured/dead)
- s24-her-ledger (gate: maudrin_favor=none/broken & maudrin=summit)
- s24-how-did-he-die (gate: haldric=dead & maudrin=summit/captured)
- s24-imber-speaks (gate: act3_sermon=answered & sexton=freed & maudrin=summit)

**S25**
- s25-step-haldric (gate: haldric=dead)
- s25-step-rook (gate: rook=dead)
- s25-step-ilam (gate: ilam=dead)
- s25-step-quill (gate: quill=dead)

**S26**
- s26-ysh-lair (gate: key=maudrin & ysh=unstruck)
- s26-corins-hammer (gate: corin=dead)
- s26-edda-notes (gate: notes=party)
- s26-the-ribbon-had-moved (gate: diary=read & key=maudrin)
- s26-rising-note (gate: act3_second_verse=learned)

**S27**
- s27-vaer-answers (gate: t_vaer=bell)
- s27-calla-answers (gate: t_calla=bell)
- s27-mirel-answers (gate: t_mirel=bell)
- s27-thrane-answers (gate: t_thrane=bell)
- s27-oath-breakers (gate: hush_side=broken)
- s27-grey-vault-heist (gate: key=court/tristan & resistance=active; sets: key := party)
- s27-imber-in-the-cells (gate: sexton=court & key=court/tristan)
- s27-last-fear (gate: bell_mirel=unrung & key=party & ysh=unstruck)
- s27-climbing-up (gate: shrine=reached & ysh=concord/sealed/struck)
- s27-teos-laugh (gate: act3_rose=kept)

**S28**
- s28-eld-page (gate: eld=gone/dead)
- s28-tessa (gate: tessa=rescued)
- s28-jonah (gate: jonah=reunited)
- s28-corin-workshop (gate: corin=dead)
- s28-pellmoor (gate: pellmoor=whole/changed/evacuated)
- s28-stormwall-stands (gate: stormwall=holding/loosened)
- s28-dreams (gate: dreams=kept/returned)
- s28-key-remnant (gate: key=sealed/spent)
- s28-empty-shelves (gate: jars=returned)
- s28-kessa-lamp (gate: lamp=kessa)
- s28-ondra-name (gate: verse=sung)
- s28-hall-unsung (gate: lullaby=unsung & hush_side=sworn/listening)
- s28-roll-and-ledger (gate: act3_roll=kept/read)
- s28-ansel-shelf (gate: ansel=dead)
- s28-aurelie-dawn (gate: aurelie=ally & bell_vaer=rung)

**S22**
- s22-pim-at-the-tiller (gate: a1_crossing=owed; sets: a1_crossing := spent, allies +1)
- s22-old-shore-doors (gate: a1_families=sheltered; sets: allies +1)
- s22-hadrik-comes (gate: a1_hadrik=persuaded; sets: allies +1)
- s22-ironhorn-ride (gate: act4_moot=ride/split; sets: allies +1)
- s22-kells-crossing-wagons (gate: a2_kells=defended)
- s22-arrest-list (gate: act4_depot=raided)

**S23**
- s23-isolde-pays (gate: a2_masque=won)
- s23-isolde-knows (gate: a2_masque=lost)
- s23-gaunt-hunts (gate: a2_gaunt=shamed)
- s23-gaunt-deserts (gate: a2_gaunt=stood_down)
- s23-cobb-hunts (gate: a1_cobb=grudge)
- s23-bree-signal (gate: act4_sister=friend/father)
- s23-thale-company (gate: act4_thale=defected)

**S24**
- s24-rushe-witness (gate: act4_rushe=joined/message)
- s24-wagon-widow (gate: act4_wagon=returned)

**S25**
- s25-hadrik-inquisitor (gate: a1_hadrik=shamed)
- s25-tams-step (gate: a1_keep=court)

**S27**
- s27-cobb-looks-away (gate: a1_cobb=mercy & key=court/tristan)
- s27-cole-opens-the-gate (gate: a2_cole=owes & key=court/tristan)
- s27-cole-remembers-quill (gate: a2_cole=grudge & key=court/tristan; sets: act5_vault_alarm +1)
- s27-lysse-jar (gate: a2_lysse=taken & key=court/tristan)
- s27-belfry-bellwright (gate: a2_belfry=freed & key=court/tristan)
- s27-ossa-knot (gate: a1_cord=bell)

**S28**
- s28-rest-your-oar (gate: a1_tidewarden=owed/sworn/spent & a1_line=learned/sung; sets: a1_tidewarden := spent)
- s28-ila-pilot (gate: a1_keep=ila/party)
- s28-ila-goes-north (gate: a2_harrow=given)
- s28-ila-remembers (gate: a1_promise=broken)
- s28-cobb-mother (gate: a1_cobb=dead)
- s28-hadrik-names (gate: a1_hadrik=persuaded)
- s28-lysse-reads (gate: a2_lysse=restored/hidden)
- s28-bets-bread (gate: a2_bet=remembers/north/rang)
- s28-letters-families (gate: act4_letters=carried)
- s28-bed-sixty (gate: act4_thale=defected/stood_down)
- s28-strange-ships (gate: act4_brannagh=open/pilots/bar)
- encounter enc-s24-p727-third-bend
- encounter enc-s24-p727-tristan-stand
- encounter enc-s26-p727-ysh-lair
- encounter enc-s27-p727-last-fear
- encounter enc-s27-p727-grey-vault

## 3. Never-read flags paid off

These existing flags were set but never read before this pass. Each is now a `when` gate on at least one play or encounter (and on ending routes where noted):
- **People:** kessa_oath=none, rook=dead, tessa=rescued, ansel=dead, haldric=dead, ilam=dead, quill=dead, corin=dead, eld=gone/dead, jonah=reunited, aurelie=ally, lamp=kessa, sexton=court.
- **Choices:** blanks=turned/no, court_eye=recorded/unknown, warrant=no, writ=invited/forged/writ, court_path=turned, maudrin_favor=none/broken (also endings), hush_side=broken (also endings), lullaby=unsung, shrine=reached.
- **Objects and songs:** notes=party, diary=read, t_vaer/t_calla/t_mirel/t_thrane=bell, verse=sung, jars=returned, key=sealed/spent (also endings), dreams=kept/returned.
- **World:** pellmoor=whole/changed/evacuated (evacuated also endings), stormwall=holding/loosened (loosened also endings).

Seeds from other acts now gated in Act V:
- **Act I:** a1_crossing, a1_families, a1_hadrik (persuaded and shamed), a1_cobb (all three), a1_keep, a1_cord, a1_tidewarden with a1_line, a1_promise (broken; mother through a2_harrow).
- **Act II:** a2_masque (won and lost), a2_gaunt (both), a2_cole (both), a2_lysse (taken; restored/hidden), a2_harrow, a2_bet, a2_belfry, a2_kells.
- **Act III:** act3_warmhouse, act3_deserter, act3_orders, act3_sermon, act3_second_verse, act3_rose, act3_roll.
- **Act IV:** act4_moot, act4_depot, act4_sister, act4_thale, act4_rushe, act4_wagon, act4_letters, act4_brannagh.

Flags these plays set: allies +1 in 9 plays; clock_court +1 (the Blanks inform); court_eye recorded→unknown (steal the board); key court/tristan→party (the heist); a1_crossing→spent; a1_tidewarden→spent; act5_vault_alarm +1 (Cole's grudge).

## 4. The six scores (self-estimate; needs blind re-scoring)

All start at 8. These are my own estimates, so please get a couple of blind scores from independent scorers before trusting them.

| Score | Before | After (est.) | Why |
|---|---|---|---|
| Fun | 8 | 9 | Bosses with phases and a way to win without killing. A real heist with a clock. Grudges that walk onto the field with a name and a file. Isolde's one true answer. |
| **Proper D&D things to do** | 8 | **9 to 9.5** | Pushed hardest: 5 encounters built on 2024 budgets, 5 stat blocks with legendary and lair actions, two lair pages with maps by area, d6 complication tables, an alarm clock, and DCs and rewards on every play (Heroic Inspiration, Greater healing potions, the gloves, the Bastion). The weakness: the Dawn Order knights (CR 3) reuse a generic block. |
| Room for improv | 8 | 8.5 | Every play has a fallback and a way out without killing, and many end on a question to the table. They are still scripted read-alouds; a DM who improvises will lean on the ledger more than the plays. |
| Ways to grow | 8 | 8.5 | More rewards and hooks (the Bastion, the gloves, the Notes, Heroic Inspiration, a next-campaign envoy), but no new level-11+ character options. Growth is mostly story. |
| Can it change completely | 8 | 9 | 88 gated plays read 120 flag values from all five acts. Who stands at the Strike, who guards the vault, who speaks at the summit, and who comes up the hill in S28 now differ from table to table. There are 10 new ending route texts and 2 rewritten ones (route objects 42→65, because the shrine block is shared). |
| Pacing | 8 | 8 (risk) | Gating keeps it in check: a typical table sees about 6–10 act5 plays per session. S28 has 26 possible callbacks, though, and a table that did everything could run long. Each S28 play is one beat, and the ledger page helps the DM choose. |

## 5. Left undone

- **The pack build is blocked, and not by me.** `lore.cjs:505` parses encounter ids with `/^enc-s(\d+)([ab]?)-/`, and these ids don't match: in act-7.27-act2.json, enc-p727-act2-s05-keepers, -s06-champion, -s07-carts, -s08-third-tithe, -s09-belfry-cells and -s09-kells-collectors; in act-7.27-act4.json, enc-p727-act4-s20-flash-flood, -s20-depot-alarm, -s16a-tithe-wagon, -s19a-battle-in-the-rain, -s19b-stretchers and -s21-valley-battle; in act-7.27-dnd.json, enc-p727-s01-reed-grasp, -s05-sentinel, -s15-marr, -s16a-dead-lightning, -s19a-squall, -s20-marr and -s21-squall. The fix is to rename them to `enc-sNN[ab]-p727-…`. Act I's ids are already fixed. The validator passes, and build-handouts built. My wiki file matches the loader's format, its ids are unique and every play link resolves, but it hasn't been through a full build.
- **Flags still never set or read:** diary=court and tessa=unused are never set anywhere. act3_imber_verdict appears only in text. a2_letter is an Act III concern. act4_wagon=burned, a2_kells=raided, act4_moot=stay, act4_depot=burned/caught, a1_families=exposed and a1_keep=mere have no Act V play (exposed and mere are mentioned in text only).
- **The Tidewarden's crossing:** it isn't offered in Act V, because no S22–27 scene has drowned water to cross. His oath is paid off in S28 instead (*Rest your oar*).
- **Bree and Garrow:** there's no S28 beat for act4_sister=father, because Garrow's fate (the lamp is with Kessa) is uncertain.
- **Thin S28 plays not enriched:** yenna-lamp, jars-destroyed, tristan-chair and stairs-payers. ila-nessa is effectively replaced by p727-act5-s28-ila-goes-north.
- **Session briefs:** the 5 new encounters aren't in the briefs' encounter lists. The validator only accepts same-file references, and the app shows encounters by sessionId anyway.
- **Dawn Order knights (CR 3):** no stat block of their own; they're run as generic knights.
