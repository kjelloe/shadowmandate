# S03 — Detection & Heat

*Feeds: M2 · Depends on: S01, S02 · Status: **AS BUILT** to `sm-era-20` (a building shakes off attention)*

## Purpose

The game's antagonist system (D6): per-agent detection states and per-district
heat. Built on Fireline's alarm-radius logic; lands **hash-inert** (empty
default state) so the M0 fixture never notices it growing.

## Engine contract

Module: `engine/detection.js` + heat fields on districts in state.

### Detection state machine (per agent, per observer side "Authority")

`unseen → noticed → burned`, decays backward.

| Transition | Trigger |
|---|---|
| unseen → noticed | enters a sensor/patrol detection radius while in Move/Hurry; or a noise event overlaps a patrol's hearing radius |
| noticed → unseen | breaks contact for `noticedDecayTicks ⚙` (out of radius, or stationary in cover terrain while Sneaking) |
| noticed → burned | remains in radius `burnTicks ⚙`; or any hostile action (combat, sabotage plant, vault interact) while observed |
| burned → noticed | out of sight for `burnCooldownTicks ⚙` AND district heat < 4 |

- **Burned effects**: agent revealed through fog to Authority; nearest patrols
  converge (pathfind to last-known cell); district heat +1; event `agentBurned`.
- Noise events: transient `(cell, radius, tick)` records from Hurry, vehicles,
  combat, sabotage. Consumed by patrol hearing checks same tick; not hashed
  history (kept out of state where possible — derived per tick).

### District heat (0–5)

| Heat | World effect |
|---:|---|
| 0–1 | baseline patrols on fixed routes |
| 2–3 | +`⚙` patrols, sensor radii ×`⚙`, contract risk premium on offers (S06) |
| 4–5 | lockdown: `checkpoint` tiles activate, tier-1 contracts suspended in district, informants go quiet (S09) |

- Heat sources: burns +1, sabotage +2, standoff-combat +1, HQ raid +1 `⚙`.
- Decay: −1 per `heatDecayTicks ⚙` of live world time; dormancy transition
  applies the elapsed-time equivalent (D16, S10).
- **Visibility (D20)**: client shows 3-step fuzz (0–1 calm, 2–3 tense, 4–5
  lockdown). Exact value is intel: informant purchase or surveillance reward
  attaches `heatIntel(districtId, expiryTick)` to the Firm's view.

### Authority patrols

NPC figures on fixed routes (from S01 patrol budget); alarm-first doctrine
(Fireline): they detect and report, converge when a burn happens. **Arrests
(D27):** patrols attempt disable-only arrest — downed agents always; burned
agents they reach while district heat ≥3. Arrest = captured, via the S04
capture path (Holding Site).

## Ruleset data (`data/detection.json`)

All radii, tick windows, heat thresholds, source values, decay rate.

## View / fog rules

Detection state is per-Firm-visible only for own agents. Rival agents appear
in your view only via normal fog rules; their burned status is visible while
they're in your sensor radius (`burned` flag on view entity).

## Fireline reuse

Alarm/detection radius logic from the NPC alarm system; fog view filtering
unchanged.

## Gates & fixtures

Headless probe (M2 gate): sneak past a patrol unseen; get burned by hurrying;
heat rises on burn and decays; checkpoint activates at heat 4. Census: every
transition fires in a 5-seed campaign. Battery metric: burns per deployment,
heat trajectory shape (S14).

## AS BUILT (M2, 2026-08-04) — `engine/detection.js`

Implemented: the full state machine, LOS through building mass, cover-modified
sight radius, per-tick derived noise (never stored), district heat with decay,
D20 fuzz bands, D27 arrests.

**Measured behaviour worth knowing:** on open street, sneaking gives an
effective sight radius of 5 — being seen 2 cells from a patrol is correct. In
an alley (cover 2) sneaking drops it to **1**, so at 4 cells you are invisible.
Cover, not stance alone, is what makes the stealth fantasy work; tune with that
relationship in mind.

**Since `sm-era-7`** every loud act (a shot, a suppressor that fails) starts the burn
cooldown again, and one by somebody already burned still costs heat (S04).
**Two upgrades change what is noticed** (era `sm-era-14`, S09): with soft-soled boots a step at MOVE is heard at one cell,
with jammer II a camera has 80% of its reach, after the night's 70%. Both are asked per operative in `perceivedBy`.

**A patrol has a back since `sm-era-16`** (D77/Q80; its pace: S02), below.
**A line is clear both ways or not at all, and crosses water, since `sm-era-18`** (D75/Q75, Q78), below.

## AS BUILT — a building shakes off attention (RL-2, 2026-12-30, era `sm-era-20`; D100/Q197)

Whoever goes in at a door is out of sight that moment (`loseSight`), so whoever sees him when he is out again counts `burnTicks` from the beginning. Until era 19 the count stood still in there:
ten minutes indoors and one glimpse burned a man who had been noticed for 2.9 seconds. What a burned man has waited out of sight he keeps, and it does not grow indoors (D38).

**A corner where two houses touch** lets no line through (`isWalkClear`): from cell to cell across it both cells beside the step are building mass, so there is no gap. One house beside the step hides nothing.

## AS BUILT — honest lines (SL-1, 2026-12-30, era `sm-era-18`; D75/Q75, Q78)

`hasLineOfSight` is the one function for patrols, cameras, the guards of a compound and every shot (S04).

- **Clear both ways or not at all.** It walks the cells from either end, because the two walks round differently at a corner, and asks both. Until era 17 one of two could see the
  other and not be seen: in 20 cities 9.4% of the ordered pairs of street cells up to four cells apart were clear in one direction only, 5.8% up to seven. Up to two cells there was none,
  so with the ranges of today no shot was ever unanswerable by it; sight was.
- **Water stops nothing**; only building mass does. Water lies in port districts alone.
- What that does to the lines of a street cell, up to seven cells: elsewhere 6% fewer than before, in a port district 4% more (the corners take 6% there too and the water gives 10%).

The page has no line of its own: it draws what `view.agents[].aim` says, and that asks the same function (S04). `test/honest_lines.test.js`: no one-way pair over 20 cities nor in any
compound, and a mark that says "in reach" is a shot that is not refused.

## AS BUILT — among guests (IN-8, 2027-01-01, era `sm-era-23`; D104/Q230)

Whoever stands among guests of a compound (S17) is counted by its guards every second tick only (`companySlows` in `data/areas.json`): from NOTICED to BURNED it takes 60 ticks and not 30. The first glimpse still makes him NOTICED at once, as
everywhere; that is not a length of time that could be doubled. Patrols and cameras in the street know no guests. Only guests he has a clear line to count, not those behind a wall (era `sm-era-26`, D108/Q244).

## AS BUILT — in sight and out of it are two counts (2026-12-29, era `sm-era-17`)

`detectTimer` counts one of two things, and `agent.inSight` (0 or 1, hashed) says which. Whenever he is seen or lost it begins again at 1
(`countSight`, engine/detection.js); the street and the guards of a compound (S17) both go through it. So:

- somebody noticed is burned after `burnTicks` (3 s) in sight without a break, however long he had hidden before;
- a burned one cools after `burnCooldownTicks` (30 s) out of sight without a break. One look and it begins again, and he never cools under the eyes of a watcher;
- somebody noticed is forgotten after `noticedDecayTicks` (4 s) out of sight, as before.

Until era 16 one count served both. Hidden time counted towards the burn: a glimpse after 30 to 39 ticks out of sight burned him on the first tick. And watched
time counted towards the cooling: a burned man under a camera was merely noticed 30 seconds later, and burned anew three seconds after. Inside a building the count towards a burn ends (era 20, below).
Neither number is in the view: the page shows the state, not a countdown. `test/sight_count.test.js`.

## AS BUILT — a patrol has a back (CE-1, 2026-12-29, era `sm-era-16`; D77/Q80)

- A street patrol faces the way it walks (`patrol.facing`, the four straight octants), from the first tick on. Standing, at a place it was called to or put
  out, it keeps the way it looked last. Called out or not, the rule is the same: what is drawn is what it sees.
- **Behind its back it has half its sight** (`detection.patrolBehindPct` 50, a starting value; 100 is era 15), before stance, cover, night and heat. Behind is whatever lies
  behind the line of its shoulders; level with them is not behind. `isBehind` in `engine/walk.js`, asked by `perceivedBy` alone.
- **It hears all round, and what a loud act does depends on no facing.** The ruling speaks of noticing; ears have no front, and a shot, a failed suppressor and a burn call out every
  patrol within `convergeRadius` whichever way it looks. So walking up behind one at MOVE in an alley is still heard at two cells.
- Cameras and the guards of a compound have a facing of their own and are as they were.
- The view sends `facing` for a patrol in sight. The page turns body and head, draws a point on its ring, and turns its triangle on the radar.

**From how many cells he is noticed, walking: in front / beside / behind.** Before, all three were the first number.

| | MOVE | MOVE, soft-soled boots | SNEAK | SNEAK, boots |
|---|---|---|---|---|
| Street, day | 6 / 6 / **3** | 6 / 6 / 3 | 5 / 5 / **2** | 5 / 5 / 2 |
| Street, night | 4 / 4 / **2** | 4 / 4 / 2 | 3 / 3 / **1** | 3 / 3 / 1 |
| Alley, day | 2 / 2 / 2 | 2 / 2 / **1** | 1 / 1 / **0** | 1 / 1 / 0 |
| Alley, night | 2 / 2 / 2 | 1 / 1 / 1 | 0 / 0 / 0 | 0 / 0 / 0 |

**The boots and the back together do not make a patrol harmless.** On a street the boots change nothing, before or after: it sees further than it hears. They count in an alley, where they
take MOVE behind it from two cells to one. Only SNEAK in an alley is unseen at any distance: at night from all sides, as before, and now by day from behind.

## To pin

`⚙ tune` every radius/window against the M5 battery — initial values copied
from Fireline alarm radii. (Patrol arrests ruled: D27.)

## The day-night cycle (Q45) — BUILT 2026-08-24 (DN-1); night 30% RULED (D63a)

The owner's direction: buildings light up at night; sneaking is easier in the
dark; safehouses offer "stay until nightfall"; paid cubby holes (cost 10,
ruled) hold you until dark. This section is the S03 half of the contract —
S09 carries the building actions (both BUILT: DN-1 here, WD-1 in S09).
As built: `lightPhase`/`sightPctAt` in engine/season.js; `dayNight
{dayTicks 10800, nightTicks 7200, nightSightPct 70}` in data/season.json —
a compressed 30-minute cycle; the WATCHER factor applies at exactly two
seams (`effectiveSightRadius`, `cameraCoversCell`) and, since AR-1, at the
indoor guards' sight through the same `sightPctAt`.

### The clock is DERIVED, never stored

`phaseOf(tick, season.dayTicks)` returns DAY or NIGHT plus a 0..1 progress —
computed from `state.tick` exactly like the season clock, so the four-places
rule never applies and dormancy jumps need no special handling. Proposed
shape: a game "day" of `season.dayTicks` (existing day length), split
`dayShare` (proposed 0.6) light / 0.4 dark. All numbers in `data/season.json`.

### What night CHANGES (detection)

One multiplier, applied where perception radii are computed:
`nightSightFactor` (proposed 0.7 — patrols and cameras see 30% shorter at
night; **the exact NN% needs the owner's ruling before build**). Rules:

- The factor applies to the WATCHERS (patrol perception, camera range), not
  to the agent's own fog sight — night helps the sneak, it does not blind
  the player.
- Heat, alarms and arrest thresholds are unchanged: night makes being seen
  less likely, not being caught less costly.
- The AI scorer must learn the factor IN THE SAME SLICE (a rule the actor
  does not know…): night shifts its risk pricing exactly as it shifts the
  player's.
- Determinism: the factor is a pure function of tick — batteries stay
  replayable; re-pin era baselines when the data version bumps.

### Client contract

The world visibly darkens/lightens (lighting tokens interpolated by phase —
lighting is art direction, D46: a `lightingNight` token set beside the
existing one); window density rises at night. The HUD shows the phase the
same way it shows the season day — derived, never sent (the client computes
phaseOf from view.tick and the ruleset it already has).

### AS BUILT — the clock and the watcher factor (DN-1, 2026-08-24)

`lightPhase`/`sightPctAt` in engine/season.js (derived from the tick, wraps
under dormancy); `data/season.json dayNight` = 18 min day / 12 min night
(compressed game time — a D11 deployment must see both phases), nightSightPct
70 (the ruled 30%). Applied in the TWO watcher seams and nowhere else:
`effectiveSightRadius` (base radius scaled before stance/cover adjustments)
and `cameraCoversCell` (range) — both read the one `sightPctAt`. The view
carries `night` + `phaseMille`; the client eases lighting between the night
tokens and the new `lightingDay` set and shows a DAY/NIGHT chip.
test/daynight.test.js pins the real promise: a patrol that sees you by day
MISSES you at night at the same distance. Still open from the draft: the
night-aware AI scorer (a battery question — night changes burn probability,
not any rule the AI must obey; the AI also does not USE the waiting actions
yet, same follow-up). The S09 waiting actions are BUILT (WD-1).

## Measured, 2026-08-30 (Q49 — owner playtesting)

Trying to photograph an alerted patrol failed four times, which surfaced a
number worth writing down: **a patrol on a cover tile at CALM heat effectively
sees about three cells.** `patrolSightRadius` is 6, HURRY adds 1, and
`coverSightPenalty` subtracts 2 per cover tier. Patrols then only go ALERTED
when a burn CONVERGES them (`convergePatrols`, called from `burnAgent`) — being
merely noticed does nothing to them.

That compounds with the standing playtest-9 note that drop zones deliberately
land ≥8 cells from any patrol: **early sorties can run their whole length
without the opposition registering at all**. The alerted-patrol marker (D66) is
built either way; this only decides how often a player sees it.

Not tuned. The owner is playtesting it directly (Q49), and this is exactly the
D42/D43 shape — a difficulty reading taken by feel against a system whose
numbers were never swept. If it does get folded into a battery, note that the
queued runs are **era 2**, not era 1: Q50 changed HQ placement and safehouse
density, so any comparison of patrol exposure across that boundary is comparing
two different worlds.

## In a sleeping city (S10, 2026-12-26, era `sm-era-11`)

The dormancy tick calms patrols as it cools heat: `alertTicks` runs down by the ticks slept,
and one that is through forgets where he was going. Nobody is in the city to be detected.
