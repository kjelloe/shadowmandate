# S12 — Client & UI

*Feeds: M3–M7 · Depends on: all systems · Status: **AS BUILT** to IN-5 and CV-2 (2026-12-31); the oldest sections are history, "The layout" and what follows it hold*

## Purpose

No-build vanilla ES-module client; three.js 2.5D diorama; model/view split
with pure tested model modules; mobile is the same client gated on
`(pointer: coarse)`.

## Screen inventory (V1 — pinned)

| Screen | Content | Spec source |
|---|---|---|
| Splash terminal | SHADOW MANDATE boot sequence (D8 strings), world status, DROP IN; one line that sound is on and where it is turned off (D85) | 01 §Splash |
| Briefing | Firm, callsign, district, ledger + world news on return visits | S05, S10 |
| Drop zone select | the city from above, one landing for each district, 15s auto-pick. The ringed door is where he lands if nobody is near it, and the page says "or near it": the reply knows the city's plan only (SV-3, S11). Camera, ship and marks go by the HQ in the view | S05 |
| **HUD (in-world)** | diorama canvas; a row along the top (detection, heat fuzz of D20, day or night; the mission; bank and cache); left stack (stance, hand, notices); right stack (camera, City Info, what this place offers, the beacon); radar; toasts. "The layout" below | S02, S03, S06 |
| Mission board | the first tab of City Info: running jobs, 5 offers (D18) with tier and pay | S06 |
| Loadout | not built: the items are the buttons of the hand | S04 |
| Building overlay | portrait + dialogue options / shop catalog | S09 |
| Standoff panel | rival identity, a bar of 10s, Engage/Withdraw/Negotiate; at the lower edge, never over the operative | S08 |
| Evac beacon | 30s countdown, HOLD THE HQ, interruption states, CALL OFF; in the right stack, where the EVAC button was | S05 |
| Debrief | extraction summary, FIRM REPUTATION bar, ledger delta | S05 |

## Touch model (pinned from design doc)

Tap terrain = move, in the stance that is set · double-tap = Hurry · tap a marked target =
use what is in the hand · two fingers = zoom, and drag the city. What a place offers (go
inside, begin, cut the power, ...) is a button in the right stack while it is on offer;
there is no menu on a site or a person. A finger is an order when it is LIFTED, within 24px
of where it came down, and only if no second one joined it. Buttons ≥ 44px, on every
pointer but for the tabs of City Info in a desktop window (36px high).

## Model modules (pure, unit-tested; thin DOM/canvas views)

`models.js` holds most, `hand.js` the weapon, `controls.js` the buttons, `motion.js` the walk,
`zoom.js`, `toasts.js`, `keys.js` and `panes.js` the interface (CF-8), `keymark.js` and
`places.js` the keyboard's mark and where something is, in words (CF-9), `keyhints.js` which
buttons have their key printed on them (CF-10; it asks the page), `steps.js` the advice (CF-11). Session seam:
`session.js` — every module reads `session.view` and calls `session.send()`.

## Renderer

Fireline three.js diorama reused: tilted orthographic, constrained zoom, four
quarter turns (PT13-A), Centre-on-Agent action; interpolates 10Hz snapshots; strictly
non-authoritative; WebGL1-fallback pinned three version (old GPUs);
SwiftShader-verified headless. 64×64 default; render path must handle 128
(D26 perf check at M7).

## Dropship choreography

Client-side scripted paths for `dropshipInbound/Outbound` per the pinned 5s
timelines (S05); presentation only.

## i18n

Every string through `en`/`no` catalogs (S13); a browser set to `no`, `nb` or `nn` gets
Norwegian (`localeFor`); key-parity enforced by test;
zero literal "Syndicate" (D8) — suite greps the client tree.

## Gates & fixtures

`client_smoke.mjs` (page errors, join, ticks, the number of requests of one page load) + `ui_acceptance.mjs` (buttons
DO things — elementFromPoint hit-testing, manual event dispatch under
SwiftShader) per milestone; parse/import check on every client file.

**STATUS: both shipped 2026-08-05 (slice 7h).** `npm run smoke` / `npm run ui`,
Playwright, each starting its own server. `HEADED=1` to watch. How `ui` and `mobile` are
walked today: "The gates, walked side by side" (CF-12) at the end.

They run the world at `TICK_MS=250` rather than 10Hz. Headless software
rendering cannot draw the diorama and service automation simultaneously, so at
10Hz every interaction queues behind a frame and the gate takes minutes; at
250ms it takes 25 seconds. This changes no simulation outcome — the reducer
counts ticks and never reads a clock — and still reproduces the defects the
gates exist for, since a list that rebuilds per view update rebuilds at any
pacing.

Both were verified by reintroducing the historical defect they guard:

- removing the `[hidden] { display: none !important }` rule stacks every screen
  and `smoke` fails naming the stacked screens;
- breaking the importmap path makes `smoke` fail on the 404 and the missing
  world screen;
- removing the `boardSignature` early return makes `ui` fail with "the row was
  replaced mid-interaction — the list is rebuilding per tick".

The client gained `window.__smDebug`, a read-only derived snapshot (tick, own
agent, current screen, open overlays, board/active counts). The gates need to
assert on what the client RECEIVED, not only what it painted — "the world
ticked" and "the stance the server agrees I have" are not readable from the
DOM. Nothing on it is an input path, so it cannot become a cheat surface.

## AS BUILT (M7, 2026-08-05)

Session seam, i18n, HUD, mission board, standoff panel, evac overlay,
tap-to-move, drop-zone picker — and, from playtest 3, the **2.5D diorama**:
three.js from `node_modules` via `/vendor` + importmap (the Fireline pattern),
one vertex-coloured ground mesh, instanced building mass, and — since
playtest 4 (D54) — a 45°/45° dimetric orthographic camera with **no
rotation**, clamped so the followed TARGET stays on screen (`clampMargin`;
the full-footprint clamp pushed a corner drop off-screen). Building mass is
block-massed into parcels with per-block character (D55, detail in S15).

The former full-screen 2D canvas is now the **minimap**, terrain baked once.

Relief in the terrain mesh is decoration only — it must never imply geometry
the simulation does not model.

**Also shipped (playtest 5):** the RUNNING section — the board shows OFFERS
only, and `rebuildOffers` removes a contract the instant it is accepted, so the
view carries `active` separately and the HUD points at the current objective.
Without it, accepting a contract looked like nothing happening.

**Client rules earned in playtesting, all guarded by test:**
- Interactive DOM re-renders only when its content changes. A 10Hz rebuild
  destroys buttons between mousedown and mouseup; clicks never land.
- Failures surface on the page (`fatal()`), never only in the console.
- Nothing may fog or clip the scene out of existence — depth constants derive
  from `CAMERA_DISTANCE`, not from guesses.

**Also shipped (2026-08-05):** the drop-zone picker names each district with
its trait and how many of your offers sit inside it; the evac overlay has its
countdown; and the active-contract rows carry a **work-stage progress bar**.
That last one is a client consequence of a balance change — every contract type
now has time-on-objective, so a player can stand still for 90 seconds, and a
HUD that shows nothing moving during that reads as a hung game. The bar is
built ONCE per row and only its width is mutated per tick: putting progress
into the row signature would rebuild the list at 10Hz, which is the exact
defect that made the contract button unclickable in playtest 5.

**Perf note found by the gates:** the diorama was drawing at full rate behind
the splash and drop-zone screens, where it is completely invisible — a 3D frame
ten times a second for nobody. `paint()` now skips the draw when `#world` is
hidden. On a real GPU this costs battery rather than seconds, which is why it
went unnoticed until automation made the page latency measurable.

**Still open:** with an overlay open over the diorama, page interactions under
software rendering cost several seconds each. On a real GPU compositing is
cheap, so this is largely a SwiftShader artefact — but it is worth a look during
the 7f perf pass and the mobile pass, since low-end devices composite in
software too.

## AS BUILT (7a art pass + 7b mobile pass, 2026-08-05)

**7b — the touch model is now measured, not asserted.** `npm run mobile` drove
two phone viewports then, four since CF-8 (390x844 and 360x640, and both sideways) with touch emulation and checks: no
horizontal scroll on either the splash or the world screen, every visible
control >= 44px, drop-in working by TAP rather than click, the minimap under a
quarter of the screen, no HUD element off-screen, and the board overlay fitting
without pushing the page sideways. **Everything passed on the first run** — the
mobile CSS was written correctly and had simply never been loaded on a narrow
viewport. Verified by mutation: dropping the button `min-height` to 20px makes
the gate fail naming each offender and its measured size.

**7a — silhouettes.** Every marker except the Field HQ used to be the same
sphere, separated only by colour, which fails at a glance in a busy street and
fails completely for a colourblind player. Roles now carry shape: sites are
octahedra (taller when they are yours), informants cylinders, markets boxes,
cover shops cones, patrols cones (pointed — a thing that is looking), rivals and
your own agent spheres, HQs and holding sites boxes. The mapping lives in
`models.js` as a pure table, so the DECISION is unit-tested even though the
renderer is not; an unknown role returns null rather than silently defaulting to
a sphere. Building mass gained per-instance tint and footprint variation from a
second seeded hash draw — keying tone off the same value as height made every
tall block the same shade, which read as authored rather than grown.

**7f — D26 confirmed:** the render path loads, deploys and ticks at `SIZE=128`
as well as the 64 default (`SIZE=128 npm run smoke`). Native GPU perf still
needs the gaming PC and remains the owner's.

**NOT implemented:** real art assets (everything is still primitives), and
district tinting — the view carries district cores but not per-cell district
ids, so the client cannot tint ground by district without a view change.

## To pin

Nothing left: the layout is measured (below), the zooms are tokens, the tilt is D54.

## Playtest 3 additions (2026-08-18)

- **Auto-extract**: `evacReady` on a human-seated Firm makes the SERVER issue
  `CMD_EXTRACT` (deduped; AI Firms issue their own). The beacon must end in a
  debrief, never a hung "ETA: 0".
- **First-deployment intro**: an overlay with everything at once. Replaced by advice in
  steps ("Advice", CF-11).
- **Pins**: up to `MAX_PINS` (3) accepted contracts; `pinnedCells` in models
  resolves through `objectiveFor` so a ring follows the contract's current
  target. Steady ring = watched, pulsing ring = current objective, on BOTH
  surfaces.
- **Burned guidance**: `burnedGuidance` in models points at the nearest cover
  shop only while burned; the radar pings it and the diorama rings it in the
  shop's mark colour.
- **HQ emblem**: ring + core on the radar, HUD ring at the HQ in the world —
  a dot was invisible on the night ground. Since playtest 4 (D56) the HQ
  lives in a safehouse: when the HQ cell is a building entrance the tent
  stays packed (`hqInBuilding` in models.js) and the ring marks the building;
  rings ignore depth so a tower cannot hide them.
- **The night look**: tile/lighting tokens retuned to the dystopian reference;
  building mass carries a deterministic emissive window sheet
  (`buildWindowData`, roof band reserved dark). All colour still lives in
  `style_tokens.json`.

## Playtest 7 additions (2026-08-23)

- **The mission banner**: top-centre, always — mission type, current stage,
  work progress, `(+n)` when more jobs are queued; red when the contract is
  in its capture grace. Completion and failure are EVENTS (a finished
  contract leaves the active list the same tick), so they FLASH for four
  seconds — teal MISSION COMPLETE, red MISSION FAILED — before the banner
  moves to the next job or hides. The banner reads the same first-active
  contract the objective pill, beacon and edge arrow already point at, via
  `models.missionBanner` (pure, tested); the ui gate asserts it names the
  mission after accepting one.
- **World scale (D60)**: the scene applies `tokens.scale[class]` (manifest
  per-entry override) to every pooled visual at build time; figure rings
  follow the figure, cell rings stay cell-sized; default zoom is street
  level (10 cells), range 4–70.
- **Gate hygiene**: every tool that spawns a server (`ui`, `smoke`, `mobile`,
  `dbg_look`) now passes a throwaway `LEDGER_PATH` — `reports/ledger.json`
  holds REAL player progression since the economy went live, and the ui gate
  BUYS things. Also learned the hard way: a hung gate run holds the fixed
  port, and the next run silently talks to the STALE server with old client
  code — if the ui gate times out at random checks, look for an orphaned
  `server/index.js` before suspecting the client.

## Playtest 8 additions (2026-08-23, D61)

- 16x world: `scale.figure` 0.0625, default zoom 6 (range 3–70); ALL HUD
  rings scale with zoom (`ringZoom`), the agent's additionally with the
  figure. Clutter/lamps/beams re-proportioned; dropship approach 8 cells,
  cruise 3.5 — the drop-in flight is finally something you watch.
- The four walking positions (`models.walkOffset`, pure, tested): nearest of
  {left sidewalk, left lane, right lane, right sidewalk} to the line toward
  the destination; the scene slews toward it. Render-only, in-cell — honest
  at the cell granularity the engine plays at.
- NPC refusals speak IN the dialogue: reject reasons for dialogue/shop
  commands map to in-character lines shown in the greet slot for 5s
  (`dialog.respond.*`); everything else keeps the technical toast.
- Every voluntary overlay (board, building) closes from a top-right ✕ —
  44px, so the mobile gate measures it; the standoff deliberately has none
  (it is a forced choice). The building ✕ still SENDS exitBuilding.
- Pavement pads under every lamp post (an intersection corner has no
  sidewalk strip, and a lamp standing on asphalt read wrong).

## Playtest 8 review addendum (2026-08-23)

Patrols and rivals carry zoom-adaptive rings in their radar mark colours
(0.7x the agent's ring): at 1/16 figure scale an unmarked patrol is pixels
tall, and a patrol you cannot see is an ambush — the opposition doctrine
applied to the renderer. Both surfaces (diorama, radar) speak the same mark
tokens, so they cannot disagree about what a colour means.

## Playtest 10 — the title diorama (2026-08-23)

The splash carries a living attract scene (`client/js/attract.js`): the dark
city at street level and a 24-second vignette — an operative sneaks the
sidewalk, ducks behind crates while a patrol's cone sweeps past, captures a
rival (red flash) and walks the captive off. Rules it lives under:

- **Pure theatre.** Wall-clock driven, no server, no engine; the world's
  honesty rules do not apply. Theatre may cheat SCALE (actors play at twice
  the world figure scale so the story reads from across the room) — never
  colour: every material comes from the tokens and the models from the
  manifest, and `attract.js` is inside the D46 colour guard's scan list, so
  the splash can never advertise a look the game does not have.
- **The choreography is a pure function** (`attractScript(t)`), so the STORY
  is unit-tested without WebGL (`test/attract.test.js`): the hide really
  overlaps the sweep, the capture really happens, the loop seam is clean.
- **The stage is authored for the camera**: mass NORTH of the street only —
  the first cut put towers south and they stood between the camera and the
  entire vignette. The action strip sits low-left, clear of the terminal.
- **Battery rule**: starts only while the splash is visible, stopped by
  `show()` the moment any other screen takes over — same rule that stopped
  the main diorama drawing behind hidden screens. A broken attract must
  never block DROP IN (wrapped, surfaces via `fatal`).

## Playtest 11 additions (2026-08-23)

- **Exact arrival**: on the final stretch (within two cells of the
  destination) the drawn operative walks to the EXACT tapped point — both
  axes, any tile, clamped inside the destination cell (`ARRIVE_CLAMP`) — and
  the destination pin stands on that same point, so pin and arrival always
  agree. En route the sensible-side rule is unchanged. The engine remains
  cell-granular; this is the render layer keeping the player's intent.
- **Mission-target circles**: a dedicated `objective` mark (violet) for the
  beacon, world halo and the minimap's objective ring — distinct from
  `siteActive`, which tints the site MODEL — and all mission rings are SLIM
  now (a fat ring reads as a zone, a thin one as a destination). Pinned
  rings slimmed too, keeping their own mark.
- The attract scene honours `prefers-reduced-motion`: one composed still of
  the city instead of the loop.

## Playtest 13 (PT13-A/C/D/G)

- **The frame loop is rAF**, not the snapshot. Drawing once per 10Hz snapshot
  is what "completely jerky, lag skip" was. The simulation is unchanged; movers
  ease toward the latest snapshot via `smoothTo` and SNAP past 4 cells, because
  entering a compound is a teleport. Every per-frame slew is dt-based
  (`slewAlpha`) — a fixed factor would make easing speed a property of the
  player's monitor. `window.__smFrames` lets the browser gate assert that
  frames outnumber snapshots, which is the only machine-checkable statement of
  "it is not a slideshow".
- **Camera controls**: right-drag pans (`panDelta`, with the pitch
  foreshortening term derived rather than guessed), stored as an OFFSET from
  the followed target so the view still travels with the operative; a recentre
  control appears the moment the camera stops following. Rotation is FOUR
  quarter turns off 45°, eased — a fixed compass makes the two rear facades
  permanently unknowable, which in a stealth game is hiding the board.
- **Cover shops are standing landmarks** in both surfaces, not a burned-only
  ping; the radar draws them HOLLOW so they read as a different kind of place
  from the site tokens. Alerted patrols pulse and scale rather than only
  changing hue.
- **The capture overlay** appears only when NO operative is left on their feet,
  and offers the options that already existed: PAY BAIL (`CMD_PAY_BAIL`) and
  the D51 fold-with-nobody-left. The bail price comes from `bailQuote`, shared
  with the reducer, so the quoted and charged numbers cannot drift.
- **Typography is two voices**, token-driven (`--type-*` written at boot):
  a tracked uppercase display face for chrome, and the plain monospace body
  face for anything a player reads to decide — dialogue, journal, option
  labels, intro copy. Terminals keep the body face by FUNCTION: their dot
  leaders are built with `padEnd`, which only aligns in monospace.

## City Info (CI-1, owner-ruled 2026-08-28)

One panel, reachable from the splash and the field. It began with these five tabs and has
thirteen now (CI-2, CI-3/CI-4 below, SETTINGS from CF-8, HELP from CF-11).

| Tab | Owns | Source |
|---|---|---|
| FIRM | bank, reputation, recognition, tier, **progress toward the next tier** (D70a), cache at risk, standing | ledger + view |
| SORTIE | status, clock, contracts taken/completed/failed, burns, captures | **the client journal** |
| CITY | the city's name and glyph, world, season, day, light phase, districts, contracts, Firms deployed | briefing + live view |
| FIRMS | the rival roster | view, gated |
| LOG | the journal | client |

**Rulings encoded here:**

- **Rival intel is EARNED OR BOUGHT ONLY.** The roster carries name and tier —
  a Firm operating in a city is not a secret, and the informant has always sold
  HQ locations, so "somebody is here" was never the fogged part. A position
  crosses the wire only when `visible()` or `knownRivalHqs` says so. Gated at
  the VIEW, because a client cannot un-leak a field it was given.
- **The human/AI distinction is never disclosed.** `isAi` is not sent at all
  rather than sent-and-ignored.
- **No new hashed state.** Sortie figures derive from the journal the client
  already keeps, so nothing here touches the four places or churns a fixture.
  The trade is honest and printed on the panel: those figures are per SESSION.
- **Live numbers beat the briefing.** `briefing` is sent once at welcome and
  never updated; reading `activeFirms` from it made the CITY tab contradict the
  FIRMS tab on the same panel. Anything the live view can answer, it answers.
- **`displayDay` is the single home for "what day is it".** `seasonDay` is
  0-based for the rotation maths; every player-facing surface adds one, so the
  season clock and `gameClock` cannot disagree.

### CI-2 (2026-08-29): the legend, and the board folded in

Tabs are BOARD · LOG · FIRM · SORTIE · CITY · FIRMS · LEGEND, ordered by how
often a player reaches for them; BOARD opens by default.

- **Panes are shown and hidden, never rebuilt.** The board's lists carry live
  buttons and in-place progress bars maintained by `renderBoard`/`renderActive`
  under their own change signatures. Regenerating them with the panel would
  destroy each button between mousedown and mouseup — the playtest-5 defect that
  made ACCEPT do nothing for a whole round. The `ui` gate's "a contract row
  outlives 15 world ticks" check is what proves the move kept it safe.
- **The legend is DERIVED from `tokens.marks`.** `LEGEND_GROUPS` carries only
  grouping and order (editorial); coverage is asserted against the token table,
  and `LEGEND_EXCLUDED` must give a reason for anything left out. A new mark
  fails the test until it is placed. Swatches read the same table the renderers
  read, so the legend cannot disagree with what it explains (D46).
- Legend entries EXPLAIN rather than name — "Sensor beam, dark. This is the
  window to cross" is the mechanic in a line.

### CI-3/CI-4 (2026-08-30): kit, places, districts, history

| Tab | Source | Note |
|---|---|---|
| KIT | view (`credentialTier`, agent) | `credentialTier` was **not in the view at all** — a badge bought from the vendor was invisible while 8f gated the work behind it. Items are deliberately absent: the engine has no inventory model (items are used by slot, never owned), and a panel inventing one would describe a game that does not exist |
| PLACES | view (`buildings`) | Nearest first, **distance only** — a bearing would start doing the radar's job from inside a menu. Newly worth having because Q50 took safehouses from 4 per city to 24 |
| DISTRICTS | view (`districts`, `board`, `holdingSites`) | D20 holds untouched: the band always, the exact number only where the view had already decided intel was bought |
| HISTORY | ledger, via the briefing | The ONLY panel needing persisted state. Zero rows are kept — "Surveillance 0" is a fact about how somebody plays |

**Rank is "yours, not theirs"**: the engine sends a position and a count, so no
rival reputation crosses the wire.

**A row value may be an interpolated catalogue entry**, and `t()` fills a missing
arg with an EMPTY STRING — so a dropped interpolation leaves a hole, not a
visible `{0}`. `cityRow` forwards args, and the `ui` gate reads the standing row
and asserts it keeps its numbers. A unit test that formats rows with its own
helper stayed green under mutation, because it was not reading the renderer.

## See yourself walk, open the street (CF-0, CF-1, CF-2, 2026-12-25; D75)

Built from `specs/10_reference_city_feel_plan.md`. Client only.

- **One way to draw a person.** Everybody on foot goes through `drawPerson` in
  `scene.js`: eased to the reported place, turned the way they go, stepping with
  the DISTANCE covered (`motion.js`), standing on `surfaceHeightAt`
  (`terrain3d.js`), which answers for relief, kerbs, corners, paint and lawns. A
  figure at a fixed height is a figure with its boots in the ground. Indoor
  guards keep the engine's own facing, because their back is what a takedown
  needs. `prefers-reduced-motion` stops legs and bob.
- **The cut-away** (`cutaway.js`) drops building fragments between the operative
  and the camera while a building hides him. It cannot reveal what fog hides:
  the shader sees only its own fragment and his position, and whatever stands
  behind the wall is drawn from the view or not at all. Walls thin out grain by grain;
  smoke, which is transparent, simply gets thinner.
- **He stays where the tap was.** The walk to the spot inside the cell outlasts the
  engine's, which ends at the cell; standing, he finishes it and holds it, on every kind
  of ground.
- **Another city replaces the one on screen.** `setTerrain` is given whatever the server
  last sent and builds only when it differs: after a season change, and after a reconnect
  across one. What was built for the old one is freed.
- **Outlines** are a manifest flag. Only the operative and the people whose ring
  already shows through walls have one; a passer-by has neither.
- **Drawing offsets stay inside the cell.** Patrols and passers-by keep to one
  pavement (`pavementOffset`); anyone on a door cell is drawn at its street side
  (`doorFront`).
- **The pixel look** (`pixelpass.js`) is a setting in City Info (SETTINGS), off by default,
  kept per browser in `sm_pixel_look`.
- **The instrument** is `debugging/dbg_feel.mjs`. It draws real views with the
  real `createScene()` and counts pixels; `CLIENT_DIR` points it at another copy
  of the client for a before and after. Use it on every slice of the plan.

## The weapon in the hand (WH-1 client, 2026-12-25; S04, S08, S11, D75, D76)

`client/js/hand.js` holds the decisions (pure), `client/js/handlayer.js` the drawing.
**The engine answers, the client says it**: who can be hit and why not is `aim[]`,
what was allowed is `rejected`. The client works out no range, line or protection.

| Seen | From |
|---|---|
| A button for each item that is drawn (`#hand`): name, *holstered*, *ready* or *busy 0.8 s*, a bar running down. Press to draw, press again to holster, press the other to swap | `welcome.content.items`, `agents[].drawn`, `itemReadyIn` |
| A white line to whoever can be hit, with FIRE or STUN; a grey broken line to whoever cannot, with the reason. Somebody out of reach is marked within 5 cells, six marks at most | `aim[]` |
| **Tap a marked target to fire.** Sent for a blocked one too: the view may be a tick old, a refusal costs nothing | `useItem` |
| Line 80 ms, flash and light on the street 100 ms, spark 500 ms, whoever is hit leans back 300 ms, and a word: HIT, MISS, STUNNED, HIT: CONDITION n, THEY MISSED | `shotFired`, `agentHurt` |
| PROTECTED n S, and a green ring round yourself or a protected rival | `protectedTicks`, `rivals[].protected` |
| WITHDRAWING | `withdrawing` |
| Whether this world allows street attacks: splash, City Info, season change | `standing.streetAttacks` |

- **Under protection the first hostile press only warns** (draw, ENGAGE, a shot at a
  rival); the same press within five seconds does it (**Q94**).
- **Marks stay in reach.** A mark past the edge of the picture (his own close zoom, a
  corner of the map) waits at the edge, and beside the buttons, never under one.
- **The picture eases out while a weapon is drawn** (**Q93**, D77) and back on
  holstering: at least `camera.drawn.across` cells wide and `down` cells high, so 4.5
  across on a phone and 5.2 on a 16:9 screen, where the height is what runs out. A
  target at full range, standing or on a pavement, is then inside with 4% of the
  picture to spare from boots to crown, in all four views at 1280x720, 390x844 and
  360x640 (`test/client_hand.test.js`). Meanwhile the camera goes `overscroll` (1.1) cells
  past its usual stop at the edge of the map, so the same holds there, with 2% to spare.
  Not covered: a patrol on the corner of a crossing (its head).
- **The radar makes room while a weapon is drawn**: from 180 pixels to 11% of the width on
  screens over 600 pixels wide (`#world.armed`). At full size it lay over a target at the
  lower left. It shrinks rather than fades, because a faded map over a target spoils both.
- **The player's own zoom is never overruled.** It starts from what he sees, ends the
  camera's help until the next draw, and is still his after holstering. Zoomed out
  further than needed, nothing moves. Reduced motion: a cut, not a glide.
- **The disruptor says what it holds** (D95, CF-13): in the one line its button has, "ready 3/3" when it is full, "1/3, 18 s" while it loads (the
  seconds are to the next shot), "empty, 18 s" when nothing is left; the mark on a patrol says EMPTY then instead of STUN, nothing flashes, and a shot all
  the same is refused in a sentence (`reject.no_charge`). All of it from the view (`disruptor: { charges, of, nextIn }`); no number is written in a text. Its
  own two seconds after a shot show as "busy", as for every item, and while it loads the colour and the bar under it say whether it is drawn.
- **The suppressor is a button, not an item in the hand** (**Q92**, D77; `#suppress-btn`,
  beside CUT and BADGE). It shows while a rival on his feet is within the item's reach
  of an empty hand on the street, and no standoff is open (there it can only fail,
  Q82). The view sends no aim for it, so the client compares cells; whether it is
  allowed is the engine's answer: SILENCED, SAW YOU COMING, or the refusal in words. A
  protected rival has the button too, and the refusal says why. Under your own
  protection the first press warns.
- **Your own shot flashes at the tap**, before the server has answered, if the view
  says it will go (line clear, hands ready). The line, the spark and the word wait for
  `shotFired`, which does not flash a second time; a refused shot shows no hit.
- **Refusals are sentences.** `reject.<reason>` in both catalogues, for every reason
  in the engine's and the server's code; the test reads the code. Anything unknown
  gets `reject.other`. Why a contract failed is a line too (`failed.<reason>`). No raw
  reason reaches the screen.
- **Turned away at the door** (no room, or over a limit; S11): there is no city to show a
  toast over, so the splash says it (`#refused`) and DROP IN is off until a welcome.
- With a weapon drawn a double tap walks and does not ask for HURRY.
- **Reduced motion**: no flash, no light, no leaning; the line stands for 600 ms.
- The buttons and the words over the picture are kept and only their text changes.
- `npm run ui` draws, is refused, holsters; then a second Firm joins over its own
  socket, walks up under protection, draws, is hit, and has the suppressor tried on it. `debugging/dbg_hand.mjs`
  photographs a staged street with the shipped page and the real engine.

## Playing in another tab (2026-12-25; D78/Q100, Q99)

- `#elsewhere` is a screen like the splash: shown and hidden, never rebuilt. It comes
  up when the server says `seat_taken`, puts the city, the zone picker with its
  countdown, and City Info away, and has one button. No animation, so nothing to
  reduce.
- **A tab that lost its seat does not come back by itself**, however its connection
  ends. `session.takeOver()`, called by the button only, opens a new connection. Until
  the welcome the button reads TAKING OVER; if the server is away it keeps trying.
- `session.elsewhere` is true from `seat_taken` to that welcome. Then the city if the
  Firm is in the field, else the splash: the other tab may have dropped in or left.
- Every other lost connection comes back by itself as before (500 ms, doubling to 8 s, and
  short again only after a welcome: a server may open a connection and refuse it).
- An event from a connection that is no longer the current one is ignored.
- The splash and the season change say how many people are here, in words
  (`splash.population`, `population.<band>`). No screen ever showed the number.
- `npm run ui` opens a second tab, cuts its connection, and takes over with the first;
  `npm run mobile` does the screen and the tap at both phone widths.

## Controls connected, notices shown (PL-0b, 2026-12-25; D75/Q66)

`client/js/controls.js` decides from the view which control is there and what its press
sends; the engine refuses, `reject.*` says why. The hostile presses are functions of
`hand.js` too (`handPress`, `standoffPress`, ...), so Q94 is unit-tested.

| Control | There when | Sends |
|---|---|---|
| CALL OFF EVAC, in the beacon's panel. EVAC itself hides while the beacon is up | the beacon is up, not in an emergency | `cancelEvac` |
| GIVE HIMSELF UP, in the panel of a man who lies there; asks once (CF-11) | the man he plays lies there and `lying.canSurrender` | `surrender` |
| HELP HIM UP | one of your own is down, at most a cell away | `rescue` |
| TAKE PRISONER; under protection the first press warns | a rival is down, at most a cell away | `capture` |
| GIVE UP on a running contract, asks once ("SURE?") | always, for every running job (Q115, S06) | `abandonContract` |
| I HAVE A RECOVERY CODE on the splash: a screen of its own, shown and hidden | always, also for somebody turned away at the door | `claim`; a reload on success |

- `session.claim` gets one answer for each code: the Firm, or `claimRefused` with the
  server's reason or `offline`.
- **Shown now:** CONTESTED and the number of rivals, on the board and on a running job (the
  view's `active` rows carry both, because a job leaves the board when it is taken); the raid
  countdown; a pact, with whom and how long, also in FIRMS; the worst alarm in sight, or of
  the site he works, or of the compound he is in; your standoff answer, and that reaching for
  a weapon gave it. The three answer buttons go off after an answer.
- **`briefing.news` is not shown as such.** It is written once, at the welcome, and is old
  after a sortie; its two counts are on the splash already. The splash names the hot
  districts from the live view instead, by band, from the second visit on. The news carried
  each district's exact heat to everybody (D20); it does not now.
- **Firms** are called by the name the view gives, else "FIRM n" in the player's language.
- **A phone held sideways, or any low window**, gets the splash in two columns, so that the
  code shown once is inside the screen; there the lines at the left of the HUD stand side by
  side. The rest is laid out for a sideways phone since CF-8.

## Another city, another Firm (SV-2, 2026-12-25; D80/Q106, Q108)

- The splash names the player's own Firm. It printed the number.
- The end of a season says which Firm he has now (`season.newFirm`). `seasonRotated` comes
  before the `welcome` that carries it, so the line appears with the second.
- `briefing.sortieLost`: the city was begun again while he was in it. The page leaves the
  empty city for the splash, and the splash says so (`splash.sortieLost`) until he lands.
- **Which district a cell is of** the welcome says (`districtMap.owner`); `session.js` puts it on every view and `districtUnder` reads it. Until CF-16
  it was the nearest core, which beside a border is now and then the neighbour's (108 of the 4096 cells of 4711): heat pill, lockdown advice and
  the counts of the DISTRICTS pane were the wrong district's there. `test/page_cf15.test.js` holds page and engine together for every cell of four cities.
- **A new era announced (Q185, CF-15)**: `briefing.newEra` is `{at, isDay, leftMs}` or null. `#new-era` on the splash says when it comes, that
  sorties end and their caches are lost, and that bank, tier and paid upgrades stay. An hour is said in the reader's time zone, with its name; a day
  is the operator's day everywhere. It goes by itself when `leftMs` is over: the server's clock counts, not the browser's.
- A restart in which the city goes on needs nothing: the socket comes back by itself, and he
  stands where he stood, protected for two minutes (S10).
- `npm run ui` goes through all three with a real server.

## The layout (CF-8, 2026-12-27; D81/Q117, D84, specs/10 4.3 and 5.6)

**The rule: nothing lies over a control, over the radar or over the operative.** Not in any
state, on two phones, upright and sideways, with and without a notch, in both languages.
`npm run mobile` measures every pair; `debugging/dbg_layout.mjs` photographs the same states.

| Place | What | Why there |
|---|---|---|
| Top row | detection, heat, day or night · the mission and its objective · bank, cache | only read. Upright the mission has a second row |
| Left stack | stance, hand, then notices: withdrawing, what is at the door while he is in a house, protection, alarm, raid, pact | what he does himself. The most urgent notice first. On a phone the raid and the pact are short and two share a line, so that all five have room above the radar |
| Right stack | camera (2 rows; the place for "back to him" is kept free), CITY INFO, what this place offers, EVAC or the running beacon | what the city offers |
| Lower left | radar, 180px, 116 on a narrow screen, 108 on a low one, less with a weapon drawn | |
| Lower edge | what a lost connection means, toasts, the standoff under them | below him |

- **Panes.** Wide window: at the right, inside the right stack. Low and wide: the building and
  the custody between the stacks; City Info over the right half, and the right stack goes away
  meanwhile; on a phone held sideways the building has the right half too, and the buttons stand round its room (IN-5, below). Upright: from below to just under him; the radar and the offers go away
  meanwhile. On the splash City Info is alone and what is behind it is `inert`.
- **He is never behind a pane**: `panes.js` says where the free part of the picture is, and the
  camera stands him in it (`shiftPicture`), so taps and marks go on fitting.
- **A standoff puts City Info away**: ten seconds to answer. Its buttons do nothing for the first
  0.4 s, for a finger that was on its way to something else.
- **City Info's tabs are one row that scrolls**, 44px high, the chosen one always in sight with a
  piece of the next. Chosen over groups because a group is a second press on the way to the
  board, and over rows because they took 200 of a phone's 290 pixels. A desktop window has
  room for all of them. SETTINGS is the last: pixel look, rain, advice, sound, the list of keys.
- **Safe areas**: every edge is `--at-l/-r/-t/-b`, which is .5rem and the phone's own inset.
- **Toasts** (`toasts.js`): one at a time on a low screen, two elsewhere. The others wait, and
  while one waits a toast stays 1.6 s instead of 4. The same text is not said twice. With a weapon
  drawn they stand low, at the right or high: the first place that covers nobody he can hit.
- **A button says**: ready, busy (sent, no answer yet), asking (the first press only warned, Q94),
  refused (a red edge and a shake; the toast has the reason), switched off, or it is not there.
- **Zoom steps** are tokens (`camera.steps`: 1.5, 2.5, 3.5, 5, 8, 14, 24, 40, 70 cells across). Wheel,
  buttons and keys go to the next one that looks different; a pinch follows the fingers and
  ends on the nearest. The picture glides there. Until he has chosen, the first step
  that shows 3.5 cells across and 1.9 down: 3.5 on 16:9, 5 on a phone of 844x390 or an ultrawide
  screen. **An upright phone starts at 2.5** (D99, Q194; `camera.default.upright`: narrower than 0.7 of its height), where a
  person is 22 pixels high and not 16. It goes as far out as before. With a weapon drawn it shows 4.5 as ever, because a target at full range has to be in it. What he chose stays, through drawing and turning the phone.
- **The radar shows the frame of the picture** at its true size, in `marks.viewFrame`.
- **The legend's swatches have the shape of the mark** (dot, ring, line, dashes, frame, triangle,
  diamond, square), because several marks share a colour.
- **Keys** (`keys.js`): a key presses a button and does nothing while the button is not there, so it
  can never do what the page does not offer; what has no button is under "Playing without a pointer". Listed under
  SETTINGS and with `?`, where there is a mouse or a key has been pressed; never in a
  catalogue line. Printed on the buttons where there is room ("Room for the keys"). `M` is the sound.
- **Focus** goes top to bottom, left to right; into a pane when it opens and back when it closes.
  Districts are buttons too.
- `--type-display-tracking` cannot be overridden in the stylesheet: `main.js` writes it on the root
  element. Small screens set `--tracking`. (The rule for phones had never worked.)

## Playing without a pointer (CF-9, 2026-12-27; D86/Q145)

The whole game goes with keys alone; `npm run ui` plays a sortie that way and counts that no pointer was used.

| Key | Does |
|---|---|
| Arrows | move a mark over the ground, cell by cell. In the drop-zone picker: district to district. On the tabs of City Info: tab to tab |
| Enter | sends him to the mark; fires at the target Tab has chosen; else the main button of the screen |
| Tab, Shift+Tab | with a weapon drawn, from marked target to marked target; past the last one on to the buttons |
| Esc | takes the mark away; else closes the panel, leaves the building, leaves the code screen |

The other keys stand for buttons (`keys.js`; the list in SETTINGS is made from the same table, and a test
fails when the page listens for a key that is not in it). `J` gives up the first running job, `O` opens the code screen,
`U` lets him give himself up, `Q` (and Enter) closes a piece of advice.

- **Up is up on the screen, in all four views.** The camera looks along the diagonal of the grid, so the four
  neighbours of a cell are up-right, down-right, down-left and up-left, and every arrow has two to choose
  from: the one he can walk on, else by turns, so that a held arrow goes straight. The opposite arrow takes
  the last step back. Two arrows in turn go along a street (`keymark.js`).
- **It sends what a tap sends** (`move`, `useItem` through `fireAt`), with the same warning under protection.
- **It shows nothing the view does not**: the module is given the ground and no view, the scene draws the mark
  alike whoever stands there, and the targets are the marks the engine's `aim[]` has put in the picture.
- The mark is `marks.keyMark`, a square among rings, in the city, in a compound and on the radar. It is there while the
  picture has the focus.
- **It is the size of a figure and not of a cell** (CF-10): a side is 0.28 of a cell, half as much again as he is high, and never
  under 16 pixels. The frame round the target that Tab has chosen is as large.
- **The camera keeps him and the mark in the picture** (CF-10), both in its open part: 55% of it across, and down all but the 56 pixels of the top row and 12
  at the lower edge (CF-12; it was 68%, which in a window of 640x360 took the picture out to 7.2 cells for four presses upwards, now 5.9), less where a
  pane is open. It moves no more than that takes, past the edge of the map if need be, then goes further out, and glides back when
  the mark is gone. **Where both cannot be had the mark wins**, because Enter sends him there, and he is on the radar. That is so
  when the player has zoomed himself with the mark out (his zoom wins, Q93, until the next mark), and past eight cells across, or in a window
  over 640 pixels wide one cell for each 80 of them (CF-13, `farthestOut`): further out he is a dot. It was 70 cells before.
- The first advice after a landing names the keys, where there is a keyboard. It and the list are the only places that do.
- **Focus**: every screen begins at its main control, City Info at its tab, a building or the custody at the panel and
  not at its first button (an Enter may have been meant for something else). It goes back to the picture. A list that is
  made anew gives it to the button that has come in the place of the old one. Only for whoever used a
  key last. It is always outlined, and nothing holds it.

### Room for the keys (CF-10)

A row or stack of buttons has its keys printed on it when every word in it stays whole, on no more lines and in the same place on
its button, and the stack does not grow into the lower third of the window or upwards (the standoff would, over him). `keyhints.js` tries it on the page, with the keys and
without, whenever buttons come or go or the window changes; it knows no device and no screen size. All or none in a row. At 1280x720 and 1024x600 they
are printed, at 844x390 and 640x360 nearly none are, in both languages (`npm run ui`).

## A lost connection (CF-9)

- `session.lost` is true from the loss to the next welcome. The page says CONNECTION LOST. RECONNECTING with what the rules
  do for him (D31, Q89: two minutes, not out of a fight, patrols go on), grey picture, nothing blocked. On the
  splash and in the picker it is one line; the picker asks for new places when the line is back.
- A landing or the picker itself refused: the splash says why (`#refused`). A toast would have been said over a city that is not on the screen.
- **An order that goes nowhere is told** ("Not sent"): `send()` returns false.
- **A line that has died without a word**: a view comes ten times a second, so ten seconds of nothing (five looks, not a
  clock, or a busy page would hang up) and the page comes back by itself. The server's own ping needs nothing here: the
  browser answers it, and a connection the server closes is lost like any other.
- **A gap in the views** (a slow line gets only the newest, with all that happened; S11): after more than 20 ticks nobody
  slides through the city, the shots and words of the gap are not drawn, five messages at most wait, and each sound is
  heard once.
- **Another Firm than last time** (`session.firmNews`): the browser remembers which Firm he had in which season (`sm.firm`), because
  the server does not say it. The splash then says that he was away and his Firm went to somebody else (D86/Q143),
  or that the season gave him a new one, until he lands. On a page that was left open the empty city is left for the splash, and log, pins
  and notes of the old Firm go.

## Told by the view, and places in words (CF-9)

- **A site's alarm** is told when it goes up at a site he can see (`createAlarmWatch`), from `sites[].alarmStage`: the
  engine's `alarmRaised` and `alarmEscalated` name no Firm and reach no seat. The view cannot say whether it is new or
  only new to him, so the words do not either.
- A looted cache, a new tier, goods that fall and a surveillance pass say what they are.
- **No place is a pair of numbers.** A job, the custody: district and the walk to it. PLACES keeps to that (ruled: no
  bearing). The HQ of a rival has the direction too, north being up on the radar, and a mark on the radar: it was sold as
  "on your map" and was on none.
- **The arrow to the objective** points where it is on the screen (it went by the grid, 45 degrees off and more
  after a turn), lies on nobody he could shoot at, and neither it nor what is written at it lies over
  anything of the page or over him (CF-10): panes, the standoff, messages, buttons, the radar. It moves in, or goes; **then the line at the top says time and direction** ("1½ min walk south", CF-12)
  instead of district and time, and for three seconds more, so that the two do not swap for ever. `roundTheArrow` in
  `tools/layout.mjs` turns it all the way round in the gates.
- **Rings of places** (HQ, cover shop, pins) thin out for whoever stands in them, and go while a pane would cut them in half.
- **Distances are times to walk** (CF-10): "45 s walk", "1½ min walk", as he walks now, so SNEAK makes them longer. The rules
  give a cell no size in metres (Q156). The speeds are `tokens.walk.steps` and `laden`, held to the engine by a test, because the welcome
  carries none. In 120 walks through three cities the real time was 0.98 to 1.03 of what is told. From the HQ, at MOVE, when nobody is on the street.
- **Going inside is seen**: the figure walks through the open door, then the panel comes (`walk.doorSeconds`, 0.7); the engine has
  him inside at once. While he is in the doorway a frame in the colour of his ring stands round it, in front of every wall, so that it
  reads from behind too (CF-10). It is drawn for the player's own people only and says nothing that is not in the view. Nobody else opens a door: that would tell that somebody is there.

**Not built**: the name of whoever is first in the way (specs/10, 6.6), which the view does not hold; doors for other people (above).

**Reach** (what is claimed and what was measured):

| | State |
|---|---|
| Reduced motion | Legs, bob, camera glide, splash, signs, the aim line, the mark's camera and the door keep still; tested in part |
| Keyboard only | One sortie played with keys alone in `npm run ui` |
| Colour | Never alone. Words: detection, heat, alarms, job at risk, offer locked, the district that is chosen for him. A sign: "!" before an alarm, a bar under a chosen button. A shape: on the radar a patrol is a triangle, one put out a flat bar, a rival a diamond, a dead camera hollow; an alerted guard's ring is larger. How far a rival is noticed is not shown at all |
| Text | Nothing under 11 CSS pixels, measured in every state by `npm run mobile`. Two fingers enlarge the page wherever something is to be read; on the picture they are the game's zoom, and the page's again while it is enlarged, or nobody would get back |
| Screen reader | `<html lang>` follows the language. The city itself says nothing |
| Devices | Everything is measured in headless Chromium. **No phone, no Safari, no Firefox, and no GPU but one RTX 3090 through WSL** |

## Hands full, and nothing in the bank (RL-1, 2026-12-28)

- **Banner, beacon and arrow speak of the job he can go on with** (`jobAtHand` in `models.js`). With the goods of one
  job in his hands the others say "hands full: deliver first" (`active[].handsFull`, S06).
- "Without the goods the job starts again" and "He is out already: that job is over" are messages and lines in the log.
- The informant has a line of his own for somebody who knows every rival (S09). PAY BAIL with an empty bank says that there is
  nothing in it and that the cache does not count (S04).

## Hands, a mark for each, the shop (UP-1 and WH-3a, 2026-12-28)

- **The mission banner says how far he is** while he helps somebody up or takes a prisoner, and "YOUR MAN IS BEING TAKEN" to whoever's man it is.
  It is the place that shows work already, so no screen had to make room. HELP HIM UP and TAKE PRISONER stay in place, off, until it is over. A message says
  why it broke off; his own order needs none. Whoever has his hands on somebody keeps down, seen by all.
- **A tap fires at the person of the mark** (`fireCommand` sends his number). Two who stand together have their marks side by side
  (`apart` in `hand.js`), a thumb's width apart.
- **ENGAGE** says "Your weapon is out. Tap them to fire", and the panel says WEAPON OUT when the other has drawn. A broken pact is told to each side for what it is.
- **The shop** says under each upgrade what it does, and an owned one has OWNED in the place of its price and button. KIT lists them.
  Walking times with a load go by the harness (`places.js`).
- **The board** has what is owed above the five offers, as "Fetch your man". It scrolls inside City Info; `npm run mobile` looks at it with six of them.
- Beacon, arrow and pins go where the engine says (`goalX`, `goalY`, S06), and the page plays whom the engine names (`leadId`, S05).

## A man who lies in the street (CF-11, 2026-12-29; D92/Q163)

- **Panel `#down`** in the left stack, in the place of his gait and his weapons, which do nothing then: how long until the
  police take him (`lying.left`), who may come, GIVE HIMSELF UP. With hands on him it says that the clock stands. On a phone it has no title:
  the pill and the line at the top say DOWN and "he lies in the street". The button asks once, because custody cannot be taken back.
- **The state pill** says DOWN, and HELD in custody, never UNSEEN. EVAC, the way to the job, the arrow and, on that panel, alarm and pact are away.
- **Another of his men** who lies there while he plays this one is a line among the notices: YOUR MAN IS DOWN with the clock.
- **Why he is in custody** is a message and a line in the log for each of the five ways (`agentCaptured.why`).
- The custody pane no longer says that nobody is in the field: a second man may lie there.

## Where a job is (CF-11)

Under every offer: district, walking time as he walks now, direction from him, and where it leads on to (a courier's second
place). Two that read the same get "(1 of 2 there)": two jobs of one kind at one place differ in nothing else. The place is `goalX`,
`goalY` of the offer. Running jobs have their place too. Only the text of these lines changes
as he walks; the rows stay. Not on the splash: he is nowhere yet.

## A site is called by its place (IN-4, 2026-12-31; D101/Q211)

"Nightclub in Commercial, 45 s walk south" and not "Commercial, 45 s walk south". The seventeen names are `site.*`, the districts after them `in.*`, because Norwegian has another word there
("i handelsstrøket"). **Which place it is, only `placesOf` (`engine/places.js`; `kitsOf` in the page) says**: what is written, what stands on the street and what stands inside are the same, always, also when a place is
built that borrowed another one's furniture until then. The page has every site and every trait from the welcome, so the name tells nobody anything new.

| Where | What |
|---|---|
| Board, running jobs | Place and district, walk, direction; the second place of a courier by its name too |
| Line at the top | Place, district and walk. In a small window (480 high or 600 wide at most) without the walk, which stands at the arrow. Inside a compound: see *Inside a compound* (PI-1) |
| When the arrow has no room | Time and direction, as before (CF-12) |
| Alarm at a site he can see | "Alarm near you: nightclub in Commercial" |
| HQ, a man in custody | The district: no site, no name |

- **Two rows at the top, never three.** In a low window the job and the place share the first and the place gives way at its end. `npm run mobile` writes every kind of job, every stage and all 102 names into it, in both languages.
- **The legend says what the furniture in a compound is for**: a painted edge on the floor, with a thing in it (`LEGEND_COVER`). The engine sees him there from a shorter distance only, and nothing on the page had said so.
- Guarded by `test/site_words.test.js`.

## Advice (CF-11)

`steps.js` has 17 pieces, each of at most 125 characters in both languages, each with the moment it is for: landing, board, first job,
a patrol near, noticed, burned, lockdown, inside a compound, guests about him, pay in the cache, waiting for the ship, a rival's HQ, behind a door,
standoff, weapon in the hand, down, custody.

- **One at a time, each once in a browser** (`sm_steps`). Closed with OK, `Q` or Enter; or it goes by itself when its moment has
  passed and it was up for six seconds. Until then it stays, or it would flicker with a patrol at the edge of what is near. An urgent one
  takes the place of another, which then comes back; its button does nothing for the first 0.4 s, for the press that was meant for the other.
- **It blocks nothing and covers nothing.** In a pane if it speaks of one (building, custody), else the first free place of: at the
  bottom, over his head, across the screen over the radar, lower right; upright the third first. Free means no control, line, message,
  target or himself under it. Where there is none it waits, and is not used up.
- **Again**: the switch Advice in SETTINGS, off and on. **All of it** stands under HELP in City Info, on the splash too.
- It tells nothing that is not in the view: `when` of each is a question to the view.

## Said now (CF-11)

- **The beacon** says why it stands: away from the HQ, or indoors (Q166).
- **A contested post**: "contested: over without pay in 2:41" in the line at the top (Q164); a message when it is over, and to the rival who stands there
  what his standing there does.
- **A raid**: that it is over, on the HQ or on a post, or that they got what they came for. **Looting**: to whoever emptied a tent, how much; it sounds like a gain.
  **Police** drawn to his post.
- **Inside a compound** the line at the top says the next thing to do ("go to the ring", "stay in the ring, unseen", "leave by a door"); which of them, *Inside a compound* below says. The
  message that he has the goods was gone in four seconds and "work the site" stood there for good. With the goods in his hands the
  ring at the objective is gone, also when the room has been filled again for another job.
- **The shop** says BUY. It said ACCEPT, and in Norwegian "TA OPPDRAG", take the job.
- **In custody** and while he has his hands on somebody no way to a job is shown.
- **Upgrades** last the season: in the shop, in KIT and at the end of a season. The cache is looted, not "lost if the HQ falls".
- The line at the top has two rows on a phone held upright, whatever the job and the language: job and place, then what to do.
- **Reduced motion**: the doorway he uses stands framed for the same moment, still; he is in or out at once.
- BEGIN is there for the compound the engine names (`compoundHere`), where two sites lie side by side.

## What can be read, and what is said (CF-12, 2026-12-29)

- **Lists have columns.** On the board, in a shop and in custody the pay or price and the button stand in one column each for the whole
  list (a grid of the list, `subgrid` in its rows), figures of equal width. ACCEPTED, LOCKED and OWNED are labels in the column of the button.
- **What he cannot have is quieter, not faded.** A row that was too dear or locked had 45% of its strength. It has the dim ink of every
  remark now, the price keeps its colour, and the row says how much is missing ("40 more needed"). A test keeps `opacity` out of rows.
- **English was read once for a new player.** The line at the top says what to do ("go to the site and press BEGIN", "stay here and work"), a
  *credential* is a badge everywhere, a guard is knocked out, not "taken down". The legend explains in plain words.
- **The log keeps** that a raid was coming and that the police came to his post; both were messages of four seconds.
- **Which way a patrol looks is shown and said (era 16)**: the triangle on the radar turns with it, called out or not (then larger, pulsing and in its ring);
  one that lies stunned is a flat bar in `marks.patrolDown` that points nowhere (CF-13), and the advice is to pass behind its back.
- **A message lies over nobody, weapon in hand or not.** The page used to look for a free place only while his weapon was out. The longest warning
  in a standoff, on 640x360 with a notch, lay over him and over CITY INFO. The line about the connection counts with it, because messages push it up;
  the right-hand place keeps clear of the dock. `mobile` puts that warning up every time (`__smSay`).
- `debugging/dbg_told.mjs` plays the emptied tent and a raid with both ends on two pages against the real engine; that a Firm is another one
  after a week is in `mobile` ("a splash that says that his Firm is another one now").

- **The city steps back while he reads (NV-7, D97)**: round City Info, a building or the custody panel the picture is darker
  (`#pane-shade`, under everything of the page), and the city's sounds are at 0.45 (`sound.behindPane`). Not the splash, not a standoff.
  The dark ends 40 pixels or more before he stands (`paneShade`), so nobody walks up to him in it. Steps, sirens, shots and warnings keep their
  loudness: they are on other buses. It is a shadow that stands still, not a blur. A panel has a thin cold upper edge; the open tab glows a little.
- **In a house he sees its room and not the street (IN-5, S15)**, so the first of the notices says what goes on within five cells of the
  door: SHOTS OUTSIDE (for 4 seconds), PATROL ON ALERT OUTSIDE, A RIVAL IS OUTSIDE, PATROL OUTSIDE; the worst alone, only while it is so
  (`createDoorWatch`). It is made of the view, so it says no more than the radar, which a phone does not show there. A man inside sees nothing
  himself: what is known comes from his HQ or another of his men, and without them no line stands there, which does not mean that nobody is outside.
  An encounter puts the street back. In a room the zoom is the room's own, dragging does nothing, and the four views turn it.
- **On a phone held sideways a house's menu has the right half (IN-5)**, the box City Info has there, and its room the left one. Between the stacks, where
  it stood, the room was a strip beside it with a third or more of it under the menu and the controls. When: at most 480 pixels high, 560 to 1099 wide (`isAside` in `panes.js`, class
  `menu-aside`): as low as every other rule for a low screen, as wide as a pane stands between the stacks at all. Under 560 half a screen has no
  room for the controls, and an upright phone, a tablet and a window are as they were. Custody stays in the middle: it has no room behind it.
  Round the room stands what is of use in there: his gait and CITY INFO above it, zoom in its lower left corner, turning in the lower right one,
  the way out on the menu. As on an upright phone the radar is put away (the line about the door says what is there) and so is EVAC, because the ship's clock stands
  while he is inside; once it runs, its panel with CALL OFF stands under CITY INFO. The line about the door has one row there, two beside that panel.
  Messages come up above the buttons, the line about a cut connection below them, and the room makes way for that one.
- **The ship is on its way and a pane is open where there is little room** (class `pane-tight`: an upright screen, or `menu-aside`). CALL OFF can always be
  pressed: nothing lies over it, no pane and no message. Upright, its clock and CALL OFF are a strip across the picture under the top row, gait and
  CITY INFO are one row below it, zoom and turning one row over the pane, and messages stand to the right of those. At 700 pixels high and less the pane begins 4.2rem lower
  meanwhile, or the notices have no room beside a notch.
- **Another man of his is stopped while a pane is open there**: the answers go across the picture just over the menu, or beside it, the three in a row. The ship's strip with CALL OFF
  stays, the notices stay, the menu and its way out stay. Gait, camera and CITY INFO are put away until it is over: none of them answers.
- **A phone held sideways of 560 to 600 wide has the layout of the other low ones**, not that of a narrow upright one. Not a screen of the gate. At 340 high and less
  the zoom buttons go while the ship is on its way (two fingers do the same), or CALL OFF is below the screen.
- **A district too hot to come home to (CF-15)** is said there too, after the patrol: whoever is burned is taken from heat 3, and an AI
  Firm pays no bail then. The view tells everybody of a lockdown (4 and more); of heat 3 it tells only a Firm that has paid for the
  number (D20), so to others nothing is said at 3. Which district the HQ is in: below. The room for both sentences is kept from the start.
- **A patrol at his door (Q176, CF-13)** is said beside PAY BAIL while one that is not stunned is within eight cells of his HQ
  (`DOOR_CLEAR`, the distance at which an AI Firm would not pay either; the HQ sees ten). He may pay all the same. It is one element for as long as
  the page lives (`role="status"`, and the button is described by it), so nothing is built anew when a patrol comes or goes, and its room is kept from
  the start, so no button moves under a finger. Said only while he can pay. A district in LOCKDOWN, which an AI Firm waits for too, is not said here.
- **A job that he has just taken is in sight**: the list goes to its top. With the offers scrolled by as little as 8 pixels it had come in above the edge, unseen.
  In a pane under 30rem the job has the width of its row and its two buttons stand below it.

## The gates, walked side by side (CF-12)

- **A walk** needs nothing from another one: it has a server, a port, a ledger and a browser of its own (`tools/crew.mjs`). `ui` has eight,
  `mobile` eight (six screens and languages, a later visit, somebody who is turned away). The ports are the gate's own and those after it.
- **At most four at once**, fewer on a busy machine, never under two where there are the cores; `WORKERS=1` for one after the other. `ONLY=keys npm run ui`
  and `SCREEN=<name> npm run mobile` for the walks with that in their name: the last line then names them and does not speak for the gate, and a
  word that is in no name ends with exit 1 (CF-13).
- **Its own server or none** (CF-13): a server is given a word of the gate's as its commit, and nobody has answered until `/version` says that word. One
  that stops by itself fails the walk. Ports: `smoke` 8977, `ui` 9010 to 9017, `mobile` 9020 to 9028, `gallery` 9030; a test keeps them apart.
- **An error the page catches itself fails the walk** (CF-13, `tools/caught.mjs`): `fatal()` shows it in the red bar and throws nothing. Every page of a
  context is watched for the bar, also for one that a reload takes away.
- **`mobile` holds the exact number of its looks** (`LOOKS`, 85 in English, 83 in Norwegian), and every state that a check hangs on must have been
  visited: a state renamed on one side used to take its checks along in silence (207 became 204). A new state means a new number, on purpose.
- **What fails names its walk and hides nothing**: a walk that breaks keeps what it found and the others go on; one that hangs is given up after 15
  minutes; one that made no check has failed.
- **Two fingers, in the gate**: where the enlarged page lies when the fingers leave it depends on how busy the machine is, and at five times its size it can show the pane and nothing else. Then the check pulls it along with one finger until the picture is under both, as
  anybody does (IN-4). A page that does not get small again still fails, and the walk goes on at its own size.
- Scenes that only the page's gates need are in `tools/stage_door.mjs`, which brings `tools/stage.mjs` with it.
- **No picture is painted where only the layout is asked** (`withoutPictures`): the scene is built, moved and measured, WebGL's drawing calls do nothing,
  25 frames a second at most. `DRAW=1` paints all the same. `smoke`, `gallery`, the look set and the probes always paint.
- `node debugging/dbg_reference.mjs reports/reference-<era>` photographs every state the gates walk through at three sizes, with districts, compounds and
  action, seven folders and a sheet of each. Painted for the photograph alone (`paintNow`).
- **Nothing waits a fixed time** that could wait for its reason; `standsStill` measures when nothing moves and nothing fades in any more.

## One Norwegian word for each thing (CF-11, 2026-12-29)

`no.json` had two or three words for the same thing, and one of them was often the wrong trade: a *dekkbutikk* sells tyres.
`test/norwegian.test.js` reads this table: nothing in the column "Not" stands in any Norwegian line, and where the English
line has the word on the left, the Norwegian one has the word beside it. A new thing goes in here first.

| English | Norwegian | Not | Why this one |
|---|---|---|---|
| operative | agent | operatør | An *operatør* works a machine or a switchboard. The word of the trade, and of D8, is agent |
| hq | base | hovedkvarter, feltbase, hk, hq | One short word that fits a button, a pill and a sentence. The *hovedkvarter* is where the Firm's directors sit, not a tent for one evening |
| dropship | landingsskip | droppskip, transport | *Dropp* is the English word. This one says what it does |
| reputation | omdømme | anseelse | The everyday word for what others think of a firm. Where he stands among the Firms is *plassering* |
| recognition | anerkjennelse | gjenkjennelse | *Gjenkjennelse* is what a camera does with a face |
| cover shop | forkledningsbutikk | dekkbutikk, dekke | It sells disguises. *Dekk* is a tyre, and *dekning* is what he hides behind |
| contract, contracts, job, mission | oppdrag | kontrakt, jobb, redningsjobb | People are given an *oppdrag*; a *kontrakt* is signed with a phone company |
| sortie, deployment, undeployed | tokt | utplassering, utplassert, utrykning | One trip out and home again, which is what a *tokt* is. *Oppdrag* was both a job and the whole trip |
| cache | lager | forråd | Known to everybody, and short enough for the pill at the top |
| safe house | skjulested | tilfluktssted, tilfluktsrom | A *tilfluktsrom* is a bomb shelter |
| cubby hole | krypinn | smutthull, avlukke | A small place one creeps into. A *smutthull* is a gap in a law |
| badge, credential | adgangskort | skilt, arbeidspass, entreprenørskilt | What hangs round the neck and opens a door. A *skilt* is on a wall or on a car |
| raid, raiders | angrep, angripere, angriper | raid | The everyday word exists |
| heat | uro | varme, varmt, press | *Varme* is a translated idiom. A district that is *rolig*, *spent* or *urolig* is one scale |
| stance, stances | gangart | holdning, stilling | How he walks: SNIK, GÅ, SKYND. A *stilling* is a job one applies for |
| evac | evakuer | evak | As on the button. The advice said EVAK, and no button did |
| banked | banken | banket | *Banket* is beaten up |
| extracted | hjem | hentet ut | *Uthenting* is one of the kinds of job. He himself goes home |
| compound | anlegg | kompleks | |
| standoff | konfrontasjon | dødvann | |
| custody | varetekt | fangenskap | |
| guest, guests | gjest | kunde, kunder, besøkende | In a shop a *kunde*, in a bank too, in a clinic nobody is one. A *gjest* is anybody who is there because it is open |
| closed | stengt | lukket | Of a place with hours, and of nothing else: it is shut and there are no guests. The board and the line at the top say it |
| lockdown | portforbud, full alarm | nedstengt, nedstengning | In a district *portforbud*. At a site and in a compound stage 2 of the alarm is *full alarm*: the place may be open all the same, and *stengt* is the word for one that is not |
| rival crew, rival crews | rival | rivaliserende lag, rivaliserende gruppe | It is a Firm, not a team |

## What the page audit found (2026-12-30)

- **The choice of a district says that it waits.** The list comes from the server. Until it is there: ASKING THE SERVER, after six seconds NO ANSWER YET, and the page asks
  again every 3 seconds while the screen is open, and after a reconnect. BACK (Esc) leads to the splash at any time. A chosen district says LANDING; a refusal goes back to the splash with its reason.
- A code that is typed in (`claim`) has 20 seconds, then it says that there is no answer. The first word of the server has 30. An order to leave, rescue or come home needs no such clock: it is seen in the next view.
- **The arrow to the job** (`--way`) stands on a dark plate and has a dark edge: at least 4.5:1 over any ground, white included, by arithmetic (`test/page_audit.test.js`).
- **A weapon has two lines, its name and its state**, where the left stack is narrow (`tightHand` in `main.js`): 3/3, and not "holstered 3/3". The button says the rest: it is pressed or
  not, and a screen reader hears it in whole words.
- **Advice keeps off him and his ring**, and finds its place anew as soon as the window changes, not a quarter of a second later.
- Guarded by `test/session.test.js`, `test/line.test.js`, `test/silent_line.test.js`, and the walk "a line that stands still, a phone that is turned" in `npm run mobile`.

## Which city this is (CV-1, 2026-12-31; D103/Q226)

- **The splash names the city** in the line that had the world's id (`splash.city`), and its glyph stands at the upper right of the terminal, beside the
  first two lines, which leave the room: the splash is not a line longer. Before the server has answered there is a dash and no glyph.
- **City Info, tab CITY**: name and glyph in the first row. The id of the world, which an operator asks for, is in the row below.
- Both come from `cityOf` (S15) with `view.worldSeed`, which every page is sent anyway. A name is the same in both languages. The glyph is the one on the large signs; it is decoration for a
  screen reader (`aria-hidden`), the name beside it is text.

## Guests (IN-8, 2027-01-01; D104)

| Seen | From |
|---|---|
| *"bank in Government, 40 s east · OPEN"*, or CLOSED, on the board and with his own jobs, in words | `sites[].open` |
| The stunner's button in a compound while there are guests; a guest in reach is marked STUN | `areas[].guests`, `aim[]` of kind `guest` |
| Who runs leans and has a ring with a beak that points where he runs (`marks.guestRuns`); who is stunned stands under the arcs that a stunned patrol has | `runs`, `stunned` |
| The line at the top says *among guests*; in a small window only that | `areas[].amongGuests` |
| What he saw, that he was stopped, and that the alarm was a guest's: a message, the journal, a sound | `guestAlarmed`, `guestStunned`, `areaAlarm` with `by` |

When a place opens, or the last guest has gone after it shut, the house is furnished anew. With the stunner out the picture eases back in a compound as it does in the street (`isDrawn` in `hand.js`).
Both gates go through it: `ui` from the board to a stunned guest, `mobile` the layout with one in reach (`guestHouse`, `guestNear` in `tools/stage_door.mjs`).

## Inside a compound (PI-1, 2027-01-02; the sixth audit)

- **One goal** (`goalInside` in `models.js`): the line at the top, the ring and the arrow all ask it, and a test holds them together. Who is there **to watch** is wanted at the ring until the pass is done, whatever
  he has in his hands: goods that come to him there are no message, no line in the log and no sound (`newsFor`), and in his kit they are "goods that lay here". Who is there **to fetch** is wanted at the ring until he has
  the goods, then at the nearest door. With no job of his there the line says "No job here · leave by a door".
- **The arrow is the street's**, with its rules (`overPicture`). Inside it goes by what can be seen: it is there when the ring, or the door, is out of the picture or under something of the page. Its words name what it points at,
  "ring: 15 s", "door: 10 s", by the speeds he has in there (`walk.inside` in the tokens, held to the engine's by a test).
- **Hours**: the line at the top says OPEN or CLOSED of the place he is in, and *among guests* after that. In a small window it is "restaurant · OPEN", or only *among guests*. It is written in full where there is room and never
  cut off: else the shorter text (`writePlace`). When the place opens or shuts round him there is a message and a line in the log (`createHoursWatch`). **The tables are cleared when the last guest has gone**, and the lights with them.
- **The nearest guest who runs and is not in the picture** has a mark at its edge, in the amber of his ring, with the words "guest runs" (`#guest-arrow`, `edgePlaces` in `panes.js`). One of them only; whoever can be aimed at has STUN at the edge
  already. The arrow to the objective makes way for it: on the smallest upright phone, if both lie up under the buttons, it is away until the guest is out. It is made of `areas[].guests` and tells nothing that the view does not.
- **The disruptor's shot is drawn** there as shots are in the street, by `guestStunned`. Everybody in a compound is drawn under a key of its own; `figureKey` says which one his is, and `__smFigure` and `__smRing` ask it, so messages, advice and arrows keep clear of him.
- **The words at a mark** are never cut off at the edge of the picture and lie under no button (`labelPlace` in `hand.js`).
- **Legend**: a guest who stands, and the sparks over one who is stunned (`LEGEND_GUESTS`); a passer-by in the street is never a target, a guest is one for the disruptor.
- `mobile` visits `guest-runs` and `closed` (`guestRuns`, `closesNow` in `tools/stage_door.mjs`); `ui` reads the line at 1024, 900 and 700 wide.
