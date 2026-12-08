# Act I audit, revision 7.27 (Sessions 1–3, party level 3)

Scope files: `campaign/pack/act-7.27-act1.json` (new: 41 plays, 3 encounters), `flags-7.27-act1.json` (new: 9 flags), `wiki-7.27-act1.json` (new: 6 pages), `act1.json` (3 small edits), `guide-s1/2/3.md` (27 line-groups), `table-card-s1.md` (3 lines). Frozen copies: `guide-s1-7.26.md`, `guide-s2-7.26.md`, `guide-s3-7.26.md`, `table-card-s1-7.26.md`. Seeds for later acts: `audit-7.27/act1-seeds.md`.

## 1. Audit findings by session

### Session 1: Arrival at Pellmoor
- **Slow first ten minutes.** The session opens on talk (Ila at the dock), so nobody rolls a die or acts until Scene 1's conversation lands. There was no cold open.
- **The only fight had no terrain and no objective.** Quill's patrol was "fight until they retreat"; the lane, net-racks, handcart and slipway were described but did nothing.
- **No social contest.** Quill resolved on single checks (lie DC 16, bribe no roll, gild DC 15). The best social lever in the guide, Quill's lost sister ("He has been Tithed himself and doesn't remember his sister"), was DM-only colour that players could never use.
- **No puzzle or skill challenge** anywhere in S1.
- **Ila was warm but had nothing to give.** Her lines are strong, but nothing she offered could be lost, kept or paid off later besides the Heart itself.
- **Named NPCs went unused.** The names list includes Hushmen Cobb Stillwell, Edric Lusk, Mara Hollin and Ivo Thorley, and none had a scene.
- **Tam's seized memory was a dead end.** The patrol "took his memory of the route", but where it went was never said, though Sela weighs every seizure.
- **Unflagged debt.** `s01-fill-the-quota` says "Three households owe the party" but set no flag.
- **Killing Quill was a dead end.** The guide says the Court sends a Sergeant, but `quill=dead` was never read in S2.

### Session 2: The Mere at Night
- **The crossing was one Survival roll** (DC 12), though it is the session's journey across a drowned town.
- **Ila's best line had no payoff.** "Dad always sang the answer too loud. Everyone laughed." It was the most affecting line in Act I and led nowhere.
- **Hadrik's scene ended without consequence** whether he was persuaded or humiliated.
- **The ferryman's body set no flag.** `s02-take-ferryman-home` says "The Tidewarden will remember this kindness", but nothing recorded it beyond the air pocket.
- **Court states were never read.** `court_eye=recorded/unknown` and `quill=dead` had no S2 effect, so the Court's attention did not change the Quays.
- **Brannagh and the Pilots' Hall were static:** no debt, no favour, no young pilot to care about.

### Session 3: The Ledger and the Choice
- **Eld's warnable child was never named or played.** Eld names "one more child on the list whose family can still be warned", but there was no child, no clock and no scene. (Corwin Lowe was already on the prop list.)
- **Handing the Heart over in S1 locked out S3's biggest choice:** "With the Court: ... Skip Scene 6".
- **No heist or infiltration** anywhere in Act I.
- **Scene 5 was the players talking among themselves.** The Old Shore, whose bell it is, had no voice and no stakes in the room.
- **The release verse promised something nothing delivered:** "Released spirits may return once, willingly, as allies later" had no mechanism.
- **Three suggestions in the guide had no play behind them:** the Dorra Pell farewell (running short), Eld leaving or dying (`eld=gone/dead`), and the forged or invited writ on the road out (`writ=*`).
- **Act I treasure was thin.** It is a pilot-letter and a net-needle, both lovely but with no mechanical weight.

## 2. Every change

### New plays: `campaign/pack/act-7.27-act1.json` (41)

**S1 (13)**
| Play | What it adds |
|---|---|
| p727-act1-s01-man-overboard | Cold-open skill challenge |
| p727-act1-s01-tams-line | Ila's third line of the hymn |
| p727-act1-s01-the-knot-cord | Named object |
| p727-act1-s01-promise-ring | Promise |
| p727-act1-s01-promise-mother | Promise, paid off at S9 Kell's Crossing |
| p727-act1-s01-cobbs-box | Fight objective |
| p727-act1-s01-cobb-in-the-mere | Mercy |
| p727-act1-s01-cobb-shamed | Grudge |
| p727-act1-s01-kill-cobb | Consequence |
| p727-act1-s01-quota-hearing | Social contest |
| p727-act1-s01-motes-and-bones | Dice game, Tam witness |
| p727-act1-s01-name-the-households | Betrayal option |
| p727-act1-s01-sela-blue-wax | Heist hook |

**S2 (13)**
| Play | What it adds |
|---|---|
| p727-act1-s02-read-the-cord | Puzzle |
| p727-act1-s02-crossing-the-drowned-town | Skill challenge |
| p727-act1-s02-pim-pilots | Pim pilots them |
| p727-act1-s02-sing-tams-line | Tam's line at the Night Song |
| p727-act1-s02-hadrik-sings | Hadrik persuaded |
| p727-act1-s02-hadrik-shamed | Hadrik shamed |
| p727-act1-s02-quill-inquest | Fallout if Quill died |
| p727-act1-s02-faces-on-the-board | Wanted sketches |
| p727-act1-s02-case-the-landing-house | Heist prep |
| p727-act1-s02-cobbs-grudge | Cobb payoff (grudge) |
| p727-act1-s02-cobbs-warning | Cobb payoff (mercy) |
| p727-act1-s02-cobbs-name | Cobb payoff (death) |
| p727-act1-s02-call-in-the-crossing | Spend the Hall's debt |

**S3 (15)**
| Play | What it adds |
|---|---|
| p727-act1-s03-warn-the-lowes | Chase |
| p727-act1-s03-the-empty-chapel | Memorial with no friar |
| p727-act1-s03-landing-house-heist | Heist |
| p727-act1-s03-heart-from-the-strongroom | Reopens the Heart choice |
| p727-act1-s03-knowing-to-ila | Give Ila the knowing |
| p727-act1-s03-knowing-to-the-mere | Return the knowing to Tam |
| p727-act1-s03-shore-moot | Social contest |
| p727-act1-s03-tidewarden-oath | The Tidewarden's oath |
| p727-act1-s03-tie-the-cord | Tie the cord to Ossa |
| p727-act1-s03-tams-line-at-the-bell | Tam's line at the ringing |
| p727-act1-s03-promise-kept | Promise payoff (kept) |
| p727-act1-s03-promise-broken | Promise payoff (broken) |
| p727-act1-s03-ondras-gift | Ondra's Pearl, uncommon item |
| p727-act1-s03-farewell-supper | Downtime |
| p727-act1-s03-leaving-pellmoor | Checkpoint |

### New encounters (same file)
All are written for four level-3 characters on the 2024 budget, use only the existing `sb_hushman` and `sb_hushman_sergeant` stat blocks, and give every fight a non-lethal exit (nobody follows onto the water; downed characters are taken, not killed).
- `enc-s02-p727-act1-cordon`: Sergeant Mara Hollin and 3 Hushmen, 750 XP, between Low and Moderate (950 XP if the runner brings 2 more). Has a runner.
- `enc-s03-p727-act1-lowe-house`: Sergeant Ambrose Odgers and 2 Hushmen, 650 XP, Low. Stilt-house plank walks; the objective is the boat.
- `enc-s03-p727-act1-landing-house`: Ivo Thorley, 3 Hushmen and a Sergeant arriving in round 3, 850 XP, just under Moderate. 5-foot corridor, silence-stone room, the drain as the back door.

### New flags: `flags-7.27-act1.json` (9)
`a1_cord`, `a1_line`, `a1_promise`, `a1_crossing`, `a1_cobb`, `a1_hadrik`, `a1_families`, `a1_tidewarden`, `a1_keep`. Options and payoffs are in act1-seeds.md. The `a1_promise` option `home` was dropped: it would have overwritten `ring` before S3's Scene 6, and the existing `ila` flag already tracks whether she is brought home.

### New wiki pages: `wiki-7.27-act1.json` (6)
All are DM only and Confirmed, applied through lore.cjs.

| Page | Id | Kind |
|---|---|---|
| TAM'S KNOT-CORD | v727-act1-knot-cord | Lore |
| TAM'S LINE: THE HYMN'S THIRD LINE | v727-act1-tams-line | Lore |
| COBB STILLWELL, HUSHMAN | v727-act1-npc-cobb-stillwell | NPC, with "First look" and "Things to say" |
| PIM ROWE, THE YOUNGEST PILOT | v727-act1-npc-pim-rowe | NPC, same sections |
| THE LANDING HOUSE STRONGROOM | v727-act1-strongroom | Location |
| ONDRA'S PEARL | v727-act1-ondras-pearl | Lore |

### `act1.json` (Edit tool, 3 edits)
- `s01-fill-the-quota`: added effect `a1_families=sheltered`.
- `s02-take-ferryman-home`: added effect `a1_tidewarden=owed`.
- `enc-s01-quill-patrol` tactics: appended terrain (10-foot lane, net-racks, handcart shove, slipway) and the objective (Cobb's box, linking p727-act1-s01-cobbs-box).

### Guides
Line counts are unchanged: S1 243, S2 282, S3 286, and the S1 card 22. Each change appends to an existing line.

**guide-s1.md, 9 lines**
| Line | Addition |
|---|---|
| 40 | Cold open (Pim Rowe) |
| 57 | Promise to find Nessa; palm-promise; knot-cord |
| 87 | Tam's third line |
| 113 | Sela and the blue wax |
| 150 | Quota hearing; naming the households |
| 186 | Patrol terrain and objective |
| 192 | Cobb's three fates |
| 214 | Motes and Bones (running short) |
| 235 | Recording reminder |

**guide-s2.md, 8 lines**
| Line | Addition |
|---|---|
| 11 | What S1 left behind: inquest, sketches, Cobb |
| 60 | Tam's line |
| 81 | Hadrik persuaded or shamed |
| 104 | Pim; calling in the crossing |
| 105 | Reading the cord |
| 109 | Crossing skill challenge |
| 250 | Casing the Landing House |
| 272 | Tidewarden note |

**guide-s3.md, 10 lines**
| Line | Addition |
|---|---|
| 92 | Lowe chase |
| 138 | Heist; knowing to Ila or to the Mere |
| 144 | Shore Moot; promise broken |
| 161 | Heart from the strongroom |
| 175 | Tidewarden oath; tie the cord; promise kept |
| 197 | Tam's line at the bell |
| 198 | Ondra's Pearl |
| 205 | Empty chapel |
| 212 | Checkpoint |
| 252 | Farewell supper |

**table-card-s1.md, 3 lines**
| Line | Addition |
|---|---|
| 16 | Tam's line |
| 18 | Patrol terrain and objective |
| 20 | Cold open in the timeline |

**Session edit totals** (if one line counts as one edit): S1 35 + 12 = 47, S2 42 + 8 = 50, S3 43 + 10 = 53, all under 80. All 41 new plays are linked from a guide.

## 3. Never-read flags now paid off in S1–S3
These options were read by no play in the 7.26 pack. Other 7.27 scopes now read some of them in later acts; these are the Act I payoffs.

| Flag option | Read by |
|---|---|
| `quill=dead` | p727-act1-s02-quill-inquest |
| `court_eye=recorded` | p727-act1-s02-faces-on-the-board |
| `court_eye=unknown` | p727-act1-s02-case-the-landing-house |
| `eld=gone` | p727-act1-s03-warn-the-lowes, p727-act1-s03-the-empty-chapel |
| `eld=dead` | p727-act1-s03-the-empty-chapel |
| `verse=sung` | p727-act1-s03-ondras-gift |
| `writ=invited`, `writ=forged`, `writ=writ` | p727-act1-s03-leaving-pellmoor |
| `pellmoor=whole` | p727-act1-s03-farewell-supper |

Also, existing flavour text that promised something now has a flag behind it: "three households owe the party" (`a1_families`) and "the Tidewarden will remember this kindness" (`a1_tidewarden`).

## 4. How this scope moves the six scores
These are my own estimates for S1–S3 only. Per the standing rule, the table should also get a couple of blind scores from independent scorers before anyone relies on these numbers.

| Score | Before | After | Why |
|---|---|---|---|
| Fun | 7.5 | 9 | A rescue in minute one; Cobb's three fates; a dice game; a heist; a chase; a supper. |
| Proper D&D things to do | 7 | 9 | Every session now has a skill challenge (rescue, crossing, Lowe chase), a social contest (quota hearing, Shore Moot, Hollin's inquest as a soft one), a puzzle (the knot-cord), an infiltration (heist), a fight with terrain and an objective, and real treasure (Ondra's Pearl). |
| Room for improv | 8 | 9 | Every play has a fallback. The contests reward in-character speech without rolls. Cobb, Pim, Lusk and Hollin have voices and lines. |
| Ways to grow | 7 | 8.5 | Act I grows the party in relationships, favours and one uncommon item, not levels: the Hall's crossing, the Tidewarden's oath, Old Shore favours, Hadrik, Cobb. Honest limit: no new class-feature moments or level-up beats; that is outside a level-3 act's scope. |
| Can it change completely | 7.5 | 9 | Handing over the Heart no longer closes S3 (strongroom retrieval). Killing Quill or Cobb, informing on the households, and winning or losing the Moot each change the next session. Nine new flags carry into later acts. |
| Pacing | 7.5 | 8.5 | The cold open front-loads action, and S2's single roll became a journey. Honest risk: S1 is already 3:30 and gains a 10–15 minute cold open plus optional scenes. The S1 card timeline absorbs the cold open into "arrivals", but a slow table should skip Motes and Bones and the quota hearing. |

## 5. Left undone or open
- **Build: passes.** For a while, other scopes' encounter ids (`enc-p727-act2-*`, `enc-p727-act4-*`, `enc-p727-s01-*`) crashed lore.cjs line 505. Once their owners fixed them, the final run showed: validate 0 errors, 0 warnings; build-handouts and build-pack with no warn lines (956 plays, 107 encounters). My encounter ids follow `enc-sNN-p727-act1-*`.
- **Not changed:** table cards for S2 and S3, anytime-early.json, the brief checklists in act1.json (adding my encounters to briefs would warn, since they live in another file), and stat blocks (none needed).
- **Not done:** blind re-scoring by independent scorers.
- **Mara Hollin's rank.** She is "Hushman Mara Hollin" in the S1 names list and a Sergeant in my S2 inquest. Read her as promoted for the inquest, or change the names list if that matters.
