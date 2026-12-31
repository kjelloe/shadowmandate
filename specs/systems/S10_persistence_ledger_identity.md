# S10 — Persistence, Ledger, Identity & Seasons

*Feeds: M3 (ledger), M6 (dormancy), M7 (identity/seasons) · Depends on: S05 · Status: **AS BUILT** to `sm-era-20`*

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
have a file of their own (below); anything of the ledger's.

**Written** beside the old one, `fsync`, then renamed; the one before it stays as `.prev`.
A disk that fails is said once in the log and stops nothing.

**Loaded** only whole. Checksum, JSON or state hash wrong: the file is damaged, it becomes
`.refused`, and `.prev` is tried. Era, season, world, seed or size another, or its Firms
not the ones this ledger keeps: `.refused`, and `.prev` too, since that one can only be
older. With nothing left the city begins again. Each step is one line in the log.

**A file that is there and cannot be read is not damaged** (SV-3): wrong owner, wrong rights, a
disk that fails. The server says which file and stops, and nothing is renamed or made anew. The same
for the ledger and its key. A ledger that is no ledger (`{}`) stops it in words too, and a missing key
is named and not replaced by a new one.

**`.prev` is older than the ledger**, so what the ledger was told in between is there and in the
city once more. It takes a damaged file on the server's own disk to get there; accepted.

### After a restart

- The state is the one that was saved, to the hash, and plays on. Names and AI seats are in it and are not drawn again. **The dice of the
  city are new at every start, and so are the pauses of the AI Firms at home** (era 20, `goesOnAnew`): a server that was killed goes on from a save up to a minute old, and what happens in that
  minute is not what happened before. `World.base` has them already, so a replay from it is exact. The line at the start names the hash of what was saved.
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
| The city itself: `seedOfSeason` goes from the first season's seed to this one's | Heat, patrols, alarms, bought knowledge |
| Names, AI seats and temperaments, kept Firms | What a person achieved in the sortie that was cut off: he has what he last extracted with |
| Bank, upgrades, tier, progress, reputation, careers | When the AI Firms land: drawn anew |
| Tier, progress, reputation and upgrades of the AI Firms, sortie included | |

What must outlive the save is in the ledger, `worlds[id].carried`, written with every save:
`tick`, `at`, `seen` (the calendar at that moment, below), `inCity` (people's Firms), `ai` (how far each has come, and since era 17 its upgrades). The AI Firms keep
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

### The clock (SV-3, `server/clock.js`)

A season that has ended does not come back, so a clock that is wrong must not end one. **The date the
world goes by is `Calendar.now()`, not the machine's clock.** On a machine with a good clock the two are the same.

- **Set back: it never goes back.** It goes on from where it was, at the pace of the steady clock, until
  the machine's clock has caught up. Also at a start: never earlier than `carried.seen` in the ledger.
- **More than `clockJumpMinutes` (60) ahead of what it should be: not believed on one reading.** The
  calendar goes on as before. When the clock has stayed there for `clockConfirmSeconds` (60) it is the
  date. If it is right again before that, nothing has happened. Less than an hour ahead is believed at once.
- **After more than an hour off, a server therefore lags for its first minute.** Somebody who comes in
  that minute finds the city as it was; the days are owed to it, and it ages by them (`dormancyTick`) as soon as no Firm is
  in it, at the latest when it falls asleep again (`World.ageLate`). Stopped before that, they are lost and the season is that much longer.
- Each of these is one line in the log. **What this cannot tell**: a clock that is wrong and stays wrong.
- **Whatever only measures how long something takes** (saves, rate limits, waits, the population band, pings)
  asks the steady clock and does not notice any of this.

### One ledger, one server (SV-3, `server/lock.js`)

A server takes `ledger.json.lock` before it reads the ledger, and gives it back when it ends. A second one says
which process has it and exits with 1, having changed nothing. The lock names process, start of that process
and machine: after a crash or a kill the next server sees that its owner is gone, or that the number belongs to
another process by now, and takes it. A lock from another machine cannot be judged, so it stops the
server and the message says which file to delete.

### A copy a day, and the way back (OP-1a, 2026-12-28, `server/copies.js`)

- **What**: ledger, world and past standings of one moment, in a folder named by the day of the `Calendar` (UTC), with a `copy.json`: when,
  world, era, the fingerprint of the key, a checksum for each file. **The world is in it** because bank and city belong together: an older
  ledger beside a later city gives money back whose goods are still there. It costs 0.1 to 0.2 MB a day.
- **When**: the server looks every `copyLookSeconds` (60) whether the day has one, the first time that long after a start: by then a clock that jumped is
  believed or not. The world is saved first; if that fails nothing is copied, for the disk would not have what the memory has.
- **How long**: `copiesKept` (14, `COPIES_KEPT`), and the last 5 from before a deploy. A copy dated ahead of today comes from a wrong clock and goes first.
  Only folders with such a name are ever deleted.
- **Whole or not there**: written beside, `fsync`, renamed. Reading is one step, writing holds nobody up: 3 to 5 ms of a tick's 100 with a
  thousand people in the ledger, 11 with five thousand.
- **The key is not copied.** It would undo what it is for (D80, D81): a copy travels. `RUNNING.md` says that it needs a place of its own.
- **Back**: `npm run restore -- <day>` takes the lock of the ledger, so not beside a server. Checksums, `WORLD`, the key and the user are looked at
  before anything is changed. What is there is copied to `ledger.replaced-<time>/`; then the world goes, the ledger comes, and the world last: stopped half way
  there is a ledger without a city, never with one of another day. The save before (`.prev`) goes too.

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
| `firms` | world and Firm | reputation, tier, `completedThisTier`, bank, `upgrades` (below), `lastExtractTick` | the season ends (D33): the record is deleted |
| `people` | the person, for the whole server | recognition, contracts, sorties, `bankedTotal`, `completedByKind`, `seasonsPlayed` | never |

`get(world, firm, person)` gives both as one object, which is what the engine gets at a
drop-in and the client in the briefing and the debrief. A sortie that ends is written to
the Firm and to whoever played it. `seasonsPlayed` counts seasons in which he landed.

- Written on `extract` (clean or emergency), purchases and bail (S04). **An extraction is
  written whether anybody is connected or not** (SV-2): a dropship that landed while the
  connection was down lost the whole sortie. He gets the debrief after his next `welcome`,
  once; it does not outlive the season.
- Written like the world: beside the old one, `fsync`, rename.
- **A disk that fails while the world runs stops nothing** (SV-3): the ledger in memory counts, it is said once, and
  the next write that works writes all of it. At a start a failure stops the server.
- **Money moves in one place, `World.play`** (SV-3). Orders are played one at a time. Each gets the bank and the
  ledger as they are then, not as they were when the frame arrived; its price is taken at once; and if the
  ledger does not pay, the state from before the order stays and the log does not have it. So the log has the bank each order was
  played with, and a replay refuses what was refused.

| What | Paid from | How |
|---|---|---|
| Goods, a new face, an informant, a hiding place | the bank | as above |
| Bail | the bank and nothing else (D87/Q151, era 13); an AI's Firm pays from its cache | as above |
| A replacement operative (Q48) | standing | taken in the ledger too, so it is gone for the season |
| An extraction | pays in | once for each `firmExtracted`, before the next order: a landing in the same tick has it |
| A landing | — | carries the ledger as it is when it is played |
| An AI's purchases | its cache | in the engine; the ledger is not asked |

### Paid upgrades (SV-4, 2026-12-29, D91/Q162, no era)

**What somebody has paid for stays with his Firm's bank until the season ends.** An era bump, which puts the saved world
aside, does not take it. `firms[…].upgrades` in the ledger, in the order they were bought.

- **The price and the goods are one write.** `World.play` gives `spendBank` what the Firm owns once the order is played, and both
  go into the record before the one `save()`. An order the engine or the bank refuses writes neither.
- **The ledger decides.** At every start `World.handOverUpgrades` puts what it says into the state, for every Firm that is not an AI's:

| Before the server died | He has |
|---|---|
| the ledger was written, the world was not | paid, and the upgrade |
| the world was written, the ledger could not be | not paid, and no upgrade |

- **Into the state a replay starts from** (`World.base`), as standing and tier are for a new city: before the first
  command of the log. The reducer reads nothing new and no command changed, so a log leads where it did.
  Landing, extraction, a replacement, bail and sleep leave `firm.upgrades` alone in the engine, so there is nothing to hand over then.
- For every Firm with a record, kept for somebody or not: one released after 7 days has its upgrades with its bank (Q150).
  A career does not have them, and a new season deletes the record (D33, D50).
- An AI Firm's are not in its record: it has paid from its cache, in the engine. They stand in the world and, since era 17, in `carried.ai`, which every save writes
  (Q161). A new era hands them over after the people's, because at that moment nobody is an AI's yet. They lie as far back as the last save, at most a minute, as its tier does.
  A ledger from before has no word about them, and nobody owned any; a new season clears them for all.

**A ledger from before version 6** has nothing about them, and its world does. At the first start each world is asked once
(`takeOverUpgrades`): the save the city goes on from, or one that is put aside **for its era alone**. One of another city, season or
ledger, or a damaged one, is not asked. Written before the save is put aside; if that write fails the server does not start, and both files are as they
were. `worlds[id].hasUpgrades` says that it is done: from then on an upgrade that only the world has was not paid for.
A server from before that opens a version 6 ledger writes its own version and drops the field, so the next start asks again, and
what either of them knows counts once. A daily copy holds ledger and world of one moment, so an old one is taken over in the same way.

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
  **The final standings are a line in `ledger.world-<name>.seasons.jsonl`** (SV-3): 16 Firms with tier, reputation and
  ledger, about 5 kB a season. In a file of its own because a save is of one season and one era. It says who is an AI's, so it
  stays on the server; no page shows it. **Ledger policy (D33): bank and tier unlocks reset with the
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
- `away`: Firm → since when its player is not connected (D86, below). By the calendar.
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

**How long it is kept (SV-3, D86/Q143).** `firmKeptDays` (7, `data/server.json`, `FIRM_KEPT_DAYS`; 0 keeps it for the season).

- Counted **from when he was last connected**, whether he played or only looked. Coming back ends the count. Time the server was
  away counts. A Firm that is kept and has no date, in a ledger from before or after a crash, starts to
  count when the server starts.
- **Only when a newcomer would be turned away**, and then the one away longest, one Firm for each newcomer. While
  any other is free nobody loses his.
- **Bank, tier and progress stay with the Firm** (D80), so whoever gets it has them (**Q150**). What its player had still to be
  told is deleted. His career is his.
- He comes back: to the same Firm if nobody has landed with it or sits in it, else to another, else `world_full`.
- **His operative may stand in the city still**, and then the Firm is no place for anybody. When nothing else is to
  be had, the server gives the orders he would give (`server/homeward.js`): out of the building or the compound, to
  the HQ, evac. An ordinary extraction: the cache is banked and the sortie counted. Whoever is in custody stays
  there (D51); who lies in the street is in custody after two minutes (S04), and then the Firm can go.
- `full` and the band count such a Firm as a place.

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

Who gets the bank and the tier of a Firm that is given away (**Q150**). (Token scope and season-end
policy ruled: D32, D33; the code has six words, D80; seven days, D86.)

## Playtest 5 — the bank works now (2026-08-22, D57)

- A new record (`emptyFirm`) seeds `bank` from `rules.hq.startingBank` (200); a season
  rotation resets the bank TO the starting bank, not to zero — a fresh start
  that cannot afford any action is the exact defect this closes.
- **Purchases and bail debit the ledger.** The reducer stays pure and only
  checks `command.bank` (D30 bank-only). Bank and settlement are in `World.play`
  since SV-3 (above). Until this batch nothing subtracted the money — every buy since M4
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
