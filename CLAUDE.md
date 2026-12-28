# Shadow Mandate (codename: multisyndicate) — Working Rules

Drop-in/drop-out covert-ops game. Sibling of Fireline Command
(`~/GIT/firepower` — the fork source, never modified from here).

**Status: M0–M6 and M8 complete; M7 done but for the deploy, and PLAYABLE in a browser.
`npm test` = 1345 green, era `sm-era-14`** (2026-12-28), plus four browser gates (`smoke`, `ui`,
`mobile`, `gallery`). The battery lane runs through GIT (`batch/README.md`). **What is next, and what a
public server still needs: `specs/10`, section 12.** The battery for era 12 (`0006-pacing`)
was withdrawn on 2026-12-28 (D90): the same instrument was run here instead, five runs of 300 (HS-1, S14).

**Built 2026-12-27 (D84, D85), client only, no era:** signage (`signage.js`, `loudness.js`), sound CF-5
(`sound*.js`, 80 synthesised sounds, silent until a gesture; nobody has listened to it) and the interface
tidy-up CF-8 (`zoom.js`, `toasts.js`, `keys.js`, `panes.js`, `tools/layout.mjs`). Rules that came with them:
- **Nothing unseen is heard.** A new cue goes through `soundcues.js` and must pass
  `test/sound_fog.test.js` (hidden rival = no rival; person = AI). Playwright's
  `evaluate()` counts as a user gesture, so a probe cannot prove the gesture rule.
- **A new pane or control must be known to `tools/layout.mjs`**, or the `mobile` gate
  (four screens, `SCREEN=<name>` for one) cannot see it. Measure the layout in
  Norwegian too. The stylesheet cannot override a `--type-*` token: `main.js` writes
  those on the root element.
- **A roof sign may hide no street** (`hidesStreet`, all four views). A place on a
  district border shows two districts: measure a district well inside it
  (`INSIDE=8 ONLY=colour node debugging/dbg_feel.mjs`).
- **A view holds at most about 3% strong colour, a district 1–1.5% on average** (D85/Q142):
  `loudness.js` takes out whole signs and fills quiet houses. After a change to signs measure again;
  `LOUDEST=20 node debugging/dbg_feel.mjs` counts the loudest views. Thin lines: `dbg_tubes.mjs`.
- **Sound is on for a first visit** (D85/Q136), said on the splash; the city fades in.
- The look set in `debugging/look/` was pinned again after each of these (D83, D84, D85).
- Probes: `node debugging/dbg_sound.mjs` (offline levels of every sound),
  `node debugging/dbg_layout.mjs` (overlaps and tap sizes).

**Omission audit of 2026-12-27**: the list is in `dev-log.md`, the slices in `specs/10`, section 12, the
questions Q143–Q148.

**Built 2026-12-27, later the same day (D86, D87), no era:** SV-3, the server before
strangers play (`server/clock.js`, `ground.js`, `homeward.js`, `line.js`, `lock.js`,
`settings.js`; tests `money`, `before_he_lands`, `silent_line`, `line`, `kept_a_week`,
`clock`, `one_server`, `hostile`), and CF-9, keyboard-only play and client leftovers
(`client/js/keymark.js`, `places.js`; `render.js` is gone; test `keyboard`;
`node debugging/dbg_keyboard.mjs`). Rules that came with them:
- **Money moves only in `World.play`**: one order at a time with the bank of that
  moment, debited at once; admission attaches no bank.
- **Durations use `steady`, dates use `calendar`** (`server/clock.js`). The world's
  date never goes back; a jump ahead is believed only after it has held.
- **What a player is told before landing comes from `server/ground.js`** (the city's
  plan only). The number of connected people is published nowhere, so tests that need
  it ask the operating system.
- A second server on one ledger refuses to start (lock file): a deploy stops the old
  server first. A save, key or ledger that cannot be read stops the server.
- **Every key goes in `client/js/keys.js`.** No text under 11px, no state by colour
  alone, places never as cell numbers. A rebuilt list gives the focus back
  (`heldFocus`). A tool that cuts the connection uses `wireOf`.

**Built 2026-12-28 (D88), no era:** OP-1a, ready to deploy (`server/copies.js`,
`restore.js`, `paths.js`, `requests.js`, `preflight.js`, `tools/deploy/`; tests of the
same names). `npm run preflight` checks the settings, `npm run restore` lists or puts
back a daily copy, `npm run deploy` is a dry run without `--go`. Rules:
- **Ledger and world are copied and restored together**, never one alone; the key is
  in no copy.
- File locations come only from `server/paths.js`. A test that starts a server
  indirectly ends it with `endsBefore`.
- Host values live in the gitignored `tools/deploy/deploy.env`; the remote is public.

**Built 2026-12-28, no era:** CF-10, client polish (`client/js/keyhints.js`; tests in
`keyboard`, `controls`, `art_pipeline`). Rules:
- A key is printed on a button only where the measured layout has room.
- **Distances are walking times at the present stance, never cells.** A speed changed in
  `data/agents.json` also changes `tokens.walk.steps` and `laden`; a test holds them together.
- Whatever stands over the picture goes in `overPicture()` in `main.js`, so the
  objective arrow keeps clear of it.

**Remaining in M7**: the VM deploy (7e) and native GPU perf (7f) — both need the owner's hardware.
**M8 — opposition and site security — done** (alarms, cameras, beams, junctions, credentials, secured
facilities, contested contracts, raids, Defend); the contract balance verdict (D42/D43) waits for the baseline.
**Playtests 4–12 (2026-08-22/24, D54–D64)** turned the client into a game:
45°/45° dimetric camera, HQ auto-landing (`hqLandingFor`), the session
economy end to end (bank 200, debits keyed on command TYPE at the socket
layer, throwaway `LEDGER_PATH` for every gate — `reports/ledger.json` holds
REAL progression), 4-lane streets with the four walking positions, mission
banner, title diorama, server-predicted drop landings. **Built 2026-08-24/26
(post-playtest-12, all on `dev_night`):**
- **DN-1 day-night** (D63a): 30-min compressed cycle, watchers see at 70%
  after dark (the ruled "night sneak 30%") through the single `sightPctAt`;
  client eases night↔day lighting; DAY/NIGHT HUD chip.
- **AR-1/AR-2 mission areas** (S17, D63c/D64): derived 24x16 compounds with
  guards, flank takedowns, terminals, PvP dumping; extraction carries the
  asset OUT, surveillance holds unseen at the vantage; the AI plays them
  with player commands (stage → cross-when-clear → cool off outside); the
  client renders the compound (area3d.js) with BEGIN/LEAVE/TAKEDOWN/HACK.
  The 8f credential gate moved to the ASSET; detection decay has ONE home
  (`decayDetection`). Live probe: `debugging/dbg_area_look.mjs`.
- **CL-1 city life**: engine civilians (8/district, flee trouble, never
  watchers — guard-enforced) + client hover-car theatre on transit lanes.
  Probe: `debugging/dbg_street_life.mjs`.
- **WD-1 waiting for dark** (S09/Q45): free at the safehouse, 10 at the new
  cubby holes (building kind 3, own rng stream, layout undisturbed);
  `waitForDark` is a dialogue effect, the reducer pops agents out at
  nightfall, early exit cancels.
**Built 2026-08-27 (D65)**: era `sm-era-1` (version finally HASHED — never
was); AI buys credentials from cache and waits for dark (AI-1 — the dead-
since-D51 8f scorer gate found and fixed); waiting polish (shelter survives
lockdown, nightfall countdown); BEGIN discoverable (intro + banner hints);
the cyberpunk splash (SP-1) and district neon/pipes (DC-2), all token-
driven; the wire's own fog fixed (agent-only events resolved to their firm —
four event types were mapped, tested and silently dropped). Era-1 batteries
QUEUED for the batch PC (pacing 300, patrol 3/4).
**Playtest 13 (2026-08-28), all eight findings built** on `dev_night`, suite
513 green:
- **PT13-A** camera: right-drag pan, quarter-turn rotation (four azimuths, all
  odd multiples of 45° so every view stays two-facade), and the **rAF frame
  loop** — the "jerky, lag skip" was drawing once per 10Hz snapshot. Every
  per-frame slew became dt-based (`slewAlpha`); movers ease via `smoothTo` and
  SNAP past 4 cells so compound entry does not slide across the void.
- **PT13-B** figures 1.03 → 1.455 tall, ratio 1.78 → 3.18 (the splayed arms, not
  the coat, were what read as stocky). The gallery had been reviewing art at
  PITCH 52 since playtest 4 and cropping half the cast; both fixed.
- **PT13-C/D** cover shops are standing landmarks (hollow rings on the radar,
  not dots); alerted patrols pulse and scale; a captured Firm with nobody left
  gets a centre overlay offering PAY BAIL and the D51 fold — both shipped
  months ago and never mentioned on screen. `bailQuote` gives the quoted and
  charged price one home.
- **PT13-E** four interior templates derived from site type (warehouse, office,
  industrial, transit) + the compound camera follows at street zoom, which IS
  the ruled 8x (the old fit put 28 cells across a 3.5-cell frame). Three ring
  defects found by the M5 gate going red: waypoints in walls park guards
  forever, naive snapping recreated 8a on the objective, and the AI staged for
  a crossing the office plan does not need.
- **PT13-F** smoking works stacks and residential parks; both were invisible
  when first written (2px plumes; lawns buried under the terrain's own relief).
- **PT13-G** display type for menus, plain monospace ink for dialogue, all
  token-driven.

**Ruled and built 2026-08-28 (era `sm-era-2`)**:
- **Q50** — safehouses 1 → **8 per district** and `hqLandingFor` confined to the
  requested district. 62% of drops used to land in a district the player did not
  choose; it is 0% now, exact rather than statistical (no radius got below ~4%).
  At the old density, 51% of drops with four rivals deployed got no building at
  all. **Worldgen change: era bumped, fixtures re-pinned, era-1 baselines void —
  at zero cost, because those batteries had not run.**
- **Q48** — the **mid-sortie redrop** (`CMD_REDROP`), so
  `bail.redropReputationHit` finally reads to something. Folding EXTRACTS and
  banks the cache; redropping keeps you earning with the cache at risk and costs
  standing. The AI got it in the same slice.
- **Q49** — owner is playtesting; nothing changed.
- **CI-1..CI-4 City Info** — eleven tabs (board / log / kit / firm / sortie /
  history / city / places / districts / firms / legend) on the splash and in the
  field, BOARD default. **KIT closed a real gap**: `credentialTier` was not in
  the view at all, so a badge bought from the vendor was invisible while the 8f
  rule gated extraction and acquisition behind it. HISTORY is the only panel
  needing persisted state (`sorties`, `bankedTotal`, `completedByKind`,
  normalised on read so no file migrates). Rank is "yours, not theirs". Rival intel is
  **earned or bought only** and the human/AI split is **never disclosed** (not
  sent at all). No new hashed state: the persistent half is `knownRivalHqs`, the
  session half derives from the journal. The **legend is derived from
  `tokens.marks`** — coverage asserted, exclusions must state a reason, so a new
  mark cannot go undocumented. Panes are shown/hidden, NEVER rebuilt: the
  board's buttons are the playtest-5 defect's original victim.

**The era-2 batteries RAN** (2026-08-30, n=300, `batch/responses/`). Verdicts in
**Q52**, and the headline is that **D42 was right**: extraction went from 1.43x
over-chosen (era 0, no opposition) to **1.03x — dead neutral** — with its reward
never touched. The opposition did it, exactly as ruled. Also: patrol density 3
vs 4 is **inside noise at n=300** (the n=24 "3 is gentlest" reading is retired;
4 stays), progression READ as slow (median 6 deploys to tier 3 vs 3-4) — **also
a misdiagnosis: that metric counted every Firm's deployments. Corrected at n=300
it reads 2.0 — BELOW the band. Progression was never slow** (D71/D72). And **courier read as "dominated" (0.17x), a
MISDIAGNOSIS too**, see D69. Acquisition's tiny share is tier gating working, not a
defect.

**Ruled and built 2026-08-30 (era `sm-era-3`, Q52 → D69)**: **courier 69 → 110**,
completing D53 rather than revisiting it — D53 priced a common **0.115 per
WORK-tick** and courier has none, so it was never priced at all, while
`scoreContract` charged it two full legs (two-site types walk 62-63 cells against
29-31). It ranked LAST on every board; the battery reported that as a preference
problem. The 110 is derived from its second leg at D53's own rate. Nothing cut,
**D42 untouched**. **`completedThisTier` now persists** — partial tier progress
was discarded on extraction, penalising the core loop, and **no world-day battery
can see it** because a world-day never extracts, so the pre-fix player figure
was worse than anything printed. (The printed VALUE, 6 deploys, was separately
wrong — see D71.) `unlockCompletions` deliberately unchanged
until a clean era-3 reading. **D11's 40-60 min sortie target retired.**

**The era-3 battery is IN** (`0004-pacing`, n=300, `eraMatch` and `ticks`
both clean) and ruled → **D70**. **One reward moved and the mix problem largely
dissolved**: courier **0.17x → 0.59x**, and where era 2 flagged three types
over-chosen (surveillance 1.62x, sabotage 2.35x, defend 2.03x), **era 3 flags
none**. Courier's accepts came mostly out of defend — contract choice is a
RANKING, so one viable option redistributes the whole board. **Tier-3 pace is
unchanged at 6.0, and the reason matters more than the number**: the world-day
harness uses NO ledger and `extractHq` never cleared `completedThisTier`, so the
battery was always modelling the no-leak world. D69(b) could not move this
measurement — it moved REALITY up to meet it. 6.0 is now a trustworthy failure
against the 3-4 target (reach 56% → 64%), so `unlockCompletions` is finally
decidable on honest data. Also D70: **tier progress is now VISIBLE** (FIRM tab,
both numbers from the engine — the client must never restate the unlock gate);
the **sortie band accepted as measured** (13.9–27.8 vs 15–20, overlaps);
**acceptance criterion 10 split** into 10a sortie (PASS) / 10b tier pace (FAIL);
**Q53 deferred** to the opposition retune.

**The corrected tier-3 measurement** (`0005-pacing`, n=300 → **D72**): the
long-held "6.0 deploys vs 3-4, FAIL" was an instrument defect — `deploysToTier3`
counted every Firm's deployments against a PER-FIRM band. Corrected: **2.0, LOW
not HIGH — progression was never slow.** 0004 and 0005 differ in **zero cells
across 46 shared columns**, and the 6.0/2.0 ratio is exactly 3.0, the AI Firm
count. Time to tier 3 is **47 min AI / 94-188 human, 64% arriving**. **The same
scope error appeared twice** — the second time in D71(a)'s own reasoning, which
compared a world-wide 1.19 completions/deployment against D11's per-FIRM 2-3
intent; the reaching Firm does **2.5, inside intent**. Rule: in a multi-agent
battery every quantity is per-world or per-agent, and the two are comparable
only after an explicit conversion — **state the scope of both sides before
concluding**.

**The 36% that never reach tier 3 — DIAGNOSED WRONG, then corrected**
(D73 → **D74**, era **`sm-era-4`**). Those worlds are not slow, they are locked
down. An event census showed **`beamTripped` 1687 vs 0** and I called it the
cause; the owner approved the fix; the fix worked (**1687 → 36**) and **changed
nothing else** — same completions, `alarmEscalated` still 144, spiral untouched.
`raiseAlarm` is idempotent while an alarm is live and `setStage` emits only on a
stage CHANGE, so the repeat trips were never causal. **A census ranks events by
MAGNITUDE, not causation**, and the biggest ratio is the most tempting thing to
call a cause. The beam change is kept because it is right on its own terms — the
code always said "crossed" — **not because it solved anything**, and the era note
says so. Real drivers by alarm REASON: `sustained` **144 vs 18**, `burned`
**97 vs 25**, `beam` **8 vs 0**; `alarmEased` 119 vs 15, so alarms oscillate
rather than clear. Working hypothesis, untested: a BURNED agent lingering near a
site (D41 makes waiting for the patrol window correct play) holds an alarm in
sustained escalation.

**Built 2026-12-25: a street worth walking down, and weapons in the hand**
(D75–D85; plan `specs/10`, its section 8.4 says what was built instead of what
was planned). Eight eras in two days, each with its rules in the spec named:

| Era | Slice | What changed |
|---|---|---|
| `sm-era-5` | WH-0 | Shots need a line and take time; a withdrawal never ends in a wall (S04, S08) |
| `sm-era-6` | WH-1 | `draw` 38 / `holster` 39, `agent.drawn`; sidearm range 2, four shots; withdrawal is WALKED; events are routed per Firm (S04, S08, S11) |
| `sm-era-7` | WH-1b | World setting `streetAttacks`, 60 s landing protection, D31 grace that runs out (S04, S05) |
| `sm-era-8` | WH-1c | A Firm in a fight gets no grace; `disconnect` 61 / `reconnect` 62 are logged commands of the server; the newest connection has the seat (S04, S11) |
| `sm-era-9` | SV-1 | Random seats and names from a secret, `seatFirms` 63; careers follow the person; six-word codes (S07, S10, S11) |
| `sm-era-10` | SV-2 | The world is saved and goes on, `resume` 64; HQ ids never used twice, agent slots emptied (S05, S10) |
| `sm-era-11` | D81 | AI Firms pause 1-10 min; the city falls asleep (`fallAsleep` 65) and ages; a job let go of leaves nothing behind; a contested job has progress per Firm (S04, S06, S07, S10) |
| `sm-era-12` | D82 | Raids roll their dice and draw target and raider; a compound's goods come back with the next job; extraction takes both operatives; a Defend post is attacked (S05, S06, S07, S16) |
| `sm-era-13` | D83, D86, D87 | An AI weighs a rescue like other work, plays who has the job, waits out a burn out of sight; goods for a job; the looter at a tent; the informant; burns by an order; bail from the bank (S04–S07, S09) |
| `sm-era-14` | D75, D76, D80, D81, D90 | Upgrades work; rescue and capture take time; aim by name; ENGAGE draws, the shots decide; a shot at a partner ends the pact; a charge wants its man; rescues beside the five jobs; AI Firms pay bail (S04–S09) |

- **A restart is not an end** (S10): the state every minute and at SIGTERM, loaded if the
  era matches. **An era bump ends every sortie in the field**, so it is a cost to players
  now, not only to baselines. The season's day is in the ledger and goes on.
- **Progress on a job is read through `engine/jobs.js`** (`jobOf`, `isOn`, `asSeenBy`), never from
  the contract: a contested one has a record per Firm in `contract.runs`.
- **A replay starts at the last save** (`World.base` and `commandLog`), not at the season.
- **No era**: slice-9a seat admission (`server/admit.js`), LK-0, CF-0 to CF-3 (the
  operative seen, turned and stepping; walls set back; storeys; light that turns
  with the camera), the client half of WH-1 (`hand.js`, `handlayer.js`), WH-1d
  (suppressor button, camera easing out), WH-1e (a population BAND in place of a
  head count, the other-tab screen).
- **The view gained** `itemReadyIn`, `drawn`, `aim[]`, `withdrawing`,
  `protectedTicks` for your own agents, and `drawn`, `protected` (yes or no) for a
  rival in sight. `aim[].blocked` is the ENGINE's reason: the client never works out
  a range, a line or a protection for itself.
- **All battery baselines are void**: the last battery ran on era 3; era 12 is the one HS-1
  measures (S14). AI Firms never
  draw first and never disconnect, so an AI-only battery cannot measure any of this.

**Open**: **the 36% spiral is 2.8% on era 13** (17.8% on era 12; S14, HS-1), by local runs. What is left is a board full of men in
custody in a locked-down district (Q159, repaired in era 14: 2.1% ± 1.2, S14). **Ruled acceptable (D90)**: it no longer holds the deploy, CE-1 or CE-3.
**Ruled and not built**, each with its slice in `specs/10`, section 12: Q80 (a patrol's
facing), CE-1; Q75/Q78 (lines over water, both ways), SL-1. Q54 (the band for D19's time unit)
stands; `unlockCompletions` stays untouched.

**Built 2026-12-28, era `sm-era-14`** (slices UP-1 and WH-3a; rules in S04 to S09, reading in S14), and with it:
- **What an upgrade changes is asked in `engine/upgrades.js` alone**, and its values are in `data/upgrades.json`.
- **Who is played is `leadAgent` in `engine/hq.js`** (state: `firm.leadId`, the last order): the AI, the page (`view.leadId`), the
  beacon and the door ask it. **Where a job wants him is `goalCellOf` in `contracts.js`**; the page never works that out.
- **An attack names its target** (`targetAgentId`, `patrolId`, `guardId`). Nothing in the engine picks a victim from a list, and a
  named target he cannot see gets `no_target`, whatever the truth is.
- An act of the hands that takes time goes through `engine/hands.js`; it is broken off there and nowhere else.
- **An AI rule that REPEATS needs a test for its second time**: bail was right once, and bought the same man out 26 times into the same patrol.
- Tests: `upgrades`, `hands`, `aim_by_name`, `engage`, `debts`, `page_era14`. Questions run to Q162.

**Built 2026-12-28, era `sm-era-13`** (slice RL-1; D83, D86, D87): the loop of rescues (S07, S14), and with it:
- **Whose a load is stands in `engine/goods.js` alone.** A job is done with its goods in hand, one load does one job,
  and a recovery's goods are the man (S06). Contracts, compounds, the view and the AI ask it; a new job with goods goes there too.
- **`noteBurns` runs once for the world tick, before the contracts, and once after any other command** (Q146).
- A purchase that is refused costs nothing, in the engine and in `World.play`; bail is from the bank only, for people.
- Tests: `goods`, `rescue_loop`; the rest in `hq`, `dialogue`, `money`, `weapons`.

## Read first

1. `specs/00_document_index.md` — document map, rulings D1–D85
2. `plan-version1.md` — the operational plan (milestones M0–M7, gates)
3. `plan-implementation-order.md` — slice-by-slice execution order, per-milestone
   STATUS markers (battery lane: `batch/README.md`)
4. `specs/07_spec_map.md` → `specs/systems/S*.md` — implementation contracts
5. `dev-log.md` — what actually happened, including every dead end
6. `dev-questions.md` — decisions waiting on the owner

## Commands

```bash
npm test                                    # the whole suite (node --test)
npm run smoke                               # real browser: loads, drops in, ticks
npm run ui                                  # real browser: the controls DO things
npm run mobile                              # real browser: four phone screens, layout measured
node debugging/dbg_sound_live.mjs           # the page with sound on: gestures, voices, warnings
npm run gallery                             # every visual + portrait -> reports/gallery.png
SIZE=128 npm run smoke                      # D26: render path at 128
node --test test/citygen.test.js            # one file
node tools/render_city.mjs 4711 64          # eyeball a generated city
node tools/render_city.mjs 4711 16 5        # the microscope config
SEED=4711 node debugging/sm_systems.mjs     # event census: what actually FIRED
node tools/sm_worldday.mjs 12               # AI world-day sweep, CSV metrics
MIRROR=1 node tools/sm_worldday.mjs 300     # fairness instrument
FIRMSWAP=1 node tools/sm_worldday.mjs 300   # personality vs seat
node debugging/dbg_alarms.mjs 6 12000       # do S16 alarms actually FIRE?
node debugging/dbg_choke.mjs 1548 64        # example one-off probe (kept)
SEED=4711 node debugging/dbg_ai_rejections.mjs 12000  # AI rejected commands (0 = healthy)
node debugging/dbg_look.mjs                 # drop in, photograph the live look
node debugging/dbg_area_look.mjs            # S17: enter a compound, render, exit
node debugging/dbg_street_life.mjs          # S17: crowd + hover cars, live shot
node debugging/dbg_district_look.mjs        # DC-2: commercial neon, via zone picker
node debugging/dbg_ai_credentials.mjs 1000 36000  # AI-1: live purchase census
node debugging/dbg_area_ring.mjs            # S17: guard-ring legality (4 zero columns)
node debugging/dbg_ai_areas.mjs 4711 8000   # the counts behind the M5 gate's binary
node debugging/dbg_poi_look.mjs             # playtest 13: shops + patrol markers
node debugging/dbg_cityinfo.mjs             # CI-1: every City Info tab, splash + field
node debugging/dbg_heat_spiral.mjs 12000    # D73/D74: why 36% of worlds never reach tier 3
node debugging/dbg_district_look.mjs Industrial 53,39 4   # a named district, aimed
node debugging/dbg_feel.mjs                 # specs/10: what fills the picture, can you see yourself
CLIENT_DIR=/old/client node debugging/dbg_feel.mjs   # the same for another client: before / after
node debugging/dbg_look_set.mjs             # has the pinned look (debugging/look/) moved? exit 1 = yes
PIN=1 node debugging/dbg_look_set.mjs       # replace it: a decision, goes in the dev-log
node debugging/dbg_hand.mjs                 # a drawn weapon, aim lines, a shot, photographed
node debugging/dbg_controls.mjs             # PL-0b controls and notices, photographed, and what is out of reach
SM_GPU=1 npm run ui                         # draw on a real GPU (opt-in, see Gotchas)
UI_PORT=9101 npm run ui                     # a port of your own (SMOKE_, MOBILE_, GALLERY_, PROBE_PORT)
node tools/batch.mjs queue pacing 300 60000  # queue a battery (commit + push it)
node tools/batch.mjs status                 # the battery board, either machine
node tools/batch.mjs run                    # WORKER: run everything pending
node tools/repin_fixture.mjs "<reason>"     # deliberate fixture re-pin
```

## Repo layout

| Path | Contents |
|---|---|
| `shared/` | prng, canonical byte writer + FNV-1a 64, fixedmath — **verbatim from firepower**, do not edit |
| `engine/` | pure reducer and subsystems: state, commands, reducer, snapshot, terrain, citygen, worldprobes, pathfind, agents, detection, combat, protection, hq, contracts, jobs, goods, hands, upgrades, buildings, access, areas, civilians, raids, standoff, ai_firms, security, cameras, sensors, season, dormancy, view, mirror |
| `server/` | all I/O: `ruleset.js` (loads `data/`), `ledger.js`, `identity.js`, `code_key.js`, `save.js` (the world on disk), `files.js`, `seating.js`, `limits.js`, `world.js` (pump, seats, event routing), `admit.js` (what a seat may send), `population.js`, `version.js`, `index.js` (HTTP and socket) |
| `data/` | every tuned number, 17 files + `buildings/` + the `ruleset.json` manifest with an era version |
| `client/js/` | the browser client: `main.js`, `scene.js` (diorama), `minimap.js`, `terrain3d.js`, `models.js` (view-model decisions, unit-tested), `hand.js` + `handlayer.js` (weapons), `controls.js` (which button is there), `motion.js` + `smooth.js`, `cutaway.js`, `lighting.js`, `session.js` (the socket). The city: `cityscape.js`, `dressing.js`, `signs.js` + `signage.js` + `loudness.js`, `glow.js`, `citylook.js`, `bake.js`, `atmosphere.js`, `effects.js`, `traffic.js` + `trafficview.js`, `quality.js`. Interface: `zoom.js`, `toasts.js`, `keys.js`, `panes.js`, `keymark.js`, `keyhints.js`, `places.js`. Sound: `sound*.js` (S15) |
| `client/assets/metadata/` | **all art direction**: `style_tokens.json` (materials, marks, body, Firm identity, tile palette, triangle budgets, lighting) + `asset_manifest.json` (role → builder) |
| `client/i18n/` | `en.json` / `no.json`, key-parity enforced |
| `test/` | suite + `helpers.js` + `fixture_hash.js` (the paired hash) + `fixtures/` |
| `tools/`, `debugging/` | gates, re-pin tool, city renderer; probes kept forever; `debugging/look/` is the pinned look, 15 pictures |
| `batch/` | the battery lane: `tasks/` queued by the dev machine, `responses/` written by the worker. **Git is the transport** — see `batch/README.md` |
| `ops/` | **gitignored, private ops repo**: deploy runbooks (`DEPLOY.md`, `NOTES.md`, `ssh-deploy.sh`, the unit) and the retired LAN batch scripts — never on public GitHub |

## Terminology contract (D8 — enforced by test)

Game title **Shadow Mandate**. Factions are **Firms**, the player character is
an **Agent**, the base is the **Field HQ**, missions are **Contracts**. The
word "Syndicate" is banned from every shipped artifact (`engine/`, `shared/`,
`server/`, `client/`, `data/`, `tools/`, `debugging/`); the repo codename is the
only sanctioned occurrence. `test/guards.test.js` fails the suite on a violation.

## Engine doctrine (non-negotiable)

- Pure deterministic reducer `apply(state, command)`; 10Hz; integer fixed-point
  (256 units/cell, entities at cell centres); seeded PRNG in state; no floats,
  no `Math.random`, no wall clock in `shared/`/`engine/` — the ONLY sanctioned
  clock entry is `dormancyTick.elapsedMs`. Guard tests enforce all of this.
- Zero runtime dependencies in `shared/` and `engine/`. Numbers live in
  `data/*.json`, loaded by `server/ruleset.js` and passed in as `state.rules`
  (shared by reference, never hashed except its version).
- Disable-only combat (D6): no entity-deletion event may exist. Guard-enforced.
- **The tick order in `applyAdvanceTick` is a contract**: move → areas → hands → perceive →
  alarms → heat → arrests → HQs → raids → standoffs → contracts → assaults. Reordering changes outcomes and the hash;
  `test/contracts_engine.test.js` asserts the call sequence.
- **Keep the module graph acyclic.** When a subsystem needs to react to another
  (burns attributed to contracts, say), do it in the reducer from the events
  already emitted rather than importing across subsystems.

### The four places (every time positional state is added)

1. `copyState` deep copy · 2. `engine/snapshot.js` hashState ·
3. `test/fixture_hash.js` (the deliberate duplicate) · 4. `engine/mirror.js`
`POSITIONAL_FIELDS` + `mirrorState`.

`test/mirror.test.js` has a MIRROR AUDIT that fails when a new `x`/`*X` field
is undeclared. A missed mirror field silently invalidates every future battery.

## Art doctrine (D46/D47 — art ships as CODE)

- **No colour lives in a renderer.** `client/assets/metadata/style_tokens.json`
  is the single source of truth for marks, body, Firm identity, the tile palette
  and lighting; `scene.js`, `minimap.js` and `terrain3d.js` carry none of their
  own, guard-enforced in `test/art_pipeline.test.js`. This is not tidiness: two
  surfaces draw the same world, and **duplicated constants cannot guarantee they
  agree** — which is exactly how the tile palette ended up in three copies and
  two colour spaces until 7a-4.
- **The manifest is the seam.** `asset_manifest.json` maps role → builder, so
  swapping a procedural stand-in for a painted model is a manifest edit, never a
  renderer edit. Roles in the tests are DERIVED from the manifest — never
  restated as a second list.
- **The tint rule.** Only meshes named `tint` are recoloured at runtime. A
  visual that accepts a tint and shows nothing looks like a design decision, so
  the test fails when the manifest claims a tint the model has no slot for.
- **Tile colours convert with a plain `/255`, never `THREE.Color`** — colour
  management would sRGB-decode them and darken the ground about fivefold, and a
  ground that renders "wrong but plausibly" is the hardest render fault to spot.
- **The look is pinned as PICTURES** (Q56): `debugging/look/`, a street per district
  by night and day, drawn on the CPU so every machine draws the same. Compare after
  any change to tokens, lights or meshes; re-pin only on purpose, and say so in the
  dev-log. The owner approved the present set on 2026-12-26 (D83), after the day wall colours were toned down.
- **Signals and decoration keep apart.** A new mark, sign or lamp colour must pass
  `test/look_order.test.js`: people 40 steps darker than paving, no sign near a mark.
- **Look at `npm run gallery`.** Every visual, every portrait, real renderer,
  real lighting. The first render found figures reading as dark blobs with a
  detection band too thin to see — invisible to the code, the tests and a green
  suite. **A green suite cannot tell you the game looks wrong.**

## Opposition doctrine (M8/S16 — learned in 8a–8c, and again in PT13-E)

- **A patrol route is only legal against a FLOOR PLAN.** The area guard ring is
  pure geometry; the moment a second interior template existed it put 25% of
  waypoints inside walls (a guard advances only on arrival, so it parks forever
  — a wall with eyes) and, once naively snapped, one cell from the objective,
  which is 8a indoors and makes surveillance impossible everywhere that plan is
  used. Waypoints are legalised against the plan: passable, REACHABLE (a sealed
  room parks a guard exactly like a wall does) and outside guard sight of the
  objective. `debugging/dbg_area_ring.mjs` — four columns, all must read zero.
- **"Every mechanism must have a usable gap" applies to floor plans.** The room
  holding the objective had one door, which a single guard seals by standing in
  it. Two doors, on different bearings, is what took the last red seed green.

- **A security fixture must never cover the objective it guards.** Cameras were
  first mounted on the site cell, where a cone covers at distance 0
  unconditionally — so surveillance, which needs an unseen hold, could not
  complete anywhere in the world. Fixtures go on the APPROACH: the stealth
  problem is getting there, and the work itself stays possible. Asserted across
  a full sweep cycle for every camera and beam in three cities.
- **Every mechanism must have a usable gap.** A camera with no gap in its cycle
  is a wall; a beam whose dark window is shorter than the two cell-moves a
  crossing takes is a random punishment. Both are now asserted, and the beam
  check reads `agents.baseSpeed` so a movement retune cannot silently break it.
- **Never send the schedule.** Cameras and beams cross the wire as "where, and
  what it is doing right now" — never span/dwell/phase/onTicks. With the cycle a
  client plays the stealth layer perfectly without looking, which deletes the
  mechanic. Learning the pattern by watching IS the mechanic (D45).
- **A mechanic the player cannot see is an ambush.** The visual ships in the
  same slice as the mechanism, through the manifest (D46), and a dark beam is
  still drawn — you must see the line to plan a crossing through it.
- **A gating rule must live in ONE place both readers import.** 8f gated
  acquisition and extraction behind a credential and the AI was not told — the
  M5 gate went red with "the world is not alive", which is the M6
  acquisition-0% defect verbatim. `requiresCredential` is now imported by both
  the contract machine and the AI scorer.
- **RE-BASELINE BEFORE EVERY EDIT.** Two replacements in one script sharing one
  `before` snapshot: the second `assert s != before` compares against the
  original text, which the FIRST replacement already changed — so a no-op
  replacement passes its own assertion. This is the assert-the-mutation-applied
  rule failing from the inside, and it cost a full measurement cycle in D51.
- **A tested function with no caller is not a feature.** 8e shipped
  `liftCredentialFromGuard` with five passing tests and no command wiring it to
  anything, so one of the three credential sources did not exist in the game at
  all. Unit tests prove behaviour, never REACHABILITY. When adding a mechanic,
  check the path from a player input to the code — and from the AI too.
- **A battery tool that restates the engine's type list will silently measure
  the wrong game.** Both pacing instruments hardcoded five contract kinds while
  the game had six, so every Defend contract fell into a column that did not
  exist — and Defend was 30.5% of completions. They derive the list now. If an
  instrument enumerates anything the engine also enumerates, derive it.
- **Independent placement rolls COMPOUND.** Cameras at 35% and beams at 25% made
  56–80% of sites secured, not 35%. Measure the resulting share across seeds and
  assert it; D42 asks for *some* contracts harder, and the difference between
  "some" and "most" is the difference between a texture and a wall.
- **Distinguish what each thing knows.** A camera SEES you (feeds detection); a
  beam only knows *something* crossed (raises the alarm, leaves detection
  alone). That asymmetry is what makes "trip it and hurry" a real choice.

## Test conventions (earned, not stylistic)

- **Check the exit status before believing a number.** Reverting two of four
  files to measure a baseline left import errors; every process died, printed
  nothing, and an `awk` pipeline reported the empty output as "0 completions".
  A confident, entirely fictional baseline, nearly acted on (PT13-E).
- **Measure the thing, not a proxy for it.** A silhouette test that compared
  height against the COAT width reported a flattering 2.7 while the real
  bounding box gave 1.78 — the splayed arms were the widest part and the whole
  problem. A door-count test that walked outward from the objective measured
  door ALIGNMENT and called a two-door room zero-door.
- **A geometric feature can be invisible and still pass every test.** Smoke
  plumes at 0.07 cells render, emit, pass their census, and are two pixels on
  screen; park lawns at a fixed height are buried by a yard tile's own relief.
  Size against the CAMERA, and A/B by recolouring the thing bright magenta —
  in its intended colour it fails "wrong but plausibly".

- **`tickCollecting(state, apply, n)`** from `test/helpers.js` whenever you
  assert something happens *sometime during* a run. `state.events` holds only
  the LAST command's events — a loop that ticks 121 times and then reads
  `state.events` sees only tick 121 and silently misses what it looked for.
- **Never assert something that cannot fail.** A stealth test asserting
  `hurry >= sneak` passed while both burned, proving nothing. Assert the actual
  design promise (sneak in cover stays UNSEEN; hurry in the open gets BURNED).
- **Use `reachableDestination` / `centralDropZone` / `quietCell`** rather than
  hand-picked coordinates. `x + 3` lands in building mass; the first drop zone
  is always a map corner. Those failures are the test's fault, not the engine's.
- **Guards must read code, not prose.** Strip comments before scanning source
  in a test. This has now bitten twice: the dependency guard matched the phrase
  `from "this seat is lucky"` in a comment, and the CSS guard matched the rule
  written inside the comment explaining the bug it was checking for.
- **A guard only protects what it READS.** 7a-4 consolidated the tile palette
  and added a guard over `scene.js`, `minimap.js` and `terrain3d.js` — and a
  FOURTH copy sat in `main.js`'s drop-zone preview, in a file the guard never
  opened. Green, while the defect it exists to prevent was still in the tree.
  "I fixed all the copies" is a claim about a search, not about the code:
  enumerate the surfaces, then scan all of them.
- **A guard must match the form the bug actually took.** The colour guard
  scanned for `0x......` only — while the historical defect, the palette
  duplicated into `minimap.js`, was written as `"#RRGGBB"` strings and would
  have walked straight past it. It was green, and green for the wrong reason.
  Mutate with the *real* defect, not a convenient one.
- **Anything a player clicks must outlive the click.** A list rebuilt on every
  tick destroys its own buttons between mousedown and mouseup, so clicks never
  land and nothing errors. Re-render interactive DOM only when its content
  changes (see `boardSignature` in main.js).
- **A test can prove the DATA right while the TEXT is gibberish.** The season
  disclosure passed every unit test while the splash rendered
  `DAY  OF ....... 0 / 28` — an interpolated catalog entry used as a *label*,
  so both slots came out empty. Assert the rendered string, not just the row.
- **Never `git checkout <file>` to undo a mutation test.** It reverts
  uncommitted work with it; twice in one session. Restore from the backup copy
  the harness already made.
- **A silent client is the worst client.** Failures must surface on the page
  (`fatal()` in main.js). An empty canvas looks identical whether the renderer
  threw, the data never arrived, or everything drew in the background colour —
  that ambiguity cost three playtest rounds.
- **Isolate rendering faults in order: geometry → camera → wiring → shading.**
  Each is testable headlessly. The fog bug was found only after the first three
  were eliminated with numbers.
- **A UI claim is not verified until the flow runs against a live server.**
  Playtest 1 was unplayable — stacked screens, a dead button, invisible
  rejections — while the suite was green, because nothing exercised the client
  end to end. `npm run smoke` and `npm run ui` (Playwright, 7h) now do exactly
  that and both mutation-test clean against the historical defects.
- **Three times in one session, a mutation test failed to apply and I nearly
  concluded the guard was broken.** The `.screen{display:flex}` mutation could
  not beat the `!important` already in the CSS; the board-signature mutation
  targeted an `if`-block that is actually an early `return`. **Assert that the
  mutation changed the file** before drawing any conclusion from it — a
  mutation that silently no-ops looks exactly like a guard with no teeth.
- Test bugs and engine bugs look identical from the outside. When a probe and
  the game disagree, **check the instrument first** — two of M1's three "bugs"
  were in my own probes, and M5's AI telemetry was itself silently dropping
  every record it made.
- **Read the AI's rejected commands.** `move:no_route` and
  `activateEvac:not_at_hq` counts in a world-day found three AI defects and one
  serious player-facing bug that no test caught. A well-behaved AI issues zero
  rejections; anything else is a bug report.
- **A 0% in the battery is a bug report, not a balance reading.** Acquisition
  completed 0.0% across 24 world-days because D41 moved its delivery to a
  drop-off site and `ai_firms.targetCellFor` was never told, so the AI walked
  home and waited forever. Change what a contract requires, and change the AI's
  decision path in the same edit — a rule the actor does not know is a rule
  nobody follows.
- **The AI scorer is a measuring instrument.** D11 and D19 are verdicted from AI
  runs, so anything the scorer cannot perceive does not exist in the numbers. It
  priced `reward / (distance + heat)` with no term for time-on-objective, which
  made surveillance's 3600 stationary ticks free. Fixing it made the reported
  mix look *worse*, because it had started telling the truth.
- **Raw share cannot answer "is any type dominant."** Short contracts finish
  more often per unit time whatever anyone prefers, and tier gating means a
  tier-1 Firm sees only 3 of 5 types (uniform choice = 33.3%, already at D19's
  35% ceiling). Read the preference ratio in `debugging/analyze_pacing.py`, and
  mind its own caveat: "offered" samples board residence, which is depressed for
  popular types.
- **Rewards and progression are one system.** Every reward change moved
  "deploys to tier 3" in or out of its 3-4 band. Check both whenever either
  moves.
- **A census ranks by MAGNITUDE, not causation (D74).** `beamTripped` was the
  largest ratio in an event census (1687 vs 0) and was a SYMPTOM. Fixing it cut
  the count 47x and moved no outcome at all, because `raiseAlarm` is idempotent
  while an alarm is already live. **A/B the OUTCOME, not the mechanism you are
  changing**: "the event count dropped" is evidence the edit works, never
  evidence it mattered. One probe run caught this before the era note claimed a
  fix that had not happened.
- **Check a number was ever COMPUTED before calling it mis-chosen (D69).** The
  battery read courier at 0.17x and it looked like a payout problem. D53 priced
  pay-per-effort per WORK-tick; courier has none, so the pass computed nothing
  for it and 69 stood untouched from before effort-pricing existed — while the
  scorer charged it two full legs of travel. A tuning pass keyed on a property
  some case lacks skips that case in SILENCE and leaves a stale literal wearing
  the shape of a decision. The test file even carried the comment "courier is
  priced by TRAVEL": a documented intention is not evidence of execution.
- **Ask what the harness never does (D69).** A world-day battery runs
  continuously and never extracts, so it is structurally blind to every cost
  paid at a session boundary — which is why the discarded `completedThisTier`
  went unseen and the printed tier-3 figure was optimistic for players.
- **Balance attractiveness with OPPOSITION, not price (D42).** Extraction read
  1.43x over-chosen and the instinct was to keep cutting its payout. Wrong
  lever: extraction and acquisition are meant to get harder as a season
  progresses, and the opposition that makes them dangerous is not built yet
  (`specs/systems/S16_opposition_security.md`). A reward cut made now has to be
  undone later. Effort-pricing is done; leave the numbers alone.
- **Do not read a balance verdict against absent difficulty (D43).** The D19
  ceiling is deferred until opposition exists. A contract mix measured in a
  world with nothing pushing back is not a verdict about the finished game.
- **Every hash-inert collection must be POPULATED in
  `test/fixture_populated.test.js`.** Hash-inert growth is deliberate (an empty
  collection writes no bytes, so fixtures do not churn), but it means the twin
  hashers are only compared where a collection is non-empty. Adding `alarms` in
  8a re-opened the exact hole that file was written to close: deleting a field
  from one twin left the ENTIRE suite green. Populate it, and prove both
  directions — drift the twin, and un-populate the subject.
- **A mutation can apply to the FILE and not to the executed path.** Mutating a
  default parameter proved nothing because every caller passes the argument
  explicitly. "The mutation applied" now means the *behaviour* changed, not the
  bytes: if the suite stays green, check reachability before concluding the
  guard is toothless.
- **A test whose subject is empty proves nothing.** The paired-hash test ran
  only against a world with no contracts, and hashing is deliberately hash-inert
  for empty collections, so the twins' contract writers were never compared.
  `test/fixture_populated.test.js` asserts the world is populated BEFORE
  comparing. Prove a new guard can fail by breaking what it watches.
- **A guard on a WORD does not guard the RULE.** D68 (never say who is a person)
  is tested by looking for `isAi` in what a seat receives. It is green, and the
  promise does not hold (Q106). Test the promise: swap a person for an AI Firm and
  compare everything that is sent.
- **Tests not seen red are proved by mutation**, in a scratch copy
  (`~/.cache/shadowmandate/`), never in the tree. Assert that the mutation applied,
  run the whole suite, count what went red. Of 29 such runs on 2026-12-25 the 13
  on new code were all red; 8 of 16 on RULINGS were green. "Built" and "guarded"
  are two claims, and a ruling needs both.
- **A test on a token proves the token.** The first roof test passed with the shade
  taken out of the mesh code. Read the mesh, or the scene (`test/feel_scene.js`
  runs the real one in node on a stand-in WebGL context).

- **A tool that starts a server gives it a `LEDGER_PATH` of its own.** Without one it
  plays in the owner's saved city. Guarded.
- **An event lasts one tick, and only what runs LATER in that tick can read it.** The raid
  scheduler looked for an event of the contracts, which run after it: nobody ever attacked a
  Defend post, and its unit test, which handed it the event, was green. Same shape in `World.tick`:
  it counted among the events of the queue what the world tick sends.
- **One run of 300 worlds is one draw.** The same rules with other dice gave 64 and 49 worlds that
  never arrive. Run the base more than once before a variant is called an effect (S14).
- **After the averages, follow the worlds that are left, one by one.** Era 13 stood at 6% with all three measured rules in;
  four single cities showed operatives standing burned for the rest of the season, on era 12 too, and it went to 2.8% (S14).
  An AI rule that WAITS needs a test that the wait ends: what if the thing it waits for never comes?
- **A test that hands a function its dice does not test the dice.** Raids "rolled" 0 from August
  to December; go through the reducer, over many seeds, and count.
- **A client that sends an event nobody reads is silent, and so is a server that sends one to nobody.** Three
  such lines were found on 2026-12-27, two of them with a text in both catalogues. The i18n guard asks
  whether code NAMES a line, not whether the event arrives: count what reaches a seat in a real run.
- **A test that waits a fixed time is red on a busy machine.** Wait for the condition instead (the one in
  `restart.test.js` was repaired in SV-3). Look at the load before looking for the fault.
- **An id is a counter in the state, never the length of a list something leaves.** HQs
  had that fault for four milestones (S05).

What the newer test files guard: `client_interface` (zoom, toasts, keys, panes, the radar's frame) · `sound`, `sound_fog` ·
`dressing` (signs, loudness, furniture), `traffic`, `smooth` · `rulings_guarded`, `rulings_page` · `controls`, `claim`, `i18n_used`, `version_ports` · `world_save`, `restart` (a restart) · `city_asleep` (sleep, the calendar) · `give_up` (letting go, races) · `restock` (a compound's goods) · `goods` (one load, one job) · `rescue_loop` (what an AI does about a man in custody and about a burn) · `debrief` (what a sortie completed) · `ai_rhythm` · `slots` (ids, agent
slots) · `code_key` · `who_is_who`, `whose_firm`, `career` · `weapons`, `hand`, `standoff` (S04, S08) ·
`street_guard` (setting, protection, grace, fights) · `event_routing` (who is told
what) · `admit`, `socket`, `session`, `population` (seats, tabs, the band) ·
`client_hand` (buttons, aim, a sentence for every refusal, camera while drawn) ·
`feel_walk`, `look_order`, `massing`, `roads` (figures, light, walls, streets) ·
`feel_probe` (the probe's own arithmetic).

## Workflow

- **Slices**: named `slice-<milestone><letter>`, tests first, suite double-run
  green, the layer gate for the change, then a `dev-log.md` entry recording
  gate numbers and any dead end with its measurement.
- **Questions**: anything needing the owner's decision goes to
  `./dev-questions.md` (numbered from Q30) with context, a proposal, and a
  blank `Answer:`. Implement the proposal so nothing blocks; answers become
  rulings in `specs/01_design_of_record.md` and are marked `ANSWERED (→ Dnn)`
  **in place**. They do NOT move to the `specs/06` archive: `dev-questions.md`
  is gitignored, so moving one would PUBLISH a private working note. The archive
  holds Q1–Q36 only and says so; the rulings in `specs/01` are the public record.
  **Never guess a product decision.**
- **Fixture re-pins** are deliberate: `node tools/repin_fixture.mjs "<reason>"`.
  It refuses on event drift (exit 2) — that means the reducer changed, not the
  fixture. Inspect `test/fixtures/microscope.txt` by eye before regenerating it.
- **Two agents in one tree** (2026-12-25). Agree who owns which FILE
  before the start, specs included. Commit by path, never `git add -A`: the other's
  half-done work is in the tree. A red suite may be his; run your gates on a copy of
  the last commit plus your own files (`git archive` into `~/.cache/shadowmandate/`,
  link `node_modules`). Give every gate its own port.
- **Batch lane** (D25): shared with firepower, repo-tagged; setup in
  `batch/README.md`. **Git is the transport** (2026-08-30): the dev machine
  commits `batch/tasks/NNNN-kind.json` and pushes; the worker pulls, runs
  `node tools/batch.mjs run`, and pushes `batch/responses/`. A task with no
  response is pending. The runner refuses to serve on a red suite, names the
  commit AND era in every result, flags an era mismatch rather than correcting
  it, and scrubs absolute paths out of any error — these files are tracked and
  the remote is public.
  **A battery's SHAPE is part of the instrument**: run length, seed count and
  config must match the baseline being compared against, or the two answer
  different questions. `queue pacing 300` once defaulted to 36000 ticks against
  a 60000 baseline with the era flag GREEN, because the era genuinely matched.
  Responses record `ticks`/`base` and `status` flags a drift.
  **And an instrument must never print a retired target** — `analyze_pacing.py`
  kept printing `(target 40-60)` after D69 retired the band, which manufactures
  a failing verdict out of a ruling that no longer holds.
  Never tune or convict on 5 seeds — batteries (n=300+) decide.
- **Git (updated 2026-08-04): committing and pushing to `dev_night` is
  allowed.** Remote is `git@github.com:kjelloe/shadowmandate.git`. Commit at
  slice boundaries with a green double-run suite, never on a red one. Any other
  branch, and anything resembling a merge, rebase or force-push, still stops
  and reports.

## Gotchas quick list

Probe vs game disagree → check the instrument, then config plumbing · read the
FAIL COUNT, not the exit code · telemetry must record failure · events are
per-tick · Playwright draws on the CPU by default (correctness yes, FPS no, and
`page.screenshot` is slow above ~640x360) · **`SM_GPU=1` is opt-in**: a real GPU
under WSL, the 3090 only, any other adapter is refused; one run at a time; now and
then `page.screenshot` hangs there, so pictures, `gallery` and the look set are drawn
on the CPU · **the port trap**: a gate whose port is taken used to talk to the OTHER
checkout's server; it stops now, a probe in `debugging/` still does not notice · ws tests
poll-wait, never fixed settles · era discipline: re-pin battery baselines
when `data/ruleset.json` version changes · a DISPERSAL assertion (things got
farther away) passes under a random walk — assert the STATE the mechanism
sets (fleeTicks, not distance), then mutation-test BOTH halves of any
two-source condition: the civilians' burned-flee test stayed green with the
feature deleted because an alarm CASCADE produced the same motion · a
hand-kept key map (SPOKEN_LINES) silently falls back on new content — derive
the requirement from the content and guard it.
