# Blind review 2: draft-M vs draft-T

## Method
Read RUBRIC.md. Ran a recursive diff of all 38 file pairs (about 620 diff lines; 30 files differ, 8 identical). The two drafts are about 2.84 MB each and share the same skeleton: 28 sessions, each with a DM guide, Pacing, Table card, Prep brief and about 27 prepared plays. Read the full diff for every session, including 1, 4, 7, 14, 23 and 26, plus statblocks, wiki-pages, anytime-plays and world-state. Read Session 7 structurally in full (Pacing, Table card, Prep brief). Did not read every unchanged paragraph of every session, because the shared text is the same in both. Table cards, Prep briefs, pacing tables and fight-card scaffolding are identical in both drafts. The drafts differ only in line-level prose, NPC voice and leaked internal text. No external information was used.

## Scores

### draft-M
| Row | Score | Reason |
|---|---|---|
| 1 Fun | 8 | Extra sample lines and bits of business (Quill's "I'll remember you were generous", Sela's fork) give more table moments. |
| 2 Proper D&D things | 8.5 | Same wide set as T: heists, contests, a siege, a legendary-duel fight card, a bastion, Hearts, lairs. |
| 3 Room for improv | 8.5 | NPC cards carry Voice, Mannerism, Wants, First words and 2-3 Lines (S1 "People they can meet", S2, S3 Ansel, S23 Maudrin). Fallbacks keep their spoken lines. |
| 4 Ways to grow | 8 | Heirlooms in tiers (Quiet, Ringing, Pealing), Bastion Open/Grown, Ila's arc. Same as T. |
| 5 Can it change completely | 8 | Same branching and flags, with endings.md. In M the flags read as plain sentences ("mark Cobb as owing them a life"). |
| 6 Pacing | 7.5 | 3.5-hour tables with core versus drop-in plays and break points. Dense, with about 27 plays a session. Identical to T. |
| **Average (rows 1-6)** | **8.08** | |
| 7 Emotional impact | 8 | Lines land: Sallow "There he is", Cobb's gloves, Yara's rose and the boy's laugh with M's richer lead-in, Maudrin "It turned out to be a great deal". |
| 8 Callbacks | 8 | Tam's third line, the cord, Cobb, Pim, Wren's "W.C.". Named back to their setup, and M words them as story, not as flags. |
| 9 Choices that matter | 8 | Mercy, grudge or dead Cobb pay off in S2, S7, S11 and S15. Quota, Heart, Gaunt and Isolde. |

### draft-T
| Row | Score | Reason |
|---|---|---|
| 1 Fun | 7.5 | The same moments as M, with some jokes and business trimmed (the Quill and Sela lines are shorter). |
| 2 Proper D&D things | 8.5 | Same content as M. |
| 3 Room for improv | 7.5 | Voice cards cut down. S1 "People they can meet" drops Voice, Wants and First words. Several fallbacks lose lines (Edrin Moss, Pim's note, Haldric). Sample lines trimmed in S2 and S23. |
| 4 Ways to grow | 8 | Same as M. |
| 5 Can it change completely | 8 | Same as M. |
| 6 Pacing | 7.5 | The same schedule. About 90 leaked codes make the prep checklists and "set a1_keep=court" instructions harder to run live. |
| **Average (rows 1-6)** | **7.83** | |
| 7 Emotional impact | 7.5 | The same beats. Several tell-lines are shortened. Nan's reply and Imber's "She wrote it down so I could not say I did not know" are cut. |
| 8 Callbacks | 8 | The same callbacks, but flag codes (a1_line, a1_cord, a2_kells) sit in the middle of the prose. |
| 9 Choices that matter | 8 | Same branching. The codes make it read as a state machine. |

## Strongest points
- **M:** Complete NPC cards with Voice, Mannerism, Wants and First words (S1 Sela, Venn, Brannagh, Aurelie; S2 and S3 sample lines). The DM-facing text is clean: no internal ids and no "v5/v6" tags. Better spoken lines in the key scenes (S22 Ansel, S23 Maudrin "Please, sit. The grass is dry enough", S28 the page for people who aren't anybody). Richer fallbacks (Edrin Moss, Pim's note "Not owed. Ask anyway.").
- **T:** Tighter text in a few places. Some of M's additions are redundant, and T cuts them. Examples: the S1 Mother Sallow payment text, which M repeats, and the S10 Wyn Talla read-aloud, where M repeats a sentence. Compact S1 NPC list.
- **Both:** Strong structure (Table card, Prep brief, Pacing table, core versus drop-in plays). Deep tactical fight cards, with lairs and named duels. Heirloom tiers. Many branches that pay off later.

## Defects

### draft-T (leaked codes and revision tags; these are the worst defects)
1. 25 files contain internal ids. Examples: `a1_keep=court` (S5, S6), `a2_harrow=party` (S6), `a2_masque=won/lost` (S8), `a2_kells=defended` (S9), `a1_cobb` (S7, S11), `a1_cord party` (S25, S28), `dnd_heirloom` (S3, S6, S7, S10, S13, S24), `dnd_bastion` (S10, S22), `dnd_marr` (S9, S15, wiki), `t_vaer`, `t_ossa`, `t_calla`, `t_hieme`, `t_thrane` and `t_mirel` (S9, S13, S16b, statblocks, wiki), `sb_hushman`, `sb_keeper_at_ysh`, `sb_maudrin_keeper`, `sb_ironhorn_lance`, `sb_last_fear` and `sb_tristan_acting` (S3, S5, S19a, S19b, S20, S22, S24, S25, S26, S27, statblocks), `verse=sung` and `duel=failed` (S7, S9).
2. Revision tags "v5" and "v6" in DM text: S1 ("v5 ends Session 1 with a Hushmen raid"), S5 ("optional v6 reveal"), S6 and S10 ("v6 generosity rule"), S16a ("A v6 clue"), anytime-plays (about 6 places, for example "Use v5's side quests (11.6)"), statblocks (about 8 places, for example "(v5 ruling)") and wiki-pages (about 4 places).
3. S1, Ila: "if a player offers to find her, run They promise to find Ila's mother." This is a play title pasted mid-sentence.
4. Trimmed fallbacks and tells: S10 Edrin Moss, S22 Pim's note, S13 Imber's tells, S7 Maudrin's speech.
5. The S3 Ansel sample line and several other cuts remove voice material.

### draft-M
1. S1, Ila response: the stitched fragment "...smells of tar and him. Just do it.' If anyone tells her it'll be fine" has an orphaned quote and the promise line is missing ("Don't promise. Just do it."). T has this correct.
2. S1, Mother Sallow response: the same payment is stated twice ("The three days are unpaid; finding the eastern ferry pays 15 gp..." then "She won't pay for the three days... but she will pay for finding the eastern-marsh ferry, missing a week: 15 gp").
3. S1, Memory Shore: pearl-diving is described twice in the same response ("Pearl-diving: Old Wenna rents them a skiff... Pearl-diving from Old Wenna's skiff (2 sp)...").
4. S10, Wyn Talla read-aloud: "Men in grey, with a lady's seal. They had my letter." appears twice in one speech.
5. S1, Sela's response: the line "She's weighed four hundred Court seizures and never asked whose" is kept in M. Her earlier "now in the strongroom" text sits in a different bullet, so the strongroom location is stated three times across the scene (minor).
6. Nested play-title phrases in running text, such as "(They calm the crowd (it works))" in S7. These appear in both drafts.
7. Dense: about 27 plays a session in a 3.5-hour slot.

### Both
- S3: "Mark the Ringers' Heirlooms Quiet" (M) versus "dnd_heirloom" (T). M uses a readable tracker name. T uses the raw key.
- Both drafts keep the same S7 and S28 repeated tracker phrasing in later-notes. Neither draft fixes it.
