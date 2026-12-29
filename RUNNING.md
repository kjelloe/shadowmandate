# Running Shadow Mandate

```bash
npm install          # ws and three; playwright for the browser gates only
npm test             # about 1400 tests
npm start            # http://localhost:8080
```

| Environment | Default | |
|---|---|---|
| `PORT` | 8080 | A port that is taken stops the server with an error |
| `SEED`, `SIZE` | 4711, 64 | The city: any whole number up to 4294967295, and 64 or 128. **Other values than the save was made with end every sortie**, as a new era does |
| `WORLD` | sample | The name of the one world this server runs. Nobody can join another. Another name is another world, with a save, Firms and banks of its own |
| `LEDGER_PATH` | `reports/ledger.json` | Banks, paid upgrades, tiers, identities, and whose Firm is whose |
| `SAVE_PATH` | `<ledger>.world-<WORLD>.json` | The saved world, beside the ledger |
| `SAVE_SECONDS` | 60 | How often it is saved; at least 1 |
| `CODE_KEY_PATH` | `<ledger file>.key` | The secret behind the recovery codes, made at the first start |
| `SEAT_SECRET` | random at each start | Which Firms are an AI's is drawn from it. For tests and gates only; on a public server leave it out, or keep it like a password. At least 16 characters |
| `TICK_MS` | 100 | Milliseconds from one tick to the next, 1 to 60000. Pacing only; the gates run slower. Leave it out on a public server |
| `STREET_ATTACKS` | from `data/season.json`, now on | `on` or `off` |
| `IDENTITIES_PER_ADDRESS` | 4 | New players from one address in 24 hours |
| `CONNECTIONS_PER_ADDRESS` | 8 | Open at the same time |
| `FRAMES_PER_SECOND` | 20 | For each connection, with a burst of 40 |
| `FRAME_BYTES` | 4096 | The longest message a client may send |
| `FIRM_KEPT_DAYS` | 7 | How long a Firm is kept for somebody who stays away, once nothing else is free; 0 until the season ends |
| `PING_SECONDS` | 5 | Three unanswered and a connection is given up; 0 never |
| `BEHIND_SECONDS` | 15 | A connection that has not read for so long is cut; at least 1 |
| `CLOCK_CONFIRM_SECONDS` | 60 | How long a clock that jumps ahead by more than an hour has to stay there to be believed |
| `COPIES_KEPT` | 14 | Days of which a copy of the ledger is kept (below); 0 makes none |
| `COPIES_PATH` | `<ledger>.copies/` | The folder of the copies |
| `COPY_LOOK_SECONDS` | 60 | How often the server looks whether the day has a copy; at least 1 |
| `REQUESTS_PER_SECOND` | 20 | HTTP requests of one address, a new socket counted as one. One page load is 55 |
| `REQUEST_BURST` | 1200 | So many at once before the rate counts: 21 page loads |
| `HEADER_SECONDS`, `REQUEST_SECONDS` | 10, 20 | How long a request's header, and all of it, may take |
| `IDLE_SECONDS` | 20 | How long an HTTP connection may stand still. Not a player's socket |
| `COMMIT` | what git says | The commit `/version` names. A deploy without `.git` must set it |
| `ADDRESS_HEADER` | not set | Behind a proxy: the header it writes the player's address in |

The limits come from `data/server.json`; 0 switches off one of the first four, and `REQUESTS_PER_SECOND`. **A setting that is no
number, or none that can be, stops the server at start** and is named. Several players behind one address share
them, so raise the first two for a classroom or a LAN party. Beyond `REQUESTS_PER_SECOND` the answer is
429; `/health`, `/healthz` and `/version` are never refused.

**Behind a proxy, set `ADDRESS_HEADER`** (for example `x-forwarded-for`). Without it
every player has the proxy's address, and the fifth new one of the day is turned
away; the server says so once in its log. Its last entry is used, the one the nearest
proxy wrote. Set it only when players cannot reach the server past the proxy,
because then anybody can write the header himself. Addresses are kept in memory only,
so a restart forgets the counts.

`STREET_ATTACKS` says whether Firms may shoot each other's agents in the street.
Unset, the ruleset decides (`data/season.json`, now on). Anything but `on` or `off`
stops the server at start. The setting belongs to the world and a new season keeps
it; the splash and City Info show it.

```bash
PORT=8099 SEED=90210 SIZE=128 npm start
```

## What you get

A seeded city, 3 AI rival Firms already working it, and a seat of your own. The
splash shows the world's state; **Drop In** puts you on the map.

- **Tap** to move · **double-tap** to hurry (louder, more visible) · **two fingers** or the wheel zoom
- With a keyboard: the key of a button is printed on it, **?** lists them all. `1 2 3` stance, `4 5`
  weapons, `E` go inside, `B` begin, `V` evac, `I` City Info, `+ -` zoom, `, .` turn, `M` sound, `Esc` close
- **DISRUPTOR** and **SIDEARM** draw and holster; with one in the hand, tap a marked
  target to use it. A white line can hit, a grey broken one says why not
- Stance chips: Sneak / Move / Hurry — cover plus Sneak is what actually
  defeats a patrol, not stance alone
- **CITY INFO** opens on your five offers (yours alone — D18); eleven more tabs beside it, SETTINGS last
- **EVAC** raises the beacon; hold the HQ for 30 seconds, or CALL OFF EVAC
- **TAKE PRISONER** and **HELP HIM UP** appear beside somebody who is down
- **GIVE UP**, twice, drops a running contract and its goods. A rival on the same job goes on;
  a man you owe a rescue is on your board again

## Stopping, starting, and what to back up

Stop the server with SIGTERM or Ctrl-C: it saves the world and exits, with 1 if it could not.
Started again it goes on where it was, and everybody in the city is protected for two minutes.
The world is also saved every `SAVE_SECONDS`, so a crash costs at most that much.

A new version goes on with the city too, **unless its era (`data/ruleset.json`) is another**.
Then every sortie in the field ends, with its cache; banks, upgrades, tiers, Firms, the city's streets and
the day of the season stay, and whoever was in the city is told on the splash. So deploy an era
when few are playing.

**When nobody is there the city sleeps**: the AI Firms go home, and the season's days go on. The
first one to come finds it empty for a minute or more.

| File | |
|---|---|
| `ledger.json` | Everything that must not be lost |
| `ledger.json.key` | Without it the server does not start, and **nobody gets back to his Firm**, in no browser and with no code. **Back it up, but apart from the ledger**: it protects tokens and codes only as long as the two are not found together |
| `ledger.world-sample.json`, `.prev` | The world, and the save before it. Nothing is lost for good without them but the sorties |
| `ledger.world-sample.seasons.jsonl` | How each season ended, a line for each. It says which Firms were an AI's |
| `ledger.copies/` | A copy for each day, and one from before each deploy (below) |
| `ledger.replaced-<time>/` | What was there before a copy was put back. Yours to delete |
| `ledger.json.lock` | There while a server runs. After a crash the next one sees that nobody has it |
| `*.refused` | A save that could not be used, put aside. The log says why |
| `ledger.json.v2`, or any older copy | Whoever reads it can play as the people in it. The server names such files beside the ledger at every start: delete them when all is well, or keep them where you keep passwords |

The ledger holds hashes of the tokens browsers play with and of the recovery codes. An older one is
changed when it is first opened, and everybody goes on as before. **Open one from before 2026-12-29 with its world beside it**: upgrades
stood in the world alone until then, and are taken over from it at that start.
One ledger has one server: a second one says so and stops. So stop the old one before you start the new one in a deploy.
Only a lock from another machine has to be deleted by hand, and the message says which file.

### The daily copy, and the way back

The server makes a copy of the day by its calendar (UTC), a minute after midnight or after its start:
`ledger.copies/2026-12-28/`, with the ledger, **the world of the same moment** and the standings of past seasons. The last 14 stay,
and the last 5 from before a deploy. One that fails is said in the log, tried again every minute, and stops nothing.

- **The world goes with it** because the two belong together. An older bank beside today's city would give money back whose goods
  are still in the street.
- **The key is not in it, on purpose.** With `ledger.json.key` beside it a copy is all somebody needs to try recovery codes and tokens.
  Without the key a copy opens for nobody, **you included**. So copy the key once, by hand, to another place than the copies.
- **The copies are on the disk of the ledger.** They help against a mistake, not against a lost disk: fetch the folder to another
  machine every day, or set `COPIES_PATH` to another disk.

```bash
npm run restore                  # which there are, and whether they are whole
npm run restore -- 2026-12-28    # that one: ledger, world and standings
```

Give it the environment of the server (`LEDGER_PATH`, `WORLD`) and run it as the server's user, with the server stopped: it
refuses while one has the ledger, when the copy is damaged, of another world or of another key, and
changes nothing then. What it replaces it keeps in `ledger.replaced-<time>/`. Whoever came for the first time after the copy
was made is unknown afterwards, his recovery code too. With a server of another era the city begins again, and banks and upgrades are the copy's.

**The clock counts.** The season's day is the calendar's. The world's date never goes back, and a clock that is suddenly more
than an hour ahead is believed after a minute (S10); the log says both. So after a long time off the
splash shows the old day for a minute. A clock that is wrong and stays wrong still ends a season, and that cannot be taken back:
start the server after the time is synchronised.

## Deploying a new version

`tools/deploy/deploy.mjs` runs on the machine of the server, in a checkout of its own, as the user the server runs as.
**Without `--go` it only says what it would do.**

```bash
cp tools/deploy/deploy.example.env tools/deploy/deploy.env    # once; fill it in, git leaves it alone
npm run deploy                                                # a dry run with the commit checked out here
npm run deploy -- --go
```

1. It says what runs, what would replace it and what it could go back to, and runs `npm run preflight`. A STOP there ends it.
2. **A new era ends every sortie in the field.** If somebody is in the city it does not go on without `--wait-for-sleep` or `--end-sorties`.
3. It installs the commit in `releases/<commit>`: what the server needs and nothing else of the repository.
4. SIGTERM, and it waits until the world is saved and the ledger given back. An old server that is still there after `STOP_SECONDS` is
   not killed and not replaced, unless you say `--kill`. One that went without saving is started again.
5. A copy of ledger and world; `current` points to the new release; start, with `COMMIT` set.
6. `/version` must name the commit and the era, and the tick must move, unless the city sleeps. If not within `CHECK_SECONDS`, **the
   old version comes back, with ledger and world from the copy**. What was played on the new one meanwhile is in `ledger.replaced-<time>/`.

It ends with 0 done, 1 refused and the old one still there, 2 gone back, 3 **nobody runs**. `tools/deploy/game.example.service` is a systemd
unit that goes with it: it never sends SIGKILL. Old releases are named at the end and stay until you delete them.

## Before you let strangers in

What is open is listed in `specs/10`, section 12.3. For the machine, **`npm run preflight`** with the environment of the server checks what
can be checked: settings, `COMMIT`, `ADDRESS_HEADER`, `STREET_ATTACKS`, that ledger, save, key and copies can be written and are not in the
checkout, who can read the key, old ledgers, free space, clock and node. It writes nothing, and ends with 1 at a STOP. And:

- Set `COMMIT` and `ADDRESS_HEADER`; leave out `SEAT_SECRET`, `TICK_MS`, `SAVE_PATH` and `CODE_KEY_PATH`.
- Put a proxy in front for TLS and compression: the server sends everything as it is, 2.1 MB for a first visit.
- `LEDGER_PATH` in a folder only the server's user can read. The key file is made readable for him alone, the
  ledger and the saves are not.
- Install with `npm install --omit=dev`: everything in `node_modules` can be fetched under `/vendor/`.
- Fetch `ledger.copies/` to another machine every day, and `ledger.json.key` once, to a third place. A ledger that cannot be read
  stops the server; `npm run restore` puts a copy in its place.
- Check the owner of the files after copying them: one the server may not read stops it, and it says which.
- Watch `/health`: the tick has to move unless `sleeping` is true.

## Your code and your Firm

Your **recovery code** is shown once on first connection. Write it down: the
server keeps only a hash, and it is the only way back to your Firm from another
browser (D10/D32). On the splash, **I HAVE A RECOVERY CODE**
takes it, with spaces or dashes. After each try you wait, longer each time.

Your Firm is yours from the first landing until the season ends (D79). In a full city, somebody else may have it after
you have been away for seven days, with its bank and tier; you get another when you come back, and your career is yours (D86). If you never
dropped in, somebody else may have it when you come back, and you get another.

## Inspecting a world without playing

```bash
node tools/render_city.mjs 4711 64        # the city as ASCII
SEED=4711 node debugging/sm_systems.mjs   # what actually fires in a run
node tools/sm_worldday.mjs 12             # AI world-day metrics as CSV
node debugging/dbg_feel.mjs               # what fills a street picture; can you see yourself
node debugging/dbg_look_set.mjs           # has the pinned look (debugging/look/) moved?
node debugging/dbg_controls.mjs           # the controls and notices of PL-0b, photographed
node debugging/dbg_layout.mjs             # every state on four phone screens: pictures, and what covers what
node debugging/dbg_hand.mjs               # a drawn weapon, its aim lines, a shot, photographed
```

The browser gates and `dbg_feel.mjs` / `dbg_look.mjs` render on the CPU by default.
`SM_GPU=1` in front of one draws on a real GPU under WSL (`tools/browser.mjs`;
`SM_GPU_NAME` picks the adapter, default 3090) and refuses any other. Run one at a
time. Two checkouts cannot run the same gate at once: the second one finds its port taken,
says by which server, and stops. `UI_PORT`, `SMOKE_PORT`, `MOBILE_PORT` and
`GALLERY_PORT` move a gate, `PROBE_PORT` a probe. `HEADED=1` shows the browser of `smoke`, `ui` and `mobile`;
`SCREEN=<name>` runs one screen of `mobile`; `SIZE=128 npm run smoke` the big city. `FRAMES=60 SM_GPU=1 node debugging/dbg_feel.mjs` also times real frames.

## Known state

The renderer is a three.js diorama with a tilted camera in four quarter turns; the 2D
canvas that came first is the radar in the corner. Every model is built in code (D46).
The world and the ledger are saved; a season cannot be replayed from the beginning.
