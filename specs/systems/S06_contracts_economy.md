# S06 — Contracts & Economy

*Feeds: M4 (tier 1), M6 (tier 2–3) · Depends on: S01, S05 · Status: **AS BUILT** to `sm-era-20`; the first part is the design, where an AS BUILT section differs that section holds*

## Purpose

The D18 contract economy and the V1 contract types with their objective state
machines, tier gating, and rewards.

## Engine contract

Module: `engine/contracts.js` (adapted `mission.js`).

### The D18 economy (pinned algorithm)

- World pool target: `5 × playerSlots` contracts (16-slot world → 80),
  distributed across districts by trait weights (S01) and tiers.
- Regeneration: on completion/expiry, deterministic generator refills toward
  target (seeded PRNG, in-state).
- **Offers**: each deployed Firm sees exactly 5 offers on its board, selected
  from the pool filtered by (a) unlocked tier, plus **one greyed next-tier
  teaser row** with its reward visible (D29), (b) radius phase from HQ, (c)
  **disjoint assignment** — an offered contract is reserved to that Firm's
  board; no two concurrent boards share a contract. Reservation released on
  decline/evac.
- Accept: contract becomes `active(firmId)`; **max 2 active per agent** (D29).

### V1 contract types — objective state machines

| Type | Tier | Machine | Reward |
|---|---|---|---|
| Courier | 1 | pickup at A (`carry`) → deliver B. Fail: package dropped+lost on capture | resources |
| Surveillance | 1 | reach site → hold `N ⚙` ticks **unseen** (S03) → auto-complete | resources + intel (exact heat, D20, or rival tip) |
| Extraction | 1 | reach HoldingSite/guarded site → `rescue` contact (S04) → contact follows (regency follow) → reach HQ | resources; if target was own captured agent: agent back |
| Sabotage | 2 | reach site → `plant` (`⚙` ticks, hostile action → burns if observed) → leave radius before `fuse ⚙` → site disabled, district heat +2 | resources + map effect (site's function offline `⚙` ticks) |
| Acquisition | 2–3 | reach vault site → `crack` (`⚙` ticks) → `carry` item → deliver HQ | resources + tech nudge |

Radius phases (design doc): 0–8 / 8–20 / 20–40 cells from HQ gate tiers 1–3.
Tier unlock: `tierUnlocked` in ledger after `n ⚙` completions of current tier
(pacing verdict D19: median 3–4 deployments to tier 3).

### Rewards & risk premium

Base rewards per type/tier in `data/contracts.json`; heat 2–3 districts add
`riskPremium ⚙` (D20 table). Rewards → HQ cache (S05), bank on extraction.

### Expiry

Some offers carry `expiresTick` (real deployed-world time); expiry returns
them to pool regeneration. Dormancy refresh (S10) rewrites the offer pool.

## Ruleset data (`data/contracts.json`)

Pool multiplier (5/slot), offer count (5), type/tier stats, phase radii,
unlock counts, rewards, premiums, expiry windows.

## Fireline reuse

`mission.js` skeleton, sites, carry loop, POW-rescue loop → Extraction.

## Gates & fixtures

Headless scripted agent completes each type; economy census
(offered/accepted/completed/expired per type/tier); multi-seat headless test:
**boards disjoint** (V1 acceptance); battery: D19 pacing, no dominant type.

## AS BUILT (M4, 2026-08-04) — `engine/contracts.js`

Implemented: the D18 pool and disjoint reserved boards, D29 teaser row and
2-active cap, five objective machines, tier unlocks (D19), risk premium.
Rewards land in the HQ **cache**; only extraction banks.

**THE D18/D19 CONFLICT AND ITS RESOLUTION (Q30).** Boards came out empty:
phase 1 gates contracts to 0–8 cells from the HQ, but sites on a 64-cell world
sit ~18 cells apart. D18 promises five real options; D19 says work starts
close. On a sparse map these contradict. **The promise outranks the geometry** —
the offer builder fills from the radius phase first, then falls back to any
tier-appropriate contract, nearest first. The tier gate stays absolute; only
the distance gate softens. Phase radii also scale with world size so "phase 1"
means the same thing at 128 (D26).

**D41 (pacing by content, 2026-08-05):** surveillance is three separate passes;
sabotage plants a second charge at another site under the fuse; acquisition
delivers to a drop-off rather than home, because the vault alarms behind you;
and a **patrol window** blocks working an objective while a patrol is within 7
cells (since era 17 a stunned one does not count, below). Measured effect: AI sortie 0.4 → 2.3–4.5 min, deployment 1.3 → 8.3–16.4
min. Waiting for the window is meant to be the decision that fills the time.

**NOT implemented:** `siteAction` is only wired for the courier pickup path;
the other kinds progress from the per-tick stepper. `payBail` shipped (5h) and the
recovery contract for a held agent with D51 (S04). `siteAction` has no button
in the client and needs none: the stepper does the same on arrival. GIVE UP is
`abandonContract` (PL-0b, S12). Board and running list say CONTESTED and how many rivals.

## Letting go of a job (2026-12-26, era `sm-era-11`; D81/Q115, Q118)

A job ends for somebody before it is done in three ways: he gives it up (`abandonContract`), a
rival finishes a contested one first, or he flies home with it (S05). All three use one
function, and nothing of the job stays with him.

- **Progress is gone**: stage, clocks, legs, burns. Whoever takes it next begins at the start.
  Until era 11 the next one inherited, for instance, two of three observation passes.
- **Goods of that job fall where he stands**, with the event `carryDropped`, as they do when he
  goes down (S04). Nobody can pick them up; packages on the ground come with WH-3. The job starts
  over, so its goods are at the site again; a compound's asset is there to be taken, as after a
  takedown (S17). Goods of another job stay in his hand (**Q123**).
- **A recovery stays with its Firm** (D51): back on that board, first in the list. Given up after
  the man is free, it is over.
- There is no penalty but the time.

**A contested job has a record of progress per Firm** (`contract.runs`, `engine/jobs.js`): stage,
clock, legs, burns, grace, and the sites, because sabotage goes on to its second one. Whoever
reads or changes progress asks `jobOf(contract, firmId)`; for an ordinary contract that is the
contract itself. `contract.stage` of a contested one says only whether anybody has it.
Until era 11 there was one progress for all, only the first taker's agent could move it, and a
second taker set him back to the start.

- The first to finish is paid. The others get `contractLost`, without the winner's number (8g).
- One who fails (custody too long, post left, caught in the blast) or gives up is out, and the
  others go on. When the last one fails it is over; when the last one gives up it is as new.
- The two places of an offer (`contestedBy`) are free again when a Firm leaves the city. They
  were taken for good, so after a few sorties contested jobs lay in the pool for nobody.
- Both on one site at the same tick: whoever took the job first is counted first.

## The goods of a compound come back (2026-12-26, era `sm-era-12`; D82/Q122)

An extraction needs the goods in the compound of its site (S17), and they were there once a season: whoever
took the next job at that site could not do it. Now **they are there again as soon as an extraction
job for that site lies on a board and nobody has taken it** (`restock`, at the end of `rebuildOffers`).

- While the only job for them is under way they are not: they are with whoever took them. In a contested one the second Firm finds nothing.
- When whoever has them goes down they are in their place at once (era 15, S04).
- They come back earlier in two more cases, both since era 13 (below): for his own second job at the
  site once the first is delivered, and when he has lost them and begins again.
- An AI operative on the spot with empty hands gives the job up and leaves (S07).

## Done with the goods, one load for one job (2026-12-28, era `sm-era-13`; D83/Q133)

A job used to be paid at its end whether he still had anything to bring or not: bail put him at the HQ
at once and the job was done, and one load did two jobs at one compound. `engine/goods.js` says whose a load is;
contracts, compounds, the view and the AI ask it.

| The job | Its goods | Complete |
|---|---|---|
| Courier, acquisition | what he picked up for this job | at the second site, in his hands |
| Extraction | the goods of that compound; for the job that is on its way home with them | at the HQ, in his hands |
| Recovery | the man himself, who walks | at the HQ, when the man is not in custody |
| Surveillance, sabotage, defend | none | as before |

- **On the way back without them the job goes to its first step** (event `goodsLost`), as soon as he is on
  his feet: after a rescue, and after bail within D40's window. A compound has its goods again then. Burns stay counted.
- **Hands hold one load.** With the goods of a job in them he picks up nothing else: a parcel stays, a vault
  and a holding cell do not begin, a compound's goods stay in place. `handsFull` in the view's active row, `hands_full` as
  a refusal of the site button. A load that none of his jobs asks for he puts down (**Q157**).
- **The page speaks of the job whose goods he has** (`jobAtHand`), and the AI goes on with that one first.
- **A recovery whose man is out already is over**, taken or only offered (`recoveryOver`): it could be
  finished, for money, after bail. Caught again before they are home, the man is owed again, at the
  holding site where he is then.

## A burn of his own making (era `sm-era-13`; D86/Q146)

D39 takes Recognition for burns during a job, and counted those of the world tick only. A burn by an order
counts too now: a loud shot, a takedown that was seen coming. Once, against whoever did it, and not when he was
burned already.

## A charge wants its man, and debts beside the board (2026-12-28, era `sm-era-14`; D90/Q158, Q159)

- **A sabotage charge is planted only while he is at the site** (within one cell, or inside its compound). Gone, the count begins
  again, as at a vault: a pause would let him plant it in slices between two patrols. Each charge counts for itself, one that is planted stays planted.
- **Rescues stand beside the five jobs, not among them**, for people and AI Firms: `rebuildOffers` fills up to five ordinary
  ones whatever is owed. They still come first (D51). `board.contracts[].recovery` says which they are, and the page calls them by another name.
- **Where a job wants him has one answer**, `goalCellOf`: the AI walks there, and the view hands it to the page (`active[].goalX/goalY`).
  The page had worked it out for itself: an acquisition on its way back pointed to the HQ instead of the drop-off, a rescue nowhere.

## A stunned patrol is not near (2026-12-29, era `sm-era-17`; D94/Q175)

`windowOpen` leaves out a patrol that has been put out with the disruptor (`isDisrupted`, S04) for as long as it lies there. When it is up again it counts
again. The window is asked at the end of the 60 seconds, not all through them: whoever has done his minute beside a patrol that stays puts it out then, and the
charge is planted the same moment. So a site whose round never leaves the seven cells (24 of 317, S07) can be worked by whoever has a charge left in the disruptor (three, S04).
Sabotage alone asks for the window. AI Firms carry no disruptor, so no reading of theirs moves by it.

## Five jobs for everybody (RL-2, 2026-12-30, era `sm-era-20`; D18)

- **What is owed for men in custody takes no place in the pool.** `refillPool` counts work only. The jobs of 40 men in custody had eaten half of it.
- **Nobody has fewer than five.** The pool is one for everybody, and the higher tiers in it are nothing to a newcomer, so with many Firms in the city it ran out of work he might take. When a board is short
  after both rounds of `rebuildOffers`, jobs up to that Firm's tier are made for it until it has five. They stay in the pool when it leaves, so it can be larger than its target, by five for each Firm at most.
- A job for a man who has been let go (S04) is gone at once, from the pool, every board and whoever was on it (`dropRecovery`).

## To pin

`⚙ tune` everything listed — all in data, battery-verdicted. (Teaser row and
max-2-active ruled: D29.)


## AS BUILT — pricing and the D19 measurement (2026-08-05)

Rewards are priced by EFFORT, not flavour. The first table was not: surveillance
paid 40 for 3600 ticks of standing still while extraction paid 120 for no work
at all, so extraction strictly dominated and surveillance fell to 1.8% of
contracts taken. Work is converted to cell-equivalents at the Move rate
(256 units per cell, baseSpeed 9, so ~28 ticks per cell) and priced against
distance in the same currency.

**Extraction gained `secureTicks`.** It was the only type with no work stage:
step on the cell and the contact was yours. That made it both the least
interesting type to play and the cheapest way to earn.

**Two bugs the battery found**, both cases of a rule the actor did not know:
acquisition completed 0.0% of the time because `ai_firms.targetCellFor` sent
non-courier contracts home while D41 had moved the delivery to a drop-off site;
and sabotage's second leg kept the original `siteId`, so a "second charge
elsewhere" was planted in the same square.

**How D19 is measured (see Q37).** Raw completion share cannot answer "is any
type dominant":

- a SHORT contract finishes more often per unit time whatever anyone prefers, so
  completion share over-reports it;
- tier gating means a tier-1 Firm only ever sees the three tier-1 types, and
  uniform choice among three is 33.3% — already at D19's 35% ceiling.

`debugging/analyze_pacing.py` therefore reports offered / accepted / completed
share plus a **preference ratio** (accepted over offered; 1.0x = taken exactly
as often as shown). Caveat recorded in the tool: "offered" samples board
residence, and a popular contract leaves the board sooner *because* it was
taken, so the ratio overstates popular types. Direction and ordering are solid;
the multiplier is not.

Final state after the pass: extraction 1.43x over-chosen, surveillance 0.80x,
sabotage 0.89x, courier 0.79x, acquisition 1.47x.

**Era-2 re-measure (2026-08-30, n=300), and D42 vindicated.** With M8 opposition
built, extraction fell **1.43x -> 1.03x, dead neutral, with its reward never
touched**. That is D42's whole argument, measured: the lever was difficulty, not
price. Surveillance rose to 1.62x and courier read 0.17x.

**D69: courier's 0.17x was NOT a preference problem — it had never been priced.**
D53 levelled pay-per-effort at a common **0.115 per WORK-tick**. Courier has
**zero work ticks**, so that pass computed nothing for it and its 69 survived
from before effort-pricing existed. Meanwhile the AI scorer charges
`1 + distance + workCells`, where distance is Manhattan HQ->site **plus the
second leg** — and courier is one of three two-site types (median total 62-63
cells against 29-31 for one-leg work). Longest journey in the game, smallest
purse, last on every board the AI ever saw.

**The rule this establishes: effort is WORK plus TRAVEL, and a type whose effort
is entirely travel must still be priced.** Courier goes **69 -> 110**, derived
rather than chosen: its ~34-cell second leg above the one-leg baseline every
type walks, at 28 ticks/cell, at D53's own rate. It lands mid-pack (score ~440,
beside extraction's 429) and never top. Nothing was cut, so D42 stands.

**Open (Q53): acquisition and sabotage walk the same unpriced second leg**
(~+107 each at the same rate). Deliberately not acted on — it would make them
the top two contracts, needs its own battery, and D42 protects those two
specifically. Revisit with the opposition retune, where they are meant to get
harder anyway.

**RULED (D42, Q37): stop here. Do not tune extraction or acquisition rewards
further.** They are not mispriced, they are under-opposed — both are meant to
get harder as a season progresses, and the opposition that will make them
dangerous does not exist yet. Cutting their payout now only has to be undone
once a contested extraction can go wrong. Effort-pricing stands; difficulty
goes in `S16_opposition_security.md`.

**D43:** D19 is judged on the preference ratio, not raw share, and its ceiling
is deferred until opposition exists. A mix measured against absent difficulty is
not a verdict.

**The reward table and the progression curve are one system.** Every reward
change moved "deploys to tier 3" in or out of its 3-4 band; check both whenever
either moves.

## A post in deadlock, and whose door it is (2026-12-29, era `sm-era-15`; D92/Q164)

- **A contested post ends.** While a rival is within `breachRadius` (3) the hold stands still, as before. After `defend.deadlockTicks`
  (1800, three minutes) without a break the job is over for that Firm: `contractFailed`, reason `deadlock`, no pay, nothing off its
  standing, recognition or tier.
- **The count is not summed up**: with nobody there for one tick it begins again from nothing, and what he has of his hold is kept. So
  passing by costs him time and never the job, and whoever wants to end it has to stand there for the three minutes.
- **Two who hold posts against each other are out on the same tick**, whoever came first; otherwise the later one would win by it.
- A post nobody of the Firm stands at, because he is down or in custody, is not contested.
- **Both are told**: the defender by `defenceBreached` (with `ticks`) and the failure, the rival by `postContested` and `postDeadlocked`, which
  name the site and never the job. `defenceNoticed` (police drawn to the post) goes to the Firm that holds it.
- **Where two sites lie side by side** `compoundAt` in `engine/areas.js` says whose compound he goes into: the site where a job of his is done inside, then
  the nearest, then the lowest id. `view.compoundHere` tells the page the same. And whoever is inside one compound is not at the site next door:
  no clock of a job there runs.
- New on a job, hashed, for each Firm in a race: `breachTicks` and `timesTaken` (how often its man was taken prisoner on it, S07). Both are gone when it goes back to the pool.
- Given up, a job goes back as always: its goods fall, no standing is lost, and it lies in the pool for anybody, the same Firm too.
- An offer says where it begins (`goalX`, `goalY`), for a man who is owed the Holding Site he is in.
