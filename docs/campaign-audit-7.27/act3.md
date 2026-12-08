# Act III audit and changes (Sessions 10–15), revision 7.27

Agent: Act III. Worktree campaign-7.27, pack folder campaign/pack. Nothing committed. Scratch builder (not in repo):
%TEMP%\claude\...\scratchpad\act3\ (h.cjs, s10-11.cjs, s12-13.cjs, s14.cjs, s15.cjs, seeds12.cjs, wiki.cjs, build.cjs, guides.cjs).

## BUILD BLOCKER (not mine, not fixed)
`node campaign/tools/build-pack.cjs` currently crashes in lore.cjs:505 (`e.id.match(/^enc-s(\d+)([ab]?)-/)` is null) because
other agents' new encounter ids don't start with `enc-sNN`:
- act-7.27-act2.json: enc-p727-act2-s05-keepers, -s06-champion, -s07-carts, -s08-third-tithe, -s09-belfry-cells, -s09-kells-collectors
- act-7.27-act4.json: enc-p727-act4-s16a-tithe-wagon, -s19a-battle-in-the-rain, -s19b-stretchers, -s20-flash-flood, -s20-depot-alarm, -s21-valley-battle
- act-7.27-dnd.json: enc-p727-s01-reed-grasp, -s05-sentinel, -s15-marr, -s16a-dead-lightning, -s19a-squall, -s20-marr, -s21-squall
Fix: rename to `enc-sNN[ab]-p727-<agent>-…` (what Act III did: enc-s10-p727-act3-sled-chase etc.) and update any references.
With those renamed in memory only (a -r preload hook that also blocks all writes), build-pack exits 0 with **0 warnings**:
plays 954 in 32 sessions, encounters 107, statblocks 41, pages +109, page edits 172. validate-pack: 0 errors, 0 warnings.
build-handouts: OK.

## 1. Findings by session (before 7.27)

- **All of S10–15:** almost no reads of S1–S9 flags; Act III ran the same whatever the party did in Acts I–II. No puzzle,
  no chase, no heist, no trial/social contest, no lair actions, no trap in the whole act. clock_stilled (max 6, emissary at 6)
  had only three +1 sources (ring-hieme, help-stilled, win-back), so the Stilled emissary almost never fired.
- **S10:** strong mood, but Yara's camp was a shop and the walk in had no hazard. The glass-flower (Yara's rose) had no payoff.
  The stolen-letter outcome (S8) changed nothing. s10-rook-riders had no `later`.
- **S11:** Maren's lost second verse (guide line 112) was sung once and never used again. The ribbons (names) were a
  one-roll bonus. No Court presence despite Isolde "following". s11-the-cold-comes-down and s11-isolde-knows had no `rules`;
  s11-haldric-collects had neither `rules` nor `later`; s11-wake-gently promised "counts toward the Stilled's trust" but set nothing.
- **S12:** argue = crack, so the table's only real choice was "listen". No way to *win* an argument. s12-one-evening had no
  rules/later; s12-envoy-at-the-door had no `later`.
- **S13:** the confession was flat listening; diary=read, blanks and verse were never read; the Glass Sexton fight had no
  lair/terrain; s13-leave-him-frozen had no rules.
- **S14:** the climb was three checks; the crown had no fight; no hazard on the descent; bell_vaer/t_vaer, aurelie and
  Yara's rose never mattered.
- **S15:** no consequence of what Imber did to ninety-odd people (no judgement); the noon parley ignored writ, court_eye,
  warrant, tithe_clock, ilam, t_calla, pellmoor; no heist option on the envoy's camp.

## 2. Every change

### New file campaign/pack/act-7.27-act3.json: 53 plays, 4 encounters (ids p727-act3-…)
- S10 (10): s10-singing-pan (Rime Pan hazard/skill challenge), s10-sled-chase (chase), s10-teos-rose (sets act3_rose kept),
  s10-dawn-in-the-glass (bell_vaer rung), s10-raise-the-warm-house (act3_warmhouse begun), s10-aurelie-candle (aurelie ally),
  s10-they-came-first (a2_letter taken; mole hunt), s10-tams-knots (a1_cord party), s10-kells-sends-north (a2_kells defended,
  a2_bet north in text), s10-kells-raided (a2_kells raided).
- S11 (7): s11-second-verse (act3_second_verse learned), s11-roll-of-names (act3_roll kept, clock_stilled +1),
  s11-ringing-stones (puzzle), s11-silence-snare (trap; isolde following), s11-cantors-verse (verse learned/sung),
  s11-cobb-looks-away (a1_cobb mercy), s11-cobb-knows-your-names (a1_cobb grudge).
- S12 (4): s12-disputation (social contest), s12-disputation-won (act3_sermon answered), s12-sermon-deepens (act3_sermon
  drowned, clock_glass +1), s12-verse-at-the-door (act3_second_verse learned).
- S13 (7): s13-chapel-lair (lair actions; sexton frozen), s13-imbers-fork (act3_sermon answered), s13-tell-him-of-the-blanks
  (blanks yes/turned), s13-diary-from-memory (diary read; t_hieme party), s13-warm-house-roof (begun → raised,
  clock_stilled +1), s13-a-laugh-for-imber (sexton frozen), s13-for-lysses-history (a2_lysse hidden).
- S14 (10): s14-crown-fight (lair actions, Ansa Dorrel objective), s14-rimeslide (avalanche hazard), s14-sing-it-whole
  (second verse; clock_stilled +1), s14-vaer-answers (t_vaer bell + bell_hieme rung), s14-teos-laugh (act3_rose kept → opened),
  s14-melt-run (chase; bell_hieme rung), s14-dawn-mission (aurelie ally; Sister Hesta Brin), s14-the-fire-she-lit
  (a2_masque won + isolde following/captured/ally), s14-letter-from-home (a2_masque lost), s14-tidewarden-melt
  (a1_tidewarden sworn + bell_hieme rung; sets a1_tidewarden spent).
- S15 (15, at cap): s15-the-tribunal (trial; sexton freed), s15-verdict-mercy (mercy, stilled_trust yes, clock_stilled +1),
  s15-verdict-penance, s15-verdict-condemned, s15-empty-chair (sexton court → deferred), s15-reading-the-roll (roll kept → read,
  +1), s15-warm-house-thaw (raised, +1), s15-envoys-satchel (heist; act3_orders stolen, act3_alarm), s15-tithe-is-short
  (tithe_clock min 6), s15-papers (writ not none), s15-faces-unknown (court_eye unknown + warrant no), s15-hushman-who-heard
  (Osk Merrow; act3_deserter joined), s15-ilams-name (ilam dead), s15-calla-cart (t_calla bell + bell_calla rung),
  s15-brightwater-passage (pellmoor changed/evacuated).
- Encounters: enc-s10-p727-act3-sled-chase (Rime-Mother + 3 Glass-Wolf, 2,400 XP), enc-s11-p727-act3-snare-line
  (Snarewright + 2 Hushman + 2 Glass-Wolf, 1,050 XP; tactics name Cobb), enc-s14-p727-act3-crown (Rime-Mother + 2 Glass-Wolf,
  2,200 XP), enc-s15-p727-act3-envoy-camp (Sergeant + 3 Hushman + Snarewright + Heart-Hound, 1,900 XP; tactics name Orla
  Gaunt if a2_gaunt shamed, Cobb if grudge). All have a non-lethal exit and 3/5-player scaling.

### New file campaign/pack/flags-7.27-act3.json: 9 flags
act3_second_verse, act3_rose, act3_warmhouse (help says it is not the party's Bastion), act3_roll, act3_sermon,
act3_imber_verdict, act3_orders, act3_deserter, act3_alarm (clock 0–4, thresholds 2 and 4).

### New file campaign/pack/statblocks-7.27-act3.cjs: 2 stat blocks
sb_rime_mother (CR 5, Winter Wolf base; Hunts by Sound, Hates the High Note, Shatter Burst, Rime Breath, Pack Howl, Glass Hide),
sb_hush_snarewright (CR 2, Bandit Captain base; Snare Line, Hush Lantern, Throw Snare, Shutter).

### New file campaign/pack/wiki-7.27-act3.json: 6 pages + 3 page edits
Pages: v727-act3-tribunal, v727-act3-npc-sefa-lorne, v727-act3-npc-osk-merrow, v727-act3-set-pieces (table of the set pieces),
v727-act3-warm-house, v727-act3-treasures. Page edits (appended after "How … React", unless-guarded): sb-e8700e46e11e09a3
(14. YARA THENN: Teo's rose), sb-383b3cb05c2946e1 (THE STILLED: the Roll and the tribunal), sb-bb93b0c927c2b0dc
(11. GLASS SEXTON: "In 7.27").

### campaign/pack/act2-3.json (small exact Edits, S10–S15 records only)
- s10-rook-riders: `later` filled (horn at the Spire; Dawn Order escort, Hesta Brin).
- s11-the-cold-comes-down: `rules` filled (cloak gives Advantage instead of auto-success; Warm House counts as shelter).
- s11-isolde-knows: `rules` filled (what a captured Isolde trades for; Bargain Log).
- s11-haldric-collects: `rules` (Maudrin's seal, DCs) and `later` (opened letter = disputation evidence; Strike) filled.
- s11-wake-gently: `effects` added: clock_stilled +1 (its `later` already promised it).
- s12-one-evening: `rules` (disputation replaces Scenes 1–3 arguing) and `later` (skipped S12/13 beats return in S14) filled.
- s12-envoy-at-the-door: `later` filled (escaped envoy cancels the S15 shell game).
- s13-leave-him-frozen: `rules` filled (promise to come back → Heroic Inspiration, Bargain Log).
- enc-s13-glass-sexton: tactics end with a pointer to the lair-actions play (p727-act3-s13-chapel-lair).

### Guides (each copied first to guide-sN-7.26.md; line counts unchanged: 292/245/250/225/248/264)
28 lines changed, append-only, each adding (play:p727-act3-…) links:
- guide-s10.md lines 14, 77, 94, 114, 120, 170, 215
- guide-s11.md lines 112, 151, 165
- guide-s12.md lines 127, 131
- guide-s13.md lines 72, 93, 130, 134
- guide-s14.md lines 67, 71, 100, 121, 129, 155
- guide-s15.md lines 81, 88, 96, 110, 126, 134

### Notes folder
act3-seeds.md written early and updated at the end (flags, NPCs, items, encounter ids, Act I/II flags read).

## 3. Never-read flags paid off
Existing: verse=sung, blanks=yes/turned, diary=read, sexton=court, aurelie=ally, writ=invited/forged/writ, court_eye=unknown,
warrant=no, tithe_clock (min 6), ilam=dead, t_vaer=bell, t_calla=bell, pellmoor=changed/evacuated. (bell_vaer=rung is also
read now, in S10, but it was already read elsewhere.)
Act I/II seeds read: a1_cord=party, a1_cobb=mercy/grudge, a1_tidewarden=sworn (and sets spent), a2_letter=taken,
a2_kells=defended/raided, a2_bet=north (text), a2_lysse=hidden, a2_masque=won/lost, a2_gaunt=shamed (encounter text).
clock_stilled can now reach 6 by eight new routes, so the Stilled emissary (S15) is a real reward.

## 4. Score view (honest, my scope only; blind scorers should check)
- **Fun:** up. Every session now has one table-moment set piece (Rime Pan, snare line, disputation, chapel lair, crown and
  melt-run, tribunal and heist). Act III was ~7.5; I'd put it at ~8.5–9.
- **Proper D&D things to do:** biggest move. Before: walk, talk, one Sexton fight. Now: hazard skill challenge, chase (×2),
  puzzle, trap, social contest, two lair-action fights, avalanche, heist with alarm clock, trial, two new stat blocks, four
  budgeted encounters, treasures with stories (Teo's rose, dawn-candle, tuning fork, signed confession). ~7 → ~9.
- **Room for improv:** up a little. Every play has tells, a fallback, and choice branches (mole hunt, the masque debt, the
  Tidewarden's oath to spend or keep). ~8.5 → ~9.
- **Ways to grow:** up. Party grows via relationships with dials (Yara's rose, Cobb, Isolde's debt, Osk Merrow, Ansa), the
  Warm House as a built place, Heroic Inspiration tied to honest moments. ~8 → ~9.
- **Can it change completely:** up. Act III now reads 20+ earlier flags; the tribunal has four verdicts, Kell's Crossing
  opens or shuts, the Court arrives first or not, the emissary can fire. ~7.5 → ~8.5–9.
- **Pacing:** roughly level. More optional content per session; all of it is gated or Possible/Wildcard, has a fallback, and
  the guides only link to it from existing lines. Risk: S15 is dense (15 new plays); the DM must pick. ~8.5 → ~8.5–9.

## 5. Left undone / for the lead
- The build blocker above (other agents' encounter ids). I did not touch their files.
- No new pages for Ansa Dorrel, Hesta Brin or Pell Ashby (they live in play text and act3-seeds.md).
- No new briefs edits (the brief rule says no briefs in new files; existing S10–15 briefs were not changed).
- S12 got only 4 new plays; the masque-lost payoff went to S14 because Isolde is offstage in S12.
- a2_masque won and Isolde's S15 parley: S15 is at the 15-play cap, so the debt is paid the night before (S14) instead.
- a1_line, a1_hadrik, a1_families, a2_harrow, a2_belfry, a2_cole are not read in Act III (no natural fit in the north).
