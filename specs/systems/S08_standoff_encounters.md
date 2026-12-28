# S08 — Standoff & Encounters

*Feeds: M5 · Depends on: S04, S07 · Status: **AS BUILT** to WH-3a (`sm-era-14`); the last section holds where it differs*

## Purpose

The signature confrontation (D22): proximity triggers a 10-second
simultaneous-choice standoff. V1: player UI vs AI policy. Protocol designed
now so V2 swaps in a human without change.

## Engine contract

Module: `engine/standoff.js`.

### Trigger

Two agents of different Firms in same/adjacent cells, both aware (each inside
the other's sensor radius — an unseen Sneaking agent does NOT trigger; being
unseen is the counterplay). Event `standoffStarted(agentA, agentB)`.

### Protocol (pinned)

1. Freeze both agents' movement `❑ pin` (proposal: movement locked, timer
   10s = 100 ticks).
2. Both sides see: rival Firm name, reputation, condition band. *(Built: the Firm's
   number and reputation. No name, no condition.)*
3. Each submits `standoffChoice(engage|withdraw|negotiate)` before timeout;
   no choice → Withdraw.
4. Resolution matrix:

| A \ B | Engage | Withdraw | Negotiate |
|---|---|---|---|
| **Engage** | combat (S04), both burned, heat +1 | B disengages 3 cells `⚙`, A cannot pursue for `⚙` ticks | combat — negotiator caught out `❑ pin` (proposal: negotiator gets first Withdraw step) |
| **Withdraw** | — | both disengage, no penalty | both disengage |
| **Negotiate** | — | — | **pact**: 5 min non-aggression |

5. Pact: `pacts[] {firmA, firmB, expiresTick}`; while active, standoffs
   between the pair don't trigger and perimeter alarms still fire (pact ≠
   trust). AI honours pacts (S07 policy consults pacts first).

### Other encounter options (design doc)

Ignore and Shadow are emergent (fog + not triggering); Intercept = moving
into the rival's path to force the trigger. No extra engine mechanics in V1.

## Client (S12)

Standoff panel: rival identity, 10s radial timer, three buttons; mobile-first
sizing; result toast. Choices are commands — server-authoritative.

## Ruleset data (`data/standoff.json`)

Timer ticks, disengage distance, no-pursue window, pact duration.

## Gates & fixtures

Headless: every matrix cell resolves as specified; pact suppresses re-trigger
and expires. Client acceptance: panel appears, buttons submit, timeout
defaults to Withdraw. Battery: standoff frequency and outcome distribution
per AI personality (S14 bands).

## AS BUILT (M5 slice 5d, 2026-08-04) — `engine/standoff.js`

Implemented: mutual-awareness trigger, 10s timer, the full resolution matrix,
timed non-aggression pacts (which also suppress re-triggering), and AI answers
by temperament.

Two rules made explicit because they are easy to erode later:
- **An UNSEEN agent never triggers a standoff.** Staying invisible is how you
  decline the encounter — the stealth pillar restated at rival contact.
- **Silence resolves as Withdraw.** A player who freezes backs off; nobody
  starts a firefight by failing to click.

Engage-vs-Negotiate resolves as `standoffBetrayed`: the negotiator takes the
hit but gets the first step away, so an ambush hurts without being an execution
(D6). An aggressive temperament withdraws when badly hurt — asserted at 5%
condition, because a disposition is not a death wish.

Movement is not frozen during the standoff (the `❑ pin` below). At MOVE an agent
covers three and a half cells in the ten seconds, so he can walk out of contact
while it runs; it is still settled at the end, wherever he is.

## AS BUILT — the hand and the walk (WH-1, 2026-12-25, era `sm-era-6`; D75)

**When it opens (Q72).** Both on the street, both holstered, and neither still
walking away from another standoff. Not in a compound: takedown is the verb
there (S17, **Q84**).

**Drawing is ENGAGE (Q72)**, whichever item, and whatever that side had chosen
before; holstering again does not take it back. `standoffChoice` then carries
`byHand: 1`. Trying the suppressor on the rival fails loudly and counts as
ENGAGE too (**Q82**).

**A sidearm shot ends it (Q72)**: fired by either side, or into either side by
anybody. No matrix, no retreat. A miss counts; the disruptor does not, or it
would be a free way out. **ENGAGE by button** is the same act since era 14 (below).

**Somebody leaves the street** (down, held, in a building or a compound): it
ends with `reason: "left"` and nothing else happens. Before, the matrix still
ran, and moved people who were lying down or already in a Holding Site.

**A withdrawal is walked (Q79).** It was a jump, first into walls (before WH-0),
then up to 10 cells away to a legal cell.

- Direction: the axis on which the two are further apart. In the same cell their
  places within it decide; on the very same spot the lower id goes north and the
  other south, because an east-west rule would not survive mirroring.
- Goal: the street cell nearest to `disengageCells` straight back, among those he
  can walk to in twice that many steps without entering the rival's cell. Never
  within 1 cell of the rival, nor of where the rival is himself retreating to.
  In a dead end he squeezes past (287 of 6,289 enumerated positions).
- It is an ordinary route: own stance, terrain, own pace. Another order replaces
  it (**Q81**). Somebody already 3 cells away keeps the order he has.
- `noPursueTicks` (100) has its reader: until then no standoff opens with him
  (`agent.retreatUntil`, hashed). Only the one who withdraws is protected.

Enumerated over every reachable inner cell of cities 4711 and 90210 and the five
ways two agents can be in contact, 8,993 mutual withdrawals: nobody moved at
once, every route is connected and walkable, none longer than 6 cells, all end
out of contact.

Both sides are told of every standoff event (S11) except `standoffChoice`, which
stays with whoever chose. `standoffEnded` has a `reason`: `withdrawn`, `left`, `shot`.

**Street attacks off (WH-1b, S04)** leaves the standoff as it is: drawing still
counts as ENGAGE, the matrix still runs, only the items are refused.

**What the client shows** (PL-0b, S12): your answer, and that reaching for a weapon gave
it; a running pact with its partner and the time left.

**A pact and a shot.** A pact keeps standoffs from opening. It does not stop an item; one
used on a partner ends it at once and costs standing (Q107, D80; S04).

## To pin

`❑` movement freeze vs slow-walk during standoff · `⚙ tune` timer/distances.

## A standoff and who is a person (2026-12-26, D81/Q113)

`test/who_is_who.test.js` compares, to the letter, what somebody is sent who faces a person's Firm
and who faces an AI's, also when that person's connection drops in the middle of it. Nothing
differs. A standoff ends when the city falls asleep, because both are on their way home.

## AS BUILT — ENGAGE draws and the shots decide (WH-3a, 2026-12-28, era `sm-era-14`; D76/Q85)

**ENGAGE by button is the sidearm in the hand, at once**, the same act as drawing it. An answer hurts nobody: the flat 55 is
gone, and with it "both burned, heat +1", which every shot costs anyway. From there on it is range, line, time and protection of
any shot (S04), also before the other has answered: a shot ends the talking (Q72). Hands that are busy cannot ENGAGE
(`item_not_ready`); the answer stays open.

| Against an ENGAGE | What happens |
|---|---|
| ENGAGE | `standoffCombat`: it is over, both have a weapon out, the shots decide |
| WITHDRAW, or no answer | He walks 3 cells away and no standoff stops him for 100 ticks. The matrix's "A cannot pursue" means that (Q81); it is no shield, and a shot at his back is an ordinary shot at its ordinary price |
| NEGOTIATE | `standoffBetrayed`: he has the same first step away. The matrix's "combat" is what the other makes of it: the weapon is out and he stood there with an open hand |

The difference between the last two is kept in `agent.caughtId` (hashed, not positional): whom he caught with an open hand. The next
shot, holstering or going down clears it. For a person it changes nothing, he fires or he does not. **An AI Firm has one shot
at whom it caught, and none at who withdrew**: an ambush hurts without being an execution (D6).

**What an AI answers** (`aiStandoffChoice`): the temperament that fights ENGAGEs if its condition is above the hurt band (Q83) and a shot
would be allowed and could hit; it no longer asks for the other's condition, which it cannot know. The one that talks does
not hold out its hand to a drawn weapon. It does not shoot before the other has answered.

**Landing protection and the shield after a restart cover the standoff** (Q90): the shots are refused. With street attacks off nobody
can shoot, so ENGAGE is a gesture, and an AI does not make it.
