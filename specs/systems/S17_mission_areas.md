# S17 — Mission Areas ("the minigames that are places")

*Status: AR-a + AR-b BUILT (2026-08-24, slices AR-1 engine + AR-2 client).
Compound scale ruled (D64): 24x16, guards 3 x sight 4, ring rows 8..h-6 —
both approaches (entry strip, wing doors) stay outside sneak sight, per the
8a doctrine. The 8f credential gate lives on the ASSET, not the door
(surveillance and saboteurs need no badge). The asset is there again when
the next job for it is offered (S06, era 12). Detection decay is shared with
the street (`decayDetection`, one home) and runs indoors at heat 0. An
alerted compound keeps stepping while empty so bail-out-and-cool works.
Client: compound diorama (area3d.js; which place it is and what stands
in it: S15, "Compounds are places"), BEGIN/LEAVE/TAKEDOWN/HACK
buttons, threshold fade, tap-to-move in area coordinates. CITY LIFE BUILT
(slice CL-1, 2026-08-24): engine civilians per the proposed numbers (8 per
district, flee radius 6, decoration doctrine guard-enforced - never
watchers, never emitters) and client-side hover-car theatre on the transit
lanes (pure tick-derived, unit-tested to stay on the avenue). Not yet
built: HQ-assault areas, guard credential lifts indoors, area retune
batteries (D42 order: opposition first). Revises D45. **Since:** no standoff opens
inside a compound and nothing can be drawn or fired there; takedown is the verb
(D76/Q84, closes AR-c's question). The crowd becomes a computed table in CE-2
(D75/Q68) and starts to react to drawn weapons in WH-2.*

## The ruling this implements (D63)

Playtest 12: "just waiting for extraction and surveillance to go up is no
good gameplay." Missions gain a PLAYABLE inside: a "BEGIN EXTRACTION" /
"BEGIN SURVEILLANCE" action at the site fades the street map and takes the
operative into a 3D mission area — sneak past guards, bloodless takedowns,
hack terminals to kill alarms. Inspiration: the stealth-game canon, with
this project's disable-only doctrine (D6).

**D45 is revised, not repealed.** D45's objection was to MODAL minigames
that pause a shared 10Hz world. The owner's own design dissolves it: mission
areas are LIVE SHARED SPACES — they run on the same world tick, and other
players (or AI Firms) can enter the same area mid-mission to sabotage or
help. Nothing pauses; drop-in/drop-out survives; the area is a PLACE, not a
screen. The long goal is the proof: a multi-team assault on a Firm HQ,
several squads inside one area on offence and defence at once.

## Architecture (the parts that must be true from day one)

- **Same engine, same tick.** An area is engine state: `areas[]` keyed by
  siteId, with its own small grid (authored template per site type,
  deterministic from world seed + siteId), guards, terminals, and occupants.
  `applyAdvanceTick` steps areas after the street layer. All the doctrine
  holds: pure reducer, fixed-point, disable-only, four-places for any
  positional state, hash-inert while empty.
- **Entry/exit are commands.** `enterArea` at the site (replaces the passive
  work timer for extraction/surveillance), `exitArea` at the area's door
  cells. An agent in an area is `insideAreaId >= 0` — off the street exactly
  like `insideBuildingId`, invisible to street-level rivals, but VISIBLE to
  other occupants of the same area. **`isOffTheStreet` in `engine/street.js` says so for every rule** (era `sm-era-26`, D108/Q245; list below).
- **Shared by construction.** The view gains an `area` block (the area the
  firm's agent occupies: local grid, visible guards/occupants/terminals,
  fog'd by area sight). Another player who walks to the same site and enters
  joins the SAME area state. AI Firms use the same commands — a rule the
  actor does not know is a rule nobody follows.
- **Detection continuity.** Being seen inside feeds the SAME detection
  ladder (unseen/noticed/burned) and district heat; a blown mission area is
  a blown street presence. Alarms inside are S16 alarms — terminals are
  junction-box cousins that suppress area cameras/alarm stages.
- **Takedowns are disable-only** (D6): a from-behind takedown puts a guard
  down exactly like combat does (crawl/recover applies); no deletion event
  can exist. Guards carry credentials (8e) — the lift mechanic works inside.
- **The street mission types keep their contracts.** The contract machine's
  stages gain an `IN_AREA` work stage for extraction and surveillance; the
  reward/effort pricing (D53) is retuned only after the areas play, per the
  batteries — not before (D42's lesson).

## The first slice pair (owner: "both at once")

- **AR-a Extraction area**: reach the asset through a guarded interior,
  carry it out. Toolkit: guard patrol loops with vision cones, two takedown
  spots minimum per template, one terminal that kills the area's cameras
  for a window, one alternate exit.
- **AR-b Surveillance area**: reach a vantage, stay unseen through a hold
  timer that TICKS ONLY WHILE UNSEEN — waiting becomes hiding, which is
  gameplay. One guard sweep crosses the vantage per cycle, forcing at least
  one reposition.
- **AR-c Shared entry**: second occupant support (help or sabotage), the
  occupancy view rules, and the standoff question inside areas.
- **AR-d Terminals & alarm depth**, **AR-e AI Firms run areas**,
  **AR-f the HQ assault** (multi-team, the long goal) follow.

## City life (same directive, separate track)

More patrols (done — 4/district, battery-verified), plus CIVILIANS walking
the streets minding their own business and scattering from trouble, and
sci-fi hover cars on the avenues. Civilians and cars are AMBIENT
world-layer life — spec question: engine entities (they can be seen by
patrols? they react to real alarms honestly) versus client-side deterministic
theatre (cheap, but a "person" the sim cannot see is a lie the honesty rule
has so far refused). Proposed: ENGINE-side lightweight ambient agents with
no detection participation except flee-from-alarms — visible to everyone,
never watchers. Needs its own slice and a Q ruling on density/perf.

## Answered (D64, 2026-08-24)

1. **Compound scale**: ~24x16 areas with outdoor courtyards between wings.
2. **Burned inside: play on** — detection inside escalates the area's alarm
   stages (lockdown pressure), never a fail-and-eject.
3. **PvP takedowns inside: YES** — a rival can put you down and leave you
   for the guards. That is what sabotage means.

## Ambient city life — proposed numbers (D64 delegated)

- **Civilians**: engine-side ambient walkers, `perDistrict: 8` (24 on a
  64-map — twice the patrol count, so streets read peopled), roaming street
  and plaza tiles on short seeded routes; they FLEE (hurry away from) any
  cell with an active alarm stage or a burn event within `fleeRadius: 6`;
  they are visible to everyone, never watchers, and never targets (D6 has
  nothing to say to them). Perf: one instanced figure class, same movement
  stepper as patrols. Since era 16 they stroll at 4 to 5 256ths of a cell a tick and run at 11 to 12
  (`data/pace.json`, S02): the pace of an operative who sneaks. They hide nobody; that is CE-2 at the earliest.
- **Hover cars**: 2 per district, transit avenues only, pure spline-riders
  at kerb-flying height with a headlight cone; despawn/respawn at map edges.
  Client-side theatre is ACCEPTABLE here (unlike civilians they never react
  to the sim) — deterministic from seed, drawn by the road layer.
- Both wait behind the mission-area slices unless the owner reorders.
- **Avenue density (noted 2026-08-27, owner: "note it for later")**: seed
  4711 has exactly ONE transit avenue, so its hover-car traffic is a single
  convoy. Guaranteeing >=1 avenue per axis is a citygen layout change (fixture
  re-pin, whole-city look change) — deferred until a playtest complains.

## Interior templates and camera (PT13-E, playtest 13 finding 6)

The compound is no longer one floor plan and is no longer framed whole.

- **Four templates** (seven since era 21, eleven since era 22, see the end), derived from the site's own type (`areaTemplateFor`), so
  the inside matches the marker you walked to. `SITE_TYPE_COUNT` has been 6
  since M1 and the street marker rendered all six faithfully since playtest 5,
  while the interior of every one was the same walled yard with wings.
  *These are floor plans. Which of the seventeen places it is, a club or an office, follows from site and district since 2026-12-31 (`13_interiors_plan.md`, S15).*
  - `AREA_WAREHOUSE` (cache, warehouse) — racking aisles, foreman's office.
  - `AREA_OFFICE` (vault, lab) — corridor spine, cellular rooms, short sight
    lines. Its objective room sits in the SOUTHERN half, which broke the AI's
    "stage then cross the ring" instinct until `mustCrossRing` was added.
  - `AREA_INDUSTRIAL` (relay) — open yard around a plant block, tank clusters.
  - `AREA_TRANSIT` (transit) — parallel loading bays, wide aisles.
- **`buildAreaGrid` returns the grid AND the objective together**, and takes no
  default template. Two readers deriving the compound from different templates
  would have the client drawing an office while the reducer paths through a
  warehouse — both correct on their own, with the player walking into walls
  that are not on screen. A forgotten argument throws. `areaGridFor(state, …)`
  is the one entry point everything in the game uses.
- **`grid.open`** is a flood fill from the entry strip. Passable and reachable
  are different claims and only one of them is playable.
- **Guard waypoints are legalised against the plan** (see the opposition
  doctrine in CLAUDE.md): passable, reachable, and outside guard sight of the
  objective. The objective room carries a SECOND door on a side wall.
- **The camera follows the operative at street `zoomCells`**, not fitted to the
  compound. The old fit put ~28 cells across a screen the street plays at 3.5,
  so every figure indoors rendered at an eighth of its street size — which is
  exactly the "scaled up at least 8 times" the finding asked for.
  `clampCameraRect` clamps per axis, because a compound is 24x16.

Compound DIMENSIONS are unchanged (24x16, `data/areas.json`): the apparent-size
complaint was the camera, and changing the tuned size would void the queued
era-1 battery baselines for no measured reason.

## Hands and goods (2026-12-28, era `sm-era-13`; D83/Q133)

**Whoever is there to watch the place leaves its goods where they are** (`onlyWatches` in `engine/goods.js`, era `sm-era-25`): a surveillance job here and no extraction of his own here. Whoever has no job here at all still takes them, which spoils somebody else's extraction.

The goods of a compound go only into free hands: whoever carries the load of another job leaves them where they are,
with no event. A load nobody asked him for he puts down first. They are in their place again when he loses them on the way
home, and for his own next job at that site once the first is delivered. Everything else in S06.

A takedown names whom it means (era `sm-era-14`, D83/Q134; S04), and the page's button takes whoever has the goods first, then a guard.
It is there only when the engine lists somebody it would take (`areas[].takedown`): a guard who faces him is not on the list.

**Side by side (era `sm-era-15`, FX-1).** Where two sites are a cell apart, GO IN leads into the compound of his own job (`compoundAt`, S06; `view.compoundHere`), and
inside one he is not at the other. A takedown lays its man at the door like anybody who went down in the street (S04): what he carried falls,
and his two minutes begin there.

## Floor plans of their own (IN-6, 2026-12-31, era `sm-era-21`; D101/Q212)

Seven places have a plan of their own, wherever they lie (office, club and restaurant since era 21; shop, bank, metro and server hall since era 22: IN-6b, D105/Q233); the other ten share the four above.

| Plan | How one knows the place | The objective | The guards' round |
|---|---|---|---|
| `AREA_OPEN_OFFICE` 4 | four offices along a corridor, a broken wall of cupboards, desks in the open floor before it | the corner office: a door to the corridor, one to the office beside it | round the open floor |
| `AREA_CLUB` 5 | one large floor with a free middle, four pillars, a bar on the long wall, booths on the short one, two back rooms | the manager's room behind the back rooms: a door to the floor, one to the back | round the dance floor |
| `AREA_RESTAURANT` 6 | tables in rows; behind them a kitchen, a store, the till's room | the till's room: a door to the dining room, one to the kitchen | through the dining room |
| `AREA_SHOP` 7 | five shelves one way with aisles between them, two of them too high to look over; single tills in a line before the way out; two more departments behind | the stockroom: a door to the sales floor, one to the next department | round the shelves |
| `AREA_BANK` 8 | a hall with pillars; the counter from wall to wall, open in the middle and at both ends; offices left and right | the vault, in the middle behind walls three cells thick: a door to the passage behind the counter, one to an office | round the hall before the counter |
| `AREA_METRO` 9 | two platforms with the track between them, and two trains standing on it; a row of columns along the platform | the master's room: a door to the platform, one to the next room | round both platforms |
| `AREA_SERVER_HALL` 10 | rows of racks one way, by turns to the ceiling and at chest height, a free aisle between any two | the core: a door to each of two aisles | round the hall, along the racks |

- **A plan is a picture**, `plans` in `data/areas.json`: 14 rows of marks and the guards' `rounds`. `layDrawn` in `areas.js` says what the marks are. A digit is a door that may be in one of several cells, a letter a group of
  cover that is there or not; the dice of the site choose, and lay the whole house one way round or the other. So no two offices are quite alike, and every one is checked (`test/floor_plans.test.js`).
- **Which place a site is, the engine says now**: `engine/places.js` (`placesOf`), the table that was the page's. The page loads the same file, the only one of the engine that the server hands out. It says nothing new to
  a seat: it reads the type, the cell and the district of the sites, which every seat is sent. The plan itself is sent to whoever stands in it, and the rounds to nobody (D45).
- **A site keeps its place** (era 24, D107/Q240): it looks at older sites only. The contracts add sites near a new HQ while the season runs, and before era 24 one of those could make a bank of a club, plan, front and hours with it.
- **The shared office's round goes inside** (era 22, D105/Q232): `officeRounds` in `data/areas.json`, through the hall and into one of its rooms. Before it went round the outside. Archive, clinic, laboratory and cold store lie on that plan.
- **The terminal** of a drawn plan stands on free floor. In the older plans it may still stand in a wall of the shared office or in cover (3% and 15% of sites); it can be used there, and that is left as it was.
- Only surveillance and extraction are played inside. A courier, a sabotage, an acquisition and a post to defend are at the site's cell in the street, and no plan touches them.
- **What is checked of every plan** (`test/floor_plans.test.js`, `debugging/dbg_area_ring.mjs`, `debugging/dbg_area_gaps.mjs`): the two doors of the objective's room look different ways; no floor is shut off and no door leads nowhere;
  the strip inside the way in is free; a waypoint is legal and not in sneak sight of the way in; from any moment there is a way in, to the objective and out again unseen, and a place to watch it from that no round sees.

## Guests who react (IN-8, 2027-01-01, era `sm-era-23`; D104/Q227–Q230) — `engine/guests.js`

| Place | Open (day is 0 to 1000, night 1000 to 2000 of the clock in S03) | Guests |
|---|---|---|
| shop, bank, clinic | by day | 4 to 8 |
| club | by night | 4 to 8 |
| restaurant | from the middle of the day's light to the middle of the night | 4 to 8 |
| metro | always | 4 to 8, by night 4 |

- **It can be heard** whether one of the six is open (IN-7, S15), and nothing of who is in it.
- **No other place has hours.** The board says OPEN or CLOSED of a job that is done inside one of the six, and of no other job.
- **They are there while the compound is awake, and for a minute after** (`stayTicks` 600, era 25): the last man out leaves them who and where they are, standing still, and whoever comes back within it finds the same ones.
  A guest who was running when the last man left gets out all the same, and the alarm goes up. After the minute the next one to come in finds others.
- **While it is open and quiet, others come** (era 25): up to the lower end of the band one guest at a time, 600 to 1800 ticks after the last (`refillTicks`), by the door. None comes while the alarm is up or anybody runs.
- When it opens with somebody inside they come in by the door one after another; when it shuts they walk out, and no alarm goes up.
- **Where they go**: the floor that one comes to from the street without going through a door; they stop at no spot from which the work at the objective is in their sight, nor at the way in. On the way from one spot to the next they may
  come past it. They block nobody. In a bank they stay before the counter, also where its openings are (era 25).
- **What a guest notices**: a drawn weapon, a man put down (a guard who lies there, or an operative at the moment he is taken down, seen from where he stood: he is thrown out at once), hands at work on the objective: the goods being taken, or the place being watched for a job. Within 4 cells (the longer axis) and with a clear line, and nothing else.
- **Then he runs** to the door, 4 ticks a cell: faster than MOVE, slower than HURRY. If he gets out, the alarm goes up one stage, unless the terminal keeps it silent. He runs on when whoever frightened him has left.
- **He never fights and nobody can hurt him** (D6). The stunner stops him for 300 ticks; then he runs on. It may be drawn and used in a compound, on guests alone, while there are any (S04).
- **Among guests** (`isAmongGuests`, S03): two or more within 2 cells who neither run nor stand stunned, no weapon drawn, not in a HURRY. Only those he has a clear line to count (era `sm-era-26`, D108/Q244).
- **AI Firms** have the same cover, and where they wait for the guards to turn away they go by the same function. They wait for no opening and keep to no hour: a place that is shut is as good to them as one that is open. They draw nothing in a compound, as before.
- **What a seat is told**: everybody in the compound sees the guests, whether one runs and whether one stands stunned, never where he is going or for how long (D45). A guest's number, and a compound's, says nothing about who was there before (era 25). `guestAlarmed` and `guestStunned` go to the Firms inside.
- **On the page** (S12, *Inside a compound*): the ring stands as long as the objective is where he is wanted, and for who watches that is until the pass is done. The house is furnished as open until the last guest has gone; a guest hides a ring on the floor as every figure does
  (`inRings` in `crowd.js`). When it is furnished anew the old house is let go of after the new one has been drawn: the card keeps its programs, and the picture does not stand still.

## Off the street, in every rule (GI-2, 2027-01-02, era `sm-era-26`; D108/Q245)

In a house or in a compound he keeps the street cell he went in from, and is not there. `engine/street.js` has the two functions: `isOffTheStreet`, asked by whatever reads a cell of the street, and `indoorsRefusal`, for an order that needs the street. `test/off_the_street.test.js` tries every rule from the street, from a compound and from a house, and finds any line in `engine/` that asks for one of the two without the other; such a line is listed there with its reason.

| In a compound, as in a house | Before era 26 |
|---|---|
| His burn does not raise the site's alarm in the street | It did, at every site near the door |
| He trips no beam over the door; stepping out into a live one he does | Anew in every cycle |
| A rival's tent near the door hears nothing, and he keeps his protection | Perimeter alarm, protection gone |
| He is no attacker at a Defend post there | The post was contested |
| He takes no pass from a patrol, cuts no junction box, enters no house, boards no bike, starts no evacuation: `agent_inside_area`, before anything that would tell of what is out there | All five worked |
| Goods for the tent are handed over outside | A tent within two cells took them through the wall |

**What stays, because it is meant:** work in the compound of a secured site raises that site's alarm, seen or not (S16, 8f); a burn in there heats the district and draws patrols to the door (above, "Detection continuity"); and being inside the compound of a site counts as being at that site for the job he has there.
