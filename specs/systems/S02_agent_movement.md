# S02 — Agent & Movement

*Feeds: M2 (agent), M6 (vehicles) · Depends on: S01 · Status: **AS BUILT** for agents; patrols and passers-by since `sm-era-16`*

## Purpose

The lead agent entity (D1): grid movement with stances trading speed against
noise/visibility; later the Firm vehicles. Movement mechanics are Fireline's,
re-parameterised.

## Engine contract

- Entity: `agent` in `engine/agents.js` (adapted from `units.js`). Fields:
  `id, firmId, cell, facing (8-dir), stance, hp, condition, carrying,
  downedState, insideBuildingId|0`.
- Commands: `move(agentId, targetCell)` (intent; server pathfinds),
  `setStance(agentId, stance)`, `enterVehicle/exitVehicle` (M6).
- Movement: fixed-point integer, 256 units/cell, cell centres; soft footprint
  reservation/yield (Fireline); no continuous steering.

### Stances (D1) — the core table

| Stance | Speed | Noise radius | Detection profile | Notes |
|---|---|---|---|---|
| Sneak | 0.5× | 0 | −1 tier vs sensors | can pass Noticed back to Unseen while stationary in cover |
| Move | 1.0× | small `⚙` | normal | default |
| Hurry | 1.6× `⚙` | large `⚙` | +1 tier vs sensors | double-tap; leaves noise events (S03) |

Tap = move cautiously (Move), double-tap = Hurry (design doc). Stance also
selectable via persistent selector.

### Carrying

Reuse Fireline tow/carry as `carry`: package (courier), intel item, subdued
NPC (Snatch, V2), downed agent. Carrying caps stance at Move `⚙`.

### Vehicles (M6)

`lightTransport`, `motorbike`, `cargoVan` — Fireline chassis re-statted;
agent boards/exits at adjacent cell; vehicles are loud (noise while moving,
S03) and visible; park anywhere pathable. `armoredCar` deferred to V2.

## Ruleset data (`data/agents.json`, `data/vehicles.json`)

Base speed (units/tick), stance multipliers, noise radii, carry caps,
vehicle stats (speed, noise, cargo, hp).

## Fireline reuse

`pathfind.js`, `route_graph.js`, footprint/reservation, 8-dir facing,
`transport.js` (adapted), `recovery.js` carry-pair logic.

## Gates & fixtures

Headless: agent crosses reference seed A→B in all three stances with expected
tick counts (pinned); carry slows correctly; vehicle board/exit; mirror
equivariance of movement arithmetic (truncating division doctrine).

## AS BUILT (M2, 2026-08-04) — `engine/agents.js`, `engine/pathfind.js`

Implemented: stance movement (Sneak/Move/Hurry), 4-neighbour A* with
index-tie-breaking and a node budget with best-partial fallback, carry slowdown.
How patrols and passers-by walk: below, era 16.

- Diagonal movement was deliberately excluded: diagonal steps between two
  building corners read as clipping through a wall.
- `route` / `routeIdx` are hashed state (a different route IS a different
  state) and deep-copied in `copyState`.
- Vehicles: the engine can board, drive and leave one (`test/vehicles.test.js`), but
  nothing ever puts a vehicle into a world and the client has no control for it.
- Since WH-1 (S04): HURRY is refused with a weapon drawn, drawing sets MOVE, and a
  shot stops him for `standTicks`; then the route goes on.

## AS BUILT — the pace of the street (CE-1, 2026-12-29, era `sm-era-16`; D75/Q62)

Until era 15 a patrol went a cell every three ticks (3.3 cells a second, seven times MOVE), and one step in six of its
round was a jump. Now everybody who is not an operative walks in 256ths of a cell, at a speed from **`data/pace.json`, the
one place for it**. The operative's own speeds did not change.

| Who | Units a tick | Cells a second | Before |
|---|---|---|---|
| Passer-by, strolling | 4 or 5, his own for good | 0.16–0.20 | 2.5 |
| Passer-by, running | 11 or 12 | 0.43–0.47 | 5.0 |
| Patrol on its round | 6 | 0.23 | 3.3 |
| Patrol called out | 14 on a street | 0.55 | 5.0 |
| For comparison, the operative on a street | 5, 12, 19 | 0.20, 0.47, 0.74 | same |

- **Whoever is after you beats MOVE and loses to HURRY, on every ground.** So the 14 is for a street, and slower ground slows him as it
  slows the operative (an alley: 10 against 9 and 14). A round is 6 wherever it leads.
- **`engine/walk.js`, a leaf, is the step of all of them.** `x, y` stays the CELL, so every distance in the engine reads as it did; `offX, offY` is how far he is
  from its middle, -128 to 128. He is in the next cell once he is past the edge, from either side, so a mirrored city walks as the mirror image. He turns
  only in the middle of a cell: `facing` alone says what he is doing between two. What is left of a tick's walk after a corner is walked after it, so the pace is even.
- **A round has no gaps.** The tour of 10 to 18 road cells is as it was; the way between two of them that are not neighbours, and home from the last, is
  filled in on foot when the city is made. Mean round 14 → 26 cells, once round in 111 seconds (it was 4).
- **Called to a place he goes there by the streets**, waits until the call is over, and walks back to where he left his round. He used to go straight at
  it, stop at the first wall, and jump back. The way is looked for anew at each cell and is no state.
- **A patrol that is put out (disruptor) stands still** for its 30 seconds, sees nobody, takes nobody and hears no call. It walked on and arrested before,
  though S04 has it disabled.
- State: `offX`, `offY`, `facing` on patrols, `offX`, `offY` on passers-by, in the four places; the view sends them for whoever is in sight.
- **Coverage, 20 cities.** 9.1% of the street cells lie on a round (7.4% with the gaps), 27.9% within six cells of one (26.3%). That is few because **the
  four patrols of a district walk nearly the same round**, near its middle; it was so before. What changed is time: a place on a round used to be passed several times a second, and now
  there are gaps of half a minute in which to cross.
- Tests: `test/street_pace.test.js`.

## To pin

`⚙ tune` all speeds/radii vs D11 pacing (15–20 min sortie on 64×64 —
M6 battery is the verdict) · `❑ pin` whether Sneak drains a stamina-like
resource (proposal: no — simplicity first).

## Playtest 6 — taps snap to the nearest routable cell (2026-08-22)

A tap on a building or any unroutable cell used to answer `no_route` — a
rejection toast for what the player plainly meant as "go there". `applyMove`
now: (a) treats tapping your own cell as a quiet non-order; (b) on a failed
route, snaps the destination via `snapMoveTarget` (agents.js) — nearest
passable cell in the main reachability component, searched outward by
Manhattan ring within radius 3, deterministic (distance, then y, then x) —
and routes there; (c) still refuses honestly when nothing within the radius
is routable. Own agents' `targetX/targetY` ride on the view (own only — a
rival's destination would leak intent), and the client draws a destination
pin at the route's end, so the player SEES where the order actually went.
Pinned in `test/agent.test.js` (snap, non-order, honest refusal) and
`test/client.test.js` (the pin means a live order, gone on arrival).
