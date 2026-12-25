# Running Shadow Mandate

```bash
npm install          # one dependency: ws
npm test             # 171 tests
npm start            # http://localhost:8080
```

Environment: `PORT` (8080), `SEED` (4711), `SIZE` (64 or 128), `WORLD` (sample),
`STREET_ATTACKS` (`on` or `off`).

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

- **Tap** to move · **double-tap** to hurry (louder, more visible)
- **DISRUPTOR** and **SIDEARM** draw and holster; with one in the hand, tap a marked
  target to use it. A white line can hit, a grey broken one says why not
- Stance chips: Sneak / Move / Hurry — cover plus Sneak is what actually
  defeats a patrol, not stance alone
- **CONTRACTS** opens your five offers (yours alone — D18)
- **EVAC** raises the beacon; hold the HQ for 30 seconds

Your **recovery code** is shown once on first connection. Write it down: the
server keeps only a hash, and it is the only way back to your Firm from another
browser (D10/D32).

## Inspecting a world without playing

```bash
node tools/render_city.mjs 4711 64        # the city as ASCII
SEED=4711 node debugging/sm_systems.mjs   # what actually fires in a run
node tools/sm_worldday.mjs 12             # AI world-day metrics as CSV
node debugging/dbg_feel.mjs               # what fills a street picture; can you see yourself
node debugging/dbg_look_set.mjs           # has the pinned look (debugging/look/) moved?
node debugging/dbg_hand.mjs               # a drawn weapon, its aim lines, a shot, photographed
```

The browser gates and `dbg_feel.mjs` / `dbg_look.mjs` render on the CPU by default.
`SM_GPU=1` in front of one draws on a real GPU under WSL (`tools/browser.mjs`;
`SM_GPU_NAME` picks the adapter, default 3090) and refuses any other. Run one at a
time. Two checkouts must not run the same gate at once: the second page is served by the
first one's server, and nothing says so. `UI_PORT`, `SMOKE_PORT`, `MOBILE_PORT` and
`GALLERY_PORT` move a gate. `FRAMES=60 SM_GPU=1 node debugging/dbg_feel.mjs` also times real frames.

## Known state

The renderer is a **2D top-down canvas**, not the three.js 2.5D diorama the
design specifies (S12). That is a deliberate staging decision: the renderer is
non-authoritative and every model module is renderer-agnostic, so the swap is
contained — and a loop you can feel now is worth more than a prettier one
later. No art assets yet; everything is drawn as coloured primitives.
