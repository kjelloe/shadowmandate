# 09 — Lessons from the 1993 squad-city reference

*Assessment and proposal, 2026-12-25. Its questions Q56–Q66 are ruled in D75. **Built since:** LK-0, and of
PL-0 the command allowlist, the ledger at drop-in and the item buttons. **Replaced by `10`:** LK-1 to LK-5,
PL-1b, PL-1c and PL-2. **Open:** the rest of PL-0 (slices PL-0b and UP-1 in `10`, section 12), PL-1a, and the
squad phases PL-3 to PL-7 behind M9. Section 1 describes the game before that day.*

Companion to `08_reference_mission_taxonomy.md`, which covers mission types; this one covers look,
play and scale. Measured against `sm-era-4`, commit `672def6`.

**The request (owner):** make the game look and play like Syndicate (Bullfrog, 1993), but in a
single live city, with multiple players.

**How it is read here.** Shadow Mandate keeps its own name, world, Firms and art. What is borrowed
is mechanics, proportions, readability techniques and rendering methods, as measured. No map,
mission layout, name, logo, sprite, palette, sound or interface art of the original is copied or
imported. "Looks like" is expressed as style rules that original art follows.

**Names.** The title is used in this file as in `08`: for research. D8 bans it from filenames and
shipped artifacts, so this file is not named after it. Below it is "the reference".

**Sources.** `[R02]` = document 02 of the analysis in `gameanalyzer/syndicate/`; `[R-img]` = my
measurement of its images. Shadow Mandate facts name a file. "Measured" = run or counted for this
document. "Calculated" = arithmetic on measured values. The analysis itself never ran the original.

---

## 0. The short answer

1. **The city's walls draw as pure black because of a rendering defect, not an art choice.** The
   wall colours in the tokens never reach the screen (1.3). Fix this before judging any look.
2. **The scale is already right.** In figure heights, agent speed, building footprint and screen
   framing are close to the reference. Storeys, crowd density and the pace of everyone who is *not*
   an agent are far off.
3. **A player cannot use a weapon, rescue, capture or drive.** The engine has the commands; the
   client never sends them (1.4). "Plays like" starts by connecting what exists.
4. **Most borrowed mechanics fit V2 (M9–M14).** The true conflicts are few: direct control of four
   agents (D1), the pinned look (D48), passive civilians (D64), drug imagery (D23) and early
   territory (V3).

---

## 1. Where Shadow Mandate stands today

### 1.1 What is built

M0–M6 and M8 are done and M7 is done as far as it can go solo (`CLAUDE.md`). One Firm has one
operative. The player drops in, gets a Field HQ in a safehouse, takes contracts (six types), avoids
patrols, cameras and beams, enters 24x16 compounds, and banks by evacuating. Three AI Firms play by
the same commands. The server already hosts several seats with fog-filtered views. The public deploy
is held for the "36%" heat spiral (D73, D74).

### 1.2 Measured

One reference tile is compared with one cell through the height of a person: 1.455 model units x
0.125 = **0.182 cell** here (`asset_factory.js`, `style_tokens.json` `scale.figure`), 0.74 tile in
the reference `[R02]`. So **1 cell = 4.07 reference tiles** (calculated). All conversions use this.

| Property | Value | Source |
|---|---|---|
| Camera | Orthographic, pitch 45, azimuth 45 plus quarter turns, 3.5 cells across, zoom 1.5–70 | `scene.js`; D54, D63b, D66 |
| Figure on screen | About 47 px of 720 at 1280x720 (calculated) | as above |
| City | 64x64 cells, 3–5 districts; **57–58% building mass**, 42–43% other ground | measured, seeds 4711 and 90210 |
| Building height | Median 1.13 cells, middle half 0.75–1.5, cap 3.8 | measured, `blockMassing` |
| Building footprint | Median parcel 3 cells | measured |
| Window rows | **12 per wall box, whatever its height** | `buildWindowData`: 64 texels, pitch 5 |
| Tick | 10 Hz, integer, hashed | `CLAUDE.md` |
| Firms, agents | 16 slots, 64 agent slots, 1 agent in play per Firm | `state.js`, `hq.js` |
| Patrols, civilians | 4 and 8 per district: 12 and 24 on seed 4711 | `citygen.json`, `civilians.json` |
| Server tick | Median 0.06 ms, 99th percentile 0.57 ms, three AI Firms deployed | measured on this machine |
| One view message | 6.3–7.1 KB of JSON, sent whole at 10 Hz; **62–65% is static** (buildings, sites) | measured, `view.js`, `world.js` |
| Sound | None | no audio code in `client/js` |
| HUD | 3 stance buttons, 3 pills, banner, 180 px radar, up to 14 controls and pills at the right; 11 tabs in City Info | `index.html`; D68 |

### 1.3 How it looks

The tokens describe a dark blue-grey city. The screen shows black shapes with a star field of
windows, cut by grey roads (`debugging/district-commercial.png`, `debugging/area-look-02-street.png`).

| Image (play area only) | Exact black | Mean brightness, 0–255 |
|---|---|---|
| Our four street shots | **67–85%** | 15–25 |
| Our compound shot | 0% | 67 |
| Reference crops, three `[R-img]` | 12–20% | 62–73 |

No wall token is black; the darkest is `#20242F`. **The cause, read in the code:** `blockMaterialFor`
in `terrain3d.js` sets `vertexColors: true` on a plain `BoxGeometry`, which has no `color` attribute
(checked: absent). The shader of the pinned three.js (0.165) multiplies the wall colour by that
attribute, and an unset attribute reads as 0. Only the windows survive, because they are emissive.
I have not rendered the fix. The lighting note in the tokens records an earlier attempt to cure "the
whole city read as black" by moving the key light; that could not have worked.

Two more points. The operative vanishes behind buildings; only a ring shows. And twelve window rows
on a median wall make a floor half a person high, so buildings read as models.

### 1.4 How it plays

- **Eight player commands have no sender in the client:** cancel evac (12), enter and leave vehicle
  (22, 23), use item (30), rescue (31), capture (32), abandon contract (41), site action (42). The AI
  sends only 30 and 41 of these, and 30 only on the badge errand, which is switched off
  (`aiSeeksCredentials` 0).
- So a player has no weapon on the street, and **TAKE BADGE cannot be reached**: it needs a stunned
  guard, and only the disruptor stuns (`combat.js`, `access.js`). This is the 8e defect again, one
  step further up the chain.
- **No vehicle is ever created** outside tests. The cars on the avenues are client theatre (S17).
- **The three vendor upgrades do nothing.** `softSoles`, `cargoHarness` and `jammerII` (90–180 from
  the bank) are stored, hashed and sent, but no rule reads them.
- **Patrols and civilians move about ten times too fast beside the agent:**

| Mover | Here, cells/s | In reference tiles/s | Reference, tiles/s `[R06]` |
|---|---|---|---|
| Agent on a street: sneak, move, hurry | 0.20, 0.47, 0.74 | 0.8, 1.9, 3.0 | 0.64 neutral, 1.6 full, 2.6 best legs |
| Patrol: route, alerted | 3.3, 5.0 | **13.6, 20** | 0.76–1.1 |
| Civilian: walk, flee | 2.5, 5.0 | **10, 20** | 0.64, 1.6 |
| Client hover car | 1.2 | 4.9 | 4.0 |
| `vehicles.json` transport, on a street | 12 | **49** | 4.0 |

  `baseSpeed` went from 96 to 9 in the M6 pacing pass (`agents.json`). The others did not follow, and
  the patrol cadence is a literal in `agents.js`, not a ruleset number. Also, 18–21% of patrol route
  steps jump 2–9 cells at once (measured, two seeds).

---

## 2. What makes the reference look and play as it does

| Property | Measured | Doc |
|---|---|---|
| City grid | 128 x 96 tiles, 12 levels, 256 blocks shared by all cities | R02 |
| Block | 64 x 32 px top, 16 px sides; a level is 0.41 tile in a true projection | R02 |
| Building | Median 40 tiles, 8 levels (3.3 tiles, 4.4 people); door 2 levels | R02 |
| Ground | 54% walkable ground, 17% structure, 7.5% road | R02 |
| Facades | Stacks: base, brick, ledge, window band, eaves, roof. Only 26% of tiles repeat the one below | R02 |
| Camera | Fixed 2:1 view, no zoom, no turning; 512 x 400 world area | R02 |
| Palette | 16 colours. About 7 fixed, 9 change; five palettes make five cities. Median 8 in a tile | R02, R12 |
| Dark and light | 4 colours cover 69% of tile pixels; lit windows are 2% | R02 |
| Face brightness | Left 104, right 86, **top 78**: roofs darkest | R02 |
| Mid tones | Checkerboard dither. Light pools are painted on the ground | R02 |
| People | 17–23 x 29–33 px; legs, torso, head; 8 directions, 4 walking frames | R03 |
| Role and team | Body shape shows role; the head shows team; heavy guns have their own outline | R03 |
| Hiding | City drawn once. After each person, the tiles in front are drawn back. **Roofs never removed; hidden agents vanish**, only a number shows | R02 |
| Squad | 4 agents; orders single or group; all sent to one tile; "spread out" is a 4.5-tile square | R06 |
| Three drugs | Effect = distance between dose and habit. Unmodified: falls after 49 s, gone at 82 s. Best mod: 11 min 45 s | R06 |
| Shots | No hit roll. A bullet flies in half-tile steps and hits what it touches; 1 bullet = 1 health; agent dies at 17 | R07 |
| Persuasion | Need 1 civilian, 4 guard, 8 police, 32 agent. Followers count 1, 2, 2, 5; brain multiplies | R07 |
| Followers | Walk to the leader's destination, copy doses, pick up guns, fire on the leader's order | R07, R08 |
| Walking | Straight line, then slide along walls. 75–94% of reachable targets reached; a failed order never ends | R06 |
| Civilians | Road is a wall for them; flee any gun in 6–9 tiles; about 87 per mission | R06, R08, R04 |
| Police | React to a drawn gun. Alert lasts one shot. Nobody tells anybody | R08 |
| Guards | React to any agent in 5–7 tiles; 181 of 466 start in ambush | R08 |
| Vehicles | Lane arrows in tiles, no route plan; car 4.0 tiles/s; run people over | R06, R07 |
| Objectives | Persuade, kill, protect, take, destroy, use vehicle, evacuate; 28 of 50 missions end with "bring everybody back" | R04 |
| Scripts | Eleven commands: walk, board, wait, wait for agent, wander, won, lost... | R04 |
| Territories | 50; winning opens neighbours. Income = population in millions x 14 x tax / 10 a day. No mission reward | R09 |
| Research | 21 subjects, 10 days down to 1 by funding; fastest costs ten times slowest. A captured gun gives 25% | R09 |
| Difficulty | 10 armed opponents in the first five missions, then about 51–53 throughout; after that better guns, mods, faster decisions | R05 |

---

## 3. Gap analysis

Effort: **S** = one slice on one surface. **M** = two or three slices, or engine plus client.
**L** = a milestone. "Fit" is against the design of record.

| Property | Reference | Today | Gap | Fit | Effort | Touches |
|---|---|---|---|---|---|---|
| Wall colour | Walls glow, roofs dark | Walls black | Defect | Fits D46; look repin Q56 | S | S15; `terrain3d.js` |
| Storey height | Door 1.1 people | Floor 0.5 people | Floors three times too small | Q56 | M | S15; `terrain3d.js` |
| Building height | 4.4 people | 6.2 median, 21 cap | Too tall; hides streets | Q56 | S | `blockMassing` |
| Footprint | 40 tiles | About 50 | None | — | — | — |
| Open ground | 54% | 42% | Fewer places to fight and gather | **Conflicts D55, D58** (no citygen change for look) → Q58 | L | S01; `citygen.js`, era |
| Camera pitch | 30 | 45 | Steeper | **D54** rejected 40 → Q57 | S | S12; `scene.js` |
| Zoom | 11.3 tiles across | 14.2 | Small | Fits (D63b) | S | `scene.js` |
| Palette | 16, 7 fixed | 800–1,800 on screen | No limited palette | Q56 | M | tokens, new pass |
| Hidden agents | Number only | Ring only | We can do better than both | Fits | S | `scene.js` |
| Squad | 4, direct | 1 | Core of the feel | **D1**, V2 M10/M12 → Q59 | L | S02, S07, S12 |
| Doses | 3 bars | 3 stances | No boost with a cost | **D23, D1** → Q60 | M | S02, S03, S04 |
| Weapons | 8, always at hand | 3 in engine, 0 in client | Not connected | Fits D6 | M | S04, S12 |
| Lethality | Kills | Downs only | Keep ours | D6 stands | — | — |
| Followers | Crowd as resource | None | Missing | **D64** (never targets), `08` → Q61 | L | S04, S17 |
| Crowd density | 87 on 12,288 tiles | 24 on 67,900 equivalent | 20 times thinner | Fits; number delegated by D64 | M | S17, S11 |
| Crowd and patrol pace | See 1.4 | About 10 times too fast | Balance change | Q62 | M | S02, S03, era |
| Police reaction | Drawn gun | Sight only | No reason to holster | Fits D44 → Q62 | M | S03, S04 |
| Vehicles | Driven, dangerous | None real | Missing | D34: V2. Running people over **conflicts D6** | L | S02 |
| Chains | Up to 5 steps | 1–3 stages in one type | Partly there | Fits D41 | M | S06 |
| Research | 21, funded over time | 3 inert purchases | Missing | Fits D50 → Q64 | M | S06, S09, S10 |
| Territory, tax | 50 countries | None | Missing | **V3 (S&T milestone)**, D7, D16 → Q65 | L | S06, S10 |
| Difficulty | Count, then quality | Fixed 3 guards per compound | Flat | Fits D42 | M | S16, S17 |

---

## 4. Look: a style guide

All colours go to `client/assets/metadata/style_tokens.json` (D46). Everything in this section is
client-only: no era bump, no fixture change. It does revise the look pinned by D48, hence Q56.
Values are starting points for the gallery and a screenshot, not verdicts.

### 4.1 Camera — `scene.js`

| Setting | Now | Proposed | Why |
|---|---|---|---|
| Projection, azimuth | Orthographic, four quarter turns | Keep | D54, D66 |
| Pitch | 45 | 45 now; try 35 after 4.2 (Q57) | A wall hides 1.0 x its height at 45, 1.43 x at 35, 1.73 x at 30 (calculated) |
| Default zoom | 3.5 cells | **2.8** on desktop, 3.5 on phones | 11.4 tiles across, against 11.3 |

D54's rejection of 40 was right for the heights of that day. With a median wall of 0.8 instead of
1.13, pitch 35 hides about as much street (1.14 cells) as pitch 45 does now (1.13).

### 4.2 Blocks and storeys — `terrain3d.js`

| Rule | Now | Proposed |
|---|---|---|
| Storey | None; 12 rows stretched over any box | **0.30 cell** (1.65 people); rows = round(height / 0.30) |
| Window pitch along a wall | 0.06 cell | 0.25 cell |
| Median height | 1.13 | **0.8** (4.4 people, as measured) |
| Cap `MASSING_MAX_H` | 3.8 | 2.4, and landmark towers only |
| Facade | One texture | Kit from bottom: plinth, wall, ledge, window band, eaves. No two neighbouring rows alike in 3 of 4 cases |
| Door | Kiosk marker | Door piece 0.20 high with a glow above it |
| Roof | Masts, tanks | Add vents, hatches, dishes; parapet line 0.03 |

UVs must be written per instance height. Today the texture stretches with the box.

### 4.3 Light and shading — `terrain3d.js`, `scene.js`, tokens

1. **Fix the walls.** Give the box a `color` attribute: 1.0 on the sides, 0.75 on the top. This
   cures the black and makes roofs dark in one edit. Add a test that every material with
   `vertexColors` has a geometry with `color`; prove it by reverting.
2. **Face ratio** left 1.00, right 0.83, top 0.75 (104 : 86 : 78). For equal light colours that is an
   ambient of 0.50 and a key of 0.65 from direction (0.51, 0.39, 0.77). Now the key sits at
   (35, 60, 45), which lights roofs most.
3. **Turn the key with the camera.** Otherwise three of the four views invert the rule.
4. **No cast shadows.** Keep painted pools; they exist under lamps. Add one above each door.
5. The unlit tile and neon colours convert by plain `/255` (`CLAUDE.md`). Keep that rule.

### 4.4 Palette structure — tokens

Not the reference's colours: its structure.

| Group | Count | Rule |
|---|---|---|
| Fixed, all districts | 8 | Black, near-black, cold white, sodium, alarm red, signal amber, teal, skin |
| Wall ramp | 3 | One hue per district |
| Ground ramp | 2 | One hue per district, different from the wall |
| Road and neutral | 3 | Shared |
| District accent | 1–2 | Neon, sign, foliage |

So 17–18 per district, about 35 in the city. Use at most 8 in one facade.

| Target at night, in play area | Now | Goal |
|---|---|---|
| Exact black | 67–85% | at most 20% |
| Mean brightness | 15–25 | 45–70 |
| Lit window pixels | not measured | about 2% |

Raise separation between wall and road. Warm walls against cold ground is one honest way; today both
are blue-grey. State marks (`marks`) stay outside the palette and are never recoloured.

### 4.5 Figures — `asset_factory.js`, `asset_manifest.json`

- **Role by body, Firm by head, state by ring and yoke.** Today civilians use the rival's body, and
  rivals share the agent's. Give civilians two or three bodies without a coat; keep the long coat for
  operatives only; keep the cap for patrols.
- **Outline:** one dark rim, drawn as a slightly enlarged back-face copy, at figure scale only.
- **Hidden operatives:** draw your own agents again in one flat colour with `GreaterDepth` and no
  depth write. Add a number above each head, always on top.
- **Animation:** four walking poses at 10 per second, eight facings. The figures are rigid now.
- **Weapon silhouettes:** one for small weapons, one for each heavy one.
- Budget stays 700 triangles a figure, but a crowd needs an instanced, simpler body of about 150.

### 4.6 Street, vehicles, signs

| Element | Proposed |
|---|---|
| Crowd | 4–6 people on screen on a busy street (6.3 has the counts) |
| Vehicles | 0.37 cell long (1.5 tiles), as high as a person, four facings |
| Junctions | Striped crossings on the four approaches. Today intersections are bare |
| Kerbs | Keep the strips; add a dashed light edge |
| Signs | At most one large animated screen per block; neon only on street faces (built, DC-2) |
| Clutter | Keep the honesty rule: off centre, low, never an obstacle |

### 4.7 Day and night

Keep DN-1. The reference has only night. Let day lift the ground ramp one step and halve lit windows;
keep the face ratio. Never let day pass a mean brightness of about 110, or the mood goes.

### 4.8 Post-processing (optional, last)

- Render to a target at **half size**, scale up with nearest neighbour, snap the camera to whole
  target pixels. At 1280 wide and 2.8 cells a figure is 59 px, so **29 px** in the target; the
  reference is 29–33.
- Then quantise to the palette with a 2 x 2 ordered dither. Colours come from tokens.
- Draw rings, numbers and beams after this pass, at full size.
- Make it a setting. On phones measure first; 7f is still open.

### 4.9 HUD and radar — `index.html`, `style.css`, `minimap.js`

| Part | Now | Proposed |
|---|---|---|
| Layout | Pills left, button column right | Desktop: **left rail, 20% of width** (128 of 640 in the reference): agent cards, bars, items, radar. Phone: bottom strip |
| Agent card | None | Portrait, number, condition, weapon, detection colour |
| Style | Rounded pills, glow | One hue, thin lines, square panels, one background. Readable text rule of D66(h) stays |
| Evac | Button labelled "EVAC BEACON ACTIVE" before use | "CALL EVAC", then the active text |
| Radar | Whole city, 2.8 px a cell | **20 x 20 cells around the selected agent**, 9 px a cell; tap for the whole city |
| Radar content | Dots | Footprints and lanes as a clean plan; growing ring for the objective (exists) |

Radar range 20 cells matches the sight radius of 10 (`view.js`), so it leaks nothing new.

---

## 5. Play: proposals

Each table names what the reference suggests and what must differ. All numbers go to `data/*.json`.

### 5.1 Squad of four (Q59)

- **Bodies.** One lead plus up to three. The state already has room: 16 Firms x 4 = 64 slots.
- **Select** by card, number key 1–4, tap, or drag box. "All" is one button.
- **Orders** are the existing commands, one per agent. Add one group command carrying agent ids and a
  target cell, so four moves share a tick. The server checks that every id belongs to the seat.
- **Slots.** The engine picks up to four reachable cells near the target; each agent gets one, with
  the shortest total walk (24 ways to assign). The reference put all four in one tile.
- **Finding the way.** Keep A* and `snapMoveTarget`. Do not copy wall-sliding for agents.
- **Autonomy.** An idle agent follows its stance (D1): hold, return, defend, follow. It never starts
  a fight on "hold".
- **Leader code.** `leadAgent`, `ownAgent`, `atDoor`, the evac rules and the AI all assume one
  operative. This is the real cost. Evac should need every standing agent inside the perimeter, or
  leave them behind as D51 debts.

### 5.2 Three bars with tolerance (Q60)

Fiction: **conditioning implants**, not drugs (D23). Working names: Pace, Focus, Nerve. The body's
adaptation is **Strain**.

```
effect = (level - strain) / (255 - strain)   above strain
effect = (level - strain) / strain           below strain      integers, per mille
```

| Bar | Drives | Neutral | Full | Empty |
|---|---|---|---|---|
| Pace | Speed, pause between shots | As today | x 1.6 (today's Hurry) | x 0.5 (today's Sneak) |
| Focus | Aim spread, own sight | Half-width 10 degrees | 0 | 20 degrees |
| Nerve | What an idle agent does | Return fire | Seek cover and act | Hold fire |

| Implant level | Strain moves every | Level falls every | Lasts about `[R06]` |
|---|---|---|---|
| None | 20 ticks | 4 | 82 s |
| 1 | 28 | 8 | 2 min 31 s |
| 2 | 40 | 16 | 4 min 35 s |
| 3 | 128 | 40 | 11 min 45 s |

- Neutral equals today's MOVE, so agents who never touch a bar behave as before.
- Keep the three stance buttons as presets on phones. Noise and detection keep reading the stance.
- **Avoid:** neutral as a crawl; Nerve as a hidden switch; healing sped up by an empty bar.
- Show the strain mark. The whole decision is the distance from it.

### 5.3 Weapons and loadout

First connect the suppressor, disruptor and sidearm, plus rescue and capture. Then widen. Nothing
kills: condition falls to 0 and the target is downed (D6).

| Role | Reference reach, time to stop an agent `[R07]` | Reach here | Downs in | Cost |
|---|---|---|---|---|
| Suppressor (exists) | — | 1 cell | at once, unseen only | None |
| Sidearm (exists) | 5 tiles, 6.6 s | 2 cells (now 4) | 6 s | Loud; burns |
| Scatter stunner | 4 tiles, 1.2 s | 1 cell | 1.5 s | Loud |
| Rapid stunner | 7 tiles, 1.7 s | 2 cells | 2 s | Loud, tier 2 |
| Marksman | 24 tiles, 6.6 s | 6 cells | 6 s | Slow, visible line, tier 3 |
| Disruptor (exists) | — | 3 cells | stuns guards, cuts devices | Some noise |

- **Shots travel; nothing rolls to hit.** Walk `lineCells` (exists), stop at mass, hit the first
  person in the line. Spread picks the end cell from a separate seeded stream, as civilians do.
- Bystanders stop a shot. Hitting one costs heat and recognition (D39). They are knocked over, not hurt.
- Two flags per tile, `stopsWalk` and `stopsShots`. Fences then make a good fight.
- Keep weight simple: one heavy item per agent. **Avoid** a hidden order of automatic weapon choice;
  target the nearest threat, not the first in the list.
- Standoff (D22) needs a rule for armed squads. Pairwise in a fixed order is already proposed in S16.

### 5.4 A following (Q61)

`08` rejects mind control and proposes **leverage**. Keep that fiction and use the arithmetic.

```
followers' worth x (network rank + 1) + 1 >= need
```

| Target | Need | Worth as follower |
|---|---|---|
| Civilian | 1 | 1 |
| Compound guard | 4 | 2 |
| Patrol officer | 8 | 2 |
| Rival agent | never | — |

- **Cap 8 followers per Firm.** Seven civilians are exactly enough to turn an officer at rank 0.
- Winning someone over takes 20 ticks next to them, in the open, and is a visible act.
- Followers walk to the leader's destination, spread out, and block shots and sight. They carry and
  open doors. **They do not fight.** That keeps D6 and D23 simple, and denies a free army.
- They leave when the leader is downed, burned for long, or extracts. An "asset" can be extracted for
  pay: the reference pays 50, 150 and 300 against a start of 30,000, so 1–2 resources here would be
  noise. Start at 15 per civilian and measure against D53.
- Show the need above the target. The reference never did.

### 5.5 Civilians and authority (Q62)

| Rule | Now | Proposed start |
|---|---|---|
| Civilian walk | A cell every 4 ticks | every 40 (1.0 tiles/s) |
| Civilian flee | every 2 | every 25 (1.6). `fleeHoldTicks` counts steps, so 50 becomes 4 |
| Patrol route | every 3 | every 40 |
| Patrol alerted | every 2 | every 20: faster than MOVE, slower than HURRY |
| Flee from | Alarms, burned agents | Add a **drawn weapon** within 2 cells (6–9 tiles) |
| Patrol on a drawn weapon | Nothing | Warn for 25 ticks. Holster in time and it ends |
| Hearing | Noise radius (exists) | Keep; the reference had none |
| Passing it on | `convergePatrols` (exists) | Keep; the reference had none |
| Giving up | Alert timer | 80 ticks without sight, then search 60 |

- Move these cadences from `agents.js` into data. Walk patrols and civilians in 256-unit positions,
  like agents, or slow steps will look like jumps. Fix the route gaps at the same time.
- **This is a balance change, not a polish.** Slower patrols cover less ground and reach
  you later. New era, own battery, and A/B on outcomes, not event counts (D74). It may bear on the
  open 36% question; that is a hypothesis to test, not a finding.
- **Avoid:** a warning that is only a sound, chases without end, police who ignore rival crimes.

### 5.6 Vehicles

D34 puts full use in V2. Create them first: nothing spawns today.

| Kind | Now, units per tick | Proposed | On a street, reference tiles/s |
|---|---|---|---|
| Motorbike | 300 | 28 | 6.2 |
| Light transport | 220 | 20 | 4.3 |
| Cargo van | 160 | 16 | 3.5 |

- Seats for four in the transport and van. Lanes follow a direction per road tile.
- **A vehicle never harms anyone (D6).** People step aside; if they cannot, the vehicle stops.
- Ambient cars stay client theatre until something reacts to them. Then they must be engine entities.
- Traffic lights: only if drivers obey them. In the original they never did.

### 5.7 Objectives and chains

Contracts already have stages (`contracts.js`). Generalise to a short list of steps:

`reach, hold unseen, secure person, take item, plant, disable vehicle, defend, use vehicle, bring home`

- **Tier 1: 2 steps. Tier 2: 3. Tier 3: 4–5.** The reference's longest chain is five.
- End most with "bring everybody home". It gives a squad its tension, and 28 of 50 do it.
- **A target that flees when it sees you** is the cheapest clock there is, and moves the player, which
  `V1_ACCEPTANCE.md` asks of new content.
- **Ambush** is one rule: a guard waits until an agent is near a place. Give it a tell.
- Every step needs its own success and failure test. "Protect" could hang forever in the original.
- The AI must know each step in the same slice, or it reads 0% (`CLAUDE.md`).

### 5.8 Equipment and research (Q64)

- First make the three sold upgrades do something, or take them off the shelf.
- Then one tree per Firm, reset each season (D50), paid from the bank (D30), opened by tier.
- Copy the **funding dial**: twice the speed at the same total cost, then steeply dearer. Level 9 cost
  ten times level 0 for ten times the speed.
- Season length is 28 real days. Start with a subject at 48 hours down to 5 hours. Progress may run
  while the player is away: it is ledger state, not a footprint, so D7 holds.
- **Bringing home an unknown device gives 25%** of its subject. It makes compounds richer.
- If rivals scale with a player's research, say so. The original hid it.

### 5.9 Territory and income (Q65)

- Reward as a rate, not a sum, is worth having **beside** contract pay, not instead of it.
- A district is held by influence, 0–100 per Firm. Contracts done there raise it; burns lower it.
- Income goes to the **HQ cache**, only while deployed. It is at risk like everything else, so D7,
  D16 and the evac tension survive.
- Start: 110 (one courier) per held district per 30-minute light cycle, at a normal levy. A levy above
  30% raises unrest by (levy - 30) / 2 a cycle, and unrest shows as district heat.
- **Avoid** the known mistakes: checking the wrong neighbour, one district switching off all income,
  a hidden charge for saving.

### 5.10 Difficulty

The original jumped from 10 to about 51 opponents after five wins, then stayed flat. Rise smoothly.

| Tier | Guards in a compound | Ticks between decisions | Rival quality |
|---|---|---|---|
| 1 | 3 (today) | 17 | basic |
| 2 | 5 | 12 | one implant |
| 3 | 7 | 6 | two implants |

Decision interval is one honest dial. `decisionCadence` is 10 for all Firms today.

---

## 6. One live city with many players

### 6.1 What the reference cannot tell us

It had one player per mission, a fixed cast, a map that ended, and a reload. Its multiplayer was
lockstep: every machine held the whole world, computer teams were off, and the slowest machine set the
pace `[R11]`. **We cannot copy that**: every client would know every position, which breaks fog. Keep
the server as the only authority. Take from it only "orders are small records", which we have.

### 6.2 How each mechanic must change

| Mechanic | Problem when shared | Change |
|---|---|---|
| Squad of four | Four friends with four each is 16 bodies | **Four bodies per Firm, in total.** Humans replace AI agents one for one |
| Group orders | Cheap flood of path searches | One group order per seat per tick; at most 8 searches a tick, the rest queue in seat order |
| Bars | "Slow time" or global effects impossible | Effects touch only your own agents |
| Weapons | Spawn camping | No attack within an HQ perimeter for 60 s after a landing; D31 grace stays |
| Followers | Draining the street, body-blocking, trains of people | Cap 8 per Firm, 25% of a district's crowd in total; followers never block movement; they return after 60 s idle |
| Stealing followers | Good play, or grief | Allowed only when the owner is out of 3 cells, and announced |
| Drawn weapon | One player scares off another's contact | Fear moves bystanders, never contract targets |
| Territory | The biggest Firm wins forever | Influence decays; extra districts pay less (100%, 60%, 30%); resets each season (D33) |
| Research | Veterans outgun newcomers | Season reset and disclosure (D50); tier steps change options more than raw numbers |
| Chains | Two Firms on one target | Contested flag and telegraph (8g) already solve this |

### 6.3 Budgets

Measured on seed 4711, 64x64, three AI Firms deployed, 5,000 ticks after warm-up.

| Civilians per district (total) | Tick median | 99th percentile | Worst |
|---|---|---|---|
| 8 (24) — today | 0.06 ms | 0.57 ms | 8.2 ms |
| 40 (120) | 0.05 ms | 0.45 ms | 3.9 ms |
| 100 (300) | 0.06 ms | 0.29 ms | 3.7 ms |
| 200 (600) | 0.08 ms | 0.30 ms | 1.7 ms |

**The engine can afford the crowd.** 600 civilians give the reference's density: 0.0088 people a tile
against 0.0071 (calculated). The worst cases fall in the first row, probably because it ran first in the process.
Not measured: 64 agents finding paths. The open list in `pathfind.js` is scanned linearly, so test that.

| Item | Proposed limit |
|---|---|
| Tick, 99th percentile, full world | 10 ms of 100 |
| Seats, Firms, agents | 16, 16, 64 |
| Civilians | 200 per district; followers come **out of** this number |
| Patrols | 4 per district until a battery says otherwise |
| Real vehicles | 6 per district |
| Paths searched per tick | 8 |
| View message | 4 KB average, 8 KB peak |

**The wire is the tighter limit.** 6.3 KB x 10 Hz is 63 KB/s a seat, about 1 MB/s for 16. About 3.9 KB
of it never changes. Send buildings and sites once with the welcome, and only alarm stage and status
after that. A full crowd adds about 1.5 KB (some 32 people in sight at 46 bytes). That gives about
3.9 KB, less than today. S11 already specifies deltas; the code sends whole views.

### 6.4 Authority, determinism, fog

- All new rules live in the reducer, in integers, with their own seeded streams. Every new positional
  field goes to the four places. Every new collection starts empty, so it is hash-inert.
- The transport must accept **only commands a player may send**, and build every trusted field itself.
  Today it accepts any command that passes validation. Fix this before M9 opens a world to strangers.
- The view must not send: rivals' bars or strain, follower need as seen by others, a human or AI flag
  (D68), influence behind fog, or a "tension" signal for unseen rivals.
- The reference's music played when an unseen rival came within 16 tiles. Here that is a leak. Drive
  music from what the view already holds: your own alarm stage, a raid warning, a visible rival.

### 6.5 Joining and leaving

- **Join a squad:** take over an idle support agent, at once, where it stands. No new body appears.
- **Leave:** the agent holds for 120 s (D31), then follows its stance. Followers go home.
- **Join late in a season:** disclosure exists (D50). Offer tier-appropriate work close by (D35, D37).
- **An empty world sleeps** (D16). No income, no influence change, no research by AI Firms.

### 6.6 Fairness against AI Firms

AI Firms use the same commands, views, body limit and follower cap. If humans get four agents, so do
they, in the same slice; otherwise every battery measures another game. Extend the mirror and
firm-swap tests to squads (M14). Keep the human or AI split undisclosed.

---

## 7. Questions for the owner

Q56 to Q66 are in `dev-questions.md` (private, per the workflow rule), each with options, a recommendation and a blank answer. Sections 4 to 6 and 8 refer to them by number.

## 8. Phased plan

Slice rules as in `CLAUDE.md`: tests first, suite green twice, layer gate, dev-log entry. LK = look,
client only. PL = play. Era = needs an era bump.

| Slice | Changes | Accept when | Needs | Era |
|---|---|---|---|---|
| **LK-0** Walls | Box colour attribute, roof 0.75, test | Exact black at most 20% in the four district shots; test fails when reverted | — | no |
| **PL-0** Connect | Player-command allowlist; server supplies the ledger at drop-in; buttons for items, rescue, capture, abandon, cancel evac; upgrades work (Q64) | `npm run ui` stuns a guard and takes the badge; each upgrade changes a measured value; forged world commands refused | Q64 | yes, for upgrades |
| **LK-1** Storeys | 0.30 storeys, facade kit, lower heights | Window rows match height within one; owner approves gallery | LK-0, Q56 | no |
| **LK-2** Light, palette | Face ratio, key turns with camera, district palettes, pitch comparison | Face ratio within 10% in all four views; brightness 45–70 | LK-1, Q57 | no |
| **LK-3** Find your agent | Silhouette, number, civilian bodies, outline, walk poses | In 20 random covered positions the operative can be pointed at within a second | LK-0 | no |
| **PL-1a** Wire | Static data once | Average view at most 4 KB; payload tests green | — | no |
| **PL-1b** Street pace | Civilians at 256 units, pace, 200 per district | 4–6 people on a busy screen; tick 99% under 2 ms; no outcome moves in the A/B | PL-1a, Q62 | yes |
| **PL-1c** Patrol pace | Data cadence, route gaps closed | Zero gaps over 20 seeds; n=300 battery read on completions, burns, tier-3 arrival | PL-1b, 36% understood | yes |
| **LK-4** Rail and radar | Left rail, agent card, local radar, evac label | `ui` and `mobile` green; targets at least 44 px | LK-3 | no |
| **PL-2** Fights | Travelling shots, spread, drawn weapon, warning | Same seed, same outcome; a holstered weapon ends 10 of 10 warnings; no deletion event | PL-0, PL-1c, Q63 | yes |
| **M9** Humans online | As planned in `plan-version2.md` | Its gate | PL-0 | — |
| **PL-3** Squad | Four bodies, group order, slots, AI squads (M10, M12) | Four agents reach four different cells in 100 of 100 random targets; AI rejections stay 0; 64 agents under 10 ms | M9, LK-4, Q59 | yes |
| **PL-4** Pace bar | One bar, strain; then two more | At least half of playtesters use it unprompted; neutral play unchanged | PL-3, Q60 | yes |
| **PL-5** Following | Leverage, cap, return | A crowd of 8 opens a route a lone agent cannot; crowd never below 75% | PL-1b, PL-3, Q61 | yes |
| **PL-6** Vehicles, chains | Real vehicles, step lists, fleeing target | Every step type fires in the census; nobody is hurt by a vehicle | PL-3 | yes |
| **PL-7** Research, influence | Tree, dial, influence display | No type above D19's reading; newcomers finish tier 1 in a late season | Q64, Q65 | yes |
| **LK-5** Pixel pass | Half-size target, dither, setting | Owner's eye; native 60 fps (7f) | LK-2 | no |

**First: LK-0.** It is the smallest edit with the largest visible effect, it cannot disturb a battery,
and every later look decision depends on seeing the real wall colours. **Then PL-0**, because it turns
finished engine work into play and closes the door that must be shut before M9.
Squads come after M9 on purpose: `leadAgent` should be reworked once, with several humans in mind.

---

## 9. Not recommended

| Thing | Why not |
|---|---|
| Killing, blood, burning people | D6, D23. Downing and capture give more play in a shared world |
| Mind control | `08`: it removes the decision. Leverage keeps the arithmetic |
| Armed followers | A free army, and the first thing players would use to grief |
| Vehicles as weapons | D6 |
| Wall-sliding for agents; orders that never end | Misses up to 25% of far targets `[R06]`. We have A* |
| All agents in one tile | Unreadable. Use slots |
| Agents who vanish behind houses | The original's weakest point for a modern player |
| Lockstep networking | Breaks fog and drop-in; the slowest player sets the pace |
| Fixed cast in hand-made missions | A live city needs generated work |
| No reward for a mission | Contract pay, the cache and the evac are our session's tension |
| World map of countries | One city. Districts carry the idea |
| Rivals' guns secretly tied to your research | Reads as "progress is worthless". Tell the player or leave it out |
| Difficulty as one jump | Flat after the fifth win |
| Danger music for unseen rivals | An information leak between players |
| Hidden costs (10% on saving) | A cost the player cannot see teaches nothing |
| Items that do nothing (access card, traffic lights) | We have three of our own to fix first |
| Its art, names, maps, palettes, sounds | Not ours. The rules in section 4 are enough |

---

## 10. How this was checked

- Read: the design of record, the specs named above, both plans, the client, engine and server files
  cited, and the 13 reference documents.
- Measured with inline scripts that wrote nothing: tile shares, building heights, view sizes, tick
  times, patrol steps, and pixel counts in existing screenshots (central strip, HUD left out).
- **Not done:** no new screenshots, no render of the wall fix, no browser gate, no battery, no test of
  many human seats. The screenshots date from the end of August. The proposed numbers are starting
  points; batteries and playtests decide.
