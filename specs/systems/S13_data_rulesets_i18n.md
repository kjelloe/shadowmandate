# S13 — Data, Rulesets & i18n

*Feeds: M0, then every milestone · Depends on: — · Status: pinned*

## Purpose

Numbers live in data, never in engine code (stack rule). This spec pins the
`data/` layout, versioning, and the i18n regime, so M0 can strip and re-seed
the firepower data tree correctly.

## `data/` layout (pinned)

| File | Owns | Spec |
|---|---|---|
| `data/citygen.json` | world sizes, districts, sites, drop zones | S01 |
| `data/terrain.json` | tile movement/cover modifiers | S01/S02 |
| `data/agents.json`, `data/vehicles.json` | speeds, stances, noise, cargo | S02 |
| `data/detection.json` | radii, windows, heat table | S03 |
| `data/combat.json` | items, conditions, capture, bail | S04 |
| `data/hq.json` | perimeter, evac timers, beacon radius | S05 |
| `data/contracts.json` | D18 economy, types, tiers, rewards | S06 |
| `data/ai_firms.json` | personalities, thresholds | S07 |
| `data/standoff.json` | timer, distances, pact | S08 |
| `data/buildings/*.json` | dialogue trees, shop catalogs | S09 |
| `data/firms.json` | 16 curated Firm names, one for each Firm of a world (the id is the place in the list; names are not translated), palettes, doctrines (names only in V1) | 01 |
| `data/season.json` | season length, slots, day and night, street attacks, grace and fight windows, population band | S10, S11, S04 |
| `data/security.json` | alarms, cameras, beams, junctions, credentials, raids | S16 |
| `data/areas.json` | compounds: size, guards, terminals | S17 |
| `data/civilians.json` | ambient crowd: density, where it strolls, fleeing | S17 |
| `data/pace.json` | **how fast everybody on the street walks who is not an operative**: one block, change it and nothing else | S02 |
| `data/upgrades.json` | what the vendor's three upgrades change | S09 |

- Ruleset is **versioned**: `data/ruleset.json` manifests the set with a
  version string + content hash; server and replays name the ruleset version
  (firepower doctrine — era discipline).
- Loading: `engine/state.js` receives the parsed ruleset as an argument; the
  engine never reads files.
- All numbers marked `⚙ tune` across S-specs live here — tuning commits touch
  only `data/` and re-pin battery baselines, never engine code.

## i18n (pinned)

- `client/i18n/en.json`, `client/i18n/no.json` — key-identical, enforced by
  test (missing key in one locale = red suite).
- Key namespaces: `ui.*`, `dialog.*` (S09), `contract.*`, `debrief.*`,
  `splash.*`, `site.*` (the seventeen places a site can be, as in the middle of a sentence: small letters, the page makes the first one large) and
  `in.*` (a district with its preposition) (IN-4). Dialogue/data files reference keys, never literals.
- D8 guard: suite greps all catalogs, data, client, engine for `syndicat`
  (case-insensitive) — zero hits allowed outside `specs/` history docs.

## Gates

M0: layout exists with firepower-derived seed values where reused; ruleset
manifest hash test; i18n parity test; D8 grep test. Every later slice adds
its keys here first.

## Era 26 (2027-01-02) — the current ruleset

`data/ruleset.json` is **`sm-era-26`** (slice GI-2: D108/Q244, Q245): whoever is in a compound is off the street in every rule (S17), and guests behind a wall are no company (S03). No new number; `companyNeedsLine` is gone from `data/areas.json`, and no new text: the refusals say `agent_inside_area`.
Before it `sm-era-25` (slice GI-1): what an audit of the guests found (S17, S04). New numbers in `data/areas.json`, `guests`: `stayTicks` 600, `refillTicks` 600 to 1800.
Before that `sm-era-24` (IN-6c: D107/Q240): which place a site is depends on older sites only (S17).

## Era 23 (2027-01-01)

`sm-era-23` (slice IN-8: D104). Rules in S17, S03 and S04, the reading in S14.

| File | Key | Change |
|---|---|---|
| `areas.json` | `guests` | new: hours by place, how many, paces, rests, what they notice, the cover |

New state: `areas[].guests`, `guestsDue`, `nextGuestId`. New events: `guestAlarmed`, `guestStunned`; `areaAlarm` has `by: "guest"` when it was one. `useItem` takes a `guestId`. The view has `sites[].open`,
`areas[].guests` and `areas[].amongGuests`. A save of era 22 is put aside as S10 says; bank, tier and paid upgrades stay.

## Era 22 (2027-01-01)

`data/ruleset.json` was `sm-era-22` (slice IN-6b: D105/Q232, Q233). Rules in S16 and S17, the reading in S14.

| File | Key | Change |
|---|---|---|
| `areas.json` | `plans.shop`, `plans.bank`, `plans.metro`, `plans.serverhall` | new, as the three of era 21 |
| `areas.json` | `officeRounds` | new: the guards' way through the shared office plan, which was the ring around it |

No new state and no new event. A save of era 21 is put aside as S10 says; bank, tier and paid upgrades stay.

## Era 21 (2026-12-31)

`data/ruleset.json` was `sm-era-21` (slice IN-6: D101/Q212). Rules in S16 and S17, the reading in S14.

| File | Key | Change |
|---|---|---|
| `areas.json` | `plans.office`, `plans.club`, `plans.restaurant` | new: 14 `rows` of marks and the guards' `rounds` |

No new state and no new event: a plan follows from the site, as before. A save of era 20 is put aside as S10 says, because whoever stood in an office could stand in a wall; bank, tier and paid upgrades stay.

## Era 20 (2026-12-30)

`data/ruleset.json` was `sm-era-20` (slice RL-2: D100/Q196, Q197, D98/Q192, D18, D20). Rules in S03 to S07 and S10, the readings in S14.

| File | Key | Change |
|---|---|---|
| `ai_firms.json` | `personalities[].abortAtBand` 1, 2, 2 | instead of `abortAtHeat` 3, 4, 5: the band, not the number |
| `ai_firms.json` | `market.looksOneIn` 4 | new (Q192) |
| `ai_firms.json` | `nightfall.spreadTicks` 600, `oneIn` 30; `ring.oneIn` 4 | new, starting values; they were beats in the code |
| `ai_firms.json` | `patience.waitTicks` 9000, `waitOneIn` 45 | new, starting values: a gap between the patrols that does not come (S07) |

New hashed state, none of it positional: `agent.heldSince`, `hq.looks`. New event `operativeLetGo`; the refusal `no_agent_available` is `no_place_left` now. That there are four men to a Firm is a constant (`MEN_PER_FIRM`), because the
places are. A save of era 19 is put aside as S10 says; bank, tier and paid upgrades stay.

## Era 19 (2026-12-30)

`data/ruleset.json` was `sm-era-19` (slice AI-3: D95/Q182, D68, D98/Q191). Rules in S07 and S11, the reading in S14.

| File | Key | Change |
|---|---|---|
| `ai_firms.json` | `disruptor.oneIn` 8 | new, starting value |
| `ai_firms.json` | `surrender.oneIn` 65 | instead of `maxTicks` 1500; as many as before are found and not surrendered |
| `ai_firms.json` | `patience.boardOneIn` 90 | new, starting value |
| `ai_firms.json` | `decisionCadence` 10 | the same number, now an average and not a beat |

`firm.aiOffset` is gone from the hashed state; `seatFirms` (63) takes `dice`, four whole numbers, instead of `offset`. A save of era 18 is put aside as S10 says; bank, tier and paid upgrades stay.

## Era 18 (2026-12-30)

`data/ruleset.json` was `sm-era-18` (slice SL-1: D75/Q75, Q78). Rules in S03 and S04, the reading in S14. No number changed, no new state, no new command. The era is new because the same
commands give another city: a save of era 17 is put aside as S10 says; bank, tier and paid upgrades stay.

## Era 17 (2026-12-29)

`data/ruleset.json` was `sm-era-17` (slice AI-2: D91/Q161, D94/Q175, D95/Q181/Q183, and a repair of S03). Rules in S07, S06, S04 and S03, a reading of 300 cities in S14.

| File | Key | Change |
|---|---|---|
| `ai_firms.json` | `personalities[].wants` | new: which upgrades, in which order; all three must be in every list (D68) |
| `ai_firms.json` | `personalities[].keepsBack` 200, 150, 120 | new: what is left in the cache after a purchase; never below the cheapest pass |
| `ai_firms.json` | `market.detourCells` 24, `counterDecisions` 6 | new, starting values |
| `combat.json` | `items.disruptor.charges` 3, `refillTicks` 1200 | new; `refillTicks / charges` must be a whole number, and more than `stunTicks` (Q183) |

New hashed state on an operative, neither of it positional: `inSight` (S03) and `disruptorFullTick` (S04). No new command; one new refusal, `no_charge`. A save of era 16 is put aside as S10 says; bank, tier and paid upgrades stay.

## Era 16 (2026-12-29)

`data/ruleset.json` was `sm-era-16` (slice CE-1: D75/Q62, D77/Q80). Rules in S02 and S03, a reading of 300 cities in S14.

| File | Key | Change |
|---|---|---|
| `pace.json` | `patrol.round` 6, `alerted` 14 | new file; they were literals in `agents.js`: a cell every 3 ticks (85 a tick) and every 2 (128) |
| `pace.json` | `civilian.stroll` 4–5, `running` 11–12 | instead of `civilians.walkEveryTicks` 4 and `fleeEveryTicks` 2 (64 and 128 a tick), which are gone |
| `civilians.json` | `fleeHoldTicks` 50 → 100 | the same ten seconds: it was counted in steps of two ticks, now in ticks |
| `detection.json` | `patrolBehindPct` 50 | new, starting value (Q80) |

New hashed state, `offX` positional: `offX`, `offY`, `facing` on a patrol; `offX`, `offY` on a passer-by. A save of era 15 is put aside as S10 says; bank, tier and paid upgrades stay.

**To change the pace after a playtest:** the numbers in `pace.json`, a new `version` in `ruleset.json`, `npm test`. Nothing else holds a copy.

## Era 15 (2026-12-29)

`data/ruleset.json` was `sm-era-15` (slice FX-1: D92/Q163 to Q166, D91/Q160). Rules in S04 to S07. A reading of 300 cities in S14.

| File | Key | Change |
|---|---|---|
| `detection.json` | `arrest.downedTicks` 1200 | new, ruled (Q163) |
| `contracts.json` | `types.defend.deadlockTicks` 1800 | new, ruled (Q164) |
| `ai_firms.json` | `patience.timesTaken` 2, `jobTicks` 36000, `siteTicks` 6000 | new, starting values |
| `ai_firms.json` | `surrender.minTicks` 300, `maxTicks` 1500 | new, starting values |

New hashed state, none of it positional: `firm.staysAway`; `breachTicks` and `timesTaken` on a contract and on each record of a race. New command
`surrender` (49). New events `postContested`, `postDeadlocked`. A save of era 14 is put aside as S10 says; bank, tier and paid upgrades stay.

## Era 14 (2026-12-28)

`data/ruleset.json` was `sm-era-14` (slices UP-1 and WH-3a: D75/Q64, Q77, D76/Q85, Q86, D80/Q107, Q109, D81/Q116, D83/Q134, D90/Q158, Q159).
Rules in S04 to S09. A reading of 300 cities in S14.

| File | Key | Change |
|---|---|---|
| `upgrades.json` | `sneak.moveNoiseRadius` 1, `carry.speedMul` 256, `jammer.cameraReachPct` 80 | new |
| `combat.json` | `downed.rescueTicks` 30, `downed.captureTicks` 25 | unchanged; have a reader now |
| `detection.json` | `standoffDamage` 55 | gone |
| `standoff.json` | `pactBreakReputation` 8 | new |
| `ai_firms.json` | `hands.rescueCells` 10, `hands.captureCells` 2 | new |

New hashed state, none of it positional: `agent.handsOn`, `handsTicks`, `caughtId`, `firm.leadId`; `firm.upgrades` is hashed by name, it was
by number (SV-4: a person's Firm has them from the ledger at every start, S10; no era). `useItem` and `takedown` name their target. New events `handsStarted`, `handsStopped`, `pactBroken`; `standoffCombat` hurts nobody. New refusals
`which_target`, `target_down`, `hands_on_him`.

## Era 13 (2026-12-28)

`data/ruleset.json` was **`sm-era-13`** (slice RL-1: D83/Q132–Q134, D86/Q144, Q146, D87/Q151): the loop of rescues and what
was ruled to go with it. Rules in S04, S05, S06, S07 and S09.

| File | Key | Change |
|---|---|---|
| `ai_firms.json` | `recoveryPriority` | 2 → 1 |
| `ai_firms.json` | `burned.hides`, `burned.givesUp` | new, 1 and 3 burns on one job |

New hashed state: `hq.looterId`. New events `goodsLost`, `recoveryOver`; new refusals `hands_full`, `all_known`.

## Era 12 (2026-12-26)

`data/ruleset.json` was **`sm-era-12`** (D82/Q122): four faults repaired before the baseline of HS-1.
Rules in S05, S06, S07 and S16. No tuned number changed, `security.raids.chancePct` is obeyed for the
first time, and there is no new state.

## Era 11 (2026-12-26)

`data/ruleset.json` was **`sm-era-11`** (D81: Q113, Q114, Q115, Q118, Q120), everything that changes
outcomes and had to land before the baseline of HS-1. Rules in S04, S05, S06, S07 and S10.

| File | Key | Change |
|---|---|---|
| `ai_firms.json` | `deployment.pauseMinTicks`, `pauseMaxTicks` | new, 600 and 6000 |

New hashed state: `contract.runs`, in the place of `contenders`, and `firm.shieldUntil`. New server
command `fallAsleep` (65). The ledger is version 5 (tokens hashed, S10), which needs no era.

## Era 10 (2026-12-25)

`data/ruleset.json` was **`sm-era-10`** (SV-2, the world survives a restart; D80/Q108). HQ ids
are never used twice, and an agent slot is emptied when its agent leaves (S05). New hashed
state: `nextHqId`, and `nextRaidId`, which was never hashed. New server command `resume`
(64, S10). No tuned number changed; `server.json` has `saveSeconds`.

## Era 9 (2026-12-25)

`data/ruleset.json` was **`sm-era-9`** (SV-1, nobody can tell a person's Firm from an AI's;
D80/Q106). Rules in S07 and S11. New hashed state: `firm.aiOffset`, and `firm.nameId` of a
Firm nobody has played yet. No number in the data changed; `firms.json` has a sixteenth
name. A world of `spawnAiFirms` plays exactly as in era 8, only its hashes move. On a
server the same `SEED` gives the same streets as before and other contracts.

## Era 8 (2026-12-25)

`data/ruleset.json` was **`sm-era-8`** (WH-1c, no grace out of a fight; D77/Q89).
Rules in S04. New hashed state: `firm.fightUntil`.

| File | Key | Change |
|---|---|---|
| `season.json` | `fightWindowTicks` 100 | new |
| `season.json` | `population.busyPct` 50, `population.updateSeconds` 600 | new with WH-1e, **no era bump**: the server reads them, the engine does not (S11) |

Era-7 baselines are void. None had been measured. The last battery ran on era 3, so
**no era from 4 to 9 has a baseline**.

## Era 7 (2026-12-25)

`data/ruleset.json` was **`sm-era-7`** (WH-1b, street guard; D75/Q63, D76/Q86).
Rules in S04 and S05. New hashed state: `state.streetAttacks`,
`firm.protectedUntil`.

| File | Key | Change |
|---|---|---|
| `season.json` | `streetAttacks` `"on"` | new; a server overrides it with `STREET_ATTACKS` |
| `hq.json` | `landingProtectionTicks` 600 | new |

Era-6 baselines are void. None had been measured.

## Era 6 (2026-12-25)

`data/ruleset.json` was **`sm-era-6`** (WH-1, in the hand; D75). Rules in S04 and
S08. New hashed state: `agent.drawn`, `standUntil`, `retreatUntil`. All values
are the starting values of `specs/10` section 6 and wait for a playtest.

| File | Key | Change |
|---|---|---|
| `combat.json` | `items.sidearm` | `range` 4 → 2, `damage` 45 → 25, `ticks` 10 → 8 |
| `combat.json` | `items.disruptor.range` | 3 → 2 |
| `combat.json` | `items.*.needsDrawn`, `standTicks` | new |
| `combat.json` | `hand.drawTicks` 2, `hand.holsterTicks` 1 | new |
| `standoff.json` | `noPursueTicks` 100 | unchanged; has a reader now |

Era-5 baselines are void. None had been measured.

## Era 5 (2026-12-25)

`data/ruleset.json` was **`sm-era-5`** (WH-0, honest weapons). **No `data/` value
changed**: `items.*.ticks` got its reader, shots need a line, withdrawals land on
the street, and `agent.itemReadyTick` is new hashed state. See S04 and S08.

## Era 4 (2026-08-31)

`data/ruleset.json` was **`sm-era-4`** (D74). **No `data/` value changed** — the
bump is for an ENGINE behaviour change plus new hashed state, which is exactly
what the era version exists to separate between hosts.

The sensor beam is **edge-triggered**: it fires when an agent ENTERS it rather
than every tick they stand in it. `beam.inside` is new hashed state (both twins,
deep-copied in `copyState` and `mirrorState`) recording who was tripping it last
tick — *inside AND live*, so an agent who waits out the dark window and is still
there when the beam returns is still tripped.

**Measured effect: `beamTripped` 1687 → 36. Measured NON-effect: everything
else.** It did not fix the 36% of worlds that never reach tier 3, which is what
it was built for — `raiseAlarm` is idempotent while an alarm is live, so the
repeat trips were never causal. Recorded here so nobody reads era 4 as "the
release that fixed the spiral". See D74.

**Era-3 baselines are void by discipline**, though the practical difference is
small: outcomes on eight probed seeds were byte-identical, and the only measured
change is event volume. Re-pin rather than reason about which seeds might differ.

## Era 3 (2026-08-30)

`data/ruleset.json` is **`sm-era-3`** (D69). Two behavioural changes, neither of
them worldgen, so the CITY is unchanged and no fixture re-pin was needed — the
microscope fixture is a rendered map and neither a reward nor a version string
moves it. Era-2 **progression** baselines are void all the same, because both
changes alter what a sortie is worth:

| File | Key | Why |
|---|---|---|
| `contracts.json` | `types.courier.reward` 69 → 110 | D69(a). Completes D53 rather than revisiting it: D53 priced a common **0.115 per WORK-tick** and courier has none, so it was never priced at all, while the scorer charged it two full legs of travel. Derived from its ~34-cell second leg at D53's own rate. Nothing cut, so D42 stands |
| *(ledger, not `data/`)* | `completedThisTier` persisted | D69(b). Partial tier progress was discarded on extraction — a penalty on the core loop, and invisible to a continuous-run battery |

`unlockCompletions` is deliberately **unchanged** pending a clean era-3 reading
(D69c). The version is hashed in both twins (D65), so two hosts on different
eras cannot agree by accident — verified by mutation: changing it moves the
state hash.

## Era 2 (2026-08-28) and the keys added since

Era 2 was a WORLDGEN change (Q50:
safehouse density and HQ placement), so every `sm-era-1` baseline is void — at
zero cost, because the era-1 batteries were queued and had not run. The queued
pacing-300 and patrol-3/4 runs now define era 2.

New tuned numbers, each with its note in the data file:

| File | Key | Why |
|---|---|---|
| `citygen.json` | `buildings.safeHousesPerDistrict` 1 → 8 | Q50. One per district is four per CITY; with four rivals deployed 51% of drops got no building at all. Also multiplies informant doors — intel is more CONVENIENT to reach, not cheaper |
| `hq.json` | `landingSearchRadius` | Secondary comfort bound; ships permissive because the district rule does the honesty work |
| `ai_firms.json` | `redropDebtFloor` | How far into reputation debt an AI will go rather than fold. Integer by doctrine — the first version scaled it by `riskWeight` and tripped the no-floats guard |
| `areas.json` | (unchanged) | Compound DIMENSIONS deliberately not touched: playtest 13's apparent-size complaint was the camera, and changing a tuned number would have voided baselines for no measured reason |

**i18n**: key-identical pairs, and since PL-0b no line that nobody can see and no hint at a
key the page does not listen to (`test/i18n_used.test.js`; 36 lines went). A key put
together in code has to be listed there with where its last part comes from. Three more
guards matter beyond parity:

- **Every refusal has a sentence** (`reject.*`): `test/client_hand.test.js` reads the
  reasons from the engine's and the server's code, with a list of those a player
  cannot get and why.

- The **legend labels are built at runtime** from token names, so the standing
  `t("...")` source scan would never see them — `test/client.test.js` asserts
  every legend key exists in BOTH catalogs, derived from `tokens.marks`.
- **A rendered string is not a data structure.** The City Info standing row is an
  interpolated entry, and `t()` fills a missing arg with an EMPTY STRING — so a
  dropped interpolation leaves a hole, not a visible `{0}`. The `ui` gate reads
  that row and asserts it keeps its numbers; a unit test that formats rows with
  its own helper stayed green under mutation, because it was not reading the
  renderer.
