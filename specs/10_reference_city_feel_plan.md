# 10 — Plan: a street worth walking down

*Change plan, 2026-12-25, **ruled and partly built**. The rulings are D75–D108; where one of them and this
text differ, the ruling holds. **Built:** CF-0 to CF-16, CE-1, SL-1, AI-2, AI-3, AI-4, RL-2, IN-1 to IN-6c, IN-8, CV-1 to CV-4, WH-0, WH-1, the street guard WH-1b to WH-1f and WH-3a, and the look of `11` and `12`.
**Not built:** CE-2, CE-3, CV-5, WH-2, WH-3, WH-4. **The current plan is section 14.**  Sections 1 to 7 are the plan as written, with the
numbers of the day before the first slice; **section 8.4 says what was built instead, and section 12 has the
rest: what was built since, the order of what is left, and the list before a public deploy.** Follows
`09_reference_squad_city_lessons.md`, which compared the whole game; this one covers the feel of the
map, walking, scale, look and weapons handling. Measured against `sm-era-4`, commit `9c57c32`, after
the wall fix `a9e7443`.*

**The request (owner), verbatim:** "write up a plan to change shadowmandate to a look and feel, and
gfx scale close to syndicate, and similar weapons handling, but the important aspect is the feel of
the map and walking around in a cyberpunk universe".

**How it is read here.** As in `09`: own name, world, Firms and art. What is taken from the 1993 game
is proportions, densities, timings, rendering methods and handling rules. No map, name, sprite,
palette, sound or interface art is copied or imported. D8 bans the title from shipped artifacts;
below it is "the reference".

**Sources.** `[R15]` = document 15 of the analysis in `gameanalyzer/syndicate/`. `[M]` = measured for
this plan (section 10 says how). Other facts name a file or token. Reference timings are calculated
from its code; nobody ran it.

**Units.** A person is the ruler: 0.182 cell here (1.455 units x `scale.figure` 0.125), 0.79 tile
there (31 of 39.2 pixels `[R15]`). So **1 cell = 4.36 reference tiles = 5.5 people**. This replaces
the 4.07 in `09`, which used an older figure height.

**Where this replaces `09`:** its zoom (2.8), storey (0.30), left HUD rail, crowd sent over the wire,
and slices LK-1 to LK-5, PL-1b, PL-1c and PL-2. The rest of `09` stands: squad, bars, following,
territory, M9.

---

## 1. The target in one page

### What you should see and feel, walking one block

You leave the door of your safehouse and stand on the pavement. **You can see yourself.** Your
operative turns the way you send him, his coat moves, and you hear his steps.

The corner is seven cells off. That is **15 seconds** at MOVE, 36 at SNEAK, 10 at HURRY. The street is
wide enough to see both kerbs. The paving is the lightest thing in the picture, people are dark shapes
on it, and the roofs drop back into the dark.

- **People.** On a shopping street about six are in view at any moment, and 15 to 20 pass before the
  corner. On an ordinary street it is three, and six to nine. They walk along the walls at a third of
  your speed. Some stand at a window or talk. They step round you.
- **Traffic.** A car goes by about every ten seconds, low over its lane, lamps first. Once a minute a
  train crosses the avenue overhead, and you hear it before you see it.
- **Light.** Three or four signs, each blinking in its own time. A lamp every one and a half cells
  with a pool under it. Every few seconds one window somewhere goes on or off.
- **The street reacts.** Take out a weapon and one person turns, then another. In five seconds there
  is a ring of empty paving round you. Put it away and in a minute the street has filled again.
- **Places differ.** Two streets on, the signs stop, pipes begin, there are fewer people, and it hums.

### Where we are

**Today you mostly watch rooftops.** On a random street spot buildings fill 73–78% of the picture and
ground 17–23%. Your operative is under one-fifth visible on 52–61% of the way `[M]`. In all three
photographs from one live walk he cannot be seen at all, only his ring lying on a roof. When he is
visible he never turns, his legs never move and his boots are inside the pavement. On 30–43% of the
blocks walked, nobody came into view.

### The short list

| # | Change | Kind | What it buys |
|---|---|---|---|
| 1 | Show the operative: turn, step, stand on the ground, dithered cut-away, outline | client | You are in the city instead of above it |
| 2 | Open the street: walls 0.2 cell back from the kerb, heights x 0.7 | client | Ground 17–23% → **39–43%**; hidden 59–67% → **23–33%** `[M]` |
| 3 | Storeys and doors at human size; paving lightest, roofs darkest | client | The buildings become buildings |
| 4 | Traffic on every street, sound | client | The street moves and can be heard |
| 5 | Walkers at walking pace, then about 960 of them, computed and not sent | engine | People |
| 6 | Widen every second street, end the endless straights | engine | Ground **51–55%**, the reference's 51 `[M]` |
| 7 | Weapon in hand as a public act, with a range you can see | engine | The street answers you |

Items 1 to 4 touch no rule, no fixture and no battery.

---

## 2. Side by side

Shadow Mandate: seeds 4711 and 90210, size 64, 1280x720 or its 16:9 equivalent, zoom 3.5. "a / **b**
/ c" is lower quarter, middle, upper quarter. Two numbers with a dash are the two seeds.

### 2.1 Scale and streets

| Quantity | Reference `[R15]` | Shadow Mandate | Gap |
|---|---|---|---|
| Person on screen, share of view height | 1/13 (31 of 400 px) | 1/15 (47 of 720 px) | Small |
| Ground area the frame spans | 200 tiles | 9.75 cells² = **185 tiles** | **None** |
| Along a street, corner to corner | 16 tiles | 3.94 cells = 17 tiles | None |
| Storey, in people | 1.03 | **0.54** (12 window rows on any wall, `buildWindowData`) | Half |
| Door, in people | 1.03 | 1.87 (kiosk, `asset_factory.js`); **facades have none** | Wrong both ways |
| Doors per 100 tiles of front | 2.3 | 0.7 (42 doors, about 6,250 tiles; seed 4711) | A third |
| Building height, in people | 3.6 (7 levels) | 6.5 on street fronts (1.18 cells), highest 19 | Twice |
| Road | 3 tiles, 2 lanes | 0.6 cell = 2.6 tiles, painted with 4 lanes | Lanes half as wide |
| Lane, in people | 1.26 | 0.8 | Too narrow for a car |
| Pavement, each side | 1 / **2** / 4 tiles | 0.2 cell = **0.87 tile** (`SIDEWALK_W`) | Less than half |
| Wall to wall | 6 / **8** / 12 tiles | 1 cell = **4.4 tiles** | About half |
| Height to width of a street | 0.44 : 1 | **1.18 : 1** | A slot, not a street |
| Street with walls on both sides | 16% | 63–67% | Four times as closed |
| Between roads | 24 x 15 tiles | 6 x 6–7 cells = 26 x 26–31 tiles | Square and deep |
| To the nearest junction | 10 / **14** / 20 tiles | 6 cells = 26 tiles | Twice |
| Three-way junctions | 86% | **0%**; all 64 are four-way | A chessboard |
| Longest straight view | 18 / **28** / 41 tiles | 64 cells = 279 tiles: every street crosses the map | No street ends |
| Car length, in people | 1.9 | 1.5; height 0.4 | Small and flat |

### 2.2 What fills the picture

| Share of the picture | Reference `[R15]` | Shadow Mandate `[M]` |
|---|---|---|
| Road | 12% | 10–11% |
| Pavement | 26% | **5.5%** |
| Other ground | 13% | 4% |
| Wall | 13% | **33–34%** |
| Lit window | 2.2% | 1.7–2.1% |
| Roof | 16% | **40–43%** |
| Masts, fences, signs, decks | 13% | 2–5% |
| Water, void | 4% | under 0.4% |

| Brightness, 0–255 | Reference, five palettes `[R15]` | Night | Day |
|---|---|---|---|
| Whole view | 60–86 | 51–52 | 63–64 |
| Paving | 84–108 | 75 | 91 |
| Road | 63–83 | 64 | 78 |
| Wall | 59–73 | **29–30** | 41–42 |
| Roof | 45–61 | **53** | 65 |
| Person | 30–37 | about 30 | about 39 |
| Exact black | 12–20% (`09`) | **0.0%** (67–85% before `a9e7443`) | 0.0% |
| Below 32 | 19% | 16–18% | 14–17% |
| 192 and up | 1.2% | 1.5–2.7% | 1.6–2.8% |
| Strong pure colour | 0.5% | 0.05–0.15% | same |

**The order is upside down.** There: paving, road, wall, roof, person. Here the roofs are brighter
than the walls and cover more of the picture, so the eye goes to the roofs.

### 2.3 Movement, people, traffic

| Quantity | Reference `[R15, R17]` | Shadow Mandate | Gap |
|---|---|---|---|
| Own agent, tiles/s | 0.64 plain, 1.6 full, 2.6 best | SNEAK 0.85, **MOVE 2.0**, HURRY 3.2 (0.20, 0.47, 0.74 cells/s) | None. Keep |
| MOVE, live check | — | 5.81 cells in 128 ticks = 0.45 cells/s `[M]` | |
| Seconds, along the visible street | 25 plain, 10 full | 20, **8.4**, 5.3 | None |
| Seconds, junction to junction | 22 plain, 9 full | 36, **15**, 10 (7 cells) | None |
| Civilian, tiles/s | 0.64 | **10.9** (a cell every 4 ticks) | 17 times |
| Patrol, tiles/s | 0.76–1.1 | **14.5**, alerted 21.8 (`agents.js`) | About 15 times |
| Agent against civilian | 2.5 times as fast | 0.19 times | Reversed |
| Civilians on a street screen, mean | 2.2 | **0.07–0.09** | 25 times |
| Screens without a civilian | at least a quarter | 91–93% | |
| Busiest tenth of screens | 6 civilians | 0 | |
| Police or patrols, mean | 0.6 | 0.04–0.05 | 13 times |
| Civilians seen in one block at MOVE | 25 in 14 s in a busy city | **0.8–1.2** in 17 s | |
| Moving cars per 100 lane tiles | 0.5 | 0.07–0.10 (6–8 cars, one avenue) | 5–7 times |
| Where walkers walk | On pavement; road is a wall to them | Cell centres: **on the centre line of the road** | |
| Own agent, under a fifth visible | 20% | **52–61%** | Three times |
| Own agent, cut or gone | 40% | 57–69% | |
| Length of a hidden stretch | 2 s middle | 4.8 s middle, 18–19 s at the worst tenth | |

### 2.4 Street objects

A street cell holds 13 of the reference's road tiles (4.36 long, 3 wide). Its densities are converted
that way.

| Per 100 street cells | Reference | Shadow Mandate | |
|---|---|---|---|
| Lamp masts | 24 | 22–25 (12–15 lit, 4–6 blinking, 5–6 dead) | Right |
| Light pools | 72 | one under each working lamp, 18 | |
| Signs | 18 | 19–20 neon, plus 13–54 lit shop strips | Right; uneven, see 5 |
| Big animated screens | 4 | **0** | Missing |
| Doors | 20 | 4–6 | |
| Bins, post boxes, phones | 9 | **0** on streets; crates and drums on side ground 20–39 | Missing |
| Trees | 20 | 0–18, in parks only | |
| Fence pieces | 730 | **0** | Missing |
| Dishes, tanks, masts on roofs | 100 | 21–22 | |

**What moves today:** blinking lamps, smoke on 20–24 stacks, 6–8 cars, the crowd. No sign, screen,
window or door ever changes. **What sounds today:** nothing; `client/js` has no audio code.

### 2.5 Camera and HUD

| | Reference `[R14, R15]` | Shadow Mandate |
|---|---|---|
| Pitch, azimuth | 30 degrees, one | 45 degrees, four quarter turns (D54, D66) |
| Zoom | Fixed | 1.5–70 cells, default 3.5 |
| Follows the agent | No | Yes, with drag to look (D66) |
| HUD share | 20%, one column, nothing over the world | **9.7%** at 1280x720, laid over the world `[M]` |

---

## 3. The walk

Each item gives the reference, today, a starting value, the files, engine or client, and the test.
"Client" means no era bump and no fixture change.

### 3.1 Being able to see yourself

Everything else depends on this. Today `scene.js` turns cameras, cars and civilians but **never the
operative, a rival or a patrol**. `a.facing` arrives in the view and is not used. All figures stand at
height 0, while the pavement surface is at 0.042 cell and the figure is 0.182 tall. The ground alone
hides about 15% of him, lamp posts included `[M]`.

| Item | Start value | Where | Test |
|---|---|---|---|
| Turn to the direction of movement | 100 ms to turn, shortest way | `scene.js` `draw`, `drawAreaMode` | Pure function: eight directions, like `octantToRadians` |
| Facing of patrols | Derived from their eased motion; the view does not send it | `scene.js` | Same |
| Stand on the surface | y = the drawn height there: 0.042 on pavement, road paint, relief | `terrain3d.js` exports `surfaceHeightAt` | Feet within 0.003 of the drawn ground, over all tile kinds |
| Step | Two legs swing. Step length 0.07 cell SNEAK, 0.13 MOVE, 0.18 HURRY = 2.8, 3.6, 4.1 steps/s | `asset_factory.js` `personCore` (name the legs), `scene.js` | Phase advances with distance, not time: no sliding feet |
| Bob and lean | 0.004 cell; lean 6 degrees at HURRY, 10 forward and lower at SNEAK | `scene.js` | Eye |
| Leave the HQ door | On an entrance cell stand at its street side (0.42), not inside the kiosk | `models.js` `walkOffset` | The landing picture shows the operative |

MOVE is 2.6 body heights a second. That is a jog, so animate a jog. The reference has the same pace at
full dose and also shows a run.

**Behind a building.** The reference hides people and draws only a number `[R15]`. Do better, in this
order:

1. **Dithered cut-away.** Building fragments nearer to the camera than the operative, within 0.45 cell
   of him on the screen, are dropped in a 2 x 2 checkerboard; within 0.25 cell, dropped fully. One
   small addition to the materials of `buildBlocks` through `onBeforeCompile` with one uniform. No
   sorting, no transparency. The dither suits the look.
2. **Outline.** A flat silhouette of your own operative, in his detection colour, where depth still
   hides him.
3. **Others** get an outline only if the view already sends them. This adds no information: their rings
   already ignore depth.

It applies only to the camera, never to sight. The honesty rule (S15) holds. Accept when, on 200
random street spots in all four views, at least 60% of his pixels show on **95%** of them.

### 3.2 Pace

**Built 2026-12-29 (CE-1, era 16), with these starting values: S02.** A route's gaps were 17% of its steps, up to 19 cells. The hover cars were done in CF-4.

**Do not change the agent's speed.** It is already right (2.3), and MOVE carries every balance reading
since M6. Change everybody else. Pace is Q62; the numbers below refine it.

| Mover | Reference | Now | Start value | In units a tick |
|---|---|---|---|---|
| Stroller | 0.64 tiles/s | 2.5 cells/s | **0.18 cells/s** ±15%, fixed per person | 4 or 5 |
| Civilian running | 1.6 | 5.0 | 0.45 | 11–12 |
| Patrol on its round | 0.76–1.1 | 3.3 | 0.25 | 6 |
| Patrol alerted | 1.1 | 5.0 | 0.55 | 14 |
| Hover car | 4.0, half in turns | 1.2 (jumps ten times a second) | 1.0, half in turns, eased | client |

- MOVE is then 2.6 times a stroller, as in the reference. **SNEAK is a stroller's pace**, so a sneaking
  operative walks with the crowd. That is a cyberpunk idea for free.
- An alerted patrol beats MOVE and loses to HURRY.
- **Files:** `engine/agents.js` `stepPatrol` (the 2 and 3 are literals; move them to data),
  `engine/civilians.js`, `data/civilians.json`, `data/detection.json`. Walk in 256ths of a cell.
- Patrol routes have gaps: 18–21% of steps jump 2–9 cells (`09`). Close them in the same slice, or slow
  patrols will visibly teleport.
- **Engine, era bump, own battery.** Slower patrols are a real balance change.
- Test: no mover ever moves more than its speed in one tick, over 20 seeds.

### 3.3 The street itself

| Item | Reference | Now | Start value | Kind |
|---|---|---|---|---|
| Wall set back from the kerb | — | 0 (boxes overlap: `MASSING_JOIN_W` 1.02) | **0.2 cell**, on every side that faces a road | client, Q67 |
| Pavement | 2 tiles | 0.87 | 0.2 + 0.2 = 0.4 cell = **1.7 tiles** | client |
| Wall to wall | 8 | 4.4 | 1.4 cells = **6.1** | client |
| Widened streets | — | none | One row of paving along **every second** street: 2 cells and more | engine, Q69 |
| Lanes | 2 | 4 | **2**, each 0.27 cell = 1.2 tiles; avenue keeps 4 | client, Q70 |
| Crossings | On junction arms, 1 tile deep | None; junctions are bare | Stripes on all arms, 0.2 cell deep | client |
| Paving pattern | A run of equal tiles is 4 long | One flat colour | Slab lines every 0.23 cell, one of three tones per slab, dashed kerb edge | client |
| Junctions | 86% three-way | 0% | About half: remove one road segment at every second junction | engine, Q69 |
| Longest straight | 28 tiles | 279 | At most 20 cells = 87 tiles | engine, Q69 |
| Alleys, share of the map | 3% | 2.5–3.0% | Leave. A strength of the cover rules | — |

What the client can do alone, and what needs the engine. 200 random street spots per seed, decorations
left out `[M]`:

| Variant | Building tiles | Ground in view | Agent under a fifth visible |
|---|---|---|---|
| Today | 57–58% | 17–23% | 59–67% |
| Setback 0.2, heights x 0.7 | same | **39–43%** | **23–33%** |
| ... and heights x 0.55 | same | 45–48% | 16–28% |
| ... x 0.7, street fronts capped at 1.1 | same | 42–46% | 20–32% |
| Every second street widened, nothing else | 49–50% | 32–37% | 45–48% |
| **Every second street widened, setback, x 0.7** | 49–50% | **51–55%** | **20–23%** |
| Every street widened, setback, x 0.7 | 42% | 62–65% | 14% |
| Reference | 17% structure | 51% | 20% |

So the client gets two-thirds of the way, and one engine change gets the rest. Widening every street
overshoots, and cuts the ground buildings stand on.

**The setback and honesty.** The strip is drawn as pavement but its cell is a building and cannot be
walked. D55 says the drawn footprint is exactly the block tiles. In play the strip is 1.1 people wide,
a tap on it already snaps to the nearest walkable cell (`snapMoveTarget`), and the operative is drawn
up to 0.42 from his cell centre. I recommend it, with doors, shopfronts, signs and bins on the strip so
that it reads as shop frontage. It needs a ruling: **Q67**.

Changes to named code: `blockMassing` gives each base box four insets instead of one `w`; `buildBlocks`
writes position and scale from them; `roadFeatures` widens the kerb strip; the `0.53`–`0.56` offsets of
shopfronts, neon, pipes and balconies follow the wall. `test/massing.test.js` ("multi-cell blocks join
into one continuous building") must then ask for no seam **inside** a block only.

### 3.4 The crowd

**Density**, in walkers per street cell (a street screen holds 3.4 of them `[M]`):

| Kind of street | Share of streets | Per street cell | On screen | Per 100 pavement tiles |
|---|---|---|---|---|
| Busy: commercial, widened streets, round markets | 25% | 1.8 | 6 | 12 |
| Ordinary | 50% | 0.9 | 3 | 6 |
| Edge, industrial, port | 25% | 0.4 | 1–2 | 3 |
| **City** | 960 cells | 1.0 | | **about 960 walkers** |
| Reference, middle and busiest city | | | 1–2, 7–8 | 2.6 and 6.4 `[R17]` |

This is thicker than the reference on purpose. Its streets are nearly empty, and we show less pavement.

**How to have 960 people without sending them (Q68).** A calm walker is a function, not an entity:

```
position = crowdAt(walker, tick)     loop, start, pace, side, stops; whole numbers only
```

- Every walker owns a **closed loop on the pavement round one block**: about 28 cells, two and a half
  minutes. He never needs the road, so no walker ever meets a car. In the reference walkers spend 77%
  of their time along a wall or kerb `[R17]`; this looks the same.
- The table of walkers is built from the seed and sent **once** with the terrain: about 1,000 rows of
  six small numbers. After that calm walkers cost nothing on the wire.
- Client and engine compute the same place at the same tick. A guard test compares both copies on
  10,000 samples, like the `TRAIT_STYLES` mirror. This keeps the honesty rule of S17: every client,
  every AI Firm and the engine agree who is standing where.
- The engine stores only **disturbed** walkers: who, since when, from where, running from whom. That
  list is empty in a calm city, so it adds no bytes to the hash and none to the view.
- Computing 2,000 loop positions takes about 0.01 ms `[M]`, against a tick of 100.

**Behaviour:**

| Behaviour | Reference | Start value |
|---|---|---|
| Walking | 96%, straight | 70%, on two lines per pavement, so that people pass each other |
| Standing | none | 30%: shop window, sign, bench, two talking. 2–4 stops a loop, 4–24 s each |
| Pairs | none | 1 in 6 walks beside somebody |
| Making room for you | none; people pass through each other | Within 0.12 cell the drawn figure steps aside 0.05. Client only: a drawing offset |
| A HURRY through the crowd | nothing | Heads turn within 0.6 cell. Client only |
| Running from trouble | See 6.3 | |
| After running | Strolls, forgets | Goes to the nearest door and is gone. Back on his loop after 60–90 s, when no operative is within 3 cells |
| Bodies (looks) | 4 | 12: three body shapes x four coat tones. **No long coat**; that is the operatives' mark |

- **Fog:** a client may compute walkers it cannot see. They tell it nothing, because calm walkers react
  to nobody. Draw them only within the sight radius, and never draw a "calm" walker where the view
  reports a disturbed one.
- **Files:** new `engine/crowd.js` in place of the wander half of `civilians.js`; `view.js` sends
  `disturbed` instead of `civilians`; `client/js/models.js` gets `crowdAt`; an instanced figure in
  `asset_factory.js`.
- **Engine, era bump** (the hashed `civilians` list goes). No outcome may change: A/B on outcomes, same
  seeds.

### 3.5 Traffic

| Item | Reference | Now | Start value |
|---|---|---|---|
| Cars per 100 lane tiles | 0.5; its analysis suggests 1.5–2 | 0.07–0.10 | 1.2 = **100 cars** in the city |
| Seconds between cars at one spot | 30, or never | Never, but on one avenue | **10** |
| Route | Closed rounds of 94 tiles | One straight line, both ways | Rounds of 16–40 cells on the right-hand lane |
| At a corner | Half speed, from 6 tiles before | — | Half speed from 1.4 cells |
| Size | 1.9 people long | 1.5 long, 0.4 high | 1.9 long (0.35 cell), 0.65 high; three shapes |
| Height | On the ground | At kerb height | 0.05 cell over the lane; **climbs over a person** in its way, 0.25 cell |
| Lamps | White pixels | One pale cone | White front, red rear, a short pool on the road |
| Train | One each 42–48 s, 6.4 tiles/s | None | **One a minute on a rail over each avenue**, 1.5 cells/s, five cars, deck 0.75 cell up |

- **Stays client theatre**, as D64 allows for cars. Same function for all: `hoverCarsAt(tick, lanes)`
  becomes `trafficAt(tick, loops)` in `models.js`. Ease between ticks; today cars jump at 10 Hz.
- Climbing over people solves three things: no braking logic, no harm (D6), and it looks like the
  future.
- The avenue convoy of S17 is replaced by the train. It gives the city a pulse.
- Test: no two cars nearer than 0.4 cell on a lane over 10,000 ticks; the count per spot matches.
- Cars that drivers can use (`09` 5.6) stay a later engine matter.

### 3.6 Doors, thresholds, interiors

| Item | Reference `[R15]` | Now | Start value |
|---|---|---|---|
| Doors on facades | 2.3 per 100 tiles; half the buildings have none | None | One on every building that has a street front, at the plinth |
| Opening | Anyone within 0.6 tile; one turn | — | Your real doors: opens at 0.3 cell, 0.3 s, warm light falls out |
| Rooms | 77% lead to a room that is never shown | Areas (S17); services as a panel | Keep both |

- **A door you can use must look different from one you cannot** (D59: scenery that looks clickable is
  an ambush). Usable: lit, coloured by service, ring as today. Not usable: dark, shut, no glow.
  See **Q71**.
- The service kiosks are 1.87 people at the door and fill a whole cell. Scale them to **0.6** in
  `asset_manifest.json` and set them into the building behind, so they read as an entrance.
- Walkers who run or finish vanish at dark doors, never in the open street.
- **Going inside** should be seen: door opens, figure steps in, wall in front goes to dither, then the
  panel. 0.6 s. Client only; the engine has already placed the agent.

### 3.7 Height

- **The engine is flat, and stays flat here.** 6% of the reference's reachable ground is above the
  street `[R15]`. Copying that means height in paths, sight, detection and the hash. It is a milestone
  of its own and not needed for this goal.
- **Overhead things that nobody could take for a path** give most of the look: the rail, cable trays,
  pipes across alleys, a sign gantry. Rules: at least 0.55 cell up (3 people), narrower than 0.12 cell
  or carrying a train, no stairs, no railing, no deck to stand on. Allowed by **Q71**.
- Density: at most one crossing per 4 cells of street, none within 1 cell of a junction. They must not
  take back the visibility won in 3.3: the hidden share may rise by 2 points at most.
- **Low steps** (0.03 cell) at plazas and plinths: paint and relief only.

### 3.8 Things that happen

Small events, each from the shared tick so that all clients see the same. All client, all without
meaning in play:

| Event | Rate in view |
|---|---|
| A window goes on (flickers 1 s) or off | One each 4–5 s. Reference: each window once in 72 s |
| A figure at a window | 3 s, one in every three changes |
| A steam vent breathes | 2 s out, 6 s rest; one per 25 street cells |
| A sign fails | Out for 5 s, each 40 s |
| A drone passes above the roofs | One each 45 s |
| A shop shutter goes down at night, up at dawn | Once |

Events that **mean** something (a patrol stops a passer-by, a guard changes shift) belong to the
engine. Leave them for after the crowd.

### 3.9 Two districts

A walk through two districts must differ in more than the wall colour. Extend `districtStyles`:

| | Commercial | Residential | Industrial | Port | Government | Research |
|---|---|---|---|---|---|---|
| Crowd, day / night | 1.0 / 1.3 | 1.0 / 0.6 | 0.6 / 0.3 | 0.6 / 0.4 | 0.9 / 0.2 | 0.6 / 0.4 |
| Cars | 1.3 | 0.8 | 1.0, vans | 1.0, vans | 0.8 | 0.7 |
| Signs in view | 3–4 | 1 | 0–1 | 1 | 0 | 1, all one colour |
| Paving | Large pale slabs | Brick, warm | Plate and hatching | Wet concrete | Wide, plain | Small white grid |
| Light | Many colours | Warm windows, few lamps | Sodium, wide apart | Sodium and red | Cold white, even | Cyan, low |
| Street things | Stalls, screens, bins | Trees, benches, bikes | Drums, pipes, fences | Crates, nets, fences | Bollards, flags | Planters, dishes |
| Sound | Voices, sign hum | A radio, a dog | Low machines | Water, a horn | Almost silent | High hum |
| Height of fronts | 1.1 | 0.8 | 0.55 | 0.55 | 1.0 | 0.9 |

A sound test: stop on any street, hide the HUD, and name the district. Five of six should be right.

### 3.10 Day, night, weather

- Keep DN-1 (18 minutes day, 12 night). The reference has neither day nor weather `[R15]`.
- Fade the crowd over the last 90 s of a phase, by walkers entering doors.
- **Night is the main look.** By day the signs go to 40%, half the windows go dark, and paving rises
  to 105. The day must not pass a mean of 100.
- **Rain: yes, and rare.** It is the cheapest cyberpunk signal: 4 minutes in every 20, from the tick.
  Thin streaks on at most 3% of the pixels, the road darker by 10 steps, and signs mirrored in it at 15%.
  Never fog over the street. No effect in play: a rain that dampened noise would need the engine and a
  ruling. A setting, off by default on phones. **Q74.**
- Haze only at the map edge and between the roofs, at most 10%.

### 3.11 Sound

The reference has **no** footsteps, no crowd, no cars and no ambience `[R14]`. Its silence makes each
shot and door count. Keep that headroom, but give the street a voice.

| Layer | Start value | Driven by |
|---|---|---|
| Footsteps | On each step of 3.1; four surfaces; SNEAK almost silent, HURRY loud | Own agent |
| Others' steps | Within 1 cell, half as loud | Drawn figures |
| Murmur | Rises with the number of people in view, 0 to 12 | Drawn figures |
| Car | Pass-by with a slight fall in pitch | Traffic function |
| Train | Heard from 8 cells, 4 s before it comes | Traffic function |
| Sign hum | Within 0.7 cell, the two nearest only | Decoration list |
| District bed | One low tone per district, crossfade 3 s | District under you |
| Doors, weapons, alarms | Always on top | Events of the view |

- **Made in code**, like the art (D46): WebAudio oscillators, noise and filters, values in a new
  `audio` block of the style tokens. No files, nothing to license. New file `client/js/audio.js`.
- 16 voices, chosen once per step by priority; the same request twice in a step counts once. Both
  rules are the reference's.
- Footstep loudness should match `noiseRadius` (0, 2, 5). **The player then hears how loud he is to a
  patrol.** Today that number is invisible.
- Only what the view holds may sound. An unseen rival's shot is silent unless the engine sends an event.
- Starts with the first click, as browsers require. A mute button and a volume. **Q74.**
- Test: the mixer is a pure function from "what is near" to "which voices", tested without a browser.

---

## 4. Scale

### 4.1 Proportion rules

Put them in the tokens as one block, so that no builder guesses.

| Thing | In people | In cells | Now |
|---|---|---|---|
| Figure | 1 | 0.182 | 0.182 |
| Door | 1.1 | 0.20 | 0.34, or none |
| **Storey** | 1.2 | **0.22** | 0.10 (a wall of 1.18 with 12 rows) |
| Window | 0.45 high | 0.08 | 0.06 |
| Window pitch along the wall | 0.6 | 0.115 | 0.06 |
| Shop sign, lower edge | 1.4 up | 0.25 | 0.08 |
| Lamp | 2.7 | 0.50 | 0.56 |
| Lane | 1.5 | 0.27 | 0.15 |
| Pavement | 2.2 | 0.40 | 0.20 |
| Car | 1.9 long, 0.65 high | 0.35, 0.12 | 0.28, 0.07 |
| Street front | 3.6–6 | **0.66–1.1** | 0.77–1.6 (middle half) |

The reference's storey is one person high (1.03), and its analysis notes that this makes buildings look
slightly small. 1.2 keeps the count of floors readable and leaves room for a lintel. `09` proposed 0.30
before the storey had been measured.

### 4.2 Named changes

| Function or token | Change |
|---|---|
| `blockMassing` | Heights in whole storeys: `h = 0.22 x n`. Fronts 3–5 storeys, middle 3.5 as in the reference |
| `MASSING_MAX_H` 3.8 | 2.4, only on cells with no road beside them. Towers stand one cell back |
| `districtStyles.*.heightScale` | Replaced by a storey range per district (3.9) |
| `buildWindowData` | A facade sheet of one storey; UV repeat = storeys x bays, written per box. No stretched windows |
| Facade kit | From below: plinth with door, shopfront or blank; storeys; a ledge every third; parapet. Neighbouring rows alike in at most one of four |
| `roadFeatures` | Two lanes on streets, crossings, slabs |
| `buildHoverCar`, manifest scale | 0.25 → 0.31, taller body |
| Kiosk scale | 1.0 → 0.6 |
| `LAMP_H` | 0.50, with a bracket reaching over the kerb |

`scale.figure` stays 0.125. Making figures bigger would narrow every street again.

### 4.3 Camera

- **Keep the zoom at 3.5.** It already shows the reference's amount of city: 185 against 200 tiles.
  `09` proposed 2.8 to match the figure's share of the screen; that would show 118 tiles.
- **Keep the pitch at 45, and close Q57.** Lower is worse here, and this is now measured:

| Pitch | Under a fifth visible, today | With setback and x 0.7 |
|---|---|---|
| 45 | 52–61% | 27–28% |
| 40 | — | 31% |
| 35 | 62–76% | 37–43% |

- Lead the view: look 0.4 cell ahead in the walking direction, eased over 0.8 s. You see more of where
  you go.
- Zoom in steps (2.5, 3.5, 5, 8, 14), so that lines keep a constant thickness.
- The four azimuths stay. The key light must turn with them (5.2).

---

## 5. Look and atmosphere

### 5.1 Brightness order

| Surface | Reference | Night now | **Target, night** | How |
|---|---|---|---|---|
| Paving | 84–108 | 75 | **95** | `road.sidewalk` up; warmer than the road |
| Road | 63–83 | 64 | 65 | Leave |
| Wall | 59–73 | 29 | **60** | `blockLo`, `blockHi`; key from the side |
| Roof | 45–61 | 53 | **42** | x 0.7 on top faces |
| Person | 30–37 | 30 | 33, dark rim | Leave the coat |
| Whole view | 60–86 | 52 | 60–70 | |

- **People at least 40 steps darker than paving.** The reference has 39 to 66. A test computes it from
  the tokens for every district, day and night.
- Roof darkest is the change with the largest effect: roofs are 40% of today's picture.

### 5.2 Light and shadow

1. The key light comes from the camera's side and **turns with the camera**, or three of the four views
   reverse the order.
2. Two visible walls at 1.0 and 0.83 (104 to 86 in the reference, `09`). Top 0.7.
3. No cast shadows. A soft dark patch under each figure and car (0.1 cell), and a dark foot on walls.
4. Light pools on the ground: one under each lamp (exists), one before each usable door, one under each
   screen. About 40 per 100 street cells; the reference has 72.
5. Real light only for events: 0.1 s for a shot, 0.5 s for a flash charge. At most four at once.
6. Lamps 1.4 cells apart on alternating sides, by rule and not by dice. Dead lamps from 20% to 10%.

### 5.3 Colour

- **Surfaces change per district, signals never do.** The reference keeps black, slate, blue, yellow
  and the reds in all five palettes and swaps the rest `[R15]`. Here `marks` are the fixed part.
- Per district: a wall hue in three steps, a paving hue in two, one accent. Wall and paving must differ
  in hue. Today both are blue-grey.
- Strong pure colour: 0.05–0.15% today, 0.5% in the reference, **target 1–1.5% at night in commercial,
  0.5% elsewhere, never above 2%**. Lit windows stay near 2%.
- **No sign may use a `marks` colour** (alarm red, notice amber, objective violet). The present neon
  `#FFB13F` is close to amber `#D9A441`: change it. A test compares hue distance.

### 5.4 The cyberpunk layer

The reference has two-step neon, flat screens and no more. This is where we go further, inside limits:

| Element | Amount | Limit |
|---|---|---|
| Vertical signs, invented glyphs and Firm names from `data/firms.json` | 18 per 100 street cells in the city, 30 in commercial | Lower edge above head height |
| Animated screens on facades | 4 per 100 | 1.6 people high, one per block, 8–11 pictures in 3–4 s |
| Shop strips | Every second front in commercial | 0.5 of white; today they are the brightest large areas |
| Hologram over a market or square | One per market | At most 0.6 cell high, 35% opaque, never over a road |
| Steam, rain | 3.8, 3.10 | |
| Cables, rail, gantries | 3.7 | |
| Glow | Only above window brightness, radius 6 px | Off on phones |

Flicker rhythm from the reference, each sign with its own start: 0.4 s bright and 0.25 dim, 0.7 and
0.25, or 0.3 and 0.3. **Dim to half, never off.** No full-screen flash; offer "reduce flicker".

### 5.5 Dressing

Per 100 street cells, placed by three distances: to the kerb, to the wall, to the next of its kind.

| Thing | Start value | Place |
|---|---|---|
| Lamp | 24 | Kerb, 1.4 cells apart |
| Bin, vending machine | 10 | Against the wall |
| Phone or data booth | 3 | Against the wall |
| Bollard, post, hydrant | 12 | Kerb |
| Fence run | 40 cells in industrial and port | Along yards, not across a path |
| Stall | 6, commercial only | In the setback strip |
| Bench, planter, tree | 10, residential and government | Setback strip or plaza |
| Dish, vent, tank, mast | 60 per 100 roof cells | Roof |

The 0.2 clearance ring of S15 stays. Everything stands in the setback strip or on the kerb line. Low
things only, so nothing reads as an obstacle.

### 5.6 HUD

- **Keep an overlay; no left rail.** We use 9.7% of the screen, the reference 20%. A rail pays off when
  there are four agents to show (Q59), not before.
- On the small 640x360 view the HUD covers far more. Below 720 lines collapse the pills into one row.
- Swap the rounded pills for square panels in one hue. Red only for "yours and in use, or danger".
- Add a **weapon slot** beside the stances (section 6): holstered, drawn, cooling down.
- Rings: with 3.1 in place your own ring can shrink by a third. The HQ and shop rings should fade when
  the operative stands inside them; on the landing picture they cover him.

---

## 6. Weapons handling

### 6.1 What exists, and two defects to fix first

There are three items (`data/combat.json`): suppressor (1 cell), disruptor (3), sidearm (4, damage 45).
No client control sends them (`09`, 1.4). The engine and the socket accept them, so the following is
already open to a modified client:

| Defect | Evidence `[M]` |
|---|---|
| **The sidearm shoots through buildings and has no cooldown.** `useItem` checks distance only; `ticks: 10` has no reader | Two agents 3 cells apart, no line of sight: three commands in the same tick took condition 100 → 55 → 10 → 0 and downed him. `admitCommand` let the command through |
| **Withdrawing from a standoff can put an agent inside a building.** `disengage` moves 3 cells without a check | 289 of 1,196 positions tried ended in a building or in water |

Also: `rescueTicks`, `captureTicks`, `npcWakeTicks`, `disableTicks` and all `tools` have no reader, so
rescue and capture are instant. A dropped package raises an event and is gone.

### 6.2 The reference's handling, and what we take

| Rule | Reference `[R16]` | Here |
|---|---|---|
| The weapon in hand is the hostile act | Everybody reacts to it, not to the shot | **Take.** The most important rule |
| Drawing | 0 turns | 2 ticks, with a visible movement; holster 1 |
| Turning, aiming | No time | Take. Drawn turn 100 ms |
| Stop to fire | Yes, 4 turns, then he walks on | Take: 3 ticks standing, then the route goes on |
| Hit | Same turn; victim reacts one turn later | Take that beat. It also hides network delay |
| Reload | None | None. A charge bar that refills instead of ammunition |
| Push | 0.9 tile a hit; an automatic pushes its target out of its own range | 0.1 cell (0.4 tile) |
| Loss of control | 0.9 s, endless under fire | **0.3 s, then 1 s immune.** Endless stun between players is not playable |
| Range | 5, 7, 11, 24 tiles | 6.4 |
| Spread | Up to 9.8 degrees, hits by geometry | Take: no hit roll |
| Cover | Things are in the way, no cover value | Take, plus half cover on cover tiles |
| Shot is visible | No, only flash and spark | A line for 80 ms, or nobody knows who fired |

### 6.3 Drawn and holstered

New agent field `drawn` (0 or the slot), sent in the view of everybody who can see the agent.

| | Holstered | Drawn |
|---|---|---|
| Passers-by | Walk on | Those within **2 cells in line of sight**, or 1 cell round a corner, run. Each after his own 2–15 ticks |
| Shape of it | | Half run after 1 s; ring of 1.1 cells empty after 5 s; a third left in view after 10 s |
| Patrol that sees you | The usual ladder (S03) | At once Noticed. A warning of **25 ticks**, shown as a filling ring and heard. Then Burned |
| Holster in time | — | The warning ends and the usual ladder goes on |
| Compound guard | Attacks on sight, as now | The same |
| Camera | As now | Counts double |
| SNEAK | Allowed | Allowed, but the crowd still sees you |
| HURRY | Allowed | No. Drawing sets MOVE |
| Entering a building | Yes | No |
| Refill of the street | | 60–90 s, starts when no weapon is drawn within 3 cells |

Patrols and guards do **not** scare walkers in this version. In the reference they do, and it empties
streets the player never touched.

### 6.4 Weapons

Ranges in cells; the street is visible for about 2 cells each way from the operative at the default
zoom. **The present sidearm reaches 4: it can down somebody who is off the screen.** One tick is 0.1 s.

| | Suppressor | Sidearm | Disruptor | Scatter stunner | Rapid stunner | Marksman |
|---|---|---|---|---|---|---|
| Reference kin | — | Pistol, 5 tiles | — | Shotgun, 4 | Uzi, 7 | Rifle, 24 |
| Exists | yes | yes | yes | new | new, tier 2 | new, tier 3 |
| Range | 1 | **2** (now 4) | 2 (now 3) | 1 | 2 | 5 |
| Ticks between shots | 15 | 8 | 20 | 10 | 2 | 20 |
| Condition lost a hit | down, if unseen | **25** (now 45) | stuns guards, cuts devices | 50 at 1 cell | 7 | 40 |
| Shots to down | 1 | 4 | — | 2 | 15 | 3 |
| Time to down, all hits, drawing included | at once | **2.6 s** | — | 1.2 s | 3.0 s | 4.2 s |
| Spread, units per cell | — | 22 | — | 40, five pellets | 22 | 6 |
| Fire while walking | — | no | no | no | half speed, spread x 2 | no |
| Noise radius | 0 | 6 | 1 | 6 | 5 | 8 |
| Charge, shots / refill | — | 12 / 30 s | **3 / 120 s** (D95; was 60) | 6 / 30 s | 45 / 30 s | 4 / 60 s |

- **Hits by geometry, in whole numbers.** The shot goes to the target's place plus a sideways error of
  up to ± spread x distance. It hits the first body within 22 units (0.09 cell) of the line. For the
  sidearm that is certain at 1 cell and about even at 2. The reference has 0.5 and 0.26 there without a
  dose, 0.87 and 0.5 with half a dose. The error comes from a stream of its own, seeded from world,
  tick and agent, as civilians do.
- First wave: suppressor, sidearm, disruptor. The three new ones wait for a playtest.
- One heavy weapon at a time. No hidden order of automatic choice.
- Values go to `data/combat.json`; the rate is in the table, never in an animation length.

### 6.5 Line of fire and cover

| Tile | Stops walking | Stops shots |
|---|---|---|
| Building | yes | yes |
| Water | yes | **no** |
| Yard, alley, crates (cover tier 2) | no | half: spread x 2 against someone standing there |
| Entrance, rough (tier 1) | no | spread x 1.5 |
| Street, plaza, open | no | no |

- Two flags per tile in `terrain.json`, read by one function. Today `hasLineOfSight` treats water like
  a wall, also for patrols. That looks like an oversight; it matters in port districts.
- Bodies stop shots, passers-by too. **A passer-by who is hit falls, lies for 3 s and leaves.** No
  damage value, no removal (D6). It costs the shooter 1 heat and recognition (D39).
- Fences along yards become real cover positions once the plan has them (3.3).

### 6.6 What you see and hear

| Beat | Tick | Picture | Sound |
|---|---|---|---|
| Draw | 0–2 | Arm comes up; the walkers nearest turn their heads | Click |
| Fire | 0 | Flash, light on the ground 0.1 s, line 80 ms | By weapon |
| Impact | 0 | Spark on wall or body, 0.5 s | Dull or hard |
| Flinch | +1 | Arms up, slide 0.1 cell away from the shooter, stops at walls | Short |
| Free | +4 | Turns to the shooter; pale rim for 1 s while immune | |
| Down | | Falls in 0.6 s, stays down, crawls | |

- Show before you fire: a thin line from the operative to the target, grey if out of reach or blocked,
  white if clear, with the name of **whoever is first in the way**. The spread as a thin cone. The
  reference's pointer tells you this before the click, and it works.
- Your client plays flash, line and sound at once. The flinch and the bar wait for the server.

### 6.7 Bodies and kit

- A downed operative stays where he fell: visible, crawling, to be rescued or captured (D6, S04).
  **Give rescue and capture their 30 and 25 ticks**, standing still, broken by a hit.
- A disabled patrol lies down. Today only compound guards do.
- **Dropped packages must lie on the ground**: one hashed list, a glint every 0.4 s, 60 s before they
  return to the site. Anybody may take one. Weapons do not drop, so nobody is farmed for kit.

### 6.8 Several players

| Problem | Answer |
|---|---|
| A crowd scared on purpose, to unmask or block another player | Fear moves passers-by only, never contract people. A street cannot be scared again for 20 s after it refilled |
| Walking about with a weapon drawn to spoil the street | It costs the bearer: patrols warn, the warning burns, the burn heats the district |
| Shooting at newcomers | Nothing works on or from an agent within an HQ perimeter for 60 s after landing (`09` 6.2) |
| Endless stun | 1 s immune, per victim, whoever shoots |
| Two shooters on one | Damage adds up, stun does not. 2.6 s alone becomes 1.0 |
| Hits decided by the client | Never. The client sends agent, slot and **target id**; the server decides reach, line, rate and error |
| Rewinding time for the shooter | No. A target at MOVE travels 0.05–0.07 cell in 100–150 ms, less than a body's hit zone |
| Reading other players' state | Send `drawn` and `down`. Never charge, cooldown or condition |

**Against rulings:** D22 sends meetings between rivals into a ten-second choice. A drawn weapon on the
street does not fit into it: **Q72**. Who may attack whom is Q63 in the queue. Push and stun take
control from another player, which no ruling covers: **Q73**.

---

## 7. Engine or client, speed, wire

### 7.1 The split

| Client only | Engine |
|---|---|
| Facing, steps, cut-away, outline, camera lead | Pace of patrols and walkers |
| Setback, storeys, facades, lanes, paving | Widened streets, ends of streets |
| Light, colour, signs, screens, rain, steam | Which walkers are disturbed, and the walker table |
| Cars, train, drones, sound | `drawn`, shots, push, stun, cover flags, dropped packages |
| Stepping aside, turning heads | |

Rule: if two players could argue about it, it is in the engine.

### 7.2 Measured cost

Seed 4711, three AI Firms, 3,500 ticks, this machine `[M]`. Civilians as entities, as today:

| Civilians | Tick, middle | 99th percentile | View, bytes | In view, middle / most |
|---|---|---|---|---|
| 24, today | 0.02 ms | 1.1 ms | 7,545 | 1 / 3 |
| 120 | 0.03 | 0.4 | 7,684 | 6 / 9 |
| 300 | 0.03 | 0.4 | 7,916 | 12 / 18 |
| 600 | 0.05 | 0.4 | 8,345 | 20 / 34 |
| 1,200 | 0.08 | 1.4 | 9,025 | 36 / 60 |

- **The engine can carry the crowd either way.** The wire is why walkers should be computed: about 1.5
  KB more per message, ten times a second, per seat, for people who do nothing.
- A path search takes 0.04 ms, 0.9 at the 99th percentile, 1.9 at most (300 random routes).
- **Drawing is the open cost.** The city is 54–60 draw calls and 130–155 thousand triangles. But one
  figure is 14–16 separate meshes: 30 people would be 420 more calls.

### 7.3 Budgets

| Item | Limit |
|---|---|
| Tick, 99th percentile, 16 seats, 960 walkers, 64 agents | 10 ms |
| Walkers looked at when a weapon is drawn | Only loops within 2 cells |
| View message | 4 KB on average: static data once (`09`, PL-1a), no calm walkers |
| Welcome message, walker table | 25 KB, once |
| Figures drawn | 40 on desktop, 20 on phones, nearest first |
| Draw calls for all figures | 12: instanced body parts, one colour per instance |
| Triangles, crowd figure | 150 |
| Draw calls, whole view | 120 |
| Frame | 60 a second on the owner's machine (7f), 30 on a middle phone |

---

## 8. Slices

Rules as in `CLAUDE.md`: tests first, suite green twice, the gate, a dev-log entry. **CF** = client
only. **CE** = engine, city. **WH** = weapons. All need the usual photograph before and after.

First of all, keep the measuring tool: **CF-0** turns the throwaway probe of this plan into
`debugging/dbg_street_measure.mjs` (built as `dbg_feel.mjs`), printing shares, brightness, hidden share and counts for a seed.
Every slice below records its numbers with it.

✅ = built; 8.4 has dates, commits and numbers. The other slices are not started.

### 8.1 Client slices

| Slice | What changes | Gate | Record | Needs |
|---|---|---|---|---|
| **CF-0** Measure ✅ | The probe, checked in | Reproduces section 2.2 within 2 points | — | — |
| **CF-1** See yourself walk ✅ | 3.1 whole: turn, step, ground height, HQ door, cut-away, outline. Rivals and patrols turn too. Civilians and patrols drawn on the pavement side | 95% of 200 spots show 60% of him; feet test; `npm run ui` | Hidden share | CF-0 |
| **CF-2** Open the street ✅ | Setback, heights in storeys, fronts capped, towers back, facade sheet, doors, kiosk scale, two lanes, crossings, slabs | Ground at least 38%, hidden without cut-away at most 33%; rows = storeys; massing and road tests rewritten on purpose | Shares, height list | CF-0, Q56, Q67, Q70 |
| **CF-3** Light and colour ✅ | 5.1–5.3: order, key turns with the camera, district ramps | Order holds in all four views, day and night; people 40 darker; no sign near a mark colour | Brightness table | CF-2 |
| **CF-4** Traffic ✅ | Rounds on all streets, new car, train | A car each 8–12 s at 20 random spots; none overlap; hidden share up by at most 2 | Draw calls | CF-0, Q71 for the rail |
| **CF-5** Sound ✅, but for the owner's ear | `audio.js`, all of 3.11 | Mixer tests; silence before the first click; mute works; owner's ear | Voices used | Q74 |
| **CF-6** The street wall ✅ | Signs, screens, windows that live, dressing, steam, overhead things | Strong colour 0.5–1.5%; dressing within 20% of 5.5 | Shares, draw calls | CF-2, CF-3, Q71 |
| **CF-7** Rain and hours ✅ | 3.10 | Mean brightness within limits in rain; off on phones | Frame time | CF-3, Q74 |

### 8.2 Engine slices

| Slice | What changes | Gate | Record | Needs | Era |
|---|---|---|---|---|---|
| **WH-0** Honest weapons ✅, but for rescue and capture | Line of fire, cooldown, safe retreat from a standoff, ticks for rescue and capture | The two defects of 6.1 as failing tests first | AI rejections stay 0 | — | bump, re-pin if the scripts meet it |
| **CE-1** Street pace ✅ | 3.2: cadences to data, 256ths, route gaps closed | No jump over 20 seeds; battery n=300 on completions, burns, tier-3 arrival | Outcomes against era 4 | Q62, Q66 | **bump, re-pin, battery** |
| **CE-2** The crowd | 3.4: walker table, loops, disturbed list, instanced figures, 12 looks, static data once | 5–7 on a busy screen, 2–4 on an ordinary one; both copies equal on 10,000 samples; **outcomes identical** | View bytes, tick, draw calls | CE-1, Q68 | **bump, re-pin** |
| **CE-3** Street plan | 3.3: every second street wider, half the junctions three-way, no straight over 20 cells, avenue on both axes, fences | Ground at least 50%; `worldprobes` green on the corpus; every site by two routes; battery | Shares, distances, outcomes | CE-1 read, Q69 | **bump, re-pin, battery** |
| **WH-1** In the hand ✅ | `drawn`, slot button, aim line, sidearm and disruptor at new ranges, feedback | `npm run ui`: draw, fire, holster. A seat cannot fire faster or further. AI uses the same commands | Time to down | WH-0, Q63, Q72 | bump |
| **WH-2** The street reacts | 6.3: fear, refill, warning | Half run in 1 s, ring empty at 5 s, back in 90 s; 10 of 10 warnings end when holstered | The curve over 30 s | CE-2, WH-1 | bump, battery |
| **WH-3** Push and cover | Push, stun, immunity, spread, half cover, bodies stop shots, packages on the ground | Same seed, same fight; never more than 3 of 13 ticks without control; no push into a wall | Hit share by distance | WH-1, Q73 | bump |
| **WH-4** Three more weapons | Table 6.4, vendor, AI | Each used in a world-day; none above D19's reading | Use by kind | WH-3 playtested | bump, battery |

### 8.3 Order

```
now, no rule touched    CF-0 → CF-1 ┐
                               CF-2 ┼→ CF-3 → CF-6 → CF-7
                               CF-4 ┤
                               CF-5 ┘
engine                  WH-0 → WH-1 ────────────→ WH-2 → WH-3 → WH-4
                        CE-1 → CE-2 ──────────────↑
                             └→ CE-3
```

- **In parallel:** CF-1 (`scene.js`, `asset_factory.js` people), CF-2 (`terrain3d.js`), CF-4 (`models.js`,
  car builder) and CF-5 (new file) touch different code. CF-1 and CF-2 both change where a figure
  stands, so CF-1 should land `surfaceHeightAt` first.
- WH-0 can go at any time and should be soon: it is a hole, not a feature.
- **The walk gets better in CF-1**, the first slice after the probe.
- **One cause per battery.** CE-1 and CE-3 both change balance. Do not merge them into one era, however
  tempting the single re-pin. The open 36% question (D74) would become unanswerable.
- CE-1 may bear on that question. That is a hypothesis; the battery decides, on outcomes.
- **Stop and playtest after CF-3** with one question: is it pleasant to walk for two minutes without a
  contract? If not, more signs will not help. **The look was approved from pictures (D83); the walk itself has not been judged.**

### 8.4 What was built, and where it left the plan (2026-12-25)

| Slice | Commit | Era |
|---|---|---|
| WH-0 | `a975d10` | `sm-era-5` |
| WH-1, engine half | `b7474e6` | `sm-era-6` |
| WH-1b: street-attack setting, landing protection, D31 grace that runs out (not in 8.2; Q86) | `d1474a6` | `sm-era-7` |
| CF-0, CF-1, CF-2, CF-3 and WH-1, client half | `e56dc74` | — |
| WH-1c: no grace out of a fight, logged connections, newest connection has the seat (Q89) | `09efae8` | `sm-era-8` |
| WH-1d: suppressor button, wider picture while drawn, dimmed day, smoke cut-away (Q92, Q93) | `cfd0f58` | — |
| WH-1e: population band, other-tab screen (Q99, Q100) | `de4a4d3` | — |

**Measured with `dbg_feel.mjs`**, seeds 4711 / 90210, against the plan's targets:

| Quantity | Before | After | Plan |
|---|---|---|---|
| Ground in the picture | 19.9 / 20.6% | **48.2 / 49.6%** | 39–43, at least 38 |
| Operative under a fifth visible on a walk | 51.6 / 61.7% | **1.2 / 0.2%** after CF-1, 0.2 / 0 after CF-3 | — |
| The same with nothing cut away | — | 26.5 / 26.8% | at most 33 |
| 200 spots, four views: 60% of him shows on | — | 97.6 / 95.8% (CF-1) | 95% |
| Storey, in people | 0.49 | **1.21** | 1.2 |
| Street front, middle height, cells | 1.20 / 1.19 | 0.89 | 0.66–1.1 |
| Wall to wall, cells | 0.98 | 1.40 | 1.4 |
| Night brightness: paving, road, walls, roofs, coat (4711) | 70, 62, 14–41, 53, 9–22 | 93, **75**, 58–60, 43–45, 31–35 | 95, 65, 60, 42, 33 |
| Whole picture, night | 54–58 | 66–68 | 60–70 |
| Strong colour, night, commercial | — | **0.43 / 0.56%** | 1–1.5 |
| Civilians in view, mean | 0.08 / 0.09 | not touched | 3–6, with CE-2 |
| Draw calls | 49–56 | 58–70 | 120 |
| Triangles | 130–154 k | 193–229 k | — |
| Sidearm, ticks to down somebody, drawing included | — | 26 | 26 |

**Departures from the plan:**

| Plan | Built | Why |
|---|---|---|
| Probe `dbg_street_measure.mjs` | `dbg_feel.mjs`, `feel_lib.mjs`, `feel_page.html` | A name, nothing more |
| Lamps 1.4 cells apart (5.2) **and** 24 per 100 cells (5.5) | 1.4 apart, which is 67 per 100 | The two exclude each other. Ruled: Q95 |
| Road 65 | 75 on screen; the bare road computes to 65 | Lamp light and paint lie on it |
| Strong colour 1–1.5% in commercial | About 0.5% | More signs are CF-6 |
| Step 0.13 cell at MOVE | Kept, but part of each step is in the air | A leg is 0.055 cell long. It reads as a jog |
| — | Weapons in the hand about twice life size | At true size they are two pixels |
| 60 s of protection **within an HQ perimeter** (6.8) | It follows the agent, and his own first hostile act ends it | Q87, Q88 |
| — | The picture eases out to 5.2 cells across on 16:9 while a weapon is drawn, 4.5 on a phone | A target at range 2 stood on the edge. Q93, Q102 |
| Withdrawal "uninterrupted" (Q79) | Another order is accepted | Q81 |
| Aiming by target id, charge and refill, noise (6.4, 6.8) | Not built; the client sends a cell | Q86 puts them in WH-3 |

**In the plan, but in no slice's row, and not built:** the look ahead of 0.4 cell and the zoom steps (4.3);
the door that opens and going inside seen (3.6); rings that fade when the operative stands in them, square
panels, pills in one row on small screens (5.6); the name of whoever is first in the way (6.6). They were
collected as **CF-8**. Built there: the look ahead, the zoom steps, the panels. The rest is CF-9 in section 12.

---

## 9. Risks, and what not to do

### Do not copy

| The reference | Why not | Instead |
|---|---|---|
| 2 people on a random screen; 19 of 50 missions open on nobody | Works for 40 seconds, not for a city you live in | 3 to 6 |
| 40% of the way cut or gone, no hint but a number | Its weakest point | Cut-away and outline |
| No light at run time | A limit of 1993 | Pools, brief flashes, a turning key |
| No sound in the street | A limit too | 3.11, quiet |
| Everybody walks, nobody stops | Reads as machinery after a minute | 30% stand |
| The street never refills | One player would empty it for all | 60–90 s |
| Reaction speed depends on the size of the crowd | An accident of its scan | Own delay per person |
| Endless stun; a weapon that pushes its target out of range | Unplayable between people | 0.3 s, 1 s immune, small push |
| Bullets nobody sees | You cannot tell who fired | An 80 ms line |
| Four kinds of civilian | The first thing one notices | 12 |
| Traffic lights nobody obeys | | None, or working ones |

### Risks

| Risk | Sign | Answer |
|---|---|---|
| Neon drowns people and marks | Contrast test red; strong colour over 2% | Limits in 5.3 are tests, not advice |
| The setback reads as walkable | Playtester taps the strip and is puzzled | Fill it with stalls, bins, doors; else drop to 0.12 |
| The cut-away flickers while walking | Edges crawl | Fixed screen pattern, 150 ms ease in and out |
| A crowd hides patrols, and the player feels cheated | Burns blamed on "I did not see him" | Patrol ring stays above the crowd; walkers dim within 0.3 cell of a patrol |
| The computed crowd and the engine drift apart | Guard test red | One table, whole numbers, 10,000 samples |
| Slower patrols make the city safe | Battery: burns fall by more than a quarter | More patrols or wider hearing, in the same era; never faster feet |
| Wider streets lengthen sight lines | More Noticed in CE-3's battery | That is what crowd and cover are for; tune sight, not the street |
| Phones | Under 30 frames | Fewer figures first, then glow, then cars |
| The fixed look of D48 | Every picture changes | Q56; pin again after CF-3 and after CF-6 |

### Not in this plan

Walkable upper levels, a finer engine grid, limited palette and dither for the whole picture (`09`
LK-5; look again after CF-6), squads, drivable cars, interiors for shops, trains you can board.

---

## 10. How this was checked

**Measured for this plan**, with scripts in a scratch folder that wrote nothing to the repository:

| What | How |
|---|---|
| Shares, brightness, hidden share, draw calls | The client's own `terrain3d.js`, `asset_factory.js` and camera functions in headless Chromium (software renderer), 640x360, zoom 3.5. Each frame drawn twice: once normally, once with a flat code colour per surface. 60 kerb-side spots per seed, all four views, day and night |
| Hidden share on a walk | 16 routes of the game's own path finder per seed, a frame each 0.75 cell (1.6 s), 407 and 410 frames. The figure stood on the pavement for this, so ground height is not counted. Decorations in place for "now", removed for the variants |
| Variants in 3.3 | Same tool, 200 spots per seed. Setback and height by changing the boxes; widened streets by changing the tile list in memory. **No game code was changed and no variant was played** |
| Streets, blocks, heights, objects | Counted from `generateCity`, `blockMassing`, `roadFeatures`, `clutterPlacements`, `parkPlacements` |
| People on a screen | World with three AI Firms, 6,000 ticks, 30 random street spots each second. People in a block: 120 walks of 170 ticks per seed |
| Pace | One live walk in the browser, 1280x720, with pictures |
| HUD share | Boxes of the visible controls in that session; overlaps counted twice |
| Ticks, view sizes, path searches | In process, one machine, one run |
| Sidearm and standoff defects | Run against the engine, results in 6.1 |

**Looked at:** fresh pictures from `dbg_look.mjs`, `npm run gallery`, and copies of `dbg_district_look`
and `dbg_street_life` that write elsewhere (the originals write into tracked files in `debugging/`).
The street-life copy ended with its operative captured, so it shows no crowd. About a dozen images of
the reference.

**Two notes on method.** Hidden share differs with the sample: 50–63% for 60 spots, 59–67% for 200, 52–61%
on routes. Use the same method before and after. "Strong colour" here means a spread of more than 110
between the largest and smallest channel; the reference counts palette entries, so that row is only
roughly comparable.

**Read once:** the rules of the reference, from its analysis. **Conversion:** all cells-to-tiles figures
rest on the height of a person.

**Estimates, not measurements:** every start value for crowd, traffic, light, sound, weapons and events;
the look of the new facades; the cost of drawing 40 instanced figures; frame rates on real hardware
(7f is open); how the setback feels under a finger; the effect of slower patrols on balance.

**Not measured:** phones, zooms other than 3.5, the compounds, seeds beyond two, size 128, several human
seats, a crowd in the browser.

---

## 11. Questions

**All answered on 2026-12-25 (D75):** **Q67** setback, **Q68** computed crowd, **Q69** street plan (asks Q58
again), **Q70** lanes, **Q71** doors and overhead scenery, **Q72** drawn weapon and standoff, **Q73** push and
stun, **Q74** sound and rain, and Q56, Q57, Q62, Q63, Q66. Building them raised Q75–Q105 (D75–D79) and the
audit after it Q106–Q110, all answered since. The text of all of them is in `dev-questions.md`, private by rule.

| Ruling | Where this plan meets it |
|---|---|
| D6 | Holds everywhere. Shots down, never remove; passers-by fall and leave; cars harm nobody |
| D22 | Drawn weapon against the standoff: Q72 |
| D48 | The pinned look changes: Q56 |
| D54, D66 | Camera kept |
| D55, D58 | Setback (Q67), lanes (Q70), wider streets (Q69) |
| D59 | Doors that do not open: Q71 |
| D64, S17 | Crowd from entities to a computed table: Q68. Cars stay theatre |
| D1, D23 | Not touched. One agent, no doses |

---

## 12. What is built, what is left, and the list before a public deploy

As of 2026-12-30, era `sm-era-17` (what came after stands in 12.1 and section 14), after a third audit at `3c85ffa` (the lists of all three are in the private `dev-log.md`;
here only the subjects are named). Sizes are S, M, L relative to the slices already built.

### 12.1 What is built since section 8.4

| Slice | What | Commit | Date | Era |
|---|---|---|---|---|
| WH-1f | Limits of the server, Firms kept for their players, eight small faults (D79) | `3026d86` | 2026-12-25 | — |
| **SV-1** | Random seats and names from a secret, careers follow the person, six-word codes (D80) | `16f35bb` | 2026-12-25 | `sm-era-9` |
| **PL-0b** | The missing controls, the field for the recovery code, notices, Norwegian for Norwegian browsers | `16f35bb` | 2026-12-25 | — |
| **SV-2** | The world outlives a restart; HQ ids never used twice; codes hashed with a key (D80) | `bc2f599` | 2026-12-25 | `sm-era-10` |
| **D81** | AI Firms pause and go home, the city sleeps by the calendar, jobs given up whole, contested ones raced, tokens hashed | `484db97` | 2026-12-26 | `sm-era-11` |
| **D82** | Raid dice, goods that come back, both operatives home, a Defend post attacked, the debrief counts | `94ca9b1` | 2026-12-26 | `sm-era-12` |
| **LS-1** | Even movement, traffic (CF-4), rain and hours (CF-7), textures and dressing (most of CF-6), figures | `37d643b` | 2026-12-26 | — |
| LS-1a | Paler walls by day, light that goes with its sign; the look approved (D83) | `674cb2d` | 2026-12-26 | — |
| **CF-6b, CF-5, CF-8** | Signage; sound; the interface tidy-up with zoom steps, keys and four phone screens (D84) | `2c6c068` | 2026-12-27 | — |
| — | No view louder than about 3%, tubes that keep a width, the fade of the sound (D85) | `ea9c93d` | 2026-12-27 | — |
| **HS-1, RL-1** | The loop of rescues measured and broken, goods for a job, the looter, the informant, burns by an order, bail from the bank (D83, D86, D87) | `354e0c8` | 2026-12-28 | `sm-era-13` |
| **UP-1, WH-3a** | Three upgrades that work, hands that take time, aim by name, ENGAGE that draws, a pact that a shot ends, a charge that wants its man, rescues beside the board (D90) | `116aac1` | 2026-12-28 | `sm-era-14` |
| **CF-11** | A man who lies in the street and what he can do; where every job is; advice in steps for whoever has never played, instead of a wall of text; words that were wrong or missing; one Norwegian word for each thing | `0cb01ab` | 2026-12-29 | — (needs `sm-era-15`) |
| **FX-1** | Nobody stands still for good: the twelve rules of 13.2 (D92, D91 on Q160). 64 cities of 100 minutes with no Firm still for 20 and nobody bailed more than twice on one job; the reading of 300 cities in S14 | `b39482a` | 2026-12-29 | `sm-era-15` |
| **CE-1** | The street at a person's pace, rounds without gaps, a patrol that has a back and shows which way it looks (3.2, Q62, Q80). Era 16; AI Firms are caught a fifth less often and do otherwise as before | `ca8b402` | 2026-12-29 | `sm-era-16` |
| **CF-12** | Messages that keep clear of the operative in a low window, prices and pay in columns, what is missing for a purchase, plainer texts in both languages; `ui` in 66 s and `mobile` in 138 s with the same checks as before (it took 23 minutes) | `ca8b402` | 2026-12-29 | — |
| **CF-13** | The warning beside PAY BAIL, the disruptor's charges, the radar's marks for patrols; gates that cannot be green over nothing (Q176, D95) | `ab5bc1d` | 2026-12-30 | — |
| **AI-2** | AI Firms buy upgrades; a stunned patrol does not keep a charge from being planted; three charges in 120 seconds; in sight and out of it counted apart; nobody goes in and out of a compound for ever (D91, D94, D95) | `ab5bc1d` | 2026-12-30 | `sm-era-17` |
| **CF-14 to CF-16** | Passers-by as instances (forty people 100 calls on a tall phone, 462 before), coloured sleeves, a new era said beforehand (`NEW_ERA_AT`), the right district's heat (D96) | `b9b2a0e` | 2026-12-30 | — |
| **NV-0 to NV-7** | The neon upgrade: `11_neon_upgrade_plan.md` (D97) | `03f04f2`, `510e963` | 2026-12-30 | — |
| **SL-1** | A line is clear both ways or not at all, water stops neither sight nor shots; whoever is looted is not told by whom (D75, D96) | `97e2b79` | 2026-12-30 | `sm-era-18` |
| **AI-3** | AI Firms use the disruptor and keep no beat; a man leaves the door where he cannot cool; the alarm at a tent names no Firm (D95, D98) | `7d0b176` | 2026-12-30 | `sm-era-19` |
| **FD-1 to FD-4, BD-1 to BD-5** | Drawn detail of people and houses: `12_visual_review.md` (D99) | `027c0bc`, `5abb761` | 2026-12-30 | — |
| **RL-2, AI-4** | Four men to a Firm, five jobs for everybody, a restart with new dice (D100) | `c6105f5` | 2026-12-31 | `sm-era-20` |
| **IN-1 to IN-4** | Seventeen kinds of places inside, their fronts and names (D101) | `b9825f7`, `7f9d61c`, `e95f7d5` | 2026-12-31 | — |
| **IN-5** | Shop windows; the room behind a menu, what goes on at the door, the menu at the right on low phones, the ship's panel always in reach | `02fbe63`, `09b8dc6`, `9ebfe4e`, `8397a71` | 2026-12-31 | — |
| **CV-1, CV-4** | Colours, heights, lamps, name and glyph by city; water that looks like water (D103) | `98a43f4` | 2026-12-31 | — |
| **CV-2** | House types by city: towers, halls, rows, domes, clock towers | `e2bd67b` | 2026-12-31 | — |
| **CV-3** | Fronts: upper floors that stand out, arches, columns, lit ground floors, one to each house type | with this line | 2027-01-01 | — |

With that CF-0 to CF-16 are built. The stop of 8.3 was held on pictures (the look is approved,
D83); **nobody but its makers has walked in the city since, and nobody has listened to the sound.**

### 12.2 What is left, in the recommended order

The slices before street pace are worked out in section 13. **The order from here is section 14**; where the two differ, 14 holds.

"Now" means: touches no engine rule. `0006-pacing` was withdrawn on 2026-12-28 (D90), so nothing is queued. **While a battery
is queued no engine era is pushed**: the worker runs what it pulls.

| # | Slice | What | Needs | Size | Risk | Gate | Era | Start |
|---|---|---|---|---|---|---|---|---|
| — | SV-3, CF-9, CF-10, OP-1a, HS-1, RL-1, UP-1, WH-3a | 12.1 | — | — | — | — | — | **built** |
| 1 | **SV-4** Paid upgrades kept | Q162 (D91); ledger version 6 | — | S | A new version of the ledger's file | An era bump over a real server keeps them | no | **built 2026-12-29** |
| 2 | **CF-11** What the page leaves out | 12.1, S12 | 5 (its engine) | — | — | — | no | **built 2026-12-29** |
| 3 | **OP-1b** The deploy as a stranger does it | What `RUNNING.md` does not say: who may run `systemctl` for the deploy, installing the unit, an example of the server's environment file and how to load it for `preflight` and `restore`; a line of the preflight that points to a rule that is gone | after SV-4 (same files) | S | — | Followed to the letter on the real machine | no | **written and rehearsed 2026-12-29**; the owner follows it |
| 4 | **A playtest with ears** | Two minutes of walking, one sortie with sound, a standoff with ENGAGE, a rescue, a shop, a phone in the hand, Safari or Firefox once | Owner | S | More work on something he does not want | Yes or no to each; Q137 decided | — | **now** |
| 5 | **FX-1** Nobody stands still for good | An operative who lies in the street gets out of it (Q163); a post whose clock is stopped for good (Q164); the door of the right compound where two sites lie side by side; an AI that buys one man out again and again on one job; a prisoner and a looted tent end a pact (Q160, D91); a takedown goes through the same door as every other way to go down; what a shield covers (Q165) and the beacon indoors (Q166); bail for a Firm that is at home, as S04 has it; a second intruder's shield; refusals that say no more than the view | Q163–Q166 | M | Several causes in one era; arrival at tier 3 and captures move | Each red first, through a `World`; 64 cities of 100 minutes with nobody still for 20; AI rejections 0; S14's reading again | `sm-era-15` | **built 2026-12-29** |
| 6 | **OP-1** The deploy (7e) | Proxy, copies fetched, the unit started, two people on two machines and two phones | 1, 3, 5, the owner's word after 4 | M | The first strangers | The list in 12.3 | no | after 5 |
| 7 | **CE-1** Street pace | As in 8.2, with the patrols' facing and shorter reach behind (Q80) | 5 and a baseline of its era | L | Patrols get easier twice in one era | As in 8.2, against a baseline of the era just before it | `sm-era-16` | **built 2026-12-29** |
| 8 | **AI-2** AI Firms buy upgrades | By the rules people have (Q161, D91); with it a stunned patrol no longer keeps a charge from being planted (Q175, D94) | 7 read | S | Changes what every later battery measures | An AI that owns one, bought by the player's command | `sm-era-17` | **built 2026-12-30** |
| 9 | **CE-2** The crowd | As in 8.2 | 7 | L | Drawing 40 figures: people already cost 8 to 15 draw calls each, and a tall phone goes over 120 in 10 of 384 views | As in 8.2 | bump | — |
| 10 | **WH-2** The street reacts | As in 8.2; AI Firms that do not fight run home (Q83); the beacon that rivals see (Q147) | 9 | M | The street stays empty | As in 8.2 | bump, battery | — |
| 11 | **SL-1** Honest lines | Sight and shots cross water, a line is clear both ways or not at all (Q75, Q78) | 7 read | S | Burns in port districts | No one-way pair of cells over 20 seeds | `sm-era-18` | **built 2026-12-30** |
| 12 | **WH-3** Push and cover | Push, stun, immunity, spread, half cover, bodies, charge and refill, noise, goods on the ground (Q123), parked cars as cover (Q128) | 5, 11 | L | Loss of control between players | As in 8.2 | bump | — |
| 13 | **CE-3** Street plan | As in 8.2 | 7 read | L | Two batteries in one era | As in 8.2 | bump, battery | — |
| 14 | **WH-4** Three more weapons | As in 8.2 | 12 played | M | — | As in 8.2 | bump, battery | — |

- **Before the playtest can start:** 1, 2 and 3; they share no file but the two text catalogues (one owner at a time). **5 is built**. 7 was built ahead of the playtest, because its pace is data and can still move. What waits for the playtest now: 14.2.
- **Why 5 comes before the deploy:** an era bump afterwards costs every player his sortie (S10), and what it repairs should not meet strangers.
- **Why 5 comes before the baseline:** in 9 of 64 cities of era 14 somebody stood still to the end, in 9 of the same 64 on era 13. Repaired later, it voids what CE-1 is measured against.
- **What CE-1 needs:** FX-1, then a baseline of that era just before it, `pacing 300 60000`, from the batch worker or, as for eras 12 to 14, from local runs (S14); its own reading of the soft-soled boots, because a slower patrol that
  hears one cell instead of two is easier twice; and AI Firms measure a street without upgrades, as ruled (Q161, D91).
- **One cause per battery** still holds for the eras marked with one. FX-1 needs a reading and no battery of its own, but it voids the one before.
- **CE-2 before CE-3.** The street plan first would tune the crowd once instead of twice, but it has to wait for a
  battery, and people are what the street lacks most: 0.1 in view, against 3 to 6 wanted.
- **In no slice, on purpose:** the rest of `09` (squad, Pace, following, territory; Q59 to Q61, Q65) waits for M9, and both
  operatives at the HQ (Q131) with it. Vehicles, the destroyed HQ and the beacon that rivals see are rules without
  anything that uses them: **Q147**. 19 numbers in `data/` have no reader by name; they go or get one with the slice that touches their file.

### 12.3 Before a public deploy

- [x] Firms kept (Q103), random seats and limits per address (Q105), nobody recognisable as a person (D68, Q106).
- [x] The world survives a restart (Q108). A deploy that changes the era still ends the sorties; the splash says so.
- [x] A sleeping city ages by the calendar (Q120).
- [x] The recovery code can be typed in (PL-0b). Tokens and codes are hashed with a key (Q121).
- [x] The look approved (D83).
- [x] **SV-3** done (2026-12-27); the daily copy of the ledger and the limit on HTTP requests followed in OP-1a (2026-12-28).
- [x] A Firm is released after 7 days away when no other is free (Q143, D86).
- [x] **UP-1** done (2026-12-28, era 14).
- [x] **WH-3a** done (2026-12-28, era 14).
- [x] **SV-4** done (2026-12-29): paid upgrades kept in the ledger for the season, so that an era bump does not take them (Q162, D91). No era.
- [x] The 36% ruled acceptable at 2.8% on era 13 (D73, Q110, D90); what is left has a name (S14, Q159).
- [x] **FX-1** done (2026-12-29, era 15; Q163 to Q166).
- [x] **CF-11**'s panel for an operative who lies in the street, against FX-1's engine (2026-12-29).
- [ ] **OP-1b**: `RUNNING.md` followed to the letter on the real machine, by the user the server runs as. Written, and rehearsed in a scratch folder with a stand-in for
      `systemctl` (2026-12-29); `systemd-analyze verify` has nothing to say, and nobody has started the unit, the rule or the proxy.
- [x] CF-9's first item: the page says when the connection is gone.
- [x] Ledger and world copied every day, old copies deleted, a restore that is tested (OP-1a).
- [ ] **Owner:** the copies fetched daily by another machine, 28 days kept; `ledger.json.key` once in a password manager (Q155, D88).
- [ ] **Owner:** `tools/deploy/deploy.env`, the server's environment and the unit filled in; the example unit has never been started.
- [ ] `SEED` of the first public city chosen on the era that is deployed, and walked by the owner (Q186, D96).
- [x] The splash can say that a new era comes tomorrow (Q185, D96).
- [ ] `COMMIT` and `ADDRESS_HEADER` set, `SEAT_SECRET` and `TICK_MS` not; compression in the proxy; the clock synchronised
      before the server starts: `npm run preflight` says so for all but the proxy (`RUNNING.md`, "Before you let strangers in").
- [ ] Two people on two machines play one evening on the real host, phones included. No real phone has run the game.
- [x] Pictures by others no longer tracked (Q148, D86); the history still has them.
- [ ] Suite, `smoke`, `ui`, `mobile` and `gallery` green on the commit that is deployed.

## 13. The plan up to street pace (2026-12-29, carried out but for the playtest and the deploy)

What section 12.2 lists, worked out for the slices that come before street pace. Where this and a ruling differ, the
ruling holds. Goal of the round: **a person can play an evening without getting stuck or wondering what happened**, and
then strangers can be let in.

### 13.1 Order

| Step | Slice | Who | Era | Can start | Done when |
|---|---|---|---|---|---|
| 1a | **FX-1** Nobody stands still for good | engine agent | `sm-era-15` | **built 2026-12-29** | 13.2 |
| 1b | **CF-11** What the page leaves out | client agent | no | **built 2026-12-29** | 13.3 |
| 1c | **OP-1b** The deploy as a stranger does it | server agent | no | **written and rehearsed 2026-12-29**; the owner proves it | 13.4 |
| 2 | **The playtest** | owner | — | **now** | 13.5 |
| 3 | **OP-1** The deploy | owner, with help | no | after 1 and 2 | 12.3 all ticked |
| 4 | **CE-1** Street pace | engine agent | `sm-era-16` | **built 2026-12-29**, before the playtest: the pace is one block of data and moves after it | 13.6 |
| 5 | AI-2, CE-2, WH-2, SL-1, WH-3, CE-3, WH-4 | — | as in 12.2 | after 4 | as in 12.2 |

1a owns `engine/`, `data/`, the fixtures and their tests; 1b owns `client/`, the browser gates and S12; 1c owns
`tools/deploy/`, `server/preflight.js` and `RUNNING.md`. The contract between 1a and 1b is the table at the end of 13.2.
Each piece is committed on its own; the gates run once more on all of them together.

### 13.2 FX-1, era 15

One rule each, a red test first through a real `World`.

| # | Rule | Decided by | Notes |
|---|---|---|---|
| 1 | **A man who lies in the street is taken in after 2 minutes** (`arrest.downedTicks` 1200), by the Authority, in the way a patrol does it now. A patrol beside him takes him at once, as today. Hands on him, friend or captor, stop the count; it goes on where it was when they are broken off | Q163 | Counted for everybody, AI Firms too. A man put down inside a compound is laid at its door, and the count begins there |
| 2 | **He can give himself up**: an order open only to a man who lies there; custody the same tick | Q163 | After it bail, a replacement or a recovery job, as always |
| 3 | **A post in deadlock ends**: 1800 unbroken ticks of `defenceBreached`, and the job is over for that Firm without pay and without a mark against it. Leaving for a moment starts the count again | Q164 | The AI takes no other job at that site for a while, or it stands there again |
| 4 | **He goes in at the door of his own job** when two sites lie side by side: the site of the job he is on first, then the nearest, then the lowest id | engine fault | For people and AI alike. Seeding keeps its spacing: moving sites would change every map |
| 5 | **An AI Firm does not buy the same man out on the same job for ever.** Taken twice on one job, it gives the job up with the second bail | engine fault; the 2 is a starting value | Its burns count on the way back too |
| 6 | **Protection covers a man on the ground**: no capture while it lasts, on landing and after a restart. The Authority is not a Firm and may take him | Q165 | The refusal is the one a shot gets |
| 7 | **The beacon pauses while its man is indoors** and goes on when he steps out | Q166 | Paused is already a state the page shows |
| 8 | Taking a partner prisoner, or emptying his tent, ends the pact and costs standing | Q160, D91 | |
| 9 | Every way of going down is one way: what he carried falls, what he had drawn is gone | engine fault | |
| 10 | Bail while the Firm is at home: he waits, free, and comes with the next landing | S04 | |
| 11 | A Firm's protection ends with its first hostile act at a tent, whoever got there first | D77 | |
| 12 | A refusal tells no more than the view does | D68 | Checked to the letter, as in `who_is_who` |

**Measured before it is called done.** 64 cities of 100 minutes: no Firm stands still for 20 minutes, no man is bailed
more than twice on one job. AI rejections 0. S14's reading, 300 cities and three runs or more against era 14: never
reaching tier 3 stays near 2.1%, completed jobs do not fall beyond chance. `sm_worldday 12` with each moved row named.
**If arrival gets worse beyond chance**, the first suspect is rule 1, because custody costs an AI Firm bail; tune
`downedTicks` for that, never the ruling's two minutes without asking.

**What the page gets from it:** for a man of his own who lies there, the ticks left and whether the order to give up is
open; `beaconPaused` with its reason; for a post, the ticks of deadlock left; events for custody that say why; and that a
job ended in deadlock.

### 13.3 CF-11, the page

1. **A panel for a man who is down.** What it means, how long until the Authority comes, who may help, GIVE UP. It takes
   the place of the stance and hand buttons, which do nothing then. The state pills say DOWN, not UNSEEN.
2. **The board says where.** District, walking time and direction from him for every offer, as PLACES does; two of a kind
   are told apart by that. Not on the splash, where he has not landed.
3. **First deployment in short steps, when they matter,** not a wall of text: walking and the board at the landing; a
   standoff, the first weapon in the hand, being down, custody, the shop and the tent each at their first time, once in a
   browser, to be closed with one press. The list stays readable under CITY INFO.
4. **Words that are wrong or missing:** the cache is looted, not "lost if the HQ falls"; upgrades end with the season;
   how a raid ended; police drawn to a post he holds; whoever empties a tent is told what he got. The last two may need
   the server to address an event: list them for 1a if so.
5. **One Norwegian word for each thing,** in a short table in S12: operative, HQ, dropship, standing, cover shop, job,
   sortie. A test holds the catalogue to it.
6. The banner says "helping him up" instead of "travel to site" while he does. With reduced motion a door shows a still
   frame for a moment.

Proof: `ui` and `mobile` in both languages with a stage scene for each new state, `tools/layout.mjs` knows every new part,
no text under 11 px, and a run from the splash to a banked sortie that reads only what is on the page.

### 13.4 OP-1b, the deploy

`RUNNING.md` followed by somebody who has never seen it: which user the server runs as and what it may do with
`systemctl` (one narrow rule, written out with placeholders), installing the unit, an example of the server's environment
file, loading it for `preflight` and `restore`, the first start with an old ledger. The preflight line on street attacks
is brought up to date. The owner follows it once on the real machine; nothing here is proved until then.

### 13.5 The playtest

About half an hour, better with a second person. Yes, no, or a word to each:

1. Two minutes of walking with sound. Pleasant? Too fast, too empty?
2. One job from the board to the bank. Was it always clear where to go?
3. A fight with ENGAGE. Clear what happened, and why?
4. Going down once. Clear what that means and what can be done?
5. A rescue, or a bail. Worth it?
6. The shop: is any upgrade worth its price?
7. The sound after ten minutes: does anything tire?
8. A phone, upright and sideways. Safari or Firefox once.

What changes with the answers: **1 decides how far CE-1 slows the street**; 2 to 4 go into the next slice of the page; 6 into the prices;
7 into the levels in the tokens.

### 13.6 CE-1 afterwards

**Built on 2026-12-29 as era 16, ahead of the playtest.** What came of it: S02 (pace), S03 (a patrol's back, and the boots apart), S14 (the reading). If the owner finds the pace wrong, the
numbers in `data/pace.json` move and nothing else (Q173). What follows was the plan.

A baseline of era 15 first (S14's reading serves if nothing lands in between), with no AI Firm owning upgrades (Q161). Then
8.2's CE-1 with the patrols' facing (Q80), read apart for a Firm with the soft-soled boots, since those and a patrol that
hears less behind it add up. If the owner finds the street right as it is, CE-1 shrinks to the facing.

### 13.7 Left out on purpose

Nineteen numbers in `data/` without a reader and a dozen unused exports: each goes with the slice that touches its file.
Large pictures in the repository: only on the owner's word, because taking them out of the history rewrites it. Q54, a
band for the time to tier 3: after CE-1, when the pace is final.

## 14. The plan from here (2026-12-31, after era 20 and all seventeen interiors)

Goal: **the owner walks in the city and says what it lacks, a few friends play on a real server, and the street fills with
people.** Beside that the insides become places (`13`), which waits for nobody. What is built, with its commits: 12.1.

### 14.0 The queue (2027-01-02)

**In `dev_night`:** era 26: a compound is off the street in every rule; sound in the seventeen insides, the page's repairs inside, the engine's after the sixth audit; guests with opening hours, seven floor plans of their own, sites that keep their place, the light of LT-1. Suite 2061, seven checks green. Before that era 20, the seventeen insides, the fronts, the shop windows, `ws` 8.23.4, the rooms behind the menus (IN-5 whole), and **CV-1 and CV-4**
(colours, heights, lamps, name and glyph by city; water that looks like water), **CV-2** (house types by city), the menu at the
right on phones held sideways and the ship's panel always in reach; all approved by the owner and pinned. **CV-3** (fronts) and **CV-3b** (roofs) since 2027-01-01.

| # | What | State | Waits for |
|---|---|---|---|
| 1 | **IN-6** floor plans: office, club and restaurant have their own (era `sm-era-21`) | **Done** 2027-01-01 (D105) | |
| 2 | **CV-3b** roofs of the works and the port dressed again: pipes, vents, tanks, steam on the new house types | **Done** 2027-01-01 | CV-3, the same files |
| 3 | **LT-1** light: roofs in tones, lamps with dark between, one large sign for several small ones, less hue in the walls by day | **Done** 2027-01-01 (D105), pinned | |
| 3c | **LT-1b** compounds: the lamp at the door, the cold strips, walls at 70%; furniture as bright as before | **Done** 2027-01-01 | |
| 3b | **IN-6b** rounds inside the shared office plan; plans for shop, bank, metro and server hall (era `sm-era-22`) | **Done** 2027-01-01 (D105, D106) | |
| 4 | **IN-8** guests who react (era `sm-era-23`) | **Done** 2027-01-01 (D104, D107) | |
| 4a | **IN-6c** a site keeps its place when others come up beside it (era `sm-era-24`) | **Done** 2027-01-02 (D107) | |
| 4b | **IN-7** sound: a bed for each of the seventeen places (S15; no era) | **Done** 2027-01-02 | |
| 4c | **GI-1** what the sixth audit found in the engine: nobody is arrested through a wall, guests' numbers tell nothing, they notice a man put down, stay when one steps out and in again, and come again (era `sm-era-25`) | **Done** 2027-01-02 | His word on guests behind a wall |
| 4d | **PI-1** what it found on the page: an arrow inside, opening and closing said, the shot drawn, words that contradict each other | **Done** 2027-01-02 | |
| 4e | **GI-2** a compound is off the street in every rule, company needs a clear line (era `sm-era-26`, D108) | **Done** 2027-01-02 | |
| 4f | **IN-9** a closed club and a closed clinic look closed (D108; S15; no era) | **Done** 2027-01-02 | |
| 4f2 | **IN-9b** a closed bank looks closed (D108; S15; no era) | **Done** 2027-01-02 | — |
| 4g | A way back in the deploy script (game-ops) | **Done** 2027-01-02, tried offline | |
| 5 | **The deploy**, after 4e | Rehearsed on era 24 (2027-01-02) | The owner |
| 6 | Steps 3 to 8 below | Not begun | The playtest |

**Beside the queue, with the owner:** the playtest (14.3), which nothing holds up; the deploy (step 5), whose script and unit
are ready and tested without the server. **He deploys before the playtest** (2027-01-01), to play on the real server; until strangers come, an era
more costs nobody but him.

**Cities differ now in colour and in their houses** (distance of the mix of types 0.73, was 0.22). What is still the same everywhere
is the street grid, and with it two in five office blocks that are too small for a tower: that is CE-3a.

### 14.1 Order

| Step | Slice | Who | Era | Starts | Done when |
|---|---|---|---|---|---|
| 1 | **A fifth audit**, of eras 17 to 19 and of the new look, by two who built none of it | audit | — | **done 2026-12-30**; eleven of twelve faults of the page repaired, the premises went in on their own (D101) | Every finding reproduced; a phone still draws 128 calls in the fullest street staged (city 2025, 29,17; forty people), 114 without them: the patrols are 27 |
| 1b | **RL-2** A full city: at most four men to a Firm (Q196, D100), five jobs for everybody who is there (D18), a building ends the count towards a burn (Q197); AI-4 and what else the audit found | engine | `sm-era-20` | **built 2026-12-31** | Never tier 3: 1 of 2400 (14 on era 19); 50 cities awake for 28 hours, everybody lands with a man and has five jobs (S14) |
| 1c | **IN-3** The other nine places | page | — | **done 2026-12-31** | He has seen them; none taken for the place it is nearest to |
| 1d | **IN-4** Fronts, names on the board and in the banner, cover in the legend; the pinch check of `mobile`, red once in four | page | — | **done 2026-12-31** | `ui`, `mobile`, Norwegian; he has seen the fronts |
| 1e | **IN-5** Rooms behind panes (Q213) | page | — | **done 2026-12-31**: shop windows seen from the street, and the room behind the menu; the tent has no menu and so no room | The pane stays readable |
| 1f | **IN-6** Floor plans of their own: office, club, restaurant first (Q212) | engine, page | bump | after 1h | S14; never tier 3 no worse beyond chance; before step 5, because eras cost nothing till then |
| 1g | **IN-8** Guests who react (Q210), then **IN-7** sound | engine, page | bump | after 1f, and after he has ruled on numbers, hours, hiding and what the AI does | With CE-2 if it comes first: the same people |
| 1h | **CV-1** colours, heights and glyph by city, **CV-4** water that looks like water; then **CV-2** house types, **CV-3** fronts (`14`, D103) | page | — | **Done 2027-01-01**, approved and pinned | He has seen them, then pinned |
| 2 | **The playtest** | owner | — | **now**: nothing stands before it | 14.3 |
| 3 | **What the playtest asks for**, in one era: pace (Q173), rounds (Q174), prices | engine, page | one bump | after 1b and 2 | 14.4 |
| 3a | **CE-3a** The ground anew: street plan, places, one large line, a character for each city | engine, page | bump, re-pin, reading | after 2; he sees four plans side by side before it is built | `14`, section 10; distance between cities at least 0.5; S14 |
| 3b | **CE-3b** Fences and estates, then **CV-5** boats, park, market, station | engine, page | bump | after 3a | No AI Firm stuck; S14 |
| 4 | **The first public city** (Q186): the script of a first evening in many cities on the era of step 3 | engine | no | after 3b | Home with pay in most runs; walked by the owner |
| 5 | **OP-1** The deploy | owner, with help | no | after 3 and 4; script and unit **ready 2026-12-31**, never run against the server | 12.3 all ticked; a small evening with friends |
| 6 | **CE-2** The crowd, the engine's half | engine | bump | after 2; before 5 if he finds the street empty | 14.5 |
| 7 | **WH-2** The street reacts | engine, page | bump | after 6 | 8.2 |
| 8 | **WH-3** Push and cover, then **WH-4** Weapons | — | a bump each | after 7, in that order | 8.2, 12.2 |

**Why this order.** Three eras in one day cost nothing while nobody plays; from step 5 on each ends the sorties of real people (S10). So
everything known goes into one era before it, and afterwards one a week at most, said on the splash the day before (`NEW_ERA_AT`); a fault that
can be exploited does not wait (D96). The crowd changes how full a server's tick is and how the street plays: better before strangers know the city, if he misses people.

### 14.2 What waits for whom

- **For the owner's playtest:** steps 3 to 6.
- **For the owner's hands:** the machine, `deploy.env`, the daily copies fetched by another machine, the key in a password manager (12.3).
- **For nobody:** 1f, 1g, LT-1, and repairs of the page. New looks he has not seen are shown before they are pushed.
- **Stops the line and is asked:** a red gate that is no fault of the gate; arrival at tier 3 worse beyond chance; anything
  that goes further than a ruling; a change of the pinned look that he has not seen.

### 14.3 The playtest

Half an hour, better with a second person, on the newest version; with sound; begin by day and stay into the night.

1. **The pace of the street (Q173).** Pleasant, too slow, too empty? Beside the number as built (6) stand 4, 9 and 12.
2. **The quiet edges (Q174).** Four patrols walk nearly one round, so three quarters of the streets never see one. Right, or dead?
3. **Waiting for a gap.** At a site that patrols pass, the longest wait is a minute at the median and almost ten in one of ten. Tense, or dull?
4. **The new look, in motion.** Too dark, too strong, too busy? Is he, his ring and a patrol found at a glance, by night and in rain? Mist and trees: do they please or disturb?
5. One job from the board to the bank. Was it always clear where to go?
6. A fight with ENGAGE; going down once; a rescue or a bail. Clear what happened and what could be done?
7. The shop: is any upgrade worth its price? The disruptor with its three charges: useful, or fiddly?
8. The sound after ten minutes: does anything tire? Is the city too quiet behind an open pane?
9. A phone, upright (it starts nearer now) and sideways. Safari or Firefox once.
10. Go into three compounds without reading the board: what place is each?
11. Guests: did you notice that a place was open before you went in? Is stopping one worth it, or does the alarm go up anyway? Does it feel like hiding to stand among them?
12. The sound inside after ten minutes: does any place tire?

| Answer | What follows |
|---|---|
| 1: faster or slower | `data/pace.json`, in the era of step 3 |
| 1: too empty | Step 6 goes before step 5 |
| 2: dead | Two patrols in the middle and two round the edge, with a reading of its own, because the first way of a new player changes |
| 3: dull | The same change, or the distance at which a patrol keeps a charge from being planted |
| 4 | Values in `style_tokens.json`, no era; then the look is pinned again |
| 5, 6 | The next slice of the page |
| 7, 8, 12 | Prices in `data/`, levels in the tokens |
| 11 | The `guests` block of `data/areas.json`, with the next era |

### 14.4 The eras of steps 1b (built) and 3

Parts separable, a reading for the whole of each era (eight runs of 300, fixed beforehand). Points 1 to 3 are step 1b, against era 19; point 4 is step 3:

1. **AI-4**: one landing in four of an AI Firm begins with a look into the nearest market (Q192, D98). Measured roughly: 0.4 ± 0.3 minutes later at tier 2.
2. **Heat by the band a person sees** in the two rules that still read the number: when to break off at a hot post, and when to pay bail. Measured roughly: 1.4 to 1.1 bails a world, nothing else beyond chance.
3. **A full city.** After four to ten hours awake every one of the 64 places was taken by men in custody, and whoever landed then had an HQ and no operative, for the rest of the season. It was so before era 16. A Firm has four men at most. Rescues no longer eat the jobs of the pool, the pool is filled for the tiers that are there, and an AI Firm with an empty board goes home. **New in the readings: a city awake for 28 hours**, since 100 minutes never showed it. The smaller findings go with it (`dev-log.md`).
4. The pace and the rounds, as he answers. The rate at which AI Firms stun is set by what people do (Q193).

### 14.5 CE-2, the engine's half

As in 3.4 and 8.2, with what is known now: drawing is solved (forty people, 102 calls on a tall phone), so what is left is where they walk. They keep to
pavements, stand, turn aside for one another and for him, and never stand on one spot: today they walk through each other and their shade adds up to black. Nobody
hides a patrol: its ring is drawn over the crowd. The tick with 960 walkers and 16 seats stays under 10 ms at the 99th percentile, and a view does not grow by them. A simpler
figure (150 triangles, about 700 now) only if a phone asks for it.

### 14.6 Noticed, and where it goes

| What | Where |
|---|---|
| Defend is the one kind of job that got harder in era 16: 5.4 done a world on era 15, 4.6 on 16, 5.0 on 19. The cause is not found | Closed, unless a person feels it |
| At 24 of 317 sites with a charge to plant a round never leaves | The disruptor helps; the rest is Q174 |
| The floors inside are still about 80% plain at 3.5 cells | IN-6: furniture alone cannot mend it |
| 128 draw calls on a tall phone in the fullest street staged; limit 120. Four patrols are 27 of them | A patrol as one mesh: with CE-2 |
| The first evening of a player who meets four patrols on one round at a site to sabotage: AI Firms give up after 15 minutes, a person is told nothing | Q174 |
| A page load is 74 requests; the suite allows 75 (burst 1200, two loads in each of eight tabs). It was 55 a week ago | The slice that needs a third new file raises the burst or joins two |
| The compound is grey and evenly lit beside the painting: no dark walls, few cold strips | LT-1 |
| Light and reflections, at most 5% on average (D97): no test, last counted before CV-1 | Light on wet ground inside research 1.00% after CV-3; the average of light alone with LT-1 |
| Frame times of the new figures were never taken on a quiet machine; nothing was ever timed on a card | A probe by the ally's method: read one pixel back after each frame; 32 frames, the first 7 dropped, the lower quarter; the part off and on seven times, the whole twice, on a quiet machine |
| Walkers who do not walk through one another: each claims his next cell in the order of ids, else the free cell at his right, else he waits; the player's cell and the one ahead first. Untried by anybody | CE-2 |
| Sound beds: one long loop for a hum; drips and clicks as events at uneven times, not in the loop | IN-7 |
| A guest who comes in later sees a guard who was put down before, and runs: two in three within 3 s | After the playtest: logical, but hard on whoever comes second |
| In a house, offline, on a small phone with a notch a message left over lies on CITY INFO, 4 s at most: on 360x640 none of its three places is free (measured). Nothing new is said while offline | Left alone: wait for the playtest |
| Nobody sees a watched vault in an open bank any more, since its guests stay before the counter | Playtest, question 11 |
| Graffiti (NV-4) never built | Dropped unless he misses it |
| The assault on a Firm's HQ (D63, "the long goal") stands in no milestone | M9, after WH-3 |
| No large signs in residential streets: every wall that could carry one has balconies | Asked in passing, not wished for so far |
| Fences round yards that stop walking and let sight pass; more grass | CE-3b (`14`) |
| Compounds and yards in the look set: no pinned picture guards them | The next pinning |
| 19 numbers in `data/` and some fifty exports without a reader | With the slice that touches the file, as in 13.7 |
| `ui` red once in four full runs on a machine at load 60: "Enter fires at him, and the page says HIT". The check fires once and waits; the cause is not found | When it comes again: does the shot get lost, or the word? |
| Lamps differ by city in CV-1 (35, 70 or 95% warm): added on the way, not asked for | Told to the owner with the pictures; stays unless he says otherwise |
| The three upgrades in the market's window can only be told apart close to; the tent's window is hard to see at night | The room behind the menu shows the upgrades; the tent stays |
| The loudest single view has 6.4% strong colour (5.3% before CV-2); signs alone 4.3%, limit 5% | Accepted with CV-2; CV-3 must not add to it |
| 568x320 is no screen of the gate: its own rules for the ship's panel have no test | With the next slice of the page |
| Q54, a band for the time to tier 3 | After step 3, when the pace is final |
| Pictures in the history of the repository | Only on the owner's word: it rewrites history |
