# S09 — Building Entry, Dialogue & Shop

*Feeds: M5 (informant), M6 (vendor) · Depends on: S01 · Status: **AS BUILT***

## Purpose

D9: exteriors-only world with building entry as overlay — dialogue with
options (quests/informants) or a shop menu with a static vendor portrait.

## Engine contract

- Commands: `enterBuilding(agentId)` (agent on `entrance` cell) /
  `exitBuilding(agentId)`.
- State: `agent.insideBuildingId` — agent hidden from all rival/patrol views,
  position parked at entrance; world time keeps running; agent inside cannot
  act in the world (no combat, no perimeter defense).
- Interactions inside are commands too: `dialogueChoice(agentId, optionId)`,
  `buyItem(agentId, itemId)` — server-validated against the building's
  payload; effects (intel grants, purchases, contract hooks) applied by the
  reducer. **All content is data, never engine code.**

## Data format (`data/buildings/*.json`)

```json
{ "id": "safehouse_informant_1",
  "kind": "dialogue",
  "portrait": "informant_a",
  "nodes": [
    { "id": "root", "text": "dialog.informant.greet",
      "options": [
        { "text": "dialog.informant.ask_rival", "cost": {"resources": 50},
          "effect": {"revealRivalHq": true}, "next": "done" },
        { "text": "dialog.informant.ask_heat", "cost": {"resources": 30},
          "effect": {"heatIntel": {"district": "here", "ticks": 6000}} },
        { "text": "dialog.common.leave", "exit": true } ] } ] }
```

Shop kind: `"kind": "shop"`, `catalog: [{itemId, price, stock|null}]`.
Text values are **i18n keys** (S13) — never literal strings.

### V1 content set

- **Informant** (safe houses): reveal deployed rival HQ; sell exact district
  heat (D20). Goes quiet at heat 4–5 (S03): options replaced by
  `dialog.informant.too_hot`.
- **Street Vendor** (market buildings): equipment upgrades — the bank sink
  (D17's bail is the other). Catalog `❑ pin` at M6; ≥3 meaningful upgrades
  (V1 acceptance), e.g. sensor jammer II, soft-soled boots (Sneak bonus),
  cargo harness (carry cap).
- Purchases are **bank-only** (D30) — you must extract before you can spend;
  the cache stays purely as extraction tension.

## Client (S12)

Overlay panel: static portrait art (S15), text, option list with costs;
mobile-first; ESC/back = `exitBuilding`. No world interaction while open.

## Determinism note

Dialogue state (visited nodes, stock) lives in world state where it must
persist `❑ pin` (proposal: stateless dialogues + persistent shop stock=null
(infinite) in V1 — hash-inert).

## Gates & fixtures

Headless: enter → hidden from patrol view; buy applies effect and debits
bank; heat-quiet informant. Client acceptance: overlay opens, options click,
portrait renders.

## AS BUILT (partial, pulled forward by D38 — 2026-08-04) — `engine/buildings.js`

**Implemented:** `enterBuilding` / `exitBuilding` (agent parked hidden at the
entrance, `AGENT_INSIDE`), and the **Cover Shop** (D38) — cover shops generate
with a second door, entering never clears a burn, patrols post at the door, and
a bank-only purchase changes `agent.disguiseId`, clears the burn and puts the
agent out the back. Disguise variants (deliberately comic, per the owner) are in
`data/buildings/disguises.json`.

**COMPLETED in M5 slice 5f (which also covers M6's vendor, 6c):** the dialogue
and shop framework. Content lives in `data/buildings/payloads.json` and is
purely declarative — options, costs and typed effects — so an author adds an
informant line or a shop item without touching engine code. Every string is an
i18n key, enforced by test against `en.json`.

Shipped content: the **informant** (sells a rival HQ location; sells exact
district heat as *temporary* knowledge per D20, which expires — otherwise one
purchase would make the fuzz band meaningless forever; goes quiet at lockdown
heat), and the **vendor** (three upgrades plus a medkit, bank-only per D30, no
double-selling an owned upgrade).

Firm-level state added: `heatIntel` (expiring), `knownRivalHqs`, `upgrades`.

**What the three upgrades do** (UP-1, 2026-12-28, era `sm-era-14`; D75/Q64, D80/Q109). Values in `data/upgrades.json`, read
by `engine/upgrades.js` and nowhere else:

| Upgrade | Changes | From → to |
|---|---|---|
| Soft-soled boots (`sneak`) | How far a step at MOVE is heard; running is as loud as before | 2 → 1 cell |
| Cargo harness (`carry`) | Speed with a load | 205/256 → 256/256 |
| Sensor jammer II (`jammer`) | A camera's reach against this Firm's operatives, on top of the night | 100 → 80% |

The Firm's, not the operative's, until the season ends; kept with the bank in the ledger, so an era bump does not take them (S10). The same for people
and AI Firms, which buy them since era 17 (Q161, S07). The shop says what each does and shows an owned one as owned. The view
shows its owner the shorter reach of a camera. Starting values, unmeasured.

**The informant sells the nearest rival he does not know** (era `sm-era-13`, D86/Q144), measured from where the
buyer stands. Known is what he has paid for and what he or his HQ has in sight at that moment, so nothing that is
on his radar is sold. With all of them known the informant refuses (`all_known`) and takes nothing; with nobody in the city it is
`nothing_to_reveal`, with another line. An address is good until that rival goes home.

## To pin

`❑` vendor catalog & prices (M6) · `❑` dialogue persistence · portrait art
list → S15. (Bank-only purchases ruled: D30.)

## Playtest 4 note — the HQ moved in upstairs (2026-08-22, D56)

The Field HQ now auto-establishes in a safehouse (S05), which makes the
safehouse two things at once: the district's informant building AND somebody's
HQ. Consequences to keep straight:

- `hq.buildingId` claims the building for the deployment; a second Firm's
  drop snaps to a different safehouse (`hqLandingFor`, S05). The informant
  payload is unchanged — walk into your own HQ and the informant dialogue
  opens, which currently reads as "your handler works out of your safehouse".
  Owner verdict pending as **Q44**; implemented as proposed (keep it).
- An informant selling "reveal deployed rival HQ" is now literally pointing
  at another safehouse's door. Nothing breaks — the reveal already stores a
  cell — but any future copy should say "their safehouse", not "their tent".

## Playtest 5 — one Leave, and it works (2026-08-22, D57)

Leaving a building is `CMD_EXIT_BUILDING`, issued by the overlay's own Leave
button — the only leave control. What changed and why:

- The dialogue's leave row (`option.exit`) duplicated the overlay button and
  was cut from content; the `exit` mechanism went with it, because a
  mechanism no content can express is a feature that silently does nothing.
- The overlay close button used to only HIDE the panel while the agent stayed
  inside engine-side — and `renderBuilding` re-shows the panel every tick
  while `view.inside` is set, so it was a no-op that flickered. Worse: a
  market has no dialogue rows at all, so a market was a building you could
  never leave. The button now sends the exit command; the panel hides when
  the view agrees you are out.
- A quiet informant (lockdown) offers an EMPTY options list — both the
  engine's `payloadFor` and the client's `payloadForBuilding` mirror agree
  (the duplicate-constants lesson: the client copy had to change too).
- `tools/ui_acceptance.mjs` now walks the real flow — GO INSIDE at spawn,
  overlay opens, Leave exits — and the check was mutation-tested by making
  Leave a no-op (fails by name, with the downstream checks collapsing behind
  it exactly as a trapped agent would).

## Waiting for dark (Q45) — BUILT 2026-08-26 (slice WD-1)

The S09 half of the day-night contract (S03 has the clock and the detection
factor). Two ways to skip to nightfall, as they were specced (both built, below):

- **"Stay until nightfall"** — a free option in the SAFEHOUSE dialogue
  (available only during DAY). The agent goes inside; the engine advances
  the agent's availability, not the world: in a persistent shared world time
  cannot skip, so the agent is parked `insideBuildingId` until `phaseOf`
  crosses into night, then auto-exits (event `waitedForDark`). The overlay
  shows a countdown. Contracts with timers keep ticking — waiting has a
  price in expiring work, which is what makes it a decision.
- **Cubby holes** — a new small placement (citygen pass, on alleys/yards),
  cost **10** (ruled), same parking mechanic, paid because they are
  EVERYWHERE (safehouses were one per district then, eight since Q50). Marker-class visual via
  the manifest, shipped in the same slice as the mechanic (a mechanic the
  player cannot see is an ambush).

Built as specced: `waitForDark` is a declarative dialogue EFFECT (the gate
— refused after dark — lives in applyEffect, the one place every path
crosses); the safehouse informant carries the free option, cubbies
(BUILDING_CUBBY, 3 per district, placed LAST on their OWN derived rng
stream so no pre-existing placement moved) carry the paid one at the ruled
10. The agent is parked `waitUntilDark` and the reducer pops them out the
tick the phase crosses into night (`waitedForDark`); stepping out early
cancels (one home: exitBuilding). `dayOnly` on an option hides it from the
client overlay at night — cosmetic; the engine gate is the rule.

The night sneak factor is 30% (`nightSightPct` 70, DN-1), and AI Firms wait for the dark since AI-1 (S07).

## Inside a building when the city falls asleep (2026-12-26, era `sm-era-11`)

Only an AI's agent can be. He goes home with his Firm (S10), waiting for the dark or not.
