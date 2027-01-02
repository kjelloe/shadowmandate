# Shadow Mandate (codename: multisyndicate) — Working Rules

Drop-in/drop-out covert-ops game. Sibling of Fireline Command
(`~/GIT/firepower` — the fork source, never modified from here).

**Status (2026-12-30): M0–M6 and M8 complete, M7 done but for the deploy (7e) and native GPU perf (7f),
which need the owner's hardware; PLAYABLE in a browser. `npm test` = 2063 green, era
`sm-era-26`**, plus four browser gates (`smoke`, `ui`, `mobile`, `gallery`). **What is next, in which order,
and what a public server still needs: `specs/10`, section 14 (the plan) and 12.3 (the deploy).** What was built when, and why: `dev-log.md`;
which ruling is which: `specs/01` (D1–D108).

**All battery baselines before era 12 are void.** The last battery ran on era 3; `0006-pacing` was withdrawn
(D90), and the same instrument ran here for eras 12 to 20, several runs of 300 (HS-1, S14). The 36% that never
reached tier 3 is 0.04% on era 20 (0.6% on 19, 0.5% on 18, 0.75% on 17, 0.8% on 16, 1.9% on 15) and **ruled acceptable** (D90, D106): it holds nothing up. It is 0 on era 21, 0.4% on era 22, 0.2% on eras 23 and 24 and 0 on eras 25 and 26 (S14).
Q54 (the band for D19's time unit) is open;
`unlockCompletions` stays untouched until then, and D42 stands: no reward is cut for being popular.

## The eras

Each with its rules in the specs named. **An era bump ends every sortie in the field** (S10): it is a cost to
players, not only to baselines.

| Era | Slice | What changed |
|---|---|---|
| `sm-era-1` to `4` | D65–D74 | Version hashed; 8 safehouses a district, landing in the chosen one, the redrop; courier 110, `completedThisTier` persists; beams fire on entry |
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
| `sm-era-15` | FX-1: D91 (Q160), D92 | Nobody stands still for good: custody after 2 minutes on the ground or by `surrender` 49; a post in deadlock ends after 3; his own job's door; an AI lets a job go; protection covers a man who is down; the beacon pauses indoors; every hostile act ends a pact; refusals say no more than the view (S04–S07, S11) |
| `sm-era-16` | CE-1: D75 (Q62), D77 (Q80) | The street at a person's pace: patrols and passers-by walk in 256ths, all speeds in `data/pace.json`; rounds without gaps; a patrol has half its sight behind its back; called out it goes by the streets; put out it stands (S02, S03) |
| `sm-era-17` | AI-2: D91 (Q161), D94 (Q175), D95 (Q181, Q183) | AI Firms buy upgrades between two jobs, by a person's order, out of the cache; kept over an era in `carried.ai`; a stunned patrol does not keep a charge from being planted; the disruptor holds three charges, all back in 120 s (`no_charge`); in sight and out of it are counted apart, so a glimpse does not burn and nobody cools while watched; an AI no longer goes in and out of a compound for ever with old goods (S03, S04, S06, S07, S10) |
| `sm-era-18` | SL-1: D75 (Q75, Q78) | Honest lines: a line between two cells is clear both ways or not at all, and sight and shots cross water (S03, S04). With it, without needing an era: whoever is looted is not sent by whom (D96, Q180, S11) |
| `sm-era-19` | AI-3: D95 (Q182), D68, D98 (Q191) | AI Firms put a patrol out now and then, with a person's charges and reach; they act at no beat, by dice the server puts into the city (`seatFirms.dice`; `aiOffset` is gone); a board of passes they cannot pay for sends them home; burned at the door of a site to watch they walk away to cool; the alarm at a tent does not say who is there (S05, S07, S11) |
| `sm-era-20` | RL-2: D100 (Q196, Q197), D98 (Q192) | A Firm has four men at most and the one longest in custody makes room, so whoever lands has a man; five jobs on every board; a building ends the count towards a burn; no line through a corner where two houses touch; a restart has new dice; AI Firms look round a market, read heat by the band and keep no beat at nightfall (S03–S07, S10) |
| `sm-era-21` | IN-6: D101 (Q212) | The office, the club and the restaurant have floor plans of their own, drawn in `data/areas.json`; which place a site is, the engine says (S16, S17) |
| `sm-era-22` | IN-6b: D105 (Q232, Q233) | The shop, the bank, the metro and the server hall have floor plans of their own too; the guards of the shared office plan walk inside it (S16, S17) |
| `sm-era-23` | IN-8: D104 (Q227–Q230) | Six kinds of place have hours and, while they are open, guests: they run from a drawn weapon, a man put down and hands at work on the objective, and one who gets out raises the alarm by a stage; the stunner stops them, in a compound too; among two of them a guard needs twice as long (S17, S03, S04, S16) |
| `sm-era-24` | IN-6c: D107 (Q240) | A site keeps its place: it looks at older sites only, so one that comes up later makes no bank of a club (S17) |
| `sm-era-25` | GI-1: mends after an audit (D104, D107) | A street patrol takes nobody out of a compound, and no capture leaves him in one; guests stay a minute after the last man has left, and new ones come by the door up to the fewest; a takedown of an operative is noticed; the numbers of guests and compounds say nothing of earlier visitors; whoever only watches a place leaves its goods (S04, S17) |
| `sm-era-26` | GI-2: D108 (Q244, Q245) | Whoever is in a compound is off the street in every rule, as in a house: site alarm, beams, a rival's tent, a Defend post, passes, boxes, houses, bikes, the evacuation; guests behind a wall are no company (S17, S16, S03, S05) |

## Where a rule lives (one home each; ask there, restate it nowhere)

**Engine**
- **How fast anybody walks who is not an operative: `data/pace.json`.** How he steps: `engine/walk.js` (`x, y` is his cell, `offX, offY` where in it; he turns
  only in its middle). What lies behind a patrol: `isBehind` there, asked by `perceivedBy` alone.
- How far each Firm is with a job: `engine/jobs.js` (`jobOf`, `isOn`, `asSeenBy`), never the contract itself.
- Whose a load is: `engine/goods.js`. A job is done with its goods in hand, one load does one job, a recovery's
  goods are the man (S06). A new job with goods goes there too.
- What an upgrade changes: `engine/upgrades.js`, values in `data/upgrades.json`. What an AI Firm wants and keeps back:
  `data/ai_firms.json`; every temperament wants every upgrade, a new one too, or owning it names a person (D68).
- Who is played: `leadAgent` in `engine/hq.js` (`firm.leadId`, `view.leadId`): AI, page, beacon and door ask it.
  Where a job wants him: `goalCellOf` in `contracts.js`; the page never works that out.
- When a place is open, where its guests may be, what they notice, and who is hidden among them: `engine/guests.js`, numbers in `data/areas.json` (`guests`). Guards, AI Firms and the
  page ask `isAmongGuests`; the page is sent `sites[].open` and works out no hour. AI Firms wait for no opening.
- **A compound is found by its number (`areas.find`), which is its site's, never by its place in the list.** **Who is off the street: `isOffTheStreet` in `engine/street.js`**, asked by every rule that reads a man's street cell; an order that needs the street asks `indoorsRefusal` there. A line that asks for one of the two ids alone stands in `test/off_the_street.test.js` with its reason.
- Hands that take time: `engine/hands.js`; broken off there and nowhere else. **Every way down is `downAgent`** (`combat.js`), and
  `captureAgent` says why.
- Which place a site is: `engine/places.js`; the page loads the same file, the only one of the engine the server hands out. A site looks at OLDER sites only.
- Whose compound a door leads into: `compoundAt` in `areas.js`. Why a beacon waits: `whyNotHolding` in `hq.js`. What an AI keeps away from: `jobs.js`.
- **An attack names its target** (`targetAgentId`, `patrolId`, `guardId`). Nothing picks a victim from a list, and a
  named target he cannot see gets `no_target`, whatever the truth is.
- Range, line, protection: the ENGINE's `aim[].blocked`; the client never works one out. Detection decay: `decayDetection`.
  What bail costs: `bailQuote`. Which kinds want a badge: `requiresCredential`.
- `noteBurns` runs once for the world tick, before the contracts, and once after any other command (Q146).
- A purchase that is refused costs nothing, in the engine and in `World.play`; bail is from the bank only, for people.

**Server**
- **Money moves only in `World.play`**: one order at a time with the bank of that moment, debited at once;
  admission (`server/admit.js`) attaches no bank and lets only allowlisted fields through.
- **What a person has paid for is in the ledger, in the write that takes the price, and the ledger decides at every start** (SV-4, no era; S10; test `kept_upgrades`).
- **Durations use `steady`, dates use `calendar`** (`server/clock.js`). The world's date never goes back; a jump
  ahead is believed only after it has held.
- **A restart is not an end** (S10): the state every minute and at SIGTERM, loaded if the era matches. The season's day
  is in the ledger. **A replay starts at the last save** (`World.base` and `commandLog`), not at the season.
- One server to a ledger (lock file): a deploy stops the old one first. A save, key or ledger that cannot be read stops the server.
- What a player is told before landing comes from `server/ground.js` (the city's plan only). The number of connected
  people is published nowhere, so tests that need it ask the operating system.
- File locations come only from `server/paths.js`. **Ledger and world are copied and restored together**; the key is in no copy.
- Host values live in the gitignored `tools/deploy/deploy.env`; the remote is public.
- A new setting goes into the table of `RUNNING.md` AND `tools/deploy/server.example.env`; a new preflight check needs a step in `STEPS`.
  Nothing in the unit may hide processes or the host name: the ledger's lock needs both. On a public server `LISTEN` is set (Q170).

**Client**
- **Every key goes in `client/js/keys.js`**, printed on a button only where the measured layout has room. No text under
  11px, no state by colour alone, places never as cell numbers. A rebuilt list gives the focus back (`heldFocus`).
- **Distances are walking times at the present stance** (D89). A speed changed in `data/agents.json` also changes
  `tokens.walk.steps` and `laden`; a test holds them together.
- **Inside a compound the line at the top, the ring and the arrow ask `goalInside`** (`models.js`), and by which key one of his is drawn `figureKey` says: never `agent:` and his number (PI-1, S12).
- Whatever stands over the picture goes in `overPicture()` in `main.js`, so the objective arrow keeps clear of it.
- **A new pane or control must be known to `tools/layout.mjs`**, or the `mobile` gate (four screens, `SCREEN=<part of a name>`
  for some) cannot see it. A new or renamed state there needs a new number in `LOOKS` in `tools/mobile_check.mjs`. Measure in Norwegian too. The stylesheet cannot override a `--type-*` token: `main.js` writes those.
- **Nothing unseen is heard.** A new cue goes through `soundcues.js` and must pass `test/sound_fog.test.js` (hidden
  rival = no rival; person = AI). **The bed of a compound is of the house alone** (`soundbed.js`, `indoors` and `roomCues`): never of a guard or a guest. A new place needs its hum (`room.<place>`)
  and its noises (`bed.rooms.places`) in the tokens, each at a thing that stands there. Sound is on for a first visit (Q136). Playwright's `evaluate()` counts as a user
  gesture, so a probe cannot prove the gesture rule.
- **A new thing on a wall goes into `hungOn` (`relief.js`), on a roof into `SPANS` (`dressing.js`), in a yard into `YARD_SPANS` (`yards.js`)**, or
  piers, plates and tanks go through it. What must stay seen on a wall is planned BEFORE the fronts (`dressing.js`). Tall things stand in yards only (D99): cover is what the engine gives.
- **A roof sign may hide no street** (`hidesStreet`, all four views). **Signs hold at most 5% of one view (4.2 by the
  estimate) and average at most 2.5% in a commercial district; the test holds that average at 1 to 1.8** (D97, `loudness.js`): after a change to signs `INSIDE=8 ONLY=colour` and `LOUDEST=20
  node debugging/dbg_feel.mjs`, thin lines `dbg_tubes.mjs`. A place on a district border shows two districts.
- The LEGEND is derived from `tokens.marks`; an exclusion states its reason. City Info's panes are shown and hidden, NEVER rebuilt.
- **Advice for new players lives in `steps.js`**: a new piece needs its moment, both texts, a place in `STEP_ORDER` and a visit in
  `layout.mjs`. In a gate `window.__smAdvise(id)` shows one. A new Norwegian term goes into S12's table first (`test/norwegian.test.js`).
- Where an offer is comes from the engine's `goalX`/`goalY`. What is measured while it appears may only fade, not move.
- Who walks between two cells is drawn by `onPavement` (`motion.js`), never at `x + 0.5`. **A patrol's `facing` is what it sees with: drawn from the engine's, never guessed.**
- Every per-frame movement is by time (`slewAlpha`, `smoothTo`), and SNAPS past 4 cells.

**Who is a person is never disclosed** (D68): not by a field, an event, a refusal or a count. Rival intel is earned or bought only.
**AI Firms never draw first and never disconnect**, so an AI-only battery cannot measure either.
**An AI rule that REPEATS needs a test for its second time**, and one that WAITS a test that the wait ends: bail was right
once, and bought the same man out 26 times into the same patrol.

## Read first

1. `specs/00_document_index.md` — document map, rulings D1–D108
2. `plan-version1.md` — the operational plan (milestones M0–M7, gates)
3. `plan-implementation-order.md` — slice-by-slice execution order, per-milestone
   STATUS markers (battery lane: `batch/README.md`)
4. `specs/07_spec_map.md` → `specs/systems/S*.md` — implementation contracts
5. `dev-log.md` — what actually happened, including every dead end
6. `dev-questions.md` — decisions waiting on the owner

## Commands

```bash
npm test                                    # the whole suite (node --test)
npm run smoke                               # real browser: loads, drops in, ticks; one page load is what RUNNING.md says
npm run ui                                  # real browser: the controls DO things
npm run mobile                              # real browser: four phone screens, layout measured
node debugging/dbg_sound_live.mjs           # the page with sound on: gestures, voices, warnings, in the street and in a compound
node debugging/dbg_sound.mjs                # every sound measured: silence, harshness, a seam or a beat in a hum, hums against steps and warnings; ONLY=room.
node debugging/dbg_listen.mjs <folder>      # a page with every compound to listen to, straight from disk (needs ffmpeg)
npm run check                               # all of these and the two below: suite, gates, pinned look, marks; CHECK_PORT=12300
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
node debugging/dbg_long_city.mjs 1000 1002 3 28       # a city awake for 28 hours: what fills up slowly (S14)
node debugging/dbg_look.mjs                 # drop in, photograph the live look
node debugging/dbg_area_look.mjs            # S17: enter a compound, render, exit
node debugging/dbg_street_life.mjs          # S17: crowd + hover cars, live shot
node debugging/dbg_dropship.mjs               # does the dropship really cross the screen when he lands?
node debugging/dbg_keyboard.mjs               # the keyboard's mark in four views, measured with ONLY=mark
node debugging/dbg_splash.mjs                 # the splash, photographed
node debugging/dbg_district_look.mjs        # DC-2: commercial neon, via zone picker
node debugging/dbg_ai_credentials.mjs 1000 36000  # AI-1: live purchase census
node debugging/dbg_area_ring.mjs            # S17: guard-ring legality (4 zero columns)
node debugging/dbg_area_gaps.mjs            # S17: three guards at once: is there an unseen way in, to it and out, in every plan?
node debugging/dbg_ai_areas.mjs 4711 8000   # the counts behind the M5 gate's binary
node debugging/dbg_poi_look.mjs             # playtest 13: shops + patrol markers
node debugging/dbg_cityinfo.mjs             # CI-1: every City Info tab, splash + field
node debugging/dbg_heat_spiral.mjs 12000    # D73/D74: why 36% of worlds never reach tier 3
node debugging/dbg_district_look.mjs Industrial 53,39 4   # a named district, aimed
node debugging/dbg_feel.mjs                 # specs/10: what fills the picture, can you see yourself
CLIENT_DIR=/old/client node debugging/dbg_feel.mjs   # the same for another client: before / after
node debugging/dbg_look_set.mjs             # has the pinned look (debugging/look/) moved? exit 1 = yes
PIN=1 node debugging/dbg_look_set.mjs       # replace it: a decision, goes in the dev-log
node debugging/dbg_crowd.mjs                # CF-14: calls and frame times with nobody, today's few, forty people; exit 1 over 120
node debugging/dbg_six_views.mjs            # the six places of the designer's painting, with their numbers; specs/11
node debugging/dbg_marks.mjs                # does every mark stand out from its ground? exit 1 = one is lost
node debugging/dbg_interiors.mjs            # a compound as any of its places, photographed (SHOTS, in the file)
node debugging/dbg_house_types.mjs          # house types: four cities by kind of district, and how far two cities differ
node debugging/dbg_cities.mjs               # one kind of district in several cities, and all six in two
node debugging/dbg_rooms.mjs                # the room behind the menu of a house, by window and by phone
node debugging/dbg_panes.mjs                # shops, safehouse and tent with the room behind their windows
node debugging/dbg_fronts.mjs               # the house fronts that show what a site is
node debugging/dbg_interior_marks.mjs       # the marks on every floor of theirs, by night, DAY=1, PIXEL=1
node debugging/dbg_guests.mjs               # the board with OPEN and CLOSED, and a guest who runs, on the page itself
node debugging/dbg_hand.mjs                 # a drawn weapon, aim lines, a shot, photographed
node debugging/dbg_controls.mjs             # PL-0b controls and notices, photographed, and what is out of reach
node debugging/dbg_first_evening.mjs        # splash to a banked sortie, doing only what the page says
node debugging/dbg_down_live.mjs            # shot down by a second player, custody, bail, a post in deadlock
SM_GPU=1 npm run ui                         # draw on a real GPU (opt-in, see Gotchas)
UI_PORT=9101 npm run ui                     # a port of your own (SMOKE_, MOBILE_, GALLERY_, PROBE_PORT); else 8977, 9010-9017, 9020-9028, 9030
ONLY=keys npm run ui                        # some walks only, NOT the gate; `mobile` has SCREEN=640x360; both WORKERS=1
DRAW=1 npm run ui                           # `ui` and `mobile` do not paint without it; smoke, gallery, look set do
node debugging/dbg_photos.mjs                # the look: districts by day, dusk, night, rain; also dbg_splash, dbg_dropship, dbg_keyboard
node debugging/dbg_told.mjs                 # an emptied tent, an ended raid: is each player told?
node debugging/dbg_reference.mjs reports/x  # a set of reference pictures with overview sheets
node tools/batch.mjs queue pacing 300 60000  # queue a battery (commit + push it)
node tools/batch.mjs status                 # the battery board, either machine
node tools/batch.mjs run                    # WORKER: run everything pending
node tools/repin_fixture.mjs "<reason>"     # deliberate fixture re-pin
```

## Repo layout

| Path | Contents |
|---|---|
| `shared/` | prng, canonical byte writer + FNV-1a 64, fixedmath — **verbatim from firepower**, do not edit |
| `engine/` | pure reducer and subsystems: state, commands, reducer, snapshot, terrain, citygen, worldprobes, pathfind, agents, walk, detection, combat, protection, hq, contracts, jobs, goods, hands, upgrades, street, buildings, access, places, areas, guests, civilians, raids, standoff, ai_firms, security, cameras, sensors, season, dormancy, view, mirror |
| `server/` | all I/O: `ruleset.js` (loads `data/`), `ledger.js`, `identity.js`, `code_key.js`, `save.js` (the world on disk), `files.js`, `seating.js`, `limits.js`, `world.js` (pump, seats, event routing), `admit.js` (what a seat may send), `population.js`, `version.js`, `clock.js`, `ground.js` (what is told before landing), `homeward.js`, `line.js` (dead and slow connections), `lock.js`, `settings.js`, `paths.js`, `copies.js` + `restore.js`, `requests.js`, `preflight.js`, `index.js` (HTTP and socket) |
| `data/` | every tuned number, 18 files + `buildings/` + the `ruleset.json` manifest with an era version |
| `client/js/` | the browser client: `main.js`, `scene.js` (diorama), `minimap.js`, `terrain3d.js`, `models.js` (view-model decisions, unit-tested), `hand.js` + `handlayer.js` (weapons), `controls.js` (which button is there), `motion.js` + `smooth.js`, `cutaway.js`, `lighting.js`, `session.js` (the socket). The city: `cityscape.js`, `dressing.js`, `signs.js` + `signage.js` + `loudness.js`, `glow.js`, `citylook.js`, `houses.js` (how a block is laid out) + `housetops.js` (shaped roofs, towers) + `fronts.js` (ground floor and overhang), `bake.js`, `atmosphere.js`, `effects.js`, `grade.js` + `glowpass.js` (curve, glow), `relief.js`, `yards.js`, `landmarks.js`, `roadwork.js`, `roofroom.js`, `grand.js` (built detail and large signs), `interior.js` (which place a compound is, what stands where) + `furniture.js` + `area3d.js`, `rooms.js` + `roombuild.js` (the room behind a menu), `crowd.js`, `traffic.js` + `trafficview.js`, `quality.js`, `pixelpass.js`. People and models: `figure.js`, `portraits.js`, `assets.js` + `asset_factory.js` + `asset_resolver.js`, `gallery.js`. Interface: `zoom.js`, `toasts.js`, `keys.js`, `panes.js`, `keymark.js`, `keyhints.js`, `places.js`, `attract.js`, `i18n.js`. Sound: `sound*.js` (S15) |
| `client/assets/metadata/` | **all art direction**: `style_tokens.json` (materials, marks, body, Firm identity, tile palette, triangle budgets, lighting) + `asset_manifest.json` (role → builder) |
| `client/i18n/` | `en.json` / `no.json`, key-parity enforced |
| `test/` | suite + `helpers.js` + `fixture_hash.js` (the paired hash) + `fixtures/` |
| `tools/`, `debugging/` | gates, `page_load.mjs` (what one page load asks for), re-pin tool, city renderer; probes kept forever; `debugging/look/` is the pinned look, 16 pictures |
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
  dev-log. The owner approved the present set on 2027-01-01, with the colours, water, house types, fronts and roofs of CV-1 to CV-4 and the light of LT-1 (`tone` in the tokens, `tone.test.js`).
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
- **Assert that every replacement in a script applied**, each against the text as it is NOW: a second one checked against the
  first one's `before` passes when it did nothing.
- **A tested function with no caller is not a feature.** 8e shipped
  `liftCredentialFromGuard` with five passing tests and no command wiring it to
  anything, so one of the three credential sources did not exist in the game at
  all. Unit tests prove behaviour, never REACHABILITY. When adding a mechanic,
  check the path from a player input to the code — and from the AI too.
- **A battery tool that restates the engine's type list will silently measure
  the wrong game.** Both pacing instruments hardcoded five contract kinds while
  the game had six, so every Defend contract fell into a column that did not
  exist. If an instrument enumerates anything the engine also enumerates, derive it.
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
- **Assert that a mutation applied, and to the executed path.** One that silently does nothing (an `!important` already there, a
  default parameter every caller passes) looks exactly like a guard with no teeth. If the suite stays green, check reachability first.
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
- **A census ranks by MAGNITUDE, not causation (D74).** `beamTripped` was the largest ratio (1687 vs 0) and a SYMPTOM: fixing it
  moved no outcome. **A/B the OUTCOME, not the mechanism you are changing.**
- **In a multi-agent battery every quantity is per world or per Firm: state the scope of both sides before concluding.** "6.0 deploys to
  tier 3" was the world's count held against a Firm's band, twice (D71, D72).
- **Check a number was ever COMPUTED before calling it mis-chosen (D69).** D53 priced pay per WORK-tick; courier has none, so it was
  skipped in SILENCE and its stale 69 read as a balance problem. A documented intention is not evidence of execution.
- **Ask what the harness never does (D69).** A world-day never extracts through a ledger, so it is blind to every cost paid at a
  session boundary. AI Firms never shoot first, never meet two alike.
- **Balance attractiveness with OPPOSITION, not price (D42).** Extraction read 1.43x over-chosen; with the opposition built it read
  1.03x, its pay never touched. A cut made early has to be undone later.
- **Every hash-inert collection must be POPULATED in `test/fixture_populated.test.js`.** An empty one writes no bytes, so the twin
  hashers are compared only where it is not: a test whose subject is empty proves nothing. Prove both directions, drift the twin and
  un-populate the subject.
- **A guard on a WORD does not guard the RULE.** D68 (never say who is a person)
  was tested by looking for `isAi` in what a seat receives: green while the promise
  did not hold (Q106). Test the promise: swap a person for an AI Firm and
  compare everything that is sent.
- **Tests not seen red are proved by mutation**, in a scratch copy
  (`~/.cache/shadowmandate/`), never in the tree. Assert that the mutation applied,
  run the whole suite, count what went red. Of 29 such runs on 2026-12-25 the 13
  on new code were all red; 8 of 16 on RULINGS were green. "Built" and "guarded"
  are two claims, and a ruling needs both.
- **A test on a token proves the token.** The first roof test passed with the shade
  taken out of the mesh code. Read the mesh, or the scene (`test/feel_scene.js`
  runs the real one in node on a stand-in WebGL context).
- **A temporary folder comes from `tempFolder` and a server goes through `endsWithUs` (`tools/scratch.mjs`)**, or `/tmp` fills up (guarded by `scratch.test.js`).
- **A tool that starts a server gives it a `LEDGER_PATH` of its own.** `reports/ledger.json` is the owner's saved city, REAL
  progression. Guarded. A test that starts one indirectly ends it with `endsBefore`; a tool that cuts the connection uses `wireOf`.
- **An event lasts one tick, and only what runs LATER in that tick can read it.** The raid
  scheduler looked for an event of the contracts, which run after it: nobody ever attacked a
  Defend post, and its unit test, which handed it the event, was green.
- **One run of 300 worlds is one draw.** The same rules with other dice gave 64 and 49 worlds that
  never arrive. Run the base more than once before a variant is called an effect (S14).
- **After the averages, follow single worlds to their end.** Era 13 stood at 6% with all three measured rules in; four cities one by
  one showed men standing burned for the rest of the season (2.8% after). On era 14 every reading was good and 9 cities of 64 had
  Firms that stood still for good (audit of 2026-12-29). Ask of a run: who has not moved for twenty minutes, and who does
  the same thing over and over? In 10 of 64 cities of era 16 one went in and out of a compound for ever, and the check called that moving.
- **A test that hands a function its dice does not test the dice.** Raids "rolled" 0 from August
  to December; go through the reducer, over many seeds, and count.
- **A client that sends an event nobody reads is silent, and so is a server that sends one to nobody.** Three
  such lines were found on 2026-12-27, two of them with a text in both catalogues. The i18n guard asks
  whether code NAMES a line, not whether the event arrives: count what reaches a seat in a real run.
- **A test that waits a fixed time is red on a busy machine.** Wait for the condition. Look at the load before looking for the fault. What is drawn on the canvas is no element: ask the scene whether it still moves (`standsStill`).
- **"Like X" in a document is a list of places in the code.** S17 said that a man in a compound is off the street like one in a building; the arrests asked for the building alone, and nobody saw it for twenty eras. Search for every reader of X.
- **An id is a counter in the state, never the length of a list something leaves** (S05).

What the newer test files guard: `client_interface` (zoom, toasts, keys, panes, the radar's frame) · `sound`, `sound_fog`, `sound_rooms` (what a compound sounds like) · `city_character`, `water`, `panes`, `site_fronts`, `site_words` (cities, water, shop windows, fronts and names of sites) ·
`dressing` (signs, loudness, furniture), `traffic`, `smooth` · `rulings_guarded`, `rulings_page` · `controls`, `claim`, `i18n_used`, `version_ports` · `world_save`, `restart` (a restart) · `city_asleep` (sleep, the calendar) · `give_up` (letting go, races) · `restock` (a compound's goods) · `goods` (one load, one job) · `rescue_loop` (what an AI does about a man in custody and about a burn) · `debrief` (what a sortie completed) · `ai_rhythm` · `slots` (ids, agent
slots) · `code_key` · `who_is_who`, `whose_firm`, `career` · `weapons`, `hand`, `standoff` (S04, S08) ·
`street_guard` (setting, protection, grace, fights) · `event_routing` (who is told
what) · `admit`, `socket`, `session`, `population` (seats, tabs, the band) ·
`client_hand` (buttons, aim, a sentence for every refusal, camera while drawn) ·
`feel_walk`, `look_order`, `massing`, `roads` (figures, light, walls, streets) ·
`feel_probe` (the probe's own arithmetic) · `money`, `before_he_lands`, `silent_line`, `line`, `compressed` (the socket), `kept_a_week`,
`clock`, `one_server`, `hostile` (SV-3) · `copies`, `requests`, `preflight`, `deploy` (OP-1a) · `keyboard` (CF-9, CF-10) · `upgrades`,
`hands`, `aim_by_name`, `engage`, `debts`, `page_era14` (era 14) · `kept_upgrades` (SV-4) · `hands_who_is_who` (D68 with a man on the ground),
`rulings_era14` · `nobody_stands_still`, `ai_lets_go`, `refusals_say_no_more` (era 15) · `street_pace` (era 16: pace, rounds, a patrol's back, how it is drawn) · `page_cf11`, `page_cf12`, `page_cf13`, `page_cf15`, `page_nv7`, `crowd` (passers-by as instances), `marks_win` (every mark against every ground), `wet_ground`, `glow_pass`, `neon`, `moments`, `mist` (D97) · `relief`, `roadwork`, `landmarks`, `yards`, `roofs_apart`, `house_types`, `fronts`, `areashape`, `interiors` (houses, streets, compounds), `room_behind_menu`, `page_audit` (faults of the fifth audit), `figures`, `cloth`, `shapes`, `poses` (people; D99), `gates` (the harness of `ui` and `mobile`) · `docs_current` (ruling ranges and eras in the documents)
· `ai_upgrades` (era 17: AI Firms at the market, what a rival could notice, `carried.ai`; a stunned patrol and a charge), `disruptor_charge`, `sight_count` (S03: in sight and out of it) · `honest_lines` (era 18: lines clear both ways, water, the page's mark against the shot) · `ai_disruptor`, `ai_habits` (era 19) · `four_men`, `five_jobs` (era 20) · `floor_plans` (era 21: plans drawn in the data, one table of places) · `off_the_street` (eras 25 and 26: every rule of the street against a man in a compound or a house, and who reads the ids) · `page_inside` (what the page tells somebody in a compound: goal, hours, runner, shot) · `guests`, `page_guests` (era 23: hours, what a guest notices, the cover; the open house, the board, the stunner indoors) · `shut_houses` (a club, a clinic and a bank with their lights out).

## Workflow

- **Slices**: named `slice-<milestone><letter>`, tests first, suite double-run
  green, the layer gate for the change, then a `dev-log.md` entry recording
  gate numbers and any dead end with its measurement.
- **Questions**: anything needing the owner's decision goes to
  `./dev-questions.md` (go on after the highest) with context, a proposal, and a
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
  link `node_modules`). Give every gate its own port; `ui` takes it and the 7 after it, `mobile` the 8 after it.
- **A gate is a set of independent walks (`tools/crew.mjs`)**: a walk needs nothing from another one. A new
  layout state goes into `walkThrough` and waits with `standsStill`, never a fixed time. A probe names no
  absolute path and honours `PROBE_PORT` (`test/gates.test.js`). A gate opens its pages in a context that went
  through `watchErrors` (`tools/caught.mjs`), or it is green over the red error bar and over a shader that the card refused, which is said on the console alone. Scenes only the page needs: `tools/stage_door.mjs`.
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
