# S14 — Testing & Validation

*Feeds: M0 and every gate · Depends on: — · Status: pinned (doctrine inherited)*

## Purpose

The layered gate system, retargeted from firepower. Each layer catches what
the layer below can't; every plan-version1 milestone gate maps onto these.

## Layers

1. **Unit tests** — per engine subsystem, `node --test`, no deps.
2. **The pinned fixture** — M0 re-pins firepower's 1A pattern for Shadow
   Mandate: a fixed command script with every intermediate hash, duplicated
   hash function in the test (two-file conscious change), re-pin tool with
   event-drift abort. New subsystems land hash-inert; silent state changes
   preferred for routine ticks.
3. **Headless sim campaigns** — the standard gate: 5 pinned seeds × 12–16k
   ticks, outcome + systems-fired census. **Every gameplay slice ends here.**
4. **Batteries** — `tools/sm_worldday.mjs`: one CSV row per simulated world-day,
   including D11/D19 pacing columns. The lane runs through git (below;
   `batch/README.md`). The worker refuses red suites, names its commit in every
   result, and reports failure as loudly as success.
5. **Client smoke + UI acceptance** — Playwright/SwiftShader per S12.
6. **Server tests** — real ws clients per S11; poll-waits only.
7. **(V3) twins gate** — dormant until the Roblox decision.

## Battery metric set (V1 — pinned columns)

Per world-day row: contracts offered/accepted/completed/expired (per type,
tier); burns per deployment; heat trajectory (max, time≥4 per district);
captures, bails, re-drops, rescues; cache banked vs lost; raid attempts /
successes; standoff count + outcome distribution; AI Firm rep spread;
deployment length distribution (D11 check); deployments-to-tier-3 (D19 check).

## Fairness instruments

- **Mirror**: world reflection must mirror every positional subsystem — HQs,
  contract sites, patrol routes, holding sites, buildings. The transform is
  maintained code (firepower lesson: a new positional system that the mirror
  doesn't learn silently voids every mirror battery).
- **Firm-swap**: AI personality assignment swapped across seeds to separate
  personality strength from seed geometry.
- Verdict rules: never tune or convict on 5 seeds; n=300+ decides; era
  discipline — baselines re-pinned per ruleset version (S13), old numbers void.

## Standing invariants (suite-enforced, every run)

No entity-deletion events (D6); no floats/`Math.random`/wall-clock in
`shared/`+`engine/` (the only clock entry is `dormancyTick.elapsedMs`); view
payload assertions (fog, D18 offer privacy, D20 heat intel); i18n parity; D8
"syndicat" grep; copyState deep-copy audit for each new nested state.

## Probe library

`debugging/dbg_*.mjs` one-offs kept forever; instrument-first doctrine —
verify a probe's event-field names against the reducer before trusting zeros;
config self-checks print what war 1 actually starts with.

## Milestone gate map

M0 fixture+layout · M1 probe corpus (S01, both sizes) · M2 detection census ·
M3 loop e2e (headless+browser) · M4 economy census + disjoint-boards test ·
M5 AI campaign + first battery · M6 pacing battery + dormancy replay · M7
full acceptance + native perf (WSL Playwright is correctness-only; FPS via
`tools/perf_native.ps1`).


## The fixture coverage hole (found and closed 2026-08-05)

`fixture.test.js` builds its world with `createInitialState({seed, size})` — no
ruleset, no city. That world has no sites, no buildings and an empty contract
pool, and because hashing is deliberately **hash-inert for empty collections**
(an empty list writes no bytes, so fixtures do not churn as the game grows),
none of the contract or site code in `engine/snapshot.js` or its deliberate twin
`test/fixture_hash.js` was ever executed by the paired-hash test.

So the project's strongest guarantee had a hole exactly where the paired-hash
rule was supposed to bite: add a field to one hasher's contract writer, forget
the other, and every test stayed green.

`test/fixture_populated.test.js` closes it by running the same comparison
against a fully populated world. It **pins no hashes on purpose** — pinned eras
catch intended-versus-unintended behaviour drift, whereas the risks here (the
twins splitting, and the world not replaying identically) are provable from the
run itself, so the file costs nothing to keep green when balance numbers move.

It was verified the only way a guard should be: by deliberately breaking what it
watches. With an extra field written on one side only, the new file fails 2 of
4 tests while `fixture.test.js` stays completely green.

**The general lesson, now twice-learned:** a guard that has never been observed
to fail is not yet a guard. Previously it was guards matching prose in comments
instead of code; this time it was a test whose subject was empty.

## The battery lane, git-transported (2026-08-30)

The worker machine moved and the LAN agent-mail hub's assumption stopped
holding. **Git is the transport now**: the dev machine commits a task and
pushes; the worker pulls, runs, commits a response and pushes back.

```
batch/tasks/0001-pacing.json      queued by the dev machine
batch/responses/0001-pacing.json  status, commit, era, row count
batch/responses/0001-pacing.csv   the data
```

A task with no response is pending. That is the entire protocol — no claim
step, no daemon, no shared network. One worker at a time; two would both run a
pending task and race to push, which is fixable with a claim file if it ever
matters and is complexity for nothing today.

**Every rule the mail worker had earned is preserved**, and each was verified
against the new runner rather than assumed:

- **It refuses to serve on a red suite** and writes a FAILED response for every
  pending task rather than going quiet. Results from a broken build are worse
  than no results, because they look like data.
- **It names the commit and the era in every result.** `sm_worldday` already
  stamps both into the CSV header; the response repeats them so a directory
  listing answers the question without opening a file.
- **It refuses empty shard output.** A shard that dies silently would otherwise
  merge into a cheerful "0 rows".

**One rule the old lane never needed: nothing written may be private.** `ops/`
is gitignored precisely so host and LAN details never reach a public remote;
these files are tracked. So the runner records no hostname and no user, and
scrubs absolute paths out of any captured error. `test/batch.test.js` checks the
scrubber against repo paths, `/home` and `/Users`, asserts the length cap, and
scans the actual tree for leaks.

**And one the new transport introduced: era mismatch.** A task queued under one
era and run under another is not wrong — it answers a different question, and
reading it as the old one is exactly the stale-baseline hazard the era
discipline exists for. The response records `queuedForEra` and `ranOnEra` and
the board prints `<-- ERA MISMATCH`; it is never silently corrected.

## The era-2 verdicts (2026-08-30, n=300)

The first batteries through the git lane, and the run D42/D43 deferred to.
`batch/responses/0001-pacing`, `0002-patrol` (base 3), `0003-patrol` (base 4).

**`0001-pacing` and `0003-patrol` returned byte-identical.** Correct, not a
fault: the pacing job runs at the DEFAULT patrol base, which is 4. A free
determinism confirmation — and a note for whoever queues next, because paying
for both buys one result.

**D42 confirmed by measurement.** Extraction's preference ratio went from 1.43x
over-chosen (era 0, before opposition existed) to **1.03x** with its reward
never touched. The ruling was "balance attractiveness with OPPOSITION, not
price"; the opposition got built and the number came to parity on its own. A
price cut would have been made and then had to be undone. The eras differ so it
is not a clean A/B, but the direction is exactly what was predicted.

**A difference that was never there.** The n=24 pre-day-night patrol sweep read
"3 is gentlest on the economy". At n=300 on the current build every statistic
separating base 3 from base 4 is inside noise (all |t| < 1.2, reach-rate
z = -0.41). The old reading's own caveat — "differences of this size are within
noise on several axes" — was the correct one to have written down.

**Read the analyser, not an ad-hoc column mean.** Checking the numbers by hand I
computed 3.93 deploys to tier 3 and nearly reported it as inside the 3-4 band.
It was wrong: 132 of 300 seeds never reach tier 3 at all, and averaging them in
as "0 deploys" drags the mean down. `analyze_pacing.py` filters to Firms that
actually got there and reports a median of **6.0** — the opposite verdict. The
instrument was right and the improvised check was wrong, which is the reverse of
this project's usual failure and worth the same suspicion.

**Tier gating is not a balance problem.** Acquisition completes at 2.7% and it is
tempting to read that as an unattractive contract. It is tier 3, and 43% of
Firms never reach tier 3 in a world-day — its rarity is downstream of
progression, not of its own pricing. (This column was 0.0% once and that WAS a
bug, D41. Non-zero means alive.)

## What the era-2 verdicts turned into (2026-08-30, D69)

Two of the three findings above were **not** what they looked like, and both
mistakes have the same shape.

**A quantity nobody computed reads exactly like a quantity computed badly.**
The battery reported courier at 0.17x and it was written up as a balance
problem. It was not: D53 priced pay-per-effort per **WORK-tick** and courier has
none, so the pass had never priced it at all, while the AI scorer charged it two
full legs of travel. The fix completes D53 rather than revisiting it.

**Before acting on "type X is mis-valued", check that X's value was ever
DERIVED.** A tuning pass keyed on a property some case lacks skips that case in
silence and leaves a stale literal wearing the shape of a decision. A comment
claiming the intention ("courier is priced by TRAVEL") is not evidence the
intention was executed — that exact comment sat in `test/ai_firms.test.js`
while the number it described had never been calculated.

**Ask what the harness never does.** `completedThisTier` was discarded on every
extraction, so real players lost partial tier progress — and **a world-day
battery is structurally blind to it**, because it runs continuously and never
extracts. The tier-3 figure printed at the time was therefore OPTIMISTIC for
players — and the value itself, 6.0, was separately wrong (D71: it counted every
Firm's deployments). Any continuous-run instrument cannot see a cost paid at a session
boundary; enumerate those boundaries before trusting a progression number.

**THE INSTRUMENT'S SHAPE IS PART OF THE INSTRUMENT.** Re-queuing the era-3
follow-up with the obvious command produced **36000 ticks** against the era-2
baseline's **60000**, because `pacing`'s CLI default differed from `patrol`'s
and no response recorded run length. The era flag would have been **green** —
the era really did match — so the only symptom would have been a progression
verdict disagreeing with its predecessor for no visible reason. Now: pacing
defaults to 60000, responses record `ticks`/`base`, and `status` prints the run
shape and flags a response that ran at a length other than the one queued.

**An instrument must not print a target that has been retired.**
`analyze_pacing.py` still printed `(target 40-60)` after D69 retired that band.
An instrument that prints a target is telling the reader what to conclude, so a
stale one silently manufactures a failing verdict. The deployment row now
reports a bare number and says the band is retired.

### Two guard patterns worth reusing

- **Derive the requirement from the consumer.** `test/server.test.js` asserts
  that every field `applyDebrief` reads off a debrief is one the server actually
  supplies — rather than pinning `completedThisTier` by name. There are TWO
  debrief constructions and only `server/world.js`'s reaches the ledger, so a
  field added to the engine's alone leaks silently past a green suite AND a
  passing round-trip test. Because the guard is derived, the next field added is
  covered without editing it.
- **Assert the RANKING, not the literal.** The courier guard asserts it is
  neither the worst-scoring contract on the board nor the best, using the real
  scorer against a real pool. A pinned reward would have to be edited by every
  future tuning pass; the ranking encodes the design promise that actually
  failed ("a contract the AI always ranks last is one it never takes") and can
  fail in both directions.

## The era-3 reading (2026-08-30, n=300, `0004-pacing`)

First battery through the fixed lane: `eraMatch: true` and **`ticks: 60000`
recorded and matched**, which is the new drift guard doing its job.

**The mix problem largely dissolved.** Courier went **0.17x -> 0.59x**, and the
spread collapsed with it: era 2 flagged three types over-chosen (surveillance
1.62x, sabotage 2.35x, defend 2.03x); **era 3 flags none**. Only one reward
moved. Courier's accepted share went 3.3% -> 9.1%, and the accepts came mostly
out of defend (11.2% -> 6.2%) — a reminder that contract choice is a RANKING, so
making one option viable redistributes across the whole board rather than
trading one-for-one with a neighbour.

**Tier-3 pace is unchanged at 6.0, and that is the expected result — but the
reason matters more than the number.** `tools/sm_worldday.mjs` imports no ledger
at all, and `extractHq` never cleared `completedThisTier`, so the firm object
carried it across redeploys naturally. **The battery was always modelling the
no-leak world.** D69(b) therefore could not move this measurement; what it moved
was REALITY, up to meet the instrument. Before the fix, 6.0 was optimistic
relative to what a player actually experienced; after it, 6.0 is what a player
gets. Reach rate 56% -> 64%.

**How to apply.** When a fix produces no movement in a battery, do not conclude
it did nothing until you have checked whether the harness was ever exposed to
the defect. A harness that skips a subsystem (here: the ledger) silently models
the FIXED world, so it reports "no change" for a real improvement and, worse,
reported healthy numbers for a broken one right up until somebody looked.

**A battery cannot answer a question about a boundary it never crosses.** The
world-day never extracts through a ledger, so no run of it — at any n — could
have found the leak or can now confirm the fix. Confirming D69(b) needs a
ledger-crossing harness, or the analytic argument above. That is a gap in the
instrument set, not a gap in the data.

## The tier-3 metric counted the wrong thing (2026-08-30, D71)

**The single most consequential instrument defect this project has found**, and
it was found by accident: adding `ticksToTier3` produced a row that contradicted
its neighbour. 6.0 deployments at ~10 min each is 60 minutes, but elapsed time
to tier 3 read **38**. Deployments cannot outlast the wall clock — unless they
belong to different Firms.

They did. `deploysToTier3` captured `m.deployments` — a counter incremented on
**every** `firmDeployed` event, for all three AI Firms — at the moment the
**first** Firm reached tier 3. So it answered "how many deployments happened in
this world before somebody arrived", while **D19's band of 3–4 is per Firm**.
Corrected to count only the reaching Firm, the same worlds read **3.0: inside
the band.**

Every tier-3 verdict this project has printed was that number: 5.0 at M8, 6.5
and 6.0 on eras 2 and 3, each graded HIGH or FAIL. **D19 was never failing.**
The "progression is SLOW" reading that ran from Q52 through D69 and D70 was an
instrument defect, and `unlockCompletions` — the lever repeatedly proposed to
fix it — never needed touching. It never was touched, through three separate
opportunities, each time for the incidental reason that something else needed
measuring first.

**The lessons, in order of how much they would have saved:**

- **A ratio is only meaningful if numerator and denominator have the same
  scope.** `completed / deployments` is fine — both are world-wide. Comparing a
  world-wide count against a per-Firm band is a category error that no amount of
  n fixes, and n=300 made it look authoritative.
- **Cross-check a new metric against an existing one that must agree with it.**
  Nothing failed. No test went red, no exit status was non-zero, no probe
  disagreed with the game. The defect surfaced only because two numbers
  measuring overlapping things were printed side by side and one was impossible
  given the other. **Print the redundant number.**
- **A number that has been wrong for months looks exactly like a number that is
  right.** This one survived being quoted in a design ruling, two acceptance
  criteria, a playtest brief and four battery verdicts, because it was plausible
  and everyone downstream reasoned about *why* it was high rather than *whether*
  it was true.
- **Suspicion should scale with how much a number is used, not how new it is.**
  The most-cited figure in the pacing set was the least examined.

## The corrected measurement (`0005-pacing`, n=300, era 3) — and the same error twice

**Deployments to tier 3: 2.0, against a band of 3-4. LOW, not HIGH.** The belief
that progression was slow, held from Q52 through D69 and D70 and written into a
design ruling, two acceptance criteria and a playtest brief, was backwards.

**The cleanest possible confirmation of the defect.** `0004-pacing` and
`0005-pacing` ran the same era and the same rules on different commits, and
differ in **zero cells across 46 shared columns and 300 rows**. The same 193
Firms reach tier 3 in both. Only the tier-3 column moved: 6.0 -> 2.0, a ratio of
**exactly 3.0 — the AI Firm count**, which is the defect's signature. It is also
a free determinism check across two commits, the same gift `0001`/`0003` gave.

**And I committed the identical category error inside the ruling that diagnosed
it.** D71(a) argued that "a deployment yields 1.19 completions while D11 intended
2-3", concluding the design was missing its own target. But **1.19 is a
world-wide average across all Firms and D11's intent is per Firm** — the same
scope mix that produced the 6.0. The Firm that reaches tier 3 does **2.5
completions per deployment** (5 completions, by construction, across 2.0
deployments): **inside D11's intent.** The 1.19 is depressed by deployments that
complete nothing.

**How to apply — the sharpened rule.** Scope errors are not a bug you fix once.
Every quantity in a multi-agent battery is per-world or per-agent, and the two
are only comparable after an explicit conversion. **Label the scope in the name
or in the column comment**, because `deploysToTier3` and `completionsPerDeploy`
both read as per-Firm and neither is. When comparing any measured number against
a design intent, state whose scope each side is in before drawing the conclusion.

**No verdict is drawn from the 2.0.** It is expressed in the unit D71(a) revised
away from, precisely because "deployment" changed meaning under drop-in/drop-out.
The criterion is time — **47 min AI, 94-188 min human-adjusted, 64% arriving** —
and it has no band yet (Q54). `unlockCompletions` stays untouched, now for the
strongest reason available: nothing measured says it is wrong.

## The populated-fixture hole opened a FOURTH time (2026-08-31, D74)

`beam.inside` is a new hash-inert per-beam array. Both twins gained a writer for
it, and **deleting the writer from `snapshot.js` left the entire suite green at
537/537** — because no compared world ever had a beam with an occupant, so the
two writers only ever ran over empty arrays.

That is the same hole this file exists to close, now for the fourth time:
contracts (2026-08-05), alarms (M8 8a), `hq.buildingId` (2026-08-22), and now
this — **and I opened it myself, in the same session in which I had already
re-read the rule.** Fixed by putting an occupant in a beam in `populatedWorld()`
and asserting it, with both directions proved: drift one twin (red), and
un-populate the subject (red).

**The rule, restated because restating it clearly has not been enough:** adding
a hash-inert collection or a variable-length field to a hashed entity means
adding a POPULATION step and an assertion in the same edit. The four places
(`copyState`, both hash twins, mirror) are necessary and **not sufficient** —
they make the field travel correctly, while nothing makes the twins actually
COMPARE it. A green suite after adding a hashed field is the alarm, not the
all-clear.

**A cheap check that would have caught all four**: after adding any hashed
field, delete it from ONE twin and confirm the suite goes red. It takes one run
and it is the only thing that distinguishes "the twins agree" from "the twins
were never asked".

## HS-1: the 36%, measured (2026-12-28, eras 12 and 13)

**Run on the development machine at `c002216`, the same instrument as `0006-pacing`** (`sm_worldday`, 300 cities, 60000
ticks), because the batch worker has not answered. The task stays open, and its response stays the worker's. One city alone,
the same city in another shard, and all 300 in 30 shards against a run of 2026-12-26 in 10: identical in every cell.

**How to read the table.** A run is 300 cities with dice of its own (up to four extra rolls before the first landing). Every
arm has three runs or more on the same cities (era 12 five). An effect is the difference city by city, with its 95% interval over the
300 cities. Means per world of three AI Firms.

| Arm | Runs, never tier 3 of 300 | never tier 3 | Against era 12, points | Completed | … without rescues | Caught | Rescues completed |
|---|---|---|---|---|---|---|---|
| **Era 12** | 64, 56, 48, 49, 50 | **17.8%** ± 3.0 | | 16.9 | 13.9 | 22.5 | 3.0 |
| 1: a rescue counts like other work (`recoveryPriority` 1) | 37, 28, 34 | 11.0% | −6.8 ± 2.4 | 18.8 | 17.1 | 17.6 | 1.8 |
| 0: only when there is nothing else | 41, 33, 30 | 11.6% | −6.2 ± 2.6 | 18.1 | 16.9 | 18.2 | 1.3 |
| 2: the AI plays the one with the job | 47, 40, 42 | 14.3% | −3.5 ± 1.8 | 19.1 | 13.6 | 22.2 | 5.5 |
| 3: burned, he waits outside the alarm radius | 47, 44, 41 | 14.7% | −3.1 ± 2.5 | 18.3 | 14.9 | 24.7 | 3.5 |
| 1 and 2 | 34, 27, 25 | 9.6% | −8.2 ± 2.5 | 20.3 | 16.8 | 17.3 | 3.5 |
| 1 and 3 | 27, 21, 21 | 7.7% | −10.1 ± 2.8 | 20.0 | 17.9 | 19.7 | 2.2 |
| 2 and 3 | 38, 33, 30 | 11.2% | −6.6 ± 2.4 | 20.8 | 14.4 | 24.3 | 6.4 |
| **1, 2 and 3** | 18, 18, 18 | **6.0%** | −11.8 ± 2.7 | 21.7 | 17.8 | 19.4 | 4.0 |
| **Era 13 as built** | 7, 8, 8, 10 | **2.8%** ± 1.4 | **−15.1 ± 2.8** | 23.9 | 19.6 | 21.6 | 4.3 |

- **Chosen: all three.** The next best is 1 and 3.
- **It is no cure by leaving men behind.** Fewer rescues are begun (21.0 → 13.5 a world) and fewer men come out per capture (0.34 →
  0.28), but more rescues are completed, 3.0 → 4.3. Priority 0 is that false cure: 1.3 completed, and no better.
- **2 alone moves rescues only**: ordinary work stays where it was.
- **3 alone has a price**: more captures, because he lives to be caught again.
- Share of completed jobs, era 12 → 13: courier 12.7 → 11.9%, surveillance 31.6 → 27.2, extraction 13.1 → 15.3,
  sabotage 4.4 → 4.7, acquisition 2.2 → 3.9, defend 18.3 → 18.9, rescues 17.7 → 17.9. No type has gone.
- Banked 4033 → 5362 a world, lockdown 48100 → 35200 district-ticks, burns 38.6 → 47.1. Tier 3 after 44 minutes for those that arrive, as before.

**From 6.0 to 2.8% by watching the worlds that were left.** Rule 3 as it had been tried stopped in the first good place. Four things
came out when single cities were followed, and each has a test (S07): he waited in front of a guard; in a locked-down district nobody
cools, and he stood there for the rest of the season; the older rule that sent a burned man home turned him round at every decision,
on era 12 too (one operative burned for 49000 of 60000 ticks); and a camera on the way in burned him again every time he came back.
A run between two of these steps said 5.9%, four runs, and 4.7%, one.

**What is left, 33 worlds in 1200.** Again rescues: 40 of 54 captures there are on one, against 8 of 21 elsewhere. In six of these
cities 90% of the rescues were taken with **no ordinary job on the board**: each man in custody takes one of the five places (D18, D51), and
with five there is nothing else to choose. 92% of those caught on one were caught in a locked-down district. In the three cities followed closest, four of five
captures were within eight cells of the HQ, and half of the men were caught within 20 seconds of landing. Tried in a scratch copy of era 13, **not built then; built in era 14 (Q159)**:

| | Runs | never tier 3 | Against era 13 | Ordinary jobs | Caught | Rescues completed |
|---|---|---|---|---|---|---|
| Rescues stand beside the five jobs, not among them | 7, 5, 4 | 1.8% | −1.0 ± 1.2 | 19.6 → 21.8 | 21.6 → 18.1 | 4.3 → 1.8 |

So it gives more work and fewer captures, and whether more worlds arrive three runs cannot say. An AI that takes no rescue into a district of
heat 3 or more was tried once, on the era before the last steps above: 9.3% against 5.9%, no help. What is left untried is the
landing itself: a replacement steps out at the same HQ, in the same locked-down district, at once.

**Era 14, the same instrument on the same day** (`sm_worldday`, 300 cities, 60000 ticks, four runs each, difference city by city). The era-13 runs were made
again and came out as above, cell for cell.

| Mean of a world | Era 13 | Era 14 | Difference |
|---|---|---|---|
| **never tier 3**, runs of 300 | 7, 8, 8, 10: **2.8%** ± 1.4 | 8, 4, 5, 8: **2.1%** ± 1.2 | −0.7 ± 1.1 points |
| Jobs completed | 23.9 | 23.9 | 0.0 ± 0.5 |
| … without rescues | 19.6 | 22.0 | +2.3 ± 0.4 |
| Rescues completed | 4.3 | 1.9 | −2.4 |
| Caught | 21.6 | 19.5 | −2.1 ± 0.7 |
| Burns | 47.1 | 46.2 | −0.9 ± 0.9 |
| Bail paid | 0 | 2.4 | +2.4 ± 0.4 |
| Replacements | 8.1 | 7.4 | −0.6 ± 0.2 |
| Banked | 5362 | 5731 | +369 ± 100 |
| Sabotage completed | 1.13 | 1.20 | +0.07 ± 0.07 |
| Standoffs; with an ENGAGE | 1.1; 0.6 | 1.2; 0.8 | within chance |
| … NEGOTIATE met by ENGAGE | 0.18 | 0.07 | −0.11 ± 0.03 |
| Shots between AI Firms | 0 | 0.07 | +0.07 ± 0.03 |
| Taken prisoner by a Firm | 0 | 0.01 | 11 in 1200 worlds |
| Pacts, pacts broken, upgrades bought, men helped up | 0 | 0 | |

**Era 15, the same instrument** (FX-1, 2026-12-29; the four era-14 runs above against four of era 15 with the same dice, difference city by city):

| Mean of a world | Era 14 | Era 15 | Difference |
|---|---|---|---|
| **never tier 3**, runs of 300 | 8, 4, 5, 8: **2.1%** ± 1.2 | 9, 4, 4, 6: **1.9%** ± 1.2 | −0.2 ± 0.6 points |
| Jobs completed | 23.9 | 24.7 | +0.8 ± 0.3 |
| … without rescues | 22.0 | 22.6 | +0.6 ± 0.3 |
| Jobs failed (a post in deadlock counts) | 15.1 | 16.0 | +1.0 ± 0.3 |
| Caught | 19.5 | 19.5 | 0.0 ± 0.4 |
| Burns | 46.2 | 46.3 | 0.0 ± 0.6 |
| Bail paid | 2.4 | 1.7 | −0.8 ± 0.2 |
| Replacements | 7.4 | 7.7 | +0.3 ± 0.1 |
| Banked | 5731 | 5846 | +115 ± 72 |

**Era 16, the same instrument** (CE-1, 2026-12-29: the pace of the street and a patrol's back; the four runs of era 15 above against four with the same dice. One of the four was made again
on the commit before CE-1 and came out cell for cell). No number was tuned after it.

| Mean of a world | Era 15 | Era 16 | Difference |
|---|---|---|---|
| **never tier 3**, runs of 300 | 9, 4, 4, 6: **1.9%** ± 1.2 | 3, 1, 2, 1: **0.6%** ± 0.4 | −1.3 ± 0.8 points |
| Tier 2, tier 3 first reached, minutes | 16.9 (one run), 45.5 | 16.0, 45.9 | −0.7 ± 0.7, 0.0 ± 0.7 |
| Jobs completed | 24.7 | 25.2 | +0.5 ± 0.3 |
| … without rescues | 22.6 | 23.5 | +0.9 ± 0.3 |
| … courier, surveillance | 3.2, 7.6 | 3.9, 8.3 | +0.7 ± 0.1, +0.6 ± 0.2 |
| … extraction, sabotage, acquisition | 6.2, 1.3, 0.9 | 6.0, 1.5, 1.0 | −0.2 ± 0.2, +0.2 ± 0.1, +0.1 ± 0.1 |
| … defend | 5.4 | 4.6 | **−0.8 ± 0.2** |
| Jobs failed | 16.0 | 12.6 | −3.5 ± 0.5 |
| Burns | 46.3 | 43.8 | −2.5 ± 0.7 (−5%) |
| **Caught** | 19.5 | 15.7 | **−3.8 ± 0.5 (−20%)** |
| Bail paid | 1.7 | 1.5 | −0.2 ± 0.2 |
| Landings | 15.8 | 14.1 | −1.7 ± 0.2 |
| Districts in lockdown at one time | 0.59 | 0.56 | −0.02 ± 0.01 |
| Banked | 5846 | 6057 | +211 ± 91 |

- **The city got a little easier and no more than that.** Burns fall by a twentieth, where `specs/10`, section 9 set the line at a quarter. He is seen as often and taken less often, because
  whoever has been called out no longer covers five cells in a second.
- **It is the pace.** One run each, against the same run of era 15: the back alone, caught −0.5 ± 0.7, burns −0.4 ± 1.0; the gaps closed alone, −1.2 ± 1.0 and −0.2 ± 1.3; the pace on rounds without gaps and
  without the back, −3.6 ± 1.0 and −0.8 ± 1.4, with Defend −1.1 ± 0.3. One run of 300 is one draw: that run of era 15 had 9 that never arrive, so the 5, 4 and 2 of the three say nothing apart.
- **Defend is the one job that got harder** (failed 3.6 → 4.1 a world, one run): probably because the patrols it calls stay about, where they used to be gone in a second; no single post was followed. Every other
  kind fails less often (courier 2.9 → 1.8, surveillance 4.1 → 3.1, extraction 3.4 → 2.0, sabotage 1.8 → 1.3, acquisition 0.7 → 0.4), nearly all of it because he is not taken on the way.
- **The AI does not know that a patrol has a back** (S07), so what that is worth to a person is not in here.
- 64 cities of 100 minutes, one by one: no Firm stood on one spot for 20 minutes (but see "Who has not moved": ten went in and out of a compound for ever), nobody was bailed more than twice on one job. AI rejections 0 at 12000 and 60000 ticks on
  four seeds. `sm_worldday 12`: all twelve rows move, burns 112 → 90, caught 38 → 27, completed 53 → 54.

**Era 17, the same instrument** (AI-2, 2026-12-30): the finished era against era 16, the same dice, 8 runs of 300 each, the number fixed before the first; ± is 95%, city by city.
No number was tuned after it.

| Mean of a world | Era 16 | Era 17 | Difference |
|---|---|---|---|
| **never tier 3**, runs of 300 | 3, 1, 2, 1, 2, 1, 4, 5: **0.8%** | 3, 2, 2, 3, 2, 2, 1, 3: **0.75%** | 0.0 ± 0.4 points (11 worlds worse, 12 better) |
| Tier 2, tier 3 first reached, minutes | 16.1, 45.8 | 16.4, 44.3 | +0.3 ± 0.2, **−1.5 ± 0.5** |
| Jobs completed | 25.1 | 26.9 | **+1.8 ± 0.2** |
| … without rescues | 23.4 | 25.4 | +2.0 ± 0.2 |
| … courier, surveillance | 3.8, 8.3 | 4.3, 8.7 | +0.5 ± 0.1, +0.4 ± 0.1 |
| … extraction, sabotage, acquisition | 5.9, 1.6, 1.0 | 6.3, 1.7, 1.2 | +0.4 ± 0.2, +0.1 ± 0.1, +0.2 ± 0.1 |
| … defend | 4.6 | 4.7 | +0.2 ± 0.1 |
| Jobs failed | 12.7 | 11.3 | −1.4 ± 0.3 |
| Burns | 44.0 | 41.5 | −2.5 ± 0.5 |
| Caught | 15.8 | 14.5 | −1.2 ± 0.3 |
| Bail paid | 1.5 | 1.5 | 0.0 ± 0.1 |
| Landings | 14.1 | 13.0 | −1.2 ± 0.1 |
| Districts in lockdown at one time | 0.57 | 0.55 | −0.01 ± 0.01 |
| Banked | 6066 | 5443 | **−624 ± 59** |
| Upgrades bought (of 9), visits, spent | none | 8.1, 4.2, 1049 | |

Taken and not finished, by kind: courier 2.3 → 1.9, surveillance 4.8 → 4.6, extraction 3.0 → 2.4, sabotage 1.8 → 1.6, acquisition 0.7 → 0.7, defend 4.7 → 4.7.

| First bought, median minute (share of worlds) | Boots | Harness | Jammer |
|---|---|---|---|
| cautious | 27 (92%) | 34 (85%) | 30 (88%) |
| greedy | 31 (87%) | 26 (94%) | 29 (90%) |
| aggressive | 30 (89%) | 30 (88%) | 26 (93%) |

What each step did, against the one before it, the same dice:

| | Never tier 3 | Completed | Burns | Caught | Banked |
|---|---|---|---|---|---|
| AI Firms buy, Q175 (4 runs) | 7 → 7 of 1200 | +0.3 ± 0.3 | +2.1 ± 0.6 | +0.4 ± 0.4 | −904 ± 78 |
| In sight and out of it are two counts (8 runs) | **15 → 26 of 2400** | −0.2 ± 0.2 | −6.0 ± 0.5 | −2.4 ± 0.3 | −31 ± 57 |
| The disruptor's charges (1 run) | the same 300 rows, cell for cell | | | | |
| Not in and out for ever (S07; 8 runs) | 26 → 18 of 2400 | +1.5 ± 0.2 | +1.7 ± 0.2 | +0.7 ± 0.1 | +302 ± 33 |

- **An upgrade costs them half a minute to tier 2 and a part of what they bank, and brings little.** One run with upgrades that do nothing: tier 2 +0.4 ± 0.2 minutes, burns +1.6 ± 1.3, landings −0.9 ± 0.3,
  banked −974 ± 148 against era 16, so buying does that and not the goods. What the goods bring on top: +0.4 ± 0.4 jobs and +173 ± 128 banked.
- **The two counts alone cost arrivals** (4 runs were planned, 4 more added because 7 → 13 was too close to call, so read its p of 0.03 with care). Reading those worlds one by one led to the men who went in and out of a
  compound for ever, an older fault: a burn or an arrest used to end it, and there are fewer of both now. With that mended the loss is gone from the total. That it was the whole cause is likely, not shown.
- **Defend** (asked for in `specs/10`): as on era 16 or a little better. What made it harder in era 16 was not followed.
- 64 cities of 100 minutes, one by one: no Firm stood on one spot for 20 minutes, no man entered one compound more than 7 times in 20 minutes (era 16: 323 to 600 times, in 10 cities), nobody was bailed
  more than twice on one job. AI rejections 0 at 12000 and 60000 ticks on four seeds.

**Era 18, the same instrument** (SL-1, 2026-12-30: a line is clear both ways or not at all, and crosses water): against era 17, the same dice, 8 runs of 300 each, the number fixed
before the first; ± is 95%, city by city. Nothing was tuned. The runs of era 17 were made again for the columns about ports and came out cell for cell.

| Mean of a world | Era 17 | Era 18 | Difference |
|---|---|---|---|
| **never tier 3**, runs of 300 | 3, 2, 2, 3, 2, 2, 1, 3: **0.75%** | 2, 0, 3, 2, 1, 0, 1, 4: **0.54%** | −0.2 ± 0.3 points (6 worlds worse, 11 better) |
| Tier 2, tier 3 first reached, minutes | 16.4, 44.3 | 16.5, 44.3 | 0.0 ± 0.1, −0.1 ± 0.3 |
| Jobs completed, failed | 26.9, 11.3 | 27.0, 11.2 | +0.1 ± 0.2, −0.1 ± 0.2 |
| … courier, surveillance, extraction | 4.3, 8.7, 6.3 | 4.3, 8.7, 6.3 | 0.0 ± 0.1 each |
| … sabotage, acquisition, defend | 1.70, 1.2, 4.7 | 1.79, 1.2, 4.7 | +0.08 ± 0.05, 0.0 ± 0.1, 0.0 ± 0.1 |
| Burns, caught | 41.5, 14.5 | 41.2, 14.4 | −0.3 ± 0.4, −0.1 ± 0.2 |
| Bail, landings, banked | 1.5, 13.0, 5443 | 1.6, 12.9, 5456 | +0.1 ± 0.1, −0.1 ± 0.1, +13 ± 44 |
| Upgrades bought (of 9) | 8.1 | 8.0 | 0.0 ± 0.1 |
| **In port districts** (198 of the 300 cities have one), a world of those: burns, caught | 9.4, 3.1 | 9.5, 3.1 | +0.1 ± 0.3, 0.0 ± 0.1 |
| … for ten minutes on foot there: noticed, burned, caught | 3.34, 2.23, 0.73 | 3.37, 2.23, 0.72 | +0.03 ± 0.11, 0.00 ± 0.08, −0.02 ± 0.04 |

- **For AI Firms it is the same game**, in ports too, so no sight was tuned. The lines gained over water and lost at corners are few, and few of them are ever walked on.
- Each half alone, 2 runs of 300: water, burns in ports +0.2 ± 0.3 and never tier 3 the same 5 worlds; both ways, burns −0.6 ± 0.7, burns in ports −0.3 ± 0.3.
- The AI does not use a quay to hide or to watch from, so what water is worth to a person is not in here.
- 64 cities of 100 minutes: nobody on one spot for 20 minutes, nobody more than 7 times into one compound in 20 minutes, nobody bailed more than twice on one job. AI rejections 0 at 12000 and 60000
  ticks on four seeds.

**Era 19, the same instrument** (AI-3, 2026-12-30: AI Firms use the disruptor, act at no beat and no longer wait burned at a door): the finished era against era 18, the same dice, 8 runs of 300
each, the number fixed before the first; ± is 95%, city by city. What is counted by kind of job, and the shots: 4 runs. Nothing was tuned by its outcome.

| Mean of a world | Era 18 | Era 19 | Difference |
|---|---|---|---|
| **never tier 3**, runs of 300 | 2, 0, 3, 2, 1, 0, 1, 4: **0.54%** | 2, 0, 3, 1, 1, 2, 3, 2: **0.58%** | 0.0 ± 0.3 points (7 worlds worse, 6 better) |
| Tier 2, tier 3 first reached, minutes | 16.5, 44.2 | 16.3, 43.6 | −0.2 ± 0.2, −0.6 ± 0.4 |
| Jobs completed, failed | 27.0, 11.2 | 27.5, 10.4 | +0.5 ± 0.2, −0.8 ± 0.2 |
| … courier, surveillance, extraction | 4.3, 8.7, 6.3 | 4.5, 8.7, 6.4 | +0.2 ± 0.1, +0.1 ± 0.1, 0.0 ± 0.1 |
| … sabotage, acquisition, defend | 1.8, 1.2, 4.7 | 1.8, 1.2, 5.0 | 0.0 ± 0.1, 0.0 ± 0.1, +0.2 ± 0.1 |
| Sabotage taken and not finished | 1.6 | 1.5 | −0.1 ± 0.1 |
| Burns, caught | 41.2, 14.4 | 40.3, 13.4 | −0.8 ± 0.4, **−1.0 ± 0.3** |
| … on sabotage | 3.6, 1.3 | 3.3, 1.2 | −0.3 ± 0.2, −0.1 ± 0.1 |
| … caught at a post | 3.7 | 3.2 | −0.4 ± 0.1 |
| Bail, landings, banked | 1.6, 12.9, 5456 | 1.5, 12.6, 5566 | −0.1 ± 0.1, −0.3 ± 0.1, +110 ± 54 |
| Shots with the disruptor | 0 | 22.4 | 7 for a Firm in 100 minutes; 0.4 of them at a site |

- **The disruptor alone** (4 runs): never tier 3 7 → 5 of 1200, caught −0.8 ± 0.3, jobs +0.2 ± 0.2. The rest on top of it moves little.
- **At the door of a site to watch** (S07; the finished era against the same without it, 8 runs): 10 → 14 of 2400 never arrive (6 worse, 2 better, within chance), everything else the same. Without it one Firm of
  the 64 cities stood burned for 33 minutes.
- 64 cities of 100 minutes, finished era: nobody on one spot for 20 minutes, nobody more than 7 times into one compound in 20 minutes, nobody bailed more than twice on one job. AI rejections 0 at 12000 and
  60000 ticks on four seeds.

**Era 20, the same instrument** (RL-2, 2026-12-30: at most four men to a Firm, five jobs for everybody, a building ends the count towards a burn, and four habits of AI Firms): against era 19, the
same dice, 8 runs of 300 each, the number fixed before the first; ± is 95%, city by city. No number was tuned by it. It was read three times, because the long cities below found two more faults: 0.04% each time.

| Mean of a world | Era 19 | Era 20 | Difference |
|---|---|---|---|
| **never tier 3**, runs of 300 | 2, 0, 3, 1, 1, 2, 3, 2: **0.58%** | 0, 0, 0, 0, 0, 0, 0, 1: **0.04%** | **−0.5 ± 0.3 points** (1 world worse, 14 better, p 0.001) |
| Tier 2, tier 3 first reached, minutes | 16.3, 43.6 | 16.5, 43.9 | +0.2 ± 0.2, +0.2 ± 0.4 |
| Jobs completed, failed | 27.5, 10.4 | 27.4, 9.7 | −0.1 ± 0.2, −0.7 ± 0.2 |
| … courier, surveillance, extraction | 4.5, 8.7, 6.4 | 4.6, 8.9, 6.0 | 0.0 ± 0.1, +0.2 ± 0.1, −0.4 ± 0.1 |
| … sabotage, acquisition, defend | 1.8, 1.2, 5.0 | 1.9, 1.1, 5.0 | +0.1 ± 0.1, −0.1 ± 0.1, 0.0 ± 0.1 |
| Rescues | 1.5 | 1.0 | −0.4 ± 0.1 |
| Burns, caught | 40.3, 13.4 | 38.6, 12.3 | **−1.8 ± 0.4, −1.1 ± 0.2** |
| Bail, landings, banked | 1.5, 12.6, 5566 | 1.1, 12.5, 5700 | −0.3 ± 0.1, −0.1 ± 0.1, +134 ± 52 |
| Longest anybody stood with no job, minutes | 6.1 | 4.3 | −1.8 ± 0.4 |
| Let go for want of a place | 0 | 3.9 | one or two for a Firm in 100 minutes |
| Landings that begin with a look round a market | 0 | 3.1 | of 12.5 |

- Fewer rescues, because whoever is let go leaves nobody to fetch. Which of the changes does what was not read apart.
- 128 cities of 100 minutes: nobody on one spot for 20 minutes, nobody more than 7 times into one compound in 20 minutes, nobody bailed more than twice on one job. AI rejections 0 at 12000 and 60000
  ticks on four seeds.

**A city that is awake for 28 hours** (`debugging/dbg_long_city.mjs`, new). A hundred minutes, the length of every reading above, cannot show what fills up slowly. In era 19 a city with three AI Firms was full after 3.4 hours with
people in it, and whoever landed then had a base and no man: 276 times in the next five and a half hours. The probe has 3 or 8 AI Firms, and the other seats are people who land about once in 40 minutes and walk about without a care. It ends
with 1 if somebody lands without a man, a Firm has more than four or is in the city for five minutes with nobody in the field, a board has fewer than five jobs, an AI Firm stands for 20 minutes, goes in at
one door more than 12 times in 20 minutes or sends an order that is refused.

| Era 20, 28 hours | Cities | Landings | Let go | Places taken, of 64 | Jobs in the city, of 128 | Wrong |
|---|---|---|---|---|---|---|
| 3 AI Firms | 40 | 649 to 1007 | 251 to 929 | 29 to 62 | 121 to 128 | none |
| 8 AI Firms | 8 | 795 to 1107 | 447 to 1151 | 49 to 61 | 117 to 126 | none |
| 3 AI Firms, size 128 | 2 | 560 to 592 | 207 to 213 | 33 to 55 | 120 to 124 | none |

- **It found what no other reading had**: a seller who fell silent, and a Firm that waited 21 minutes for a gap between patrols that did not come (S07). The 128 cities found one that stood for 26 minutes before a board of jobs it
  had all given up. **Play a long city for every era that touches the AI, the places or the board**: about three minutes a city, 16 with three AI Firms and 8 with eight.
- The places are the same for one seed every time: whoever writes a probe with a `World` sets `world.pick`, or people land somewhere else in every run and a finding cannot be played again.

**A first evening** (Q172, the number that asks how it is for a person). `debugging/dbg_first_evening.mjs` does only what the page says; its policy, ported to node without the page (a new Firm, no
rivals, 12 minutes), ran in 300 cities:

| Share of 300 cities | Era 15 | Era 16 | `round` 9 | `round` 12 | `round` 4 | no back (100) | nothing seen behind (0) |
|---|---|---|---|---|---|---|---|
| Home with its pay | 39% | **48%** | 43 | 41 | 46 | 45 | 48 |
| Burned before the first pay | 76% | 71% | 72 | 74 | 72 | 72 | 70 |
| … in the street | 49% | 42% | | | | | |
| In custody at least once | 39% | **26%** | 29 | 32 | 26 | 23 | 27 |

Each ± 5 to 6 points, so 15 against 16 is beyond chance for home and custody, and the variants are not to be told from era 16. The gaps closed alone, or the back alone, on era 15's pace: 38 and 39% home.
The script itself, in a browser: 24 cities each, home 5 → 8, in custody at least once 14 → 6. **One trap got deeper**: taken three times or more fell from 90 to 35 of the 300, eight times or more rose from 1 to 5, because he is bailed out beside the patrol that took him (Q176). City 4711, the gates' city, is still never home: its nearest job lies behind the round of all four patrols of the district.

**What it cannot see:** between AI Firms almost nobody is put down but by a patrol, which takes him at once. So the two minutes, giving oneself up and
the shield over a man on the ground (S04) do not move these numbers, and neither do pacts, of which there are none. Tests hold them; a playtest has to say how they feel.

- **The share has not risen.** Rescues are rarer because they no longer crowd the board (what the trial above said); more of the ordinary work is done.
- Completed by type, share in %, era 13 → 14: courier 11.9 → 12.9, surveillance 27.2 → 32.0, extraction 15.3 → 16.0, sabotage 4.7 → 5.0, acquisition 3.9 → 3.4,
  defend 18.9 → 22.6, rescues 17.9 → 8.0.
- **Fights are as rare as they were**, and nearly every one is one Firm that ENGAGEs and one that walks: with three AI Firms there is one of each temperament,
  so two that fight never meet, and no pact comes about. This says nothing about people. `test/engage.test.js` runs those cases.
- `sm_worldday 12`, one item at a time: the board moves nine rows, bail three (1000, 1548, 1959); fights, hands, the charge and who is played move none alone.
  Together ten; completed 51 → 51, caught 34 → 36.
- Alone over 300 cities: **the board does nearly all of it** (two runs, 8 and 5 never arrive; ordinary jobs +2.2 ± 0.4, caught −3.6 ± 0.8, rescues 4.3 → 1.9).
  **Bail alone brings nothing that shows** (one run, 7; jobs −0.3 ± 0.5, caught +1.7 ± 0.9: he is out again, and is caught again). It is in because it is ruled.

**What this cannot say**: nobody has watched an AI Firm of era 13 or 14 for a sortie, and there are no people in these worlds. The
reading of 2026-12-26 below was one run for each variant; it agrees in direction everywhere.

`sm_worldday 12`, era 12 → 13: all twelve rows move, completed 47 → 51, caught 39 → 34. Alone on era 12, the waiting moves all twelve, the
priority seven, who is played one (2096), the goods two (1822, 2507). The looter, the informant, burns by an order and bail move none: AI
Firms do not buy an address, do not shoot first, and never pay bail.

## Era 12, the first reading (2026-12-26)

**Era 12 is the one the baseline of HS-1 is measured on.** `sm_worldday 12`, era 11 → 12: 11 of the 12 rows moved.
The dice of the raids alone move the same eleven; the goods alone move one (1959); two operatives and
the assaults move none within 12000 ticks.

**A local reading, not a baseline** (this machine, `sm_worldday`, n=300 cities, 60000 ticks, the seeds of the
era 11 reading). "Again" is the same rules with other dice: one or two extra rolls before the first tick.

| | never tier 3 | Against its era, points |
|---|---|---|
| Era 11, three runs | 81, 81, 79 of 300: 26.8% ± 4.4 | |
| … with the raids' dice only | 63: 21.0% | −5.8 ± 4.5 |
| … with the goods only | 63: 21.0% | −5.8 ± 3.1 |
| … with both operatives home only | 83: 27.7% | +0.9 ± 2.0 |
| … with the assaults only | 79: 26.3% | −0.4 ± 2.0 |
| **Era 12, three runs** | 64, 49, 64: **19.7% ± 4.0** | **−7.1 ± 4.0** |

The four single effects add up to −11.1 ± 7.0. The whole gives less, −7.1, and the gap of 4.0 ± 5.8 is
within chance: they may overlap, and this cannot say.
Per world, era 11 → 12: completed 13.0 → 16.7, captures 20.2 → 22.6, caches looted 2.2 → 0.4 times,
banked 3117 → 4046, tier 3 after 51.3 → 44.5 minutes for those that arrive, lockdown the same.

**One run of 300 worlds is one draw.** The same rules gave 64 and 49, which looks like an effect (z 2.2) and is
none. Compare a variant with several runs of its base, city by city.

**What the worlds that never arrive do** (150 worlds of era 12, 31 never arrive): 43 captures a world against 20, and 38
of them on a RECOVERY job, against 13; they free 5 men, the others 8, from twice as many tries.
A Firm lands, goes for its man in custody because that job counts double, is caught on the way, and
owes two. That is a correlation; these are the A/Bs, one run each against the three of era 12:

| Variant, in a scratch copy | never tier 3 | Points |
|---|---|---|
| A recovery counts like other work (`ai_firms.recoveryPriority` 1) | 12.3% | −7.3 ± 3.9 |
| The AI hardly ever takes one (0) | 13.7% | −6.0 ± 4.0 |
| After a rescue the AI plays the operative who has the job (S07) | 15.7% | −4.0 ± 2.6 |
| D74: burned, he leaves the alarm's radius of every site and waits until he has cooled | 14.0% | −5.7 ± 3.8 |
| An alarm of stage 3 adds no district heat (`alarm.districtHeat` 0), the ceiling for D74 | 14.0% | −5.7 ± 3.2 |
| The operative with the job, and D74, together | 11.3% | −8.3 ± 3.9 |

So the hypothesis of D74 holds up locally, but not as it was put: he does not stand there, he walks. Of
the ticks in which somebody keeps an alarm up, 3 to 11% have a burned operative standing still and 76 to 85% one on
the move. About 11% stay unexplained with everything tried here.

## Era 11 and before

**No era since 3 has a battery.** `0005-pacing` (n=300, 60000 ticks) is the last. Eras
4 to 11 are void by rule. `sm_worldday 12` gave identical rows from era 4 to era 9,
which says that AI Firms do not touch what changed: they never draw first and never
disconnect. That is a limit of the instrument, not a sign that nothing happened.
**Era 10 moved 7 of the 12 rows** (HQ ids and agent slots, S05): two AI HQs of one id used
to go together. So era 3's numbers are of a game in which HQs sometimes vanished.

**Era 11 moved 9 of the 12 rows**, all of them by the AI Firms' pause (Q114); two of the nine
moved once more by the places of a contested offer that are free again. Giving up and the race itself
moved none: two AI Firms on one job is rare, one world in eight over 30000 ticks.

**A local reading, not a baseline** (this machine, 2026-12-26, `sm_worldday`, n=300, 60000 ticks,
the same seeds; mean per world unless said):

| | era 10 | era 11 |
|---|---|---|
| Worlds that never reach tier 3 | 84, 28.0% ± 5.1 | 81, 27.0% ± 5.0 |
| District-ticks in lockdown, median | 49617 | 48422 |
| Contracts taken / completed / failed | 45.9 / 13.6 / 27.4 | 33.7 / 13.1 / 16.5 |
| Deployments | 67.3 | 13.5 |
| Burns / captures | 51.0 / 36.0 | 36.0 / 20.2 |
| Tier 3, for those that arrive: median minutes / deployments | 46.0 / 3 | 51.8 / 2 |

So the 36% of era 3 is about 28% now, and **era 11 does not move it**: 28 worlds arrive that did not,
25 no longer do. The AI Firms complete 4% less; what fell is the coming and going, four fifths of
the deployments, most of them a Firm that lost its man and was back a second later.

**Queued for HS-1**: `batch/tasks/0006-pacing.json`, `pacing 300 60000`, at `94ca9b1` (2026-12-26). **Withdrawn
2026-12-28 (D90)**; baseline and A/Bs ran on the development machine (HS-1, above). A baseline again right before CE-1.

**Batteries and the random seats (SV-1).** `sm_worldday` and the probes seat their AI Firms
with `spawnAiFirms`, as before: numbers 0 to 2, from the seed. Nothing in them has to
change, and their rows did not. On a server the AI Firms have random numbers; a number has
no effect on play (S07), so a battery still measures the game that is played. Tests that
name Firms by number say so with `SEATS` from `test/helpers.js`; the rest draw.

**The 36% holds nothing any more (D90):** 2.8% on era 13 was ruled acceptable. The current era has the local reading
above and no battery.

**Era 21, the same instrument** (IN-6, 2026-12-31: the office, the club and the restaurant have floor plans of their own, S17): 300 cities, 60000 ticks, the same eight sets of dice as the last reading of era 20, two of which were run again and
agree in all 142 columns. **Never tier 3: 0 of 2400 against 1 of 2400**, no difference.

| Mean of a world | Era 20 | Era 21 | Difference |
|---|---|---|---|
| Tier 2 / tier 3 after, minutes | 16.5 / 44.0 | 16.9 / 44.6 | +0.4 ± 0.1 / +0.6 ± 0.3 |
| Jobs done | 27.4 | 27.0 | −0.40 ± 0.13 |
| … surveillance | 8.90 | 8.72 | −0.18 ± 0.06 |
| … extraction | 5.98 | 5.89 | −0.09 ± 0.09 |
| … defend | 5.01 | 4.94 | −0.07 ± 0.07 |
| Burns | 38.6 | 39.6 | +1.1 ± 0.3 |
| Captures | 12.3 | 12.4 | +0.1 ± 0.2 |
| Banked | 5700 | 5599 | −102 ± 35 |

**Where it comes from** (jobs inside that were done, of those taken; era 20 from two runs, era 21 from eight; the instrument had columns by place for it):

| Place | Surveillance | Extraction | Burned, per time somebody went in |
|---|---|---|---|
| Office | 80% → **65%** | 84% → 79% | 0.18 → 0.70 |
| Club | 75% → 63% | 85% → 78% | 0.47 → 0.65 |
| Restaurant | 73% → 65% | 83% → 80% | 0.59 → 0.66 |
| The other fourteen | 67% → 66% | 79% → 80% | 0.53 → 0.54 |

**To watch an office got clearly harder**, and the club and the restaurant with it, because many of them lay on the shared office plan, whose inside nobody guards (S16). All three are now where the other fourteen were all along. Not tuned.
64 cities of 100 minutes one by one: nobody stood for 20 minutes, nobody was bailed more than twice on one job, one Firm went into one compound at most 7 times in 20 minutes. 16 cities of 28 hours (12 with three AI Firms, 4 with eight):
places and jobs in the city as on era 20, nothing in a wrong state. AI Firms: no rejected command on seeds 4711, 1000, 1685 and 90210, over 12000 and 60000 ticks.

**Era 22, the same instrument** (IN-6b, 2027-01-01: a round inside the shared office plan, and floor plans for shop, bank, metro and server hall, S17): 300 cities, 60000 ticks, the same eight sets of dice. Era 21 was run again and gave its numbers of before. Three trees, so that the two changes can be told apart.
**Never tier 3: 0 of 2400 on era 21, 5 with the office's rounds alone (p 0.06), 9 with both (0.4%; p 0.004 against era 21).** That is more than chance. Eight cities, one of them twice: nobody stands still in them; they get 9 to 12 jobs done where the mean is 27. The step is the rounds' as far as it can be told: the plans on top of them add 7 and take 3 away (p 0.34).

| Mean of a world | Era 21 | … with the office's rounds | Era 22 | 21 to 22 |
|---|---|---|---|---|
| Tier 2 after, minutes | 16.9 | 17.5 | 17.3 | +0.4 ± 0.1 |
| Tier 3 after, minutes | 44.5 | 45.2 | 45.1 | +0.6 ± 0.4 |
| Jobs done | 27.0 | 26.6 | 26.8 | −0.23 ± 0.17 |
| … surveillance | 8.72 | 8.59 | 8.71 | −0.02 ± 0.09 |
| … extraction | 5.89 | 5.79 | 5.87 | −0.02 ± 0.11 |
| Burns | 39.6 | 40.9 | 40.7 | +1.1 ± 0.3 |
| Captures | 12.4 | 12.6 | 12.6 | +0.2 ± 0.2 |
| Banked | 5599 | 5519 | 5552 | −47 ± 47 |

Jobs inside that were done, of those taken, and burns per time somebody went in, eight runs each:

| Place | Surveillance | Extraction | Burned |
|---|---|---|---|
| The shared office plan (clinic, and archive, laboratory, cold store there) | 75% → 70% | 78% → 76% | 0.11 → 0.40 |
| Shop | 64% → 57% | 70% → 75% | 0.70 → 0.70 |
| Bank | 80% → 74% by the rounds → **72%** | 81% → 78% | 0.13 → 0.52 |
| Metro | 50% → **66%** | 77% → 78% | 0.76 → 0.70 |
| Server hall as a vault (was the shared office) | 76% → 70% by the rounds → **65%** | 79% → 71% | 0.12 → 0.63 |
| Server hall as a relay (was the works) | 65% → 72% | 78% → 81% | 0.63 → 0.62 |
| All seventeen | 64.7% → 64.7% | 77.9% → 76.8% | 0.58 → 0.62 |

**To watch a bank, or a server hall that is a vault, got harder; a metro got clearly easier** (it was the hardest of all). Not tuned. 64 cities of 100 minutes one by one: nobody stood for 20 minutes, nobody was bailed more than twice on one job, nobody went into one compound more than 7 times in 20 minutes.
16 cities of 28 hours: nothing in a wrong state. AI Firms: no rejected command on seeds 4711, 1000, 1685 and 90210, over 12000 and 60000 ticks.

**Era 23, the same instrument** (IN-8, 2027-01-01: guests in six kinds of place, S17): 300 cities, 60000 ticks, the same eight sets of dice, paired with the runs of era 22. **Never tier 3: 9 of 2400 on era 22, 4 on era 23 (p 0.23)**: no difference that chance does not make. Three cities, one of them twice: 9 to 11 jobs done, nobody stands still in them.

| Mean of a world | Era 22 | Era 23 | Difference |
|---|---|---|---|
| Tier 2 after, minutes | 17.28 | 17.20 | −0.09 ± 0.12 |
| Tier 3 after, minutes | 45.08 | 45.06 | −0.03 ± 0.37 |
| Jobs done | 26.79 | 26.86 | +0.08 ± 0.16 |
| … surveillance | 8.71 | 8.76 | +0.06 ± 0.08 |
| … extraction | 5.87 | 5.84 | −0.03 ± 0.11 |
| Burns | 40.71 | 40.46 | −0.25 ± 0.34 |
| Captures | 12.64 | 12.46 | −0.18 ± 0.21 |
| Banked | 5552 | 5587 | +35 ± 46 |

Visits to the six places, by their hours: how many got the work done, and in how many he was burned. The third column is era 22 at the hours when they WOULD be open (300 worlds), and it is the one to compare with:

| | Open, era 23 | Shut, era 23 | The same hours, era 22: open / shut |
|---|---|---|---|
| Shop | 52% done, 85% burned | 96%, 28% | 56%, 90% / 100%, 35% |
| Bank | 60%, 75% | 97%, 21% | 55%, 72% / 99%, 20% |
| Clinic | 78%, 53% | 99%, 12% | 76%, 54% / 99%, 9% |
| Club | 96%, 27% | 39%, 89% | 93%, 34% / 37%, 89% |
| Restaurant | 69%, 45% | 64%, 78% | 77%, 45% / 66%, 78% |
| Metro | 75%, 60% | | 72%, 65% |
| All six | **72.2%, 59.6%** | **81.9%, 41.4%** | 70.3%, 62.9% / 82.4%, 41.4% |

**What looks like open against shut is day against night**, and it was so without guests: 11789 visits to an open place, 5365 to a shut one. What guests do themselves, in a world of 100 minutes: they notice hands at work 3.0 times, in 1.5 visits; **every one of them but 5 of 7195 got out**, and 2.8 times the alarm went up (the rest: silenced, or at its highest already).
The cover: 2.8% of the time that a guard had somebody in sight, and 0.13 times a world somebody was seen for more than 3 s and not burned (300 worlds; 0 on era 22). **AI Firms never draw in a compound and put nobody down there, so two of the three things a guest notices, and the stunner, are in no reading.**
64 cities of 100 minutes one by one: nobody stood for 20 minutes, nobody was bailed more than twice on one job, nobody went into one compound more than 7 times in 20 minutes. 16 cities of 28 hours: nothing in a wrong state. AI Firms: no rejected command on seeds 4711, 1000, 1685, 90210, 1274 and 1137, over 12000 and 60000 ticks.

**Who has not moved for twenty minutes?** (2026-12-29) Asked of 64 single cities, 1000 to 1063, 60000 ticks each: in 9 on era 14
and 11 on era 13 somebody had stood on one spot for the last 20 minutes and more (in 2 of the 11 only a second man
nobody plays). The causes are in S07. The averages above do not show it, so ask it of every era.
**Ask it with entries, too** (2026-12-29): going in and out of a compound counted as moving. Counted as standing (how often did one man enter one compound within 20 minutes?), era 16 has 10 of 64 cities
with such a Firm, 323 to 600 times; era 17 none, at most 7 times (S07). **Standing on one spot, on era 16 none, and on era 15, the same 64 cities, for 20 minutes at any time, and nobody was bailed more than twice on one job.** Era 14, asked the same way: 9 cities
with such a Firm, 11 with such a man, up to 17 times. The question is asked of a Firm: a second man nobody plays still stands where he was let out (S07).

**Promises that had no guarding test**, found by mutation: Q56, Q57, Q81, Q91, Q94, Q102.
They have one now, `test/rulings_guarded.test.js` (PL-0b). So have Q74, Q138 and Q141, found the same way on
2026-12-27: `test/rulings_page.test.js`. Of 44 mutations of rulings that day the other 40 were red at once (the fourth
green one, Q123, had been undone in a way that changes nothing). The D68 guard tests the difference since SV-1: `test/who_is_who.test.js` swaps an
AI's Firm for a person's and compares everything that is sent.

**Over a restart (SV-2).** `test/world_save.test.js` compares the loaded state with the saved
one by hash AND field by field, because the hash leaves things out on purpose, and then plays
both on for 3000 ticks. `test/restart.test.js` stops and kills the real server;
`test/live_server.js` starts it, for `socket.test.js` too. `test/slots.test.js`: ids and agent
slots. `test/code_key.test.js`: codes and tokens. `test/city_asleep.test.js`: a city that sleeps, by
a clock of the test's own. `ui` restarts its server twice and ends a season in the
page. **Every tool that starts a server gives it a `LEDGER_PATH` of its own**, or it would
play in the owner's saved city; guarded in `version_ports.test.js`.

**Before strangers (SV-3, 2026-12-27).** `money` (prices, through admission, a world and a socket) · `before_he_lands` (the drop-zone reply
compared to the letter over eight hidden things, the landing, heat bands) · `line` and `silent_line` (connections that do not read or have died;
whether the server still holds one is asked of the kernel, `/proc/net/tcp`, because the server tells nobody how many are connected) ·
`kept_a_week` (D86, by a clock of the test's own) · `clock` (the calendar) · `one_server` (lock, files that cannot be read, settings, standings) · `hostile` (paths, more
connections than descriptors). The socket files run on Linux only for that reason. `until` in `test/live_server.js` waits 40 seconds: only a test that fails waits it out.

**Before the deploy (OP-1a, 2026-12-28).** `copies` (a copy a day, the way back, with a real server) · `requests` (rate, table, slow and
silent connections, counted against the client's own files) · `preflight` (every finding, each way) · `deploy` (two versions in a scratch checkout, real servers, a player in the
street: upgrade, a version that is not well, one that does not start, an old one that does not stop or does not save, a new era that waits). `endsBefore` in `test/live_server.js`
ends whatever a test started before its folder goes: a server that outlives it writes the folder anew.

**Browser gates**: on the CPU by default, `SM_GPU=1` for a real GPU, a port of their
own each (`RUNNING.md`); a gate whose port is taken stops and says by whom
(`tools/port.mjs`). `npm run gate` is gone, its script never existed here; the headless
campaign is `debugging/sm_systems.mjs` and the probes.
**An error on the console turns a gate red** (`watchErrors` in `tools/caught.mjs`): a shader that the card refuses is said
there and nowhere else. One thing is allowed, the browser's own word when a gate stops the server under the page. Which programs
are compiled depends on the level: `smoke` and one walk of `mobile` go through all levels and the pixel look.

**Scenes** (`tools/stage.mjs`): `ui`, `mobile` and `dbg_controls.mjs` start the shipped
server with this file preloaded and ask it to put people in place: somebody down beside
him, a standoff, a raid. Sockets, commands and rules stay the real ones. The server never
loads it by itself.

**Era 24, the same instrument** (IN-6c, 2027-01-02: a site keeps its place, S17): 300 cities, 60000 ticks, the same eight sets of dice, paired with era 23. **Never tier 3: the same 4 of 2400.** Tier 3 after 45.15 → 45.06 minutes (−0.09 ± 0.15),
jobs done 26.86 → 26.90 (+0.04 ± 0.07), burns 40.46 → 40.30 (−0.16 ± 0.15), captures 12.46 → 12.45, banked 5587 → 5604 (+17 ± 21). A few of some fifty rows leave their band by a hair, more than chance alone would make; all are small, the
largest 3% (bail 1.06 → 1.03). Sites that are alike beside each other, 300 cities at the start: 479 pairs, 452 by the rule before, 573 without any.

**Era 25, the same instrument** (GI-1, 2027-01-02: what the audit of the guests found, S17, S04): 300 cities, 60000 ticks, the same eight sets of dice, paired with era 24. **Never tier 3: 4 → 0 of 2400** (p 0.125: chance explains it). Tier 3 after 45.06 → 44.83 minutes (−0.23 ± 0.41),
jobs done 26.90 → 26.93 (+0.02 ± 0.18), burns 40.30 → 40.39 (+0.09 ± 0.37), captures 12.45 → 12.31 (−0.14 ± 0.22), banked 5604 → 5603 (−1 ± 49). Two rows that could not be seen before: nobody is arrested in a compound any more, and AI Firms step onto the goods of a place they only watch
8.7 times a world, where they leave them now. Goods taken for an extraction 5.0 a world (4.9 on era 24), by a man who only watches 0 (7.0), without any job here 3.1 (1.6; two sets of dice for era 24): nearly always the man whose watch has just ended, on his way out.
The row for a man who stands without work is up 6% (4750 → 5050 ticks a world, ± 252). Followed in single worlds it is a second man at the tent while the man who is played works; the instrument looks at the first man of a Firm.

**Era 26, the same instrument** (GI-2, 2027-01-02: a compound is off the street in every rule, company needs a clear line, S17, S03): 300 cities, 60000 ticks, the same eight sets of dice, paired with era 25. **Never tier 3: 0 of 2400 on both.** Tier 3 after 44.85 → 44.75 minutes (−0.10 ± 0.12),
jobs done 26.93 → 27.00 (+0.07 ± 0.07), burns 40.39 → 40.40 (+0.01 ± 0.13), captures 12.31 → 12.28 (−0.02 ± 0.08), banked 5603 → 5620 (+17 ± 20). The rows that leave their band go one way: failed jobs 9.66 → 9.56, Defend 4.93 → 4.98 done, lockdown 0.50 → 0.49% of the time. A man in a compound no longer contests a post or calls out the street.
Time in cover among guests 19.35 → 19.19 ticks a world. **No AI Firm gives one of the five orders that are refused now from inside a compound, so the reading says nothing of them**; they are tested one by one (`off_the_street`).
