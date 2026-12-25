# S11 — Server & Protocol

*Feeds: M3–M7 · Depends on: S05, S10 · Status: skeleton, core pinned*

## Purpose

One Node process (HTTP static + `ws`) hosting N worlds. V1 is solo-per-Firm
but the architecture is the multiplayer one (D4): seats, fog-filtered views,
reconnect — so V2 adds humans, not architecture.

## Topology

- `server/worlds.js`: world registry, lifecycle (create from seed, sleep,
  dormancy wake, season rotation via S10).
- One world = one command queue + reducer pump + snapshot/broadcast (firepower
  server pattern, largely reused).
- URL/config surface: `?world=<code>`; server config file for season, size
  (64 default / 128 capable — D26), slots (16 default).

## Protocol (frames over ws, allowlist-validated)

Client→server: `hello {firmToken|new}`, `claimFirm {recoveryCode}`,
`requestDropZones`, `dropIn`, then gameplay commands (S02–S09 command set),
`ping`.
Server→client: `welcome {firmId, view, ledger, worldMeta}`, `view {delta}`
(fog-filtered, 10Hz), `event {…}` (own-relevant events), `dropZones`,
`extractResult {debrief}`, `error`.

- **Views cross the wire, never state.** Per-Firm filtering in `engine/view.js`
  before transport (firepower invariant). Payload assertions in tests: no
  rival HQ outside fog, no exact heat without intel (D20), no pooled contracts
  beyond own 5 offers (D18).
- Reconnect (D31): token re-attaches to the live agent; **120-second grace**
  on disconnect — agent holds position, AI Firms do not *initiate* a raid on
  that player's HQ during grace (an already-running raid continues). After
  grace the agent is idle until reconnect. The world never pauses.

## Ops (M7, D14)

Single VM, systemd unit, caddy TLS, rsync-allowlist deploy (runtime files
only); official public sample world at a known URL; connection/game caps,
per-IP limits, save rotation (S10). `/version` endpoint names the commit
(batch-lane lesson: results must name their commit).

## Gates & fixtures

Real-ws-client tests: join/new, claim, drop-in, command round-trip, view
payload assertions, reconnect inside/outside grace, tamper frames rejected.
Poll-waits, never fixed settles (suite runs on the loaded PC too).

## AS BUILT (M7, 2026-08-05) — `server/world.js`, `engine/view.js`

Implemented: the world pump (queue → apply → AI step → broadcast), per-seat
fog-filtered views, seat/unseat with D31 grace, sleep-and-wake driven by real
seats with an injectable clock, and the return-visit briefing.

**Leaving and coming back are commands (WH-1c, 2026-12-25, D77/Q89).** `unseat`
queues `disconnect`, so a shot that arrived first is played first. `seat` runs
`reconnect` at once, because the welcome view is built next, and drops a
`disconnect` of the same Firm still in the queue. Both are in `SERVER_ONLY`: a
seat that could send its own would buy the grace. Neither emits an event. A rival
in sight sees `protected` turn 1 when a Firm disconnects in peace, as before, and
nothing at all when it disconnects in a fight.

**One connection has the seat: the newest (WH-1c).** A second `hello` for the same
Firm, from another tab or a new connection, takes the seat. The one before it
gets `{type: "error", reason: "seat_taken"}` once and is then closed by the server
(D78/Q100). Whatever it sends while it is being closed is dropped, a `hello` too.
Its token still works: a `hello` on a new connection takes the seat back. Only the connection in the seat can leave
(`unseat(firmId, send)`), so closing the older one, however late, stops no views
and starts no grace.

Closing it is safe because the client treats `seat_taken` as final and comes back
only when the player asks (S12). A client that reconnects after every close would
make two tabs throw each other out for ever.

**How many people are connected is a band, never a number (D78/Q99, D68).**
`population` is `empty`, `few`, `busy` or `full`, in `/worlds`, `/health`,
`/healthz`, `briefing.standing`, and both halves of `seasonRotated`.
`server/population.js`, numbers in `data/season.json`:

| Band | When |
|---|---|
| `empty` | nobody connected |
| `few` | below `busyPct` (50) percent of the Firms people can have: 1 to 6 of 13 (16 less 3 AI) |
| `busy` | from there up: 7 or more of 13 |
| `full` | `World.freeFirm()` finds none, so a newcomer would get `world_full`. The same function answers both. A Firm left in the city keeps its place |

- **It moves only every `updateSeconds` (600), to the most people there were at once
  in the period before.** Somebody who leaves is counted for another 10 to 20
  minutes, and an absence shorter than ten never shows. His protection is on screen
  for 120 seconds, so the two cannot be matched.
- `full` is said at once, and unsaid at the next update. A deployed player who
  disconnects does not free a place, so this names nobody on the street.
- A world that wakes says the true band at once: that it woke is visible anyway.
- Whoever is in the world is told at least `few`.
- `sleeping` and the tick stay public. A world sleeps when nobody is connected and no
  person's Firm is in the city; the deploy guard needs both (**Q104**).
- `news.rivalsActive` counts every other deployed Firm. It counted AI Firms, and
  `activeFirms` less that was the number of people's Firms.
- There is no operator-only surface, so the exact number is published nowhere.

**Events are ROUTED, not broadcast.** A message reaches a seat only if it
concerns that Firm; world-scale events (heat, dormancy) go to everyone. A rival
is not told about someone else's deployment — asserted.

**Who is told what (WH-1, 2026-12-25), `relevantTo` in `server/world.js`:**

| Event names | Reaches |
|---|---|
| `firmA`, `firmB` | those two Firms (standoffs, pacts) |
| `firmId` | that Firm. `rejected` is one of these: the engine names whose command it was; -1 reaches nobody |
| `byFirmId` | that Firm, and `againstFirmId` |
| only agents | the Firms of `agentId`, `byAgentId` and `targetAgentId` |
| `shotFired` | those, and every Firm that can see the shooter's cell |
| `heatChanged` | everyone, with `heatBand`; exact `heat` and `delta` only with intel (D20) |

Before this, four things leaked: every rejection went to every seat, `pactExpired`
told everybody who had been allied with whom, `sitesSeeded` announced a rival's
landing with his HQ id, and `heatChanged` gave the exact heat away. And standoff
and pact events, which name no single Firm, reached nobody at all.

**Street rules (WH-1b, D76/Q86).** `standing()` carries `streetAttacks` (0 or 1),
so `/worlds`, the briefing and `seasonRotated.opened` say it before anybody
joins (D50). `welcome.content.street` is `{streetAttacks,
landingProtectionTicks}`. Own agents carry `protectedTicks`; a rival in sight
carries `protected` (0 or 1), never how long and never why. `protectionEnded`
goes to its own Firm only. Server variable `STREET_ATTACKS=on|off`; anything
else stops the server at start. A new season keeps the setting.

`welcome.content.items` lists the items (slot, key, range, ticks, needsDrawn),
derived from `data/combat.json`.

`FORBIDDEN_IN_VIEW` in `engine/view.js` lists what must never cross the wire
(contract pool, rng, rules, districtOwner, reachable). Add a field to the view
and you must decide whether it belongs; you cannot inherit the decision.

**NOT implemented:** the ws transport itself (`server/index.js`), reconnect
over a real socket, caps/limits, and the ops deploy.

## To pin

`⚙` caps/limits · deploy runbook (M7 doc). (Reconnect grace ruled: D31, 120s.)

## Playtest 5 additions (2026-08-22)

- `view.bank` — the seat's ledger bank, attached server-side in `viewFor`
  (the engine view stays bank-free; the ledger is not engine state). Per-seat
  and own-firm only, like everything else in a view.
- `welcome.districtMap` and `dropZones.districtMap` — `{owner, traits}`:
  which cell belongs to which district and each district's trait, shipped
  beside the tiles for the terrain's district-identity pass (S15).
  Terrain-static and fog-free by nature, like the tiles themselves.
