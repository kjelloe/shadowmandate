# Shadow Mandate — Design of Record

**Subtitle:** *Run the mission. Don't get burned.*
**Status:** Design of record — supersedes `starter_design_document.md` where they conflict
**Art lineage:** Painted Low-Poly Hybrid (shared with Fireline Command)
**Relationship:** Sibling game — forked engine, same renderer approach, same art pipeline. Different genre, different feel.

---

## The Pitch

A drop-in / drop-out covert-ops game set in a persistent city-region. Every player is a lead agent working for a Firm.

You drop in from a dropship, establish a Field HQ, run contracts outward from it, and when you are done, you call an evac and extract cleanly — or you don't.

The world is always live. Other Firms are always operating — AI-run at first, human-run later. The longer you stay and the deeper you go, the more likely you are to cross paths with someone who does not want witnesses.

Being seen is the real danger. Nobody dies in this world — but agents get downed, captured, interrogated, and traded, and a burned operation costs you everything you hadn't yet banked.

> **Run the mission. Don't get burned.**

---

## Core Design Pillars

| Pillar | What it means |
|---|---|
| **Drop in, drop out** | No lobby. No waiting. The world runs. You join it and leave it on your own terms. |
| **Field HQ as anchor** | Your HQ is your base, your bank, your extraction zone. It exists only while you're deployed. |
| **Mission radius expands** | First contracts are safe and close. Each completed tier unlocks further, riskier ones — and the unlocks persist in this world. |
| **Detection is the threat** | Stealth-first: alarms, heat, and authority response are the antagonists. Combat downs, never kills. |
| **Firm identity** | You work for a faction with a name, a color, a doctrine (V3). Your HQ flies their flag. |
| **Evac is a mechanic** | Leaving is not a menu option. You call evac, you hold the HQ for 30 seconds, you extract. |
| **Living world** | The world instance persists for days or weeks. Rival Firms operate whether you're deployed or not. |

---

## Foundational Decisions (rulings)

These seven rulings resolve the open forks in the starter document and in `batch-a-refinement.md`. They are the contract for everything below.

| # | Ruling |
|---:|---|
| **D1** | **Hybrid control.** The player directly controls one lead agent (tap-to-move, contextual actions). From V2, the player can recruit AI **support agents** who follow visible stances — the batch-a "operator" layer arrives as a later stratum on top of direct control, not instead of it. |
| **D2** | **Fork Fireline Command.** Copy `engine/`, `shared/`, `server/`, `client/`, `test/`, `tools/` scaffolding from `~/GIT/firepower` into this repo; strip war-specific systems; diverge freely. No shared package between the games. |
| **D3** | **Long-lived worlds.** A seeded world instance runs on the server for days/weeks. Players drop in and out across many sessions. Per-Firm progression (reputation, unlocked mission tiers, banked resources) persists per world via a world ledger. Worlds rotate on a season cadence (Q1). |
| **D4** | **V1 is solo vs AI rivals** on the real server architecture (session seam from day one). Human multiplayer is V2. |
| **D5** | **Title: Shadow Mandate.** Repo `multisyndicate` is the codename. |
| **D6** | **Stealth-first, disable-only combat.** No entity is ever deleted by violence. Agents are downed → crawl → rescued or captured. NPC "assassination" missions are replaced by **Snatch** missions (capture and extract the target). Family-friendly, Roblox-compatible. |
| **D7** | **HQ extracts with you.** Evac winches the whole HQ aboard, exactly as the drop-out sequence describes. Offline players have zero footprint and nothing raidable. What persists between sessions is the **world ledger**: reputation, tier unlocks, and banked (extracted) resources, keyed per Firm per world. |

### Second decision batch (2026-08-03, from the Shadow Mandate design update — answers Q15–Q21)

| # | Ruling |
|---:|---|
| **D8** | **Title: Shadow Mandate** (supersedes the D5 title). Terminology contract below. "Syndicate" never appears in player-facing UI, docs, filenames, or code identifiers; repo codename `multisyndicate` is the only exception. |
| **D9** | **Exteriors only, with building entry as overlay.** No interior simulation. An agent at a building entrance can "go inside": the client opens an overlay — dialogue with options (quests/informants) or a shop menu with a static vendor portrait. The world sim sees only "agent inside building" (hidden from view, position parked at the entrance). |
| **D10** | **Identity: no accounts at start.** Browser-stored seat token + human-typeable recovery code binds a player to their Firm ledger. Later (V2): optional email OTP confirmation to secure/recover a ledger. |
| **D11** | **Session pacing:** one contract sortie should fit in 15–20 minutes; a normal deployment is 40–60 minutes. **The deployment half was RETIRED 2026-08-30 (D69d)** — the batteries showed more, shorter deployments and that is correct for a drop-in/drop-out game; the figure predates the drop-in loop existing. **The sortie half stands and is met** (D70b: era-3 measures 13.9–27.8 min human-adjusted, overlapping 15–20, owner-accepted). |
| **D12** | **Fog resets each drop.** No explored-map persistence in the ledger. Physical world changes persist: buildings may be damaged/changed by rival Firms or world events between your deployments — the world you re-enter is recognisably altered. |
| **D13** | **AI rivals are live actors in V1**: they run their own contracts, and HQ raids on the player can happen. |
| **D14** | **Hosting:** an official public sample world runs on the existing VM. Self-hosted servers choose **public listing** (master index heartbeat) or **invite-only** (no heartbeat, join by code only). |

### Third decision batch (2026-08-03, Q1–Q14 answers)

| # | Ruling |
|---:|---|
| **D15** | **Seasons are fixed 4 weeks** on the official sample world; self-hosted servers can configure their own cadence. |
| **D16** | **AI rivals act only while the world is live.** The dormancy transition covers heat decay and contract refresh only — no simulated rival progress while everyone is away. |
| **D17** | **Capture exit — player's choice of both routes:** bail (a percentage of banked resources, scaling with tier) releases the agent; or re-drop (new callsign, flat reputation hit) — the captured agent stays in the world as a rescue contract. |
| **D18** | **Contract economy:** the world pool holds **5 contracts per player slot** (a 16-slot world pools 80). Each present player is **shown 5**, and concurrent players receive **disjoint offers** — every player always has real options that aren't contested by the neighbour's board. |
| **D19** | **Tier pacing.** Originally "median 3–4 deployments to reach tier 3". **REVISED BY D71**: that unit assumed the 40–60 min, 2–3 contract deployment D69d retired. A deployment yields **1.19 completions** WORLD-WIDE — but that average includes every Firm, and D11's "2-3 contracts per deployment" is per Firm. The Firm that actually reaches tier 3 does **2.5** (5 completions across a measured 2.0 deployments), which is **inside D11's original intent**; the 1.19 is dragged down by deployments that complete nothing. **And the 6.0 it was failing against was a broken measurement** — `deploysToTier3` counted every Firm's deployments, not the reaching Firm's; corrected it reads **3.0, inside the original band**. **The criterion is TIME to tier 3** (`ticksToTier3`); the deployment count is kept as a diagnostic. **The band is UNSET pending Q54** — the ambition (tier 3 is a mid-term goal, not a grind) is unchanged; only the ruler is. |
| **D20** | **Heat visibility:** fuzzy 3-step indicator by default (calm / tense / lockdown); the exact 0–5 level is intel, revealed by informants or surveillance rewards. |
| **D21** | **Cache raids reach anywhere** while you're deployed — but the perimeter alarm gives a countdown generous enough to abort a mission and race home. The race home is the story. |
| **D22** | **The standoff choice UI (Engage / Withdraw / Negotiate) ships in V1** against AI rivals; the AI answers by deterministic policy. V2 swaps the counterpart for a human. |
| **D23** | **Tone: mild noir.** Bribery is named as such; no drugs/gambling imagery. A **separate Roblox content path** (reworded vice, softened framing) is planned for if/when the V3 Roblox gate opens. |
| **D24** | **Free.** Cosmetics-only monetization door kept open per ideas.md doctrine; nothing built now. |
| **D25** | **Shared batch lane with firepower:** same agent-mail queue and PC worker; jobs are repo-tagged, results carry per-repo labels. |
| **D26** | **V1 ships at 64×64** — but engine, mapgen, and renderer must remain **128×128-capable**, with both sizes exercised in tests, so scaling up is a config change, not a project. |

### Fourth decision batch (2026-08-04, Q22–Q29 answers)

| # | Ruling |
|---:|---|
| **D27** | **Authority patrols arrest** (disable-only, same capture path as rivals): downed agents always; burned agents they reach while district heat ≥3. |
| **D28** | **Evac activation is always allowed** — even with rivals inside the perimeter. The hold is the fight. |
| **D29** | **Board rules:** max **2** simultaneously active contracts per agent; the board shows **one greyed next-tier teaser row** with its reward visible. |
| **D30** | **Vendor purchases are bank-only.** The at-risk cache cannot be spent — you must extract before you can shop. |
| **D31** | **Disconnect grace: 120 seconds.** Agent holds position; AI Firms do not *initiate* a raid on that player's HQ during grace (a running raid continues). After grace, the agent is idle until reconnect — the world never pauses. |
| **D32** | **Identity token + recovery code are per-server** (one code covers all your Firms/worlds on that server). |
| **D33** | **Season end:** bank and tier unlocks reset with the world; **recognition carries as a lifetime honor score**. V3 requirement registered: players must be able to **build their Firm/faction over time** across seasons — the V3 meta layer designs this. |
| **D34** | **V1 AI Firms use motorbikes only; full vehicle use (agents and AI, incl. armored car) arrives in V2.** |

### Fifth decision batch (2026-08-04, Q30–Q35 — raised while building M1–M4)

| # | Ruling |
|---:|---|
| **D35** | **Both halves of the offer fix.** The board fills from the Firm's radius phase first and falls back to tier-appropriate work anywhere, nearest first (the D18 promise outranks the geometry) — **and** drop-in seeds extra Contract Sites near a new HQ so there is genuinely enough close work to make phase 1 mean something. Neither alone was sufficient: the fallback alone quietly erodes the expanding-radius fantasy, and near-HQ seeding alone can still be starved by a bad seed. |
| **D36** | **Site density stays 16–24 per map.** |
| **D37** | **Auto drop-zone selection is priority-ordered:** (a) the district with the most tier-appropriate contracts, then (b) at least N cells clear of the map edge, then (c) maximally far from patrol routes. A corner is technically safe and miserable to play. |
| **D38** | **Buildings do not launder a burn — except a Cover Shop.** Entering a building while BURNED is allowed but does not clear it; patrols converge on the entrance and wait. A **Cover Shop** is a paid exception: for a fee the agent changes appearance, clears the burn, and leaves by a different exit — the GTA2 re-spray, for people. Paid from the bank (D30), so it is a reason to extract and bank rather than a free panic button. |
| **D39** | **Recognition rewards craft, not payout.** It accrues from contract tier, plus a bonus for finishing unseen, minus burns taken during the contract — the lifetime honor score reflects how well you work, not how many hours you log. |
| **D40** | **Capture starts a grace window (2–3 minutes) rather than failing contracts instantly.** A rescue or a paid bail inside the window restores the contract; after it, the contract fails. This makes rescuing a captured colleague mid-contract genuinely valuable, and matters most in V2 squads. |

### Sixth decision batch (2026-08-05, Q36)

| # | Ruling |
|---:|---|
| **D41** | **Sortie length comes from CONTENT, not from slower walking** (Q36, option c with a little of a). The M6 battery measured an AI sortie at 0.4 min against D11's 15–20; a first tuning pass reached 2.5 min and only closed a fifth of the gap by making travel slower. Slower is not the same as tenser. So: keep a modest travel slowdown, and spend the remaining minutes on **decisions** — multi-stage contracts, objectives that must be approached when a patrol is elsewhere, and legs that cannot be done in one pass. D11's targets stand; how they are reached is content. The pacing columns exist so every further pass is measured, and the owner playtests for feel. |

### Seventh decision batch (2026-08-05, Q37)

| # | Ruling |
|---:|---|
| **D42** | **Extraction and acquisition are not mispriced — they are under-opposed. Stop tuning their rewards.** The battery reported extraction 1.43x over-chosen after an effort-pricing pass, and the instinct was to keep cutting its payout. That is the wrong lever: these two types get *harder as the world progresses*, because the opposition that will make them dangerous is not built yet. Once a contested extraction can go wrong — a rival Firm arriving on the same contact, a facility that notices you — the take falls on its own, and a reward cut made now would have to be undone. **Contract attractiveness is balanced by OPPOSITION, not by price.** Prices are already priced by effort (S06) and that part stands. |
| **D43** | **D19 "no dominant type" is judged on the preference ratio** (accepted share over offered share), not raw completion share. Raw share cannot answer the question: short contracts finish more often per unit time whatever anyone prefers, and tier gating means a tier-1 Firm sees only 3 of the 5 types, so uniform choice is already 33.3% against a 35% ceiling. The ceiling itself is deferred until opposition exists, per D42 — a mix measured against absent difficulty is not a verdict. |
| **D46** | **Art ships as CODE: fork the sibling's procedural pipeline** (Q41a, option a). Models are built at runtime from `client/assets/metadata/style_tokens.json` rather than loaded from files. Deterministic, diffable in review, no binary blobs, no artist in the loop, and — the reason it beats authored models *for this project* — testable headlessly, because three.js builds geometry perfectly well in node with no DOM. `test/art_pipeline.test.js` enforces manifest completeness, triangle budgets (a MOBILE constraint, since 7b put the client on a phone), and that the renderer carries no colours of its own. **The manifest is the seam**: swapping a procedural stand-in for a painted model later is a manifest edit, never a renderer edit. |
| **D47** | **Portraits are procedural and composed from feature layers** (Q41b, option a) — head, hair, brow, eyes/glasses, moustache, collar, drawn from seeded parameters and the same style tokens. The owner's comic-relief requirement ("same agent, big moustache, or completely different glasses, big pink instead of agent lean black") is **combinatorial, not illustrative**: a fixed set of images cannot express "same person, different glasses", and a D38 disguise is then simply a *diff on the layers*. This also makes the Cover Shop legible — you can see what you paid for. |
| **D45** | **Challenge is always in the game world — never a modal panel** (Q38, option a). A mini-game that opens a separate screen fights drop-in/drop-out at the root: the world runs at 10Hz with other players in it, so a modal puzzle either freezes one player while the world moves around them, or pauses nothing and gets them captured while they look at a widget. Every challenge is therefore **diegetic** — solved with the agent in the world, in space and time: time the sensor sweep, cut the power at the junction, route around the door that just sealed, break line of sight from the camera. One input model, survives another player walking in, needs no new presentation layer, and remains legible to a spectator. This applies to all future difficulty content, not only S16. |
| **D44** | **Opposition is a system, not a difficulty number.** Two families, specced in S16: (a) **live opposition** — rival Firm teams that turn up and contest the same objective; (b) **site security** — alarms, sensor lines and lockdowns that make a facility a place you solve rather than a cell you stand on. Both must obey the existing engine doctrine: disable-only (D6), deterministic, and legible before they are lethal. |

### Eighth decision batch (2026-08-06, Q39–Q41c)

| # | Ruling |
|---:|---|
| **D48** | **The V1 look is the 7a gallery look** (Q41c). Pinned as shipped: the marks, body palette, Firm identity, tile palette and lighting currently in `style_tokens.json`. Not "final art" — it is the *approved* art for V1, and because the whole look is now a token file, a later revision is an edit rather than a project. S15's `❑ final tile/figure look` is closed; splash styling remains open. |
| **D49** | **Defend is BOTH a contract type and an event** (Q39, options a **and** b). The two are not alternatives — they are the chosen and the unchosen halves of the same fiction. **(a)** Defend joins the board as a sixth contract type in M8, after 8g, because it needs rivals who actually arrive; it is the only contract where being seen is not automatically failure, and it is naturally co-operative for a second player who drops in mid-session. **(b)** Rival raids also happen to your Field HQ *unprompted*, so the threat exists whether or not you took the job. The event teaches the mechanic and makes the world feel unsafe; the contract lets you sell that competence deliberately. Shipping only (b) would mean you can never choose it; only (a) would mean an HQ is only ever attacked by appointment. |
| **D50** | **Full upgrade tree, bounded by the season and disclosed on the way in** (Q40, option d, qualified). The parity objection to (d) is real and is answered by two things rather than by weakening the tree. **(1) Upgrades are season-scoped**: they join `resetsWithWorld` beside bank and tier (D33), so a veteran's advantage expires with the world instead of compounding forever. Recognition still carries as lifetime honour (D39) — craft persists, power does not. **(2) A world's state is disclosed before you join**: a joining player sees how many days into the season the world is, and the lowest and highest tier among the Firms competing in it. A newcomer meeting stronger agents is only unfair if it was unforeseeable; a server list that says "day 24 of 28, tiers 2–4" turns it into an informed choice. **Multiple hosted worlds across different servers are explicit** in the design, so choosing a fresh one is always available. |

### Ninth decision batch (2026-08-06, Q42 custody)

| # | Ruling |
|---:|---|
| **D51** | **An operative left in custody is ABANDONED, and recovering them is a job.** This is D17's unimplemented other half, and it resolves a real dead end: a Firm whose agent was captured could neither work nor leave, because the agent cannot act and the evac beacon cancels when the lead is held — 3 of 8 battery seeds ended with a Firm sitting in a permanent dead loop. So: **the Firm may fold and extract, leaving the operative in the Holding Site.** They are not lost — on a later deployment a **recovery contract** is offered to go and get them back. Two consequences that matter. (a) Capture stops being a death sentence for a Firm and becomes a *debt*: you leave, you redeploy, and the person you left is now a job with your name on it. (b) `leadAgent` must never select a held operative, or the Firm redeploys onto its own prisoner and churns — that was measured at 18 extractions in a single world-day before the rule was written down. Bail (D40) remains the fast, expensive way out; recovery is the slow, cheap one. |

### Tenth decision batch (2026-08-07, Q43 + Q42a)

| # | Ruling |
|---:|---|
| **D52** | **Pacing is judged on OVERLAP now, and on measured humans later** (Q43, a then c). Criterion 10 applied a 2–4x human deliberation factor and demanded the result sit *inside* the target band — arithmetically impossible, because the factor spans a ratio of 2.0 while the bands span 1.33x and 1.5x. No AI number could ever land inside either, and three measurement rounds were spent chasing it. **(a) now:** the criterion passes when the projected human range OVERLAPS the band, which puts the admissible AI window at 3.75–10 min per sortie and 10–30 min per deployment. **(c) later:** instrument real playtests and drop the factor entirely — a measured human number needs no multiplier, and the 2–4x guess is the only reason this was ever ambiguous. |
| **D53** | **Pay-per-effort is levelled across contract types, by RAISING only** (Q42a). Work-priced types ranged from 0.053 to 0.116 reward per work-tick: surveillance asked for 3600 stationary ticks and paid a third of acquisition's rate per minute, while being the most-offered type — taken because it was there, not because it was worth it. All work-priced types are brought to a common rate; nothing is cut, so D42's protection of extraction and acquisition is untouched. **`cacheEvacTarget` moves in the same edit**: rewards and progression are one system (S06), and levelling without it made one contract exceed the evac target so a Firm banked once and left — deployments collapsed to 0.7 min and surveillance took 60% of accepts. |

### Twelfth decision batch (2026-08-22, playtest 4)

| # | Ruling |
|---:|---|
| **D54** | **The city is seen through a FIXED 45°/45° dimetric camera** (playtest 4: "the city does not look like a city — change the perspective"). Azimuth 45° so every building shows two facades and a roof — the classic isometric read of the genre original — pitch 45°, default zoom 26 cells. The compass stays fixed: no player rotation, same doctrine as ever (a player who can spin the world loses their sense of where the patrol was). Pitch 40° was tried and rejected by screenshot — it buried the streets, which are the tap-to-move surface. Two engineering consequences are recorded in S15: the camera clamp must protect the followed TARGET rather than the frame, and the key light must sit on the camera's side of the world. |
| **D55** | **Block character is a VISUAL massing pass, not a citygen change.** Contiguous mass cells group into blocks and carve into hashed parcels client-side (`blockMassing`), each parcel drawing one architectural template. Streets, routes, gameplay, fixtures and battery baselines are untouched — a citygen change would invalidate all of them and reopen the M8 balance readings. Generating maps FROM authored block templates stays open as a possible later slice, to be decided after M8 settles. The honesty rule holds: the drawn footprint is exactly the block tiles, and height implies nothing the simulation does not model. |
| **D56** | **The Field HQ auto-establishes in the nearest free safehouse at drop-in** (playtest 4: "the player needs to establish an HQ in the building they are dropped into, visible on the player map"). The drop request becomes a neighbourhood pointer; `hqLandingFor` — engine-side, the single home of the rule, shared by player and AI paths — lands the HQ at the nearest safehouse not claimed by another HQ and not inside a rival's clear radius. Rivals follow the same rule; two HQs can never share a safehouse; the tent survives only as the no-safehouse fallback, guarded by the old proximity refusal. The lead agent lands on the door, so home has an inside from tick one. Spawned Q44: the safehouse is also the informant building. |

### Thirteenth decision batch (2026-08-22, playtest 5)

| # | Ruling |
|---:|---|
| **D57** | **The session economy actually works now** (playtest 5: "player has no starting cash, so cannot do any actions"). Three stacked defects, all ruled and fixed together: a fresh identity banks `hq.startingBank` (200) and a season rotation resets TO it, not to zero; purchases and bail genuinely debit the ledger — the reducer only ever CHECKS `command.bank` (pure, D30 bank-only) and until this batch **no server code ever subtracted the money**, so every buy since M4 was silently free; and the bank is VISIBLE — a HUD pill beside the cache, with unaffordable rows greyed, because a player who cannot see their balance reads every refusal as a broken game. Legacy ledgers are floored to the starting bank exactly once (version-2 stamp), since no pre-fix entry can be below the floor for having spent. **Leaving a building is the overlay's own Leave button**: the dialogue's leave row duplicated it (and the panel close only HID the overlay while the agent stayed inside — a market was a building you could never leave); the row and the `option.exit` mechanism are gone, and a quiet informant offers an EMPTY list. |
| **D58** | **Proper streets are a VISUAL treatment of the existing grid** (playtest 5). Street tiles draw as 2-lane with centre dashes, transit tiles as 4-lane avenues with a double centre line and lane dashes; intersections stay unpainted; kerbside lamps split lit / dead / blinking (two opposite phases). Widening streets in citygen was declined for the same reason as D55: it would invalidate fixtures, batteries and the M8 balance readings for a look goal the paint achieves. Same honesty contract as all set dressing: paint is flat, lamps stand off cell centres, nothing implies an obstacle the simulation does not model. |
| **D59** | **Special-purpose buildings DRESS the existing gameplay anchors** (playtest 5). The Holding Site is the prison — perimeter walls, wire, corner watchtowers, barred gate, the state band over the gate. The six site types carry typed markers (cache / vault / lab / relay / transit hub / warehouse, mirroring the engine's SITE_* order with a guard test) so a mission target is recognisable at a glance, while contract state still recolours the tint slot. New engine building kinds and pure landmarks with no gameplay anchor (fire station et al) are deferred — scenery that looks clickable but is not would be an ambush. |

### Fourteenth decision batch (2026-08-23, playtest 7)

| # | Ruling |
|---:|---|
| **D60** | **World scale: figures render at 1/8 of a cell** (playtest 7: "the road and buildings have to be much bigger scale, 8 or 12 times"). The ENGINE GRID IS UNTOUCHED — cells, movement, detection and pathing are exactly what they were; this is render scale, applied by manifest class from `tokens.scale` at build time (per-entry override for the dropship, a vehicle). Consequences held together: the sidewalk widened to 0.2 cells so the agent walks it alongside three others of his size — four 8x-scaled figures abreast, guard-tested against the sidewalk constant the renderer actually builds with; clutter re-proportioned to human scale (a drum is chest-high); beams dropped to waist height; a figure's ring follows the figure while cell-anchored rings (HQ, pins, re-spray) stay cell-sized; the default camera moved to STREET LEVEL (~10 cells across, zoom 4–70) because at this scale that is where the game is played, with overview one zoom-out or the minimap away. |

### Fifteenth decision batch (2026-08-23, playtest 8)

| # | Ruling |
|---:|---|
| **D61** | **The world doubles again: figures at 1/16 of a cell** (playtest 8: "let's try 16x, so we have room to add more agents later"). Engine untouched, as with D60 — one token. Default camera 6 cells across (zoom 3–70); every HUD ring now breathes with the zoom (a cell-sized emblem at street zoom read as a stadium); clutter, lamps and beams re-proportioned to the new human scale; the dropship approach shrank from 26 cells to 8 so the drop-in flight happens ON SCREEN. **The four walking positions**: on a road the agent renders at left sidewalk / left lane / right lane / right sidewalk — whichever lies NEAREST the straight line to the destination (the owner's rule) — slewed smoothly so kerb-hops and crossings are visible movement. Render-only and always inside the agent's simulated cell: gameplay stays cell-granular, so the honesty rule holds at the granularity the engine actually plays at. Agent only for now; rivals and patrols are a queued slice. Also under this batch: the landing rule keeps doors outside active CAMERA range (a camera six cells from the door noticed a spawn at tick 80 — patrol clearance alone was not clearance), and a refused informant purchase answers IN the dialogue, in character, instead of a technical toast. |

### Sixteenth decision batch (2026-08-23, playtest 10 answers)

| # | Ruling |
|---:|---|
| **D62** | **The playtest-10 omnibus.** (a) **Q44 closed — merged**: the safehouse's informant IS the handler; no separate handler actions exist, so separating the buildings would buy nothing. Revisit only if handler-specific dialogue is ever designed. (b) **Day-night commissioned**: spec drafts live in S03 (derived clock, watcher-side night sight factor — the NN% still needs a ruling) and S09 ("stay until nightfall" free at safehouses; **cubby holes at cost 10**, parked-agent mechanic, world time never skips). (c) **Walking, final form**: en route the operative keeps the SENSIBLE side — the right hand of travel, swapping through turns like a pedestrian — and the tapped kerb takes over within two cells of the destination, so arrival is still exactly where the player pointed. (d) **The wordmark** stands over the title diorama (yields on very short viewports — DROP IN never falls below the fold for a title's sake). (e) **The drop picker stops estimating**: the server sends one pick per district plus its landing, computed by the engine's own `hqLandingFor`, and the client deploys with the server's pick — the shown emblem is a promise. (f) **plan-version2 is M9–M14**; M8 keeps its name as the opposition milestone; slice ids 8a–8l untouched. (g) Patrol density batteries at 3 and 4 per district commissioned (n=24 x 60k local; the verdict is a battery reading, not a feel report). |

### Seventeenth decision batch (2026-08-23, playtest 12)

| # | Ruling |
|---:|---|
| **D63** | **Three rulings in one playtest.** (a) **Night sneak: 30%** — at night, watchers (patrols, cameras) see 30% shorter; the agent's own sight is untouched. The day-night build (S03/S09 drafts) is unblocked. (b) **World scale, final ratios**: the 1/16 figures were a few pixels; the ruled read is figures 8x taller on screen with roads 4x wider — decomposed as figures at **1/8 of a cell** (2x relative) plus a much closer camera (default 3.5 cells across, minimum 1.5, where the full 8x lands); street furniture re-proportioned to match. (c) **MISSION AREAS — the revision of D45.** Waiting out a work timer is not gameplay. Extraction and surveillance gain a playable INSIDE: "Begin" at the site enters a guarded 3D area — sneak, bloodless takedowns (D6 holds), terminals that kill alarms — running on the SAME world tick as everything else, with other players entering the same area to help or sabotage. D45's modal-minigame objection dies because the area is a PLACE in the shared world, not a paused screen; the multi-team Firm-HQ assault is the long goal. Spec S17; extraction and surveillance areas build together, shared-capable by construction. Plus the city-life directive: patrols 4/district now; civilians (mind their business, flee trouble) and hover cars specced as engine-side ambient life. |
| **D64** | **Mission-area shape (2026-08-24).** Compound scale ~24x16 with courtyards; **burned inside = play on** under escalating lockdown (D44's worsening-situation doctrine, indoors); **PvP takedowns inside = yes** — a rival can put you down and leave you for the guards, that IS sabotage. Ambient city-life numbers delegated (built per S17 proposals: civilians 8/district engine-side, hover cars client theatre). *(Recorded in the index at the time; this row was missed — added in the 2026-08-27 sweep.)* |
| **D65** | **2026-08-27, four rulings in one directive.** (a) **Era discipline enforced in metal** (Q47-A): version `sm-era-1`; pre-bump sweeps mechanically void; the version is hashed in both twins — the documented contract said so since M0 and the bytes never existed. (b) **The AI is a customer** (4A): credentials bought from the HQ cache with player commands (payBail's funding split extended to dialogue/shop, isAi-scoped so D30 still binds players); the scorer nets the badge price; entry to mission areas defers to nightfall when at most `waitForNightTicks` away. (c) **The cyberpunk grade** (ref `debugging/cyperpunk-example.png`): street-level splash (perspective camera, parallax haze skylines, edge neon) and district round two as facade neon + industrial pipes — palettes/densities in tokens, like every other look judgement. (d) **Waiting polish**: a locked-down safehouse still shelters (only the informant's wares go quiet), and the wait shows an engine-computed nightfall countdown. Avenue density noted for later (7B). |
| **D66** | **Playtest 13 (2026-08-28), eight findings.** (a) **The camera moves**: right-drag pans (stored as an OFFSET from whatever is followed, so the view still travels with the operative) and rotation in FOUR quarter-turns off 45 degrees — the standing "no player rotation" rule is relaxed, because a fixed compass makes the two rear facades permanently unknowable and a stealth game must not hide the board. (b) **The client draws on rAF**, not per snapshot: the reported "jerky, lag skip" was ten hard jumps a second. Movers ease and SNAP past 4 cells; every per-frame slew is dt-based, because easing speed must not be a property of the player's monitor. (c) **Figures 41% taller, 79% leaner** (1.03->1.455; ratio 1.78->3.18) for the trench silhouette — the splayed ARMS, not the coat, were what read stocky. (d) **Cover shops are standing landmarks** in world and radar, not a burned-only ping; **alerted patrols scale and pulse** rather than only changing hue. (e) **A captured Firm is told its options** — bail and the D51 fold both existed for months and were never on screen. (f) **Mission areas gain four floor plans** derived from site type, and the compound camera follows at street zoom, which IS the ruled 8x (the old whole-compound fit put 28 cells across a 3.5-cell frame). (g) **Districts gain smoke and parks.** (h) **Two typographic voices**: display face for chrome, plain monospace ink for anything read to decide. |
| **D67** | **2026-08-28/29, three owner rulings.** (a) **Q50 — the picker stops lying**: safehouses 1 -> **8 per district** and `hqLandingFor` is confined to the district of the requested cell. 62% of drops used to land somewhere the player had not chosen; it is 0% now, exact rather than statistical (no distance bound got below ~4%, because a border drop legitimately has a nearer safehouse across the line). At the old density, 51% of drops with four rivals deployed got NO building at all. Worldgen change: **era `sm-era-2`**, fixtures re-pinned, era-1 baselines void at zero cost because those batteries had not run. A third change follows: an unclear door is now the LAST resort, behind the tent on certified-clear ground — playtest 5 ruled out being burned before you have control. (b) **Q48 — the mid-sortie redrop** (`CMD_REDROP`): `bail.redropReputationHit` finally reads to something. Folding EXTRACTS and banks the cache; redropping keeps you earning with the cache at risk and costs standing. The AI got it in the same slice. (c) **Q49 — patrol sight at CALM heat**: owner playtesting, nothing changed. |
| **D68** | **City Info (2026-08-28/30, Q51).** One tabbed panel on the splash and in the field: board, log, kit, firm, sortie, history, city, places, districts, firms, legend. **Rival intel is EARNED OR BOUGHT ONLY** — the roster is lawful (a Firm operating in a city is not a secret, and the informant has always sold HQ locations), but a position crosses the wire only when seen or bought, gated at the VIEW because a client cannot un-leak a field it was given. **The human/AI split is never disclosed** and `isAi` is not sent at all. **Standing is "yours, not theirs"** — a position and a count, no rival reputation. The BOARD folds in as the default tab, its click-safety preserved by showing/hiding panes rather than rebuilding them. The LEGEND is derived from `tokens.marks`, so a new mark cannot go undocumented. Only HISTORY needed persisted state (`sorties`, `bankedTotal`, `completedByKind`, normalised on read so no file migrates). **KIT was not asked for and mattered most**: `credentialTier` was not in the view at all, so a badge bought from the vendor was invisible while the 8f rule gated the work behind it. |
| **D69** | **The era-2 battery verdicts (2026-08-30, Q52).** Four rulings, and the first two are the same lesson twice: **a number nobody computed reads exactly like a number badly chosen.** (a) **Courier's reward 69 -> 110, COMPLETING D53 rather than revisiting it.** D53 levelled pay-per-effort at a common **0.115 per WORK-tick** — and courier has ZERO work ticks, so the pass computed nothing for it and its 69 stood as a pre-effort-pricing leftover. Meanwhile the AI scorer charges `1 + distance + workCells` where distance is Manhattan HQ->site **plus the second leg**, and courier is one of only three two-site types (median total 62-63 cells against 29-31 for one-leg work). So courier paid the longest journey in the game for the smallest purse and ranked **dead last on every board the AI ever saw** — which the battery reported as a 0.17x preference, i.e. as a balance problem. 110 is DERIVED, not chosen: the ~34-cell second leg above the one-leg baseline every type walks, at 28 ticks/cell, at D53's own rate. It lands courier mid-pack (score ~440, beside extraction's 429), never top. **Nothing was cut, so D42 stands untouched.** (b) **Partial tier progress now survives extraction** (`completedThisTier` persisted). `tierUnlocked` was kept and progress toward it was discarded, so a Firm four contracts into a five-contract tier lost all four **by going home** — in a drop-in/drop-out game, a penalty on the core loop. **No battery could ever have seen it**: a world-day runs continuously and never extracts, so the tier-3 figure printed at the time was OPTIMISTIC for players. (That figure, 6 deploys, was ALSO wrong for an unrelated reason — D71 found it counted every Firm's deployments; the real per-Firm number is 3.0, in band.) It is the one field here that legitimately goes DOWN (a tier crossing resets it), so it assigns where its neighbours max. (c) **`unlockCompletions` is NOT changed.** The leak may be the cause; changing the gate in the same era would make the next verdict unreadable. Re-measure first. (d) **D11's 40-60 minute sortie target is RETIRED.** The batteries show more, shorter sorties and that is correct for a drop-in/drop-out game — the figure predates the drop-in loop. No future battery is to be read against it. |
| **D70** | **The era-3 reading and four follow-through rulings (2026-08-30).** (a) **Tier progress is now VISIBLE.** `completedThisTier` persists (D69b), which made it a durable thing the player owns — and it was in no view at all, so a kept asset looked exactly like a lost one. The FIRM tab reads "N of M contracts toward tier T". **Both numbers cross the wire**: the client must never recompute M from `unlockCompletions`, because that is the contract machine's gate and a second reader of a rule is how 8f ended up known to the contracts and not to the AI. Three honest states — a fraction, "top tier reached" (M is 0 there, and "0 of 0" is a lie rather than a number), and unknown before a view exists. (b) **The sortie band stands as measured.** Era-3 gives 13.9-27.8 min human-adjusted against D11's 15-20; the owner accepted that range. It OVERLAPS rather than sits inside, and that is the ruling, not a deferral. (c) **Acceptance criterion 10 is SPLIT** into 10a (sortie length, D11 — PASS) and 10b (3-4 deploys to tier 3, D19 — FAIL at 6.0). Two rulings had been bundled into one criterion, so each was dragging the other into a permanent PARTIAL. (d) **Q53 deferred deliberately**: acquisition and sabotage walk the same unpriced second leg courier did (~+107 each at D53's rate), and pricing them now would make them the top two contracts on an untested rate. They are exactly the types D42 says get harder as a season progresses, and difficulty changes what they are worth — pricing them before the opposition retune means pricing them twice. **THE ERA-3 VERDICT ITSELF**: courier 0.17x -> **0.59x**, and the spread collapsed — era 2 flagged three types over-chosen (surveillance 1.62x, sabotage 2.35x, defend 2.03x) and era 3 flags **none**. Tier-3 pace is unchanged at 6.0 — later found (D71) to be an inflated metric counting every Firm; the real per-Firm figure is 3.0. The *unchanged* part was still the expected result, and the important subtlety: the world-day harness uses **no ledger**, and `extractHq` never cleared `completedThisTier`, so the battery was ALWAYS modelling the no-leak world. D69(b) did not move the measurement — **it moved reality up to meet it**, and the figure is now a trustworthy player one where before it was optimistic (though the VALUE printed at the time, 6.0, was separately wrong — see D71). Reach rate 56% -> 64%. The gate (`unlockCompletions`) is now decidable on honest data. |
| **D71** | **Four rulings closing the era-3 read (2026-08-30).** (a) **D19's UNIT is revised, not its ambition.** "Median 3-4 deployments to tier 3" was written when a deployment meant 40-60 minutes and 2-3 contracts — **the same assumption D69d retired for D11**, and retiring one while grading against the other measures in a unit whose meaning changed. **And the number it was failing against was never real.** `deploysToTier3` read `m.deployments` — EVERY Firm's deployments — at the moment the FIRST Firm reached tier 3, so with 3 AI Firms it reported roughly 3x the per-Firm quantity D19 asks about. Corrected to count only the reaching Firm, the same worlds read **3.0: INSIDE the 3-4 band**. Every tier-3 verdict this project has printed was that inflated figure (5.0 at M8, 6.0 on eras 2 and 3, all graded HIGH). **D19 was never failing, `unlockCompletions` never needed changing, and the "progression is slow" reading from Q52 onward was an instrument defect.** The count is retained as a diagnostic; **TIME is the criterion now**, and `ticksToTier3` was added to the world-day instrument to measure it — the tick was already tracked to compute `deploysToTier3` and simply never emitted. **No band is set here**: the owner sets it once measured (Q54), because printing a target nobody ruled is exactly how a retired one keeps manufacturing verdicts. `unlockCompletions` remains untouched. (b) **The dawn wait is a playtest question, left open.** An 18-min day phase against a 24.8-min short-end deployment means a dawn drop waits most of a sortie for dark. Whether that is tension or dead time is a judgement no battery makes; flagged in `data/season.json` so it cannot be forgotten. (c) **Acquisition's 0.34x is NOT READABLE as a preference** and must not be tuned against. It is three suppressors compounding: tier-3 gated (only 64% of Firms ever arrive), 2.6% of the board, and **27% of its pool declined outright** for want of an affordable credential (8f). Extraction loses 33% the same way and absorbs it only because it is abundant. Q53's deferral stands. (d) **D69(b) is accepted as proven by argument.** No world-day battery crosses a ledger, so none can confirm it; the reasoning and the round-trip unit test stand in place of a measurement, recorded in S14 rather than left implicit. |
| **D72** | **The corrected tier-3 measurement (2026-08-30, `0005-pacing`, n=300, era 3).** The first battery to measure what D19 actually asks about, and it inverts a belief this project held for months. **Deployments to tier 3: 2.0**, against a band of 3–4 — **LOW, not HIGH**. Progression was never slow; it is, if anything, faster than the band intended. The old 6.0 and the new 2.0 come from **byte-identical worlds**: 0004 and 0005 differ in **zero cells across 46 shared columns and 300 rows**, and the same 193 Firms reach tier 3 in both. The ratio 6.0/2.0 is exactly **3.0 — the AI Firm count**, which is the defect's signature. That is also a free determinism confirmation across two commits. **Time to tier 3: 47.0 min AI, 94–188 min human-adjusted, 64% of Firms arriving.** **A second scope error, mine, inside D71 itself**: D71(a) argued from "a deployment yields 1.19 completions against D11's 2–3 intent" — but 1.19 is a WORLD-WIDE average over all Firms while D11's intent is per Firm. The Firm that reaches tier 3 does **2.5 completions per deployment** (5 completions across 2.0 deployments), which is **inside D11's original intent**. The 1.19 is depressed by deployments that complete nothing. Corrected in D19's row. **The category error was committed twice — once in the instrument, once in the ruling that diagnosed the instrument.** **No verdict is drawn from the 2.0.** "LOW against 3–4" is a reading in precisely the unit D71(a) revised away from, because "deployment" changed meaning when drop-in/drop-out made them short and frequent. The time figure is the criterion and **still has no band** — that is Q54. `unlockCompletions` remains untouched, now for the strongest reason yet: nothing measured says it is wrong. |
| **D73** | **Four rulings, and the diagnosis they produced (2026-08-31).** (a) **Diagnose before acting** on the 36% of worlds that never reach tier 3 — and it found a real engine defect. Those worlds are not slow, they are **locked down**, and the event census names the cause without ambiguity: **`beamTripped` 1687 against 0** between spiral and healthy worlds, with `alarmEscalated` 8.0x, `contractCompleted` 0.26x and `tierUnlocked` 0.11x alongside it. **CORRECTED BY D74: that was a CORRELATION, not the cause.** Fixing the beam cut `beamTripped` to 36 and changed **nothing else** — `raiseAlarm` is idempotent while an alarm is already live, so the repeat trips never drove the escalation. The real drivers are `sustained` escalation (144 vs 18) and `burned` raises (97 vs 25); beam-reason alarms are **8 vs 0**. A beam is **LEVEL-triggered** — it fires for an agent *standing in* it, once per beam per tick — while the design it implements is a **crossing**, as its own comment says. An agent that stops becomes a permanent siren: **614 consecutive ticks** measured on one beam. Stopping is the game working (D41's patrol window makes waiting the decision; WD-1 waits for dark), and nothing ever asserted what a beam does to a stationary agent. **The doctrine's own "every mechanism must have a usable gap" was asserted for a CROSSING and never for a wait** — a mechanism verified against its intended use can still be pathological in a state the verification never modelled. Deliberately **NOT fixed**: the remedy is a design choice → **Q55**. Two earlier hypotheses (credential gating, then civilians tripping beams) were both wrong and discarded on evidence, which is why the census was taken whole rather than as a hand-picked list. Probe: `debugging/dbg_heat_spiral.mjs`. (b) **Q54's band stays unset** until the 36% resolves: time-to-tier-3 is measured only among Firms that arrive, so fixing the spiral moves both who arrives and how long they take, and any band set now is fitted to a distribution about to change. (c) **The deploy is HELD** for the same reason. A third of cities becoming unwinnable is what a first player meets and does not return from; the runbook, unit, port and index entry are ready and keep. (d) **Every battery column declares its scope** (`world` / `firm` / `district` / `config`), guard-enforced, after three wrong readings in one day from world-scope numbers whose names read as per-Firm. `heatLockdownTicks` is renamed **`districtLockdownTicks`** — it accumulates per district, so its ceiling is ticks x districts and it was nearly read as a fraction of the run. This does not prevent a scope error; it prevents an UNDECLARED one, which is the version nobody can catch by reading the CSV. |
| **D74** | **The beam is edge-triggered now — and it did NOT fix the 36% (2026-08-31, Q55, era `sm-era-4`).** Owner ruled edge-trigger. Shipped: a beam fires when an agent ENTERS it and not again until they leave. `beam.inside` records who was tripping it last tick, meaning **inside AND LIVE** rather than merely inside — an agent who waits out the dark window and is still standing there when the beam returns is still tripped, or "wait for the gap" degenerates into "stand in the gap forever". Both directions are asserted and mutation-tested. Measured: **`beamTripped` 1687 → 36**, a 47x cut in wire and client noise. **AND IT CHANGED NOTHING ELSE. The D73 diagnosis was wrong about causation.** Every outcome on the same seeds is byte-identical: `alarmEscalated` still 144, completions still 0/2/1/3, the spiral untouched. **`raiseAlarm` is idempotent while an alarm is already live** and `setStage` only emits on a stage CHANGE, so 1687 trips and 36 trips produce the same alarm state. I read the most dramatic column in an event census as the cause; it was a symptom of an agent parked in a beam, and the parking is downstream of something else. **Where the spiral actually comes from**, by alarm REASON: `sustained` escalation **144 vs 18**, `burned` raises **97 vs 25**, `camera` 3 vs 1, `beam` **8 vs 0**. Burns are only 1.25x more common in spiral worlds but produce 3.9x the alarms, and `alarmEased` runs 119 vs 15 — so alarms oscillate up and down rather than clearing. The working hypothesis is a burned agent LINGERING near a site (D41 makes waiting for the patrol window the correct play) holding an alarm in sustained escalation. **Not investigated further and not fixed.** **The change is kept because it is correct on its own terms** — the code's own comment always said "crossed", and 1687 events where 36 suffice is client and wire noise — **not because it solved anything**. Era bumped: new hashed state in both twins, deep-copied in `copyState` and `mirrorState`, because a spread would share the array by reference (the S17 trap). |
| **D75** | **The street-feel rulings (2026-12-25, Q56–Q79).** Twenty-four questions from `specs/09` and `specs/10`, ruled in one sitting. **Look:** the pinned look may change — fix the black-wall defect, revise storeys, light and palette, re-pin from new screenshots, and add a pixel/dither pass as a SETTING (Q56, revises D48). Pitch stays 45 (Q57, D54 stands; 35 measured worse). Walls may stand back up to 0.2 cell on ground nobody can walk, dressed as frontage (Q67, revises D55). Two lanes on streets, four on avenues (Q70, revises the playtest-6 four). Doors and overhead scenery nobody can use are allowed if clearly not for the player (Q71, bounds D59). Sound made in code with a mute, and cosmetic rain with no effect on play, off on phones (Q74). **Street plan:** one era — every second street wider, half the junctions three-way, no straight over 20 cells, an avenue on both axes — AFTER the street-pace battery has been read, never in the same era (Q58/Q69, revises D55/D58). **Street life:** patrols and civilians slow to human pace in one era with its own battery, civilians first; the drawn-weapon reaction in the next (Q62). The crowd is COMPUTED when calm (a function of seed and tick, known to engine and client alike) and stored and sent only when disturbed (Q68, keeps the honesty rule of D64/S17). Civilians may be recruited by leverage, cap 8 per Firm, and never fight (Q61, revises D64). **Squad:** D1 revised — select and order any of your agents directly, stances cover the rest, four bodies per Firm shared by its humans (Q59). One performance bar, Pace, first, as implants; more only if players use it unprompted (Q60, D23 stands). **Weapons, all under D6:** street PvP is a WORLD SETTING, free attacks on the official world with landing protection, D31 grace and heat for every loud act (Q63). The standoff opens only while both are holstered; drawing counts as ENGAGE and a shot ends it (Q72, D22 stands). A hit pushes 0.1 cell and takes 0.3 s of control, then 1 s immune (Q73). Busy time after an item is shared per agent (Q76). Rescue and capture take 30 and 25 ticks standing still, broken by moving or a hit (Q77). Sight and shots cross water and a line must be clear BOTH ways, in one era together (Q75/Q78). Withdrawal uses the true axis now and is walked in WH-1 (Q79). **Meta:** the three inert upgrades work now, full tree in V2 (Q64); territory influence shown in V2 with no income (Q65). **Order:** look work and connecting existing commands go now; engine balance waits for the 36% (Q66). |
| **D76** | **Weapons in the hand, six follow-ups (2026-12-25, Q81–Q86, era `sm-era-6`).** A withdrawing agent takes new orders; only his protection from a new standoff lasts `noPursueTicks` (Q81). The suppressor used on your standoff rival fails loudly, burns you and counts as ENGAGE (Q82, pins the S04 line left open). An AI Firm never draws first; drawn on, the engaging temperament shoots back while above the hurt band and the others walk on — running home waits for WH-2 (Q83). No standoffs inside a compound: takedown is the verb there (Q84, closes S17 AR-c). **ENGAGE will DRAW rather than deal a flat 55** — the shots decide — in WH-3, because it changes what AI Firms do to each other (Q85). **Landing protection and the street-PvP world setting (Q63) ship as their own small slice BEFORE any fire button reaches the official world**; charge and refill, shot noise and aiming by target id go to WH-3 (Q86). Until that slice lands the engine and the socket accept a shot from any seat at any other. |
| **D77** | **The guard and the hand, ten follow-ups (2026-12-25, Q80, Q87–Q95, era `sm-era-7`).** Landing protection FOLLOWS THE AGENT, not the HQ (Q87), and any hostile act of his own Firm ends it (Q88); it does not cover the standoff until ENGAGE is reworked in WH-3 (Q90). **Pulling the plug does not end a fight: a Firm in a fight within the last 10 seconds gets no D31 grace** (Q89 — built in WH-1c, era `sm-era-8`: a fight between Firms in the last 100 ticks means no grace for that disconnect). The street setting and protection treat AI Firms exactly like people, because any other rule would disclose who is human (Q91, D68). Patrols get a FACING and a shorter reach behind them, in the street-pace era so one battery covers both (Q80). Client: the suppressor gets a button shown when a rival is adjacent (Q92); the camera eases out while a weapon is drawn (Q93); the first press while protected only warns (Q94); lamps stay 1.4 cells apart, settling the plan's two contradicting densities (Q95). |
| **D78** | **Disconnects, seats and the drawn view, seven follow-ups (2026-12-25, Q96–Q102, era `sm-era-8`).** A Firm that disconnects in a fight gets no grace for that disconnect, ever — none starts once it goes quiet (Q96). A fight starts with the first shot, suppressor use or ENGAGE, not with a drawn weapon (Q97); a rival on his feet inside your HQ perimeter IS a fight (Q98). **The public routes and the briefing publish a coarse population band (empty / a few / busy / full), not the number of connected people**, so that one person leaving rarely shows (Q99, D68 over D50 — built 2026-12-25, S11). The older of two tabs shows "playing in another tab" with a take-over button and does not reconnect by itself; the server then closes it (Q100 — built 2026-12-25, S11, S12). The suppressor button is hidden during a standoff (Q101). With a weapon drawn the picture shows at least 4.5 cells across and 2.9 high — 5.2 across on 16:9 — which supersedes the "about 4.5" of Q93 (Q102). |
| **D79** | **Whose Firm it is, and how many one address may open (2026-12-25, Q103–Q105).** **A Firm that has dropped in this season is kept for its player until the season ends**; one that never dropped in may be given to a newcomer (Q103 — to build; until then an absent player's Firm, bank and tier can pass to a stranger). The cost is accepted: a world fills for its season once enough people have played, and "full" is said earlier. A world may still say at once that it sleeps when the last person leaves: the deploy guard needs it, and every agent on the street is then an AI's (Q104). **Before the public deploy the server limits identities per address and hands out a RANDOM free Firm**, so that neither connecting until refused nor the Firm number counts the free places; several players behind one address share the limit (Q105 — to build). |
| **D80** | **Seven rulings from the audit of 2026-12-25 (Q106–Q112).** **Every Firm, AI and person alike, gets a random seat and a listed name at season start, drawn from a server secret and not from the world seed**, so that neither number nor name tells a person from an AI (Q106, enforcing D68; one name is added to the list of 15). **Recognition and career follow the person, not the Firm** (Q112, with D33). New recovery codes have SIX words; old ones go on working (Q111). These three are slice SV-1, before the public deploy. **A shot at a pact partner goes, ends the pact at once and costs standing** (start 8); it is built with the ENGAGE rework (Q107, WH-3a). **The world state is saved every minute and at shutdown and loaded at start when the era matches; the season day is carried on its own** — before the public deploy (Q108, SV-2). The three upgrades get effects, in an era of their own: soft-soled boots MOVE noise 2 → 1, cargo harness no slowdown when carrying, sensor jammer II cameras at 80% of their reach — starting values, unmeasured (Q109, carrying out Q64; UP-1). The 36% gets ONE slice (HS-1: a baseline on the current era, then an A/B of the open hypothesis); if it stays unexplained, street pace goes ahead against that baseline and the deploy is decided again with the numbers in hand (Q110, amending the wait in D73/Q66). |
| **D81** | **Nine rulings after SV-1, PL-0b and SV-2 (2026-12-26, Q113–Q121, era `sm-era-10`).** The "protected" mark on a rival shows ONLY for landings; a shield from a disconnect is never marked, though a shot at him is still refused (Q113, D68). AI Firms pause a random 1–10 minutes between sorties (Q114), and **AI Firms go home when the city falls asleep, so that a sleeping city ages by the calendar** (Q120): both in one era that lands BEFORE the HS-1 baseline battery. Giving up a job releases it cleanly — a contested job is not frozen for the rival, a recovery is not handed on, goods do not stay in hand — and **a contested job has separate progress per Firm, first to finish wins** (Q115, Q118; same era). Capture needs one cell (built in era 9); its 25 ticks come with the upgrades slice (Q116). The sideways-phone layout is done with the interface tidy-up CF-8 (Q117). After a server restart everybody in the city is shielded for the grace period, AI Firms too, and reconnecting does not end it (Q119). Browser tokens are stored hashed with the code key (Q121, no era). |
| **D82** | **Four engine faults are repaired before the baseline, and three sleep rules stand (2026-12-26, Q122–Q125, era `sm-era-11`).** In ONE small era before the HS-1 pacing baseline is queued: raids roll their dice and choose their target fairly (one was ordered at every check, always on the lowest-numbered Firm); a compound's goods come back, so later operatives are not left standing there; extraction after a rescue takes both operatives; a Defend contract can be attacked (Q122). A local reading put the share of worlds that never reach tier 3 at 27.0% on era 11 and at 21–23% with either of the first two repaired alone — readings, not baselines. The goods of a job given up fall and are gone; loot on the ground waits for WH-3 (Q123). A season that ends while the city sleeps is closed for whoever looks first, and the next starts on day 0 then (Q124). On sleep an AI operative lying in the street goes into custody, alarms and patrols calm down, and an AI Firm banks nothing (Q125). |
| **D83** | **The look is approved, and the order of the rescue-loop work (2026-12-26, Q126–Q134, era `sm-era-12`).** **The look of the graphics pass (`37d643b`: smooth camera, living street, weather, textured districts, jointed figures) is APPROVED as the one to keep, with the strong day wall colours toned down** in a small follow-up; the reference set in `debugging/look/` is re-pinned after that and is then the first approved set (Q126). Compounds keep fixed lamps: no beam that suggests a detection the engine does not do (Q127). Parked cars are scenery; cover is asked again with WH-3 (Q128). A raid draws target and raider with the same chance for everyone (Q129). A compound's goods are back when the job is on offer again (Q130). Extraction takes every operative home; both must be at the HQ only once a player can steer two (Q131). **The baseline on era 12 comes first (task `0006-pacing`), then A/Bs of the rescue-loop repairs with several runs each — one run of 300 is one draw — then ONE era** (Q132), which also requires the goods for a job with one load per job (Q133) and repairs the looter fault at a tent (Q134). Who is hit in a shared cell is settled by aiming by target id in WH-3a; the other list-order choices stay (Q134). |
| **D84** | **More signage; sound and the interface tidy-up go ahead while the baseline runs (2026-12-27, Q135).** A signage slice brings strong colour in a commercial street at night towards the plan's 1–1.5% (it measured 0.57–0.64%): neon along ledges, signs on both street sides of a corner house, roof signs seen from every view — with glyphs still readable and no decorative colour near a mark colour. The approved look set (D83) is re-pinned after it. Sound (CF-5) and the interface tidy-up (CF-8, with the sideways-phone layout of Q117) are built in parallel meanwhile: both are client-only and change no outcome, so the era-12 baseline is not disturbed. |
| **D85** | **Sound, zoom and the colour limit (2026-12-27, Q136–Q142).** Sound is ON for a first visit, starting with the first click or key (Q136). The generated music is a switch, off by default, until the owner has heard it (Q137). Other people's steps are heard to 1.6 cells — only people in the view are ever heard (Q138). Zoom runs from 1.5 to 70 cells in steps (Q139); the usual zoom is 3.5 cells, 5 on low wide screens (Q140). A standoff closes City Info (Q141). **The plan's limit on strong colour is read as the AVERAGE of a district's pictures; a single view is capped at about 3%** (Q142) — the loudest commercial corners are trimmed and the look set re-pinned. |
| **D86** | **Six rulings from the audit of 2026-12-27 (Q143–Q148).** **A Firm kept for an absent player is released after 7 days away, and only when no other Firm is free**; he gets another if he returns, and his career follows him (Q143, amending D79 — before the deploy). The informant sells the nearest rival the buyer does not know and refuses without charge when all are known (Q144), and a burn from his own loud shot costs Recognition like any other (Q146): both in the rescue-loop era RL-1. **The game is playable with the keyboard alone**: arrow keys move a mark, Enter sends him there, Tab goes between targets with a weapon drawn (Q145, CF-9). The beacon that rivals see is built with WH-2; vehicles and the destroyed HQ wait for V2 and are marked so (Q147). Reference pictures made by others are not tracked in the repository (Q148). |
| **D87** | **Five rulings after SV-3 and CF-9 (2026-12-27, Q149–Q153).** What a player is told before landing comes from the city's plan only; **the door he picks is where he lands only if nobody is near it, otherwise the next clear door in that district, and he is not told why** — telling him would reveal what was there (Q149, D68; D37's "far from patrols" applies at the landing). Bank and tier of a Firm released after 7 days stay with the Firm (Q150, with D80 and D86). People pay bail from the bank only; the engine change goes into RL-1 (Q151). A rival HQ bought from the informant stands on the radar with a direction in FIRMS (Q152). Orders given while the connection is gone are dropped and the player is told "Not sent"; nothing is replayed on reconnect (Q153). |
| **D88** | **Two rulings on the deploy (2026-12-28, Q154–Q155).** A rollback restores the ledger and the world save together, from the copy made before the deploy, and so discards what was played on the version that failed its check — at most `CHECK_SECONDS` (Q154). The daily copies are fetched by another machine, which keeps 28 days; the recovery-code key is in no copy and is kept once in a password manager (Q155 — the owner sets both up before the public deploy). |
| **D89** | **A distance on the page is a walking time at the present stance** ("45 s walk"), never cells and not metres: no rule gives a cell a real size, and the time is what a player decides by. It changes with his stance (2026-12-28, Q156). |
| **D90** | **The 36% is closed, and what follows era 13 (2026-12-28, Q157–Q159, era `sm-era-13`).** 2.8% of worlds never reach tier 3 (17.8% on era 12; local runs, S14) and that is ACCEPTABLE: the deploy, CE-1 and CE-3 no longer wait for it (closes Q110, D73). The battery `0006-pacing` is withdrawn in favour of the local runs. **The burned AI operative as built is accepted**, further than D83 put it: he waits unseen away from sites and locked-down districts, goes through with a job he has been burned on more than once, and in a lockdown hands it back after more than 3 burns; both numbers are starting values. Full hands take no second load; another job at the same compound gets its goods once the first is delivered (Q157, built, amends D83 on Q130). In the next era: **a charge is planted only while he is at the site** (Q158), and **rescues stand beside the five jobs on the board, not among them** (Q159). |
| **D91** | **Era 14 accepted, with what it added (2026-12-28, Q160–Q162, era `sm-era-14`).** **Every hostile act against a pact partner ends the pact and costs standing** — shot, suppressor and takedown as built; taking him prisoner and looting his tent follow in the next era (Q160, widening D80 on Q107). AI Firms act with their hands too: the fighting temperament takes a downed rival prisoner within 2 cells, every AI Firm helps up its own within 10, and pays bail from the cache unless a patrol stands within 8 cells of its door or the district is at heat 3 — starting values. AI Firms buy upgrades only after CE-1 has its baseline, and then by the rules people have (Q161). **Upgrades somebody has paid for are kept with his bank in the ledger for the season**, so that an era bump does not take them: before the public deploy, no era (Q162). |
| **D92** | **Four rulings from the audit of 2026-12-29 (Q163–Q166), all for FX-1, era `sm-era-15`.** **An operative who lies in the street is taken into custody by the Authority after two minutes, or at once if he gives himself up**; until then a friend can help him and a rival can take him, and custody then goes on as always (Q163). A contested Defend post is over without pay after three unbroken minutes in which neither side leaves, for people and AI alike (Q164). Protection, on landing and after a restart, covers a man on the ground: nobody takes him prisoner during it (Q165). The evac beacon pauses while its man is indoors: he holds the ground outside (Q166). |
| **D93** | **Six rulings after FX-1, CF-11 and OP-1b (2026-12-29, Q167–Q172, era `sm-era-15`).** AI Firms give themselves up too, at varying moments and not always, because otherwise doing it would show who is a person (Q167, D68). A rival who stands at a post that ends in deadlock is told so, by its place and never by its job (Q168). A rival who steps in and out can stretch a hold; that stays as D92 has it until somebody does it (Q169). **On a public server the game listens on one address of its own machine** (`LISTEN`, Q170); unset, every address reaches it, for play at home. The way home is no "extraction" any more, which is a job: SORTIE COMPLETE, BROUGHT HOME, and LAND I BYEN in Norwegian (Q171). A new player's first job may lead past patrols; the playtest and CE-1 decide whether that changes (Q172). |
| **D94** | **Rulings after CE-1 and CF-12 (2026-12-29, Q175–Q177, era `sm-era-16`).** A patrol that is stunned is out: it does not walk, see, arrest or answer a call. A patrol that is called goes there by the streets and walks back to its round. A stunned patrol does not count as one that is near when a charge is planted (Q175; with the next engine era). Whoever is in custody is told beside PAY BAIL when a patrol is at his door; he may pay all the same, and the engine holds nobody back (Q176; the page, before the deploy). The button after a sortie says CONTINUE / FORTSETT, because it leads to the first page and not into the city (Q177). The pace (Q173) and the four rounds of a district (Q174) stay open until the playtest. |
| **D95** | **Two rulings after the fourth audit (2026-12-29, Q181–Q183).** The disruptor gets its limit now and not with push and cover: three charges, all back in 120 seconds, in the same era in which a stunned patrol stops counting as near when a charge is planted (Q181, Q183, on Q175 and D94; 60 seconds, as first ruled, would have kept one patrol out for ever and two of them half the time). **AI Firms use the disruptor too**, now and then and by the rules people have, because otherwise a patrol that lies stunned says that a person is near (Q182, D68, as Q167 did for giving oneself up); in an era of its own reading. |
| **D96** | **Four rulings before the playtest (2026-12-30, Q180, Q184–Q186).** Whoever is looted is not told by whom, and the server does not send the name either (Q180; with the next slice of the engine; after the playtest the name may be shown when his HQ saw the looter). The sleeves of passers-by take the colour of their coat (Q184). Once strangers play, an era comes at most once a week and is said on the splash the day before; a fault that can be exploited does not wait (Q185). The first public city is not 4711 but one in which a new player gets home, chosen by measurement and walked by the owner once; 4711 stays the city of the gates (Q186). |
| **D97** | **The neon upgrade goes ahead (2026-12-30, Q187–Q190, `specs/11`).** About half as strong as the designer's painting: strong colour of signs and of light are counted apart, signs average at most 2.5% in a commercial district and 5% in one view, light and its reflections average at most 5% (Q187; replaces the limits of D84 and D85 for the night, which hold until NV-4 is in). The ground is damp every night, puddles in rain, dry by day (Q188). The day stays an overcast day, so that the hour is seen at once (Q189). Signs carry our own glyphs, and the large ones the names of the game's own Firms; no other words (Q190). Marks stay the clearest things in the picture, held by a test. **The look of D83 is replaced**: the owner saw the second state of the light and the first of signs and moments on 2026-12-30, before and after, and approved the direction; the look is pinned when light and signs are put together and every gate is green. |
| **D98** | **Three rulings after eras 18 and 19 (2026-12-30, Q191–Q193).** The alarm at a tent does not send the intruder's Firm to its owner; a rival whom his HQ sees, and a partner who breaks a pact, are named as before (Q191, on D96). One landing in four of an AI Firm begins with a look into the nearest market, because otherwise whoever goes there first is a person (Q192, D68); with the next era that touches the AI. AI Firms use the disruptor at the rate built, one decision in eight, until the playtest, and then about as often as people do (Q193, D95). |
| **D99** | **Drawn detail of people and houses (2026-12-30, Q194, Q195, `specs/12`).** The relief on roofs and walls is approved from its pictures, with the calmer roofs of shops, homes, offices and research; it replaces the look of D97 together with the figures, and is pinned when both are in and every gate is green. An upright phone starts at 2.5 cells instead of 3.5 (Q194, amends D85 on Q140); zoom goes as far out as before. **Yards may hold things higher than the knee**, tanks, pipes and frames in groups, because the engine gives cover exactly there; everywhere else what stands about stays low, as S15 has it (Q195). |
| **D100** | **Two rulings after the fifth audit (2026-12-30, Q196, Q197).** **A Firm has at most four men in the city**, in custody or free, because 16 Firms times four are the 64 places there are: when a fifth would be needed, the one longest in custody is let go and leaves the city, without cost, and his rescue job goes with him. So nobody ever lands without an operative (Q196). **A building shakes off attention**: whoever goes in is out of sight, and the count towards a burn begins anew when he is seen again (Q197, amends S03). |
| **D101** | **Interiors that are places (2026-12-30, Q210–Q215, `specs/13`).** The insides of compounds become places by site and district; the look of the trial (club, restaurant, office, warehouse) is approved from its pictures and may be built (Q214). **Guests who react** (Q210): places that would be open have guests, engine people who notice an intruder and flee or raise the alarm; a rule and an era of their own, after the furniture and the plans. Until then every place is closed and holds guards only: nobody is painted in who does not react (D59). The board names the place (Q211). Places get floor plans of their own after the furniture, office, club and restaurant first, with an era and S14's reading (Q212). Safehouse, market and cover shop show their room behind the pane, as a picture without walking (Q213). The more detailed informant, market and cover shop go in; the recess stays plain (Q215). |
| **D102** | **An AI Firm does not stand still for good (2026-12-31, Q216, with `sm-era-20`).** It leaves a seller who has fallen silent; it flies home when nothing on its board is for it, whatever the reason; and it gives up a sabotage job after about 15 minutes at a site where the patrols leave no gap (`patience.waitTicks`, a starting value; the rounds themselves are Q174, for the playtest). A person may wait as long as they like. |
| **D103** | **Cities that differ (2026-12-31, Q217–Q226, `specs/14`).** The ground is laid anew before the public deploy and after the owner's playtest (Q217, moves CE-3 forward), in one era: street plan, places instead of single cells, one large line, a character for each city; the parts can be switched off one by one (Q218, against "one cause per battery" for this one era). Every city gets one large line by which it is known: river, harbour, closed quarter, green belt, boulevard, and the rail cutting once there are fences (Q219). Built ground 40 to 58% by city, no open fields (Q220). A district kind has three colour sets of one family, one to a city (Q221). Fences and estates follow in an era of their own: a fence stops walking, not sight and not shots (Q222). Stalls of a night market are cover to the engine and to the eye (Q223, widens D99). Upper floors may stand out up to 0.1 cell, never over a door of the engine (Q224). A station at transit sites only, shut, where the train stops (Q225). Each city has a glyph and a name from our own list; the name stands on the splash, on signs only the glyph (Q226, within D97). |
| **D104** | **Guests who react (2027-01-01, Q227–Q230, on D101; built as IN-8, an era of its own).** Four to eight guests in places that would be open: restaurant, club, shop, bank, clinic, metro; none in works, stores, archives, laboratories and power (Q227). Hours go by the kind of place and the clock of the world: shop, bank and clinic by day, club by night, restaurant from the afternoon into the night, metro always with few at night; the board says OPEN or CLOSED, so the hour is part of the plan (Q228). A guest notices a drawn weapon, a man put down or hands at work on the objective, within 4 cells and in sight, and nothing else; he runs for the door, and if he gets out the alarm goes up one stage. He never fights and cannot be hurt (D6); a stunner stops him for a while (Q229). With two guests or more within 2 cells and no weapon drawn, guards need twice as long to notice a man who walks or sneaks; AI Firms have the same cover and read it by the same rule (Q230). |
| **D105** | **Floor plans and light (2027-01-01, Q231–Q233, and the trial LT-1).** The floor plans of office, club and restaurant are approved with the difficulty they bring: watching one of them succeeds in 63 to 65% of AI jobs where it was 73 to 80%, which is the level of the other fourteen places (Q231). The shared office plan, which other places still use, gets rounds **inside** it, with a reading of its own (Q232); in the same era shop, bank, metro and server hall get plans of their own (Q233). **Light:** roofs in tones by sheet; fewer street lamps with dark between them; one large sign for several small ones in a commercial district, only on a wall high enough for it, so that some districts have none; by day less colour in the walls and more in the roofs, the walls keeping more than in the trial. Darker compounds are to be finished first (a lamp to be seen where the warm light is, more cold strips, people as clear as today) and are shown again before they are built in. |
| **D106** | **The second floor plans (2027-01-01, Q234, Q235, era `sm-era-22`).** 9 of 2400 worlds never reach tier 3 (0.4%; none on era 21, 5 with the shared office's rounds alone): ACCEPTED, below what D90 accepted. The four plans and the rounds are pushed together. The shared office plan stays the easiest to run through (36% burned, 60 to 80% in the other ten): left as it is, the places that share it may get plans of their own later. |
| **D107** | **The guests as built, and places that stay (2027-01-01, Q236–Q240, era `sm-era-23`).** The guests of D104 are approved as they are. The stunner may be drawn in a compound only while guests are there, works on nobody else there, and a stunned guest runs on after 30 s (Q236). Among guests it takes a guard twice as long from noticing a man to burning him; guests who run or stand stunned are no cover (Q237). Guests stop only where the objective is out of their sight, though they may walk past it (Q238). The board says OPEN or CLOSED without times; the restaurant is open from mid-day to mid-night, the metro has four guests at night (Q239). **A site that comes up later never changes what an older one is** (Q240): a slice of its own with an era of its own (IN-6c). |
| **D108** | **What the sixth audit found (2027-01-02, Q241–Q247).** The repairs of `sm-era-25` are approved: no street patrol takes a man out of a compound and no capture leaves him in one; guests stay for a minute after the last man has left and come again while a place is open; they notice an operative put down; whoever only watches a place leaves its goods (Q241). The page repairs inside (arrow, hours, runner, shot) and the sound of the seventeen places are approved (Q242, Q243). **Guests hide him only with a clear line between them** (Q244), and **the nine rules of the street that forget that a man is in a compound are mended** (Q245): one slice, GI-2, with an era of its own. A closed club and a closed clinic look closed, as built (Q246); so will a closed bank, shown before it is pushed (Q247). |

---

## Terminology Contract (D8)

Use these terms consistently in design docs, UI copy, and code identifiers:

| Term | Meaning | Player-facing? |
|---|---|---|
| **Shadow Mandate** | Game title / project title | Yes |
| **Firm** | A player employer / operational faction | Yes |
| **Agent** | Player-controlled character | Yes |
| **Field HQ** | Player/Firm base deployed after drop-in | Yes |
| **Contract** | Mission offered from the Field HQ | Yes |
| **Mandate** | The wider corporate/legal directive behind operations | Lore/UI flavor |
| **Burned** | Failed, exposed, abandoned, or compromised | Flavor/debrief |
| **Extraction** | Successful departure via dropship | Yes |

---

## The World

### Setting

A near-future city-region. Corporate towers, industrial zones, port districts, transit lines, research campuses, and rural outskirts. The Firms operate in the gaps between official authority.

### World lifecycle

- A **world** is created from a seed and runs continuously on the server: 10Hz sim while any Firm is deployed; while empty, a single deterministic dormancy transition on next drop-in covers heat decay and contract refresh only — AI rivals do not progress while everyone is away (D16).
- Worlds last a **season** — fixed 4 weeks on the official sample world, configurable on self-hosts (D15) — then archive. Season-end standings feed a meta layer (V3).
- The seed defines the city's identity, per batch-a: block/road/alley structure, transit lines, district traits (industrial, residential, commercial, government, research, port), security density and patrol routes, corporation-owned and neutral sites. A good seed produces a *recognisable* city — "the divided waterfront with three bridges", "the surveillance-heavy business grid" — not just random terrain.
- The evolving state is the story: district heat, contract history, reputation standings, temporary closures and damaged facilities. Buildings can be changed or damaged by rival Firms and world events, and those changes persist — the world you re-enter is recognisably altered (D12).
- **Fog resets each drop (D12).** Nothing you scouted last deployment is remembered for you; only the ledger (reputation, tiers, bank) persists. Re-learning the current state of the city is part of every drop-in.

### Districts

The world is divided into **Districts** (3–5 per map). Each District has:

- A set of **Contract Sites** (mission targets)
- **Neutral infrastructure** (roads, transit lines, safe houses)
- **Rival Firm presence** (HQs of currently-deployed rivals, their agents)
- **Civilian traffic** (ambient NPCs — reuse of Fireline convoy/farmhand logic)
- **Authority patrols** (NPC guards — alarm-first doctrine)
- A **heat level** (see Detection & Heat)

### Scale

| Parameter | Value |
|---|---|
| Map size | **64×64 at V1 ship**; engine/mapgen/renderer stay 128×128-capable and tested at both (D26). Fireline grid: 256 fixed-point units/cell, entities at cell centres |
| Active Firms per world | 2–6 (V1: player + 2–3 AI rivals) |
| Agents per Firm | 1 lead (V1); 1 lead + up to 3 support or human squadmates (V2) |
| Contract sites per map | 12–20 |
| Districts per map | 3–5 |
| Tick rate | 10 Hz fixed |

---

## Control Model (D1)

### The lead agent (V1)

The player IS one agent. Direct, grid-based control:

- **Tap terrain** — move cautiously (default gait, low noise).
- **Double-tap terrain** — hurry (faster, noisier, wider detection profile).
- **Tap a site/NPC/object in range** — contextual action menu (infiltrate, plant, pick up, talk, bribe…).
- **Tap own HQ** — mission board, loadout, evac beacon.
- A persistent stance selector: `Sneak / Move / Hurry` governs the noise/speed tradeoff.

Movement, pathfinding, facing, and footprint reuse the Fireline systems unchanged.

### Support agents (V2)

Recruited AI teammates commanded batch-a style — high-level intents, never micromanagement:

- Tap support agent, then destination/target: they pathfind and act autonomously.
- Each support agent shows a visible **stance**: `Conceal / Return to HQ / Defend HQ / Follow lead / Low-risk route only`.
- When the player evacs or disconnects, support agents follow regency doctrine (default: return to HQ, then extract with it). This is the Fireline `ai_regency` module wearing a trenchcoat.

---

## Detection, Heat & Stealth (D6 — the core antagonist system)

This is the game's replacement for Fireline's front line. It is new design, built on the existing alarm-radius logic.

### Agent detection states

| State | Meaning | Trigger |
|---|---|---|
| **Unseen** | Nothing knows you're there | Default in fog / out of sensor radii |
| **Noticed** | A patrol or sensor has a contact; investigating | Entering a detection radius while moving; noise events |
| **Burned** | Identified and reported; alarm raised | Lingering while Noticed; taking hostile action while observed |

- Noticed decays back to Unseen if the agent breaks contact (leaves radius, stops moving in cover terrain).
- Burned triggers a **district alarm**: patrols converge, the agent is revealed through fog to Authority (and to any rival with intel taps in that district, V2+).

### District heat

Each district has a heat level (0–5) that rises with burned events, sabotage, snatches, and standoffs, and decays slowly over real time.

| Heat | Effect |
|---:|---|
| 0–1 | Baseline patrols on fixed routes |
| 2–3 | Extra patrols, wider sensor radii, some contracts pay more (risk premium) |
| 4–5 | District lockdown: checkpoints on roads, Tier 1 contracts suspended, informants go quiet |

Heat is world state — a rival Firm burning a district affects your operations there too. Heat is the shared consequence system that makes the world feel inhabited even before humans arrive.

**Visibility (D20):** players see a fuzzy 3-step indicator by default (calm / tense / lockdown). The exact 0–5 level is intel — revealed by informants or as a surveillance-contract reward.

### Disable-only combat

- Combat is short, risky, and loud (always raises heat; usually burns you).
- Damage downs an agent: **downed → crawl → rescued by a teammate OR captured by whoever reaches them** (direct reuse of the Fireline downed/recovery loop).
- Captured player agents are held at an Authority **Holding Site** or a rival HQ (reuse of the prisons module). Getting them out is an Extraction mission.
- A captured lead agent with no squad — player's choice of both exits (D17): **bail** (a tier-scaled percentage of banked resources; agent released) or **re-drop** (new callsign, flat reputation hit; the captured agent stays in the world as a rescue contract).
- NPCs are likewise only ever subdued (Snatch) or bypassed — never killed. Authority patrol figures that are subdued wake after a timer.

---

## Drop-In: The Dropship Sequence

Unchanged from the starter document, and confirmed as designed:

1. **Firm briefing** (10s, skippable) — terminal screen: firm, callsign, target district, objective.
2. **Drop zone selection** (15s) — fog-filtered top-down district view; valid zones marked clear of rival HQs and patrols; auto-select on timeout.
3. **Dropship animation** (~5s) — low-poly dropship on a scripted path; door, rappel, HQ crate deploys. Presentation-layer only; the server just registers HQ placement.
4. **Field HQ established** — command tent, flag, perimeter markers, mission board.

On a **return visit to a world** (D3/D7): the briefing screen additionally shows your ledger (reputation, banked resources, unlocked tier) and the world's news since last visit (heat changes, rival activity headlines).

---

## Field HQ

The HQ exists only while its Firm is deployed (D7).

| Component | Function |
|---|---|
| Command Tent | Visual anchor, mission board access |
| Firm Flag | Faction identity, visible when fog-revealed |
| Perimeter Sensors | Alarm-only (V1); alert the owner through fog on rival/patrol approach |
| Safe House Slots | Up to 3 additional agents bunk here (V2) |
| Resource Cache | Holds **unbanked** mission rewards — lost if the HQ is compromised, banked only on clean evac |
| Evac Beacon | Triggers the 30-second extraction sequence |

### HQ vulnerability

- Rival agent enters perimeter → alarm to owner through fog.
- Rival agent reaches the tent → HQ compromised, cache looted.
- HQ destroyed → emergency evac rules apply.
- The risk window is **only while you're deployed** — the raider must beat you in real time, not farm your sleep.
- Raids can hit your cache **wherever you are on the map** (D21) — but the perimeter alarm's countdown is generous enough to abort a mission and race home. The race home is the story.

**The cache/bank split is the session's tension arc:** everything you earn this deployment is at risk until you extract it. Stay longer for more, or bank what you have.

---

## Missions (Contracts)

### Structure

Contracts appear at **Contract Sites**. Each has a type, a difficulty tier (1–4), a reward (resources, intel, recognition), and optionally a time window.

**Economy (D18):** the world maintains a pool of **5 contracts per player slot** (a 16-slot world pools 80). Each present player's board shows **5 offers**, and concurrent players receive **disjoint offers** — nobody's board is the neighbour's leftovers, and a returning player always finds tier-appropriate work.

**Pacing (D11):** a single contract sortie — accept, travel, execute, return — should fit in 15–20 minutes; era-3 measures 13.9–27.8 human-adjusted and the owner accepted it (D70b). A normal deployment (drop-in to extraction) **no longer targets a band** — the 40–60 minute figure was retired by D69d, because it predates the drop-in/drop-out loop and the batteries consistently showed shorter, more frequent deployments. Tier 1 contracts sit at the short end so a tight-on-time player can still run one and bank it.

### Mission radius expansion

| Phase | Distance from HQ | Contract types | Risk |
|---|---|---|---|
| **1 — Local** | 0–8 cells | Courier, Surveillance, Extraction | Low |
| **2 — District** | 8–20 cells | Sabotage, Acquisition, Intimidation | Medium |
| **3 — Deep** | 20–40 cells | Vault Raid, Lab Infiltration, Snatch | High |
| **4 — Cross-District** | 40+ cells | Firm War, Territory Seizure | Very high (V2+) |

Completing contracts in a phase unlocks the next tier. **Tier unlocks persist in the world ledger** (D3) — a returning player resumes at their earned tier; the radius is measured from wherever their current HQ stands.

### Contract types

| Type | Loop | Reward | Version |
|---|---|---|---|
| **Courier** | Carry a package A→B without being burned | Resources | V1 |
| **Surveillance** | Reach site, hold N seconds unseen, extract with intel | Resources + intel | V1 |
| **Extraction** | Rescue a contact (or captured agent) from a guarded site — POW-rescue loop | Resources + agent back | V1 |
| **Sabotage** | Reach site, plant charge, extract before it blows | Resources + district effect | V1 (M6) |
| **Acquisition** | Steal an item from a guarded vault | Resources + tech nudge | V1 (M6) |
| **Intimidation** | Hold a rival-aligned site N seconds to send a message | Rep + heat | V2 |
| **Vault Raid** | Full heist — breach, loot, extract under pressure | Large payout | V2 |
| **Lab Infiltration** | Escort a scientist out of a guarded lab | Tech nudge | V2 |
| **Snatch** (replaces Assassination, per D6) | Subdue a target NPC, carry them out, extract | Recognition + rival debuff | V2 |
| **Firm War** | Open conflict with a rival HQ while both are deployed | Territory | V2/V3 |

### Mission board UI

```
AVAILABLE CONTRACTS                      DISTRICT HEAT: ▂▂▄░░

[TIER 1] Courier — Dockside → Warehouse 7         ★☆☆☆  12 min  +80 res
[TIER 1] Surveillance — Transit Hub Alpha          ★☆☆☆  open    +40 res +intel
[TIER 2] Sabotage — Rival Relay Station 3          ★★☆☆  8 min   +120 res
[TIER 3] Vault Raid — Corporate Tower B            ★★★☆  open    +300 res

SELECT CONTRACT (ENTER) | LOADOUT (L) | BACK (ESC)
```

---

## Firms

A Firm has a **name** (curated list below), a **color scheme** (HQ, flag, vehicles, uniform), a **doctrine** (V3 passive modifier), and a **reputation** per world (grows with completions, decays with failures and burns).

### Doctrines (V3)

| Doctrine | Passive effect | Playstyle |
|---|---|---|
| **Ghost** | Faster in fog; longer perimeter sensor range | Stealth, surveillance |
| **Iron** | Higher HQ HP; sensors suppress | Defensive, vault raids |
| **Blade** | Snatch missions pay double recognition | Targeted strikes |
| **Coin** | Courier/acquisition +25% resources | Economic play |
| **Veil** | HQ hidden from rival map intel | Counter-intelligence |

### Names (curated)

- **Authoritarian/Corporate:** The Directorate*, Iron Veil, The Consensus Bureau, Apex Standard, The Mandate Group
- **Insurgent/Independent:** The Outliers*, Freehold Collective, The Current, Wayfarers Inc., The Breakers
- **Neutral/Mercenary:** Greyline Solutions, The Compact, Dusk Operators, Frontier Associates, The Arrangement

*Shared with Fireline Command lore — see The Lore Bridge.

---

## Agents

| Attribute | Detail |
|---|---|
| Movement | Grid-based, Fireline cell system, stance-modified speed/noise |
| Visibility | Fog of war; agents have a sensor radius; detection per the stealth system |
| Equipment | Loadout selected at HQ before each sortie |
| Downed state | Crawl, await rescue or capture (Fireline crew loop) |
| Capture | Held at rival HQ or Authority Holding Site; rescued via Extraction |

### Loadouts

| Slot | Options |
|---|---|
| Primary | Suppressor (stealth takedown), Disruptor (disables alarms/sensors), Sidearm (loud, downs at range) |
| Tool | Satchel charge, Sensor jammer, Medkit, Grapple line |
| Vehicle | Light transport, Armored car, Motorbike (speed), Cargo van (carry capacity) |

Vehicles are painted-low-poly Fireline chassis, smaller and faster. Dropship is NPC-only.

---

## Drop-Out: The Evac Sequence

Unchanged from the starter document and confirmed: agent must return to HQ; beacon starts a 30-second hold; the beacon is **visible to nearby rivals through fog** (intentional interception window); timer pauses if the agent leaves the perimeter; HQ destruction downgrades to emergency evac (10s, cache lost); a downed agent cancels evac.

Dropship arrives, agent boards, **HQ crate folds and is winched aboard** (D7), debrief screen shows the session summary and writes the ledger: cache → bank, recognition, reputation delta, tier progress.

### Emergency evac

HQ destroyed while afield: 60 seconds to reach any safe zone (neutral site or map edge). Cache lost to the raider; recognition preserved; minor reputation hit.

### Squad evac (V2)

All squad agents must be inside the perimeter when the dropship lands. Anyone left behind is downed in place and becomes an Extraction contract for a future drop-in. One paid return trip is available (60s + resource fee). "Don't leave anyone behind" is a real decision under pressure — this is the emotional beat of the squad game.

---

## Crossing Paths: Rival Encounters

Encounters happen at contested contract sites, HQ raids, roads, and rival territory transit. Proximity does not mean automatic combat:

| Option | Effect |
|---|---|
| **Ignore** | Continue; fog applies — you saw them, they may not have seen you |
| **Shadow** | Follow without triggering alarm; earn intel |
| **Intercept** | Block their path; forces a standoff |
| **Engage** | Disable-only combat; loud; heat |
| **Negotiate** | Propose a timed non-aggression pact (both must agree) |

### Standoff (choice UI from V1, per D22)

Two agents in the same/adjacent cells → 10-second standoff timer; both see the other's Firm and reputation; both choose Engage / Withdraw / Negotiate. Both engage → combat. One withdraws → clean exit. Both negotiate → 5-minute pact. The standoff is this game's front line — the moment of maximum tension and agency.

In V1 the player gets the full choice UI and the AI rival answers by deterministic policy; V2 swaps the counterpart for a human without changing the protocol.

---

## NPC World

Same doctrine as Fireline: NPCs add texture without stealing the show.

### Building entry (D9)

The world is exteriors-only, but interactive buildings have an entrance cell. An agent at the entrance can **enter**: their figure disappears inside (parked at the entrance, hidden from rival view), and the client opens an overlay — a **dialogue panel** with options (quest givers, informants, officials) or a **shop menu** with a static portrait (vendors). Time keeps running in the world while you're inside; the perimeter can still be watched. No interior maps, rooms, or indoor combat — interiors as simulated spaces are a separate V2+ decision (Vault Raid presentation).

| NPC | Behaviour | Effect | Version |
|---|---|---|---|
| **Authority Patrols** | Fixed routes, alarm-first | Detection pressure; the stealth antagonist | V1 |
| **Civilian Traffic** | Roads, flee from incidents | Fleeing civilians reveal movement to everyone | V1 |
| **Informant** | In a safe house (enter building, dialogue) | Reveals a rival HQ location (when one is deployed) | V1 (M5) |
| **Street Vendor** | In a market building (enter building, shop menu) | Trade banked/cache resources for equipment upgrades | V1 (M6) |
| **Neutral Trader** | Fixed cross-map route | First Firm to escort gets a resource packet | V2 |
| **Corrupt Official** | Authority building (enter, dialogue) | Bribe: patrols disabled in district for 3 min | V2 |
| **Scientist** | Lab site | Escort to HQ for a tech nudge | V2 |

---

## Art Direction

Painted Low-Poly Hybrid, shared pipeline with Fireline Command: same terrain tile system (extended with urban tiles), same building silhouettes adapted to corporate/urban context, same color token system, same procedural-sprite/asset-strip tooling.

### New art required

Dropship; Field HQ compound; agent figures (3 variants per faction); Firm vehicles (light transport, armored car, motorbike, cargo van); contract-site markers per type; urban tiles (corporate tower, alley, transit hub, market, checkpoint); Authority patrol figure.

### Firm palettes

| Type | Primary | Secondary | Accent |
|---|---|---|---|
| Corporate/Authoritarian | Slate gray | Police blue | White |
| Insurgent/Independent | Terracotta | Sun-bleached tan | Teal |
| Mercenary/Neutral | Charcoal | Warm gray | Amber |
| Ghost doctrine | Deep navy | Pale cyan | Silver |
| Blade doctrine | Dark red | Black | Gold |

### Splash

Command-boot-sequence terminal (Fireline Concept 2 adapted):

```
SHADOW MANDATE
FIELD TERMINAL v1.0

WORLD ................... [SEED NAME]   DAY 12 OF SEASON
ACTIVE FIRMS ....... 4
CONTRACTS AVAILABLE ..... 17
YOUR FIRM .......... [NAME]        REP ████████░░
FIELD STATUS ............ UNDEPLOYED

DROP IN? (ENTER)
```

---

## i18n

Key-identical `en`/`no` catalogs from day one, enforced by test (Fireline practice — a missing key in one locale is a red suite).

---

## The Lore Bridge

Shadow Mandate and Fireline Command share a world. The Directorate and The Outliers fight the open war in Fireline Command; in Shadow Mandate they operate the covert layer behind it. Shared universe, no shared server. The same map seed can appear in both games with different activity layers visible to each.

> **In Fireline Command, you hold the front.**
> **In Shadow Mandate, you work the shadows behind it.**
