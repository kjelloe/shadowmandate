# S05 — HQ & Session Loop (Drop-in / Evac)

*Feeds: M3 · Depends on: S01 · Status: **AS BUILT** to `sm-era-20`*

## Purpose

The signature loop: briefing → drop zone → dropship → Field HQ → contracts →
evac beacon → 30s hold → extraction → debrief. HQ extracts with you (D7).

## Engine contract

Module: `engine/hq.js`. The dropship is presentation-only (client); the engine
knows commands and state, not animations.

### Commands

`requestDropZones(firmId)` → server returns valid zones (S01 rules, live world)
`dropIn(firmId, cell)` → HQ placed, agent spawned, `firmDeployed` event
`activateEvac(firmId)` / `cancelEvac(firmId)`
`extract(firmId)` — server-internal on beacon completion → ledger write (S10)

### Field HQ state

`hq: { firmId, cell, perimeterCells[], condition, cache: {resources, items},
evac: {active, ticksRemaining, paused} }`

- Perimeter: radius `⚙` ring; sensors are alarm-only (D13-era V1): rival or
  patrol entry → `perimeterAlarm` event to owner through fog (D21 — countdown
  generous enough to race home; alarm fires on perimeter entry, looting the
  tent takes `lootTicks ⚙` after reaching it).
- Cache: all contract rewards land here; **banked only on clean extraction**.
- HQ compromised (rival reaches tent): cache looted (transfer to raider).
- HQ destroyed: emergency evac rules.

### Evac beacon (30s hold, from design doc — all rules pinned)

| Condition during hold | Effect |
|---|---|
| agent inside perimeter | timer runs |
| agent leaves perimeter | timer pauses |
| agent goes indoors, building or compound (era 15, Q166) | timer pauses until he is outside again |
| rival enters perimeter | alarm; timer keeps running (owner chooses: repel or risk) |
| HQ destroyed | emergency evac (10s, no payout) |
| agent downed | evac cancelled |

Beacon is **visible through fog to rivals** within `beaconSignalRadius ⚙`
(intentional interception window).

### Emergency evac

60s to reach a safe zone (neutral site or map edge); cache lost to raider;
recognition kept; minor rep hit `⚙`.

### Debrief (client screen, data from `extract` result)

Contracts completed, resources banked, recognition, rep delta, tier progress —
FIRM REPUTATION string per D8.

## Presentation events (client-only choreography)

`dropshipInbound`, `dropshipOutbound` with the pinned 5s timelines from the
design doc; server state changes happen at sequence start (HQ live at
`dropIn` accept; agent gone at `extract`).

## Fireline reuse

Site placement/ownership, alarm events, fog signal patterns.

## Gates & fixtures

Headless full loop: drop → contract → evac (each interruption row above
exercised) → ledger written → re-drop shows ledger. Browser: smoke + UI
acceptance on the same flow.

## AS BUILT (M3, 2026-08-04) — `engine/hq.js`

Implemented: drop-in with ledger injection, perimeter alarm, raid looting,
the full evac state machine (every interruption row tested), emergency evac,
extraction that folds the HQ away (D7). **Nothing destroys an HQ**: `destroyHq` has no caller, so the emergency evac
cannot happen in play, and no rival is told of a beacon (`beaconSignalRadius` has no reader). **Q147**. D28 verified: activation is allowed
with a rival inside the perimeter and the clock keeps running.

**Known rough edge (Q32):** `findDropZones` scans from the top-left, so the
first zone — and therefore any naive auto-select — is always a map corner.
Safe, and terrible to play. Tests use `centralDropZone`; the client must do
better.

## To pin

`⚙ tune` perimeter radius, loot ticks, beacon signal radius, rep hits.
(Evac activation with rivals inside the perimeter is ALLOWED — ruled, D28:
the hold is the fight.)

## Playtest 4, slice B — the HQ lives in a building (2026-08-22)

The drop request is a NEIGHBOURHOOD POINTER now, not the HQ site. `dropIn`
validates the requested cell as intent (garbage is still refused loudly),
then lands via `hqLandingFor` — the single home of the landing rule: the
nearest safehouse whose door is free, meaning not claimed by another HQ and
not inside a rival's `dropZoneMinClearRadius`. Ties resolve to the lowest
building id. No safehouse qualifying → the old tent at the requested cell
(`buildingId: -1`), and the old proximity refusal guards exactly that
fallback. The lead agent lands on the door, so the view reports `atDoor`
for your own HQ from tick one.

`hq.buildingId` is hashed state (both twin writers). The populated-fixture
world now CONTAINS an HQ — hqs had been a blind spot there since M3: a field
added to one twin's hq writer alone left the whole suite green. Closed and
mutation-verified.

Client: when the HQ cell is a building entrance the safehouse IS the
structure — the tent stays packed (`hqInBuilding` in models.js, pure) and the
emblem ring alone marks home; same rule for rival HQs. The tent still ships
for the no-safehouse fallback.

The AI needed NO change: the landing rule lives engine-side where the AI's
drop command passes through it, and `debugging/dbg_ai_rejections.mjs` (kept)
verifies zero AI rejections across seeds — the instrument itself checked by
forcing a rejection through the same event path.

## Playtest 5 addendum — the landing keeps the patrol clearance (2026-08-22)

`hqLandingFor` runs two passes: prefer a safehouse door that is ALSO clear of
patrols by `dropZoneMinClearRadius` — the guarantee `findDropZones` has always
made for the request — and only if no door qualifies at this moment (patrols
move) fall back to the nearest free door. Without it the snap could land an
operative on a door with a patrol at distance 1, and they were BURNED during
the drop cinematic before the player ever had control (reproduced: seed 42,
district 0, noticed at tick 0, burned at tick 38). The exact scenario is
pinned in `test/hq.test.js`, including 80 ticks unseen after landing.

## Playtest 8 addendum — clearance means every detection source (2026-08-23)

The patrol-clear landing held and the burn came back anyway: a CAMERA six
cells from the safehouse door noticed the operative at tick 80, while a new
player stood at spawn reading the intro. `hqLandingFor`'s preferred pass now
also requires the door outside every ACTIVE camera's range (Chebyshev,
matching how camera coverage is measured; disabled cameras don't count).
The lesson generalises: "clear" must enumerate every detection source the
engine has, not the one the last bug happened to involve — when a new source
class lands (drones, informant snitches, whatever S16 grows next), this
function is one of the places it must be added, and the 22-spawn/6-seed
15-second-loiter sweep in test/hq.test.js is the guard that notices.

## Q50/Q48 (2026-08-28, era `sm-era-2`)

### The landing lands where the player chose

`hqLandingFor` is confined to the **district of the requested cell**. It used to
search every safehouse in the world, so a district with no free one relocated
the Field HQ wherever the nearest was — **62% of drops (n=184, 5 seeds) started
in a district the player had not chosen**, median travel 30 cells on a 64-cell
map. The drop picker showed the predicted landing faithfully; it just showed one
46 cells away, which nobody reads as "you chose Industrial".

**A distance bound was the wrong tool**, and the measurements said so: no radius
drove the wrong-district rate below ~4%, because a drop near a border
legitimately has a nearer safehouse across the line. Matching the district makes
it zero by CONSTRUCTION. `landingSearchRadius` survives as a secondary comfort
bound on how far you walk inside your own district and ships permissive; its
test exercises it at 6 so the lever cannot rot.

**Density is what keeps the tent rare.** `safeHousesPerDistrict` 1 → 8. One per
district is four per CITY and every HQ claims one, so with four rivals deployed
**51% of drops got no building at all**. Measured: 51% / 24% / 18% / 1% at
1 / 4 / 6 / 8.

**Fallback order changed with it.** It used to be "clear door, else ANY free
door". Once the search cannot leave the district that stops holding, because
there is a strictly better third option: the TENT on the requested cell, which
`findDropZones` has already certified clear of patrols and cameras. Playtest 5
ruled that being burned before you have control is unacceptable; not having a
roof is merely a worse deployment. An unclear door is the last resort now.

### The mid-sortie redrop (`CMD_REDROP`)

Offered only when the Firm has an HQ standing and **nobody left on their feet**.
A DOWNED operative is rescuable, so the redrop stays shut for them — this is for
custody and absence, not a bad tick.

- The replacement lands at the Field HQ, **clean**: inheriting the last
  operative's heat would make the option worthless.
- `offerRecoveries` runs immediately, so the recovery job is on the board when
  they arrive rather than waiting for the next drop.
- Costs `bail.redropReputationHit`, which had read to NOTHING since M4.
- **The incentives oppose, which is what makes it a decision**: folding EXTRACTS
  and banks the cache for free; redropping keeps you earning with the cache
  still at risk.
- Refusals are ordered so the client can explain them — `evac_running` is
  checked before the generic `not_deployed`, because a refusal a player cannot
  understand is the dead-click defect in slow motion.

## Landing protection (WH-1b, 2026-12-25, era `sm-era-7`; D75/Q63)

A drop-in and a redrop each set `firm.protectedUntil = tick +
landingProtectionTicks` (600). Until then no other Firm's item works on this
Firm's agents in the street; its own first hostile act ends it. Rules in S04.
Patrols, cameras and arrests are not affected.

`firm.graceTicks` (D31) is counted down by the world tick since this slice.
Nothing had done so: a disconnected Firm stayed out of reach of raids until it
came back, where D31 says 120 seconds.

Since WH-1c (era `sm-era-8`, D77/Q89) a Firm in a fight within the last
`season.fightWindowTicks` (100) gets no grace at all. What counts is in S04; a
rival inside the HQ perimeter does, for both Firms, for as long as he is there.

**What the client can ask for.** Drop in, redrop, raise the beacon, and call it off
(`cancelEvac`, in the beacon's own panel; not in an emergency evac). A deployment
is saved with the world (S10): it outlives a restart, unless a new version changes the era.

## Ids and slots (SV-2, 2026-12-25, era `sm-era-10`)

- **An HQ's id is `state.nextHqId`, counted up and never given again.** It was the length
  of the list. After the first of two HQs had left, the next one got the id of the one that
  stayed; `extract` removes by id, so both went, one with its cache and without an
  extraction. A location bought from an informant also turned into the next HQ of that id.
- **Agent slots are used again**: the list has 64. `vacateSlot` empties one when its agent
  flies home and again when somebody lands in it (drop-in, redrop). He used to arrive with
  whatever the last one had left: burned, in a disguise, on a bike. On extraction a standoff
  with him ends (`standoffEnded`, reason `left`), and no vehicle and no beam names him any more.
- Every other id taken from the length of a list is safe, because nothing is ever removed
  from it: sites (also those added near an HQ), areas, buildings, cameras, beams, junctions,
  patrols, civilians, holding sites. Contracts, standoffs and raids had counters. Vehicles
  are never made (V2).

**Whoever lands has a man (era 20, D100/Q196).** `dropIn` finds the place first and only then puts up the HQ; without one it refuses (`no_place_left`) and nothing has changed. Who makes room: S04, "four men".

## Leaving the city (2026-12-26, era `sm-era-11`; D81/Q115, Q120)

- **Whoever flies home with a job has given it up** (S06). It used to stay his, with nobody
  left to do it: never finished, never offered again, and a recovery like that could never
  be taken a second time.
- **Going home because the city falls asleep is not an extraction** (`recall` in
  `engine/hq.js`, AI Firms only, S10). The HQ goes and its cache with it: nothing is banked,
  no reputation is won or lost, and tier and progress stay.
- After either an AI Firm stays away for one to ten minutes (S07).

**The dropship takes everybody (era `sm-era-12`, D82/Q122).** After a rescue from custody, or a
bail after a redrop, a Firm has two operatives in the city. Extraction took one, and the other stood
in the street with his Firm at home. Now `takeHome` empties the slot of each, wherever he is and
whatever he carries; the beacon asks for the lead operative only, as before (**Q131**). One who
**lies in the street** cannot be taken along: he goes into custody and his Firm owes him a rescue, as when
the city falls asleep (Q125). Who is in custody stays there with his job (D40).
When the lead lies there, the beacon stands down, as before.

**The debrief counts contracts (no era).** `World.tick` looked for `contractCompleted` among
the events of the queue, and the world tick sends it. So every debrief said 0, and HISTORY and the career
with it (S10). What was completed before 2026-12-26 is not in any career and cannot be put back.

## Two rivals at one tent (2026-12-28, era `sm-era-13`; D83/Q134)

Only the rival in the highest agent slot was looked at: with a second one in the perimeter, the one who stood on the
tent could not loot. Now **whoever stands on it loots, and the time is his own** (`hq.looterId`, new hashed state). A second one
neither takes it over nor inherits it: he waits until the first has gone, and then the full `lootTicks`.

## Who is played (2026-12-28, era `sm-era-14`; D83/Q132)

With two operatives in the field one is played, and there is one function for it, `leadAgent` in `engine/hq.js`: whoever is at work;
without a job the one the last order was for (`firm.leadId`, hashed); else somebody on his feet, else whoever lies there; never
a prisoner. The page (`view.leadId`), the AI, the beacon, the door and the badge in the view all ask it. So the rescuer brings
his man home, stays the one who is played when he is done, and the beacon asks for him, not for the man he left at the holding site.

## He holds the ground outside (2026-12-29, era `sm-era-15`; D92/Q166, D77/Q88)

- **The beacon pauses while its man is indoors**, in a building or a compound, and goes on when he steps out inside the perimeter.
  `whyNotHolding` in `engine/hq.js` is the one place: `evacPaused.reason` and `view.hq.evacPausedWhy` say `away` or `indoors`.
- **Nor does he start it from a compound** beside his tent (`agent_inside_area`, era `sm-era-26`, D108/Q245), and a rival's tent beside the compound he is in hears nothing of him: no perimeter alarm, no looting, and he keeps his protection.
- Somebody taken home by the server (S10) is ordered out of the building as well, also when his beacon runs already.
- **Every rival on his feet in the perimeter loses his protection there**, not only the first one, whom the alarm names.
- **Whoever empties a tent is told what he got** (`cacheLooted` to both Firms). His victim is told how much and not by whom, and the alarm before it does not say either (D96, D98/Q191, S11). A partner's tent ends the pact (S04).
