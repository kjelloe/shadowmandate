# 11 — Plan: the neon upgrade

*Change plan, 2026-12-30, **ruled (D97) and being built**. A designer painted over six pictures of era 16 and wrote a brief. This document says
what the painting does that the game does not, takes or refuses every point of the brief with a reason, and cuts what is taken
into slices. Page only: no rule, no era, nothing in a view. The rulings are in section 6, the way it is built in section 7.
The owner approved the new look on 2026-12-30 from its interim pictures; it is pinned when light and signs are put together. The painting and the pairs are private (`reports/neon/`).*

## 1. What the painting really changes

The same six places, measured the same way (480x270, brightness 0–255; strong colour as in S15: channels more than 110 apart):

| Place | | Mean | Darkest 5% | Middle | Brightest 5% | Brightest 1% | Strong colour |
|---|---|---|---|---|---|---|---|
| 1 Industry, night | ours | 70 | 32 | 60 | 140 | 180 | 0.0% |
| | painted | 62 | 22 | 50 | 153 | 220 | 4.4% |
| 2 Commercial, rain | ours | 70 | 37 | 64 | 138 | 186 | 1.5% |
| | painted | 66 | 28 | 55 | 151 | 216 | 11.8% |
| 3 Board open, day | ours | 52 | 27 | 42 | 100 | 137 | 0.1% |
| | painted | 46 | 21 | 36 | 104 | 167 | 3.7% |
| 4 Standoff, day | ours | 67 | 31 | 68 | 109 | 134 | 0.3% |
| | painted | 58 | 22 | 50 | 124 | 179 | 2.1% |
| 5 Shot, night | ours | 76 | 33 | 67 | 163 | 244 | 0.0% |
| | painted | 66 | 24 | 55 | 156 | 219 | 5.3% |
| 6 Compound | ours | 59 | 35 | 57 | 94 | 140 | 0.0% |
| | painted | 62 | 24 | 53 | 136 | 185 | 1.0% |

**The painting is not brighter; it is darker on average and reaches further at both ends.** Houses, streets, people and camera
are the same as ours. What differs, by how much of the effect it makes (my judgement from the pairs):

1. **Light has a colour.** Our warm lamps are pale straw and their pools read as khaki; the painted ones are deep orange, and
   nearly all strong colour in industry (3.4 of 4.4%) is that orange on the ground.
2. **The ground is wet, and what shines stands in it broken up.** Every lamp, window, sign and tail light draws a ragged streak
   down the picture. We have the reflection in the right place (`glow.js`), but smooth, faint, and mostly in rain only.
3. **Darks are dark.** Our shadows are a grey-blue veil: the ambient light lifts everything to 32–37.
4. **A few large signs on walls at street height**, beside the many small ones and those on our roofs.
5. **Small cold accents**: a cyan strip over a door, along a wall, at a crossing.
6. Steam that catches light, a haze round lamps.

1 to 3 are values and shader lines in files that exist. They need no new geometry, and that is most of the way.

**What the painting gets wrong, and we do not follow:** two of the pictures are by day (the pill says DAY) and are painted as
night; the operative's ring changes from PROTECTED green to the amber that means NOTICED, and from white to amber at the shot; the patrol on its round
nearly vanishes; text on the page is no longer readable; signs carry real words and characters. The brief takes the violet column
in picture 6 for a security beam: it is the mark of the objective. It takes the compound's walls for a fence.

## 2. Rules the upgrade keeps

1. **Marks win.** Rings, patrols, objective and aim lines stay the clearest things. New: for every mark on every ground it can
   stand on, wet, lit by any lamp, by day and night, a test holds a least contrast. Today only signs are held away from the marks.
2. **The order of brightness holds** (`specs/10`, 5.1; `look_order.test.js`): people 40 steps darker than paving.
3. **Nothing claims what the engine does not do**: no moving beam that seems to see (D83/Q127), no fence that seems to be looked
   through, nothing on the ground that reads as an obstacle or a mark.
4. **Day is day.** Night helps whoever sneaks, so the hour must be seen at once.
5. **The page is HTML over the canvas**, so no curve or glow touches it. That point of the brief is met by construction.
6. **Budgets** (`specs/10`, 7.3): 120 draw calls on a tall phone, three levels of quality, everything still under reduced motion.
7. **Art is code** (D46), original glyphs and names, every number in `style_tokens.json`.

## 3. How it is built

- **One curve, two places.** A curve with a soft shoulder and a slightly deeper toe, plus a colour grade for each district and hour,
  as one function. Low and medium quality run it inside the materials (three.js can do that without a pass). High renders into a
  target with room above white, adds glow, and runs the same function at the end. So a phone gets the same colours without paying for a pass.
- **The curve is written for our marks**, not taken from a library: ACES turns saturated reds towards orange, and red and orange
  are two different marks here. A copy in JavaScript lets a test compute what each mark becomes.
- **Grade by formula, not by LUT picture**: lift, tint of the shadows, strength of the lights, for each district in the tokens; blended over a cell or two at a border.
- **Reflections stay geometry.** `glow.js` already puts each emitter's mirror image where it belongs for our fixed tilt. It gets
  the texture's noise to break it up, more length, and the strength of the water under it. No tracing, no second rendering.
- **Glow**: a half-size blur of what is brighter than white, on high only. Below that the halos that exist, a little wider.

## 4. Every point of the brief

**Have**: built, stays. **Change**: built, gets better. **Add**: new. **Later**: right, but not now. **No**: with the reason.

### 4.1 Techniques

| Point | | Reason | Slice |
|---|---|---|---|
| Filmic tone mapping | **Add** | We have none: light over white is cut off, so lamps cannot be both coloured and bright. Own curve, not ACES (section 3) | NV-1 |
| Colour grading by district | **Add** | The districts differ in paint, not in light. By formula | NV-1 |
| Bloom, thresholded | **Add**, high quality only | Halos are drawn today, one square each; a true glow ties signs and windows together. A pass over the whole picture is too dear for phones until measured | NV-3 |
| PBR: rough and smooth, wet and dry | **Change** | Wet and dry exist as shader lines (`citylook.js`). Full PBR needs surroundings to reflect; from a fixed camera the drawn mirror image gives the same picture for less | NV-2 |
| Metal panels with a lit trim | **Add**, sparingly | Trims at doors and in compounds only; everywhere they would compete with marks | NV-4 |
| Windows as an emissive map | **Have** | With two temperatures. **Change** the range: a few much brighter than the rest | NV-1 |
| Window on and off by schedule | **Have** | `windowLife` | — |
| Emissive above 1 | **Add** | Comes with the curve | NV-1 |
| Cascaded shadows for the key light | **No** | Ruled out in `specs/10`, 5.2: no cast shadow; the scene would be drawn several times over, and a shadow edge on a street reads as cover, which the engine does not know | — |
| Spot shadows of lamps near the player | **No** | The same; and it would tell him apart from others | — |
| Soft contact shadows | **Have** | Shade under figures and cars, a dark foot on walls. **Change**: also under bins, barrels and stalls | NV-2 |
| Signs, pipes, vents, fire escapes, cables, roof clutter, awnings, masts | **Have** | `dressing.js`, `signage.js`. **Change**: more on the large flat roofs of industry and port, they are the emptiest areas in picture | NV-4 |
| Studs at crossings | **Add** | Pale and cold at the ends of the stripes, night only | NV-4 |
| Grime, stains, cracks, road marks | **Have** | In the shaders. **Change**: edges of puddles | NV-2 |
| Graffiti | **Later** | Own glyphs on few walls; nobody misses it before the light is right | NV-4 if there is time |
| Triplanar detail | **Have** | Walls and roofs take their detail from their place in the world, which is the same thing for boxes | — |
| Light shafts as cone meshes | **Have**, faint | Lamp cones and the dropship's column. **Change**: stronger in rain and haze | NV-3 |
| Light shafts in screen space | **No** | They need a sun or a lamp in the picture to stream from; we look down at 45 degrees and rarely see either | — |
| Height fog, distance haze | **Have** the haze, by distance up the picture and denser in rain. **Add** low mist in parks, the port and compounds | Distance fog of the usual kind does nothing under our camera, which stands equally far from everything (it once blanked the whole picture) | NV-6 |
| Smog layer with drifting shadows | **Later**, shadows only | A layer over the roofs would lie between the camera and the street and hide people. Slow, weak shadows on the ground are possible; first see if the street needs them | NV-6 |
| Rain, splashes, steam, smoke, sparks, dust | **Have** | Drawn by the graphics card in few calls | — |
| Rain that stops at roofs | **Have** for splashes | They are hidden under houses. Streaks pass in front, as they do in the painting | — |
| Noise displacement: hologram, heat | **Add** for the hologram; **No** for heat shimmer | Shimmer needs a copy of the picture to bend, for an effect of a few pixels at this scale | NV-4 |
| Sway of trees and banners | **Have** wind for litter and steam. **Add** for trees | Small, in the vertex shader, still under reduced motion | NV-6 |
| Flow maps for runoff and ripples | **No** as maps, **Add** as effect | Noise that scrolls down a wall in rain does it without a texture. Rings of drops exist | NV-2 |
| Water: planar or screen-space reflection | **No** | A second rendering of the city, or tracing in a pass. The mirror image of whatever shines is what one sees at night, and that we draw. A house does not stand in the puddle; nobody will miss it | — |
| Puddles with ripples and rings | **Have** | **Change**: larger, with a hard dark edge and a bright one | NV-2 |
| Instanced trees, shrubs, hedges | **Have** trees and planters, baked into the ground's mesh, which costs no call. **Add** shrubs and hedges, cooler at night | Instancing would cost a call and save nothing | NV-6 |
| Motion blur | **No** | Not of the camera, as the brief says itself; of objects it needs a velocity pass, for a dropship that hovers and a line that lives 80 ms | — |

### 4.2 The six scenes

| Point | | Reason | Slice |
|---|---|---|---|
| **1** Cyan light under the ship, hard cone | **Change** | Engines, lamp and column exist, all pale. Cyan is the ship's own mark already | NV-5 |
| Dust ring, mist, paper swept outwards | **Have** dust; **Add** paper and spray when it is wet | | NV-5 |
| Hover bob, thruster flicker | **Have** | Blur: no, see above | — |
| Pipes and vents on dark roofs | **Change** | 4.1 | NV-4 |
| **2** Strongest magenta and cyan here | **Change** | Needs new limits, section 6 | NV-1, NV-4 |
| Runoff on facades, steam, dense rain | **Have** steam and rain; **Add** runoff | Rain is not made denser: it already lies over people | NV-2 |
| Alarm ring at full strength with a slow pulse | **Have** | It pulses and is the largest mark | — |
| Patrol on its round cooler and dimmer | **No** | It is grey already, and was hard to see on pale paving; CF-13 has just given it a dark edge. In the painting it is lost | — |
| Cones of sight | **No** here | We draw a ring with a point. A cone shows an exact area, and that is information, not decoration: a question for the playtest | — |
| One or two holograms | **Add**, one for each market | Planned in `specs/10`, 5.4: at most 0.6 cell high, 35% opaque, never over a road | NV-4 |
| **3** Thin cold edge on panels, glow on the active tab | **Have** a lit upper edge and a filled tab; **Change** a little | | NV-7 |
| Scan lines on panels | **No** | Text is down to 11 px; lines across it make it harder to read | — |
| Amber for CONTESTED and LOCKED | **Have** | | — |
| Blur or darken behind the panel | **Add** darken, **No** blur | A blur of a moving canvas is redrawn every frame by the browser | NV-7 |
| Pulse of the chosen objective | **Have** | Pulsing is kept for objective and alarm, so that it means something | — |
| **4** Rival with amber-orange ring | **Have** | His mark is orange | — |
| Rim light and slow pulse on the rival | **No** | Amber is NOTICED, and pulsing means objective or alarm. A rim of light round one figure would also say who matters before the player has looked | — |
| Wet asphalt, studs, cyan details | **Add** | 4.1 | NV-2, NV-4 |
| Mist and planters in the courtyard | **Add** mist | Planters exist | NV-6 |
| Cold shadow to warm lamp | **Add** | This is the grade | NV-1 |
| Headlight cones, tail lights, reflections of cars | **Have** the lights and their pools; **Add** their streaks in wet ground | Parked cars stay dark: a lit one looks like somebody is in it | NV-2 |
| **5** Tracer with white core and coloured falloff | **Change** | The line has a core and a halo in one pale tone; the falloff takes the lamp's orange, never a mark's. It must go on showing who fired | NV-5 |
| Distortion trail | **No** | As heat shimmer | — |
| Flash with a real light | **Have** | 100 ms, one of two real lights. **Change**: seen on wet ground | NV-5 |
| Sparks, smoke, mark where it lands | **Have** sparks; **Add** a puff and a mark that fades in seconds | A mark that stays would tell others of a fight they did not see | NV-5 |
| Screen shake | **No** | Aim is a tap on a person; the camera was made even on purpose (LS-1). It would also have to be off for reduced motion | — |
| Sound with flash, line and hit | **Have** | From the same event | — |
| **6** Sharper pools, cool fill | **Add** | The palest of the six next to its painting: floor and walls have one grey | NV-1, NV-4 |
| Violet column as a shaft with dust, circle that turns | **No** | It is the objective's mark, not a beam. It pulses already; an even ring cannot be seen to turn | — |
| Metal-mesh fence | **No** | They are walls, and nobody sees through them. **Add** a pale upper edge | NV-4 |
| Low haze, drifting dust | **Add** haze | Dust is below what one sees at this scale | NV-6 |
| Light strips, a large painted number, a lit panel | **Add** | Not in the brief but in the painting, and the best idea in that picture. They hang on walls and point nowhere | NV-4 |
| Scanning sweep, red when detected | **No** | D83/Q127: nothing may sweep unless the engine looks along it. The alarm already shows its stages | — |

### 4.3 Sound and order of work

| Point | | Reason | Slice |
|---|---|---|---|
| Licensed music and loops | **No** | Sound is made in code (D75/Q74); the repository is public and free to copy, which a music licence does not allow | — |
| A layer of music for each state | **Later** | Music is off until the owner has heard it (D85/Q137). If he likes it: a pulse for noticed and for a raid | after the playtest |
| Ambience by district, neon buzz, steam, rain | **Have** | `soundbed.js` | — |
| Quieter behind an open panel | **Add** | A line; not for warnings | NV-7 |
| Its order of work: curve, ground, shafts, particles, props, clouds | **Taken**, but signs before particles | Signs change every picture, sparks one in a hundred | section 5 |
| At most a few real lights, a switch for quality | **Have** | Two real lights; three levels, chosen by itself | — |

## 5. Slices

| # | Slice | What | Size | Done when |
|---|---|---|---|---|
| **NV-0** | The trial (**built 2026-12-30**) | A probe that takes the six places again; the curve, orange lamps, deeper darks and broken streaks as a rough trial at three strengths; times on a graphics card and on the CPU. In a scratch copy, nothing kept | S | The owner has pictures to rule on (section 6) |
| **NV-1** | Light (**built 2026-12-30**) | Curve and grade by district and hour; lamp and window colours; darks; the test for marks (rule 1) | M | Darkest 5% at 22–26 and brightest 1% above 205 at night; order of brightness and marks green for every district |
| **NV-2** | Wet ground (**built 2026-12-30**) | Broken streaks for lamps, windows, signs, doors and cars; puddles with edges; runoff; damp nights if ruled | M | Streaks in the right place in all four views; no more draw calls |
| **NV-3** | Glow (**built 2026-12-30**) | The pass on high; wider halos and stronger cones below | S | At most 2 ms at 1920x1080 on the owner's card; low and medium no slower than today |
| **NV-4** | Signs and accents (**built 2026-12-30**) | Large wall signs, one to a block; strips over doors, at crossings, in compounds; roofs; hologram | L | New limits of colour, measured inside each district; `loudness.js` fitted again |
| **NV-5** | Moments (**built 2026-12-30**) | Ship, shot, hit | S | The one who fired is still seen in every frame |
| **NV-6** | Air and green (**built 2026-12-30**, without smog shadows) | Mist, shrubs, sway, perhaps smog shadows | M | Nobody hidden: contrast of people in mist as without |
| **NV-7** | The page (**built 2026-12-30**) | Edge, darkening behind the board, quieter behind a panel | S | `ui` and `mobile` |

**Order.** Section 7. After
NV-3 the look is shown to the owner and pinned again; after NV-4 once more. NV-5 to NV-7 in any order. None of it holds up
the playtest or the deploy, and none costs an era. The crowd (CE-2) goes beside it: figures must be judged in the new light.

**Risks.** Orange lamps lie near NOTICED (amber) and rival (orange): rule 1 decides, and rings may need a dark edge like the
patrol's. A deeper toe may swallow people in dark coats: they are the darkest thing on a pale paving, and must stay so. Tired eyes: loud corners
are limited, not only averages. Two looks: low quality must still look like the same city.

## 6. Ruled by the owner (D97, 2026-12-30)

| | Question | Ruling, as proposed |
|---|---|---|
| Q187 | How strong? Today a commercial district may average 1–1.5% strong colour, one view 3% (D84, D85). The painting has 12% there and 4–5% in industry | Count signs and light apart. Signs: average 2.5%, one view 5%. Light and its reflections: average 5%. That is about half the painting |
| Q188 | Is the ground wet every night? Today it is wet in and after a shower, 4 minutes in 20, and hardly damp otherwise | Yes, damp every night, puddles in rain, dry by day |
| Q189 | And the day? The painting has none | It stays an overcast day, with the new curve and paler signs, so that the hour is seen at once |
| Q190 | Real words on signs? | No: own glyphs, and the names of the game's own Firms on the large ones |

## 7. How it is built

Two lines of work side by side, each in a copy of its own, put together one piece at a time.

| Line | Owns | In this order |
|---|---|---|
| **Light** | `citylook.js`, `glow.js`, `atmosphere.js`, `quality.js`, the lights and the drawing in `scene.js`, a new file for curve and pass, `attract.js`; tokens `lighting*`, `look`, `road.lamp*`, `windows` | NV-0, NV-1, NV-2, NV-3, then NV-6 |
| **Things** | `signage.js`, `signs.js`, `dressing.js`, `loudness.js`, `area3d.js`, roofs in `terrain3d.js`, `effects.js`, `handlayer.js`, `style.css`, sound; tokens `dressing`, `effects`, `shot`, `areaPalette` | after CF-15: NV-7, NV-4, NV-5 |

**What goes in, and when**

1. Era 17 with CF-13, then CF-14, then CF-15. Each with suite, four gates and look set.
2. NV-1, NV-2 and NV-3 together, on top of those. Between them the picture is half changed, so they are shown as one. **The owner sees before and
   after for six places, day and night, before the look is pinned and pushed.** Strength B of the trial is what he ruled.
3. NV-7, which moves no pinned picture, whenever it is ready.
4. NV-4 and NV-5 on top of 2, with the new limits, `loudness.js` fitted again, and the look pinned a second time after he has seen it.
5. NV-6 last; its smog shadows only if the street looks as if it lacked them.

**Gates for each slice, beside the usual ones**

- `marks_win`: every mark against every ground, wet and in light, by day and night, computed from tokens and curve; and measured in pictures.
- `dbg_six_views.mjs`: the six places with their numbers. Goals at night: darkest 5% at 22–26, brightest 1% above 205, strong colour by the limits of D97.
- Order of brightness for every district; people 40 steps darker than paving, damp ground included.
- 120 draw calls on a tall phone. Frame time on low and medium not above today's, on high at most 2 ms more on the owner's card.
- Everything still under reduced motion, and no flash of the whole picture.

**If something does not hold.** Marks before mood: a lamp gives way to a ring. Phones before glow: a pass that is too dear stays off below
high. If the inline curve and the pass cannot be made to look alike, the pass goes and the halos stay.
