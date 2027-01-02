# S07 — AI Rival Firms

*Feeds: M5 · Depends on: S03–S06 · Status: **AS BUILT** to `sm-era-20`; what an AI Firm still does badly is at the end*

## Purpose

2–3 AI Firms that ARE the V1 world (D13): they drop in, run real contracts,
raise heat, raid, and evac — through the same commands as a player. They are
also the measurement instrument (firepower doctrine: AI regency is developed
with gameplay-grade rigor).

## Engine contract

- Module: `engine/ai_firms.js` (adapted `ai_regency.js`); deterministic,
  staggered scheduler; **lawful knowledge only** (AI reads its own fog-filtered
  view, never raw state — suite-enforced).
- AI Firms issue the same commands as players (`dropIn`, `move`, `accept`,
  `activateEvac`…). No AI-only mechanics.

### Doctrine (the behaviour loop)

1. **Deployment rhythm**: each AI Firm follows a seeded schedule of
   deployments (`⚙` per world-day-equivalent, only while world is live — D16),
   duration **no longer targets a band** — D11's 40–60 min figure was retired
   by D69, because the batteries showed more, shorter deployments and that is
   correct for a drop-in/drop-out game.
2. **Contract selection**: from its own 5 offers, score by
   `reward / (distance + risk(heat, tier))`; personality weights per Firm
   `⚙` (one cautious, one greedy, one aggressive — gives worlds texture).
3. **Execution**: navigate in Move; switch Sneak near patrols (S03 awareness
   from own view); burned: see "The loop of rescues" below.
4. **Raiding**: aggressive personality may target a deployed rival HQ
   (including the player's) when its own board is weak: approach, trigger
   perimeter (accepted cost), loot after `lootTicks`, flee to own HQ. Fires
   the D21 race for the defender.
5. **Standoff policy** (S08): deterministic per personality —
   cautious→Withdraw, greedy→Negotiate, aggressive→Engage if
   condition advantage else Withdraw `⚙`.
6. **Evac**: banks when cache ≥ target or board exhausted; holds the 30s.

### Which Firms (D80/Q106, `sm-era-9`)

On a server the AI Firms have random numbers and names, handed in by the server
(`seatFirms`, S11); so are the tick of the first landing and the server's part of the city's dice.
Batteries, probes and most tests use `spawnAiFirms`: the lowest numbers, the first names, landing ticks
and dice from the seed. When it decides: once in `decisionCadence` (10) ticks on the whole, at no beat (era 19).
The number itself changes nothing: over 40 seeds and 12000 ticks, low against random
numbers gave 129 and 131 completed contracts, 274 and 272 captures.
On era 12, 150 worlds of three AI Firms with one temperament: 3.3, 2.9 and 3.0 completed for the lowest,
the middle and the highest number, lowest minus highest 0.3 ± 0.4.

### Between two sorties (D81/Q114, `sm-era-11`)

An AI Firm that has left the city stays away for 600 to 6000 ticks, one to ten minutes
(`deployment.pauseMinTicks`, `pauseMaxTicks`), rolled from `state.rng` when it leaves
(`restBetweenSorties`). It used to land again exactly ten ticks later, which no person does.
The first landing in a city is drawn as before (`minGapTicks`; on a server from the secret).

When the city falls asleep they go home (S10). The pause stands still with the city: by the
calendar they would all be due when it wakes, and land at one and the same tick.

### Nothing there (D82, `sm-era-12`)

An AI operative who stands where the goods should be, with empty hands, gives the job up
(`aiDebug` reason `nothing_here`) and walks out. He used to stand there for ever: the compound was
empty after the first extraction of the season (S06). He asks his own hand and nothing else, so it
also covers a pass he has lost.

### The loop of rescues (2026-12-28, `sm-era-13`; D83/Q132)

An AI Firm went for its man in custody because that job counted double, was caught on the way, and owed
two. Three rules, each measured alone and together (S14):

- **A rescue is weighed like any other job**: pay against way, work and heat (`recoveryPriority` 1). It is still
  taken when it is the best there is.
- **Of two operatives it plays the one who has the job** (`aiLawfulView`). It played the lower slot, often the man
  just freed, and the rescuer stood at the holding site with the job. Since era 14 `leadAgent` says it for everybody (S05).
  The other one stands where he is until then.
- **Burned, he waits where he can cool down** (`waitingPlace`): outside the alarm radius of every site, out of sight of guards
  and cameras, and not in a locked-down district, where nobody cools; on the way to a site he stops short of it. With the whole
  city locked down he hides. A post is held all the same, and somebody with goods in his hands walks on.
- **Burned again on the same job, he goes through with it** (`burned.hides` 1): something sees him every time he comes. In a locked-down
  district he would stay burned, so there the job goes back after more than `burned.givesUp` 3 burns.
- The rule that sent a burned man home from a hot district (doctrine 3) is for defenders only now. It turned him round at every decision.

He asks `perceivedBy`, the rule that sees him, so he never takes a place for dark that is not.

### Telemetry (instrument-first doctrine)

`aiDebug` per Firm: decisions with scores, aborts with reasons, raid attempts
(success AND failure — telemetry must record failure). Exposed to probes.

## Ruleset data (`data/ai_firms.json`)

Personality weight sets, deployment rhythm, raid thresholds, abort rules,
standoff policy table.

## Gates & fixtures

M5 gate: AI-vs-AI worlds 12–16k ticks × 5 pinned seeds, zero invariant
violations; census shows contracts completed, raids attempted, evacs held by
AI. Battery (n=300 world-days): burn rate, heat trajectories, rep spread,
raid frequency within tolerance bands (S14 owns the bands).

## AS BUILT (M5 slices 5a–5c, 2026-08-04) — `engine/ai_firms.js`

Implemented: `aiLawfulView` (the only accessor the decision function may use —
enforced by a structural test), three temperaments, contract scoring by
payoff-over-risk, execution doctrine with stance switching, go-home-then-evac,
hot-district abort, and raiding for aggressive temperaments. Driven from
OUTSIDE the reducer by `stepAiFirms(state, rules, apply)` so the AI is a player
issuing ordinary commands, never a privileged subsystem.

**`stepAiFirms` returns its events, and `aiDecide` returns its telemetry.**
Both were originally written to push into `state.events`, which the very next
`apply()` discards — a full world-day of decisions produced an empty debug
census while looking healthy. Anything driving the AI must consume both.

**The rejection log is the AI's bug report.** A well-behaved AI issues ZERO
rejected commands. The first run produced 1324 `move:no_route` and 136
`activateEvac:not_at_hq` per world-day, which led to three AI fixes and the
discovery of the drop-zone stranding bug (S01/S05). Watch this number.

**NOT implemented:** AI Firms do not use vehicles (D34 allows motorbikes; slice
6b). The standoff policy is consulted since slice 5d (S08).

## AS BUILT — a weapon in the hand (WH-1, 2026-12-25, `sm-era-6`; D76)

- **Outside a standoff the AI never draws first**; in one its ENGAGE draws (era 14, S08). When a rival within reach has a weapon out, the
  temperament with `standoffPolicy: engage` draws and shoots back while its condition
  is above the hurt band; the others walk on (Q83). Running home comes with WH-2.
- It leaves a pact partner alone. When a partner shoots at it the pact is over (S04), and it answers like anybody.
- It asks the reducer's own gates (`drawRefusal`, `itemRefusal`, `reachRefusal`), so it
  keeps to range, line, cadence, protection and the street setting without a refusal.
- **So no AI-only battery measures weapons**: a census of 24 worlds found two
  standoffs and no weapon drawn. Staged tests in `test/hand.test.js` run the fight.

## AS BUILT — hands, bail, a fight (2026-12-28, `sm-era-14`)

- **It helps its own man up** when he lies within `hands.rescueCells` (10), and **takes a rival prisoner** who lies within `hands.captureCells` (2),
  if its temperament fights; the others walk on, and a pact partner is left alone. The same commands, the same 30 and 25 ticks,
  standing still.
- **It pays bail** (D17, D30; D87 keeps the cache open to it for that). With nobody left in the field it buys its man out of the
  cache at its HQ, a tier-priced share as for a person, before it thinks of a replacement or of folding. The branch had stood where
  it was never reached since D51: 0 bails in every world measured. **Not while a patrol is within 8 cells of the door, nor in a district
  of heat 3 or more**: he comes out at the tent, and was caught there again 26 times in a row in one world-day until the cache was empty.
- In a standoff and after it: S08.

## AS BUILT — it buys upgrades (AI-2, 2026-12-29, `sm-era-17`; D91/Q161)

Between two jobs, with money to spare and a market near, an AI Firm goes in and buys what its temperament wants next. The order is a
person's (`BUY_ITEM`), and so are the price, the walk, the door and every refusal. It pays from the cache at its HQ, as for a pass and for bail, because it has no bank.

| Temperament | Wants, in this order | Why | Keeps back |
|---|---|---|---|
| cautious | boots, jammer, harness | not to be heard, then not to be filmed | 200 |
| greedy | harness, jammer, boots | every load is home sooner | 150 |
| aggressive | jammer, boots, harness | it goes in where the cameras are | 120 |

- **One at a time, and it saves for the next in its list.** `upgradeWanted` says yes when the cache still holds `keepsBack` after the price. That is never less than the
  cheapest pass costs, and bail is a share of what is there, so both stay possible. Asked on the way and again at the counter; with the money gone he leaves.
- **Before it goes home**, because what an AI Firm has banked it cannot spend any more.
- **The market** (`marketFor`): the nearest within `market.detourCells` (24) that he can walk to, none in a district that is locked down. He knows of heat what a player
  sees without paying, the band (D20). Not with a job in hand, not burned, and an order to raid goes first.
- **What a rival could notice** (D68). No field, event or refusal tells what another Firm owns. Three things could have:
  - *An upgrade that no AI Firm ever has*: a man who carries something at full speed would be a person. So all three temperaments want all three.
  - *The time in the shop*: in, bought and out in the same two seconds every time. He buys at one decision in `counterDecisions` (6), a few seconds up to half a minute, by the
    dice of the city. Since era 19 a pass takes him as long.
  - *A new era*: people keep what they paid for (Q162), so AI Firms do too (`carried.ai`, S10).
- What it knows about its own upgrades: nothing. It walks and hides as before, except that `waitingPlace` asks `perceivedBy`, which counts them.
- What it is worth to them: S14.

## To pin

`⚙ tune` all personality/threshold numbers by battery. (AI vehicles ruled,
D34: motorbikes only in V1 — courier flavor; full vehicle use in V2.)


## AI-1 — the AI buys its way in, and waits for dark (2026-08-27, owner-ruled 4A)

- **Purchases from the CACHE**: the payBail funding split now covers dialogue
  and shop purchases (reducer, isAi-scoped — D30 keeps players bank-only; the
  server's ledger settle skips AI events for the same reason). The AI buys
  the cheapest credential source covering a site's tier, DERIVED from the
  payload content (`credentialSourceFor`, exported and tested).
- **The scorer prices the badge** instead of declining secured work: cost off
  the reward, decline only when unpurchasable or unaffordable from cache.
  The old 8f decline had been DEAD since D51 (synthetic objective object
  carried no securityTier) — secured work was silently accepted all along,
  which taints the 8h-era readings of extraction/acquisition shares.
- **The errand** runs on player commands (walk → enter → buy → leave), with
  affordability re-checked at the counter (cache resets on extract) and
  ABANDON as the honest way out. The buy decision lives at the AGENT_INSIDE
  early rule — a pre-existing "indoors → leave" rule made any later branch
  unreachable (536 enter/exit pairs, zero purchases, in the first probe).
- **Wait for dark**: entry into a mission area defers while night is at most
  `waitForNightTicks` (2400) away — sneak-hold at the door, then in. A long
  wait is never taken; contract clocks keep running.
- **Still off**: the guard-lift errand (measured pure cost, see S16); the
  scorer has no general night term (burn probability by phase) — battery
  question, era-1.
- Probe: `debugging/dbg_ai_credentials.mjs` (live frequency = economics).

## The redrop (Q48, 2026-08-28)

"No AI-only mechanics" cuts both ways: a player-only option would quietly make
every AI Firm fold where a human would fight on, and since D11/D19 are verdicted
from these runs, an AI that cannot take an action a player takes constantly is
reporting on a different game.

The AI redrops when it has **unfinished accepted work** and its reputation is
above `redropDebtFloor`; otherwise it folds and banks. Note the incentive runs
opposite to the obvious guess — folding EXTRACTS, so a fat cache is a reason to
go home, not to stay.

**The first gate was completely unreachable** and looked perfectly reasonable:
it required `reputation - cost >= floor`, and AI Firms start at reputation 0 and
only earn it by extracting cleanly, so nothing could ever pay 8 up front. Zero
redrops across four seeds and eighteen captures. The branch reads fine; only
counting the EVENT found it — the dead-8f-scorer-gate shape, in code written
while thinking about that exact lesson.

Two smaller ones from the same edit: the decision read `state.contractPool`
directly (the lawful-view guard rejected it — `aiLawfulView` gained
`myAccepted`, because a Firm's own job list is its own knowledge but
`myContracts` hangs off an agent it no longer has), and the debt floor was a
float expression that tripped the no-floats guard. It is a ruleset integer now.

Reachability verified: 2–3 redrops per 20k-tick world on 4 of 5 seeds (the fifth
had no captures), zero AI rejections across five seeds.

## AS BUILT — it lets go (FX-1, 2026-12-29, `sm-era-15`; D92)

Found by following 64 single cities for 100 minutes each; none of it showed in an average.

- **Taken prisoner twice on one job, it gives the job up with the second bail** (`patience.timesTaken` 2). It used to buy the same man out for
  the same job on the same road up to 18 times.
- **What it has given up it leaves alone for a while**, or the board would hand it back at once: that job for `patience.jobTicks` (an hour), whether it was
  taken on it too often or burned too often; after a deadlock (S06) every job at that site for `patience.siteTicks` (ten minutes). `firm.staysAway`, hashed, AI Firms only:
  a person's Firm keeps away from nothing.
- **Its burns count on the way back too**: with goods in hand it still goes through with it, but in a locked-down district, after more than
  `burned.givesUp` burns, it lets the job go like any other.
- **It goes in at the door of its own job** (S06), and out again if it finds itself in another's compound.
- **It gives itself up** when it lies there with nobody else of the Firm on his feet, not before `surrender.minTicks` (300) and then at each decision with one chance in `surrender.oneIn` (65;
  era 19), so sometimes not at all: then it is found. If only people did it, whoever saw it would know one (D68).
- It does not go for a man whose Firm is shielded.
- Not a fault: six minutes in one place is a surveillance pass, three a wait at a defended post.

**What it still does badly.** A second man it has got out of custody stands where he was let out until the Firm goes home: one is played at a time
(S05). A raid on a partner's tent costs it the pact and its standing, and it does not weigh that.

## In and out for ever (2026-12-29, repaired in `sm-era-17`)

Goods out of a compound stay in his hands when their job is over. In the compound of his next extraction job an AI Firm asked only whether he had goods, not whose, so it took him out
again, and in again, once a second until something happened to him. In 10 of 64 cities on era 16. Now it asks `carriesFor` (S06, engine/goods.js), as the contract machine does: he goes to the goods
of this job, the old ones go back to their place as he takes them (`carryDropped`), and he goes home. `test/ai_lets_go.test.js`.

A Firm with an empty tent whose board holds almost nothing but jobs that ask for a pass waited, on its feet, for up to three quarters of an hour (city 29907): era 19, next section.

## AS BUILT — it puts a patrol out, and goes by no beat (AI-3, 2026-12-30, `sm-era-19`; D95/Q182, D68)

**The disruptor** (`patrolInTheWay`). By a person's orders (draw, use, holster), with his three charges, his reach of two cells and his line. For two reasons only:

- a patrol within reach while he is noticed or burned, on his way or at a post;
- a patrol within reach that keeps him from planting his charge (the window of S06), seen or not.

He goes after none, waits for no refill and puts it away again. At each decision he takes it out with one chance in `disruptor.oneIn` (8): with a patrol within reach
for the three seconds between noticed and burned he does it about one time in five. How often that is in a city: S14. If he never did, a stunned patrol would mean a person; if he always did, an AI. The rate stays until the playtest (D98/Q193).

The old errand for a badge (`security.json`, `aiSeeksCredentials`) stays off. Measured anew on era 18, one run of 300: 1.3 badges a world for 2.9 ± 0.8 more captures and 1.5 ± 0.5 fewer jobs.

**What a rival can tell** (D68). When it decides, how long it is in a shop, when it gives itself up and when it takes the disruptor out go by the dice of the city, which nobody is sent (S11).
It weighs the heat of a district by the band a person is shown (D20). `test/ai_habits.test.js` compares cities that look the same to everybody in them.
What still differs is in what it does, not when: an AI Firm lands with an empty tent and no bank, so it can buy nothing before its first job. So one landing in four begins with a look round a market (next section).

**A board that asks for passes** he cannot pay for, and nothing else he would take: after some three minutes (`patience.boardOneIn` 90, once to go home and once to call the ship) he flies home and tries another landing. Since era 20 whatever the reason (next section).

**At the door of a site he has to watch.** Burned more than once on a job he goes through with it (above), but burned he may not go in to watch, and in sight of the camera at the door he does not cool: since era 17
he could stand there for good, 33 minutes in one city of 64. Now he walks away from there and cools like anybody, and after more than `burned.givesUp` burns the job goes back.

## AS BUILT — a look round, a band, and no stroke of the clock (AI-4 in RL-2, 2026-12-30, `sm-era-20`; D98/Q192, D20, D68)

- **One landing in four (`market.looksOneIn`) begins with a look round the nearest market** that it would go to for an upgrade. `hq.looks` (hashed, sent to nobody) says so until he comes out or takes a job. He stays as
  long as somebody who buys, and buys nothing.
- **Heat by the band** a person is shown, in the last two rules that read the number: burned at its post the cautious Firm breaks off when the district is tense, the other two in lockdown (`abortAtBand`), and a man
  is bought out only while the band at the HQ says calm.
- **Nightfall**: whoever has waited at a door for the dark goes in at some moment of its first minute (`nightfall`), half a minute in the middle.
- **A guard in sight of the way** in a compound: he goes all the same at one decision in `ring.oneIn` (4), as long as before on the whole, and once on his way he does not turn round. Guests hide him from it only where he has a clear line to them (S03, era `sm-era-26`).
- **Who is off the street** an AI Firm asks where the rules do (`engine/street.js`, S17): from inside a compound it sees no rival and no tent, and gives none of the orders that need the street.
- **A board with nothing for him** sends him home, whatever the reason: a pass he cannot pay, jobs he leaves alone for a while, no jobs at all. Until era 19 only the passes did, and one Firm of 128 cities stood for
  26 minutes, on its feet, before five jobs it had all given up.
- **A gap that does not come**: at a site with a charge to plant, where the round of the patrols leaves none, he waits a quarter of an hour (`patience.waitTicks` 9000) and then lets the job go, at one decision in
  `waitOneIn` (45), and leaves it alone for an hour. Without it one Firm in 50 long cities stood there for more than 20 minutes. A person may wait as long as they like.
- **The seller falls silent while he looks round**: an informant in a district that has gone into lockdown sells nothing, so he leaves. Since era 19 he could stand there and send an order that was refused.
- Four men, and who makes room: S04. The same for an AI Firm.

## The slow street (CE-1, 2026-12-29, `sm-era-16`)

No rule of an AI Firm changed. What it meets did: a patrol takes 43 ticks for a cell of its round and 18 when it has been called out (S02), and has half its sight behind it (S03).

- **It waits longer for a gap.** Two of its rules wait until no patrol is near: a charge is planted with none within 7 cells of the site, and a man is bought out with none within 8 of his HQ.
  With nobody called out, 20 cities: at the third of the places where a patrol comes by at all the longest wait is 68 seconds in the middle (5 before) and ten minutes at one in ten (86 seconds).
  At 24 of 317 sites and 47 of 680 doors a round never leaves that distance (19 and 41 before), so there nobody waits to any purpose unless a call takes the patrols away. No Firm stood still for
  20 minutes by it in 64 cities (S14).
- **One thing did hold them, and that check could not see it** until era 17: in 10 of the 64 cities a man went in and out of one compound once a second, for up to 82 minutes (next section).
- **It does not know that a patrol has a back**, and plans no way round one. A person does, so these cities say how a Firm fares that walks as if nothing had
  changed: what the back is worth to somebody who uses it is not in the numbers.
