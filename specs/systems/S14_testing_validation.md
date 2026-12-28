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

## Where the instruments stand (2026-12-26, `sm-era-12`)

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

**Queued for HS-1**: `batch/tasks/0006-pacing.json`, `pacing 300 60000`, at `94ca9b1` (2026-12-26). No response on
2026-12-27. The same again right before CE-1. Then the A/Bs above, on the same worker (**Q132**).

**Batteries and the random seats (SV-1).** `sm_worldday` and the probes seat their AI Firms
with `spawnAiFirms`, as before: numbers 0 to 2, from the seed. Nothing in them has to
change, and their rows did not. On a server the AI Firms have random numbers; a number has
no effect on play (S07), so a battery still measures the game that is played. Tests that
name Firms by number say so with `SEATS` from `test/helpers.js`; the rest draw.

**Held for the 36% (D73, D74, D75/Q66):** the public deploy, street pace (CE-1) and
everything after it. The current era has the local reading above and no battery.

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

**Scenes** (`tools/stage.mjs`): `ui`, `mobile` and `dbg_controls.mjs` start the shipped
server with this file preloaded and ask it to put people in place: somebody down beside
him, a standoff, a raid. Sockets, commands and rules stay the real ones. The server never
loads it by itself.
