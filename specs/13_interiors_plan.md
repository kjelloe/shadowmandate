# 13 — Plan: interiors that are places

*Design plan, 2026-12-30, **ruled (D101)**; the trial (IN-0) is done and its look approved, results in section 7. The owner's order: update the insides of buildings with "more relevant
and interesting interiors that make sense for what kind of missions and location it is", offices, restaurant, disco, warehouse, shop front and
others, "and keep the style". Pictures of today: `reports/interiors/` (private). Rules it builds on: S17, S15, D23, D59, D64, D83, D97, D99.*

## 1. What is there today

- **More than half of the work is done indoors.** Of 27 jobs done in a world's 100 minutes 8.7 are surveillance and 6.4 extraction; both are played inside a compound.
- **A city has about 16 sites**, of six types (cache, vault, lab, relay, transit, warehouse) in six kinds of district, spread evenly: 36 combinations.
  They lead into **four** floor plans in one dress: the same blue walls, the same crates, the same mist.
- **A cell is ten metres.** A person is 0.18 cell high. So the compound of 24x16 cells is a hall, and a room of three by three cells is thirty metres wide. That is no fault: it
  is room for furniture, which is not used. 67% of the picture is plain (`12`).
- **The crate is a house.** One crate is 0.5 cell high and 0.72 wide: nearly three men high and four wide. Nothing in the room has the size of a man, so he looks
  like a beetle.
- **He stands in the crate.** A crate cell is ground one can walk on: slow, with strong cover (`terrain.json`, yard). The page fills its middle with a solid box, so whoever takes
  cover stands inside it, and the page has to cut the box open.
- **Nothing says where one is.** A vault in a residential street and one in the port are the same room. The board says "Extraction", the marker outside says "vault", the inside says neither.
- **Shops, safehouses and cover shops have no inside at all**: a pane over the street. They are also the plainest houses in it (fifth audit).

## 2. What a good interior does here

1. **One look tells what it is**, at play zoom, from its largest shapes and its light: a bar and a lit floor, rows of tables, racks, a platform with a train.
2. **It has the size of people.** Chairs, desks, counters, doors at 0.06 to 0.25 cell, against walls of 1.1.
3. **It tells the truth of the engine.** The engine knows wall, door, floor and cover, and nothing else:

| Cell | What it may hold |
|---|---|
| Wall | Anything that stands against or on it: shelves, windows, screens, a stage, machines, a train |
| Cover | **An island of furniture one stands among**: up to 0.3 cell high, with the lines people walk along free (0.2 to each side, as in yards, D99). A man in cover is between desks, behind a bar, in a booth, and never inside a thing |
| Floor | Flat things only: carpet, tiles, a lit dance floor, lines, a rug, a drain; and what is under the knee at the edge of the cell |
| Door | A frame that fits the place: swing doors, shutters, ticket gates |

4. **Nobody is there but guards, and guests while it is open** (IN-8, section 11). Where nobody is, the places are closed: chairs on tables, a sign switched off, lights left on for the cleaners. The engine knows no guests, and a painted witness would lie.
5. **Nothing seems to watch or sweep** (D83). A dance floor may change its colours slowly, still under reduced motion; no beams.
6. **The style stays**: the same walls, figures, marks and light, art in code, own glyphs, the names of the game's own Firms. A theme brings its own paint, floor, one accent and lamps, inside the
   limits of D97. No gambling and no drugs (D23); a bar has bottles.
7. **Marks win** on every new floor, a lit dance floor included (`marks_win`).

## 3. The places

Seventeen kits. Each has a floor, a wall, two to four islands for cover cells, things for walls, a large thing, lamps, and a room for the objective with a reason to be there.

| Kit | Large thing | Islands (cover) | Floor and light | The objective is |
|---|---|---|---|---|
| **Office** | Glass meeting room, copier wall | Desks back to back, sofa group, plants in boxes | Carpet tiles; cold panels, a desk lamp left on | The safe in the director's room |
| **Bank** | Counter hall with grilles | Counters, writing desks, rope posts (low) | Polished stone; warm lamps | The strong-room, round door |
| **Archive** | Wall of card drawers | Shelves on rails, reading tables | Lino; sparse lamps | The locked cage |
| **Shop** | Shop window to the street, shutters down | Shelves, tills, freezer chests | White tiles; blue strips, one flickers | The stockroom |
| **Department store** | Escalator that stands still, a wall of screens | Racks of clothes, tables with goods, mannequins without faces | Pale stone; display lamps | The goods lift |
| **Restaurant** | Long bar, kitchen pass with steel | Tables with chairs on top, booths, a serving station | Dark boards, tiles in the kitchen; warm lamps low over tables | The office behind the kitchen |
| **Club** | Lit dance floor, a stage with the desk, a wall of speakers | Bar, round booths, high tables, cases for cables | Black floor; magenta, violet and cyan, slow | The back office over the till |
| **Laboratory** | Glass clean-room, tanks | Benches with glassware, fume hoods | Pale grid; cold white | The sample fridge |
| **Clinic** | Curtained row of beds, a scanner | Reception, waiting chairs, trolleys | Green lino; soft white | The records room |
| **Studio** | A set with a painted city, cameras on stands, unlit | Desks for picture and sound, flight cases | Black floor, tape marks; one spot on the set | The tape room |
| **Server hall** | Rows of racks with small lights | Racks, a cable drum, a desk on a trolley | Raised floor; cold blue from the racks | The cage in the middle |
| **Control room** | A wall of screens in own glyphs | Rows of consoles in a curve | Carpet; amber is NOTICED, so green and blue | The glass box behind |
| **Power station** | Two turbines, pipes along the walls | Pumps, valves, switch cabinets | Chequer plate; warm lamps high up | The switch room |
| **Metro station** | A platform with a standing train, ticket gates | Benches, kiosks, ticket machines, pillars | Slabs with a pale edge; long cold lamps | The master's office |
| **Depot** | Trams or vans over a pit | Tool walls, tyres, lifts, a van | Oily concrete; work lamps | The dispatcher's room |
| **Warehouse** | High racks along the walls, a gantry | Racks with pallets, a forklift, crates of the size of a man | Concrete with lanes; lamps in rows | The foreman's office |
| **Cold store** | Hanging rails, ice doors | Fish boxes, tubs, stacked pallets in film | Wet concrete; cold, low mist: the only one that keeps it | The ice cell |

### Which place stands where

By the type of the site and its district; where two are named, one or the other by the site's own number, the same for everybody. No new state: it follows from what the page is sent already.

| | Commercial | Residential | Industry | Port | Government | Research |
|---|---|---|---|---|---|---|
| **Cache** | Shop, restaurant | Shop, restaurant | Depot | Cold store | Archive | Laboratory |
| **Vault** | Club, bank | Restaurant, bank | Office | Office | Bank, archive | Server hall |
| **Lab** | Clinic | Clinic | Laboratory | Cold store | Clinic | Laboratory |
| **Relay** | Studio, club | Studio | Power station | Control room | Control room | Server hall |
| **Transit** | Metro | Metro | Depot | Depot | Metro | Metro |
| **Warehouse** | Department store | Department store | Warehouse | Warehouse, cold store | Archive | Warehouse |

A crossing table and a test hold: every kit occurs in 40 cities, no site is like an older neighbour where another is possible, and none changes when a later one comes up (D107).

### The outside says the same

The site's own marker stays (D59). The front beside it gets the kit's sign and door: a club has a round sign and a dark door, a restaurant an awning and a menu box, a metro station steps with rails that
lead to a shut gate. **The board and the banner say it in words**: "Extraction, nightclub in Commercial"; both languages.

### Small houses one goes into

Safehouse, market, cover shop, cubby and the tent open a pane. Behind the pane the street gives way to **a room of its own**, seen as a compound is seen: he stands in it, whoever he talks to sits there. The informant's back room,
the vendor's counter with the three upgrades to be seen on it, the wardrobe of the cover shop with its bad wigs, the cubby with a pipe and a light. No walking, no rule: a picture behind words, and the world goes on.

## 4. Floor plans of their own

The dress of section 3 fits today's four plans, because islands stand wherever the plan has cover. Some places want a plan of their own: a club has one large floor in the middle and booths round it, a restaurant two rooms with a kitchen
between them, a metro station a long platform. **That changes routes, cover and sight, so it is the engine's**, an era of its own with S14's reading and the checks S17 names: every goal reachable by two doors, guard rounds that never
park or watch the objective, cover on both ways in, the AI gets home. Six new plans: club, restaurant, shop, bank, metro, server hall.

## 5. Slices

| # | Slice | What | Era | Size | Done when |
|---|---|---|---|---|---|
| **IN-0** | The trial | Four kits roughly in the real page: club, restaurant, office, warehouse; before and after, whole and at play zoom | no | S | The owner has seen the pictures |
| **IN-1** | Size and truth | Islands instead of solid crates in all four plans; nobody stands in a thing; mist only where it belongs; the kit chosen by type and district; a test for every rule of section 2 | no | M | No part of an island nearer than 0.2 to a walked line; plain share under 45% |
| **IN-2** | First eight kits | Office, shop, restaurant, club, warehouse, laboratory, metro, power station | no | L | Told apart at a glance: eight people-free pictures named rightly by somebody who has not seen them |
| **IN-3** | The other nine | Bank, archive, department store, clinic, studio, server hall, control room, depot, cold store | no | L | The same |
| **IN-4** | Outside and words | Fronts, signs, names on the board and the banner | no | M | `ui`, `mobile`, Norwegian |
| **IN-5** | Rooms behind panes | Safehouse, market, cover shop, cubby, tent; the houses themselves get relief (fifth audit) | no | M | The pane stays readable, one draw of a small scene |
| **IN-6** | Plans of their own | Section 4; **built**: office, club, restaurant (section 9), shop, bank, metro, server hall (section 10) | bump | L | S14; never tier 3 no worse beyond chance |
| **IN-8** | Guests who react (D101, D104) | People of the engine in places that would be open: they notice an intruder, flee or raise the alarm. Ruled in D104: how many, by which hours, whether they hide anybody, how the AI treats them | bump | L | S14; no guest who does nothing |
| **IN-7** ✅ | Sound (section 12) | A bed for each kit: hum, dripping, a fridge, a bass through a wall | no | S | Nothing unseen is heard |

**Order:** IN-0, then IN-1 and IN-2 as one picture, IN-3, IN-4, IN-5; IN-6 with another era of the engine, then IN-8; IN-7 at the end. None of it holds up the playtest or the deploy.

**Budgets.** A compound takes 25 to 43 draw calls today and may take 60; at most 120,000 triangles; static things in three meshes as now, lit ones in the sign mesh. Built once on the way in: under 80 ms on
a slow machine, during the fade.

**Risks.**

| Risk | Answer |
|---|---|
| Furniture hides guards | Nothing over 0.3 cell on a cover cell; whoever is behind it keeps ring and outline; the cut-away opens it |
| Cover is not seen as cover any more | Every island has the same painted edge on the floor as the crates have now, and the legend shows it |
| Lit floors swallow marks | `marks_win` on every floor; a dance floor is at most half as bright as a ring |
| A place reads as open, with people to be expected | Chairs up, shutters down, a sign that is off |
| Seventeen kits, all alike in the end | The test of IN-2 with somebody who has not seen them |

## 6. What the owner ruled (D101)

| | Question | Ruling |
|---|---|---|
| Q210 | Closed and empty but for guards, or with guests? | **Guests who react**, as a rule and an era of their own (IN-8); closed until then |
| Q211 | Does the board name the place? | Yes: "nightclub in Commercial" |
| Q212 | Floor plans of their own (IN-6), at the price of an era and a reading? | Yes, after the dress is in; office, club and restaurant first |
| Q213 | Rooms behind the panes of shops and safehouses? | Yes, as a picture |
| Q214 | The look of the trial? | Approved |
| Q215 | The detailed informant, market and cover shop? | Yes; the recess stays plain |

## 7. What the trial found (IN-0, 2026-12-30)

Four kits in the real renderer on today's plans. Pictures: `reports/interiors/` (private). **They change section 2 and 5 where they differ:**

- **Walls may be hollowed** up to 0.74 of a cell, with a back left standing, so sight stays blocked as the engine says. Bar, stage, kitchen, racks and docks stand there. Glass only inside a niche;
  windows, shutters and docks on outer walls only. Things may stand within 0.28 of a wall.
- **Low things** (up to 0.055 cell) go into the square of 0.6 where four floor cells meet, which nobody crosses; not to the edge of a cell.
- **Colours:** the club has no violet and no cyan (objective and drop zone) and no black floor, which swallows the man. A floor is at least 15 brighter than his coat, better 28; the dance floor has 15 to 22.
- **"Plain share under 45%" cannot be reached with furniture**: median 84% before, 80% after, at 3.5 cells; three quarters of the cells are bare floor. Goal of IN-1 and IN-2 instead: something of the place in
  every view at 6 cells. The rest is IN-6.
- **By kit:** club and restaurant the strongest, the warehouse fits its plan, the office's hall stays empty: it is first in IN-6.

| | Before | Kits |
|---|---|---|
| Nearest thing to a walked line (cells) | -0.36 | 0.204 |
| Man in cover hidden by the thing he hides in | 100% | 0% |
| Draw calls, nobody there / with four people | 25 to 27 / 70 | 24 to 29 / 70 |
| Triangles, most | 70,000 | 118,000 |
| Time to build one, median, loaded machine | 57 to 69 ms | 98 to 132 ms |

A budget of 60 draw calls was broken before the trial: four people cost about 45. It holds for the place without people. Not checked: a slow machine, a phone, the two lower qualities, reduced motion in a picture,
live play, whether a stranger names the places.

## 8. What is built (IN-1 to IN-4, 2026-12-31)

All seventeen places, by the table of section 3 (`kitsOf`, `interior.js`; S15, S17). Two sites closer than 16 cells differ where the table allows it. Eleven pairs that are easily taken for each other are held apart
by a test: floor, light, and nothing large in common. At least two things of the place are in every view at 6 cells. At most 43 draw calls with one guard (the bank one more than the office that stood in for it) and 116,200 triangles; building one takes no longer than before.
Mist only in the cold store. Board, banner and alarms call the site by its place, the house beside it has its sign and a shut door, and the legend says what cover is in a compound.

**Open:** nobody who has not seen the places has named them yet; the floors are plain, most in studio, server hall and control room, and wait for IN-6; **IN-5 is built** as windows seen from the street and as a room behind the menu (S15); a tent has no menu and so no room; live play inside the nine;
no real phone, no graphics card.

## 9. Plans of their own, the first three (IN-6, 2026-12-31, era `sm-era-21`)

The office (four offices along a corridor, a broken wall of cupboards, desks in the open floor), the club (one large floor, bar, booths, two back rooms and the manager's) and the restaurant (tables, kitchen with a hatch to them, store, the till). Rules in S17,
what was measured in S14 and S16. Which place a site is moved from the page to `engine/places.js`, one table for both.

**The floors:** the kitchen and the store are furnished to the walls; the office's hall has desks in two rows where it stood empty. The club is still plain beside its dance floor, and has to be: cover there would close the floor that makes it a club.

**A further place** needs a picture of 14 rows in `data/areas.json`, its name in `TEMPLATE_BY_PLACE` (`engine/areas.js`), an era and a reading.

## 10. The other four (IN-6b, 2027-01-01, era `sm-era-22`; D105)

Shop, bank, metro and server hall, each known by its shape alone; the table is in S17, the reading in S14. The same furniture as before, put where the shape wants it (`interior.js`): tills on the small islands before the way out (`few`), the
tellers' grille along the whole counter (`row`), trains on the track between the platforms (`standing`), racks in every row. The server hall would have gone over the budget of triangles: its cabinets and racks have fewer and larger units now.
**Left on the four old plans:** warehouse, department store, depot, cold store, archive, laboratory, clinic, studio, control room, power station.

## 11. Guests, and the open house (IN-8, 2027-01-01, era `sm-era-23`; D104)

The rules are in S17, the reading in S14. **What an open house looks like** (`open` in `buildArea`, `p.open` in `furniture.js`): chairs down round a candle, shutters up and daylight under them, every till and every window of the bank
manned by its lamp, the ticket gates without their crosses, the doors of the trains open, a third more light from the ceiling, and a lit sign under the lamp at the way in. **Closed it is as it was before there were guests**, and the club, the clinic and the bank have their lights out as well (IN-9, IN-9b, D108; S15).
It is open until the last guest has gone (PI-1), and no mop and bucket stand in it.
Guests are the passers-by of the street (`crowd.js`), a few calls for all of them. The budget of 116,000 triangles holds for open houses too (`test/interiors.test.js` builds the six both ways).

## 12. What they sound like (IN-7, 2027-01-02, no era)

Rules in S15 ("Compounds"). **Nobody has listened to them yet**; `node debugging/dbg_listen.mjs <folder>` makes a page for that.

| Place | The hum | Now and then |
|---|---|---|
| Shop | Fridges; open: air and strip lights over them | A fridge shudders; shut: a drop; open: a till prints |
| Restaurant | A cold room; open: the extractor, a soft chord | Shut: a tap drips; open: something sizzles, ice falls |
| Depot | A draughty hall, an engine note | Metal ticks, oil drips, an air line |
| Cold store | Fans over ice | Ice cracks, a drop |
| Archive | Dry still air | A shelf creaks, paper settles |
| Laboratory | Fume hoods, two thin notes | Bubbles, a relay |
| Nightclub | Amplifiers left on; open: dull music with a beat | Shut: ice behind the bar, a speaker; open: the fog machine |
| Bank | A hushed hall; open: wider awake | Shut: the works of the vault; open: notes are counted |
| Office | Air conditioning, strip lights | Copier, water cooler, radiator |
| Server hall | A wall of fans with a whine | Disks, a relay |
| Clinic | Soft air; open: a machine that hums up and down | A tube flickers; shut: a drop; open: the scanner |
| Studio | A dead room, faint hiss | A hot lamp, a tape machine |
| Power station | The turbine | Steam, breakers, a drop |
| Control room | Consoles, a thin high note | Squelch, relays |
| Metro | Draught from the tunnel; open: standing trains | A drop; open: a train lets its air go |
| Department store | Broad warm air | A screen crackles, the goods lift |
| Warehouse | Wind in a high hall | The racks ping, a dock door |
