# Blind score: reviewer 1

## Method

- I read RUBRIC.md first.
- I read draft-H Sessions 1, 3, 9, 14, 22 and 28 (Aftermath) in full. For each of those six sessions, I also read the draft-R side of every diff hunk. Each pair of files has the same number of lines, and every unchanged line is identical, so this covers draft-R in full too.
- I diffed every file in both folders:
  - 00-INDEX, anytime-plays, endings, statblocks and world-state are identical.
  - wiki-pages differs in 3 lines, all wording only.
  - Every session file differs. The smallest diffs are 2 lines (S17b, S18a, S21); the largest is 484 (S1).
  - I skimmed the draft-R side of the S2 and S26 diffs. Then I ran scripted checks on every changed line in both drafts, looking for a phrase or a skill DC repeated within one line.
- Size: draft-R is 2.84 MB and draft-H is 2.95 MB. S1 is 15,400 words in R and 19,700 in H (guide alone: 4,600 vs 6,400). From S9 on, the gap is small (2–8% by bytes).

**How the drafts differ.** The campaign is the same in both drafts: the same scenes, plays, "Only if" conditions, Records, fight cards and endings. Only the wording differs:
- **Draft H** writes the new-DM guide and the play text out in full: plain-words rules, full NPC lines, round-by-round fight notes and full area lists. Its sentences are clean. It leaks more internal IDs into DM-facing text.
- **Draft R** is the same text compressed. It is shorter and more telegraphic, and it strips about half the leaked IDs. The compression left merged, duplicated and contradictory sentences, mostly in S1–S3, plus a few wrong cross-references and stray lines later on.

## Draft R

| # | Row | Score | Evidence |
|---|---|---|---|
| 1 | Fun | 8.5 | **Running gags that pay off:** Pim's "I had it" (S1 cold open, again at the S28 Bell-Fair), Quill's numbered forms (S1 to "Form Fifty-One, Notice of Change of Side" in S22), "SOUP (OWED)" chalked to "Paid" in S28. **Tense set pieces:** the S14 melt-run chase, the S22 Xorn taste-guessing toll. All of it survives compression intact. |
| 2 | Proper D&D things | 8.0 | **Breadth:** the S1 Undertow side dungeon, the S3 Landing House heist and Shore Moot contest, the S14 Sexton's-door dungeon, the Rime-Mother lair fight with an objective (Ansa), the S22 Quiet Quarry, Bastion turns, growing items. **Against it:** the rules text is the buggiest part of R. S4 "Reading Maudrin" says Detect Thoughts both "reads only her surface" and "fails within 10 feet". S26 states the Grapple save twice. The S9 kiln-dungeon play lost its fight and treasure lines. |
| 3 | Room for improv | 8.0 | **Support is there:** fallbacks and tells on every play, Key-people tables, rumour d6s, Table cards. **Thinner than H:** the NPC lines are trimmed (S1 voices, S3 Eld's voice bullets), and the S14 Rime-Mother play drops the "keep him out of the fight" option. S1–S3, the sessions a new DM improvises most in, have no Table card in either draft. |
| 4 | Ways to grow | 8.5 | **Items that grow:** the Quarry-Master's Amulet runs Uncut, Cut, Set (S22 "Treasure: the Mother Seam"); Annet's Diving Hood has three tiers (S1). **Standing:** deed-names become Titles ("They call in their allies", S22; "They return to Pellmoor", S28). **Costs:** heirlooms, Bastion growth, and Tolls that rewrite a belief or bond (S14 Scene 4). |
| 5 | Can it change completely | 8.5 | **Branches:** four endings plus The Far Shore and The Dreamer's Sleep, each switching the S28 Aftermath. S22 forks on Maudrin dead ("Tristan Vesk marches in her place") or the party holding the Key. **Persistent consequences:** Records on most plays. **But** the session spine (bells, Tor, Seventh) is fixed. |
| 6 | Pacing | 7.0 | **For it:** the leaner guide is noticeably quicker to prep (S1 guide about 1,900 words shorter than H), and from S9 on it scans cleanly. Pacing tables, "Core tonight" lists, "Where to break" and Table cards help too. **Against it:** sessions still run 12–19k words with 20–53 plays. The merged repeats in S1–S3 (Hide stated twice, the skiff rule twice) make a new DM reread exactly where they can least afford it. |
| 7 | Emotional impact | 8.5 | **Lines that land:** Nessa in S9 ("You don't count. You came."); Teo's laugh at the top of the S14 Spire; Kessa in S28 ("I know which storm!"); "Rest your oar. We'll carry you home." in S1 and S28. **One beat damaged:** the S3 release-verse play ends on a dangling "won't keep it" after the pearl sentence was cut. |
| 8 | Callbacks and tie-ins | 9.0 | **At scale:** S22 brings back about 30 earlier people and debts by name (Pim's crossing, Hadrik's book, Joss Weir, Bet's loaf, Tessa's drawing). S28 closes S1 threads (Cobb's mother, Ila's first question, the Memory Shore stone). **Minor flaw:** a couple of R cross-references point to the wrong play (S22 Warm House cites "They return the Tithed memories"). |
| 9 | Choices that matter | 8.5 | **The table sees its choices come back:** the allies clock and per-ally objectives (S22) change the Strike. The Toll waits for a yes, and "a no is a real ending" (S14). Mutually exclusive "Only if" cards make outcomes visibly different (Rook alive vs "Rook's knights come without her"; Blanks helped, turned or never helped). |

**Three biggest weaknesses (R):**
1. **Compression artifacts in the opening sessions.**
   - S1: Influence, Help and Hide each stated twice; "cut between them every few minutes" twice; Ila "pockets it" twice.
   - S2: the skiff, Hadrik and "without a pilot" rules each given twice, one as a fragment.
   - S3: Stealth DC 15 for boarding given twice.

   These are the sessions a new DM learns from.
2. **Rules that contradict themselves, and stray lines.** S4 Detect Thoughts; S26 Grapple; S23 "[At six on the allies clock,] add:" printed twice. In S28, the Stormwall play carries a stray "Bastion: Trade +25%" rule, and the world-state paragraph lists the threads twice and adds an orphan "Lumen writes…" sentence.
3. **Still very heavy per evening.** 20–53 plays per session, and both drafts share empty "encounters: , ," lines and comma-merged checklists in every Prep brief.

**Three biggest strengths (R):**
1. **The same outstanding campaign content** as H: callbacks, Tolls, endings.
2. **Faster prep and cleaner scanning** from S4 on. The S14, S22 and S28 compressions read cleanly.
3. **Fewer leaked internal IDs** (about 40 a#_/sb_ tokens vs 72 in H). For example, S14 drops "(this play sets a1_tidewarden to spent)" and S28 drops "the ila flag tells you".

## Draft H

| # | Row | Score | Evidence |
|---|---|---|---|
| 1 | Fun | 8.5 | **Same content as R, and the flavour lines are intact:** Ansel's "I'm so sorry" lines (S22 Scene 3), Pim's "the Hall says they're square" (S22), the S28 Bell-Fair's "short on time" rule and winners line. The volume is earned, not padding, but S1 is long. |
| 2 | Proper D&D things | 8.5 | **The same breadth,** with full area lists for the S14 Sexton's door ("Ten areas inside the ice…") and the S22 Quiet Quarry ("Nine areas…"). Rules are stated once and plainly (S2 skiff and pilot; S4 "her gloves are silence-stone, so Detect Thoughts fails"). The S9 kiln dungeon keeps its fight and its treasure. |
| 3 | Room for improv | 8.5 | **Strong NPC support:** voice, mannerism, wants, first words and sample lines (S1, S3, S22 Ansel). Long "If they…" lists in every scene. The S14 Rime-Mother play keeps both options ("Keep him out of the fight, or wake him gently"). |
| 4 | Ways to grow | 8.5 | **The same growth systems as R:** the growing amulet (S22), Titles and the Become step (S28 "They return to Pellmoor"), heirlooms (S28 "Where the heirlooms go"), Hieme's Shard (S14 Rewards). |
| 5 | Can it change completely | 8.5 | **Same branching and Records as R.** The S28 ending switch ("Which ending?") and the mutually exclusive S14 masque cards ("The fire she lit" vs "A letter from home") show real divergence. The spine is fixed. |
| 6 | Pacing | 6.5 | **The same pacing tables, Core lists and Table cards as R, but the prep read is longer:** S1 is 19,700 words and S3 20,600. S1–S3 also have no Table card. There are about 72 leaked IDs to skip at the table: "(a1_cobb = dead)", "Mark dnd_bastion Grown.", "enc-s23 (any version)". |
| 7 | Emotional impact | 9.0 | **The beats land in full:** the S3 Ossa ringing ("There he is."), the palm-up promise paid off in S28 "Ila remembers a broken promise", S9 Nessa's count, the S14 Toll warning ("I'll choose which memory after the winter breaks"), Cobb Stillwell's mother (S28). |
| 8 | Callbacks and tie-ins | 9.0 | **Same scale as R,** with correct cross-references (S22 Warm House points to "The Roll of the Stilled beside the Tithe-Ledger"). S28 "Ila goes north" pays off the S1 promise and the S9 jar. |
| 9 | Choices that matter | 8.5 | **Same as R:** Records and "Only if" filters make the table see its choices (S22 "The Blanks have told the Court" vs "Nobody comes from the vault"; S28 "Maudrin is tried"). |

**Three biggest weaknesses (H):**
1. **Prep length.** S1 and S3 run about 20k words each, with no Table card, before a new DM's first night. S22 and S28 each hold 52–53 plays, though "Only if" hides many of them.
2. **Leaked internal IDs in DM-facing text.**
   - S1: "(a1_cobb = dead)"
   - S3: "Mark dnd_heirloom Quiet"
   - S9: "(a2_cole=owes/grudge)"
   - S22: "(sb_keeper_at_ysh)" and "(see a1_line)"
   - S28: "(a1_cord party)" and "sb_ironhorn_champion"
3. **Shared structural slips** (also in R): empty "encounters: , ," lines; comma-merged checklists; the "v5" version leak (S1, S10). S28 has a dead "[the Epilogue round]" link and the garbled "The wall still stands" Only-if. One slip is H's own: in S28 Scene 1, Bet, an 80-year-old baker, "She's nine years old".

**Three biggest strengths (H):**
1. **Clean, complete prose.** No merged or duplicated rules found. A scripted repeat check flagged only play-title references in H. In R, reading and the same checks found more than 20 duplications.
2. **The best improv support of the two:** full NPC voices and lines, and complete dungeon area lists.
3. **The same excellent campaign content:** the Toll system, callbacks at scale, and endings that reshape the Aftermath.

## Broken text found

### In both drafts
- **Every Prep brief:** "encounters: , , " is empty, and the checklist runs as one comma-merged bullet (S1, S3, S9, S14, S22).
- **S1:** the "why" line leaks a version ("v5 ends Session 1 with a Hushmen raid"); "(quill is Suspicious)" and "(They refuse the courtesy memory reads quill)" are garbled references.
- **S3:**
  - In "They forgive Eld", the response repeats the readAloud.
  - "(They tell Maudrin where Ila hides the Heart)" is a garbled reference.
  - The farewell-supper toast rule contradicts itself ("any sincere word succeeds" vs "counts as a 10").
- **S9:** Isolde has "Compact sales" in the guide but "Ironhorn sales" in the play.
- **S10:** a version leak ("house rule kept from v5").
- **S14:**
  - "The avalanche on the Spire road" has a later line pointing to "S14" from inside S14.
  - Scene 4 cites "[he rows them over the thaw]", which is not a play title.
  - Wolves "can't reach past sixty feet", yet two Glass-Wolves fight on the crown.
- **S22:** "(H-21)" in the Kessa play; "Corin becomes the Seventh's voice becomes possible".
- **S28:**
  - "[the Epilogue round](#epilogue-round-session-30), just above this guide" points to a section that is not in the file.
  - The "Only if" on "The wall still stands" reads "Holding; the Seam is narrow or Loosened; the Seam is wide".
  - "Kessa's last storm" records Kessa → Dead even when the table lets him live.

### Draft R only
- **S1:**
  - Influence, Help and Hide each stated twice in the rules block.
  - "she pockets it … Ila turns away and pockets it".
  - "cut between them every few minutes" twice.
  - "his report names the caster" twice.
  - Pearl-diving described twice.
  - The Undertow traps line given twice.
  - The social-contest Advantage sources listed twice.
  - "later" lines out of order (S3, S28, S2).
- **S2:**
  - Maps describe the sandbank twice.
  - Hadrik's Persuasion DC 15 and Religion DC 12 each given twice (line 85).
  - The skiff and pilot rule given twice, the second time as a fragment (line 108).
  - Survival DC 12 given twice (lines 113 and 352).
  - "record as 'Eel'" twice (line 366).
  - A stray asterisk in "*Six memory-eels; see the fight card.* … 30 ft.*".
- **S3:**
  - The Maps line repeats the ferry-stair sentence.
  - Wail of Names stated twice.
  - Stealth DC 15 given twice (line 237).
  - The release-verse play ends on a dangling "won't keep it" (line 441).
- **S4:** Detect Thoughts both "reads only her surface" and "fails within 10 feet" (line 124).
- **S6:** "Three questions, DC 15 each…" repeated in the oath-duel rules (line 511).
- **S9:**
  - The chain-removal step stated twice, out of order, in "They ring Vaer" (line 297).
  - The "key move" stated twice in "They empty the Belfry cells" (line 615).
  - The kiln-dungeon play has lost its fight and treasure lines.
- **S22:**
  - The Quiet Quarry later line reads "S23: … S23: …".
  - The Warm House cites the wrong play.
  - Corin's offer quote is pasted into the Bellwrights play as well as being the next play's readAloud.
- **S23:** "**[At six on the allies clock,]** add:" printed twice (line 131).
- **S26:** the Grapple save stated twice.
- **S28:**
  - The world-state paragraph lists the threads twice, plus the orphan sentence "Lumen writes, inviting them…".
  - "They see the Stormwall open" carries a stray "Bastion: Trade +25%" rule.
  - Scene 4 "Didn't ring Thrane… Loosened? … Skip the scene." is muddled.

### Draft H only
- **Leaked IDs:**
  - S1: a1_cobb, a1_families, a1_promise, sb_hushman_warden
  - S3: dnd_heirloom twice, "(a1_keep = ila)", "(eld = gone or dead)"
  - S9: "(a2_cole=owes/grudge)", "(a2_kells=defended)"
  - S14: "a1_tidewarden"
  - S22: sb_keeper_at_ysh, a1_line, dnd_bastion, "enc-s23 (any version)"
  - S28: "the ila flag", a1_cord, sb_ironhorn_champion
- **S28 Scene 1:** Bet "She's nine years old".

## Pacing note (what a DM sees in one run)

**What both drafts provide.** Every session has:
- a pacing table (3:15–3:30, or 2:45 per Aftermath evening)
- a "Where to break" point
- Running long / Running short advice
- a "Core tonight" list of 5–6 plays

Table cards appear from S4 on.

**What "Only if" hides.** It cuts the visible list substantially:
- **S22:** about 30 of its 52 plays are ally and debt cards gated on world state. Rook alive or dead; Ironhorn vs Yenna vs an unsworn Kessa; Blanks helped, turned or never helped. A DM probably sees about 25–35.
- **S28:** most of its 53 plays are gated by the ending. An Unmake shows little more than "The last night".

**What is still too much for one evening:**
- Several sessions are really two evenings of fully written alternatives: the S14 open face *or* the ten-area inner dungeon; the S22 ambush *or* the Quiet Quarry.
- The S1–S3 prep read (15–20k words, no Table card) is a lot for one evening.

**R vs H:**
- **R** is the quicker prep and the better scan from S4 on. But its repeated and contradictory rules in S1–S4 cost rereading at the table.
- **H** reads cleanly but longer, and makes the DM skip leaked IDs.

## Totals

Draft R total: 74.5 / 90 (main six rows 48.5; diagnostics 26.0)
Draft H total: 75.5 / 90 (main six rows 49.0; diagnostics 26.5)
