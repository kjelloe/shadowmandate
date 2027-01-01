# S11 — Server & Protocol

*Feeds: M3–M7 · Depends on: S05, S10 · Status: **AS BUILT** to `sm-era-20`; what a public server still needs is in `specs/10`, 12.3*

## Purpose

One Node process (HTTP static + `ws`) hosting one world. V1 is solo-per-Firm
but the architecture is the multiplayer one (D4): seats, fog-filtered views,
reconnect — so V2 adds humans, not architecture.

## Topology

- `server/index.js`: HTTP, sockets and the one world this process runs (`WORLD`).
  `server/world.js`: its life (create from seed, sleep, dormancy wake, season
  rotation via S10).
- One world = one command queue + reducer pump + snapshot/broadcast (firepower
  server pattern, largely reused).
- Config: environment variables (`RUNNING.md`) over `data/season.json` and
  `data/server.json`. Size 64 or 128 (D26), 16 Firms.

## Protocol (frames over ws, allowlist-validated)

Client→server: `hello {token, world?}`, `claim {code}`, `dropZones`,
`command {command}` (S02–S09 command set, the drop-in included).
Server→client: `welcome {firmId, token, recoveryCode, briefing, view, tiles,
districtMap, content, ruleset}`, `view {view, events}` (the whole fog-filtered view at
10Hz, with this Firm's events), `dropZones`, `debrief {debrief, ledger}`,
`seasonRotated {closed, opened}`, `claimed {token, firmId}`, `error {reason}`.

- **Views cross the wire, never state.** Per-Firm filtering in `engine/view.js`
  before transport (firepower invariant). Payload assertions in tests: no
  rival HQ outside fog, no exact heat without intel (D20), no pooled contracts
  beyond own 5 offers (D18).
- Reconnect (D31): token re-attaches to the live agent; **120-second grace**
  on disconnect — agent holds position, AI Firms do not *initiate* a raid on
  that player's HQ during grace (an already-running raid continues). After
  grace the agent is idle until reconnect. The world never pauses.

## Ops (M7, D14)

Single VM, systemd unit, caddy TLS, deploy by `tools/deploy/deploy.mjs` (below; runtime files
only); official public sample world at a known URL; the world is saved (S10). `/version`
names the ruleset, the world and the commit (`server/version.js`): `COMMIT` when the deploy
sets it, which it must because it copies no `.git`; else what git says, with `-dirty` for
code that is in no commit; else `null`. The repository is public, so this tells nobody
anything new.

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
`disconnect` of the same Firm still in the queue. Both are in `SERVER_ONLY`, and so are `resume` and `fallAsleep` (S10): a
seat that could send its own would buy the grace. Neither emits an event, and a rival in
sight sees nothing of it, in peace or in a fight (Q113, S04).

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

**A connection has one seat too.** A `hello` with another person's token on a connection
that already plays leaves the first Firm like any disconnect, with the grace or without
it (Q89), and never closes the connection.

**Whose Firm (D79/Q103, Q105), `World.join`:**

- A person is the hash of his recovery code, the same in every browser.
- His own Firm, unless it is an AI's, or kept for or in the hands of somebody else.
  Then, and for a newcomer, a **random** free one (`crypto.randomInt`).
- Free: not in the city, nobody connected, no landing in the queue, and not **kept**.
  A Firm is kept for its player from the tick it lands until the season ends, or until he has been
  away for seven days and nothing else is free (D86, S10). It is
  saved in the ledger, so a restart does not give it away.
- The choice is made outside the simulation. The commands carry the Firm's number, so a
  replay needs nothing more.
- In a new season nobody has a Firm until he is given one again.
- `world_full` when there is none. A full world whose season ended while it slept is
  woken by the next newcomer; otherwise nobody could.

**What one connection and one address may ask, `server/limits.js`, `data/server.json`:**

| Limit | Default | Over it |
|---|---|---|
| New identities per address in 24 h (`IDENTITIES_PER_ADDRESS`) | 4: a household, under a third of the 13 places | `too_many_identities`, before anything is said about room. A known token still gets in |
| Open connections per address (`CONNECTIONS_PER_ADDRESS`) | 8: the same people with two tabs each | `too_many_connections`, closed |
| Frames per second per connection (`FRAMES_PER_SECOND`) | 20, burst 40; commands are frames | `too_fast`, said once a second; after 50 bursts refused, closed |
| Frame length (`FRAME_BYTES`) | 4096 | `frame_too_long`; beyond 16 times that, closed with 1009 |
| Recovery codes per connection | 5 | `too_many_claims` |
| Recovery codes per address | one, then a wait of 1 s that doubles each time up to an hour; forgotten 24 h after the last | `too_many_claims` |
| World name | the one in `WORLD` | `unknown_world` |

- An address is the socket's own, or the last entry of `ADDRESS_HEADER` when that is
  set. IPv6 counts by its first 56 bits. Counts are in memory only: addresses are never
  written down, and a restart forgets them.
- Codes: a right one counts like a wrong one and is refused like one during a wait. Text
  that is no code at all costs nothing. After the first hour an address has 24 tries a
  day. What that means for a code is in S10 (six words since D80/Q111).

**A connection that does not read, or has died (SV-3), `server/line.js`.** What a client does not read waits in
the server's memory, and a cable that is pulled out says nothing.

| | Default | |
|---|---|---|
| Behind (`behindBytes`) | 64 kB waiting | No more views. A view is a snapshot, so only the newest is worth sending: he gets the next one when he has room, with the events of those he missed (the last 200). Answers to `hello` and `dropZones` are owed meanwhile (`line.later`): the last request of each kind is answered as soon as he has room, one at a time, and none is dropped without a word; orders count |
| Behind for `behindSeconds` (`BEHIND_SECONDS`) | 15 s | Cut. Somebody who reads slowly gets below the mark now and then and is not |
| `sendBufferBytes` | 1 MB | Cut at once |
| `sendBufferPerAddress` | 4 MB | All connections of an address together: the one furthest behind is cut |
| Ping every `pingSeconds` (`PING_SECONDS`), `pingsMissed` in a row without anything from him | 5 s, 3 | Cut, 15 to 20 seconds after it died. Browsers answer pings by themselves, in a tab in the background too |

- Cut means without a good-bye: he would not read it.
- **It is a disconnect like any other**: the grace of D31, none in a fight (Q89). Until it is noticed his operative stands there without it.
- He is back before that: the new connection takes the seat (Q100), and the late end of the old one takes nothing from it.
- A debrief that went out on a line that was dead already is given to him again. It counts as told when a ping sent after it is answered.
- Rounds are counted, not timed, so a server that was held up itself cuts nobody.

**What a player is sent is compressed (`permessage-deflate`, 2027-01-01).** A view is a snapshot of 7 to 10 kB, ten times a second, and nearly the one before it. Each connection
keeps what it was sent to compress against (256 kB of the server's memory), and 1 to 2% is left; alone, without the one before, about a fifth would be. A browser that does
not offer it gets the same views as they are. The limit of a frame's length counts what is unpacked. What waits for a slow line is counted after compression.

**What he is told before he lands (SV-3, D37, D56, D68), `server/ground.js`.** The reply to `dropZones` is made from the
city's plan and is the same whatever is hidden: it leaves out no ground near an HQ, an operative or a patrol, since a hole shows where
they are. It offers at most 400 cells all over the city; one place in each district, near its middle and not at the map's edge;
the door it leads to; and as `auto` the one where the most work is. Jobs are counted taken or not. Only his own tier, the heat bands (D20) and the
jobs on offer change it.

**Who is in the way is looked at when he lands**, by the engine's own rule, which takes the nearest door in the district that is clear. If there is none and the ground he
chose is not clear either, he lands on ground that is, drawn at random from the district, then from the city. He is not refused
and not told. **The price: the door he was shown is where he lands only if nobody is near it**, and he learns by landing that
something was there, once a sortie (**Q149**). D37's third wish, far from patrols, is left to the landing.

**Who is who (D68, D80/Q106), `server/seating.js`.** Nothing a seat receives says which
Firms are an AI's.

- At the start of a season the server draws a name for each of the 16 Firms and which
  three are an AI's, with which temperament. The draw is an HMAC stream over a **secret of
  the server**, the world and the season. The seed of the city plays no part: every
  player is sent that.
- `SEAT_SECRET`, at least 16 characters, makes the draw repeatable, for a gate or a test
  server; a shorter one stops the server. Without it, the default everywhere, each start
  makes a random one. On a public server leave it out, or keep it like a password.
- **The engine is told in one command**, `seatFirms` (63): names, AI Firms, the tick each
  of them first lands, and four numbers of the server's own for the city's dice (era 19). It is the first entry of
  every city's log, so a replay needs the city as it was then (`World.base`) and the log,
  and never the secret. Only the server can send it, only while nobody plays, only once.
- **A restart** goes on with the saved city (S10), landing ticks included. When the city
  has to begin again it keeps names and AI Firms: they are in the ledger, because the Firms
  kept for people are. Landing ticks are drawn again then, so that no Firm lands twice at the
  same one, and the AI Firms keep their tiers, as people do. An older save has no draw; the first start makes one and leaves out the Firms that
  are kept for somebody.
- **A new season** seats everybody again, whoever is connected too. He gets
  `seasonRotated`, then a `welcome` with his new number, without a token.
- A raid says that it comes, not from whom: only AI Firms raid.
- A shield after a dropped connection or a restart is not marked (Q113, S04), and an AI Firm
  stays away between two sorties like anybody (Q114, S07). What still differs is how somebody
  plays; D68 accepts that.

**Settings (SV-3), `server/settings.js`.** `PORT`, `SEED`, `SIZE` (64 or 128), `TICK_MS` and every limit are checked before anything is
opened. One that is no number, or none that can be, stops the server and is named. Every start that fails says why in one line and exits with 1.
One server for each ledger: S10.

**Start and stop (SV-2, D80/Q108).** The world is opened when the port is ours, not at the
first request: somebody's agent may be in it. Start and stop each print season, tick and
hash. SIGTERM and SIGINT stop the pump, save and exit, with 1 if the save failed; a second
signal does not wait. Sockets end with the process, and the client comes back by itself
(S12). SIGKILL and a power cut cost what S10 says.

**What he missed.** After the `welcome` comes a `debrief` if his dropship landed while he
was away. `briefing.sortieLost` is true if the city was begun again while he was in it.
`briefing.newEra` is when the operator means to bring a new era (`NEW_ERA_AT`, Q185), with the milliseconds left; null without one and when it is over.

**Nothing that arrives may stop the server.** A request that cannot be read is answered
400. A websocket frame that cannot be read ends its connection. A frame whose handling
fails is answered `bad_frame`. A command the engine cannot play is left out, of the log
too, and the world goes on. What still gets through is logged once and survived. Only a
port that cannot be had stops the process.

**How many people are connected is a band, never a number (D78/Q99, D68).**
`population` is `empty`, `few`, `busy` or `full`, in `/worlds`, `/health`,
`/healthz`, `briefing.standing`, and both halves of `seasonRotated`.
`server/population.js`, numbers in `data/season.json`:

| Band | When |
|---|---|
| `empty` | nobody connected |
| `few` | below `busyPct` (50) percent of the Firms people can have: 1 to 6 of 13 (16 less 3 AI) |
| `busy` | from there up: 7 or more of 13. Firms kept for people who are not here are taken off the 13 first |
| `full` | `World.freeFirms()` finds none, so a newcomer would get `world_full`. The same function answers both. A Firm left in the city or kept for its player has its place, also while the world sleeps |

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
- `/version` names the ruleset, the commit and the world. `/health` gives the uptime, the tick, the band and `sleeping`.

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
| `agentCaptured`, `cacheLooted` | the Firm that lost him or it, and `byFirmId`, which has him (PL-0b) or it (era 15). Whoever is looted gets it without `byFirmId` (D96, era 18), an AI's doing or a person's |
| `operativeLetGo` | his Firm (era 20, S04) |
| `perimeterAlarm` | the Firm whose HQ it is, without `byFirmId` (D98/Q191). Somebody it can see is named by the view, and a partner who breaks the pact by `pactBroken` |
| `postContested`, `postDeadlocked` | by `firmId` the Firm whose man stands at somebody's post (S06). The site, never the job |
| `contractContested` | every Firm racing for the job, without `firmIds`: that there is a rival, never which. It reached nobody before PL-0b |
| `heatChanged` | with intel: every change, with exact `heat` and `delta`. Everybody else: `heatBand`, and only when it is another one (D20, SV-3): a change within the band said that something had just happened there |

Before this, four things leaked: every rejection went to every seat, `pactExpired`
told everybody who had been allied with whom, `sitesSeeded` announced a rival's
landing with his HQ id, and `heatChanged` gave the exact heat away. And standoff
and pact events, which name no single Firm, reached nobody at all.

**Street rules (WH-1b, D76/Q86).** `standing()` carries `streetAttacks` (0 or 1),
so `/worlds`, the briefing and `seasonRotated.opened` say it before anybody
joins (D50). `welcome.content.street` is `{streetAttacks,
landingProtectionTicks}`. Own agents carry `protectedTicks`; a rival in sight
carries `protected` (0 or 1) for a landing only, never how long (Q113). `protectionEnded`
goes to its own Firm only. Server variable `STREET_ATTACKS=on|off`; anything
else stops the server at start. A new season keeps the setting.

`welcome.content.items` lists the items (slot, key, range, ticks, needsDrawn),
derived from `data/combat.json`.

**A refusal says no more than the view (D68, FX-1, era 15).** One answer for everything he may not know of, whatever the truth is:

| Order | About | Answer |
|---|---|---|
| `useItem`, `capture`, `rescue` | an operative (or a patrol) he cannot see | `no_target` |
| `liftCredential` | a patrol he cannot see | `no_guard` |
| `standoffChoice` | a standoff that is not his | `no_such_standoff` |
| `acceptContract` | a job that is not on his board | `not_offered_to_you` |
| `abandonContract` | a job that is not his | `not_yours` |
| `payBail`, `surrender` and every order for an operative | one who is not his | `not_your_agent` |

What he sees he is told about in full. `test/refusals_say_no_more.test.js` gives each order in worlds that differ only in what he cannot see.
Landing says nothing of who is in the way since SV-3 (`server/ground.js`).

**View, new in era 15:** `agents[].lying`, `hq.evacPausedWhy`, `active[].deadlock`, `compoundHere`, `goalX`/`goalY` on every offer.

`FORBIDDEN_IN_VIEW` in `engine/view.js` lists what must never cross the wire
(contract pool, rng, rules, districtOwner, reachable). Add a field to the view
and you must decide whether it belongs; you cannot inherit the decision.

**Reaches nobody:** `alarmRaised`, `alarmEscalated`, `alarmEased`, `alarmCleared` name neither a Firm
nor an agent. The view's `alarmStage` says it instead, for a site in sight; the toasts for the first two can never
appear (slice CF-9).

**HTTP requests (OP-1a, 2026-12-28), `server/requests.js`.** By the address of `ADDRESS_HEADER`, like the limits above.

| | Default | Over it |
|---|---|---|
| Requests per address (`REQUESTS_PER_SECOND`, `REQUEST_BURST`) | 20 a second, 1200 at once | 429, `{type: "error", reason: "too_many_requests"}`, `retry-after` |
| Opening a socket | counts as one of them | 429 instead of the upgrade |
| `/health`, `/healthz`, `/version` | not counted | a monitor must not hear that a busy server is down |
| Header (`headerBytes`, `HEADER_SECONDS`) | 8 kB, 10 s | 431, 408 |
| The whole request (`REQUEST_SECONDS`) | 20 s | 408 |
| Standing still (`IDLE_SECONDS`), between requests or because he does not read | 20 s | closed. A player's socket is not meant: he has the pings |
| A body, or anything but GET and HEAD | — | 413, 405, and closed: it is not read |

- **Why 1200**: one page load is 75 requests, 74 files and the socket (`tools/page_load.mjs` lists them from the client's files; `npm run smoke` holds that list and the number in RUNNING.md against what its browser asks for). The eight tabs an address may play in
  are 600, so twice that. After it a page every four seconds for good. It is a limit on floods, not on players.
- No more than `requestAddresses` (10 000) are remembered. One is forgotten when its burst is whole again (60 s), or the one quiet longest when there is no room.
- Behind a proxy without `ADDRESS_HEADER` all players share it, and the log says so at the first request.

**Deploy (OP-1a), `tools/deploy/deploy.mjs`**, steps and flags in `RUNNING.md`. What it guarantees:

- Nothing is changed without `--go`, nor when `server/preflight.js` says STOP.
- **It never kills in silence.** SIGTERM once. An old server that does not go keeps its place; `--kill` is said and prints that it was done.
- A sortie survives it, unless the era is another; then it does not go on without a word while somebody is in the city.
- The new version is well when it names its commit and era and its tick moves (or its city sleeps). Otherwise the one before comes
  back **with the ledger and the world of before**: a new version may have changed the one and put the other aside.
- A new era ends sorties, and takes neither bank, upgrades, tier nor Firm (S10).
- Nothing of the deployer's environment reaches the server but its path, home and session. What belongs to a machine is in an untracked file.

**NOT implemented**: compression and cache headers (a first visit is 2.1 MB; a proxy can do both), more than one world in a process.

## To pin

The proxy and the machine of the official world (the owner's). (Reconnect grace ruled: D31, 120s.)

## Playtest 5 additions (2026-08-22)

- `view.bank` — the seat's ledger bank, attached server-side in `viewFor`
  (the engine view stays bank-free; the ledger is not engine state). Per-seat
  and own-firm only, like everything else in a view.
- `welcome.districtMap` and `dropZones.districtMap` — `{owner, traits}`:
  which cell belongs to which district and each district's trait, shipped
  beside the tiles for the terrain's district-identity pass (S15).
  Terrain-static and fog-free by nature, like the tiles themselves.
