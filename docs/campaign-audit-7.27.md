# The Seventh Bell, revision 7.27: audit, changes and re-score

Revision 7.27 is a full audit of the campaign for emotional beats, tie-ins, callbacks, choices that matter and proper D&D activity. The improvements were made in the pack itself. Six auditors each took one scope (Acts I to V, plus a cross-cutting "Proper D&D things to do" pass). Each wrote a full report; those are in [campaign-audit-7.27/](campaign-audit-7.27/). This page is the summary.

## Scores

After 7.23, every row was at 8 by the authors' own estimate. For 7.27, two independent reviewers also scored the campaign blind. Each got the 7.26 and 7.27 packs as anonymous "drafts", with the version and change notes stripped out, plus a rubric. They did not see earlier scores, the target or any notes. Reviewer 1 ran on Opus and reviewer 2 on Sonnet; their full reports are [blind-reviewer-1.md](campaign-audit-7.27/blind-reviewer-1.md) and [blind-reviewer-2.md](campaign-audit-7.27/blind-reviewer-2.md).

| Row | 7.17 audit | 7.23 (own) | 7.27 (own) | 7.26 blind (avg) | 7.27 blind: R1 / R2 | 7.27 blind (avg) | What changed |
|---|---|---|---|---|---|---|---|
| 1. Fun | 8 | 8 | 9 | 6.75 | 8.0 / 8.0 | **8.0** | A cold open, a set piece in every session, games and wagers, a recurring rival (Kettle Marr), warm and funny beats per session. |
| 2. Proper D&D things to do | 5 | 8 | 9.5 | 6.5 | 8.5 / 8.0 | **8.25** | 2024 Bastion, downtime and crafting, four heirlooms, chase, heist, skill-challenge and social-contest procedures, hazards, travel, faction jobs, 18 new stat blocks, and lair actions, phases and Legendary Actions on the bosses. |
| 3. Room for improv | 7 | 8 | 8.5 | 7.0 | 8.0 / 8.0 | **8.0** | Generic chase, heist and contest frames, a d10 complications table, flashbacks, and a fallback on every new play. |
| 4. Ways to grow | 5 | 8 | 9 | 6.0 | 8.5 / 7.0 | **7.75** | A Bastion that grows from level 5 to level 9, heirlooms tied to the finale, NPC arcs with dials, Heroic Inspiration for honest or generous play. |
| 5. Can it change completely | 6 | 8 | 9 | 7.0 | 8.5 / 8.0 | **8.25** | 40 new flags read across later acts, A/B roads that feel each other, a four-verdict tribunal, ending routes for every place the Key can be. |
| 6. Pacing | 6 | 8 | 7.5 | 7.0 | 6.5 / 7.0 | **6.75** | Gone down: S22 now has 57 plays, the Aftermath 53 and S3 50, so prep is heavier. Gating means a table sees only some of them. |
| *Emotional impact* | | | | 6.75 | 8.5 / 8.0 | **8.25** | |
| *Callbacks and tie-ins* | | | | 5.75 | 8.5 / 8.5 | **8.5** | |
| *Choices that matter* | | | | 6.5 | 8.5 / 8.5 | **8.5** | |

**The honest read:**
- **Blind scores are stricter than our own.** The reviewers scored the 7.26 pack at 6.5 to 7, where we had called it 8.
- **7.27 moves well.** On their scale the five content rows rose by about 1.25 to 1.75 points. "Proper D&D things to do" and "Ways to grow" rose the most, as did the three diagnostic rows (emotional impact, callbacks, choices).
- **No row reaches 9 on the blind scale.** The best are callbacks and choices that matter, at 8.5.
- **Pacing went down** (7.0 to 6.75 blind, 8 to 7.5 on our own scale), because the new content adds prep weight.
- **Our own 7.27 column** is on the old 7.23 scale and is an estimate, not evidence.
- **Reviewer 1's penalty was partly our mistake.** It counted 168 empty "()" pointers and 39 cut-off "enc-sNN-" ids as broken references. These were an artifact of the anonymising export, which stripped revision-tagged ids out of the text. In the real pack, every play and encounter reference resolves.
- **Reviewer 2 read less than asked:** three sessions in full rather than nine. Weigh its scores accordingly.

## Revision 7.33: the 7.32 open items

7.33 closes what 7.32 left open. It changes text only, so it wasn't re-scored.

- **Source codes are out of DM text.**
  - **Hook tags.** The original book's hook tags are gone from scene titles, Session 12's title and the plays, for example "(H-02)" and "(H-19)". In the plays they become plain words, e.g. "Mother Sallow's missing ferry". In the base session plans, the rename table drops them. The hook list keeps its H-01 to H-24 names.
  - **"9.2" references.** All 31 "(9.2 Situations and Responses, no. N)" references are removed from anytime plays, cards and ending routes. Each play already holds its response.
  - **Fight ids.** "enc-s23 (any version)" now reads "the Strike fight in Session 23". Six fight ids in stat blocks became fight-card names.
- **Session 28 covers all six endings.** The triage, Scene 5 and the Table card now include the Dreamer's Sleep and the Far Shore, with links to their plays.
- **Two items were export artifacts, not pack errors.**
  - **Epilogue round.** In the app, the Epilogue round is inserted into the Aftermath plan right before the Session 28 guide, so "just above this guide" is correct.
  - **Guide position.** The Session 1–3 guides go at the end of the plan, so "near the end of this session's plan" is correct too.
  
  The blind export only showed the guide, and put it first.

**Still open:** session files still run long, and both reviewers count that against pacing.

## Revision 7.32: NPC voices back, no internal codes

7.32 fixes what the 7.31 round 4 reviews left open. Two independent reviewers scored it blind against 7.31, with Opus as R1 and Sonnet as R2. In their files draft M is 7.32 and draft T is 7.31 (`blind-7.32-reviewer-1.md`, `-2.md`).

**What changed:**
- **NPC voice lines are back.** The trims had cut 60 lines of NPC speech, and they are restored: in the S1–S4, S22–S24, S26 and S28 guides, and in 24 cards. So are the *Voice*, *Mannerism* and *Wants* notes for Sela, Venn, Brannagh and Aurelie (S1) and Eld (S3). Narration and read-aloud trims stay cut. S1's Memory Shore read-aloud is the one exception, put back to keep S1 within its edit limit.
- **No internal state names in DM text.** About 100 tracker and stat-block ids are now the tracker's own words, in cards, fight cards, stat blocks, Prep briefs, tracker help and the 7.27 wiki pages. Examples:
  - "Mark the Ringers' Heirlooms Quiet"
  - "(Court's record: Faces recorded)"
  - "(Ironhorn Lance stat block)"
  - "If Cobb was pulled from the Mere or shamed"
  
  Search keywords keep the ids.
- **No version tags in DM text.** "v5" and "v6" are gone from cards, stat blocks, anytime plays, the S5 brief and the rules page. S1 ("v5 ends Session 1…") and S10 ("house rule kept from v5") were among them. Two wiki page titles keep "(v6)".
- **Table cards for S1–S3, and the "encounters" lines, were export problems.** The app adds the S1–S3 Table cards after the guide, and the Prep brief lists fights by name. The blind export now does both, so both drafts in round 5 show them.
- **Edits.** The 7.31 guides are frozen as `guide-sN-7.31.md`, so a 7.31 install gets every change. In S1–S3, one edit now covers changes up to two unchanged lines apart. That keeps them at 76, 67 and 77 edits, within Waypoint's 80.

**Round 5 (7.32 = M, 7.31 = T):**

| Row | R1: 7.32 / 7.31 | R2: 7.32 / 7.31 | 7.32 (avg) | 7.31 (avg) |
|---|---|---|---|---|
| 1. Fun | 8.5 / 8.5 | 8.0 / 7.5 | **8.25** | 8.0 |
| 2. Proper D&D things to do | 8.5 / 8.5 | 8.5 / 8.5 | **8.5** | 8.5 |
| 3. Room for improv | 8.5 / 8.0 | 8.5 / 7.5 | **8.5** | 7.75 |
| 4. Ways to grow | 8.5 / 8.0 | 8.0 / 8.0 | **8.25** | 8.0 |
| 5. Can it change completely | 9.0 / 8.5 | 8.0 / 8.0 | **8.5** | 8.25 |
| 6. Pacing | 7.0 / 7.0 | 7.5 / 7.5 | **7.25** | 7.25 |
| Main average | 8.33 / 8.08 | 8.08 / 7.83 | **8.21** | 7.96 |
| *Emotional impact* | 9.0 / 8.5 | 8.0 / 7.5 | **8.5** | 8.0 |
| *Callbacks and tie-ins* | 9.0 / 9.0 | 8.0 / 8.0 | **8.5** | 8.5 |
| *Choices that matter* | 9.0 / 9.0 | 8.0 / 8.0 | **8.5** | 8.5 |

**The read:**
- Both reviewers prefer 7.32, by 0.25 each.
- Improv gains the most (+0.75 on average), from the restored voice kits.
- Both counted the leaked codes in 7.31 (R1 found about 100) against it. 7.32 has none of those.
- Pacing doesn't change. The voice lines did not cost a pacing point.

**Fixed after round 5 (not re-scored):**
- Ila's "Don't promise. Just do it." had been split, leaving a stray quote mark.
- Three restored lines repeated their shortened 7.31 form: Sallow's payment, pearl-diving and Wyn Talla's "Men in grey". The repeats are removed.
- 32 tracker ids without an act prefix are replaced, e.g. `court_eye`, `clock_court` and `stilled_trust`.

**Still open:**
- Both drafts still contain source references:
  - "(H-nn)" codes: S1, S12's title, S16a/b, S17a and S22;
  - "(9.2 Situations and Responses, no. N)" in 33 anytime plays;
  - "enc-s23 (any version)" in S22.
- S28 points to an Epilogue round "just above this guide" that isn't there. Its ending triage leaves out the Dreamer's Sleep and the Far Shore.
- The S1–S3 prep checklists say the new-DM guide is "near the end of this session's plan". It is at the start.
- Session files still run long, and both reviewers count that against pacing.

## Revision 7.31: pacing pass

7.31 is a second pacing pass. Pacing was the lowest row after 7.30, at 7.25. It took four blind rounds, each with Opus as R1 and Sonnet as R2. The final scores are in round 4 below.

**Round 1: the first cut lost content.** Three agents cut 78 plays, folded small branch cards into their parents as "If X:" sentences, and shortened guides and cards. Reviewers rated it better on pacing (R1 7.0 against 6.5, R2 8.5 against 7.5) but worse overall:

| | 7.31 first cut | 7.30 |
|---|---|---|
| R1 total | 75.5 | 77.5 |
| R2 total | 73.0 | 74.5 |

Both named what was lost:
- chases in S2 and S8;
- travel in S9 and S10;
- the Spire scenes in S14;
- the Xorns and the flooding sluice in S22;
- branches in S23, S27 and S28;
- treasure plays.

R1 also preferred short gated cards, hidden when they don't apply, to "If X:" sentences inside an always-shown card. The reviews are [blind-7.31-cut-reviewer-1.md](campaign-audit-7.27/blind-7.31-cut-reviewer-1.md) and [blind-7.31-cut-reviewer-2.md](campaign-audit-7.27/blind-7.31-cut-reviewer-2.md); in both, draft Q is the cut and draft T is 7.30.

**What 7.31 keeps:** every 7.30 play is back, and the shortening stays.
- **All 916 plays are back.** The 47 sentences that had been folded into surviving cards were taken out again, so nothing is said twice.
- **Shorter guides (as first committed; round 4 has the final sizes):** 783 KB in all, down to 731 KB. The biggest cuts are S1 (37 to 23 KB), S2 (36 to 24), S3 (35 to 29), S23 (30 to 25) and S26 (29 to 24). The Session 1 guide goes from about 6,400 words to 4,000.
- **Shorter cards (as first committed):** card text falls from 1,016 KB to 939 KB. 92 cards were over 1,800 characters; now 2 are.
- **What to track tonight:** 26 guides end their **Growth:** note with "Nothing else to track tonight."
- **Fixes:** Venn's note in S3 is whole again ("A pity. I would have paid."). S1 keeps its Round 1 fight line with the Arrest save, and its Bargain log pointer. Fewer internal state tags leak into the DM's text (R1 counted 11, against 34 in 7.30).

**Round 2: 7.31 as committed, against 7.30.** Reviewers' reports: [blind-7.31-reviewer-1.md](campaign-audit-7.27/blind-7.31-reviewer-1.md) and [blind-7.31-reviewer-2.md](campaign-audit-7.27/blind-7.31-reviewer-2.md). Draft V is 7.31 and draft L is 7.30.

| Row | 7.30: R1 / R2 | 7.30 (avg) | 7.31: R1 / R2 | 7.31 (avg) |
|---|---|---|---|---|
| 1. Fun | 8.5 / 7.5 | 8.0 | 8.5 / 7.5 | 8.0 |
| 2. Proper D&D things to do | 9.0 / 8.0 | 8.5 | 8.5 / 8.0 | 8.25 |
| 3. Room for improv | 9.0 / 8.5 | 8.75 | 9.0 / 8.0 | 8.5 |
| 4. Ways to grow | 8.5 / 7.5 | 8.0 | 8.5 / 7.5 | 8.0 |
| 5. Can it change completely | 9.0 / 8.0 | 8.5 | 9.0 / 8.0 | 8.5 |
| 6. Pacing | 7.0 / 7.0 | 7.0 | 7.5 / 7.5 | **7.5** |
| *Emotional impact* | 9.0 / 8.0 | 8.5 | 9.0 / 8.0 | 8.5 |
| *Callbacks and tie-ins* | 9.5 / 8.5 | 9.0 | 9.0 / 8.0 | 8.5 |
| *Choices that matter* | 9.0 / 8.0 | 8.5 | 9.0 / 8.0 | 8.5 |
| **Total (of 90)** | 78.5 / 71.0 | 74.75 | 78.0 / 70.5 | **74.25** |

**The read:**
- **Pacing rose half a point with both reviewers.** Both credit the shorter guides as quicker to scan.
- **The shortening cost half a point in three rows:** D&D things to do (R1), improv (R2) and callbacks (both). The trimmed guides keep fewer rules, fight numbers and links back to earlier sessions in the session text. R1's example: S9 7.30 lists three ways to free the bell's chains, while 7.31 says "Once the chains are off".
- **Net:** 7.31 is half a point under 7.30 in this round. Every other row is level.
- **This round scored lower than the 7.30 round,** so compare within a round.
- **R2 read the diffs and parts of sessions,** not every file in full, in both rounds. Weigh its scores accordingly.

**Rounds 3 and 4: the dropped rules put back.** A script compared every guide line and card field with 7.30. Where a 7.30 sentence carried a DC, damage dice, HP, AC, a distance, a round, a session callback or a play link that the 7.31 text had lost, it put that sentence back. It either replaced its shortened rewrite or went in beside it. About 200 sentences came back, 120 of them in cards. Hand fixes then put back the S2 eel and Singer attack numbers and the S1 fight's Silence-Glove Strike.
- **Round 3** scored a first version whose script had spliced sentences into the wrong bullets and repeated rules (R1 75.5 against 76.0 for 7.30; R2 level at 74.5). The script was fixed so each restored sentence keeps its bullet's label and only matches a 7.30 line with the same label. Every flagged line was fixed.
- **Round 4** scored the fixed build. Draft R is 7.31 and draft H is 7.30: [blind-7.31-restore-reviewer-1.md](campaign-audit-7.27/blind-7.31-restore-reviewer-1.md) and [blind-7.31-restore-reviewer-2.md](campaign-audit-7.27/blind-7.31-restore-reviewer-2.md).

| Row | 7.30: R1 / R2 | 7.30 (avg) | 7.31: R1 / R2 | 7.31 (avg) |
|---|---|---|---|---|
| 1. Fun | 8.5 / 8.0 | 8.25 | 8.5 / 8.0 | 8.25 |
| 2. Proper D&D things to do | 8.5 / 8.5 | 8.5 | 8.0 / 8.5 | 8.25 |
| 3. Room for improv | 8.5 / 8.5 | 8.5 | 8.0 / 8.0 | 8.0 |
| 4. Ways to grow | 8.5 / 8.0 | 8.25 | 8.5 / 8.0 | 8.25 |
| 5. Can it change completely | 8.5 / 8.5 | 8.5 | 8.5 / 8.5 | 8.5 |
| 6. Pacing | 6.5 / 7.5 | 7.0 | 7.0 / 8.0 | **7.5** |
| *Emotional impact* | 9.0 / 8.5 | 8.75 | 8.5 / 8.5 | 8.5 |
| *Callbacks and tie-ins* | 9.0 / 8.5 | 8.75 | 9.0 / 8.5 | **8.75** |
| *Choices that matter* | 8.5 / 8.5 | 8.5 | 8.5 / 8.5 | 8.5 |
| **Total (of 90)** | 75.5 / 74.5 | 75.0 | 74.5 / 74.5 | **74.5** |

**The read:**
- **Callbacks are level with 7.30 again,** and pacing keeps its half-point gain. R2 scores the two drafts level.
- **R1 still puts 7.31 a point behind.** It took half a point each from D&D things, improv and emotional impact. Its reasons were trimmed NPC voice lines and more than 20 restated or merged sentences in S1–S4, which the restore script had left.
- **After round 4,** the restated sentences R1 and R2 listed were removed. A script check finds none left beyond different rules that share a DC. The trimmed NPC lines were not put back. The final build was verified but not re-scored.
- **Final sizes:** guides 739 KB (783 in 7.30); S1 26 KB, S2 27, S3 30, S23 25, S26 25. Cards 948 KB (1,016 in 7.30), with 11 cards over 1,800 characters (92 in 7.30).

**Still open:**
- Put back NPC voice lines (sample lines, Hadrik, Maudrin, the Cantor) where the trims cut them to one quote. Both reviewers named this as the improv loss.
- Session files still run 12,000–20,000 words, with 27–53 plays. Both reviewers count that against pacing even though the app hides most of them. S1–S3 still have no Table card.
- Shared slips in both drafts: empty "encounters: , ," lines and comma-merged checklists in the Prep brief export, a "v5" version leak in S1 and S10, and internal state names in some cards ("a1_cobb = dead").

## Revision 7.30: ways to grow, then pacing

7.30 is a ways-to-grow pass followed by a pacing pass. Two independent reviewers scored it blind against 7.29: Opus as R1, Sonnet as R2. Each got both packs as anonymous drafts, with the same rubric. Their reports are [blind-7.30-reviewer-1.md](campaign-audit-7.27/blind-7.30-reviewer-1.md) and [blind-7.30-reviewer-2.md](campaign-audit-7.27/blind-7.30-reviewer-2.md); in both, draft J is 7.30 and draft M is 7.29.

| Row | 7.29 blind: R1 / R2 | 7.29 (avg) | 7.30 blind: R1 / R2 | 7.30 (avg) |
|---|---|---|---|---|
| 1. Fun | 7.5 / 8.0 | 7.75 | 8.0 / 8.0 | **8.0** |
| 2. Proper D&D things to do | 8.0 / 8.0 | 8.0 | 8.5 / 8.5 | **8.5** |
| 3. Room for improv | 8.0 / 8.0 | 8.0 | 8.0 / 8.5 | **8.25** |
| 4. Ways to grow | 6.5 / 6.5 | 6.5 | 8.5 / 9.0 | **8.75** |
| 5. Can it change completely | 8.5 / 8.0 | 8.25 | 8.5 / 8.0 | **8.25** |
| 6. Pacing | 6.5 / 8.0 | 7.25 | 7.0 / 7.5 | **7.25** |
| *Emotional impact* | 8.0 / 8.5 | 8.25 | 8.5 / 8.5 | **8.5** |
| *Callbacks and tie-ins* | 8.0 / 8.5 | 8.25 | 8.5 / 9.0 | **8.75** |
| *Choices that matter* | 8.0 / 8.5 | 8.25 | 8.5 / 8.5 | **8.5** |
| **Total (of 90)** | 69.0 / 72.0 | 70.5 | 74.0 / 75.5 | **74.75** |

The 7.29 columns come from this round's reviewers. They scored 7.29 lower than last round's pair did (70.5 against 74.0), so compare within a round. R2 gave its 7.29 total as 71.5, but its rows add up to 72.0.

**The read:**
- **Ways to grow made the biggest jump of any pass so far:** up 2.25 points within the round. Both reviewers named it as the main difference. R1 says 7.30 "turns the growth ladder from a wiki page into something that happens at the table".
- **Every other row held or rose,** except pacing, which stayed level. R1 raised it by half a point because the gated cards show only when they apply. R2 lowered it by half a point because S22 and S28 now list 52 and 53 plays. The app hides a gated card until its branch happens, but a reader of the files sees every card.
- **Both reviewers still call the volume heavy** (30–53 plays a session in the files).
- **R2 read only the regions that differ,** not whole sessions, so weigh its scores accordingly.
- **Both reviewers scored 7.30 before the last fixes.** These were fixed after the review:
  - 66 raw fight-card ids in play and wiki text, which showed as blanks such as "run ." in the export;
  - 53 revision labels such as "(7.22)" left in the wiki;
  - the play and fight card that were both called "A friendly bout". The fight card is now *The bout on the green*.

**What changed in 7.30:**
- **Growth in every session.**
  - Every guide's Level line ends with a **Growth:** note naming what grows tonight and the play where it happens.
  - Each session has one growth moment in a Core or Likely play.
  - The five ladder steps are spread across the acts and end in a Title in the Aftermath.
  - *Growing Your Characters* gains a "Where growth lands" table.
- **Seven items that grow in three tiers.** Each later tier unlocks at a story beat, not at a level:

  | Item | Tier sessions |
  |---|---|
  | Annet's Diving Hood | S1, S2/S3, S8 |
  | Ashdown's Grey Hat | S5, S8, S9 |
  | Imber's tuning fork | S13, S15, S21 |
  | Garrow's Pick | S16A, S17A or S19A, S21 |
  | the Sleeper's Torc | S16B, S19B, S21 |
  | the Quarry-Master's Amulet | S22, S23, S25 |
  | the Ringers' Mantle | S24, S25, S27 |

  The Treasure page lists the Pick's and the Torc's tiers.
- **Branch cards back out.** 64 branch outcomes that 7.29 had folded into long "run the parts that apply" cards are short gated cards again: 15 in S1–S9 and 49 in S22–S28. They reuse their 7.28 ids and titles, so history marks still match. True duplicates stay merged, such as the Ironhorn pair and *Word from home*.
  - **Play counts:** 852 → 916 in all. S22 went 35 → 52, S23 32 → 44, S28 33 → 53, S3 41 → 45, S9 35 → 40.
  - **What a DM sees at once:** at most 20 plays in any session are always visible, and each session has 4–8 Likely plays.
- **No card over 2,200 characters.** Before this pass, 54 were.
- **The Bell-Fair and the friendly bout** now need only a world that wasn't unmade; the "still resisting" condition is gone.
- **Cleanup:**
  - Guides and wiki no longer carry revision labels.
  - Raw fight-card ids in text now read "(fight card: *title*)".

**Still open:** the reviewers' main pacing note is the volume they read in the files. The app shows only what applies, so this mostly affects reading the files, not running a session. A shorter export or a "what you'll see tonight" view would address it.

## Revision 7.29: fun pass and pacing pass

7.29 is a fun pass and a second pacing pass. Two independent reviewers scored it blind against the final 7.28: Opus as R1, Sonnet as R2. Each got both packs as anonymous drafts, with the same rubric. Their reports are [blind-7.29-reviewer-1.md](campaign-audit-7.27/blind-7.29-reviewer-1.md) (draft Q is 7.29, W is 7.28) and [blind-7.29-reviewer-2.md](campaign-audit-7.27/blind-7.29-reviewer-2.md).

| Row | 7.28 blind: R1 / R2 | 7.28 (avg) | 7.29 blind: R1 / R2 | 7.29 (avg) |
|---|---|---|---|---|
| 1. Fun | 8.0 / 8.0 | 8.0 | 8.5 / 8.0 | **8.25** |
| 2. Proper D&D things to do | 8.5 / 8.5 | 8.5 | 8.5 / 8.0 | **8.25** |
| 3. Room for improv | 8.5 / 8.5 | 8.5 | 8.0 / 8.0 | **8.0** |
| 4. Ways to grow | 8.0 / 7.5 | 7.75 | 8.0 / 7.5 | **7.75** |
| 5. Can it change completely | 8.5 / 8.5 | 8.5 | 8.5 / 8.0 | **8.25** |
| 6. Pacing | 7.5 / 7.0 | 7.25 | 8.0 / 7.5 | **7.75** |
| *Emotional impact* | 8.5 / 8.5 | 8.5 | 9.0 / 8.5 | **8.75** |
| *Callbacks and tie-ins* | 8.5 / 9.0 | 8.75 | 9.0 / 8.5 | **8.75** |
| *Choices that matter* | 8.5 / 8.5 | 8.5 | 8.5 / 8.0 | **8.25** |
| **Total (of 90)** | 74.5 / 74.0 | 74.25 | 76.0 / 72.0 | **74.0** |

The 7.28 columns here come from this round's reviewers, so they differ a little from the 7.28 round below.

**The read:**
- **What was asked for moved up.** Pacing rose by half a point and fun by a quarter, and emotional impact went up too.
- **The cost is breadth.** Room for improv fell by half a point, and D&D things, change and choices each fell by a quarter. R2 says 7.29 is "cleaner and tighter, with a better capstone, but thinner on contingencies". R1 says the merged cards are richer, but long and harder to scan.
- **The reviewers split.** R1 prefers 7.29 (76.0 to 74.5) and R2 prefers 7.28 (74.0 to 72.0), so overall it is level.
- **Why breadth fell.** Most of the 114 cuts were merged into the plays that absorbed them, so a lot of branch-specific content moved off its own card. That includes 71 cards with their own conditions, which showed only when their branch had happened. The S22 allies and the S28 callbacks are now sections of bigger cards that say "run the parts that apply".
- **Guide links still work.** Links such as [Tessa's sleeve] open the merged card that carries that beat. R1 read them as links to cards that no longer exist, because the link text no longer matches the card's title.

**What changed in 7.29:**
- **Fewer, merged plays.** 111 duplicate plays were merged into the plays that now carry their lines, rules and callbacks, and 3 were added. Plays went from 963 to 852. The biggest cuts:

  | Session | Plays (7.28 → 7.29) |
  |---|---|
  | S1 | 49 → 35 |
  | S2 | 44 → 34 |
  | S3 | 50 → 41 |
  | S4 | 41 → 34 |
  | S9 | 43 → 35 |
  | S22 | 58 → 35 |
  | S23 | 48 → 32 |
  | S28 | 53 → 33 |

  The busiest session now has 41 plays, and there are 195 Likely plays in all.
- **A laugh and a toy every session.** Each session has a funny beat in a Core or Likely play, and a physical game or object with a small prize.
- **Running gags with payoffs:**
  - Quill's forms run from Form Nine in S1 to Form Sixty, "Notice of Retirement", in the Aftermath.
  - Pim falls in the water and says "I had it."
  - Ila keeps a count of times someone told her "it'll be fine".
  - Yara keeps a bill, and the S22 ally list ends "SOUP (OWED)."
  - Garrow's joke is always cut off.
  - Kessa says "Not this one" at every storm.
  - Jonah's birds are all herons.
- **The Bell-Fair.** The Aftermath gets *The Bell-Fair: an evening of games* (Likely), *A friendly bout* (Possible), and an optional bout encounter with Kessa, Kettle Marr and two Ironhorn riders (6,100 XP). S17B gets *Pip's stone-throwing match*. Both reviewers named the Bell-Fair as the best addition.
- **Cleanup:**
  - 79 old raw-id citations in play, flag and wiki text now show the play's title.
  - The revision 6 change log is retired from the wiki.
  - Thrane's Toll now reads "a sense, dulled for a year at the least".
  - The S28 guide now says each person has a play, or a part of one, that runs on what happened.
- **Shorter skill challenges.** Several skill challenges need 6 successes instead of 8, and each says what happens if the party is short on time.

**Still open:** splitting the S22 ally and S28 callback sections back out as short gated cards. That would win back room for improv and choices without adding prep, because gated cards stay hidden until they apply.

## Revision 7.28: pacing pass and ways to grow

7.28 is the pacing pass the blind reviewers asked for, plus a light pass on ways to grow. As before, two independent reviewers scored it blind: Opus as R1, Sonnet as R2. Each got the 7.27 and 7.28 packs as anonymous drafts, with the same rubric. Their reports are [blind-7.28-reviewer-1.md](campaign-audit-7.27/blind-7.28-reviewer-1.md) and [blind-7.28-reviewer-2.md](campaign-audit-7.27/blind-7.28-reviewer-2.md). R2's own file write failed, so its file records the table and notes from its final message.

| Row | 7.27 blind: R1 / R2 | 7.27 (avg) | 7.28 blind: R1 / R2 | 7.28 (avg) |
|---|---|---|---|---|
| 1. Fun | 8.0 / 7.5 | 7.75 | 8.0 / 7.5 | **7.75** |
| 2. Proper D&D things to do | 8.5 / 8.0 | 8.25 | 8.5 / 8.0 | **8.25** |
| 3. Room for improv | 9.0 / 8.5 | 8.75 | 9.0 / 8.5 | **8.75** |
| 4. Ways to grow | 8.0 / 6.5 | 7.25 | 8.5 / 8.0 | **8.25** |
| 5. Can it change completely | 8.5 / 8.0 | 8.25 | 8.5 / 8.0 | **8.25** |
| 6. Pacing | 7.0 / 7.0 | 7.0 | 7.5 / 8.0 | **7.75** |
| *Emotional impact* | 9.0 / 7.5 | 8.25 | 9.0 / 8.0 | **8.5** |
| *Callbacks and tie-ins* | 9.0 / 8.0 | 8.5 | 9.0 / 8.5 | **8.75** |
| *Choices that matter* | 8.5 / 8.0 | 8.25 | 9.0 / 8.5 | **8.75** |

**The read:**
- **Growth and pacing gained the most.** Ways to grow rose a full point and pacing three quarters of a point. Nothing went down.
- **Choices and callbacks are close to 9,** and R1 already gives choices, callbacks, emotional impact and room for improv a 9.
- **Pacing is still the lowest row.** Both reviewers said the files are as long as before; the triage helps, but there is still a lot to read.
- **Both reviewers scored 7.28 before two fixes.** Each marked 7.28 down for the same two slips, and both are now fixed:
  - **Blank cross-references.** About 72 references showed as blanks, such as "that's : one dice game" and "Forged writ: .". These were raw play ids written into play text, which the anonymising export removed. All 297 raw 7.2x ids in play, flag and wiki text now show the play's title instead, and that also fixes the 53 older ones in 7.27.
  - **"Tongue" link text.** Ten Core tonight links said "Tongue" where the guides say "Heart". The links worked, because they resolve by id, but they now say Heart.

**What changed in 7.28:**
- **Core tonight, in every guide.** Each Running line now names the 4–6 plays a session can't do without, and says everything else is a drop-in.
- **Likelihood discipline.** Likely tags fell from 322 to 205 across the 963 plays, so every session now has 4–11 Likely plays. The rest became Possible.
- **One procedure for each job.** Duplicate beats and conflicting rules were merged:
  - S5 has one heist procedure, and S4, S6, S7, S8 and S9 each have one chase or procedure.
  - S10 has a single Rime-Mother chase, and the rose is called "heartkeep" everywhere.
  - S13 has a single set of lair actions.
  - In S22, Ironhorn arrives once.
  - In S24, the Tristan fights are split by where the Key is.
  - S26 has one strike DC (17).
  - S27 has a single sealing-minute rule, and the boss page agrees with it.
  - The Aftermath goodbyes are deduped.
  - Plays that could fire twice are now gated by state.
- **Growing Your Characters.** A new wiki page sets a five-step ladder for each character: Want, Price, Turn, Cost, Become. Each step has a reward: Heroic Inspiration, a Charm, a named Bastion room, a Blessing and a Title. Four anytime plays run the rewards from the second step to the last: *A charm from the road behind them*, *A room of their own at the Chapel-House* (needs a Bastion), *A blessing for what they gave up* and *Who they became*. The existing personal-beat play points to the ladder, and six guides (S3, S8, S11, S20, S24, S28) name the step that fits on their Level line.

## What 7.27 adds

| Scope | Plays | Encounters | Flags | Stat blocks | Wiki pages | Guide lines |
|---|---|---|---|---|---|---|
| Act I (S1–S3) | 41 | 3 | 9 | 0 | 6 | 30 (S1 9, S2 8, S3 10, S1 card 3) |
| Act II (S4–S9) | 65 | 6 | 9 | 2 | 5 | 60 |
| Act III (S10–S15) | 53 | 4 | 9 | 2 | 6 | 28 |
| Act IV (S16A–S21) | 76 | 6 | 8 | 4 | 5 | 36 |
| Act V and finale (S22–S30) | 88 | 5 | 1 | 5 | 3 | 13, plus endings.cjs |
| Proper D&D things to do | 92 + 22 anytime | 7 | 4 | 5 (+6 bosses upgraded) | 10 | 0 |
| **Total** | **415 + 22 anytime** | **31** | **40** | **18** | **35** | **167** |

The pack goes from 545 to 960 session plays, 129 to 151 anytime plays, 76 to 107 encounters, 23 to 41 stat blocks and 84 to 119 wiki pages.

## What the audit found

- **Act I (S1–S3).**
  - The opening was all talk, and the one fight had no terrain or objective.
  - There was no social contest, puzzle, heist or chase.
  - Ila's warmth gave the party nothing they could later lose or keep.
  - Several promises in the text had no flag behind them: "three households owe the party" and "the Tidewarden will remember".
  - Handing the Heart over in S1 locked out S3's biggest choice.
- **Act II (S4–S9).**
  - Big scenes were one roll against one DC.
  - Four scenes said "it's a chase" with no chase rules.
  - Only two fights had terrain or an objective.
  - The Act I writ made no difference at the gate.
  - The S5 heist had no planning phase.
  - The S6 duel was all talk.
  - Act I's promise to find Ila's mother never resolved.
- **Act III (S10–S15).**
  - Almost nothing read S1–S9 flags, so Act III ran the same whatever the party had done.
  - The act had no puzzle, chase, heist, trial or lair action.
  - The Stilled emissary almost never fired.
- **Act IV (S16A–S21).**
  - The road not taken was barely felt.
  - Many set-up beats never returned (the forty pairs of boots, Thale's sister, Wren's letter).
  - The deaths of Haldric, Rook, Corin and Ansel changed nothing.
  - There was no mass combat or heist.
- **Act V (S22–S30).**
  - Allies came from a fixed list.
  - The Strike was one battle in three versions.
  - The final boss had no lair, phases or objectives.
  - Most Aftermath beats were one line with no read-aloud.
  - Bells left with their Hearts were never read.
- **Across the campaign.**
  - There was no Bastion, downtime, crafting or growing treasure.
  - Only one boss had Legendary Actions.
  - There were no procedures for chases, heists, contests or hazards.
  - Factions were story only.
  - 49 flag values were set but never read by any play.

## Choices that matter: flags paid off

Of the 49 set-but-never-read flag values, about 40 are now read by at least one play. These include:
- the Act I writ, Quill's and Eld's fates, Court attention and the Pellmoor outcome;
- Haldric's, Rook's, Ansel's, Ilam's and Corin's deaths;
- Tessa rescued, the diary read, the release verse sung and the Blanks turned;
- the Stormwall, the bells left with their Hearts, a broken Hush oath, a sealed or spent Key, and kept or returned dreams.

Each act also planted new seed flags that later acts read. Two examples:
- **Tam's knot-cord** returns from S1 to S27.
- **Cobb the Hushman** is pulled from the Mere in S1, holds the vault door in S27, or, if he died, his mother appears in S28.

The seed lists are in each act report.

## Where the changes live

All files are in `campaign/pack/`:
- **New plays and encounters:** `act-7.27-<scope>.json` and `anytime-7.27-dnd.json`.
- **New flags:** `flags-7.27-<scope>.json`, loaded with `flags.json` by `flags-all.cjs`.
- **New stat blocks:** `statblocks-7.27-<scope>.cjs`, loaded by `statblocks.cjs`. CR now runs 0 to 20.
- **New and edited wiki pages:** `wiki-7.27-<scope>.json`, loaded by `lore.cjs`.
- **Guides and the S1 table card:** edited in place (`guide-sN.md`, `table-card-s1.md`). Each guide's 7.26 text is frozen as `guide-sN-7.26.md`, so installed campaigns get line edits. Line counts are unchanged.
- **Small edits to existing plays:** `act1.json`, `act2-3.json`, `act4a.json`, `act5.json`, `endings.cjs` and `statblocks.cjs`. Each act report lists them.
- **Ordering:** the build lists each session's original plays and fights first, then the 7.27 ones.

## Fixed during the merge

- **Encounter ids:** 19 new ids didn't start with their session number, so the encounter list couldn't place them. They were renamed.
- **Edda's diary:** it could never reach "Court moved it", although two new plays read that value. The S5 play now says when to set it.
- **Raw page ids:** five raw wiki page ids showed in play text. They now show the page title.
- **The S27 sealing minute:** it had three different counting rules. The Bastion heirloom play now uses the guide's count and is gated on Mirel unrung, like the fight.
- **Session 1–3 scenes:** the D&D plays in these sessions now name a guide scene, so the app can group them.
- **Search:** "bribe the hushman" finds the Quill bribe again.
- **Tests:** two tests assumed which play came first, and new content changed that.
  - The Session 3 rise test now picks a play gated only on the Heart being with Venn.
  - The Foresight UI test counts log entries from its own step, because Quick record on the guide's first link now records the S1 cold open.

## Still open

- **Pacing:** addressed in 7.28 (see above). It is still the lowest row because the session files are long.
- **Flags set only by hand:** `ila=tithed` and `t_vaer/t_calla=court` (from before 7.27), and Marr bought or beaten, as their plays say.
- **No Bastion-attack map.** The fight card exists; the Chapel-House has no Dungeon Alchemist map yet. The new encounters aren't listed in the session briefs (the app shows them by session anyway).

## Closed after the first merge

- **The crossing debt is one crossing, spent whenever the players call it.** S2, S7 and S22 each offer it, and the first one used spends it. The S2 and S7 plays now warn that spending it early means it's gone for Act V. A new S22 play, *Pim Rowe comes anyway* (`p727-act5-s22-pim-unpaid`), runs when it was spent. Pim brings his own boat out of friendship: the party's own move is unseen, but no ally is added.
- **`tessa=unused` is now set by a play.** *No Tessa at this table* (`p727-act2-s06-no-tessa`, S6) is for tables that drop the child-hostage thread. The Court holds Wren's signed confession instead, and the party steals it by the same three routes as the rescue. The Tessa flag gained help text.
- **A Bastion-attack fight card.** *The Court comes for the Chapel-House* (`enc-s20-p727-dnd-bastion-attack`) is a 6,700 XP fight, Moderate for four level-8 characters, with scaling for levels 5–6 and 9. Its objective is to stop three fires and hold the yard while the defenders fight. Two plays go with it: the S20 play `p727-dnd-s20-bastion-raid` and the anytime play *The Chapel-House falls* (`p727-dnd-any-bastion-falls`), which sets the Bastion to Burned. The anytime Bastion Attack play now points to the card.
- **The guides point to the new pages.** The Level line of each guide, Sessions 1–28, now ends with "New pages for tonight (7.27)", which names 2–5 pages. Each name links to its 7.27 page; all 128 links were checked. Line counts are unchanged, so the guide diffs still apply.
