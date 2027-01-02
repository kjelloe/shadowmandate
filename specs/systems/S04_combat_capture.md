# S04 — Combat, Downed & Capture

*Feeds: M2, M4 (exits) · Depends on: S02, S03 · Status: **AS BUILT** to `sm-era-20` (four men). The first part is the design; where an AS BUILT section differs, that section holds*

## Purpose

Disable-only combat (D6): short, loud, risky. Downed → crawl → rescue or
capture; captured agents go to Holding Sites; exits via bail or re-drop (D17).

## Engine contract

- Module: `engine/combat.js` (slimmed Fireline) + `engine/downed.js` (reused)
  + `engine/holding.js` (adapted `prisons.js`).
- Command: `useItem(agentId, targetCell|targetId)` — primaries resolve as
  short-range area effects (Fireline data-driven area actions). No
  entity-target-lock main interaction (Fireline doctrine).

### Primaries (loadout slot 1) — replaced by the table in "in the hand" below

| Item | Range | Effect | Noise |
|---|---|---|---|
| Suppressor | adjacent `⚙` | instant subdue of one NPC/agent if user is unseen/noticed (not burned); fails loudly if target observes you `❑ pin` | none on success |
| Disruptor | short | disables a sensor/perimeter device for `⚙` ticks | small |
| Sidearm | short | area effect, damages condition → downs at threshold | large; always burns user (S03) |

### Damage & downed

- Condition bands (Fireline readable bands), no HP bar granularity.
- At `downed`: agent drops carried item, enters crawl (Fireline walking-downed
  loop); crawl speed `⚙`; visible to whoever sees the cell.
- Rescue: friendly agent adjacent + `rescue` interaction over `⚙` ticks →
  agent recovers at Move-capped condition. (V1 solo: only relevant via
  Extraction contracts and V2 squads; still implemented for AI Firms.)
- Capture: rival agent or Authority patrol adjacent + `capture` interaction →
  captured; body removed to nearest HoldingSite (rival HQ capture is V2).

### Capture exits (D17)

- State: `heldAgents[]` on HoldingSite; Firm notified through fog. *(Built since era 15 as below: with the Firm at home he comes with the next landing.)*
- **Bail**: command `payBail(firmId, agentId)` — costs
  `bail.pctOfBank ⚙ × tierFactor`; agent released at HQ (if deployed) or next
  drop-in. Only from banked resources (not cache).
- **Re-drop**: player drops in with a new callsign; flat reputation hit `⚙`;
  held agent remains — the world generates an Extraction contract targeting
  that HoldingSite (S06 hook).
- NPCs subdued by Suppressor wake after `⚙` ticks (no capture of NPCs in V1).

## Ruleset data (`data/combat.json`)

Item stats, subdue rules, condition thresholds, crawl/rescue/capture tick
counts, bail percentages, wake timers.

## Fireline reuse

Area-effect combat core, condition bands, downed/crawl loop, prisons →
holding, recovery interactions.

## Gates & fixtures

Headless: suppressor stealth-subdue vs failed-when-observed; sidearm downs
and burns; capture → holding → bail releases; re-drop spawns Extraction
contract. All disable-only invariants: **no entity deletion event exists**
(suite-enforced grep + reducer invariant).

## AS BUILT (M2, 2026-08-04) — `engine/combat.js`

Implemented: suppressor / disruptor / sidearm, condition damage, downed (**nobody crawls**: whoever goes down loses his
route and may give no order, so `agents.crawlSpeed` moves nobody; how it ends: era 15, below),
rescue, capture to Holding Sites, D27 Authority arrests. The D6 no-deletion
invariant is enforced by `test/guards.test.js`, not merely intended.

**`payBail` (D17) SHIPPED in M5 slice 5h:** bank-only (D30), priced as a
tier-scaled share of the bank, releases the agent to its HQ — and because that
happens inside D40's grace window it also restores the contracts the agent was
running. The two rulings only pay off together.

The auto-generated Extraction contract for an agent left in custody (D17's other half)
shipped on 2026-08-07 as D51, below.

## AS BUILT — custody and recovery (D51, 2026-08-07)

**An operative left in custody is ABANDONED, not lost.** The Firm may fold and
extract without them; on a later deployment a **recovery contract** is waiting.
Capture stops being a death sentence and becomes a debt with your name on it.

This resolved a genuine dead end: a Firm whose only agent was captured could
neither work (the agent cannot act) nor leave (the beacon cancelled when the
lead was held). **3 of 8 battery seeds ended with a Firm frozen for the rest of
the world-day.**

The recovery reuses the EXTRACTION machine wholesale — travel, a secure timer on
the objective, carry home — because that is exactly the shape of the job.
`objectiveCellOf` is the single definition of where a contract wants you, and it
returns a Holding Site for a recovery; every stage check and the AI both read
it, so there are no branches anywhere else.

**People pay bail from the bank only** (era `sm-era-13`, D87/Q151). An empty bank opened the HQ's cache, which was
meant for AI Firms, who have no bank. It still does for them. The page says that there is nothing in the bank.

### Five things that each made the feature silently do nothing

Every one was found by measurement, not by reasoning, and none broke a test:

1. **`leadAgent` matched any state except absent**, so a redeploying Firm chose
   its own prisoner and folded again immediately — 18 extractions in one
   world-day. It excludes held agents now, and so does `aiLawfulView`.
2. **Excluding them made the dead loop SILENT** rather than fixing it: 977 ticks
   of `no_agent` with the Firm still marked deployed. Worse than the loud
   version, because nothing in the telemetry looked wrong. The fold now happens
   from the no-agent branch.
3. **`rebuildOffers` released the reservation** when the Firm went home —
   correct for ordinary work, fatal for a debt, which became an anonymous
   contract nobody was on the hook for. Recoveries are exempt.
4. **It was never put on a board.** `rebuildOffers` only considers contracts
   with `reservedBy < 0`, so a job pre-reserved to one Firm was invisible to it.
   Recoveries are inserted directly, at the front.
5. **The AI scored it as unscorable** (`state.sites.find` on a contract with no
   site returns undefined), then scored it *below a courier run*. It is now
   priced through `objectiveCellOf` and weighted by `recoveryPriority` — a value
   judgement stated as a priority rather than smuggled into the reward, since
   inflating the money would distort the economy to say something that is really
   "you do not go back for your own people because it pays well".

Measured after: **0 of 8 seeds stuck** (was 3–4), deployments back to a normal
3–8 per world-day, zero AI rejections, and recoveries completing in live worlds.

## AS BUILT — honest weapons (WH-0, 2026-12-25, era `sm-era-5`)

Items were checked for range and nothing else, and `items.*.ticks` had no
reader. Three well-formed `useItem` commands in one tick took an operative three
cells away, behind a building, from 100 to 55 to 10 to 0. `itemRefusal` in
`engine/combat.js` is now the single gate; the reducer and the AI both call it.

| Refusal (in this order) | When |
|---|---|
| `unknown_item` | No such slot |
| `agent_inside_area` | The user is in a compound: indoors is off the street, and takedown is the verb there (S17). The same word, since era 26, for a pass, a junction box, a house, a bike and the evacuation |
| `item_not_ready` | The agent is still busy with the last item |
| `out_of_range` | Manhattan distance above the item's `range` |
| `no_line_of_fire` | The line is blocked, or the target cell is itself a building or water |

- **Line of fire is the sight rule**, `hasLineOfSight`, from the user to the
  target cell. Buildings block it; cover, fences and (since era 18, D75/Q75) water do not. One rule
  means that whoever is shot at stood where the shooter could look, and since era 18 (Q78) that he
  can shoot back: a line is clear both ways or not at all (S03).
- The target cell must be open as well. Sight never looks AT a wall, but the
  disruptor acts one cell around its target, so aimed into a wall it would have
  reached the guard behind it.
- **Cadence.** Using an item sets `agent.itemReadyTick = tick + ticks`; until
  then every item is refused. The busy time is **shared** by all items (**Q76**).
  A miss and a failed subdue count as use. A refused command costs nothing: no
  time, no burn, no heat.
- An agent inside a compound cannot be hit from the street, though his stored
  street position is the site's cell. Who is off the street, `engine/street.js` says, for every rule (S17).
- `itemReadyTick` is hashed (both twins), copied and mirrored with the agent,
  and cleared on drop-in and redrop. The view sends the OWNER `itemReadyIn`, the
  ticks left; a rival's is never sent.

## AS BUILT — the disruptor has charges (2026-12-29, era `sm-era-17`; D95/Q181, Q183)

It holds `items.disruptor.charges` (3); `refillTicks` (1200) is the time from empty to full. They come back one after another, one each 400 ticks counted from the first
shot. A miss is a use. Holstering brings nothing back; a landing or a new operative has all of them; bail does not refill it. Empty, it refuses with **`no_charge`**, after
`item_not_ready`. The state is one hashed number, `agent.disruptorFullTick`: the tick at which the last one is back. The OWNER's view has
`disruptor: { charges, of, nextIn }` (ticks to the next, 0 when full); nobody else is told. No other item has charges until WH-3.

**Why 120 seconds (Q183):** a stun lasts 300 ticks. A charge that is back sooner than that keeps one patrol out for as long as somebody stands beside it (60 and 90 seconds:
always). With 1200, one patrol can be held for four minutes at a stretch and 80% of the time, two at once 4% (20 minutes, the patrols kept on their cells). AI Firms fire it now and then since era 19 (S07). `test/disruptor_charge.test.js`.

## AS BUILT — the disruptor in a compound (IN-8, 2027-01-01, era `sm-era-23`; D104/Q229)

It may be drawn in a compound while there are guests in it, and used there on a guest and on nobody else: `useItem` with `guestId`. Reach, line, charges and the time the hand needs are those of the street, in the compound's own cells
(`lineRefusal`, `readyRefusal`). Guards and rivals cannot be stunned with it there, and every other weapon is still `agent_inside_area`. What he carried in drawn he can put away. `aim[]` lists the guests, kind `guest`.

## AS BUILT — in the hand (WH-1, 2026-12-25, era `sm-era-6`; D75: Q72, Q76, Q79)

A weapon is in the hand or it is not, and everybody who sees the agent sees
which. `agent.drawn` is 0 (holstered) or the item's slot + 1.

| Item | Range | Busy ticks | Effect | Hand |
|---|---|---|---|---|
| Suppressor (0) | 1 | 15 | Downs, unless the user is burned or the victim is in a standoff with him (**Q82**) | must be empty |
| Disruptor (1) | 2 (was 3) | 20 | Stuns patrols: since era 16 one that is stunned does not walk, see, arrest or answer a call (D94). Three charges since era 17 | must hold it |
| Sidearm (2) | 2 (was 4) | 8 (was 10) | 25 condition (was 45), always burns | must hold it |

- **`draw(agentId, slot)`**: visible at once, usable after `hand.drawTicks` (2).
  Swapping costs the holster time as well. Sets MOVE if he was in HURRY.
- **`holster(agentId)`**: `hand.holsterTicks` (1). Never refused for being busy.
  Neither command can shorten a busy time that is already running, so holstering
  is not a way to reload. Repeating the state you are in is not an order.
- While drawn: HURRY and entering a building are refused (`weapon_drawn`).
  SNEAK and compounds are open; nothing can be drawn or fired inside one.
- **Stop to fire**: `standTicks` (3) without a step, then the route goes on.
- Four shots down somebody: 26 ticks with the draw, the plan's 2.6 s.
- Going down empties the hand. A new arrival starts with empty hands.
- **The AI never draws first.** A temperament with `standoffPolicy: engage` and
  condition above the hurt band answers a drawn weapon within reach; the others
  walk on (**Q83**). The badge errand draws the disruptor. With no use for it,
  the weapon goes away before any other order.

Refusals of `useItem`, in order: `unknown_item`, `agent_inside_area`,
`weapon_holstered` or `other_item_drawn`, `item_not_ready`, `out_of_range`,
`no_line_of_fire`. Of `draw`: `unknown_item`, `not_drawable`,
`agent_inside_area`, `item_not_ready`. Both also `agent_not_active`.

New hashed fields, all scalars and none positional: `drawn`, `standUntil`,
`retreatUntil` (S08). Copied and mirrored with the agent, in both hash twins,
populated in `test/fixture_populated.test.js`.

**View.** Own agents: `drawn`, `aim`, `withdrawing`. `aim` lists the people (or
patrols, for the disruptor) already in view with the engine's own `blocked`
reason or null, so an aim line cannot disagree with the shot. Rivals and
compound occupants: `drawn` only.

**Not built:** charge and refill for other items than the disruptor, noise radius of a shot, spread, bodies
stopping shots (**Q86**, WH-3); what the street does about a
drawn weapon (WH-2); push, stun, cover (WH-3). Aiming by name: era 14, below.

**Still without a reader:** `npcWakeTicks` (**Q77**), `disruptor.disableTicks` (the code uses `stunTicks`),
`downed.crawlSpeed` (the code uses the one in `agents.json`), `bleedoutTicks`
and the whole `tools` block. Rescue and capture take their time since era 14 (below). Both need
one cell (`not_adjacent`, `beside` in `engine/combat.js`, since `sm-era-9`): up, down, left or right, in the
street, and inside a compound in the compound's own cells, never through its wall (**Q116**). An arrest by the
Authority is instant and has its own rule, a patrol within one cell; whoever is in a house or in a compound is off the street and is not arrested there
(era `sm-era-25`). Every capture ends his stay in a compound (`captureAgent`).

## AS BUILT — who may be attacked in the street (WH-1b, 2026-12-25, era `sm-era-7`; D75/Q63, D76/Q86)

`streetAttackRefusal` in `engine/protection.js`, asked last by `reachRefusal`, so
the reducer, the AI and the aim line get one answer. Two more refusals of
`useItem`, after `no_line_of_fire`:

| Refusal | When |
|---|---|
| `street_attacks_off` | The world setting is off and the target is another Firm's agent |
| `target_protected` | The target's Firm is shielded: just landed, its player's connection is down (D31), or the server has just been started again (S10) |

- A refusal costs nothing: no busy time, no burn, no heat.
- **The setting** is per world: `state.streetAttacks` (1 or 0, hashed), from
  `season.streetAttacks` (`"on"`) or the server's `STREET_ATTACKS`. Off covers
  the sidearm and the suppressor against another Firm's agent. Patrols, the
  standoff with its matrix (S08), rescue, capture and takedowns inside
  compounds (D64) are untouched. The same rule holds for people and AI (**Q91**).
- The disruptor works on patrols only, so a rival beside one never blocks it.
- **Landing protection**: `hq.landingProtectionTicks` (600) from a drop-in or a
  redrop, for the whole Firm, wherever its agents are (**Q87**).
- **D31 grace** shields the same way for its 1200 ticks, and so does the shield after a
  restart (`firm.shieldUntil`, S10). No grace out of a fight: below.
- **A rival sees a landing and nothing else (Q113, era 11).** Only a human can lose a
  connection, and D68 rules that the human/AI split is never disclosed. `rivals[].protected`
  and the reason on the aim line (`aim[].blocked`) are for landing protection only; for the
  other two he looks like anybody and the line is clear. A shot at him is refused as always, at
  no cost, with the one reason there is for all three. That a refusal comes where no mark
  was tells the shooter that it was no landing; that much is accepted.
- **The Firm's own first hostile act ends all three** (**Q88**): drawing, using an
  item on a rival, a shot, ENGAGE, capturing a rival, a takedown on a rival,
  entering a rival's HQ perimeter, looting. Event `protectionEnded {firmId}`.
  Walking, WITHDRAW, holstering and entering a compound do not.
- ENGAGE hurts nobody by itself since era 14: its shots are items, so protection covers the standoff (closes **Q90**).
- A non-aggression pact (S08) stops new standoffs, not items. An item used on a partner ends it (era 14, below).

### No grace out of a fight (WH-1c, 2026-12-25, era `sm-era-8`; D77/Q89)

`firm.fightUntil` (hashed, not positional) is set to `tick +
season.fightWindowTicks` (100) for BOTH Firms by:

| Act | Read from |
|---|---|
| A shot with the sidearm. One that hits nobody counts for the shooter only | `shotFired` |
| The suppressor on somebody, whether it works or fails | `agentSubdued`, `subdueFailed` |
| ENGAGE in a standoff, by button or by drawing, from the moment it is chosen; again when it ends in blows or the other withdraws from it | `standoffChoice`, `standoffCombat`, `standoffWithdrawn` |
| Laying hands on a downed rival, from the first tick; again when he is taken | `handsStarted` with `act: capture`, `agentCaptured` with a Firm |
| A takedown on a rival in a compound | `agentDumped` |
| A rival on his feet inside the HQ perimeter, every tick he is there (looting included) | `stepPerimeter` |

These are the acts between two Firms that took effect. They do not count:

- a **refused** act. Trying to shoot a protected Firm would otherwise take its
  grace away for nothing;
- **drawing** outside a standoff: a drawn weapon does not say at whom (**Q97**);
- anything with the **Authority** (patrols, arrests, guards, the disruptor): the
  grace is a shield against Firms, so a quarrel with the police says nothing;
- a standoff nobody ENGAGEs in, and a raid that is announced but not there yet.

A disconnect with `tick < fightUntil` gives **no grace**, and none starts later by
itself (**Q96**): the agents stay in the world, as open to attack and raids as any
connected Firm's, until the player comes back and leaves in peace. `fightUntil`
does not touch landing protection and is in no view.

**What a loud act costs** (tested): every shot, hit or miss, burns the shooter
and raises his district by `standoffCombat`, plus `burn` the first time. The
victim gives nothing away. A suppressor that works is silent; one that fails
costs `burn`, now also when its user was burned already, which used to be free.
A loud act starts the burn cooldown again, or somebody could cool off while
shooting. The `noise` values of the items still have no reader (WH-3).

## AS BUILT — hands take time (UP-1, 2026-12-28, era `sm-era-14`; D75/Q77, D81/Q116)

`rescue` and `capture` begin an act; `stepHands` ends it after `downed.rescueTicks` (30) or `captureTicks` (25) world ticks.
He stands beside the man, still: whatever route he had is dropped. State: `agent.handsOn` (who) and `handsTicks`, hashed,
not positional; which of the two it is, the Firms say.

| It breaks off | `handsStopped.reason` |
|---|---|
| He is hit by a shot (a miss does nothing) | `hit` |
| Either of the two takes a step, or he goes through a door | `step` |
| He draws or uses an item: one pair of hands | `let_go` |
| He goes down himself | `down` |
| The man is gone: on his feet, arrested, taken by somebody else | `gone` |
| A shield came up over the man a rival is taking (era 15) | `protected` |

- Begun again it starts from nothing. Pressing twice goes on. An order to the cell he stands on is no step.
- **One of a kind at a time** (`hands_on_him`): a friend and a rival may race for the same man, two captors may not. When
  both are done on the same tick **the friend has him**: his act is longer, so he began first. No slot and no Firm number decides.
- Beginning a capture is hostile (ends his own protection, Q88) and a fight (Q89). A rescue is neither.
- Placed after movement and before the watchers and the arrests, so a man helped up on this tick is not taken lying down.
- **Who is told.** Both Firms get `handsStarted` and `handsStopped`; the view has the progress (`agents[].hands`, `agents[].inHands`)
  for the one at it and the one it is about. **Somebody who looks on sees that he kneels there (`rivals[].atHands`, yes or no) and
  not how far he is**: what a rival does is public like a drawn weapon, how long he needs is not (specs/10, 6.8; D45).
- The AI does both by the same commands (S07).

## AS BUILT — whoever is named is whoever is hit (WH-3a, 2026-12-28, era `sm-era-14`; D76/Q86, D83/Q134)

- `useItem` names `targetAgentId` (sidearm, suppressor) or `patrolId` (disruptor). The shot goes to where that one is NOW, and
  whoever shares his cell has nothing to do with it: nobody who lies there absorbs it, and a protected operative shields only himself.
- **For somebody he cannot see there is one answer, `no_target`**, wherever that one is: far off, indoors, in custody, or nobody (D68).
  In sight: `target_down` when he lies there, else the refusals of the table above.
- **Orders without a name still work, for a page that was open over an update**: by cell, whoever is on his feet there. With two of
  them the engine does not choose: `which_target`. A shot at an empty cell stays a miss. The game itself sends names only.
- **Takedown** in a compound names `targetAgentId` or `guardId`; without a name it takes the only one there is, else `which_target`.
  The view lists who is in reach (`areas[].takedown`).

### A shot at a partner (D80/Q107)

A shot, the suppressor (also when it fails) or a takedown on a pact partner goes, ends the pact on the spot and costs the attacker
`standoff.pactBreakReputation` (8) standing: event `pactBroken`, told to both. A refused one breaks nothing, nor does a shot at somebody
beside him. A person's standing is written down at once (`World.settle`). Since era 15 **a partner taken
prisoner and a partner's tent emptied end it as well** (D91/Q160), when it is done, not when it is begun; the Authority breaks no pact.

## AS BUILT — nobody lies there for good (FX-1, 2026-12-29, era `sm-era-15`; D92: Q163, Q165; D91/Q160)

- **Whoever lies in the street is taken in by the Authority after `arrest.downedTicks` (1200 ticks, two minutes)**, wherever he
  is. A patrol beside him takes him at once, as before. The count is `agent.downTicks`, his own; it begins where he is laid down,
  for a takedown at the door of the compound.
- **Hands on him stop the count**, a friend's or a captor's, and it goes on where it was when they are broken off. Hands laid on him
  on the last tick are finished: they are asked before the arrests (tick order), and nobody is found while they are on him.
- **`surrender` (49)**: he gives himself up, in custody the same tick; only for a man who lies there (`not_downed`), only by his own
  Firm, also with hands on him. Afterwards bail, a replacement or a recovery, as always.
- `agentCaptured.why` says how: `captor`, `patrol`, `found`, `surrendered`, `left` (his Firm went home, S05). To his Firm and to a captor.
- **Nobody lies there without a Firm in the city**: extraction and a city that falls asleep take him into custody (S05, S10). With a
  second man of the Firm on his feet it is the same count; custody then leaves the other one in the field.
- **One way down.** Shot, suppressor, takedown and arrest all go through `downAgent`: hands off, weapon gone, what he carried
  falls. A compound's goods are then in their place again, whichever way he went down.
- **Protection covers a man on the ground** (Q165): no capture begins while his Firm is shielded, on landing, after a lost connection or a restart,
  and one that is under way breaks off. The refusal is `target_protected`, as for a shot. The Authority is no Firm and may take him.
- **Bail with the Firm at home**: he is free, waits there, and is the one who lands next. What he was working on is given up.
- **A refusal tells no more than the view does** (D68). Whom he cannot see he gets one answer about, `no_target`, for capture and
  rescue as for a shot. The other orders: S11. Test `refusals_say_no_more`.

## AS BUILT — four men (RL-2, 2026-12-30, era `sm-era-20`; D100/Q196)

**A Firm has at most four men in the city**, free, down or in custody (`MEN_PER_FIRM`): the city has 64 places, sixteen Firms times four. When a fifth is needed, at a landing or for a replacement,
`placeForAnother` (engine/hq.js) lets the one go who has been longest in custody (`agent.heldSince`, hashed; the lower number of two taken on one tick). He leaves the city: his cell, the job to fetch
him and whatever he had himself go with him, without cost. His Firm gets `operativeLetGo` and a sentence. With four free men there is no fifth: `no_place_left`. No order of today comes to that, because
a replacement needs that nobody is in the field, and whoever goes home takes his men with him.

Before, men left in custody kept their places for the season. After 4 to 10 hours awake all 64 were taken, and whoever landed then had an HQ and no operative. `test/four_men.test.js`, `debugging/dbg_long_city.mjs` (S14).

## To pin

`❑` suppressor against somebody who has noticed you outside a standoff · `⚙ tune` bail % and rep hit.
(Authority arrests use this capture path — ruled, D27.)
