# S10 — Persistence, Ledger, Identity & Seasons

*Feeds: M3 (ledger), M6 (dormancy), M7 (identity/seasons) · Depends on: S05 · Status: **AS BUILT** to SV-2 and `sm-era-11`; the season archive is not on the disk*

## Purpose

Long-lived worlds (D3): world saves, the deterministic dormancy transition
(D16), the per-Firm world ledger (D7), seat-token identity (D10), 4-week
seasons (D15). All I/O lives in `server/`; the engine stays pure.

## World persistence (server-side)

**Built (SV-2, 2026-12-25, D80/Q108).** `World.save` and `goOn` in `server/world.js`,
the file in `server/save.js`. Live sim at 10Hz while a person's Firm is deployed or
somebody is connected; an empty world sleeps.

**When.** Every `saveSeconds` (60, `data/server.json`), on SIGTERM and SIGINT, when the
city falls asleep, when a season begins, and in the same tick in which the ledger is
written for a player (landing, purchase, bail, debrief). So a server that is killed
loses at most a minute of walking, and never the goods of a purchase that was paid.

**The file**: `ledger.world-<name>.json`, beside the ledger and named after it. Line 1 is
the SHA-256 of line 2. Line 2 is JSON:

| Field | |
|---|---|
| `format`, `era`, `worldId`, `season`, `seed`, `size` | all must be this server's, or it is not loaded. `seed` is the one the server is started with |
| `at`, `sleepingSince` | wall clock, for the sleep that goes on. In a save with `sleepingSince` the AI Firms are at home already |
| `hash` | `hashState` of the state; computed again when it is loaded |
| `completedFor`, `completedKindFor` | jobs done in the running sorties, for their debriefs |
| `state` | all of the engine's state but `rules` and the last command's events, the fields the hash leaves out too |

It is 93 kB for a city of 64 and 162 kB for 128, and takes about 12 ms.

**Not in it:** who is connected; orders that arrived in the last tenth of a second; the
command log; the population band (it starts anew, S11); standings of past seasons, which
are in memory only; anything of the ledger's.

**Written** beside the old one, `fsync`, then renamed; the one before it stays as `.prev`.
A disk that fails is said once in the log and stops nothing.

**Loaded** only whole. Checksum, JSON or state hash wrong: the file is damaged, it becomes
`.refused`, and `.prev` is tried. Era, season, world, seed or size another, or its Firms
not the ones this ledger keeps: `.refused`, and `.prev` too, since that one can only be
older. With nothing left the city begins again. Each step is one line in the log.

**`.prev` is older than the ledger**, so what the ledger was told in between is there and in the
city once more. It takes a damaged file on the server's own disk to get there; accepted.

### After a restart

- The state is the one that was saved, to the hash, and plays on to the same future.
  Names, AI seats, `aiOffset` and landing ticks are in it and are not drawn again.
- Nobody is connected. If somebody's agent is in the city it runs at once, with or
  without him, as it does when he disconnects. If nobody's is, it sleeps, since the save, and
  AI Firms that were in it go home (`fallAsleep`, below).
- **Everybody in the city gets the 120 seconds of D31, a fight or not (Q119)**: the server
  left, not the player. Command `resume` (64), the first in the new log. It is
  `firm.shieldUntil`, for AI Firms too, and coming back does not end it: otherwise a restart
  would show who is a person (D68). No rival sees it (S04). Hostile acts end it as always.
- `STREET_ATTACKS` is as the server is started with it.
- A city with somebody's agent in it stands still while the server is away, and its season
  ends that much later. An empty one sleeps through it and ages, as always.

### A new era, or no usable save

| Kept | Lost |
|---|---|
| Season number and day; the time the server was away counts, as sleep does | Every sortie: agents, HQs, caches, prisoners, contracts, pacts |
| The city itself: `seedOfSeason` goes from the first season's seed to this one's | Heat, patrols, alarms, bought knowledge, upgrades |
| Names, AI seats and temperaments, kept Firms | What a person achieved in the sortie that was cut off: he has what he last extracted with |
| Bank, tier, progress, reputation, careers | When the AI Firms land: drawn anew |
| Tier, progress, reputation of the AI Firms, sortie included | |

What must outlive the save is in the ledger, `worlds[id].carried`, written with every save:
`tick`, `at`, `inCity` (people's Firms), `ai` (how far each has come). The AI Firms keep
their tiers because people do: a tier would name them otherwise (D68).

Whoever was in the city reads on the splash that his sortie is lost, until he lands
again (`briefing.sortieLost`, S12).

### What a replay can do now

From `World.base`, the state of the last save, `World.commandLog` leads to the present
state, to the hash; `stepAiFirms` runs before each `advanceTick`. That is the last
minute. The log is emptied at every save, whether the disk took it or not, and
`SAVE_SECONDS` may not be 0. **A whole season cannot be replayed**: nothing writes the log
to the disk (option (c) of Q108 was not chosen).

## Dormancy transition (D16 — pinned design)

On first drop-in after sleep, the server issues ONE command:
`dormancyTick(elapsedMs)` (wall time stamped by server — the only clock entry
point). The reducer applies deterministically:
- heat decay equivalent to elapsed time (capped at reaching 0); alarms, compounds and
  alerted patrols calm down the same way, in one step (era 11),
- what is left of an AI Firm's pause is kept (S07),
- contract offer pool refresh (expiries + regeneration, S06),
- **nothing else** — no rival progress, no simulated history.
Replay-exact: the command with its elapsedMs is in the log like any other.

It is refused while any Firm is deployed. An AI's nearly always was, so until era 11 a sleeping
city mostly did not age, and a season lasted 28 days of somebody being there.

### Falling asleep (D81/Q120, era `sm-era-11`)

The city falls asleep when nobody is connected and no person's Firm is in it. Orders that came in
before the last one went are played first. Then the server issues `fallAsleep` (65), logged like
any command and refused while a person's Firm is in the city. **Every AI Firm goes home**:

| Its agent is | What happens |
|---|---|
| on the street, in a building, in a compound, on a bike, in a standoff, waiting for its dropship | He goes. The standoff is over, his job is given up (S06), what he carried is back where it came from |
| lying in the street | The Authority has him. Nobody was coming, so that is where he would have ended, and it is no free way out. His Firm owes him a rescue (D51) |
| in custody | He stays there |

The HQ and its cache are gone, nothing is banked, reputation, tier and progress stay (S05). Raids
are called off. **People's prisoners stay where they are**, with the job they were on.
Then the world is saved, so a restart during the sleep finds it like that.

### By the calendar

- The state's tick stands still in the sleep and gets there in one step when somebody comes.
  Until then `World.today` is the date: `/worlds`, `/health` and the splash give it.
- **A season ends in the city's sleep.** Whoever looks first, on `/worlds` or by saying `hello`,
  finds the next one. It begins at that moment, on day 0, and sleeps on (**Q124**).
- Whoever wakes the city finds nobody in it. AI Firms land one to ten minutes later, one by one.

**Connections are in the log too (WH-1c, 2026-12-25).** `disconnect` (61) and
`reconnect` (62), `{type, firmId}`, issued by the server only. The server used to
write `graceTicks` into the state directly, so a replay did not know who could not
be attacked. Those two writes were the only ones outside the reducer. AI commands
are still not in the log: a replay runs `stepAiFirms` before each `advanceTick`,
as the pump does.

## World ledger (D7, D80/Q112)

Two records, `server/ledger.js`:

| Record | Key | Holds | Until |
|---|---|---|---|
| `firms` | world and Firm | reputation, tier, `completedThisTier`, bank, `lastExtractTick` | the season ends (D33): the record is deleted |
| `people` | the person, for the whole server | recognition, contracts, sorties, `bankedTotal`, `completedByKind`, `seasonsPlayed` | never |

`get(world, firm, person)` gives both as one object, which is what the engine gets at a
drop-in and the client in the briefing and the debrief. A sortie that ends is written to
the Firm and to whoever played it. `seasonsPlayed` counts seasons in which he landed.

- Written on `extract` (clean or emergency), purchases and bail (S04). **An extraction is
  written whether anybody is connected or not** (SV-2): a dropship that landed while the
  connection was down lost the whole sortie. He gets the debrief after his next `welcome`,
  once; it does not outlive the season.
- Written like the world: beside the old one, `fsync`, rename.
- Surfaced to the engine as drop-in input (initial-state injection) — the
  reducer never reads storage.
- Return-visit briefing composes ledger + world news (headline events since
  `lastExtractTick` from the event log).

## Identity (D10)

- **The hash of a code is keyed** (SV-2, `server/code_key.js`): HMAC-SHA-256, with 32 random
  bytes in a file of its own beside the ledger (`ledger.json.key`, `CODE_KEY_PATH`), over
  the SHA-256 of the code. A ledger alone, or a backup of it, says nothing about codes; with
  the key file it says as much as it did before. **Fast on purpose**: a claim is a few
  microseconds between two ticks, where a slow hash (scrypt, 19 ms measured) would be a fifth
  of one, for everybody in the city. What bounds the tries is S11's limits.
- Because the key goes over the OLD hash, a ledger from before version 4 is changed when it
  is opened, for everybody at once; every old code works. The ledger names its key
  (`codeKey`, a fingerprint). A missing or another key stops the server and says what to do.
- **The tokens browsers play with are hashed too, with the same key (D81/Q121, version 5).** They
  stood in the file as they are, and one is all it takes to play as somebody. An older ledger is
  changed when it is opened, in the same order (who was given a Firm first counts); every browser
  goes on. **The price: without the key file nobody gets back to his Firm**, in no browser and with
  no code; before, only the codes were lost. Back it up.
- **An old copy beside the ledger is named at every start** (`LedgerStore.exposedCopies`): any file
  there whose name has the ledger's name in it, and that holds tokens as they are or hashes made
  without the key. `ledger.json.v2`, written when careers were split, is always one. The server does
  not delete it.
- First join: server issues `firmToken` (random 128-bit, stored in
  localStorage) + shows a **recovery code** once (human-typeable,
  six words with dashes, D80/Q111) — hash stored server-side. Six from a list of 50 is
  15.6 billion codes: at the 24 tries a day the limits leave one address (S11), 1.8
  million years for all of them, and 1800 for a thousand addresses. Codes of four words,
  from before, go on working and are as strong as they were: 6.25 million, 700 years.
- `claim {code}` gives a new browser a token for the same person. The splash has
  the field (S12). Tries are limited (S11).
- No accounts, no passwords, no email in V1 (OTP is V2 M13).
- Tokens are **per-server** (D32): one token + recovery code covers all your
  Firms/worlds on that server.

## Seasons (D15)

- Official world: season length 4 weeks (`days` in `data/season.json`); at the end a new city.
  **The archive of the season is not built as one**: the final standings are kept in the memory of the
  process (`World.archives`), nobody can read them, and a restart forgets them (slice OP-1). **Ledger policy (D33): bank and tier unlocks reset with the
  world; recognition carries as a lifetime honor score** (keyed per-server
  identity, D32). Registered V3 requirement: persistent Firm-building across
  seasons — the V3 meta layer designs what else accumulates.
- Self-host: `season.days` configurable, 0 = never rotate.

### Whose Firm (2026-12-25, D79/Q103)

`worlds[id]` in the ledger holds the season and two tables, both by the hash of the
recovery code, which is the person:

- `kept`: Firm → person. Written when the Firm lands, saved at once, emptied by
  `setSeason`. **After a restart** the kept ones still go to nobody else, whether the
  city goes on or begins again.
- `firmOf`: person → Firm, for whoever has another than the one on his token. It ends
  with the season, and so does the number on the token (`givenAnew`): in a new season
  everybody is given a random Firm at his first `hello` (D80/Q106).
- `seating`: who is who this season (S11), and how often the city was begun with it.
- `carried`: what goes on when the city does not (above).
- `waiting`: Firm → what its player has still to be told, `sortieLost` and `debrief`.

**A save from before this** has no `kept`. There every Firm with a record counts as kept
for the first person it was given to, so where two people share one, the first keeps
Firm, bank and tier, and the other gets a Firm of his own at his next `hello`. Such a
record may be from an earlier season; it is then kept until this one ends.

**Recognition and career follow the person (D80/Q112).** A save from before version 3 had
them with the Firm. When it is first opened, the career of each Firm goes, whole, to the
person the Firm is kept for this season, or else to the first person it was given to.
**Where two people shared a Firm the other one starts at zero**: the file does not say who
earned what, and nothing may count twice. Somebody with two Firms gets both, added up
(the highest recognition, not the sum). A record that nobody can be found for stays as it
is. The old file is kept beside the new one as `ledger.json.v2`. Bank and tier stay with
the Firm.

### AS BUILT (7d, 2026-08-06)

**The season clock is DERIVED, never stored** (`engine/season.js`). Everything
is a pure function of `state.tick` and the ruleset, so the season adds no
positional state, no `copyState` entry, no snapshot field and no mirror
declaration — and cannot drift from the tick it describes. A stored `seasonDay`
counter would have been a second source of truth for one fact, which is the
defect this project keeps finding elsewhere in its own code.

This works only because `state.tick` is **real-time anchored**: `applyDormancy`
adds the slept ticks, so a world nobody visits for a week still ages a week.
Rotation is therefore checked on the **wake path as well as the pump** — a
season measured in awake ticks would never end on a quiet world, which is
backwards, and a per-tick-only check passes every test while being wrong on the
live host.

The **season number** is deliberately not in engine state: rotation resets the
tick to zero, so "which season is this" is server bookkeeping. It lives in the
ledger (`seasonOf`/`setSeason`) so a host that reboots mid-season does not
silently reopen as season 1 and re-archive over its own dump.

On rotation: archive the standings **before** the reset (archiving after dumps
the empty world that replaced the season), `rotateSeason` the ledger, derive the
next city seed from the current one (`nextSeasonSeed` — deterministic, because a
random seed would make season 2 unreproducible from config), rebuild through the
same path a new world uses, and **tell every seated player**. A client whose
agent and HQ silently vanished is indistinguishable from a crash.

### Disclosure before joining — D50

A joining player sees **day-of-season and the tier range of the Firms competing
in the world**, because D50 permits a full upgrade tree only on the condition
that its parity cost is bounded (by the season) and *disclosed*. Meeting
stronger agents is unfair only when it was unforeseeable.

- `World.standing()` — season, day, days, daysRemaining, tier low/high, a
  population band (S11, D78), size. Tier range **includes AI Firms**: reporting only human tiers would
  describe a world that is mostly AI as empty of strong opponents, which is the
  precise misinformation this exists to prevent.
- `GET /worlds` — public and unauthenticated on purpose; you must be able to
  read it before you have an identity on this server. It instantiates the
  configured world so a freshly restarted host does not answer "no worlds here".
- The **briefing** carries the standing too, so it renders on the splash screen
  where the drop-in button is — not in a server list nobody visits.

## Gates & fixtures

Server tests: save/rotate/reload byte-exact; dormancy replay-exact with
pinned elapsedMs fixtures; ledger write on extract; recovery-code claim flow
end-to-end (V1 acceptance: cleared browser + code restores Firm).

## To pin

Whether a kept Firm is ever given back before the season ends (**Q143**). (Token scope and season-end
policy ruled: D32, D33; the code has six words, D80.)

## Playtest 5 — the bank works now (2026-08-22, D57)

- A new record (`emptyFirm`) seeds `bank` from `rules.hq.startingBank` (200); a season
  rotation resets the bank TO the starting bank, not to zero — a fresh start
  that cannot afford any action is the exact defect this closes.
- **Purchases and bail debit the ledger.** The reducer stays pure and only
  checks `command.bank` (D30 bank-only, injected at the socket layer); the
  settlement lives in `world.tick()`, which spends every priced event
  (`itemBought`, `dialogueChosen`, `coverBought`, `bailPaid`) against the
  store. Until this batch nothing subtracted the money — every buy since M4
  was silently free. A refused buy provably does not debit.
- **The bank rides on the view** (`viewFor` attaches it) and renders as a HUD
  pill; unaffordable overlay rows grey out and disable.
- **Version-2 ledger migration**: on load, a file without the version stamp
  has every firm bank floored to the starting bank, once. No pre-fix entry
  can legitimately be below the floor for having SPENT (spending did not
  work), so the floor is safe; every save carries the stamp so spending below
  the floor sticks forever after. Pinned in `test/hq.test.js`, both
  directions: legacy files floor, stamped files never re-floor.

## CI-4 career fields (2026-08-30)

The ledger gains three fields for the City Info HISTORY panel:

| Field | Meaning |
|---|---|
| `sorties` | deployments that ENDED — an extraction or a fold. The only place a sortie is known to be over. |
| `bankedTotal` | lifetime earned, never spent down. `bank` is a BALANCE and says nothing about a career: a Firm that banked 4000 and spent 3900 reads identically to one that never worked. |
| `completedByKind` | completions per contract type, in the engine's own kind order. Derived from `contractCompleted` events at the server — never from a restated list of kinds, which is how the pacing instruments once dropped 30% of completions into a column that did not exist. |

**`completedThisTier` (D69) — progress TOWARD the next tier, not just the tier
reached.** It was the one thing extraction discarded: a Firm four contracts into
a five-contract tier lost all four **by going home**, which in a
drop-in/drop-out game is a penalty on the core loop. No battery could see it —
a world-day runs continuously and never extracts — so the measured "deploys to
tier 3" was the optimistic figure.

Two properties that make it unlike its neighbours here:

- **It is the only ledger counter that legitimately goes DOWN.** Crossing a tier
  resets it to 0, so `applyDebrief` ASSIGNS it where every neighbouring field
  takes a `Math.max`. Maxing would pin a Firm at its pre-unlock count forever
  and hand it each following tier for free.
- **There are TWO debriefs, and only one reaches the ledger.** `engine/hq.js`
  builds one as its return value; `server/world.js` rebuilds another from state
  on `firmExtracted`, and **that is the production path**. A field added only to
  the engine's would leave progression leaking with a green suite and a passing
  round-trip test. The guard in `test/server.test.js` is therefore DERIVED:
  whatever `applyDebrief` reads off a debrief, the server must supply.

**Defaults are filled in on READ** (`filled`). Otherwise a file written before these existed would return
`undefined` and every read site would have to defend itself until `?? 0` had
spread far enough that nobody knew which fields were real. Normalising means no
version bump and no rewrite of anybody's file, and it extends `completedByKind`
if a contract kind is ever added.
