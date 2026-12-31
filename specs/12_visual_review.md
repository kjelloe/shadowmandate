# 12 — Review: people and city beside the reference

*Review of 2026-12-30, of commit `97e2b79`, asked for by the owner: do our figures have at least the quality and detail of the
reference's, and does the city have the detail and the elements of its maps? Two reviewers measured both sides in the same way;
nothing in the game was changed. The full reports, 31 sheets side by side, scripts and trials are private
(`reports/review-figures/`, `reports/review-city/`), because they hold pictures of the reference. Slices in section 5.*

## 1. Answer

| | |
|---|---|
| **People** | **Not yet.** Ahead in pixels, directions, postures and movement; behind as drawings. The coat is empty, the edge weak, our own ring covers the man, all kinds have nearly one shape |
| **City** | **Not yet.** Equal or ahead in signs, lamps, street things, doors, traffic, weather and night light; far behind in the built detail of roofs, walls and compounds |

Both can be mended in the page, in meshes that exist. Trials of both cost no draw call worth naming. No rule of the engine is concerned but where
it says so. **What we take is measure and method. No shape, colour, tile, map or name of the reference is copied.**

## 2. People

Ours at 1280x720 and the usual zoom, by day unless it says otherwise; the reference's at their own size, where its missions put them.

| Quantity | Reference | Ours | |
|---|---|---|---|
| Height on the screen | 7.8% | 7.4% (53 px) | Equal |
| On an upright phone | — | 16 px, 12 with a weapon drawn | **Too small to see any of this** |
| Directions, walk | 8, four pictures | Any, steps follow the way | **Better** |
| Postures | One pace | Sneak, walk, hurry, breath, glances | **Better** |
| Different tones on one figure | 4.8 | 4.8 | Equal: their number is not the gap |
| Largest tone of the operative's cloth | 40% | 80% | **Worse** |
| Neighbouring pixels that differ, at equal size | 52% | 25% | **Worse** |
| Rim against the ground (Oklab lightness) | −0.38 | −0.12; at night on dark ground −0.09 | **Worse** |
| Covered by its own ring | 0 | Operative 17%, alarmed patrol 26% | **Worse** |
| Patrol against passer-by, by outline (0: the same) | 0.31–0.42 | 0.10–0.13 | **Worse** |
| Front against back, by outline | 0.20–0.43 | 0.08–0.15 | **Worse** |
| A hit, by outline against standing | 0.40, about a second | 0.29 at most, 0.3 s, behind a ball of light | **Worse** |

**Poses the reference has and we lack:** thrown back with the arms up; kneeling and then lying on the side; crouching to pick up; both hands on a
weapon. **Neither has** somebody who is seen to carry something.

**Faults found:** the white ball of a hit hides the man; a downed man crawls feet first on his back; the ring of a man who lies is round his boots; legs
disappear behind road paint and kerbs, up to 12 of 53 pixels; a patrol's calm grey is close to the paving.

**Cost today:** operative and rival 698 triangles of the 700 allowed and 13 calls, patrol 488 and 14, passers-by 11 calls for all together. Calls are scarce, triangles are not.

**Trial** (figure before his ring; folds, pale edging and a dark rim in the same mesh): largest tone 80 to 42%, ring 17 to 1%, rim −0.12 to −0.23 by day and −0.08 to
−0.16 at night, about 300 triangles more, no call more. Still rough: rim heavy on head and boots, sleeves too wide.

## 3. City

48 maps of the reference (384 views for detail, 2,880 for counts) against six districts in four cities (136 views). A person equally high in both. "Fair" takes out our
steeper camera, which shows more ground and roof for the same place.

| Shape edges per 1,000 pixels | Reference | Fair | Ours, day | Ours, night |
|---|---|---|---|---|
| Roofs | 63 | 43 | **11.5** | **14** |
| Walls | 128 | 117 | **36** | **41** |
| Ground | 60 | 41 | 30 | 48 |
| **Plain**: nothing within half a person | | | | |
| Roofs | 10% | | **65%** | **61%** |
| Whole view | 12% | | 41% | 37% |
| Compounds, against its enclosed sites | 13% | | **73%** | |

Seams, courses and ribs are in our shader, but too faint to be seen; stronger lines alone bring roofs to 20. Shapes need geometry.

| Element | Reference: share of views | Ours | Verdict | Where it goes |
|---|---|---|---|---|
| Ribbed slopes, ridges, plates on roofs | 64% | 0 | **Missing** | BD-1 |
| Raised roof edges, eaves | 30%, 12% | A flat border | **Missing** | BD-1, BD-2 |
| Layered walls: base, ledge, window band, eaves | Brick 56%, ledge 43%, band 60% | Plinth and ledge, too flat to see | **Behind** | BD-2 |
| Lit shop fronts | 51% | 18% | Behind | BD-5 |
| Lamps on walls | 47% | Strips over doors 29% | Behind | BD-5 |
| Kerb with dashes | 78% | Kerb without paint | **Missing** | BD-4 |
| Junctions with paint and plates | 26–51% | Manholes; studs at night | Behind | BD-4 |
| Fences and rails | 89% | 0 | **Missing** | Rails where nobody walks: BD-5. Round yards: engine, CE-3 |
| Grass and open ground | 66% | Parks 3% | Behind | Engine, CE-3 |
| Lattice towers | 49% | 0 | Missing | On the rail: BD-5. In streets: left out |
| Elevated track | 10% | 10%, thin | Weaker | BD-5 |
| Tanks in groups, pipe bundles | 12–20% | Single, thin | Behind | BD-3, BD-5 |
| Dishes, domes, glazed roofs | 69%, 16% | 22%; skylights 19%, never lit | Behind | BD-5 |
| Doors | 33% | 79% | Ahead | — |
| Signs, screens | 18%, 9% | 40%, 9%, and large boards | Ahead | — |
| Bins, posts, stalls, benches, crates | under 10% each | 99% | Ahead | — |
| Lamp masts, pools of light | 31%, 50% | 99%, 91% | Ahead | — |
| Wet ground, weather, hours, smoke | None | Yes | Ahead | — |
| Walkways, stairs, decks | 73%, 21% | 0 | Left out | The engine is flat; what looks like a way must be one (`10`, 3.7) |
| Traffic lights | 7% | 0 | Left out | None, or working ones (`10`, section 9) |
| Round medallions, hazard yellow | 26% | 0 | Left out | Our marks are rings, and amber is NOTICED |
| Machine gates, station buildings | 2%, 8% | 0 | Left out | Rare there, and they look usable (D59) |

- **Our districts differ from each other as much as its maps do**: a view is placed rightly by shape in 57% of cases by day against 64%, by colour in 75% against 71%.
- **Yards tell a lie today.** The engine gives a yard strong cover and slow ground; the page draws asphalt with a crate here and there. Tanks and pipes there would be truer.
- **Fault found:** beside a yard the ground can rise above the paving and swallow a wedge of it.

**Trial of relief on roofs and walls**, 24 places: roofs 11 to 45 by day and 15 to 24 at night, walls 41 to 78 by day; 0.2 calls and 112,000 triangles more a view. Open: frame time was
not measured; some piers cover windows; at night the edges need a paler line. (The trial also showed plates over the street; that was a wrong depth in the trial, not the cut-away.)

## 4. First impressions that were wrong

They are here because the next reader may have them too. Patrols are no flat silhouettes: that is their outline behind a house. The number of tones is not what
our figures lack. Roofs are not most of the picture (30%, ground 42%), and walls lack as much as roofs. Large machine gates and glass roofs are rare in the reference.

**Corrected on 2026-12-31 (`14`, section 12), after a look at every town and not at a sample:** water and rail matter more in the reference than is said here, and our districts differ inside one city but not from one city to the next.

## 5. Slices

All of them page only, no era. Order within a line; the two lines run side by side, because they share no file but the tokens.

| # | Slice | What | Size | Done when |
|---|---|---|---|---|
| **FD-1** | Free the figure (**built 2026-12-30**) | Drawn before his ring (a patrol's point moves outward); a smaller, shorter ball of light and arms thrown up at a hit; ring round the middle of whoever lies; feet not swallowed by road paint | S | Ring covers at most 2%; `marks_win` green; 0 calls |
| **FD-2** | Drawn cloth (**built 2026-12-30**) | Folds, light upper side, dark hem, pale edging, dark rim in the same mesh; front and back different | M | Largest tone at most 45%; rim −0.2 by day, −0.15 at night; no call more. The limit of 700 triangles becomes 1,000 |
| **FD-3** | A shape for each kind (**built 2026-12-30**) | Hem to the calf and narrow waist; broad shoulders, belt and boots for patrols; heights and two more cuts for passers-by | M | Patrol against passer-by at least 0.25 by outline; at most 2 calls for the crowd |
| **FD-4** | Poses (**built 2026-12-30**) | Kneeling at work, three ways to lie, a real crawl, a case while he carries | M | Each state told by its outline |
| **BD-1** | Relief on roofs (**built 2026-12-30**) | Ribs, plates, raised edges, one kind to a house; part of its mesh, so that it opens with it; nothing higher than its distance from the edge | M | Roof shapes at least 40 by day, 30 at night |
| **BD-2** | Relief on walls (**built 2026-12-30**) | Ledge, eaves, piers between windows, two tones; at most 0.035 cell out | M | Wall shapes at least 75 by day; no window covered |
| **BD-3** | Compounds, and yards that look like cover (**built 2026-12-30**) | Wall tops as roofs, piers, lanes, one large thing for each plan. Yards: tanks, pipes, frames in groups (Q195) | M | Plain under 35%; nothing seems to watch; crates stay the only cover in compounds |
| **BD-4** | Kerbs and junctions (**built 2026-12-30**) | Dashes, joints, plates, hatched panels in industry and port; the wedge at yards mended | S | No round shape, no amber |
| **BD-5** | Rail, roof groups, wall lamps, shop fronts, rails (**built 2026-12-30**) | Girders and lattice posts; tank clusters, a large dish, small lit domes | M | Light inside the limits of D97 |

**First FD-1 with BD-1 and BD-2**, then FD-2 with BD-3, then the rest. The owner sees before and after, day and night, before the look is pinned again.

**Gates beside the usual ones:** 120 calls on a tall phone; frame time on medium no slower than today, else relief stays off there; order of brightness; `marks_win`; the cut-away
opens everything that belongs to a house. The scripts of both reviews are run again at the end and their tables set beside these.

**For the engine, with CE-3:** fences that stop walking and let sight and shots pass; more grass and open places. Heights one can walk on are a milestone of their own.

**Not to do:** textures or sprites; an outline pass over the whole picture; black coats (we have a night); gold coats or red heads (our state colours, and its figure); strong colours on
passers-by; blood; grain as dense as the reference's, which hides small people.

### What it came to (2026-12-30)

| | Before | After | Goal |
|---|---|---|---|
| Shape edges, roofs, day / night | 11.5 / 14 | 42.4 / 58 | 40 / 30 |
| Walls | 36 / 41 | 83 / 86 | 75 by day |
| Ground | 30 / 48 | 35 / 50 | 41 is fair |
| Plain, whole view | 41 / 37% | 22 / 18% | |
| Plain, compounds | 81% (24 pictures) | 67% | **35%, not reached**; furniture alone cannot reach it, and since 2026-12-31 the goal is another: `13`, sections 7 and 8 |
| Largest tone of the operative's cloth, day | 80% | 44% | 45% |
| Rim against the ground, day / night | −0.12 / −0.08 | −0.21 / −0.15 | −0.2 / −0.15 |
| Covered by his own ring; alarmed patrol | 17%; 26% | 1%; 1% | 2% |
| Patrol against passers-by, by outline | 0.09–0.13 | 0.34–0.42 | 0.25 |
| A person on an upright phone | 16 px | 22 px (12 with a weapon drawn, as before: a target at full range must be in the picture) | |

Roofs were 59 by day at first; the owner's choice was the calmer state. On a tall phone two of 16 views take one or two draw calls more, the most is 90 as before.

## 6. Ruled by the owner (D99, 2026-12-30)

| | Question | Ruling, as proposed |
|---|---|---|
| Q194 | On an upright phone a person is 16 px high. Start nearer? | Yes, at 2.5 cells instead of 3.5: 22 px. It shows less street; he can still zoom out |
| Q195 | May yards hold things higher than the knee? S15 keeps clutter low, so that it promises no cover | Yes, in yards only, because the engine gives cover exactly there |
