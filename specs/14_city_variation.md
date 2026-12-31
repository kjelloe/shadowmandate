# 14 — Plan: cities that differ

*Findings and design plan, 2026-12-31, **ruled (D103): every proposal of section 11 was taken**; it stands on `sm-era-20`, commit `8058371`. The owner's order: look through the cities of the reference for kinds of place
that could give our cities variation, and for building styles and effects we have not used. No game file was changed. Rules it builds on: D55, D59, D75, D83, D97, D99; `10` (3.3, CE-3), `12`.*

**How the reference is used.** We take kinds, sizes, frequencies and methods. We take no map, no piece of a map, no picture, no colour table and no name. A "place" below is a type with
rules, from which our own generator builds something of its own. If somebody recognises a particular place of the reference in our city, that is a fault.

**How sure a number is.** [M] measured by a script, [I] inferred from measurements or read by eye, [G] a guess.

## 1. The answer

- **Yes, there is much to take, but not first of all houses.** A town of the reference is known by one large line or edge (water, rail, a fence round the town, a wall) and by its ground. Ours have neither.
- **Our cities are nearly the same city.** On 22 measures of plan, ground and height, two of ours lie 0.25 apart on average, two of the reference's 0.91. The unit is the usual spread among its towns. [M]
- **Our open ground is crumbs.** Four of five plaza, yard, rough and water pieces are one single cell. 8% of the ground one could walk on lies in pockets nobody can reach. [M]
- **The street plan of CE-3 alone does not change this.** In a trial it moved the distance from 0.24 to 0.24. One large line, places instead of crumbs and a character for each city, with CE-3, moved it to 0.70. [M, on a toy]
- **The page can do a part now:** colours, heights and house types by city, houses in equal rows, long houses, a wide hall, water that looks like water.

## 2. How it was done

- **Reference:** 57 towns, all that are not empty; 48 of them are used by its campaign. **Ours:** 40 generated cities of size 64.
- **One cut for both.** Each map becomes a grid of building, wall, fence, road, water, green, paving, lower ground. It is cut along streets, water, fences and long walls. That gives 737 parts there and 3,332 here. Fixed rules sort them into 12 kinds, and four marks can be added (waterside, shut in, on posts, under a rail).
- **Scale:** one of our cells is 4.36 of its tiles, about ten metres (`10`).
- **Check by eye.** 72 parts drawn at random were sorted by eye before the rule's answer was looked at. The first set of rules agreed in 49%, so the rules were changed. On 72 new parts they agreed in **67%** (kappa 0.61), and in **85%** if neighbouring kinds count as right (one house or several, a strip or a square). After one more repair it is 68%.
  So shares under about 5% are good to "rare" and no better.
- **What the cut favours.** Parts of ours are larger, because our blocks are framed by streets on all sides. A court of ours may be a single open cell in a block.

## 3. Places

Median sizes in our cells. "Towns" is how many of 57, or of our 40, have at least one.

| Kind | Reference: parts, towns, share of ground | Size | Built | Ours: parts, cities, share | We |
|---|---|---|---|---|---|
| **One house on its own plot** | 33%, 48, 25% | 5.5 x 3.4 | 28% | 1%, 20, 0% | lack |
| **Loose houses**, three and more on one ground | 11%, 39, 22% | 8.0 x 5.0 | 34% | 0.4%, 11, 0% | lack |
| **Long house**, a row or bar | 13%, 37, 15% | 7.6 x 3.7 | 42% | 3%, 21, 1% | half |
| **Dense block** | 9%, 27, 5% | 4.7 x 3.0 | 58% | 35%, 40, 31% | have |
| **Works**: tanks, pipes, yards | 4%, 18, 6% | 7.8 x 3.9 | 18% | 32%, 38, 27% | have, as scattered cells |
| **Great hall** | 2%, 11, 6% | 8.7 x 6.2 | 46% | 0 | lack |
| **Row of equals**, one house repeated | 2%, 10, 4% | 9.5 x 5.6 | 27% | 4%, 39, 5% | half: by chance only |
| **Court** inside a block | 1%, 7, 2% | 8.0 x 5.3 | 21% | 24%, 40, 35% | have; mostly one cell, often closed |
| **Lawn** | 6%, 17, 4% | 7.1 x 2.8 | 0 | 0 | lack; we have single green cells |
| **Paved square** | 2%, 7, 2% | 6.2 x 3.4 | 0 | 0 | lack; we have single cells |
| **Strip or empty lot** | 15%, 37, 8% | 6.7 x 2.5 | 0 | 0 | lack |
| **Sunken or raised ground** | 2%, 6, 1% | 5.2 x 2.4 | 0 | 0 | lack; the engine is flat |

| Mark | Reference: parts, towns | Size | Ours |
|---|---|---|---|
| **Waterside** | 16%, 32 | 7.9 x 3.7 | 3%, 25 cities; single cells of water |
| **Shut in** by fence, wall or water, with houses | 9%, 32 | 10.0 x 5.7, a quarter built, 2 openings | 0.4%, by chance |
| **On posts**, or with floors that stand out | 11%, 35 | 7.0 x 3.8 | 0 |
| **Under a rail** | 9%, 18 | 7.9 x 4.4 | 0; our rail runs over a street only |

**What one does there** [M, from the campaign's orders]:

- Of 43 people to be won over or killed, 17 are at a house on its own plot and 7 among loose houses.
- Of 49 landings, 9 are at such a house, 8 at a long house and 11 on shut-in ground.
- 10 of the 28 places to leave by are on the road itself.
- **Shut-in ground draws no more targets than its size**: 8 of 43, on 23% of the ground.

### Large lines

| | Reference, of the 48 campaign towns [M] | Ours |
|---|---|---|
| Open water along an edge | 15 | 0 |
| A canal or river through the town | 6; about 1.4 cells wide, up to 2 | 0 |
| Road bridges over water | 9 | 0 |
| Rail | 13; above the street in 10; nearly always from edge to edge | 40, above one street |
| Station or platform | 9 | 0 |
| The town fenced off from open field | 18 | 0 |
| Open field round the town, a tenth of the map and more | 35 | 0 |
| A wall 9 cells long and more | 4 | 0 |
| Ground lower than the street | 5 | 0 |

- Counting water, rail, the fence round the town, a long wall and lower ground, 49 of all 57 towns have at least one; 32 have exactly one. **One line a town is the rule, and it is enough.**
- Fence is the line of small things: about 90 cells of it in a town a sixth the size of our city.

## 4. How different cities are

### The reference

A town was cut in two halves. A measure tells towns apart if both halves agree and the towns do not (1 is perfect, 0 is chance). [M]

| What tells its towns apart | | What does not | |
|---|---|---|---|
| Share of green | 0.91 | Share of lone houses | 0.25 |
| Share of water | 0.86 | Share of long houses | 0.24 |
| Field round the town | 0.82 | Share of dense blocks | 0.11 |
| Size of its parts | 0.81 | Share of courts | 0.09 |
| Walls | 0.78 | Share of rows of equals | 0.01 |
| Height of its houses | 0.77 | | |

**A town has its ground, its edge and its height. The kinds of house are mixed in all of them.** Half a town finds its other half among 114 halves in 28% of cases; ours in 6% of 80, chance is 1%.

### Ours

| Measure [M], lower quarter / middle / upper quarter | Reference | Ours |
|---|---|---|
| Built | 6 / 10 / 14% | 58 / 59 / 60% |
| Road | 5 / 8 / 10% | 22 / 22 / 23% |
| Green | 0 / 11 / 50% | 0 / 1 / 1% |
| Water | 0 / 2 / 20% | 0 / 2 / 3% |
| Three-way junctions | 67 / 83 / 100% | 0 |
| Longest straight, cells | 11 / 14 / 18 | 64, always |
| Largest empty square, cells | 1.6 / 2.1 / 2.5 | 2.0, always |
| Middle height, in people | 2.9 / 3.3 / 3.6 | 4.4 / 4.7 / 5.0 |

- **Distance between two cities**, mean of 22 measures, no measure counting more than two spreads: reference 0.91, ours 0.25. Its maps are a sixth of ours in area, and small things vary more. A window of the same size out of ours gives 0.40, so size explains the smaller part of the gap.
- **A district is the same in every city.** For all 167 districts of 40 cities the most similar district of another city is one of the same kind (100%, chance 17%). It uses one hue in three close tones each time. What changes from city to city is which kinds lie where: 24 different sets came up in 40 cities, of 41 possible.
- So a view tells you the district at once (`12`), and never the city.

### What would do most

A toy of our generator, letters on a grid without game rules, 80 cities a row. As it stands it gives the numbers of the real one (0.24 against 0.25). [M on the toy; I for the game]

| Switched on | Distance | Built | Largest empty square, cells | Walkable ground cut off |
|---|---|---|---|---|
| As today | 0.24 | 57% | 2 | 7.7% |
| CE-3 as ruled (wider, three-way, no long straights) | 0.24 | 52% | 2 | 6.6% |
| Places instead of crumbs | 0.28 | 56% | 5 | 0.4% |
| **One large line** | 0.44 | 51% | 2 | 6.7% |
| **A character for each city** (block size, openness, height) | 0.55 | 54% | 2 | 9.8% |
| CE-3, places and a line | 0.45 | 45% | 5 | 0.9% |
| **All four** | **0.70** | 43% | 6 | 1.2% |

The measures look at the plan and not at the picture, so they favour changes of the plan. CE-3 is still right for what it is for, the walk through a street. It does not make cities differ. Places do little for the distance, but much for each street, and they remove the dead pockets.

## 5. Building styles

1,160 houses of the reference with 12 tiles or more, 25,558 of ours. [M] Its houses touch no other by the way they were counted; **94% of ours stand wall to wall**.

| Style | Reference: houses, towns | Ours | We |
|---|---|---|---|
| Plain rectangle | 53%, 53 | 61% | have |
| L | 16%, 46 | 18% | have |
| Bar, 2.6 times as long as deep | 10%, 35 | 10%, but only up to 3 cells and inside a block | half |
| Steps, T, U | 15% together | 8% | have |
| **Many wings, or a cross** | 5%, about 30 | 2%, by chance | half |
| Ring round a court | 2%, 16 | 1% and the courtyard kind 5% | have |
| **Three heights and more in one house** | 37%, 52 | few: a quarter have two | half |
| High in the middle, going down outward | 15%, 45 | The stepped kind 16% | have |
| A tower at one edge | 12%, 42 | The podium kind 8% | have |
| **Upper floors that stand out over a light base** | about a third, 53 (upper bound) | 0; ledge and eaves of 0.035 cell | lack |
| House on posts | 8%, 32 (upper bound; read by eye, few are open below) | 0 | lack |
| **Fluted walls or columns** | 29%, 50 | Ribs in government only, in line work | half |
| Brick base, coloured ledge | 55%, 40% | Yes, faint | half |
| Arches | 8%, 31 | 0 | lack |
| Lit front at street level | 46%, 51 | Fewer (`12`) | half |
| Ribbed or sloping roof | 64%, 55 | Built since `12` | have |
| Dish or dome on the roof | 43%, 55 | 22% of views (`12`) | half |
| **Wide hall with its frame outside** | in some of the 11 towns with a great hall [I] | 0 | lack |
| House over a road | 8 houses, 5 towns | 0 | lack |
| Bridge between two houses | rare [I] | 0 | lack |
| Walkable roof or deck | 11%, 40 | 0 | left out: flat engine |

**How houses meet the ground.** 61% have a street within three tiles. 15% stand behind a fence, 8% in green on a third of their sides, 2% in water. Ours meet the street on a frontage of 0.2 cell, and the next house on every other side.

## 6. Effects

The reference has little that moves or changes, all of it known from the earlier analysis. **Here we are ahead.**

| Effect | Reference | Ours | Verdict |
|---|---|---|---|
| Neon signs, screens | Signs of 2 pictures, screens of 11 | Tubes, boards, holograms, 8 screens | Ahead |
| Windows with life | Rare changes, a person at the window | Windows that change | Equal |
| Weather, hours, wet ground, mist, steam | None | All | Ahead |
| Train | Runs, stops, can be boarded | Runs over a street, five cars | Half: it never stops, there is no station |
| Doors and vehicle gates that open | Five kinds, seen from the street | A pane; shutters by the hour | Half |
| Things that burn, small windows that break for good | Trees, bins, booths; windows | None | Lack: with WH-2, because a trace is news about somebody |
| Water | Black, still | **One grey with the asphalt around it** in the views taken [I] | Behind |
| Traffic on water, cranes | None | None | Own idea, section 7 |

## 7. Candidates, ranked

Size S up to a day, M two or three, L more. Calls and triangles are guesses for one view; nothing was built. "Own" is an idea the reference does not have.

| # | Candidate | What it gives | Where | Size | Calls, triangles [G] | What it could break |
|---|---|---|---|---|---|---|
| 1 | **One large line a city**: river, harbour, rail cutting, closed quarter, green belt, ring boulevard | To see which city it is; to find one's way ("north of the river"); crossings to watch or avoid | Engine, with CE-3 | L | 0 to 2; fewer houses, so fewer triangles | Choke points: route redundancy, patrol rounds, AI ways, drop zones |
| 2 | **Places instead of crumbs**: a square, a park, a yard, a basin of 3 to 7 cells a side | Room, sight, a landmark in each district; no dead pockets | Engine, with CE-3 | M | 0; more trees | Longer sight; less cover beside the street |
| 3 | **A character for each city** | Block size, openness, height and colours drawn once from the seed | Heights and colours: page now. The rest: engine, with CE-3 | S + M | 0 | The pinned look; `look_order`; `marks_win` with every colour set |
| 4 | **Row of equals** | Reads at once as works, flats or stores; a rhythm in the picture | Page now, inside the blocks; with lanes in CE-3 | S | 0 | Nothing in the engine |
| 5 | **Estate**: fenced ground, one main house, two gates | A place with an inside before the door; watch it from outside | Engine: fences that stop walking and let sight and shots pass (planned in CE-3) | L | 1 | Fences and AI ways; a gate must not look shut when it is open |
| 6 | **Great hall** with its frame outside | A landmark of its own shape for works, port and transit | Page now, where a block is large enough | M | 0 to 1; 2,000 to 4,000 | Frame on the frontage strip only; no cover promised |
| 7 | **Upper floors that stand out**, arches, columns | Depth on every street: light base, dark upper part | Page now | S to M | 0; up to 15,000 | Hides doors and signs if wider than 0.1 cell; must open with the cut-away |
| 8 | **Dockside**: basins, quay, boats, slim cranes. *Own: boats and cranes, neon on the water* | A port that is a port | Water that looks like water: page now. Basins: CE-3 | S + M | 1 to 2 | A quay finger is a dead end; things on the quay stay under the knee |
| 9 | **Night market**. *Own* | People and light in the middle of a square; cover one can see | Engine: stalls on cells of the yard's kind | M | 1 | Needs a ruling: cover outside yards (D99) |
| 10 | **Long house** that closes one side of water, park or square | An edge to the open place, with passages through it | Page and CE-3 | S | 0 | A wall 12 cells long without a passage would cut ways |
| 11 | **Station** on the rail. *Half own* | The train stops somewhere; an anchor for the transit site | Page, only at a transit site (D59) | M | 1 | Must not promise a ride |
| 12 | **The city's sign**. *Own*: one large glyph of the city, on the grand boards, on the splash and at its line | A name and a face for the seed | Page | S | 0 | The limit on signs (D97) |

### Not for us

| What | Why |
|---|---|
| Raised streets, sunken towns, stairs, roofs and decks one can walk on | The engine is flat; what looks like a way must be one (`10`, 3.7) |
| Open field over a third of the map, streets with nothing on either side | Its towns are 10% built. A neon city needs walls to hang light on; that is also what our cover rests on |
| Houses on open posts, houses over a road | Their cell is closed in the engine, but the picture says one can walk under |
| Bridges between houses | Q71 allows 0.12 cell over a way. That is a cable duct and no bridge |
| Landing pads | Round marks on the ground compete with our rings, and they look usable |
| Islands cut off from the rest | Every site by two routes. The reference has none either |
| Lattice masts in the street, spheres as traffic lights, black pits | Ruled out or left out before (`10`, section 9; `12`) |
| Towers at the corners of a fence | They read as watchers (D83). The Holding Site keeps its own (D59) |
| Large pyramids and huts in a square grid | They are arenas of its many-player maps, not places in a city |

## 8. Eight designs of our own

`#` house, `S` street, `=` paving, `~` water, `g` green, `y` yard, `f` fence, `:` lane, `G` gate, `H` hall. One letter is one cell. Sizes start from section 3 and are made larger where our cell needs it.

**A. River.** A band 3 cells wide with a quay of one cell on each side goes from edge to edge and shifts by 2 cells sideways two to four times. Every second street that meets it crosses on a bridge; two crossings are never more than 14 cells apart, and there are at least four. A bridge is street, 2 cells wide where the street is wide. The river takes the place of blocks and never of a district core. Water lets sight pass, so the far bank is seen and watched.

```
###SS######S#
===SS======S=
~~~SS~~~~~~S~
~~~SS~~~~~~S~
~~~SS~~~~~~S~
===SS======S=
###SS######S#
```

**B. Harbour edge.** One edge of the map is water, 6 to 12 deep. Behind it runs a quay street. Fingers of land, 3 wide and 4 to 6 long, stand 4 cells apart, and every second pair is joined at its head, so that a finger is no trap. Boats, one or two cells long, lie in the water and keep under the knee. One slim crane to every third finger stands in the cell of the water. The port district is always at this edge.

```
~~~~~~~~~~~~~~
~~===~~~~===~~
~~=y=~~~~=y===
~~=y=~~~~=y==~
~~===~~~~===~~
SSSSSSSSSSSSSS
##:####y##:###
```

**C. Rail cutting.** The line of the train leaves the street and gets ground of its own, 3 cells wide from edge to edge: rail in the middle, a fence on each side. Nobody walks in; sight and shots pass. Streets cross it on the level at least every 12 cells, and nobody is hurt by the train, because it hangs at 0.75 cell. Where it passes a transit site there is a platform without stairs. This line needs the fence rule.

```
##S#####S##
ffSfffffSff
--S-----S--
ffSfffffSff
##S#####S##
```

**D. Closed quarter.** One quarter of 20 to 24 cells a side stands inside a wall one cell thick, with four to six openings where streets go in, at most one of them a wide one. Inside, the blocks are smaller and the lanes narrower. Outside, a street runs all round. The wall is a house to the engine, so nothing new is needed. Two openings on two different sides lie within 16 cells of any point inside.

```
SSSSSSSSSSSSSS
S####S#######S
S#::::::::::#S
S#:##:##:##:#S
SS::::::::::SS
S#:##:##:##:#S
S#::::::::::#S
S####S#######S
```

**E. Square, park or yard field.** Each district adds up the open cells it scatters today and lays them out as two to six places of 3 to 7 cells a side, each touching a street on at least one side, better two. The front of the house opposite gets doors and signs. Kinds by district: square for shops and government, park for homes and research, yard field for works, basin or yard for the port. At most a tenth of the budget stays as single cells. No place may be closed off.

```
##S######
##S=====#
SSS=====S
##S==g==S
##S=====S
##SSSSSSS
```

**F. Estate.** 10 x 6 cells of ground behind a fence, about a quarter built: one main house of 3 x 2 and two low ones, a drive, lawn. Two gates on two different sides, each at least 4 cells from a corner of the other. The fence stops walking, not sight and not shots. Gates stand open; if they are ever to be shut, that is a rule of the engine first. One or two in government, research and homes, and never round a site that patrols pass every round.

```
SSSSSSSSSSSSSS
SffffffGfffffS
Sfgggg::ggggfS
Sfgg###:gg##fS
Sfgg###::::::G
Sfggggggg##gfS
SfggggggggggfS
SffffffffffffS
```

**G. Row of equals.** Four to six houses of the same size, height, roof and paint stand in one row or two, 2 x 2 cells each with a lane of one cell between them. In the page alone, now: a block of 6 x 4 or more takes one template for all its parcels, with a gap in the roof line instead of the lane. Homes, works and port; at most one block in eight.

```
SSSSSSSSSSSS
##:##:##:##S
##:##:##:##S
:::::::::::S
##:##:##:##S
##:##:##:##S
```

**H. Great hall.** One room of 7 x 5 cells, five people high, with a flat, dark roof and light on its edge. The frame stands outside: a pillar at every cell on the frontage strip, joined over the roof by girders that carry the machines. A forecourt of yard, 2 deep, on the street side. In the page alone, on blocks that are there: any industrial or port block of 6 x 5 cells and more without a door of the engine in it, and then without a forecourt.

```
SSSSSSSSS
SHHHHHHHS
SHHHHHHHS
SHHHHHHHS
SHHHHHHHS
SHHHHHHHS
SyyyyyyyS
SyyyyyyyS
SSSSSSSSS
```

**The night market (own)** uses E: a square of 6 x 5 with two rows of stalls. A stall is a cell of the yard's kind, so what looks like cover is cover, and the lane between is free.

## 9. Rules the generator keeps

1. All probes stay as they are: one connected network, two routes between cores, spacing of sites, patrols, entrances, three drop zones a district.
2. New probes: at most 1% of walkable ground cut off; at least four crossings of any line; no point farther than 16 cells from one; no place without a way in.
3. The line is laid first, then streets, then places, then houses. Each draws from a stream of its own, so that a change in one leaves the others alone.
4. The seed draws the character once: block size 7 to 11 cells, open ground 0.7 to 2 times today's, one of the lines. **Built ground stays between 40 and 58%.** The toy went wider and reached 43% in the middle.
5. Nothing in a street stands higher than the knee outside yards and stalls. Water and fence let sight and shots pass, and say so.

## 10. Slices

*Built and pinned on 2026-12-31: CV-1, CV-2, CV-4. CV-3 is being built. The rest waits as `10`, section 14 says.*

| # | Slice | What | Size | Era | Done when |
|---|---|---|---|---|---|
| **CV-1** | City character, the page's part | Height by city 0.8 to 1.2; two more colour sets to each district kind, one to a city; the city's glyph | S | no | Views of the same district in four cities are told apart by somebody who has not seen them; `look_order`, `marks_win` in every set |
| **CV-2** | House types | Rows of equals, long houses, great hall | M | no | At most one more call; the engine's doors stay seen |
| **CV-3** | Fronts | Upper floors out by up to 0.1, arches, columns; lit bases | M | no | No door or sign covered; opens with the cut-away |
| **CV-4** | Water | Darker, moving, with reflections and an edge, on the cells of today | S | no | Told from asphalt by day and by night |
| **CE-3a** | The ground, in one era | CE-3 as ruled without fences, **with** places, a line, a character | L | bump, re-pin, battery | Probes and new probes green on the corpus; distance between cities at least 0.5; S14: never tier 3 no worse beyond chance |
| **CE-3b** | Fences | Edges that stop walking and let sight and shots pass; estate, rail cutting | M | bump, battery | No AI Firm stuck; S14 |
| **CV-5** | Dress of the new places | Boats, cranes, park, market, station | M | no | 120 calls on a tall phone |

**Order.** CV-1 and CV-4, then CV-2 and CV-3; they wait for nobody. CE-3a before CE-3b, because one cause to a battery. CV-5 at the end.

**Risks.**

| Risk | Answer |
|---|---|
| Open ground makes the first evening harder: more Noticed | Built ground at least 40%; places beside streets, not in their line; S14 |
| Crossings become the only place to wait for others | Four and more, never more than 14 cells apart; no patrol stands on one |
| Every city has a line, and that is the new sameness | Six kinds, each with its own side, width and way; the distance is a gate |
| New colours fight with marks | `marks_win` runs with every set |

## 11. Questions

| | Question | Ruling, as proposed |
|---|---|---|
| Q217 | CE-3 stands after the deploy, where an era ends the sorties of real people. Move CE-3a before it? | **Yes**, after the playtest and in place of nothing else. It is the largest change to the city there will be, and now it costs nobody anything. Its price is a later deploy |
| Q218 | Street plan, places, line and character in one era, though the reading then cannot tell them apart? | Yes. They are one thing, the ground. The parts can be switched off one by one if the reading is bad |
| Q219 | One large line in every city? Which kinds? | Yes. River, harbour, closed quarter, green belt and boulevard first; the rail cutting with the fences |
| Q220 | How much may be open? | Built 40 to 58% by city, 59% today. No open fields as in the reference |
| Q221 | May a district kind have other colours in another city? Today violet means shops everywhere | Yes, three sets a kind, all in the same family, so that the kind is still read from its light, signs and houses |
| Q222 | Fences and estates in an era of their own after it? | Yes |
| Q223 | Stalls of a market as cover, outside yards (widens D99)? | Yes, on cells of the yard's kind only |
| Q224 | Upper floors up to 0.1 cell out over the frontage strip (0.035 today)? | Yes, not over doors of the engine |
| Q225 | A station that nobody can use, at transit sites only? | Yes, closed, as the interiors are until there are guests |
| Q226 | A glyph and a name for each city? | The glyph yes; the name only if it is made from our own list |

## 12. First impressions that were wrong

- **"The reference's towns differ by their kinds of house."** They do not. The mix is much the same in all; green, water, edge and height differ.
- **"The street plan will make our cities differ."** It will not. Every city would get the same new plan.
- **"Shut-in ground is where the targets are."** Not more than its size would give.
- **"Water plays no part there"** (the earlier review). A third of its campaign towns lie on open water, and 32 of 57 have places at the waterside.
- **"The rail is a small thing, in 10% of views"** (the earlier review). It is in 13 of 48 towns, and there it is what one remembers.
- **"Our districts differ as much as its towns do, so variation is solved"** (`12`). Right inside one city. The next city has the same districts.
- **"Black shapes are water."** Many are shadow, light wells or the dark foot of a house. Counting them as water made canals out of courtyards in the first run.
- **"Half of its houses stand on posts."** What was counted are mostly upper floors that stand out over a base. The share is an upper bound.

## 13. What is least sure

- The sort of places: 67% agreement by eye, by one pair of eyes.
- The trial was a toy. It knows no sites, patrols or AI. That a city with a river plays well is a hope until S14 has read it.
- Costs in calls and triangles, and sizes of slices.
- Whether a player notices a difference of 0.5. Only the owner can say; four plans side by side would show it before anything is built.
