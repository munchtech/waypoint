# Blind score: reviewer 1

## Method

- Read RUBRIC.md first. Looked at nothing outside RUBRIC.md and the two draft folders: no file dates, no git.
- Diffed every file pair (37 pairs).
  - Eight are identical: 00-INDEX, S12, S17a, S17b, S18a, S18b, S21 and endings.md.
  - The rest differ by 2 to 52 lines each. The drafts are about 98% the same text.
- Read Sessions 1, 2, 3, 10, 22 and 28 in full in draft-M, and read draft-T's side of every difference in them.
- Skimmed every other session and the five support files (anytime-plays, statblocks, wiki-pages, world-state, endings) by their differences.
- In both drafts I checked the NPC Voice/Mannerism/Wants/First words entries and sample lines, the Table cards, the Prep briefs and the plays.
- Grepped both drafts for leaked internal codes:

| Pattern | M | T |
|---|---|---|
| a1_/a2_/t_/dnd_/sb_ ids | 0 | 77 |
| v5/v6 | 2 | 23 |
| H-nn | 11 | 11 |
| "9.2 Situations and Responses" | 33 | 33 |
| clock_/court_eye-style state ids | 30 | 30 |

- Scores below are for each draft on its own merits. Most of the content is shared, so most of the evidence applies to both. Where the scores differ, the difference comes only from the lines that differ.

## Scores: draft-M

| Row | Score | Reason |
|---|---|---|
| 1. Fun | 8.5 | S1 has the Pim rescue skill challenge, Motes and Bones and the skiff regatta. S22 "The Xorns in the dead galleries" is a taste-guessing toll. S28 has "The Bell-Fair" and "A friendly bout". Running gags carry through: Ila's count, Quill's forms in triplicate, "SOUP (OWED)". |
| 2. Proper D&D things to do | 8.5 | There are real dungeons: S22 "The Quiet Quarry" (nine areas), the S2 belfry and the S1 Undertow cellar. Fight cards have setup, turns, exit and scale. 2024 rules are given in plain words, and there are Bastions and treasure (S22 "Treasure: the Mother Seam"). |
| 3. Room for improv | 8.5 | NPC kits are full: S1 Scene 3 gives Voice, Mannerism, Wants and First words for six NPCs, and S22 Ansel has four lines. Every play has fallbacks, and there are d6 rumour tables, "If you get stuck" moves and name lists. Marked down for the broken Ila line in S1 "They ask Ila about her father". |
| 4. Ways to grow | 8.5 | Items grow by tier: the Quarry-Master's Amulet goes Uncut, Cut, Set (S22), and Annet's Diving Hood grows too (S1). The Chapel-House goes Open (S10) then Grown (S22). Heirlooms are tiered, and the deed-name to Title step runs S22 to S28 ("They call in their allies", "They return to Pellmoor"). All of it is written in plain words ("Mark the Chapel-House Grown"). |
| 5. Can it change completely | 9.0 | Seven endings, and the S28 scenes branch on each of them. Plays are gated by "Only if" on world state. Cobb has mercy, grudge and dead branches (S1 to S28), and Pellmoor ends whole, changed or evacuated. S10 lets you skip Glassreach or merge sessions. Small loss: the S28 ending triage leaves out the Dreamer's Sleep and the Far Shore. |
| 6. Pacing | 7.0 | The pacing tools are excellent: a timed table, "Core tonight", where to break, "running long/short", "stop early", and S28 split over one to three evenings. But there is bloat. S22 has 52 plays in 1167 lines, S28 has 53 and S3 has 45. SAY boxes are repeated word for word in the plays. Prep checklists are run-on lists. The S10 readAloud has a duplicated line. |
| 7. Emotional impact | 9.0 | Ila's palm-up promise (S1) pays off in S28 "Ila remembers a broken promise". Also: "Rest your oar", "Cobb Stillwell's mother", S22 "Rook's knights come without her", Ansel's "Counted" shelf, and Kessa's "Not this one". |
| 8. Callbacks and tie-ins | 9.0 | The S1 Memory Shore stone is paid off in S28 Scene 2. Pim's crossing returns in S22 with "Not owed. Ask anyway.". Tam's cord ends up at Ila's tiller. Bet's bread runs from S4 to S28. Hadrik's book and Yara's soup bill also carry through. |
| 9. Choices that matter | 9.0 | The S3 Heart decision has five outcomes. Then come Cobb's three branches, the Ringer and Toll choices, the ending choice, and who sits in the empty chair (S28). Each is recorded in world state and paid off later. |
| **Average of rows 1–6** | **8.33** | |

## Scores: draft-T

| Row | Score | Reason |
|---|---|---|
| 1. Fun | 8.5 | Same games, gags and set pieces as M. A few quips are cut (S4 Isolde "You're cleverer than they said. I hate that.", S2 Cobb "We're square after this"), but the structure is untouched. |
| 2. Proper D&D things to do | 8.5 | Same dungeons, fights and rules as M. Stat blocks are named by id in the fight text, which slows lookup. Examples: "sb_hushman_warden" (S15), "sb_ironhorn_lance" (S19a), "sb_keeper_at_ysh" (S22, S25, S26). |
| 3. Room for improv | 8.0 | S1 Scene 3 cuts the full kits for Sela, Venn, Brannagh, Aurelie, the Harper and the clerk to one line each. Sample lines are trimmed in S2 (the Cantor goes from 3 lines to 1), S3 (Eld), S4, S22, S23 and S24. It fixes M's broken Ila line and adds a link to "They promise to find Ila's mother". |
| 4. Ways to grow | 8.0 | Same growth systems as M, but growth tracking is written as codes: "dnd_heirloom" (S3, S6, S7, S10, S13, S24, wiki), "Mark dnd_bastion Open" (S10), "Mark dnd_bastion Grown" (S22). |
| 5. Can it change completely | 8.5 | Same branches as M. Branch records are raw variable assignments a DM has to translate: "duel=failed ... set t_vaer=court" (S9), "mark a2_lysse=taken" (S5), "a1_cobb=mercy/grudge" (S7), "(a1_promise = kept)" (S3). |
| 6. Pacing | 7.0 | Same timing tools and the same bloat as M. It is cleaner where M stumbles (the S10 readAloud duplicate is fixed), but codes throughout the prep text slow reading by about as much. |
| 7. Emotional impact | 8.5 | Same big beats. Some cuts weaken them: Ansel's "I'm so sorry" becomes "I thought that was enough" (S22), Maudrin's "Please, sit..." and "I'd like you to go home..." are cut (S23), and Pim's "Not owed. Ask anyway." is cut (S22). |
| 8. Callbacks and tie-ins | 9.0 | The callback web is intact. The Memory Shore stone survives in the S1 play even though the guide's version is cut. |
| 9. Choices that matter | 9.0 | Same choices and payoffs as M. |
| **Average of rows 1–6** | **8.08** | |

## Strongest points

**Both drafts (shared content):**
- **Reactivity at campaign scale.** Every NPC thread ends with its own S28 play gated on what happened, for example "Cobb Stillwell's mother", "Ansel's shelf" and "Tessa's sleeve".
- **Pacing tooling better than most published adventures.** Each session has a timed table, a "Core tonight" list, a break point, and running-long and running-short fixes.
- **Ila Harrow as the spine.** The S1 promise runs through to S28's ledger and tiller.
- **Ally muster.** S22 "Who comes" turns every earlier kindness into one face, one line and one job.

**draft-M:**
- Fullest NPC voice kits and sample lines in every session.
- Zero a1_/a2_/t_/dnd_/sb_ ids: state records are in plain English ("Mark the Ringers' Heirlooms Quiet", "Maudrin Vesk at the Seventh Bell stat block").

**draft-T:**
- None of M's four editing errors.
- S1 gains Sela's strongroom and storm-drain pointer, and links the Ila mother line to its play.

## Three biggest strengths and weaknesses

**draft-M**

Strengths:
1. The richest NPC kits (S1 Scene 3; S22 Ansel; S23 Maudrin).
2. Plain-language records throughout.
3. The shared reactivity and emotional payoffs.

Weaknesses:
1. Four editing errors left in S1 and S10 (listed below).
2. The shared leaked references: H-codes, 33 × "(9.2 Situations and Responses, no. N)", 30 raw state ids, "Revision 6 canon".
3. Bloat: 13 to 53 plays per session, guide SAY boxes duplicated in the plays, run-on prep checklists.

**draft-T**

Strengths:
1. Cleaned-up prose where M was broken.
2. Slightly leaner (2.8 MB vs 2.9 MB).
3. The same reactivity and payoffs.

Weaknesses:
1. About 100 internal codes in DM-facing text: 77 ids and 23 v5/v6 references, on top of the shared leaks.
2. NPC kits and emotional lines cut in S1, S2, S3, S4, S22, S23 and S24.
3. The same shared leaks and bloat as M.

## Concrete defects

### draft-M only
1. **S1, 01-session-1.md, "They ask Ila about her father" (line 321).** Orphaned fragment: "...smells of tar and him. Just do it.' If anyone tells her...". The "Don't promise" setup is missing and there is a stray closing quote.
2. **S1, "They accept Mother Sallow's three-day bargain" (line 351).** The payment is stated twice: "The three days are unpaid; finding the eastern-marsh ferry pays 15 gp... She won't pay for the three days... 15 gp in mixed coin, everything in her tea tin."
3. **S1, "They visit the Mere Memory Shore" (line 381).** Pearl-diving is described twice: "Pearl-diving: Old Wenna rents them a skiff..." and then "Pearl-diving from Old Wenna's skiff (2 sp)...".
4. **S10, 10-session-10.md, "They came first" readAloud (line 623).** Boxed text repeats "Men in grey, with a lady's seal. They had my letter."

### draft-T only (leaked internal codes and revision tags)
5. **S1, "They defend Ila's house during the night raid".** The why reads "v5 ends Session 1 with a Hushmen raid".
6. **S3.** "(a1_promise = kept)", "(sb_hushman)", "dnd_heirloom" ×2.
7. **S5.** "(optional v6 reveal)" in the checklist, "(a1_keep=court)", "mark a2_lysse=taken", "(sb_hushman)".
8. **S6.** "(v6 generosity rule)", "(a2_harrow=party)", "(a1_keep=ila)", "dnd_heirloom" ×2.
9. **S7.** "verse=sung" ×2, "(a1_families=sheltered)", "(a1_line)", "(a1_cobb)", "a1_cobb=mercy/grudge".
10. **S8 and S9.** S8: "(a2_masque=lost/won)". S9: "(a2_kells=defended)", "duel=failed ... set t_vaer=court", "Set dnd_marr".
11. **S10 and S11.** S10: "house rule kept from v5", "Mark dnd_bastion Open", "(v6 generosity rule)". S11: "set a1_cobb to mercy/dead", "If a1_cobb is mercy or grudge".
12. **S13 to S16b.** "set t_hieme" (S13); "dnd_marr", "If a2_gaunt is shamed", "(sb_hushman_warden)" (S15); "A v6 clue" (S16a); "set t_mirel" (S16b).
13. **Stat-block ids in place of names, S19a to S28:**
    - sb_ironhorn_lance ×2 (S19a), sb_hushman_line (S19b), sb_hushman_sergeant (S20)
    - sb_keeper_at_ysh (S22, S25, S26), "(see a1_line)" and "dnd_bastion Grown" (S22)
    - sb_maudrin_keeper, sb_haldric_commander, sb_tristan_acting (S24)
    - sb_last_fear (S27)
    - "(a1_cord party)" (S25, S28), sb_ironhorn_champion (S28)
14. **statblocks.md.** "v5's ghoul paralysis", "(v5 ruling)" ×4, "(v5, Session 26)", "(v5, Session 15)", "kessa=eased", "t_vaer, t_ossa, t_calla, t_hieme, t_thrane, t_mirel set to bell", "(dnd_marr)".
15. **wiki-pages.md.** "Where this page and v5 disagree", "v5's Inspiration", "house rule kept from v5", a1_cord / a1_line / a1_cobb / a1_crossing / a1_keep ×2, "eld=gone", "(a2_kells)", dnd_marr / dnd_defenders / dnd_bastion / dnd_heirloom, and the t_* list.
16. **anytime-plays.md and world-state.md.**
    - anytime-plays.md: "v5's side quests (11.6)", "In v6" ×3, "(v5 allows diving magic)", "dnd_bastion".
    - world-state.md: "sb_hushman_warden", "sb_tristan_acting".

### Both drafts
17. **H-codes in titles and text.**
    - Titles: "(H-19)" in the 00-INDEX entry (line 16) and the 12-session-12.md title.
    - "(H-02)" and "H-03 makes the quota a problem" (S1).
    - "(H-20)" (S16a lines 306 and 308; S17a lines 371 and 385).
    - "H-22" (S16b lines 312 and 402).
    - "(H-21)" (S22, "They tell Kessa the Key can't cure him").
18. **Outline section references.**
    - "(9.2 Situations and Responses, no. N)" 33 times: anytime-plays, endings, S4, S5, S6, S8.
    - "(7.x)": S16b, S24 ×2, S26, statblocks.
    - "The Canon Sheet (3.3)" and "1.4 Session Zero Script" (S1).
    - "Mere Memory table (Part 11.4)" (S2).
    - "2.7 The Toll" and "2.11 The Ring Table" (S2, S3).
    - "Revision 6 canon" (wiki-pages line 5), "(v6 canon)" and "2024 RULES NOTES (v6)" (wiki-pages).
19. **Raw state ids in DM text (30 in total).**
    - "court_eye = recorded" (S2 line 707).
    - clock_court, clock_glass ("(clock_glass)", S10), clock_landing, clock_ferry, clock_dawn, clock_church and clock_stilled.
    - stilled_trust, maudrin_favor, kessa_oath and hush_side.
    - "quill is Suspicious" (S1).
    - "They refuse the courtesy memory reads quill" (S1 line 415, garbled).
    - "Check ila:" (S2 and S3 prep briefs).
    - "set aurelie, stormborn and writ from those plays" and "have the any-l3 rulings plays open" (S1 prep).
20. **Other tooling residue.**
    - "removes one Warden and two Hushmen from enc-s23 (any version)" (S22 "Rushe's arrest list", line 1050).
    - "origin: playbook" on every play.
21. **S28, 32-session-28.md, line 218.** "[the Epilogue round](#epilogue-round-session-30), just above this guide". No such section or anchor exists in the file.
22. **S28 "First, which ending was it?"** The triage lists five endings but leaves out the Dreamer's Sleep and the Far Shore, which have their own S28 plays (lines 754 to 776).
23. **S28 plays.**
    - "Kessa's last storm" always records Kessa → Dead, though the play lets him live.
    - "The wall still stands" has a garbled Only-if: "The Stormwall is Holding; the Seam is narrow or Loosened; the Seam is wide".
24. **Stale cross-references.**
    - The S1, S2 and S3 prep checklists say to read "Running this session (new DM guide)" "near the end of this session's plan", but the guide is at the start.
    - S3 line 37 says "The Chancellor's letter (text in the plan above)".
25. **Duplicated or self-referential text.**
    - S3 "They forgive Eld" (lines 392 and 393): the response repeats the readAloud sentence ("Eld cries like a man who has been holding it in for two years...").
    - S10 line 343: "Teo's rose (Teo's rose (Yara's brother's laugh))".
    - S22 line 774: "Corin becomes the Seventh's voice becomes possible".
26. **Meta notes and non sequiturs.**
    - S10 line 478: "Optional: the guide keeps a following Isolde offstage tonight." (a meta note in tells).
    - S1 line 798, the "Motes and Bones" later: "S10 onward: the Mirabar dwarves staff the Chapel-House Smithy if the party remembers Brokk".
    - S1 "They take the Heart to the Quays" later lists S3, S1, S2 out of order.
27. **Formatting.**
    - Prep-brief checklists are run-on, comma-joined capitalised items (S1, S2, S3, S10, S22, S28).
    - The S3 prep Toll text differs from the guide's word-for-word Toll card.
    - Plays are named inline as bare text ("run They promise to find Ila's mother"). T adds one more.
    - S28 Table card has a stray "Kessa (he)".
