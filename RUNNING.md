# Running Shadow Mandate

```bash
npm install          # ws and three; playwright for the browser gates only
npm test             # about 1900 tests
npm start            # http://localhost:8080
```

To play or to try things, that is all. **For a server others can reach, go to "A public server, step by step"**.

## The settings

All of them are variables of the environment.

| Environment | Default | |
|---|---|---|
| `PORT` | 8080 | A port that is taken stops the server with an error |
| `LISTEN` | every address | The one address the server listens on. `127.0.0.1` on a public server behind a proxy; unset at home, where a phone in the house may play |
| `SEED`, `SIZE` | 4711, 64 | The city: any whole number up to 4294967295, and 64 or 128. **Other values than the save was made with end every sortie**, as a new era does |
| `WORLD` | sample | The name of the one world this server runs. Nobody can join another. Another name is another world, with a save, Firms and banks of its own |
| `LEDGER_PATH` | `reports/ledger.json` | Banks, paid upgrades, tiers, identities, and whose Firm is whose |
| `SAVE_PATH` | `<ledger>.world-<WORLD>.json` | The saved world, beside the ledger |
| `SAVE_SECONDS` | 60 | How often it is saved; at least 1 |
| `CODE_KEY_PATH` | `<ledger file>.key` | The secret behind the recovery codes, made at the first start |
| `SEAT_SECRET` | random at each start | Which Firms are an AI's is drawn from it. For tests and gates only; on a public server leave it out, or keep it like a password. At least 16 characters |
| `NEW_ERA_AT` | nothing | When a new era comes: a day (`2027-01-06`) or an hour with its time zone (`2027-01-06T19:00+01:00`). Until then the splash says that sorties end, and what stays. A day is over at midnight UTC |
| `TICK_MS` | 100 | Milliseconds from one tick to the next, 1 to 60000. Pacing only; the gates run slower. Leave it out on a public server |
| `STREET_ATTACKS` | from `data/season.json`, now on | `on` or `off`: whether Firms may attack each other's agents in the street. The splash and City Info show it, and a new season keeps it |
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
| `REQUESTS_PER_SECOND` | 20 | HTTP requests of one address, a new socket counted as one. One page load is 73: 72 files and the socket |
| `REQUEST_BURST` | 1200 | So many at once before the rate counts: 16 page loads |
| `HEADER_SECONDS`, `REQUEST_SECONDS` | 10, 20 | How long a request's header, and all of it, may take |
| `IDLE_SECONDS` | 20 | How long an HTTP connection may stand still. Not a player's socket |
| `COMMIT` | what git says | The commit `/version` names. A deploy without `.git` must set it |
| `ADDRESS_HEADER` | not set | Behind a proxy: the header it writes the player's address in |

The limits come from `data/server.json`; 0 switches off one of the first four, and `REQUESTS_PER_SECOND`. **A setting that is no
number, or none that can be, stops the server at start** and is named. Several players behind one address share
them, so raise the first two for a classroom or a LAN party. Beyond `REQUESTS_PER_SECOND` the answer is
429; `/health`, `/healthz` and `/version` are never refused.

**Behind a proxy, set `ADDRESS_HEADER`**, or every player has the proxy's address and the fifth new one of the day is
turned away; the server says so once in its log. The last entry of the header is used, the one the nearest proxy wrote. Set it only
when nobody can reach the server past the proxy: he could write the header himself. Addresses are kept in memory only.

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
- **CITY INFO** opens on your five offers (yours alone — D18); twelve more tabs beside it, SETTINGS last
- **EVAC** raises the beacon; hold the HQ for 30 seconds, or CALL OFF EVAC
- **TAKE PRISONER** and **HELP HIM UP** appear beside somebody who is down
- **GIVE UP**, twice, drops a running contract and its goods. A rival on the same job goes on;
  a man you owe a rescue is on your board again

## What a server keeps

SIGTERM or Ctrl-C saves the world and ends the server, with 1 if it could not. Started again it goes on where it was, and everybody in
the city is protected for two minutes. The world is also saved every `SAVE_SECONDS`, so a crash costs at most that much.
**When nobody is there the city sleeps**: the AI Firms go home, and the season's days go on. The first one to come finds it empty for a
minute or more.

| File, beside `ledger.json` | |
|---|---|
| `ledger.json` | Everything that must not be lost. It holds hashes of the players' tokens and codes, not the things themselves |
| `ledger.json.key` | Without it the server does not start, and **nobody gets back to his Firm**, in no browser and with no code. It protects tokens and codes only as long as it is not found together with the ledger |
| `ledger.world-sample.json`, `.prev` | The world, and the save before it. Without them nothing is lost for good but the sorties |
| `ledger.world-sample.seasons.jsonl` | How each season ended, a line for each. It says which Firms were an AI's |
| `ledger.copies/` | A copy for each day, the last 14, and the last 5 from before a deploy |
| `ledger.replaced-<time>/` | What was there before a copy was put back. Yours to delete |
| `ledger.json.lock` | There while a server runs: one ledger has one server. After a crash the next one sees that nobody has it |
| `*.refused` | A save that could not be used, put aside. The log says why |
| `ledger.json.v2`, or any older copy | Whoever reads it can play as the people in it. The server names such files at every start: delete them when all is well, or keep them where you keep passwords |

**The daily copy** is made by the calendar (UTC), a minute after midnight or after the start: `ledger.copies/2026-12-28/`. One that
fails is said in the log, tried again every minute, and stops nothing.

- **The world goes with it**, because the two belong together: an older bank beside today's city would give money back whose goods are
  still in the street.
- **The key is not in it, on purpose.** With the key beside it a copy is all somebody needs to try codes and tokens; without the key it
  opens for nobody, **you included**.

**The clock counts.** The season's day is the calendar's. The world's date never goes back, and a clock that is suddenly more than an hour
ahead is believed after a minute, so after a long time off the splash shows the old day for a minute. A clock that stays wrong ends a
season, and that cannot be taken back.

## A public server, step by step

From a Linux machine with systemd and node to a running server. Do the steps in order; each ends with its check, and the next one relies on
it. **The unit, the rules and the proxy below have been checked as far as that goes without starting them; nobody has run them on a real machine yet.**

There are two shells. **Admin** is yours, with `sudo`. **Game** is a shell of the user the server runs as; you get it with
`sudo -iu "$GAME_USER"` after step 2, and it begins in his home. Set these in every admin shell you open:

```bash
# admin
GAME_USER=<user>             # a new user, for this server alone
BASE=<base>                  # his home, a new folder whose parent is there. Not under /home: the unit hides that from the server
UNIT=<unit>                  # what the service is called, without .service
NODE=$(command -v node)
```

### 1. What the machine needs

- node 22 or later, tested on 24, with npm, **where every user can run it**: not in somebody's home, as `nvm` puts it. And `git`, `tar`.
- A gigabyte free, a name in the DNS that points here, and ports 80 and 443 open to the world, and besides ssh no other.
- A clock that is set by the network.

```bash
# admin
echo "$NODE"; node --version; npm --version; git --version
timedatectl show -p NTPSynchronized --value
sudo systemctl enable systemd-time-wait-sync
```

**Check:** a path outside `/home` and `/root`, three versions, `yes`. The last line lets the server wait for the right time after a reboot; it
belongs to `systemd-timesyncd`. With chrony enable `chrony-wait` instead.

### 2. The user, his folders and the checkout

The server and the deploy run as the same user, who owns all of it and nothing else. He has no password, so nobody logs in as him.

```bash
# admin
sudo useradd --system --create-home --home-dir "$BASE" --shell /bin/bash "$GAME_USER"
sudo chmod 700 "$BASE"
sudo -iu "$GAME_USER"
```

```bash
# game
mkdir -m 700 ~/data ~/game
git clone <repository> ~/source
```

| In his home | |
|---|---|
| `source/` | The checkout the deploy takes versions from. Needs no `npm install` |
| `game/` | `releases/<commit>/`, and `current`, a link to the one that runs |
| `data/` | The ledger and what belongs to it. The only place the server writes in |
| `server.env` | The server's environment (step 4) |

**Check** (game): `node --version && npm --version` answers, and `stat -c '%a %U %n' ~ ~/data` says 700 and his name twice.

### 3. The right to start and stop

A deploy stops the unit and starts it, and only root may. Give the user these two things and no more. **Use polkit if `pkaction --version`
(admin) says more than 0.105**: `systemctl` then runs as he is and systemd asks for each unit and verb, so nothing he starts is ever root.
With 0.105 or without polkit take sudo, which allows exactly the two commands as they are written.

```bash
# admin, polkit (recommended)
sudo tee "/etc/polkit-1/rules.d/40-$UNIT.rules" > /dev/null <<EOF
polkit.addRule(function (action, subject) {
  if (action.id == "org.freedesktop.systemd1.manage-units" && subject.user == "$GAME_USER" &&
      action.lookup("unit") == "$UNIT.service" &&
      (action.lookup("verb") == "start" || action.lookup("verb") == "stop")) return polkit.Result.YES;
});
EOF
```

```bash
# admin, sudo (instead)
cat > ~/$UNIT.sudoers <<EOF
$GAME_USER ALL=(root) NOPASSWD: /usr/bin/systemctl start $UNIT.service, /usr/bin/systemctl stop --no-block $UNIT.service
EOF
sudo visudo -cf ~/$UNIT.sudoers && sudo install -m 440 ~/$UNIT.sudoers "/etc/sudoers.d/$UNIT"
```

**Check:** in step 5, when there is a unit.

### 4. The server's environment

```bash
# game
cd ~/source
sed "s|<base>|$HOME|g" tools/deploy/server.example.env > ~/server.env
chmod 600 ~/server.env
```

Open `~/server.env`: every line is explained there, and what must stay unset. `PORT` must be free, and `ADDRESS_HEADER` is the header your proxy writes.
With an old ledger, `SEED`, `SIZE` and `WORLD` are those of the old server.

**Check:** the preflight, with that environment. It writes nothing, and ends with 1 at a STOP. What is not right names the step here that repairs it.

```bash
# game
cd ~/source
node --env-file=$HOME/server.env server/preflight.js
```

What the shell has set already wins over the file, so do not `export` any of it.

### 5. The unit

```bash
# admin
sudo cat "$BASE/source/tools/deploy/game.example.service" \
  | sed "s|<user>|$GAME_USER|g; s|<base>|$BASE|g; s|<node>|$NODE|g" \
  | sudo tee "/etc/systemd/system/$UNIT.service" > /dev/null
systemd-analyze verify "/etc/systemd/system/$UNIT.service"
sudo systemctl daemon-reload
sudo systemctl enable "$UNIT"
```

Do not start it: there is nothing to start before the first deploy. It never sends SIGKILL, lets the server write in `data/` only, and **lets nobody
but this machine reach the port**. With the proxy on another machine, add its address to `IPAddressAllow`.

**Check:** `verify` says nothing about this unit. And the right of step 3, with your unit's name:

```bash
# game
systemctl --no-ask-password stop --no-block <unit>.service; echo $?
systemctl --no-ask-password restart <unit>.service; echo $?
```

The first says 0 and nothing else, the second is refused. **With sudo**, here and wherever a game block has it, write `sudo -n systemctl` for
`systemctl --no-ask-password`: the rule allows the commands to the letter.

### 6. The proxy

Any proxy does that can do four things: TLS, passing on a WebSocket (`/ws`), compressing (a first visit is 2.1 MB as the server sends it), and
writing the player's address in a header of its own, **over whatever he sent**. It must not cut a WebSocket that has something to say every 5
seconds. Caddy does all of it, certificates too; in its `Caddyfile`:

```
<domain> {
	encode zstd gzip
	reverse_proxy 127.0.0.1:<PORT>
}
```

It writes `x-forwarded-for`, which is what the example environment has. If there is a second proxy before this one, the last entry is that one's
address and all players are one: tell the inner one to trust the outer (`trusted_proxies`) and to write the player's address in a header of its own.

**Check**, after `sudo systemctl reload caddy`: `curl -sI https://<domain>/` answers 502 with a valid certificate: the proxy is there, the server not yet.

### 7. An old ledger, if there is one

Skip this for a new server. The first start changes an old ledger, and an older server may not read it afterwards, so keep what you have as it is.
Stop the old server. Where its `ledger.json` is:

```bash
# the old machine
tar czf old-ledger.tgz $(ls | grep -E '^ledger\.(json|json\.key|world-.*)$')
tar tzf old-ledger.tgz
```

The key and the world belong to it. A ledger from before 2026-12-26 may have neither; then the key is made, and there is no city to go on with. In one from before
2026-12-29 the bought upgrades are in the world alone. Bring the file to this machine, then:

```bash
# admin
sudo install -o "$GAME_USER" -m 600 old-ledger.tgz "$BASE/old-ledger.tgz"
```

```bash
# game
tar xzf ~/old-ledger.tgz -C ~/data
chmod 600 ~/data/*
```

**Check:** the preflight of step 4 again. `key` and `world` say OK; a city of another `SEED` or a world of another name is said there.
The archive has ledger and key together: whoever has it can play as anybody. Delete it, here and where it came from, when all is well.

### 8. The first deploy

```bash
# game
cd ~/source
UNIT=<unit>
sed "s|<base>|$HOME|g; s|<unit>|$UNIT|g" tools/deploy/deploy.example.env > tools/deploy/deploy.env
npm run deploy
```

With sudo in step 3, change the two commands in `tools/deploy/deploy.env` as it says there. **Without `--go` it only says what it would do**; "to go back NOTHING" is right the first time.
When it has no objection:

```bash
# game
cd ~/source
npm run deploy -- --go
```

**With an old ledger of another era** it refuses if somebody was in the city when the old server stopped: his sortie would end. Nothing else can come of
it, so go on with `npm run deploy -- --go --end-sorties`; bank, upgrades, tier and Firm stay his. The untouched ledger is also in
`ledger.copies/…-before-…` then.

It ends with 0 done, 1 refused and nothing changed, 2 gone back, 3 **nobody runs** ("When it does not start").

**Check** (here, then from another machine):

```bash
curl -s http://127.0.0.1:<PORT>/version      # the commit and the era
curl -s http://127.0.0.1:<PORT>/health       # twice: "tick" moves, or "sleeping" is true
```

```bash
curl -m 5 http://<domain>:<PORT>/health      # must NOT answer
curl -s https://<domain>/version
curl -s --compressed -o /dev/null -w '%{size_download}\n' https://<domain>/vendor/three/build/three.module.js
curl -s --http1.1 -m 3 -o /dev/null -w '%{http_code}\n' -H 'Connection: Upgrade' -H 'Upgrade: websocket' \
  -H 'Sec-WebSocket-Version: 13' -H 'Sec-WebSocket-Key: AAAAAAAAAAAAAAAAAAAAAA==' https://<domain>/ws
```

The third is well under half of the file's 1.3 MB, the last says 101. Then open the page, drop in, and **reboot the machine once**: the server has to be there
again by itself, with your operative in the street.

### 9. The copies and the key, somewhere else

The copies are on the disk of the ledger. They help against a mistake, not against a lost disk, so **another machine fetches them every day**, and keeps 28 days.
It gets a key for ssh that can read that one folder and nothing else. On the other machine, `ssh-keygen -t ed25519 -f ~/.ssh/copies -N ''`; then here, with its public half:

```bash
# game
mkdir -p -m 700 ~/.ssh
echo "command=\"rrsync -ro $HOME/data/ledger.copies\",restrict <public key>" >> ~/.ssh/authorized_keys
chmod 600 ~/.ssh/authorized_keys
```

`rrsync` comes with rsync, which both machines need. On the other machine, every day, by cron or a timer:

```bash
# the other machine
KEEP=<folder>
rsync -a --ignore-existing --exclude='.*' -e 'ssh -i ~/.ssh/copies' <user>@<server>:./ "$KEEP/"
find "$KEEP" -mindepth 1 -maxdepth 1 -type d -mtime +28 -exec rm -r {} +
test -d "$KEEP/$(date -u +%F)" || echo "no copy of today"
```

**The key goes to a third place, once**, by hand: `cat ~/data/ledger.json.key` (game) is one line of 64 letters and digits. Put it in a password manager, never with the
copies.

**Check:** a minute after the start `ls ~/data/ledger.copies` has today, and after the first fetch so has the other machine. After an old ledger from before 2026-12-26, delete the
copy `…-before-…` of the first deploy, here and there, when all is well: it was made before the ledger was changed, and can be played from.

### Before you let strangers in

What is open in the game is listed in `specs/10`, section 12.3. For the machine:

- The preflight has no STOP, and you know why each WARN is there.
- The checks of step 8 all hold, from outside and after a reboot.
- The key is in its third place, and a copy has been put back once ("A daily copy put back").
- Something watches `https://<domain>/health`: the tick has to move unless `sleeping` is true.

## The server afterwards

### A new version

```bash
# game
cd ~/source
git pull --ff-only
npm run deploy
npm run deploy -- --go
```

1. It says what runs, what would replace it and what it could go back to, and runs the preflight. A STOP there ends it.
2. It installs the commit in `releases/<commit>`: what the server needs and nothing else of the repository.
3. SIGTERM, and it waits until the world is saved. An old server that is still there after `STOP_SECONDS` is not killed and not replaced, unless you say
   `--kill`. One that went without saving is started again.
4. A copy of ledger and world, `…-before-<commit>`; `current` points to the new release; start.
5. `/version` must name the commit and the era, and the tick must move, unless the city sleeps. If not within `CHECK_SECONDS`, **the old version comes
   back, with ledger and world from the copy**. What was played on the new one meanwhile is in `ledger.replaced-<time>/`.

Whoever is in the city stays there. **A new era (`data/ruleset.json`) ends every sortie in the field**, with its cache; banks, upgrades, tiers, Firms, the city's
streets and the day of the season stay, and whoever was there is told on the splash. Announce it the day before: `NEW_ERA_AT` in `server.env`, then stop and start
the unit, which ends no sortie. Take the line out before the deploy that brings the era. If somebody is in the city such a deploy does not go on without
one of these:

```bash
# game
npm run deploy -- --go --wait-for-sleep      # until nobody is there, at most WAIT_MINUTES
npm run deploy -- --go --end-sorties         # now
```

If the unit or an example has changed (`git log -p -- tools/deploy`), do step 4 or 5 again before the deploy. Old releases are named at the end and stay until you delete them.

### Going back

To an earlier version, with everything played since: it is a deploy like any other, and across an era it ends the sorties like any other.

```bash
# game
cd ~/source
ls -t ~/game/releases
npm run deploy -- --commit <commit> --go
```

To the version **and** the hour before a deploy, when the new one has done damage. All that was played since is put aside:

```bash
# game
cd ~/source
systemctl --no-ask-password stop --no-block <unit>.service
node --env-file=$HOME/server.env server/restore.js
node --env-file=$HOME/server.env server/restore.js <day>T<time>Z-before-<commit>
npm run deploy -- --commit <the earlier commit> --go
```

### A daily copy put back

With the server stopped, by its user and with its environment. Without a name it lists the copies, and whether they are whole.

```bash
# game
cd ~/source
systemctl --no-ask-password stop --no-block <unit>.service
node --env-file=$HOME/server.env server/restore.js
node --env-file=$HOME/server.env server/restore.js 2026-12-28
systemctl --no-ask-password start <unit>.service
```

It refuses while a server has the ledger (after a stop, try again in a moment), and when the copy is damaged, of another world or of another key, and changes nothing then. What it
replaces it keeps in `ledger.replaced-<time>/`. Whoever came for the first time after the copy was made is unknown afterwards, his recovery code too. With a server
of another era the city begins again; banks and upgrades are the copy's.

**On a new machine**, when the old one is lost: steps 1 to 6. Put the fetched copies in `~/data/ledger.copies/`, the line with the key in `~/data/ledger.json.key` (`chmod 600`), all of it
owned by the user; then the two `restore.js` lines above, and step 8.

### When it does not start

`sudo journalctl -u "$UNIT" -n 50` (admin) has the server's own words, and it always gives a reason. `~/game/start.log` has what `systemctl` said to the deploy.

| It says | |
|---|---|
| `requires interactive authentication`, `a password is required` | The rule of step 3: user, unit name with `.service`, and for sudo the command to the letter |
| `status=200/CHDIR` | No `game/current`: there was no deploy yet |
| `status=203/EXEC` | The path of node in the unit, or it is in somebody's home |
| `status=217/USER` | `User=` in the unit |
| `status=226/NAMESPACE` | A folder in `ReadWritePaths` is not there |
| `the server does not start: …` | A setting, a file it may not read, a key that is missing, or a ledger that cannot be read. The preflight says it too. For the last: "A daily copy put back" |
| `is in use by another server` | Stop that one first. A lock from another machine is the only one you delete by hand; the message says which file |
| `cannot serve on port` | Another program has `PORT` |
| Nothing, and the page answers 502 | The proxy has another port than `server.env`, or another machine and is not in `IPAddressAllow` |
| New players are turned away | `ADDRESS_HEADER` is not what the proxy writes, so they share one address |

After a deploy that ended with 3, put right what the log says and run `npm run deploy -- --go` again. The state from before it is in `ledger.copies/…-before-…`.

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
node debugging/dbg_crowd.mjs              # what people in the street cost to draw: calls, frame times
node debugging/dbg_controls.mjs           # the controls and notices of PL-0b, photographed
node debugging/dbg_layout.mjs             # every state on four phone screens: pictures, and what covers what
node debugging/dbg_hand.mjs               # a drawn weapon, its aim lines, a shot, photographed
```

The browser gates and `dbg_feel.mjs` / `dbg_look.mjs` render on the CPU by default.
`SM_GPU=1` in front of one draws on a real GPU under WSL (`tools/browser.mjs`;
`SM_GPU_NAME` picks the adapter, default 3090) and refuses any other. Run one at a
time. The four gates can run at once in one checkout (`smoke` 8977, `ui` 9010 to 9017, `mobile` 9020 to 9028, `gallery` 9030). Two checkouts cannot run the same gate at once: the second one finds its port taken,
says by which server, and stops. `UI_PORT`, `SMOKE_PORT`, `MOBILE_PORT` and
`GALLERY_PORT` move a gate, `PROBE_PORT` a probe. `HEADED=1` shows the browser of `smoke`, `ui` and `mobile`;
`ONLY=<part of a name>` runs some walks of `ui` and `SCREEN=<part of a name>` some of `mobile`, for work on one of them: that is not the gate; `SIZE=128 npm run smoke` the big city. `FRAMES=60 SM_GPU=1 node debugging/dbg_feel.mjs` also times real frames.

## Known state

The renderer is a three.js diorama with a tilted camera in four quarter turns; the 2D
canvas that came first is the radar in the corner. Every model is built in code (D46).
The world and the ledger are saved; a season cannot be replayed from the beginning.
