# Act IV (Sessions 16A–21) — 7.27 audit and changes

Agent: Act IV. Scope: S16A, S16B, S17A, S17B, S18A, S18B, S19A, S19B (level 7), S20, S21 (level 8).
Validate: 0 errors, 0 warnings. Build (build-handouts + build-pack): clean, no warn lines
(plays 960 in 32 sessions, encounters 107, statblocks 41, pages +119).

## 1) Audit findings, by session

Across the act:
- **The branch not taken was barely felt.** Only S20's cost-of-waiting clocks noticed it. Nothing on road A hinted at what the Tor
  was going through, or the other way round, and S20/S21 replayed the other road with almost no memory of the first.
- **Many set-up beats never came back:** the forty pairs of boots, Yenna's sister (one rumour and one line), Ilin's mother, Kessa's
  grandmother's songs, Wren's letter, Thale's sister in bed sixty (one line), Quade's humming, Dame Ines, Brannagh's question about
  the ships, Lull's letters, storm-stones as treasure.
- **Choices with no visible consequence:** whether Haldric, Rook, Corin or Ansel died; the Pellmoor outcome; the Archive diary; Tessa;
  the Glass Sexton in Court custody; the Act I verse; kept or lost dreams; the shrine; the Blanks. All were set earlier and never read.
- **D&D variety was thin:** one vault fight, one night fight, one strike-force skirmish, the contest at the Ironhorn, and the patrol.
  No mass combat, no lair actions outside the vault, no heist, no structured travel, one social contest, no crafting.

- **S16A:** a strong mine, but the Brass Road scene is atmosphere only. No reason to look for storm-stones beyond selling them.
  The boots are never paid off.
- **S16B:** the bed-forty-one socks beat is lovely, but bed sixty (Thale's sister) isn't seeded at all. The night fight is a flat
  slog against the Sleepless. The Act III second verse has no use here.
- **S17A:** Yenna's sister is a rumour. Ilin's grandmother and the jars Isolde sold the Ironhorn are mentioned and dropped.
- **S17B:** the circle is all Vael Tor people; nothing connects it to the mountain road.
- **S18A:** Edda's Notes ignore whether the party read her diary. Wren is a reveal with no follow-up.
- **S18B:** the stairs are a counter, not a challenge. The other road is silent.
- **S19A:** the biggest payoff session in the act, but the Ironhorn ride in by fiat, and the strike force is the same fight whoever
  is leading it. Tamsin's news about the ships asks a question nobody answers. Kessa's oath=none has no ending.
- **S19B:** Thale's turn is a single DC 16 roll. Lull's list is a "running short" filler. The kept/lost dreams flag is never read.
- **S20:** the crossing is 15 minutes of read-aloud. The other road is retold, not changed by what happened on the first.
- **S21:** Rushe is the best new NPC in the act, but the fight is a line of Wardens. Nothing from S20 changes it, and the patrol's
  aftermath has no choice in it.

## 2) Every change

**New file campaign/pack/act-7.27-act4.json:** 76 plays, 6 encounters (ids p727-act4-…).
- S16A (5): s16a-tithe-wagon, -jars-carried, -jars-burned, -storm-stone-charms (crafting), -the-other-road (branch-not-taken).
- S16B (3): s16b-bed-sixty, -girl-on-the-bronze-horse (road B meets Bree), -rising-note (act3_second_verse).
- S17A (4): s17a-catch-the-bronze-horse (chase), -jar-comes-home, -sparks-on-the-wind, -grandmothers-songs (jars=destroyed).
- S17B (2): s17b-rising-note-in-the-circle, -the-thirty-ninth-man (Tilde Brine, a Brassfall widow on the Tor road).
- S18A (3): s18a-edda-hand (diary), -wrens-letter (tessa=rescued), -the-tor-sings-flat (branch-not-taken).
- S18B (2): s18b-forgetting-stairs (hazard skill challenge), -thunder-in-the-stone (branch-not-taken).
- S19A (15): s19a-rain-in-the-boots, -kessa-gives-back-the-lamp, -daughter-he-never-met, -long-tables (social contest),
  -moot-ride/-split/-stay, -battle-in-the-rain (mass combat + storm lair actions), -tamsins-letter, -answer-open/-pilots/-bar,
  -ines-commands (haldric=dead), -apprentices-come-to-hear (corin=dead), -the-storm-keeps-it (kessa_oath=none; sets t_thrane=bell).
- S19B (12): s19b-bed-sixty-contest (three-round social contest), -thale-stands-down, -thale-defects, -the-stretchers (objective
  combat + Hall lair actions), -the-hall-hums-the-verse (verse=sung), -gaunt-stood-down-once / -gaunt-asked-for-this (a2_gaunt),
  -rest-your-oar (a1_line=sung), -letters-home, -awake-in-a-dreaming-hall, -a-dream-of-your-own (dreams), -the-shrine-answers.
- S20 (15): s20-crossing-the-plain (travel roles), -flash-flood (hazard rescue), -cinder-ford (heist with alarm clock and
  flashbacks), -osk-knows-the-depot (act3_deserter), -depot-raided/-burned/-alarm, -the-cage-wagon (sexton=court),
  -cobb-opens-the-gate / -cobb-has-your-file (a1_cobb), -rain-on-the-glass, -the-thane-slept, -bree-in-the-dry-lightning,
  -lulls-letter, -the-wall-still-holds (stormwall=holding).
- S21 (15): s21-empty-cases / -hungry-column / -rushe-was-ready (Cinder Ford results), -valley-battle (mass combat with allies),
  -rushe-cant-go-back, -rushe-carries-word, -thale-in-the-line, -thale-and-rushe, -rooks-ribbon (rook=dead), -ansels-pupil
  (ansel=dead), -a-list-of-nights (tithe_clock + court_eye), -garrow-meets-bree, -long-tables-quick, -letters-home, -blanks-in-the-line.
- Encounters: enc-s16a-p727-act4-tithe-wagon (Moderate), enc-s19a-p727-act4-battle-in-the-rain (High, with allied Lances),
  enc-s19b-p727-act4-stretchers (objective), enc-s20-p727-act4-flash-flood, enc-s20-p727-act4-depot-alarm,
  enc-s21-p727-act4-valley-battle (with allies). All have a non-lethal exit; Court troops ask for surrender every round.
  (Renamed from enc-p727-… to the required ^enc-s\d+ form at the coordinator's request.)

**New file campaign/pack/flags-7.27-act4.json:** 8 flags: act4_wagon, act4_sister, act4_moot, act4_brannagh, act4_thale,
act4_depot, act4_rushe, act4_letters (see act4-seeds.md).

**New file campaign/pack/statblocks-7.27-act4.cjs:** 4 stat blocks: sb_hushman_line (CR 5 troop), sb_ironhorn_lance (CR 5 allied
troop), sb_silence_engine (CR 6 war-cart with three silence-stone cradles), sb_remembrancer (CR 4 jar-keeper).

**New file campaign/pack/wiki-7.27-act4.json:** 5 pages: v727-act4-npc-bree-garrow, v727-act4-npc-warden-thale (Bess Thale in
bed sixty, Quade), v727-act4-npc-commander-rushe, v727-act4-cinder-ford (Location), v727-act4-battles (Lore: troops, Silence
Engine, set pieces by session, a one-page battle method).

**campaign/pack/act4a.json (Edit tool):** enc-s16b-sleepless tactics now give the ring of stones lair actions (The Lights Go Out;
Somebody Else's Fear; The Hall Turns Over; a rising song cancels the next one). Checklist lines added to the S16A, S19A, S19B, S20
and S21 briefs, naming the new set pieces and flags. act4b.json untouched.

**Guides (36 lines, all appended to existing lines; line counts unchanged; -7.26 copies made first):**
- guide-s16a.md (4): Scene 1 "Where and why" (tithe-wagon), the forty boots, Scene 4 "How it ends" (charms), Running short.
- guide-s16b.md (2): "Show them the Hall" (Bree, rising note, lair actions), "Deliver the socks to bed forty-one" (bed sixty).
- guide-s17a.md (2): "Ask about Isolde" (jars), "Ask about her sister" (chase).
- guide-s17b.md (1): "Ask about the humming" (rising note, Tilde Brine).
- guide-s18a.md (3): Notes "How it ends" (Edda's hand), "Tell him about Wren", Running short (the Tor goes flat).
- guide-s18b.md (1): "State the price of the stairs" (forgetting stairs, dry thunder).
- guide-s19a.md (8): Kessa's oath, Garrow's lamp, Kessa down the shaft (apprentices), Scene 3 (boots, Bree, Long Tables), the
  courier (Brannagh's answer), Scene 4 (battle in the rain / moot), Dame Ines, Running short.
- guide-s19b.md (4): Lull's list (letters, rest your oar), lie down in the grass (dreams, verse), bed sixty (contest, Gaunt),
  leave somebody here (shrine).
- guide-s20.md (5): Scene 1 (crossing, flood, heist), road pedlar (Stormwall), Brassfall second (Thane, Bree), walk the rows
  (rain, bed sixty), the night before (Lull's letter).
- guide-s21.md (6): Kessa living (Long Tables quick, Bree), Road A (letters), Scene 4 (Cinder Ford results, valley battle), Rushe
  (Ansel, the list), Use a friend (Thale, Rook's ribbon, Blanks), How it ends (Rushe's choice).

Name fixes for consistency: Thale's sister is **Bess** (matches the S19B guide's name list); "Hesta Brine" became **Tilde Brine**
(Act III has Sister Hesta Brin); the deserter's friend is **Hab Corley** (Tobin is an Act II forger's apprentice); the Dawn knight
is **Ser Maud Harlan** (Act III has Hushman Pell Ashby).

## 3) Never-read flags paid off

From the brief's list: shrine=reached; t_mirel=bell; t_thrane=bell (now set, for Act V to read); haldric=dead; corin=dead;
rook=dead; ansel=dead; kessa_oath=none; lamp=kessa; verse=sung; dreams=kept; diary=read/court; tessa=rescued; sexton=court;
blanks=turned; pellmoor=whole/changed/evacuated; stormwall=holding; tithe_clock; court_eye=unknown/recorded.
Also read: jars=destroyed, dreams=lost, and earlier-act seeds a1_line=sung, a1_cobb=mercy/grudge, a2_gaunt=stood_down/shamed,
act3_second_verse=learned, act3_deserter=joined, plus act3_orders and act3_imber_verdict in play text.

## 4) Honest score movement (Act IV only)

- **Fun 8 → 9.** A chase, a heist, two battles where allies matter, three social contests, and a lot of warmth (the boots in the
  rain, Garrow meeting Bree, rest your oar).
- **Proper D&D things to do 8 → 9 (nearly 9.5).** Act IV now has mass combat with troops and allied stat blocks; lair actions in
  three fights; hazards (flood, stairs, lightning); a heist with alarm and flashbacks; structured travel; crafting; and the
  Silence Engine as an objective. Holding it below 9.5: the new set pieces lean on the DM reading the plays, not only the guide.
- **Room for improv 8 → 9.** Every set piece has a fallback and several ways in, and the contests take any argument the players make.
- **Ways to grow 8 → 8.5.** Storm-stone charms, Warden's Stones, allies who come over (Thale, Rushe, Gaunt, Osk's friend). There
  is no new character-progression system; that is out of scope.
- **Can it change completely 8 → 9.** Each road now feels the other (the lullaby on the west wind, the Tor going flat, dry thunder,
  Bree on the wrong road, Lull's letter), and S20–S21 change with what happened before: the depot result, Thale, the moot,
  Brannagh's answer. Eight new flags carry it into Act V.
- **Pacing 8 → 8.5.** S19A and S20 are now dense; the guides mark which pieces are optional and where the "running short" material
  is. Tables that run everything will need two evenings for S19A, and the guide doesn't say so.

## 5) Left undone

- act4b.json briefs (road B: S16B–S19B) got no checklist lines; the guides carry the links instead.
- No table-card edits (not in my ownership list).
- Not used, still open for Act V: a1_crossing=owed and a1_tidewarden=sworn (an epic Stormwall crossing), a1_hadrik, a1_families,
  a2_cole, a2_lysse, a2_belfry, a2_kells, act3_rose, act3_warmhouse; brief never-read flags eld, notes, writ, key, quill,
  maudrin_favor, jonah, ilam, warrant, aurelie, dreams=returned, jars=returned, court_path, hush_side, lullaby=unsung,
  stormwall=loosened/thinning, t_vaer/t_calla=bell.
- The new flags need Act V readers (see act4-seeds.md for suggestions).
- No blind re-score yet; the scores above are self-estimates.
