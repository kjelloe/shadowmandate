# S15 — Art & Assets

*Feeds: M7 (full set), earlier milestones use placeholders · Depends on: — ·
Status: **AS BUILT** (7a-1…7a-4); the look pinned by D48 was opened by D75 and **pinned again after CF-3** (`debugging/look/`, below), and **approved by the owner with ruling D83** (2026-12-26); pinned again after the signage slice, as D84 says, and after the loudest corners were trimmed, D85 (2026-12-27); replaced by the neon light (D97) and the drawn detail (D99), pinned with 16 pictures (2026-12-30). **The last sections hold where an older one differs.***

## Purpose

Painted Low-Poly Hybrid, pipeline forked from Fireline Command: **art ships as
code** (D46) — style tokens and a manifest, models built at runtime, nothing
loaded from a binary. A gallery page renders every visual and portrait through
the real renderer for headless review.

*(The sibling additionally bakes sprites to a strip PNG. We took the tokens,
manifest, factory and resolver but not the bake: this project draws 3D
primitives in a diorama, so there is nothing to bake to a sprite sheet.)*

## Asset inventory (V1)

| Asset | Notes | Milestone need |
|---|---|---|
| Urban terrain tiles | street, alley, plaza, block silhouettes, entrance, transit, checkpoint, yard | M1 placeholder, M7 final |
| Agent figure | 3 variants × Firm palette | M2 placeholder |
| Authority patrol figure | uniform + route indicator | M2 |
| Field HQ compound | tent, flag (Firm color), perimeter markers, crate states (deploying/folding) | M3 |
| Dropship | low-poly, Firm livery, door animation frames | M3 |
| Contract site markers | per-type icons (courier, surveillance, extraction, sabotage, vault) | M4 |
| Vehicles | light transport, motorbike, cargo van | M6 |
| Building portraits | informant ×2, vendor ×2 (static images for S09 overlay) | M5/M6 |
| Holding site | compact compound marker | M2 |
| UI chrome | splash terminal font/styling, heat fuzz glyphs, standoff panel | M3–M5 |

## Palettes (pinned from design of record)

Corporate slate/police-blue/white · Insurgent terracotta/tan/teal ·
Mercenary charcoal/warm-gray/amber (+ Ghost and Blade doctrine palettes
reserved for V3). Same color-token system as Fireline.

## Tone guard (D23)

Mild noir: no drugs/gambling/smoking imagery; bribery depicted as envelope/
terminal transaction. Portraits and icons reviewed against this at M7.

## Pipeline & gates

`npm run gallery` renders every visual and portrait through the real renderer
and the real lighting (SwiftShader), so visual work is reviewable headlessly and
screenshot-diffable. `test/art_pipeline.test.js` is the unit gate. Placeholder
policy: flat-colour stand-ins with correct footprints from each system's first
slice, so silhouette readability is settled before painting.

## AS BUILT, step 1 (7a silhouettes, 2026-08-05) — superseded below

*Kept for the reasoning, not the status: at this point nothing had been forked
from the sibling and the pipeline described in Purpose did not exist. The next
two sections are what is true now.*

What the silhouette pass did, which is the part that needs no artist:

- **Silhouettes.** Every marker except the Field HQ was the same sphere,
  separated only by colour — which fails at a glance in a busy street and fails
  completely for a colourblind player. Roles now carry shape: octahedra for
  sites (taller when yours), cylinders for informants, boxes for premises,
  cones for cover shops and for patrols (pointed — a thing that is looking),
  spheres for people. The mapping is a pure table in `client/js/models.js` so
  the DECISION is unit-tested even though the renderer is not; an unknown role
  returns `null` rather than silently defaulting to a sphere.
- **Building mass variation.** Per-instance tint and footprint from a SECOND
  seeded hash draw. Keying tone off the same value as height makes every tall
  block the same shade, which reads as authored rather than grown.

This is the placeholder policy from the Pipeline section working as intended:
flat-colour stand-ins with correct footprints, so silhouette readability is
settled BEFORE painting. Note the sibling reached the same conclusion
independently — its art test asserts team identity via "color AND symbol".

## What the sibling already has, ready to fork

`../firepower/`:

| Piece | What it does |
|---|---|
| `client/assets/metadata/style_tokens.json` | single source of truth for materials and palette; icons and procedural models are GENERATED from it |
| `client/assets/metadata/asset_manifest.json` | manifest-driven visuals, so the renderer holds no hardcoded paths |
| `client/assets/metadata/anchor_points.json` | attachment points |
| `client/js/asset_factory.js` | `buildProcedural`, `applyTeamColor`, `countTriangles` |
| `client/js/asset_resolver.js` | `visualKeyFor`, `resolveVisual`, `manifestEntry` |
| `tools/build_assets.mjs`, `tools/render_asset_strip.mjs` | bake + strip |
| `test/art_pipeline.test.js` | manifest completeness, poly budgets, no hardcoded paths |

Procedural means art ships as CODE: deterministic, diffable, no binary blobs,
no artist in the loop, and testable headlessly — which is why it suits this
project's constraints better than authored models would.

## AS BUILT (7a-1/2/3, 2026-08-05) — the pipeline exists now

**D46 (Q41a): the pipeline is forked and live.** Art ships as code.

```
client/assets/metadata/style_tokens.json    materials, marks, body palette,
                                            Firm identity, triangle budgets, lighting
client/assets/metadata/asset_manifest.json  role -> builder, and the tint it takes
client/js/asset_factory.js                  builders, applyTint, countTriangles
client/js/asset_resolver.js                 role -> visual, manifest access
client/js/assets.js                         load once, share with both surfaces
client/js/portraits.js                      feature-layer portraits (D47)
client/gallery.html + client/js/gallery.js  the review surface
tools/render_gallery.mjs                    `npm run gallery` -> reports/gallery.png
test/art_pipeline.test.js                   the guarantees
```

**The manifest is the seam.** Swapping a procedural stand-in for a painted model
later is a manifest edit, never a renderer edit.

**The tint rule.** Only meshes named `tint` are recoloured at runtime, so an
agent's detection state stays legible without repainting the figure. The test
fails if the manifest claims a tint the model has no slot for — a visual that
accepts a tint and shows nothing is the failure mode that looks like a design
decision.

**Colours left the renderer.** They lived in `scene.js` as literal hex AND were
duplicated into `minimap.js` as separate string literals. The minimap's own
comment said "two views that disagree about what a thing looks like are worse
than one view" — which duplicated constants cannot guarantee. Lighting moved
too: it is art direction, not renderer plumbing, so a look candidate changes the
mood without touching `scene.js`. A guard fails the suite if a colour creeps
back in.

**D47 (Q41b): portraits are feature-layer stacks**, and a disguise is a DIFF on
the stack. The comic requirement — "same agent, big moustache" / "big pink
instead of agent lean black" — is combinatorial, not illustrative: a fixed image
set can only produce six unrelated pictures. Tests assert the promise directly:
the moustache disguise changes *exactly* the moustache layer, the pink glasses
change *exactly* the eyes layer, and no disguise is invisible against the base.

**Found by looking at the gallery, which is why the gallery exists:** the first
figures read as dark blobs and the tintable state band was a pinstripe too thin
to see. Detection state is gameplay information, not styling — if UNSEEN and
BURNED are not tellable apart at a glance the figure has failed at its only job.
Figures now carry a full shoulder yoke, an alerted patrol tints torso and cap,
and the coats were lifted off the night background.

## AS BUILT (7a-4, 2026-08-06) — the tile palette, and a guard that was green for the wrong reason

Writing the docs above turned up that they were **half untrue**. "Colours left
the renderer" held for the marks; it did not hold for the tiles. The tile look —
which is the greater part of Q41c — existed in **three copies across two colour
spaces**: float triples in `terrain3d.js` for the diorama ground, a hand-synced
hex table in `minimap.js` for the radar, and a third inline ramp for building
mass. Nothing kept them equal, and "a candidate look is a token file" was
therefore only true of the figures.

The tile palette, the block tone ramp and the radar backdrop are now
`terrain` in the style tokens, read by both surfaces. Two things worth keeping:

- **The colour-space trap.** These floats are written straight into a
  vertex-colour buffer, so they convert with a plain `/255` and deliberately
  **not** through `THREE.Color`, whose colour management would sRGB-decode them
  and darken the whole ground about fivefold. Recorded because the failure
  renders *successfully*, just wrong — the hardest kind to spot.
- **The guard was green for the wrong reason.** It scanned for `0x......` only,
  while the historical defect — the palette duplicated into `minimap.js` — was
  written as `"#RRGGBB"` strings and would have walked straight past it. It now
  matches both forms across all three world renderers, and is mutation-verified
  with the real defect rather than a convenient one.

Measured drift from the retired float table: worst 3/255 (alley), block ramp
exact — the authored hex winning over a hand-typed approximation.

Also closed in the same pass: the test's role list is **derived from the
manifest** rather than restated (one more copy that could drift), the gallery is
checked to show every visual the game can draw, and `models.js`'s role tables
are checked against the manifest — so a role the renderer can ask for cannot be
missing from either.

## PINNED — D48 (2026-08-06)

`☑` **final tile/figure look — the 7a gallery look is the V1 look.** Owner
reviewed `reports/gallery.png` and approved it as shipped: the marks, body
palette, Firm identity, tile palette and lighting currently in
`style_tokens.json`.

This is *approved* art, not immutable art. Because the whole look is now a token
file, a later revision is an edit rather than a project — which is the entire
point of having done 7a-1 and 7a-4 before asking the question.

`❑` splash styling is still unpinned.

**One honest exception:** portrait colours (skin, hair, frames, hi-vis) still
live in `portraits.js` rather than the tokens, because they read as part of the
layer definitions rather than the world's look. If a look candidate should reach
the faces too, that is a small follow-up and the guard's scope comment says so.

## Playtest 3, finding 3 — the deferred half (2026-08-19)

The dystopian night pass (2026-08-18) shipped the palette, lighting and window
sheet; this closes the two pieces recorded as deferred:

- **The detail pass.** Every builder in `asset_factory.js` was upgraded from
  literal boxes: figures share a `personCore` (legs, boots, flared coat, arms,
  hands) under their class-specific reads (yoke, cap, lamp); kiosks gained
  corner posts, a framed doorway with an awning, a shuttered window and a wall
  vent plus per-variant roof furniture; the HQ is a working camp (comms mast,
  crates, sandbag arc, entrance flap); the dropship has a nose cone, winglets,
  twin fins, cylindrical pods with intake rings and skids. `triBudget` rose to
  700/420/900 (figure/marker/structure) — still a phone constraint (7b) — and
  a new **`triFloor`** (320/100/220) makes the pass *assertable*: a builder
  that quietly regresses to boxes stays under budget and green, and "a feature
  can silently do nothing" is this project's signature failure.
- **Street clutter.** `terrain3d.js` grows `clutterPlacements` (pure,
  node-testable) + `buildClutter` (instanced crates, barrels, vents, tarps;
  colours and density from `terrain.clutter` tokens). The honesty rule applies
  hardest here: clutter lands only on alleys, yards and rough ground (streets
  are the navigation surface), sits outside a 0.2-cell clearance ring around
  every cell centre so it can never cover a standing agent, and stays
  knee-high. The eligible-tile set is PINNED in the test as a deliberate
  duplicate — the first version checked placements against `CLUTTER_TILES`
  itself, which is self-referential: widening the set in code widened the
  check with it, found by mutation.

## Playtest 4, finding 1 — the city view and block massing (2026-08-22)

**The camera** (S12, recorded here with the rest of the look): orthographic,
pitch 45°, azimuth 45° — the classic 1993 isometric read where every building
shows two facades and a roof — default zoom pulled in from 34 to 26 cells.
The compass stays FIXED (no player rotation, same doctrine as ever). Pitch 40
was tried first and buried the streets behind the mass; 45 keeps the tap
surface visible. Two consequences, both learned by screenshot:

- **The clamp must protect the TARGET, not the frame.** Clamping the whole
  rotated view rectangle inside the map pushed the camera 18 cells off an
  agent dropped near a corner — the followed operative left the screen
  entirely. `clampMargin` now bounds the clamped target's worst rotated
  offset inside the view instead; the price is dark backdrop past the map
  edge, and the void is night while the off-screen agent was a bug. The
  promise is asserted over every map position in `test/massing.test.js`.
- **The key light must live on the camera's side.** With the key in the NW
  and the camera in the SE, every visible facade rendered in raw ambient and
  the city read as pure black. Key and bounce swapped sides in the lighting
  tokens (lighting is art direction, D46).
- Rings (own agent, HQ, pinned, re-spray) are HUD affordances and now ignore
  depth — a tower can stand between the camera and your operative, and a HUD
  marker a building can hide is not a HUD marker.

**Block massing** (`blockRegions` / `blockMassing` in terrain3d.js, pure):
contiguous mass cells group into blocks; blocks over 9 cells carve into
2–4-cell-pitch hashed PARCELS; each parcel draws one architectural character —
tower, hut, slab, stepped terrace, courtyard, podium-and-tower, rows,
industrial-with-stacks. Cells of a multi-cell block join at width 1.02
(exactly-touching boxes z-fight; a visible seam splits the building back into
the tower row the pass exists to kill). Tone anchors per parcel, drifts per
cell. Height cap 3.8.

Why parcels: measured on seed 4711, 59% of the map is mass and half the
regions run 21–69 cells — one template across 69 cells is a monolith, which
was the playtest's "wall of windows" verbatim. The honesty rule is untouched:
the drawn footprint is exactly the block tiles, and height still implies
nothing the simulation does not model.

## Playtest 5 — the map-look pass (2026-08-22)

Three staged slices, all client-side, all deterministic per seed, all colours
in tokens (D46), honesty rule intact throughout (markings are paint; lamps
and furniture sit off cell centres; nothing implies an obstacle the
simulation does not model).

**Streets** (`roadFeatures`/`buildRoads`): streets are 2-lane with centre
dashes; transit avenues are 4-lane with a double centre line and lane dashes;
intersections stay unpainted. Kerbside lamp posts (hash-picked ~22% of road
cells) split lit / dead / blinking with warm/cool temperature, light cones
and ground pools; the blinking lamps live in two opposite-phase groups the
scene toggles off the world tick — a city whose faulty tubes blink in unison
reads as a stage set.

**District identity** (`districtStyles` tokens + massing): the server now
ships `districtMap` ({owner, traits}) beside the tiles; `TRAIT_STYLES` in
terrain3d mirrors the engine's TRAIT_* order (deliberate duplicate,
guard-tested). Each trait styles its mass: ramp colours, window density /
temperature / SIZE (windowScale — factory glazing is a wall of glass),
height scale (industrial and port stay low), and template pools (industrial
grows sheds and stacks, residential rows and courtyards). Residential also
grows balconies on street-facing facades, rooftop gardens, and lit
ground-floor shopfronts; commercial gets neon strips; towers get slimmer
setback tops, antenna masts with red beacons, and water tanks. One
window-sheeted mesh per style, so `buildBlocks` returns a GROUP now.

**Anchors**: sites are TYPED — `models.siteVisual(state, type)` picks the
model (cache/vault/lab/relay/transit/warehouse, mirroring the engine's
SITE_* order, guard-tested) while contract state still picks the tint mark,
so a vault reads as a vault before you read any label. The Holding Site is a
prison block: perimeter walls, wire, barred gate, corner watchtowers, the
state band over the gate. The radar keeps its state-role language;
the typed models are the diorama's half.

Deferred deliberately: pure landmark buildings with no gameplay anchor (fire
station et al) — the owner ruled anchors first; landmarks are a later slice.

## Playtest 6 — street refinement and zoom (2026-08-22)

- Every street cell is a full 4-lane carriageway (double solid centre + a
  dash per outer lane); transit avenues add solid edge lines; SIDEWALK strips
  hug every road edge that faces off the road, intersections included, so the
  kerb line runs continuously around corners. Token: `terrain.road.sidewalk`.
- Zoom is player control now: mouse wheel, two-finger pinch, and 44px +/−
  buttons in the HUD (the mobile gate measures them). The renderer's existing
  clamp (14–70 cells across) bounds it.
- The destination pin (S02): a bobbing token-coloured cone plus ground ring
  over the move order's actual endpoint, depth-free like the other HUD marks.


## SP-1 + DC-2 — the cyberpunk grade (2026-08-27)

The look: a street between towers at night, wet and dark, in magenta haze, lit by pink and cyan signs

**Splash (SP-1)**: street-level perspective camera over the existing
choreography; canvas-painted parallax skylines (pixel windows, two
temperatures); magenta haze gradient + derived-range fog; rim/fill lights;
edge-mounted flickering neon. All colours in `style_tokens.splash`; the
colour guard scans attract.js.

**District character round two (DC-2)**: facade NEON as the commercial
identity lever — per-district palettes and densities in
`terrain.districtStyles.*.neon` (commercial pink-dominant 0.45, research
cool cyan 0.2, port/residential sparse warm) — and industrial external PIPE
runs (`pipes`/`pipeDensity`). Both are decor kinds in terrain3d's existing
instanced pass, deterministic per seed. Round one's balconies, shopfronts,
gardens, masts and tanks were already in (playtest 5); this pass closes the
"more district character" directive with the reference's vocabulary.

## Playtest 13 (PT13-B/F/G)

- **Figure proportions** are a checked contract now: every manifest visual of
  class `figure` must stand >= 1.40 model units and be >= 3.0 times as tall as
  its bounding box is wide, feet on the ground. The pre-playtest-13 figure was
  1.03 tall and 0.58 wide (ratio 1.78); it is 1.455 / 0.457 (3.18). Measure the
  WHOLE bounding box — the first draft of that test compared height against the
  coat width, reported a flattering 2.7, and missed that the splayed arms and
  hands were the widest part of the figure and the actual problem.
- **The gallery frames itself** around whatever the manifest holds, and runs at
  the diorama's real PITCH. It had kept 52° since playtest 4 moved the camera to
  45° — reviewing art from an angle no player ever sees, which its own comment
  warns is how art gets approved and then looks wrong in game — and a hardcoded
  half-width silently cropped the last rows, so roughly half the cast was listed
  but unviewable.
- **District character**: smoke plumes ride ON the works stacks (emitted with
  the stack, never placed independently) and drift off the world tick; parks
  grow on OPEN and YARD ground in residential districts only. Both were
  invisible on first write — plumes sized at two screen pixels, lawns laid below
  a yard tile's own relief. **Size decorative geometry against the CAMERA, and
  A/B it by recolouring bright magenta**: in its intended colour a buried or
  microscopic prop renders "wrong but plausibly".
- **Typography ships as tokens** (`typography.display` / `.body` and the menu
  palette), applied to CSS custom properties at boot. No webfont: both are
  stacks of faces already present on the target platforms, so there is no
  network fetch (the client has no CDN access by design) and nothing to license.

## The street opened (CF-2, 2026-12-25) — D75 revises D48, D55 and the lanes of playtest 6

- **Setback.** A wall stands `SETBACK` (0.2 cell) back from a kerb, on road sides
  only. The strip is drawn as frontage in a tone of its own, with doors, shop
  windows, awnings and bins. Its cell is still a building: nobody walks there and
  a tap snaps as before. Everywhere else the drawn footprint is the block tiles.
- **Storeys.** `terrain.facade` holds the proportions: a storey is 0.22 cell, 1.2
  people. Each district names a storey range for its street front and for what
  stands behind it; `heightScale` is gone. No tower faces a road.
- **The facade is a kit**, built as one mesh per district with its UVs written per
  wall: plinth, one window row per storey, a ledge under every third, parapet.
  Windows have one size on every building. Walls hidden by a neighbour are left
  out of the mesh.
- **Streets** have two lanes, avenues four; every junction arm has a crossing;
  pavements are slabs and turn the corner.
- **Doors nobody can use** are dark, shut and without glow. The doors that open
  are the lit premises, now 0.6 of their old size and set back into the building,
  facing their street.
- Window densities were raised when the windows grew, or the city went dark.

## Light and colour (CF-3, 2026-12-25; D75, specs/10 5.1–5.3)

- **An order of brightness**, on screen at night: paving 95, road 65, walls 60,
  roofs 42, people 33. By day the same order, about 1.4 times as bright.
  `test/look_order.test.js` works it out from the tokens for six districts, four
  views and two hours; `dbg_feel.mjs` measures it in the picture (the road reads
  about 75 there, because lamp light and paint lie on it).
- **The lights turn with the camera.** A light is an elevation and an offset from
  the camera's side (`client/js/lighting.js`), not a point on the map. The key
  stands 14 degrees to one side, so two visible walls differ by about a sixth.
  Before, the same wall class read 41, 27, 14 and 31 in the four views.
- **Shades are written before gamma.** `facade.roofShade` 0.45 is the plan's 0.7.
- **A district is three wall colours, two paving colours and an accent**
  (`districtStyles.*.walls`, `.paving`, `.accent`; awnings and door frames wear the
  accent). Walls and paving differ by at least 60 degrees of hue, paving is always
  warmer than the road, and any two districts' walls are at least 0.03 apart in
  Oklab. `blockLo`, `blockHi`, `kerbEdge` and `lampChance` are gone.
- **Signals and decoration keep apart.** Neon, shop signs and roof beacons keep 20
  degrees of hue from every mark that has a hue. Lamps and windows, which are pale,
  keep 0.06 in Oklab. So amber, cyan and red are no longer sign colours. A new mark
  or sign that comes too close fails the test. The title scene is outside this rule:
  its three sign colours are the owner's (SP-1) and nothing in it is a signal.
- **Signs show their hex.** They are unlit, so their colour goes through
  `THREE.Color`; written raw, as tiles are, they came out washed.
- **Ground patches** (`tokens.ground`): soft shade under everybody on foot and
  under cars, light before a door that opens. Lamp light has no rim now.
- **By day** lamp light and lamp heads keep a tenth (`road.dayGlow`), lit windows a
  third (`windows.dayGlow`), eased with the same day/night value as the lights. Signs
  and shop windows stay lit.
- **Smoke never covers the operative**: the cut-away's hole is always open in it,
  whether or not a building hides him.
- **Lamps by rule**: one each 1.4 cells (2.6 since LT-1, "Light and tone"), on alternating sides, one in ten dead.
- **The operative's ring** is a third smaller and stays under his shoulders at
  street zoom. **The cut-away** thins out toward its rim.
- **Marks added with CF-9**: `keyMark` (the arrow keys' mark and Tab's target), blue, at least 25 degrees of hue
  from every other mark, and the one square thing among the rings; drawn over houses like them. Rings of places go
  down to a fifth while he stands in them. Since CF-10 it is of a figure's size, not a cell's (S12).
- **The doorway he uses** (CF-10): a flat frame in the colour of his ring with a pane of `body.indoors` in it, drawn over houses, for
  `walk.doorSeconds`. Not a mark: it is there only while he is in the door, and has no line in the legend.

**The reference set (ruling Q56).** `debugging/look/`, tracked: a street in each of
the six districts by night and by day, the commercial one in all four views, and (from the next pinning on) a corner with two large signs, `large-signs-night`,
drawn on the CPU so that every machine draws the same. `node
debugging/dbg_look_set.mjs` compares and exits 1 when a picture moved by more than
1.5 steps on average; `PIN=1` replaces the set, which is a decision and belongs in
the dev-log. It replaces the look D48 pinned. **The set pinned on 2026-12-26 is the first one the
owner approved (D83)**: the look of the graphics pass, commit `37d643b`, with the day wall colours toned down
and the small repairs named in "Paler walls by day". It was pinned again on 2026-12-27 with the signage (D84), and once more
that day when the loudest corners were trimmed (D85; "How loud one view may be"). `reports/gallery.png` is regenerated by
`npm run gallery` and is not tracked.

## A weapon in the hand (WH-1 client, 2026-12-25)

The operative and a rival have a second right arm, raised, with the item in it
(`armRaised`, `setHeld`), hidden until the view says `drawn`. The items are drawn
about twice life size and pale; at true size they are two pixels. New marks:
`protected`, `aimClear`, `aimBlocked`. `tokens.shot` holds the colours and times of a
shot. A patrol that has been put out, and a rival who is down, lie on the ground.

## The street close to, the air, and even movement (LS-1, 2026-12-26; specs/10 CF-4, most of CF-6, CF-7, CF-8)

**Approved by the owner (D83), with the day wall colours toned down (below).** Every number and colour named here is in
`style_tokens.json`: `look`, `dressing`, `traffic`, `effects`, `lightingDusk`, `walk`, `camera.follow`.

| File | What |
|---|---|
| `smooth.js` | Movement between two views; the camera's glide |
| `cityscape.js` | The standing city as one thing, for the diorama and the title alike. It is never handed a view |
| `bake.js` | What stands still, poured into one mesh per surface and 24-cell chunk |
| `citylook.js` | Grain, courses, grime, water, glass and haze, in the shaders of surfaces that were there |
| `signs.js`, `signage.js`, `loudness.js`, `dressing.js` | Signs in invented glyphs, where they hang (last section), how many one view may hold; roofs, fronts, kerbs, cables, parked cars |
| `glow.js` | Halo, colour on wall and paving, reflection; moving sprites. No real light, no blur pass |
| `traffic.js`, `trafficview.js` | Where every car and train is; how they are drawn |
| `atmosphere.js`, `effects.js`, `figure.js` | Hour, rain, steam, litter; sparks, arcs, dropship, way out; how bodies move |
| `quality.js` | How much is drawn |

- **A patrol shows where it looks (era 16)**: its ring has a point, part of the ring's own mesh (a mesh more broke the limit of 120 draw calls).
  Ring and point have a dark edge (CF-13, corner colours in the same mesh): the grey of a calm one was hardly there on pale paving. The colour is the same as before.
- **Movement.** Everybody is drawn 1.25 ticks behind the newest view, on the line between two places the
  server sent, never ahead of it. The camera follows the operative as DRAWN. It looks 0.4 cell ahead of him.
- **Traffic is scenery** and a function of tiles, seed and tick. Lanes form closed rounds that share no lane; every
  junction arm has its own green; cars of a round are whole signal cycles apart. So two never meet, and no car
  looks at another. A car climbs over a person only if this frame has drawn him.
- **Fog.** Doors open for the player's own people only. Arcs, umbrellas and the light of a capture belong to
  somebody drawn. Lamps in a compound neither move nor point: a sweeping beam would read as something that sees,
  so the searchlights that were asked for are fixed lamps.
- **What stands about** is on the frontage or the kerb line, outside the 0.2 ring; overhead things begin half a cell
  up. Smoke, signs, cars and furniture open round the operative at all times, a lamp post only as wide as he is.
- **Weather** (Q74): a shower of 4 minutes in every 20, from tick and seed. No rule reads it. A setting in City Info,
  off on phones.
- **Hour.** Dusk takes the last 9% of the day, so the street is dark when the engine's night begins.
- **Quality rule.** Phones (coarse pointer) begin at medium, others at high. Every 2 s the 75th percentile of the
  frame time is judged: over 24 ms twice running is a step down, under 18.5 ms six times a step up. A level left
  twice for being slow is not tried again. Low: fewer pixels and drops; no halo, reflection, steam or litter.
- **Colours of vertices are four bytes.** Three to a corner cost 38 ms a frame where four cost 3 (guarded).
- **Passers-by are drawn all at once** (`crowd.js`, CF-14): one draw call for each part (legs, two arms, three hems, three
  trunks, three heads, umbrellas, shade), fourteen at most (twelve before FD-3), whatever their number. Operatives and patrols stay figures of
  their own. The scene poses one puppet per shape by the same lines as every other figure and writes down where its joints
  are, so the walk cannot drift from CE-1's. Whoever is out of the picture is not sent, but walks on.
- **Twenty looks** (twelve before FD-3): five shapes in the four coats of `body.streetwear`, from the id alone (`lookOf`), so the same person
  is the same in every browser. Trunk and sleeves have the coat's colour (Q184), hem and legs are grey. No long coat, no cap in a colour of its own, no colour near a mark or an operative's coat
  (`test/crowd.test.js`).
- **Not built:** more people than today (CE-2, the engine's half), a drone, shutters, going inside seen as one movement.

## Paler walls by day, and light that goes with its sign (LS-1a, 2026-12-26; D83)

- **`districtStyles.*.dayChroma`** is the share of their colour walls, roofs and roof rims keep on a full day, at
  the same brightness: residential 0.65, commercial 0.62, port 0.6, research 0.76, industrial 0.88, government 1. It is worked
  out in the shader (`cityByDay`), so night and dusk have the colours as written, rain at night too. One number for each district and
  not one for all: brown industry and grey government have little to give and run together first.
- **Bounds** (`test/look_order.test.js`): no wall above 0.048 chroma (Oklab) by day, none but government's below 0.025,
  any two districts still 0.03 apart in all four views. `ONLY=colour node debugging/dbg_feel.mjs` measures the same in the picture.
- **To move it**: change the numbers, run the tests and that probe, look, then `PIN=1 node debugging/dbg_look_set.mjs`.
- **A light is opened with what shines.** Halo, wall, paving and reflection of a sign fade by the hole the sign itself
  is in, a lamp's by the hole of its post (`cutLeft` in `cutaway.js`).
- **The tent on open ground** is 0.6 of its old size, two people high, and opens in front of the operative
  (`opens` in the manifest). Signs in commercial streets are larger (`signCell`) and more. Arcs and smoke are stronger.

## Sound (CF-5, 2026-12-27; D75/Q74, D84)

- **Made in code** (D46). Some hundred and thirty recipes in the `sound` section of the style tokens: waves, noise, filters, envelopes.
  No file, nothing recorded, nothing after an existing game. Modules, all `client/js/`: `sound.js` (put together, the only
  one `main.js` knows), `soundcues.js` (what happened), `soundbed.js` (what is always there), `soundspace.js` (side and
  distance), `soundengine.js` (context, buses, limiter, voices), `soundsynth.js` (a recipe as a graph), `soundsettings.js`, `soundpanel.js`.
- **Nothing unseen is heard. This outranks the rest.** A cue belongs to somebody the view holds or to an event that
  concerns this Firm; one with a place is played where the scene draws him, and not at all if it does not. What
  a rival does is read from two views he is in both of, so coming into sight has no sound. A shooter who is not in the
  view is not heard, only the hit on your own man. Beds are made of scenery, of people in the view and of alarms it shows. A rival going
  through a door is silent: the view does not say it.
- **Nor who is a person** (D68). No cue asks which Firm a rival is; his steps are as loud as a passer-by's, because his stance is not in the view.
- **Not before a click.** The context is made in the player's own click or key and only with sound on; until then every
  request is dropped. **A first visit has sound on** (D85/Q136); nothing is stored until he changes it, and a stored "off" stays off.
  The splash says that it is on and where it is turned off (`#sound-note`), with `M` behind it where there is a keyboard. The city
  comes up over 1.2 s (`fadeIn`) when it starts and when it comes back, on a gain of its own: his own steps and the menus do not wait.
  A hidden tab, and sound switched off, suspend it. When it breaks it says so once on the page and stays silent.
- **Voices.** 16 for what happens, 14 for what lasts. A full house gives up the lowest priority, then the quietest; the same sound
  twice in one step counts once. Four gains (all, city, people and weapons, menus and signals), a limiter, and a curve that cannot give more than 0.96.
- **The ear is the middle of the picture**: the left of the screen is the left ear in all four views; zooming out takes it up and away.
- **Steps** follow the phase of the drawn legs, on road, stone, open ground or a compound's floor (by what the picture shows there: `steps.floors`), with water on them when the street is wet. Loudness by
  stance stands in the order of `noiseRadius`: he hears how loud he is to a guard.
- **The bed**: one for each of the six districts, by day and by night; wind; rain when it rains and is shown; murmur by the number of
  passers-by in the view; the three nearest cars; the train from 8 cells; the two nearest signs; steam while a vent breathes.
  Small far noises run on the world's tick, so everybody hears the same city. None of them may resemble an alarm.
- **Settings**: on, four levels, quiet city (30% of the city, everything else as it was), slow music (off). Kept in `sm_sound` in the browser.
  `prefers-reduced-motion` does not touch sound.
- **Measured without ears**: `debugging/dbg_sound.mjs` draws every sound to a WAV file and fails on silence, clipping, DC, a hard start or
  harshness; `debugging/dbg_sound_live.mjs` runs the real page. Neither says whether it sounds good. `debugging/dbg_listen.mjs` makes files of the compounds for somebody who can say it.
- **Sounds that have no picture of their own yet**: goods that fall (`carryDropped`), and a finished pass of a surveillance (only a line in the log).

### Compounds (IN-7, 2027-01-02; specs/13)

- **One long loop for each of the seventeen places** (`room.<place>`): the noise in it is 11 s long and runs into its own beginning, every noise of one hum at a speed of its own, so they never begin again together. Nothing in it swings
  faster than once in three seconds, or it would be a beat. **The one exception is the open club**, whose loop is music.
- **Drips, relays, a fridge that shudders are not in the loop** but small noises (`in.*`, `bed.rooms.places`): each kind has a stretch of the world's clock to itself and falls somewhere in it, by the seed of the world and the site.
  So they are uneven, everybody in the house hears the same ones, and there is never more than one of a kind in a stretch.
- **Each comes from a thing that stands there** (`at`: names of furniture, out of the same `interiorPlan` that the scene draws), from its side and its distance; where the plan has none of them it is not heard. A noise far off keeps a third (`least`): a house echoes.
- **Nothing in it is of people.** Guards and guests are in the view and the bed does not ask about them: not how many, not where, not whether one runs. So there are no voices and no cutlery in an open restaurant, only machines.
  `sound_fog.test.js` compares every call with eight guests and with none, with guards out of earshot and without, with a person's man and an AI's.
- **Open and shut** differ in the six places with hours, by `open` of the site, as in the picture; on the hour the one fades into the other. No other place looks at it. The metro never shuts (S17), so its shut hum is made and not heard.
- **The city stays on behind the walls**: everything of it goes through one filter and one gain in the mixer (`walls`: 260 Hz, a quarter). In the street they are open. What is left indoors is the hum of the district, rain, a train and the far noises, heard from
  the door of the site; cars, signs, steam, wind and the murmur of passers-by are too small for a wall. Going in and out moves the filter and fades the loops, so nothing starts or stops with a jump.
- **Warnings do not pass the filter.** The compound's alarm is as loud as before. A siren of another site and the beacon of his own ship, where the view has them, go on at half of what they would be at the door; for a house whose own alarm sounds there is one siren, not two.
- **Loudness**, as the ear weighs it: the hums lie within 4 dB of each other, some 15 dB under a commercial street by night, at least 3 dB under his softest step at MOVE and 9 dB under the quietest warning. `dbg_sound.mjs` fails when one leaves that.
- **Steps** indoors rang like a steel plate on every floor. They follow the floor now: carpet, boards (a step of its own), stone, and plates where there are plates. How loud a step is still says his stance alone.

## Signage (2026-12-27; D84/Q135, specs/10 5.3, 5.4)

The camera looks down, so most of a picture is roofs: what is to be seen from all four views stands on them. `signage.js` says
where, from the static city alone; `dressing.js` draws it; shares, hues and sizes are in `dressing.signage`.

| District | What it writes with |
|---|---|
| Commercial | Towers of writing on four sides, lines of writing and picture boards on two, tubes round a roof or along the ledge over the third storey, and a corner house's sign in both streets |
| Research | Thin tubes, no writing on roofs; fewer signs on walls |
| Residential | A small sign beside a front door, a second hue |
| Industry, port | A painted picture and glyph on the roof, a tube over the gate (lime, blue), now and then one lit sign |
| Government | Two pale lights beside the door |

- **Nothing on a roof hides a street.** `hidesStreet`: a sign may cover only ground its own house covers already, in each of the four
  views, or it is made shorter or left out. No two stand on neighbouring cells, and none on a cell beside another district.
- **A house is of a piece**: tubes go by the lot (`lot` on a building's box), in one colour. No house of more than six cells is outlined.
- **Light**: a roof sign lights its own roof up to the edge (`pool` in `glow.js`), a tube the wall under it and the roof behind it. Tubes
  have no reflection: a straight line of light on a road read as paint.
- **Motion**: light that walks along the writing (4 s, never below 0.55), pictures, a failing tube (to half). All of it stands
  still under `prefers-reduced-motion` and below the highest level of quality. One step down also takes the light of roofs and tubes, before
  halos, drops or steam; the signs themselves stay.
- **Dim by day**: `look.signs.day` 0.34 (it was 0.62). Paint is not dimmed.
- **Strong colour is measured** by `INSIDE=8 ONLY=colour node debugging/dbg_feel.mjs`, well inside each district, by whose it is and what it is.
  At night, before the limit below: commercial 1.31–1.61% (0.66–0.75 before the signage), research 0.41–0.46, port 0.17–0.29, industry 0.11–0.12, residential 0.04–0.08, government 0.02.
  At kerb-side places anywhere: commercial 0.98–1.44% (0.57–0.76). These are means.
- **A street on a border shows two districts.** Research read 0.56% because its four places in that city face commercial blocks; its own signs are 0.03–0.05 of it.
- **All signs are one mesh** (`SIGN_CHUNK`), where they were one for each 24 cells: a tall phone takes none to four draw calls fewer than before.

### Large signs, small lights (NV-4, 2026-12-30; specs/11, D97)

- **Large signs** (`grand.js`, `dressing.grand`): one to a block at most, flat on a wall that looks on a street, over one cell or two of one house, with
  a picture of the district and **the name of a Firm** of `data/firms.json` (Q190). Which name is chance: it says nothing about who plays or where an HQ is. The
  letters are strokes on a grid of 3 x 5 in the signs' own sheet (512 x 1024 now). Nothing else hangs on that wall. Houses with balconies have none,
  so residential districts have none. In industry and port, where houses are low, a board begins at 0.28 and not over a door. **The ground is dark**: what
  shines is picture, name and frame. **One in three stands**, two storeys high or more, with the picture above and the name below. (On a narrower board the name would run down; no wall has one now.) In
  commercial districts they are blue-violet, magenta and now and then green, and no two neighbours are alike. A name that would be too small on a board
  goes to another one (`letterLeast`).
- **A sign does not drown its own writing**: `dressing.self` is how much of its halo and of its light on the wall it has; what it throws into the wet street is whole.
- **A board that is too loud goes** (`loudness.js`), and the wall gets back what it would have had. `grand.keep`: others go first.
- **Strips** over some front doors, **studs** at both ends of a crossing's stripes (out by day): one pale cold colour. Flat, a few hundredths of a cell.
- **A picture in the air** over a stall, none within 7 cells of the next: one line of three is drawn, so it needs no transparent pass; now and then a band
  slips aside, not under reduced motion. Not where it would hide the street behind a low house (`hidesStreet`).
- **Roofs of works and port**: pipes from cell to cell of a house, and a second thing beside the first (`runs`, `more`).
- **Compounds**: what is lit there belongs to the place it is ("Compounds are places", below). It stands still and points nowhere.
- All in the one mesh of the signs: no draw call more in the street, one in a compound.

### Moments (NV-5, 2026-12-30; specs/11)

- **The dropship's light is cold**: pale in the middle and coloured outside, with an edge, and weak enough that the street shows through it. Its engines stand in a wet street. It
  sweeps paper off a dry street and spray off a wet one, so by night, when the ground is damp, always spray.
- **A shot** is a white line in the colour of the warm lamps (`look.lamps.warm.glow`), which no mark has. The flash stands in a wet street too, as every lamp does. It
  still begins at the weapon, and nothing near whoever fired is strong enough to hide him.
- **Where it lands**: sparks, a puff, and a small dark mark that is gone after 4 seconds (`bursts.mark`), under reduced motion too, because it does not move.
  One that stayed would tell others of a fight they did not see.
- `streetNow` in `scene.js` is the one source of how wet the street is. What moves and stands in it goes through `inStreet` (`effects.js`) into the city's own batch of light, broken
  up like every other reflection.

### How loud one view may be (2026-12-27; D85/Q142; limits of D97 since NV-4)

**Signs may average 2.5% in a commercial district and hold 5% of one view (D97).** The weights were fitted again in the light of NV-3, to 1100 views in which
`WEIGH=220 node debugging/dbg_feel.mjs` counted the strong colour of signs alone: the estimate is 0.16 off on average and at most 0.9 low, where it was 0.5 high before. So `most` is
4.2 and `quiet` 1.8. Magenta counts whole, green three quarters, pale yellow nothing; a large sign, dark but for its writing, 0.28 of its area. Every large sign stays now in 4711 and 1000.
Counted at night, 8 places well inside the commercial district, four views, seeds 1000 / 4711 / 90210: signs 1.38, 1.15 and 1.51%, light and its reflections 1.22, 1.23 and 1.18% (at most 5).
Signs alone in the 120 views the estimate calls loudest in each of these and 3192: at most 4.2%. **When the light changes, count and fit again.**
What follows is how it works, with the numbers of 2026-12-27.

**Until D97: the plan's 1–1.5% is the average of a district; a single view stops at about 3%.** `loudness.js` weighs all signs of the city in every
picture an operative can stand in: each place on a street and its kerbs, all four views, 3.5 cells across. It estimates from the area
a sign shows, whether a building stands before it, and a weight for its kind and colour, fitted to pictures the probe counted.

- **Too loud**: where a view holds more than `loudness.most` (2.3 by estimate), a whole piece goes: a roof sign, all tubes of one house, a
  house's sign in both its streets. It is the piece whose loss costs quiet views least.
- **Too quiet**: houses with nothing on them may get a tower, a line of writing or a tube along the ledge, where the pictures that
  show it hold under 1.4 on average and none goes over the limit. Not within four cells of another district.
- The estimate runs low by up to 0.9, blue tubes most, hence 2.3 for 3. It knows signs only: **a mark comes on top**. A security beam across
  the street makes 3.7% of one view, and stays, because it has to be seen.

At night, 8 places well inside each district, four views, seeds 1000 / 4711 / 90210:

| Commercial | Before | After |
|---|---|---|
| Average | 1.43, 1.31, 1.61% | 1.23, 1.18, 1.35% |
| Loudest view | 3.9, 2.8, 4.3% | 2.7, 2.7, 2.4% |
| Views over 2% | 8, 6, 9 of 32 | 2, 2, 4 of 32 |
| Views over 3% | 3, 0, 3 | 0, 0, 0 |
| The 24 quietest of all 96 | 0.53% | 0.70% |

The other districts did not move by more than 0.01. At kerb-side places anywhere commercial is 1.18, 0.94, 1.10% (1.17, 0.98, 1.44 before).
`LOUDEST=20 node debugging/dbg_feel.mjs` counts the views the estimate calls loudest, anywhere in a city.

**Tubes keep a width on the screen.** 0.014 cell is one pixel on a phone, and a line of one pixel breaks into beads that crawl
while the camera walks. The shader draws a tube at least 2.4 dots of the canvas thick, up to twice its width (`look.signs.thinnest`).
`node debugging/dbg_tubes.mjs` measures it: on a 390x844 screen the light at a point changed by up to 35% from one frame to the next
(95th percentile), now 15%, the same as a 640x360 window.

## The curve, wet ground and the glow (NV-1 to NV-3, 2026-12-30; D97, specs/11)

**The curve** (`grade.js`, `tokens.look.grade`). Light may be brighter than white; one function brings it back with a soft shoulder, makes
the darks deeper and tints shadows and lights by district and hour. It runs inside three.js' own materials (`CustomToneMapping`), so it costs no
pass. It works on the strongest channel and takes the others along: red, orange and amber are three marks, and none may turn. A full day has
the curve and no tint. Our additive shaders are left out of it: they are light laid on top.

- **The night is darker than CF-3 made it**: paving 87, road 53, walls 53, roofs 35, people 27 (they were 95, 65, 60, 42, 33). The order and the
  40 steps between a person and the paving hold. `feel_lib.mjs` has the curve in its arithmetic (`grade`).
- **Marks win.** Every ring on the ground has a dark edge (`RING_EDGE`, `RING_DARK`), is drawn in its own colour at every hour, and after all light that
  lies on the ground; aim lines have an edge too. `test/marks_win.test.js` holds each mark against every district's ground, dry and wet,
  in and out of a lamp's pool; `debugging/dbg_marks.mjs` measures the same in the picture.
- **Lamps light the ground, they do not lie on it.** `lampMap` (`citylook.js`) is a map of all lamps' light, gold under the lamp and orange at the rim
  (`look.lamps`), and the shaders of ground, walls and things multiply their own colour by it. Lamps that blink are in a second map. No lamp has a pool of
  its own any more. A wall is lit at its foot only. A little light lies before every lit window near the ground (`litWindows` in
  `cityscape.js` reads them off the walls as built). Lamps and damp of a compound are those of its place (`KITS` in `interior.js`).
- **Some rooms are far brighter than others** (`windowLife.bright`, `brighter`), and a little of them lies on the wall round them.

**Wet ground.** Every night is damp (`wet.night`), every dry day dry; puddles, with a dark shore, come with rain only. What shines stands in the
ground (`RAGGED` in `glow.js`): a bright core and a wide skirt, drawn out toward the camera, broken by the grain of the stone, brighter in hollows, dark along
joints. The grain is fixed to the ground: `debugging/dbg_crawl.mjs` measures that it stays there. Lamps, signs, the very windows that are
lit (dark while nobody is at home, as on the wall: `roomLight`) and the lamps of cars; parked cars are dark. Water runs down walls in rain, not under reduced motion.

**The glow** (`glowpass.js`), on the highest level only: the picture is drawn into a target with room above white, what is above white is spread at half and a quarter of the
size, and the curve runs once at the end. The target holds the screen's own numbers without a top, because that is what every soft light here is blended in;
three.js does that only for a target it takes for a headset's. Lower levels have the same curve in the materials, halos a quarter wider (`glow.wider`), and
fewer looks into textures on wet ground (`setRich`), so that they cost no more than before.

**Probes.** `dbg_six_views.mjs`: the six places of the painting, and one each in port and research, with their numbers. `dbg_marks.mjs`, `dbg_crawl.mjs`, and
`dbg_glow_times.mjs`, which draws two clients in turns.

## Mist, green things and shade (NV-6, 2026-12-30; specs/11)

- **Low mist** lies in parks, in the port and, of all compounds, in a cold store alone, once it is built (`look.mist`, `mistMap` in `citylook.js`): slow banks, thicker at night and in rain, without an edge
  anywhere, still under reduced motion. **It lies on the ground and under everybody**: it is in the shaders of the ground, of the feet of walls and of parks, never in
  a figure's. So it hides nobody, and since it is paler than any coat, a man in it stands out at least as well. It is
  never paler than dry paving, on which every mark has to stand out anyway: a mark on a dark road loses in it what it would lose on the pavement beside it. No draw call; the lowest level of
  quality goes without it. `test/mist.test.js` holds
  people and marks in it; `dbg_marks.mjs` measures them in the thickest bank of a port street.
- **Shrubs and hedges** in parks (`terrain.districtStyles.residential.park`): below a man's middle, at the edge of their cell, in pieces with a way through, and never
  between two cells of a park. Nothing in the engine knows them, so nothing about them may look like cover. Baked with the park.
- **Leaves sway** (`SWAY`, `look.mist.sway`): corners that carry -1 in the attribute `pale`. A few pixels; the city's clock, still under reduced motion.
- **Shade under what stands about**, bins, barrels, stalls, benches, trees on pavements, is part of the one mesh that darkens the feet of walls (`buildFoot`, `STANDS`).

## The built shape of houses (BD-1, BD-2, 2026-12-30; specs/12)

`relief.js`, values in `terrain.relief`; `test/relief.test.js` holds the rules in four cities.

- **It is part of the house's own mesh**, behind its other triangles. So it costs no draw call, it opens round the operative with its house, and the
  lowest level of quality leaves it out by drawing fewer triangles (`showRelief`); there roofs and walls are flat as before, and only the plinths under things on roofs are drawn. It is added after `dressing.js` has said what
  hangs on the walls and stands on the roofs, because it gives way to both.
- **Roofs.** A house (a `lot`) is of one kind, by the shares of its district: `ridges` along the whole house, `teeth` with a steep side of glass, `plates`, `broad` (a wide sloping
  border) or `frame` (a second, lower frame round a sunk middle). Pitch, height, plates and seams are the house's own. Every edge has a sloping band inside its rim. On works these are hard square plates; elsewhere they are quieter, larger or laid long, and here and there one plain sheet (`covers`), so that roofs do not draw the eye from the street. Joints and seams are drawn in
  the shader (`DECK`, attribute `deck`), the rest is geometry.
- **Nothing in the relief is higher than its distance from the edge**, so at 45 degrees it hides its own roof and no street. The eaves end so that one sees the kerb behind a house where
  one saw it before.
- **What stands on a roof** stands clear of the band (`SPANS` in `dressing.js` says how much room each thing takes). On ridges it has a plinth, and is as much further in as it is lifted. Signs, tanks, towers and flags want
  a flat cell (`pads`). A thing for which a roof has no room is left out. The light of a roof sign lies on top of the relief.
- **Walls.** Eaves with shade under them, a ledge over the ground floor, courses and piers by district (`relief.walls`; government has both at every storey and window), and houses in two tones
  (`facade.tones`). At most 0.03 cell before the wall, over the strip nobody walks on. **Piers stand on the masonry between two windows** (`baysOn`), and `hungOn` keeps the room of
  doors, shop windows, signs, tubes, balconies, pipes, boxes and fire escapes free: **a new thing on a wall goes in there.**
- **By day a roof is on average no brighter than a flat one was**, and always darker than its walls. At night its upper edges have a little light of their own (`look.edges`); above 0.15 they shine like lamps.
- **The ground beside a street stays under the paving** (`KERB_GROUND`): beside a yard it used to come through as a wedge.
- Mended with it: pipes on roofs that hung beside their house, and boxes on walls that hung past its corner.

## Paint and iron in the street (BD-4, 2026-12-30; specs/12)

`roadwork.js`, values in `terrain.roadwork`, tests in `test/roadwork.test.js`. A dark kerb stone with pale dashes along every pavement; a line before each crossing on the side of whoever drives toward it; slanted
bars there in works and port; a square grating in the middle of each junction; and joints in the asphalt, drawn by the shader of the ground.

- **Nothing in it is round and nothing is amber**: our marks are rings, and amber is NOTICED. Every ring is held against each of its colours.
- **It lies 0.003 over its ground** and not at the height of the older lines, so it covers nobody's feet. Poured into the mesh of the paint: no draw call.

## Large things, lamps on walls, rails (BD-5, 2026-12-30; specs/12)

`landmarks.js` says what stands where, `dressing.js` draws it; values in `dressing.landmarks`, `displays`, `hoods`, `rails`; `test/landmarks.test.js`.

- **On roofs**: groups of tanks on works and port, small lit rooms of glass on shops, offices and research, and one large dish or dome to a block of research. Each has a flat cell to itself, clear of the band, and only where it hides no street (`hidesStreet`).
- **On walls**: lit shop windows without a sign, and pairs of hooded lamps on the masonry. They go where nothing hangs, after `loudness.js` has weighed the signs, so they change no sign. The windows and the rooms of glass are pale, for an orange square would pass for NOTICED; the lamps have the colour of street lamps. Their light counts toward D97's limit for light, and goes first on a slow machine.
- **Rails** on the crest of some roofs, no higher than they are in from the edge, and along quays, in the water's own cell. **None on ground**: a rail says there is no way, and there is one. Fences are for CE-3.
- **The rail over the avenue** has two girders with ties, no wider than its train, and lattice posts of 0.08 cell on the kerb line.

## Repairs after the second page audit (2026-12-30)

- **No two things on a roof touch** (`roofroom.js`, `test/roofs_apart.test.js`): tanks, masts, gardens, towers, signs, landmarks, rails, pipes and small things ask for their ground before they are placed. What cannot move comes first. A small thing goes to the
  nearest free place on its cell, and is left out only where there is none; a piece of rail ends before a tank or a sign. In a garden a thing stands on the grass. A tank and a garden never share a cell, and a mast stands on the tower of its roof, not in it. A new kind of thing needs its size in `SPANS`.
- **Posts of a rail go down to the roof** (`foot`), through the band where it is drawn: the lowest quality leaves the band out.
- **Headlights lie on the lines of the road** (`paintTopAt`), which stand up to 0.037 cell over the road between them.
- **The mist of a compound has no colour of its own** (`look.mist.indoorsLift`): the scene lights the floor by the hour, and the mist is that light a little stronger.
- **Every hem has a lining**, so that nobody who lies shows a hole.

## Compounds and yards (BD-3, 2026-12-30; specs/12, Q195)

- **Compounds** (`houseShape` in `interior.js`, `areaPalette.shape`, `test/areashape.test.js`): plates, trays, ducts and hatches on the tops of walls, piers, a ledge, posts at doors, and paint: a line round each island of cover, a lane from the gate. Nothing on a wall is higher than its distance from
  the edge. The crates, the painted numbers, the lit panel and the long things on the outer walls went with IN-2: what the place is says more.
- **Yards** (`yards.js`, `dressing.yards`, `test/yards.test.js`) hold tanks, pipes, steel boxes, frames and reels up to 0.3 cell, higher than the knee (Q195), **because the engine gives a yard strong cover and slow ground, and on no other ground**. They stand in the corners of a cell and along walls, 0.24 from every line people walk along, so
  at 45 degrees they hide nobody who walks there. They open round the operative like everything that stands about. Loose crates give way to them (`looseIn`).

## Nothing of our own hides a figure (FD-1, 2026-12-30; specs/12)

Page only. No draw call and no triangle more.

- **A figure stands before the rings round people.** Every figure that has a ring leaves a mark in the picture's stencil where he is seen (his body, or his
  outline behind a house), and rings keep off it. So the picture, the glow pass and the pixel look are asked for a stencil. Rings are still
  drawn last and ignore depth: a wall hides none. **Passers-by leave no mark**, or a crowd would hide a patrol's ring.
- **The point of a patrol's ring** lies at the ring, unless he would stand on it: looking up the picture it moves out past his cap (`pointFoot`).
  It is never behind him, in any direction, view or zoom. Ring and point are one mesh, one shape for each step of the way.
- **A hit shows the man.** The ball of light is smaller than his trunk and stands for 0.15 s (`shot.ball`, `shot.ballMs`); its dust and its flash are behind him as the camera
  sees it (a sprite leans toward the camera at its foot, so one at his place washed out his legs). He is thrown
  away from the shooter, from whichever side, arms up and head back, for 0.45 s (`flinchMs`, before 0.3), by at most 0.02 cell (`shot.step`). It is
  drawing alone: his ring stays where the engine has him. Under reduced motion there is none of it, and the ball stands for 0.5 s as before.
- **Whoever lies has ring, shade and arcs round the middle of him**, not round his boots.
- **No feet in the road paint.** Stripes and kerbs are drawn up to 0.046 cell above the road. Whoever has a road close before him, as the camera looks,
  stands as high as its paint (`onStreet`). So he goes level over a crossing as well.
- Guarded by `test/figures.test.js`.

## Drawn cloth (FD-2, 2026-12-30; specs/12)

Page only. Operatives, rivals, patrols, guards in compounds and passers-by. No draw call more.

- **Cloth is painted on the corners of its parts** (`folded`, `body.folds`): the sides of a coat, a sleeve, a leg by turns deep and high, lighter above than at
  the foot, darker behind. No texture. `look_order` holds the palest fold under the paving and the deepest above the rim at night: the coat is never black.
- **Everybody has a dark rim** (`rimmed`, `body.rim`): each large part once more, a little larger and inside out, poured into the mesh of its joint. About a pixel at
  street zoom, thinner on head, arms, legs and boots, and gone by itself on a phone. No pass, no call, about 240 triangles.
- **The outline behind walls is made of the rims alone** (`joint.userData.outline`), so a figure of 972 triangles draws an outline of 450. In a view
  he costs as many triangles as before.
- **Before and behind differ.** Operative and rival: open collar and a pale edge down the front, a seam and the slit of the coat behind; pale hem. Patrol and guard: a broad bar
  of their state on the back. Passers-by: a jacket open on a pale shirt.
- **The band of a state is never shaded**, or it would say it in two colours. A passer-by's jacket and sleeves are, and come to his coat's colour on average.
- `triBudget.figure` is 1,000 (before 700): operative and rival 972, patrol and guard 816, passers-by 692 to 728 (with FD-3). A passer-by is not the 150 of `specs/10`,
  7.3: forty of them are about a tenth of a view's triangles. That waits for a measurement that asks for it (14, 3d).
- Guarded by `test/cloth.test.js`, `crowd.test.js`, `look_order.test.js`.

## An outline for each kind (FD-3, 2026-12-30; specs/12)

Page only. Two draw calls more for the whole crowd, none for anybody else.

- **Each kind has a build of its own** (`BUILD` in `asset_factory.js`): how far apart legs and arms are, how thick, and the trunk at chest, waist and hips.
- **Operative and rival**: the coat ends at the calf, narrow at the waist, wide at the hem. Nobody else has a hem so low.
- **Patrol and guard**: broad, legs apart, heavy boots, pouches round the belt, pieces on the shoulders in the colour of the state, a wider cap.
- **Passers-by**: slighter, of seven heights from 0.9 to 1.0 of everybody else's (`body.heights`), with two more cuts: a skirt to the knee, a coat that stands off. A shorter man
  takes shorter steps and more of them, so no foot slides; his umbrella is as much smaller.
- By outline alone, as the player sees it, a patrol differs from any passer-by by at least a quarter (`test/shapes.test.js`; before, an eighth).

## What somebody is at is seen (FD-4, 2026-12-30; specs/12)

Page only, `figure.js` and `drawPerson`. Nothing here is told to the page that it was not told before.

- **Hands at work** (on a man who lies there, `hands` and `atHands`): down on one knee, both hands before him. Your own looks at the man he works on. Before, he stood
  about as if he sneaked. Legs have no knee: the one in front is drawn shorter by as much as he is lower.
- **Three ways to lie**, by his number (`wayToLie`): on his back, on his side, on his front. For operatives, rivals, patrols and guards. Ring and shade go with the middle of him.
- **A crawl** (S04: whoever is down crawls away): he turns over onto his front and round to where he is going (`walk.turnOver`), and goes head first, one arm ahead
  and the other drawn in, by turns with the way he makes. He stays on his front when he stops. Before, he slid feet first on his back.
- **A case in his left hand** while he carries goods by hand (`carryKind` 1, 2, 7; a man who was freed walks). One draw call while he has it. On others it is shown in
  a compound, where the view says so. **On the street it is not, because the page is not told** (D18), and must not be.
- Under reduced motion he lies, kneels and turns over at once and his arms keep still.
- Guarded by `test/poses.test.js`.

### Reduced motion, and the pixel look (page audit, 2026-12-30)

- **Under reduced motion what moves by itself stands still or is left out**: a faulty lamp is lit and stays lit, with its halo, its light on the street and its reflection (`withoutFaults`);
  streaks of rain, drops and rings in puddles are not drawn, and the ground is as wet as before; litter, steam, mist, leaves and signs stand.
- **People and cars go on moving.** They are the world, not its decoration: where they are is what he plays by. The title screen is one still picture.
- It is asked once, when the scene is made (`lessMotion` in `motion.js`). Who changes it in his system loads the page again.
- **A pass that runs the curve itself keeps the renderer's own out** (`toneMapped: false` in `pixelpass.js`, `NoToneMapping` while `glowpass.js` draws). Else three.js puts a second one into the program, the card refuses it, and the picture is one
  colour. That is said on the console and nowhere else, so an error on the console turns every gate red (S14), and `npm run smoke` counts the colours at every level and in the pixel look.

## Compounds are places (IN-1 to IN-3, 2026-12-31; specs/13, D101)

Page only. The engine knows wall, door, floor and cover, as before.

**Which place it is** (`placesOf` in `engine/places.js`, which the page calls `kitsOf`; the engine chooses the floor plan by it, S17): by the type of the site and the trait of its district, the table of specs/13. Where the table names two, the site's own number says which; whoever is like an older
neighbour (nearer than 16 cells along the streets) takes his other one if that is like fewer. A site that comes up later changes nobody (D107). Every seat is sent all sites and all traits, so everybody sees the same place, and the same one again
at a later visit. All seventeen that the table names are built (`KITS`): office, restaurant, club, warehouse, shop, laboratory, metro station, power station, bank, archive, department store, clinic, studio, server hall, control room, depot, cold store.

**What keeps seventeen apart.** The danger is sameness, so a new place is held against the one it could be taken for:

| Place | Beside | Floor, light | Large |
|---|---|---|---|
| Bank | office | marble in chequer, warm | counters behind a grille; a round strong-room door |
| Archive | office | olive lino, few lamps | a wall of card drawers; a cage |
| Department store | shop | pale stone, display lamps | an escalator that stands still; a goods lift |
| Clinic | laboratory | green lino, soft greenish white | beds behind curtains; the records |
| Server hall | laboratory, control room | raised floor, blue from below | racks; a cage round the core |
| Control room | power station | blue-green carpet, mint and blue, no amber | a wall of maps; a box of glass |
| Studio | club | black boards with tape, one white spot | a painted city; the tapes |
| Depot | warehouse, metro | brown oily concrete, work lamps | a tram over its pit; the dispatcher |
| Cold store | warehouse | wet blue concrete, mist | sides on rails; a cell of ice |

The test measures it for each of these pairs: hall floors at least 0.05 apart in Oklab, the light on the floor at least 0.035, no island, small thing, floor painting, large thing or reason for an objective in both, and at most a tenth of the
wall niches of a kind the other has too.

**Mist** lies in the cold store alone (`mist: true` in its kit): on the floor and at the feet of the walls, still. It is as thick as the marks allow: `look.mist.indoors` 0.31, which with a cell's neighbours is 0.45, on a floor dark enough that mist
over it is no brighter than a dry pavement.

**The rules** (`test/interiors.test.js`; each holds for every place on every plan):

| On | Stands |
|---|---|
| Cover | Furniture in the corners of the cell, up to 0.3 high. The cross through the middle, where people walk and stand, is free by 0.2 to each side. So nobody stands in a thing, and from no side is more than half of a man behind one |
| Floor | Paint. What has a height lies where four cells meet, 0.6 by 0.6, and is under the knee (0.055): it is no cover and does not look like any |
| The strip beside a wall | 0.28 deep: what belongs to the wall. A thing may be tall here, for nobody walks here |
| Wall | A niche of up to 0.74 is cut into it for whatever is large: a stage, a kitchen pass, a train, a turbine. A back stays, at full height, so the wall hides what the engine says it hides |

- **Cover is seen as cover**: the same painted edge on the floor round every island, in every place.
- **What tells the place** (`large`) is in the hall on two sides that look different ways. Whatever the objective is has its reason on the wall beside it: a till, a safe, a sample fridge.
- **Something of the place is in every view** at six cells, from every cell and all four sides: where fewer than two things stand near, one lies on the floor.
- **Closed.** Nobody is painted in. Chairs are on the tables, shutters down, lamps left on for the cleaners; a club, a clinic and a bank have most of theirs out (below). Glyphs are the game's own. No gambling, no drugs (D23).
- **Nothing sweeps, blinks or watches** (D83). The dance floor of an open club wanders slowly through two colours and stands still under reduced motion.
- **Marks win** (D97): every floor is at least 15 brighter than a coat by day and by night; no lamp and no lit thing has the colour of a mark, so a club has magenta and blue, not violet and cyan, and its floor is dark slate, not black. `debugging/dbg_interior_marks.mjs` measures it in the picture.
- **Budget**: three meshes, one for signs, three for glow, as before: no draw call more. At most 116,000 triangles without people. Boxes are written straight into the arrays the card gets (`createPile` in
  `area3d.js`), without the underside and without sides that nobody can see: with twice the triangles, going in takes no longer than before.
- **A flat round thing in a wall is a plate**, not a cylinder: only its face is made (`disc`, `area3d.js`). The test asks of every face that it looks the way it is lit.
- `debugging/dbg_interiors.mjs` photographs any place on any plan.

### Lights out (IN-9, 2027-01-02, no era; D108/Q246)

What is out in a place that is shut stands in the tokens, `areaPalette.shut.<place>`: `share` is what is left of a light by its name (`*`: of every other), `second` the same for every second lamp of that name, `paint` the glass of a tile without its light, `ceiling` and `over` what hangs there instead, in the hall and over its islands.
`area3d.js` asks it in one place (`share`), for plates, tubes, glows, pools and the tiles of a dance floor.

- **The club**: the dance floor stands still and shows its glass without the light (`paint`: two greys; at a third of its own colours it was so dark that a coat was lost on it), neon, bar and booths at 5%; a pale lamp in the ceiling in place of the violet one, the cold strips at the foot of the walls, the lamp at the till and the one at the door stay.
- **The clinic**: the light boxes at 6% (a light of their own, `film`), and every second lamp: in the ceiling, over the beds, in the bands on the walls.
- **The bank** (IN-9b, D108/Q247): every warm lamp at 4%, at the counters, the windows, the steel boxes and the pillars; the windows in the wall are all boarded up, as some always were; moonlight, wide and weak, from the ceiling and a cold light over the islands in place of the warm lamps (without it the islands were darker than in the open bank), a night light at the vault at half; the cold strips at the foot of the walls stay. He stands out from its floors as in the open bank: by 50 of 255 at least by night and 64 by day, where that has 46 and 61.
- **The lamp at the way in burns always**, whatever the entry says (`wayOut` in `area3d.js`).
- **A lamp that is out is still there**, as dark glass: the same meshes, the same cover, no draw call and no program of the card more or less. It goes out when the last guest has gone.
- **The other three are as they were.** A new place with hours needs an entry only if it should be darker when it is shut; without one all its lamps burn.
- Guards: `shut_houses.test.js`; `dbg_interior_marks.mjs` for every place, open and shut, by night and by day.

## The house beside a site shows the place (IN-4, 2026-12-31; specs/13, D59, D97)

Page only. The house next to a site has the sign and the door of the place that `kitsOf` says the site is. **The marker of the site stays what it was and so does the colour of its state** (D59): the
front says which place, the marker says that it is a target and how things are there.

**Which wall** (`frontPlan` in `landmarks.js`): a free one within three cells, the nearest that the first view shows, and a second one that the view from behind shows, if there is one near. Never beside a door, a shop
window or a sign that is there already, never opposite an entrance or a checkpoint, never in front of water. Nineteen sites of twenty have one; the others have no free wall near, and do without.
What the engine knows is not touched. A bench, a box or a pipe that is only decoration gives way.

**What it is** (`FRONT_OF` in `dressing.js`; paint in `tokens.dressing.fronts`): a base of 0.62 along the wall, a door, one square or round sign with a picture (`PLACE_SIGNS`, seventeen of our own on the sheet of the
signs; nothing is written) and two or three things nobody else has: awning and card; columns and gable; steps, rails and a gate; a door of a cold store with rime.

| It must not look like | So |
|---|---|
| A way in | Every door is shut and dark, and nothing shines out from behind it. Doors that open are the lit ones, in the engine's entrances |
| Cover | Nothing stands on the ground but steps and thin rails, at most 0.085 out of the wall. No boxes, no benches |
| A watcher | No camera, nobody painted in, nothing that turns or blinks |
| A mark | The sign's colour keeps the distances of rule 4 (`test/look_order.test.js`); magenta is the club's and the department store's |

- **Cost**: it is in the piles that are there (fittings, signs, glow): no draw call more. About 2,000 to 4,000 triangles in a view with one front.
- It goes where its house goes: cut away before him, wet in the rain, the same at the three levels.
- Guarded by `test/site_fronts.test.js`.
- Four were made over in IN-5, because by day they were a dark patch or a plain door: the club has ribs like organ pipes, the highest beside its sign, a studded door and thin tubes; the archive a wall of card drawers (its
  barred windows made it a small bank); the studio a clapper over its door and a reel; the server hall two large fans that stand still and the cables from its roof. Each has a paint of its own in the tokens, on at least 5% of the front, and
  at least 12% of the front stands out from its own wall (the same test).

## What one city is like (CV-1, 2026-12-31; specs/14, D103/Q221, Q226)

Page only. `cityOf(seed, tokens)` in `citylook.js` draws a city from the seed that `engine/view.js` sends to every page (`worldSeed`), on
streams nothing else draws from; `cityTokens` returns the tokens as that city wears them, and `buildCity` builds from those. The tokens as
they were read are never changed. It says which city this is and nothing about anybody in it.

| Drawn | From | Rule |
|---|---|---|
| Colours, for each kind of district by itself | `districtStyles[kind].sets`, three; the first is empty: the one there was | Walls, their day colour, paving, accent, warm and cold windows, neon. How the kind builds, what it is paved with and its pictures never change |
| Height | `city.rise`, 0.8 to 1.2 of the storeys of the kind | A street front that a high city raises ends at four storeys: from five on it hides whoever walks in the middle of the street. Behind the fronts it rises, to 2.4 cells at most |
| Lamps | `city.warmLamps`: a third, two thirds or nearly all of them warm | They stand where they stood |
| Glyph | `city.glyph`: a frame, a core and an accent, 189 in all, each its own mirror image | On the last tile of the sign sheet; on half of the large boards in place of the district's picture. No board more |
| Name | `city.names`: 28 first parts and 12 last, 336 in all | Splash and City Info only (S12), never on a sign |

- **Any two kinds are at least 0.03 apart in Oklab in every combination of sets**, in all four views, by day and night, and so are all
  limits of "Light and colour" and of D83 for every set. A new set must pass `test/city_character.test.js`; hues of signs keep the
  distances of rule 4 and have their weight in `dressing.loudness.hues`.
- The title picture is a city of its own and draws like any other.
- `node debugging/dbg_cities.mjs` photographs one kind in several cities, or all six; `NAMES=40` lists names.

## Which houses a city builds (CV-2, 2026-12-31; specs/14, D103/Q221)

Page only, on the ground as it is: no cell is built on, opened or closed. `cityOf(seed).houses` draws for each kind of district one of the four
**habits** in `city.houses`, on a stream of its own, so the colours, height, lamps, name and glyph of a city are what they were. `cityTokens` lays the
habit over `districtStyles[kind].houses`, `windows.form`, `terrain.relief` and `dressing.signage`; tokens as they were read have none, and
`blockMassing` then builds as it did before.

| Kind | The four habits |
|---|---|
| Port | rows of gabled warehouses with a shut hatch / vaulted great halls / long sheds with a raised roof light / stacks and tanks |
| Works | saw-tooth rows / flat great halls in frames / chimney works / long mills with a smoking chimney |
| Offices | stepped towers / slim slabs on a plate / twin towers with a lantern / towers with eight corners and a crown of masts |
| Government | closed courts, small blocks gabled / domed halls behind deep piers, small blocks vaulted / clock towers / long houses with hipped roofs |
| Research | long vaulted labs / courts / groups of round towers / saw-tooth rows |
| Homes | gabled rows / courts, small blocks vaulted / long blocks with hipped roofs / terraces |

- **`houses.js` lays a block out** (`layOut`; it imports nothing): a row of equals (same size, height, paint and roof, no gap), a long house along a
  side, a great hall where at least 4 by 2 and 10 cells are free, or a court, terraces, or a broad foot with towers. What is left over is carved as before.
  Each form takes at least three quarters of the draws of its habit, and forms that a habit does not name do not occur there.
- **A shaped roof stands in place of the uppermost storey** (`storeysOf`, `housetops.js`): gable, hipped, saw-tooth, vault or roof light. A street front with
  its roof is no higher than the highest front of its kind, or than four storeys, which hide nobody in the middle of a street. `capBoxes` tells `massIndex` of it, so the cut-away and the rules for roof signs and loud
  views know it. Nothing stands on a shaped roof: no thing, no sign, no rail, no smaller storey.
- **Towers** (`spotsOf`, `towerPieces`, `TOWERS`; a habit's `tower`): smaller boxes piece upon piece on the roof of their own house, on cells that touch no
  street, a cell apart from each other, the first as near to a street as that allows, because at the usual zoom one sees little of what stands further in.
  Height comes from them and not from the fronts: a front of five storeys hides the middle of its street (30% of a district of offices in one try), a slim
  tower a cell behind it hardly any. `cut` makes eight walls of four (`wallsOf`). `massIndex` has every cell of a tower, and boxes for a dome or a spire
  (`ROUND`), so the cut-away and the rules for signs know them. What stands along a street (`along`: low domes, attics) is no higher than it is in from the edge.
- **Offices are as high as before CV-2** (40 cities: 1.17 on average, before 1.11; the highest tenth 2.19, before 1.84; a tower on 63% of blocks, before 64%), have no gables, and
  their towers write: tubes along each edge, or a name on the highest roof (`signs.tower` of the habit, `signage.js`; weighed by loudness.js like all others). Government has clocks
  (`badge` with the picture `clock`) and no neon.
- **Frames of a great hall** (`postPlan`, `frameShape`; `dressing.frames`): posts on the strip between wall and pavement, 0.09 out, at street fronts only and
  never before a door, a shop, a site's front or a sign; they lean in at 45 degrees, and a girder over the roof is nowhere higher than it is in from the eaves, so it
  hides no street. On the roof they take their room like any other thing (`roofroom.js`).
- **Windows have four forms** (`PANES`): plain, a band, tall, in pairs. Piers and ledges ask `baysOn(b, dir).pane` where the glass is.
- **All of it is relief** (`addRelief`): in the meshes of the houses, in the part that every level draws, opened with them. No draw call more.
- **The street is seen better than before**: middles hidden by houses fell from 5.7% to 1.8% on average over 40 cities, 16.9% to 5.6% in the worst.
- **The kind is still read** by its colours, signs, things on roofs and yards, which no habit touches; works always have something that smokes. A habit with
  fewer roofs for signs asks for more signs on its walls (`signs`), so that shops are as bright in every city (Q142).
- How far two cities are apart: `node debugging/dbg_house_types.mjs`. Pictures: `dbg_cities.mjs`, whose first lines say what each city builds.
- Tests: `test/house_types.test.js`. A new habit goes into the tokens, a new roof into `TOPS`, a new tower into `TOWERS`, and all must pass there on all four habits of a kind.

## Fronts along a street (CV-3, 2026-12-31; specs/14 candidate 7, D103/Q224)

Page only. Each of the 24 habits of CV-2 has a `front` in its tokens, so that a type is known by its foot, which is often all one sees at the usual zoom. `fronts.js`
plans (`depthPlan`) and draws them; a habit without a `front` has flat walls as before.

| Kind | The four fronts, in the order of the habits |
|---|---|
| Port | short canopies over shut shutters / piers and arched lights / one long canopy over shutters / a canopy here and there |
| Works | a long canopy over glass / a row of small arches / stout columns and shutters / small canopies and arches |
| Offices | columns under a long upper floor / flat glass under one / bays with a small roof, columns and glass / two-storey arches |
| Government | two-storey arches / a close colonnade / wide pillars / slim pillars under a low belt; pale light, no shop light |
| Research | belts over glass, wide / narrow panes / in bays / a canopy over a band of glass |
| Homes | bays / arches at the street / a belt on slim posts / canopies over glass |

- **What stands out** (`out`) runs from the floor `from` to the floor of the uppermost storey, at most 0.1 cell out (`by`; ruled in Q224), with the windows of the wall behind it (`paneUv`). The
  uppermost storey stands back behind it, on a ledge or a small roof (`hood`). A `canopy` is a thin plate at 0.285, over the doors.
- **Nobody is hidden who was in sight.** The camera looks down at 45 degrees along the diagonal, so a line of sight climbs `SLOPE` (the root of 2) per cell towards a wall. A piece therefore ends
  `SLOPE * by` under the roof of its house and `by` short of a free corner or a lower neighbour: whoever is behind it was behind the house already. The cut-away needs to know nothing of it.
- **What hangs on a wall is seen as before.** A piece leaves out the stretch of every door, sign, tube, fire escape, post, shop window and site front, wider by `by` at each side; so do columns.
  Whatever is to be kept is planned BEFORE the fronts in `dressing.js`, shop windows (`displays`) and lights over doors included. What comes after takes what is left: hooded lamps
  (`hoods`) have become fewer, and boxes on a wall move out onto the piece, or go.
- **Nothing looks like a way or like cover.** Arches and glass stand on a wall as high as the knee, shutters are shut, a column is at most 0.1 out and thinner than a person. All of it is over the strip that nobody walks on,
  which exists before a street only, so never at a door of the engine.
- **Light**: on some houses (`lit.share`, by the seed) the glass of the base shines, brightest under its ceiling, a thin line runs along the lower edge of the piece, and light falls on the pavement through the lamp map (`plan.light`). Two tones,
  `dressing.depth.tones`, both pale, so that none is a mark or a sign.
- **Lower floors are pale and upper ones dark** where a house has a front (`facade.frontTones`).
- **It is relief**: poured into the houses' own meshes, no draw call more, opened with them. Pieces that stand out are drawn at every level of quality (`shapes` of `addRelief`), the feet are gone at the lowest (`details`).
- Tests: `test/fronts.test.js`, on all four habits of two cities: four views, 169 places a cell, three heights. A new front goes into the tokens and must pass there.

## What stands on shaped roofs (CV-3b, 2026-12-31; specs/14, D103)

Roofs of works, port and research are dressed on their slopes too. The plan is `slopePlan` (`landmarks.js`), its shares `dressing.slopes`;
offices, government and homes are not in the table and have nothing there.

- **It lies on the slope or stands on a plinth.** Glass (`panes`), a bent duct (`bend`) and a long one (`trunk`) lean as the roof leans there and need an even
  place; vents, fans, boilers and flues stand upright on a plinth from the highest place under them down to the lowest. A vault counts as two sides.
- **It has ground like everything else**: `SPANS` and `roofroom.js`, so nothing touches a chimney, a sign or a neighbour, and nothing reaches over an end of its house.
- **It hides no street**: `hidesStreet` is asked with its height in `ON_SLOPE`, a flue with its steam. What has no room tries nearer the ridge; then glass or small pipes may have the place.
- **Light**: some panes are lit, dimly, with a pool on their roof; the steep glass of saw-teeth and roof lights shines in some lengths. Both are in the signs' draw call.
- **Steam** from a flue is one more `stack` value (0.4) in the plumes' draw call. By night its foot takes warm light, more beside lit glass (`lit`). The lowest level has no plumes; with
  reduced motion they stand still.
- **Patches** are other sheets a hair over the roof (`patchShape`, `housetops.js`), part of the relief.
- Flat roofs of the three kinds that would be bare get something from the same table; what stood there before is placed first.
- **What nobody sees costs nothing**: an upright pipe has no foot, and one thinner than `SLIM` five sides, everywhere in the city. That paid for all of the above.

## Light and tone (LT-1, 2027-01-01; D105)

Five switches in `tokens.tone`, each `on` or off by itself; with all of them off the city is what it was (`test/tone.test.js`).

- **Roofs** (`roofs`): what covers a roof was laid in sheets of three tones: `dark`, as it was, `pale`. A sheet ends where a joint is (`DETAIL.mass`, `citylook.js`);
  small square plates go three by three, or it is a chessboard. Upper edges are lighter (`edge`), and where the band of a flat roof meets the roof lies a dark
  line (`line`, `relief.js`). Bare felt, which is all a flat roof has at low quality, gets no tones.
- **Lamps** (`lamps`): one each `gap` cells (2.6), and what windows and wall feet throw on the street is less (`spill`), and so is what signs throw there (`signs`: with fewer lamps nothing pales it, and a commercial district came to the limit of 2.5%), so that there is a pool, then dark, then
  a pool. **Light on the page is no rule of the engine: a patrol sees as far in the dark, and no text or picture may say otherwise.**
- **Signs** (`signs`): a commercial district has one large board (`heroBoards`, `grand.js`) in place of `small` pieces near it (`beside`), on the wall of two or
  three cells of one house with the most signs round it, and only where the board can be `highLeast` high: no long low band. Of 18 commercial districts 8 have
  such a wall; the others keep their small signs, all of them. A board counts for the limits of a view like every sign (`loudness.js`), and goes last.
- **Day** (`day`): walls keep half of the colour a house keeps by day (`walls`), a roof gets back part of what it lost (`roof`). The ends of shaped roofs are
  boarded, with the colour of the roof (`DECK.gable`): in the colour of the wall they were bare concrete under a red roof.
- **Compounds** (`compounds`): **switched off** until the owner has seen it. One warm lamp on a post in the door he can come in by, at its corner to the room, with an arm
  over the top of the wall; it stands there whatever the job is and says nothing about an objective. Cold strips low on bare walls and on a kerb before what stands in a
  wall (not in the archive, whose light would be the office's). Walls, with their ledges, piers and door frames, have `walls` of their light. **What stands in a room is as bright as it was,
  and so are its own lamps, the floor and the light from the ceiling**: a first version darkened them, and tables and bars disappeared; the ceiling at 0.7 alone took a fifth of its light from some furniture.
  `CALM=1 node --test test/interiors.test.js` holds the rules of a compound for it.

## Water (CV-4, 2026-12-31; specs/14)

Until now a cell of water was a shallow dent in the asphalt, in nearly its colour, and nobody saw it.

- **A basin in the ground's own mesh** (`addBasin`, `terrain3d.js`; `terrain.water`): flat water 0.09 below the street, a pale stone edge 0.07
  wide on every side that has land, a dark wall down. Cells beside each other are one basin, so a river needs nothing more. The shore no longer
  sinks and no longer takes the water's colour. No mesh and no draw call more. `surfaceHeightAt` says the same as what is drawn.
- **Its colour is `terrain.tiles["10"]`**, on the radar and on the map of drop zones too.
- **The surface** (`citylook.js`, ground shader, `look.water`): a slow swell in two layers that run against each other, short strokes of sky on the
  crests, the lamps beyond it drawn out toward the camera, rings in rain. All of it by `cityFlow`, which stands still under reduced motion. The same
  on all three levels. No lamp lights it as it lights a floor, and mist over it is thinner.
- **Reflections of signs and windows** (`glow.js`) have no joints of slabs in them where they lie on water: the green of `mistMap`'s texture says where that is.
- Told from dry and wet ground by at least 0.04 in Oklab before any glint, and darker than all of it; rings and marks keep their distances on it (`test/water.test.js`).

## Rooms behind panes (IN-5; D101 Q213 and Q215, D59, D83, D68)

Page only. Safehouse, market and cover shop have a large pane on both sides of the house and a narrow one on each side of the door; the tent has a clear sheet in its canvas on two sides. **What is behind the glass is a picture**:
flat sheets of colour on the wall, one 0.0003 over the other, in `ROOMS` of `asset_factory.js`; paint in `tokens.panes.rooms`. The recess stays plain (Q215).

| House | Behind its pane |
|---|---|
| Safehouse | A desk with a lamp and an empty chair, papers on a board, files, a blind half down |
| Market | Shelves of tins and boxes; on the counter the three things that are for sale (S09): soles, a harness, a jammer |
| Cover shop | Coats on a rail, wigs and a hat on the shelf, a tall mirror, a stool |
| Tent | From above: a table with a map and a lamp, a stool |

- **The door wins.** A room is on average less than half as bright as the light behind the leaves, and the mark on the roof is untouched. The narrow panes stand in bays and the leaves slide in behind them, so an open door covers no pane.
- **It says nothing.** The picture is the same by day and night, at any heat, whoever is inside or nobody; the market always shows all three things, also what a player has already or this shop does not sell. The page is told no "shut" or "raided" of
  a house, so none is drawn. The tent of a rival is the player's own but for the flag, and shows no goods: what a tent holds is found out by going there.
- **Nobody is painted in**, no colour is skin or near a mark, nothing moves.
- **Cost**: the picture is in one mesh with the light behind the door, and a leaf is one mesh with its handle: a house is 5 draw calls where it was 7, the tent 2 as before. What looks at the ground is left out (the camera looks down), which pays for the
  pictures: the four houses are 832, 828, 888 and 274 triangles where they were 880, 764, 864 and 324, the tent 552 where it was 524.
- The tent's picture is painted in the light of the hour and does not shine: a mesh that shines would cost a draw call for each tent.
- Guarded by `test/panes.test.js`; to look at: `debugging/dbg_panes.mjs`, `debugging/dbg_fronts.mjs`.

## The room behind the menu (IN-5, second half; D101 Q213, D45, D68)

Page only: no command, no rule, no era. While the menu of a house is open the street behind it gives way to a room, seen at the angle of a compound. He stands in it, and whoever he talks to is there too.

| House | Its room | Who |
|---|---|---|
| Safehouse | Desk with a lamp and papers, board, files, bookshelf, blind half down | The informant sits behind the desk |
| Market | Counter with soles, harness and jammer, shelves to the ceiling under a tube | The vendor stands behind the counter |
| Cover shop | Coats on a rail, wigs and a hat over them, a tall mirror, a stool | The tailor stands before the coats |
| Cubby | A pipe, a lamp in its cage, a box | Nobody. He is on his knee |

Nobody can go into a tent: it has no menu and so no room.

- **Where it is.** `roombuild.js` builds, `rooms.js` shows, manifest section `rooms` (class `room`), paint in `tokens.rooms`. A colour that the window has too is in `tokens.panes.rooms` alone, so window and room cannot differ.
- **A scene of its own** with a camera of its own. The scene of the street goes through its frame as always (who is where, steps and voices, the radar's frame) and is only not drawn (`show` in `scene.js`). So it is back in the very frame he steps out
  or an encounter begins. In by the short fade of a compound, out without one.
- **It says nothing** (D68): the same at any heat and for everybody; the market shows all three things always. Known to the page already and shown: his detection (ring and coat), what he carries, day or night in the window. Whoever he talks to has no ring.
- **What goes on outside** is told by a line (S12), the radar, messages, alarms and sounds. The words over people in the street are not written over the room.
- **Light is in the paint** (`litBy`): lamps never move, so the corners have it and the room is drawn unlit. The floor round him is 15 brighter than his coat or more; no lamp is near a mark.
- **Walls** on the camera's side are put away with what hangs on them; as he comes in the two furnished ones are the far ones, whichever of the four views he had.
- **Size and place** (`placeRoom`): as large as can be with nothing of its outline within 8 pixels of the menu, the radar, a button or the top row, wherever on the page that is. The page tells it the boxes
  (`overRoom` in `main.js`): the pane that is open, menu or City Info, and the line about a cut connection among them, on every screen; one line of the notices has its place kept, the others and the messages may lie over the room for as long as they last. A menu that grows moves it over in a tenth of a second or two.
  In a window of 1280x720 it is 544 to 613 pixels wide with its walls, on a phone of 390x844 257 to 277, and on one held sideways, where the menu has the right half (S12), 294 to 309 at 844x390, 230 to 242 at 740x360 and 226 to 230
  at 640x360. Where the whole would be under 210 wide between the walls (360x640; 640x360 with a notch, or with the ship's clock beside it)
  it is up to 210 wide, bare walls and corners go under the menu and the controls, and he, whoever he talks to and the desk or counter between them (`heartOf`) still do not. The dark round a pane and the arrow to his job are put away meanwhile.
  `covered` in `tools/layout.mjs` asks this of the real page.
- **Cost**: 13 to 28 draw calls with the people, where the street behind the same menus took 39 to 64; 2 500 to 5 100 triangles for a room. It is built as he comes in and freed as he goes.
- Guarded by `test/room_behind_menu.test.js` and the state `door` of the `mobile` gate; to look at: `debugging/dbg_rooms.mjs` (`CLIENT=` for before, `WITH=alertOutside`).
