# Shadow Mandate — Document Index

**Project codename:** multisyndicate
**Game title:** Shadow Mandate
**Status:** In production — design of record established 2026-07-31; M0–M6 and M8 built, M7 built
but for the deploy, the street plan (`10`) mostly built on the client's side; era `sm-era-26`, 2061 tests (updated 2027-01-02)

## Reading order

| Step | File | Purpose |
|---:|---|---|
| 1 | `01_design_of_record.md` | The complete game design with all foundational decisions resolved |
| 2 | `02_technical_foundation.md` | Stack, fork plan from Fireline Command, module disposition, determinism doctrine |
| 3 | `03_roadmap_v1.md` | V1 "The Operative" — solo vs AI rival firms |
| 4 | `04_roadmap_v2.md` | V2 "The Squad" — human multiplayer, squads, standoffs, support agents |
| 5 | `05_roadmap_v3.md` | V3 "The World" — doctrines, living world, seasons, Roblox gate |
| 6 | `06_open_questions.md` | Archive of answered design questions (Q1–Q36); the live queue is `../dev-questions.md` |
| 7 | `07_spec_map.md` | The spec structure: how design docs, plans, and system specs relate; milestone → spec matrix |
| `08_reference_mission_taxonomy.md` | Bullfrog mission corpus mapped to our contract types; the Eliminate-family collision with D6; funding/research/upgrade meta-layer | research note |
| `09_reference_squad_city_lessons.md` | Look, play and scale lessons from the 1993 reference for a squad in one shared city; gap analysis; Q56–Q66 (ruled, D75) | ruled; look and street parts replaced by `10`, squad parts wait for M9 |
| `11_neon_upgrade_plan.md` | The neon upgrade: a designer's painting of six places measured against the game, every point of the brief taken or refused with a reason, slices NV-0 to NV-7; the way it is built | ruled (D97), built |
| `12_visual_review.md` | People and city measured beside the reference: what we have, lack and leave out on purpose; slices FD-1 to FD-4 (figures) and BD-1 to BD-5 (built detail); Q194, Q195 | ruled (D99), built |
| `13_interiors_plan.md` | Interiors that are places: today's four insides reviewed, seventeen kits by site and district (office, restaurant, club, shop, metro, laboratory and others), rooms behind panes, floor plans of their own; slices IN-0 to IN-8 | **ruled (D101)**; IN-0 to IN-5 built |
| `14_city_variation.md` | Cities that differ: every town of the reference and 40 of ours cut into places and counted; what we lack (one large line, open places, a character for each city); twelve candidates ranked, eight designs; slices CV-1 to CV-5, CE-3a, CE-3b; Q217–Q226 | findings and plan, **ruled (D103)**; CV-1 to CV-4 built |
| `10_reference_city_feel_plan.md` | Change plan for the feel of the map and of walking in it: side-by-side measurements, scale, atmosphere, weapons handling under D6, slices CF-0 onward; Q67–Q74 (ruled, D75) | **ruled, partly built**: 8.4 is what was built, 12 the order of the rest and the list before a public deploy |
| 8 | `systems/S01…S17` | **System specs (implementation contracts)** — state shapes, commands, ruleset keys, behaviour tables per system. S16 (opposition) and S17 (mission areas) are built; S04, S05, S08 and S10–S15 carry the work of 2026-12-25 to 27 |
| — | `../dev-questions.md` | **Live question queue (Q22+)** — pending decisions with proposals; answers become rulings in `01`; the text stays private (gitignored) |
| — | `../plan-version1.md` (+ `.html`) | **The operational V1 plan** — features in/out, milestones M0–M7, gates, acceptance (supersedes `03` for day-to-day work) |
| — | `../plan-version2.md` (+ `.html`) | The operational V2 plan — M9–M14 (renumbered 2026-08-23: M8 is the opposition milestone built between the plans) |
| — | `../plan-implementation-order.md` | Slice-by-slice execution order for M0–M7 + gaming-PC battery runbook |
| — | `design_update_2026-08-03_shadow_mandate.md` | Verbatim user design update: title, terminology contract (record; incorporated into `01`) |
| — | `starter_design_document.md` | Original concept brief. Historical — superseded where it conflicts with `01_design_of_record.md` |

## Resolved foundational decisions (2026-07-31)

| # | Decision | Ruling |
|---:|---|---|
| D1 | Control model | **Hybrid** — direct control of one lead agent; AI support agents with stances arrive in V2 |
| D2 | Codebase | **Fork Fireline Command** (`~/GIT/firepower`) as the starting skeleton; diverge freely, no shared package |
| D3 | World persistence | **Long-lived worlds** — a seeded world instance runs days/weeks; per-player progression persists per world |
| D4 | V1 scope | **Solo vs AI rivals** on the real server architecture; humans join in V2 |
| D5 | Title (superseded by D8) | Was "Syndicate Shadows"; renamed by the 2026-08-03 design update |
| D6 | Combat doctrine | **Stealth-first, disable-only** — detection is the threat; combat downs, never kills; rescue/capture loops |
| D7 | Offline presence | **HQ extracts with you** — no footprint or raidable assets while offline; ledger progression persists per world |

## Second decision batch (2026-08-03)

| # | Decision | Ruling |
|---:|---|---|
| D8 | Title & terminology | **Shadow Mandate**; Firm/Agent/Field HQ/Contract terminology contract; "Syndicate" banned from UI, docs, code identifiers (repo codename `multisyndicate` excepted) |
| D9 | Building interiors | **Exteriors only** — building entry opens a dialogue/shop overlay (static vendor portrait); no interior simulation |
| D10 | Identity | **No accounts at start** — seat token + recovery code; email OTP confirmation later (V2) |
| D11 | Session pacing | One contract sortie 15–20 min (**stands, met** — D70b); normal deployment 40–60 min (**RETIRED by D69d**) |
| D12 | Intel persistence | **Fog resets each drop**; physical world changes (buildings altered by rivals/events) persist |
| D13 | V1 AI rivals | Active on their own contracts; HQ raids on the player can happen |
| D14 | Hosting | Official **public sample world** on the existing VM; self-hosters choose public listing or invite-only |

## Third decision batch (2026-08-03, Q1–Q14)

| # | Decision | Ruling |
|---:|---|---|
| D15 | Seasons | Fixed 4 weeks (official world); self-host configurable |
| D16 | Dormancy | AI rivals act only while the world is live; dormancy = heat decay + contract refresh only |
| D17 | Capture exit | Player chooses: bail (% of bank, tier-scaled) or re-drop (rep hit; agent becomes rescue contract) |
| D18 | Contract economy | Pool 5 per player slot; each present player shown 5; concurrent players get disjoint offers |
| D19 | Tier pacing | Was "median 3–4 deployments to tier 3"; **unit revised by D71** — that assumed the deployment D69d retired. Tier 3 costs 5 completions and a deployment yields 1.19. **Criterion is now TIME, band unset pending Q54.** AND the old number was fiction: `deploysToTier3` counted every Firm's deployments, so 6.0 was ~3x the per-Firm figure — corrected it reads **3.0, in band** |
| D20 | Heat visibility | Fuzzy 3-step default; exact 0–5 via intel |
| D21 | Cache raids | Reach anywhere while deployed; perimeter alarm countdown allows racing home |
| D22 | Standoff UI | Engage/Withdraw/Negotiate UI ships in V1 vs AI |
| D23 | Tone | Mild noir; separate Roblox content path planned for the V3 gate |
| D24 | Monetization | Free; cosmetics-only door kept open |
| D25 | Batch lane | Shared queue/worker with firepower; repo-tagged jobs |
| D26 | World size | Ship 64×64; stay 128×128-capable, tested at both |

## Fourth decision batch (2026-08-04, Q22–Q29)

| # | Decision | Ruling |
|---:|---|---|
| D27 | Patrol arrests | Downed agents always; burned agents at heat ≥3; same disable-only capture path |
| D28 | Evac under raid | Activation always allowed — the hold is the fight |
| D29 | Board rules | Max 2 active contracts; one greyed next-tier teaser row |
| D30 | Vendor economy | Bank-only purchases |
| D31 | Disconnect grace | 120 s: agent holds, AI won't initiate raids on that HQ; world never pauses |
| D32 | Token scope | Per-server (one recovery code per server) |
| D33 | Season end | Bank/tier reset; recognition = lifetime honor; V3 must add persistent Firm-building |
| D34 | Vehicles | V1 AI: motorbikes only; full vehicle use (agents + AI) in V2 |

## Fifth decision batch (2026-08-04, Q30–Q35)

| # | Decision | Ruling |
|---:|---|---|
| D35 | Offer supply | Phase-first fill WITH fallback, **and** near-HQ site seeding at drop-in |
| D36 | Site density | Stays 16–24 |
| D37 | Auto drop zone | Contract-rich district → edge margin → far from patrols, in that order |
| D38 | Burn laundering | Buildings never clear a burn; a paid **Cover Shop** does (appearance change + alternate exit) |
| D39 | Recognition | Earned from tier + unseen bonus − burns, not from payout |
| D40 | Capture | 2–3 min grace window; rescue or bail restores the contract |

## Sixth decision batch (2026-08-05, Q36)

| # | Decision | Ruling |
|---:|---|---|
| D41 | Sortie pacing | Length comes from **content** (multi-stage work, patrol timing windows), not from slower walking; modest travel slowdown retained. D11 targets stand |

## Seventh decision batch (2026-08-05, Q37–Q38)

| # | Decision | Ruling |
|---:|---|---|
| D42 | Contract attractiveness | Balance extraction and acquisition with **opposition, not price**. They are under-opposed, not mispriced; a reward cut made now has to be undone when S16 lands |
| D43 | The D19 ceiling | **Deferred until opposition exists.** A contract mix measured in a world with nothing pushing back is not a verdict about the finished game |
| D44 | Opposition | A **system, not a difficulty number**: live rival teams contesting the objective, plus site security (alarms, sensor lines, lockdowns). Disable-only (D6), deterministic, legible before lethal. Spec: `systems/S16` |
| D45 | Challenge presentation | **Always diegetic, never a modal panel.** A mini-game on its own screen fights drop-in/drop-out at the root — the world runs at 10Hz with other players in it. Applies to all future difficulty content |

## Eighth decision batch (2026-08-05, Q41a/Q41b)

| # | Decision | Ruling |
|---:|---|---|
| D46 | Art pipeline | **Art ships as CODE** — fork the sibling's procedural pipeline. Style tokens are the single source of truth, the manifest is the seam, and art is unit-testable because three.js builds geometry in node with no DOM |
| D47 | Portraits | **Procedural feature-layer stacks**, so a D38 disguise is a *diff on the layers*. The comic requirement is combinatorial, not illustrative: a fixed image set can only produce unrelated pictures, never "the same person, different glasses" |

## Ninth decision batch (2026-08-06, Q39–Q41c)

| # | Decision | Ruling |
|---:|---|---|
| D48 | The V1 look | **The 7a gallery look is pinned as shipped.** Approved art for V1, not immutable art — the whole look is a token file, so a revision is an edit |
| D49 | Defend | **Both a contract type and an event.** Rival raids happen to your HQ unprompted (the threat exists whether or not you took the job); Defend also joins the board in M8 after 8g, so you can choose it |
| D50 | Progression | **Full upgrade tree, season-scoped and disclosed.** Upgrades reset with the world beside bank and tier (D33); recognition still carries (D39). A joining player sees the world's day-of-season and the tier range of competing Firms. Multiple hosted worlds across servers are explicit |

## Tenth decision batch (2026-08-06, Q42 custody)

| # | Decision | Ruling |
|---:|---|---|
| D51 | Custody | **An abandoned operative is a debt, not a loss.** A Firm may fold and extract leaving a captured agent in the Holding Site; a **recovery contract** is offered on a later deployment to get them back. `leadAgent` must never select a held operative |

## Eleventh decision batch (2026-08-07, Q43 + Q42a)

| # | Decision | Ruling |
|---:|---|---|
| D52 | Pacing scoring | **Overlap now, measured humans later.** The 2–4x factor spans a wider ratio than the target bands, so "inside the band" was unsatisfiable at any tuning |
| D53 | Contract pricing | **Level pay-per-effort by raising only**, and move `cacheEvacTarget` in the same edit — rewards and progression are one system |

## Twelfth decision batch (2026-08-22, playtest 4)

| # | Decision | Ruling |
|---:|---|---|
| D54 | The city view | **Fixed 45°/45° dimetric camera.** Azimuth 45 so every building shows two facades and a roof (the classic isometric read), pitch 45, closer default zoom. Still NO player rotation — the azimuth is a constant, not a control |
| D55 | Block character | **A visual massing pass over the existing maps**, not a citygen change. Blocks group and carve into parcels client-side; streets, routes, fixtures and batteries untouched. Citygen block-templates stay open as a possible later slice, after M8 balance settles |
| D56 | HQ placement | **The Field HQ auto-establishes in the nearest free safehouse at drop-in.** The drop request is a neighbourhood pointer; the landing rule (`hqLandingFor`) lives engine-side so player and AI share it; rivals follow the same rule; the tent survives only as the no-safehouse fallback |

## Thirteenth decision batch (2026-08-22, playtest 5)

| # | Decision | Ruling |
|---:|---|---|
| D57 | Session economy | **A fresh identity banks 200** (`hq.startingBank`); season rotation resets TO it; purchases and bail genuinely debit the ledger (they never had); the bank is visible in the HUD and unaffordable rows grey out. Legacy ledgers are floored to the starting bank once (version-2 migration). **Leaving a building is the overlay's own Leave button** — dialogue exit rows are gone, and a quiet informant offers an empty list |
| D58 | Streets | **2- and 4-lane streets are drawn on the existing grid** — streets get centre dashes, transit avenues the 4-lane treatment, plus kerbside lamps (lit/dead/blinking). No citygen widening: maps, routes, fixtures and batteries untouched |
| D59 | Special buildings | **Dress the EXISTING gameplay anchors.** The Holding Site is the prison (walls, watchtowers, barred gate); the six site types have typed markers so a vault reads as a vault; pure landmarks with no gameplay anchor (fire station et al) are deferred to a later slice |

## Fourteenth decision batch (2026-08-23, playtest 7)

| # | Decision | Ruling |
|---:|---|---|
| D60 | World scale | **Figures render at 1/8 of a cell; the engine grid is untouched.** The city reads 8x bigger — the agent walks the sidewalk alongside three others of his size (sidewalk widened to 0.2 cells to fit four abreast). Default camera is STREET LEVEL (~10 cells across); zoom runs 4–70. Applied by manifest class from a scale token, so the number stays tunable |

## Fifteenth decision batch (2026-08-23, playtest 8)

| # | Decision | Ruling |
|---:|---|---|
| D61 | 16x world + walking positions | **Figures render at 1/16 of a cell** (up from D60's 1/8 — room for more agents on the sidewalks later); default camera 6 cells across, zoom 3–70. **The agent walks one of four positions on a road** — left sidewalk, left lane, right lane, right sidewalk — whichever lies nearest the straight line to the destination; render-only, always inside the simulated cell; agent only for now, rivals/patrols queued |

## Sixteenth decision batch (2026-08-23, playtest 10 answers)

| # | Decision | Ruling |
|---:|---|---|
| D62 | Playtest 10 omnibus | **Q44 closed: HQ and informant stay ONE building** (no separate handler actions exist; revisit only if they ever do). Day-night: S03/S09 spec drafts commissioned; **cubby holes cost 10**; the night sneak percentage still needs a number. Walking: **sensible side en route** (right hand of travel), tapped kerb takes over on the final stretch. The splash carries a **wordmark** over the title diorama. The drop picker shows **server-predicted landings** and deploys the server's own pick — the emblem is a promise, not an estimate. **plan-version2 renumbered M9–M14**; M8 stays the opposition milestone. Patrol-density batteries commissioned at 3 and 4 per district |

## Seventeenth decision batch (2026-08-23, playtest 12)

| # | Decision | Ruling |
|---:|---|---|
| D63 | Night + scale + mission areas | **Night sneak factor: 30%** (watchers see 30% shorter at night — unblocks the S03/S09 day-night build). **World scale**: figures at 1/8 of a cell with a much closer camera (default 3.5 cells, min 1.5 — the full 8x-taller figure at closest zoom); clutter/lamps/beams re-proportioned to match. **Mission areas (revises D45)**: live SHARED 3D spaces on the same world tick — "Begin extraction/surveillance" enters a guarded interior; sneak, bloodless takedowns, hackable terminals; other players may enter to help or sabotage; long goal: multi-team HQ assault. Spec: S17; first slices build extraction AND surveillance areas together. **City life**: patrols to 4/district (battery-verified); civilians and hover cars specced in S17 as engine-side ambient life, own slice |

## Eighteenth decision batch (2026-08-24, Q46 answers)

| # | Decision | Ruling |
|---:|---|---|
| D64 | Mission-area shape | **Compound scale** (~24x16 with courtyards). **Burned inside: play on** under escalating lockdown (D44's worsening-situation doctrine, indoors). **PvP takedowns inside: yes** — a rival can put you down and leave you for the guards; that IS sabotage. Ambient city-life numbers delegated (proposals in S17) |
| D65 | Era 1, AI purchases, the cyberpunk grade | **Era bump ruled** (Q47-A): `sm-era-1`; every era-0 battery baseline void; the version now actually reaches the hash (it never had). **AI buys credentials** from its HQ cache through player commands and **waits for dark** when night is close (owner 4A). **Visual direction** (ref `debugging/cyperpunk-example.png`): the splash goes street-level with haze skylines and edge neon; districts gain facade neon (commercial pink-dominant) and industrial pipe runs. Avenue density deferred (owner: note for later). Waiting polish: the shelter survives lockdown; nightfall countdown in the overlay |

## Nineteenth decision batch (2026-08-28/30, playtest 13 and Q48–Q51)

| # | Decision | Ruling |
|---:|---|---|
| D66 | Playtest 13, eight findings | **Camera moves**: right-drag pan and FOUR quarter-turn azimuths (the "no rotation" rule relaxed — a fixed compass hides two facades, and a stealth game must not hide the board). **rAF frame loop**: the "jerky, lag skip" was drawing once per 10Hz snapshot. **Figures 41% taller / 79% leaner**. **Cover shops are standing landmarks**; **alerted patrols scale and pulse**. **A captured Firm is told its options.** **Mission areas: four floor plans by site type**, camera follows at street zoom (the ruled 8x). **Smoke and parks.** **Two typographic voices** — display for chrome, plain ink for anything read to decide |
| D67 | Q50 / Q48 / Q49 | **Q50**: safehouses 1→**8 per district** and the HQ landing confined to the chosen district — 62% of drops used to start elsewhere, now 0% by construction. **Era `sm-era-2`**; era-1 baselines void at zero cost (those batteries had not run). **Q48**: the **mid-sortie redrop** (`CMD_REDROP`), so `redropReputationHit` finally reads to something; folding banks the cache, redropping keeps you earning at risk. AI taught it in the same slice. **Q49**: owner playtesting, nothing changed |
| D68 | City Info (Q51) | One tabbed panel, splash and field. **Rival intel earned or bought only**, gated at the view; **human/AI never disclosed** (`isAi` not sent); **standing is yours, not theirs**. BOARD folds in as default (panes shown/hidden, never rebuilt — playtest-5 click safety). LEGEND derived from `tokens.marks`. Only HISTORY needed persisted state. **KIT closed a real gap**: `credentialTier` was never in the view, so a bought badge was invisible while 8f gated the work behind it |
| D69 | The era-2 battery verdicts (Q52) | **Courier 69 -> 110, completing D53** — D53 priced a common 0.115 per WORK-tick and courier has none, so it was never priced at all while the scorer charged it two full legs; it ranked last on every board and the battery read that as a 0.17x preference. Derived from its second leg at D53's own rate; nothing cut, **D42 untouched**. **Partial tier progress persists** (`completedThisTier`) — losing it punished extraction, the core loop, and no world-day battery could see it. **`unlockCompletions` unchanged** pending a clean re-measure. **D11's 40-60 min sortie target retired**: short sorties are correct here |
| D70 | Era-3 reading + follow-through | **Tier progress made VISIBLE** (FIRM tab, both numbers from the engine — the client must not restate the unlock gate). **Sortie band accepted as measured** (13.9-27.8 vs 15-20, overlaps; owner-ruled). **Criterion 10 SPLIT** into 10a sortie (PASS) / 10b tier pace (FAIL, 6.0). **Q53 deferred** to the opposition retune. Era-3: courier **0.17x → 0.59x** and no type flagged over-chosen (era 2 had three); tier-3 pace unchanged — expected, because the battery uses no ledger and so always modelled the no-leak world, meaning D69(b) moved REALITY up to the instrument rather than the number. (The VALUE printed then, 6.0, was separately wrong — D71.) Reach 56% → 64% |
| D71 | Closing the era-3 read | **D19's UNIT revised**: "3-4 deployments" assumed the 40-60 min deployment D69d retired; a deployment now yields 1.19 completions and tier 3 costs 5, so 6.0 is consistent, not a failure. **Time is the criterion**, `ticksToTier3` added to measure it, **band unset pending Q54**; `unlockCompletions` untouched. **Dawn wait** left as a playtest question. **Acquisition 0.34x is unreadable** — tier gating + 2.6% board share + 27% declined on credentials; do not tune against it. **D69(b) accepted as proven by argument** — no battery crosses a ledger |
| D72 | Corrected tier-3 measurement | `0005-pacing` n=300: **deploys to tier 3 = 2.0, LOW against 3–4** — progression was never slow, it is faster than the band. 0004 vs 0005 differ in **zero cells across 46 shared columns**; the 6.0/2.0 ratio is exactly 3.0, the AI Firm count. Time to tier 3 **47 min AI / 94–188 human, 64% arrive**. **A second scope error, mine**: D71(a)'s "1.19 completions per deployment" is world-wide while D11's 2–3 is per Firm — the reaching Firm does **2.5, inside intent**. No verdict drawn from 2.0: it is in the unit D71 revised away from. Band still Q54; `unlockCompletions` untouched |
| D73 | The 36% diagnosed; scope declared | **`beamTripped` 1687 vs 0** — read as the heat spiral, and **that was wrong (see D74)**: a beam is LEVEL-triggered (fires every tick an agent STANDS in it) while it implements a CROSSING — 614 consecutive ticks measured. Waiting is the game working (D41 patrol window, WD-1 dark), and nobody asserted the stationary case. **Diagnosed, NOT fixed → Q55.** Q54's band stays unset and **the deploy is HELD** until the 36% resolves. Every battery column now declares its scope, guard-enforced; `heatLockdownTicks` → **`districtLockdownTicks`** |
| D74 | Beam edge-triggered; D73 corrected | Beam fires on ENTRY, not every tick (`beam.inside` = inside AND LIVE, so a beam coming back on still trips a camper). **`beamTripped` 1687 → 36.** **But it fixed nothing else — D73's causal claim was WRONG**: `raiseAlarm` is idempotent while an alarm is live, so outcomes are byte-identical. Real drivers by reason: `sustained` 144 vs 18, `burned` 97 vs 25, `beam` **8 vs 0**. Kept because correct, not because it solved the spiral. Era `sm-era-4` |

## Twentieth decision batch (2026-12-25 to 28, Q56–Q162)

| # | Decision | Ruling |
|---:|---|---|
| D75 | The street-feel rulings (Q56–Q79) | **Look** may change and is pinned again (revises D48); walls stand back 0.2 cell (D55); two lanes on streets (D58); pitch stays 45. **Street plan** in one era after the street-pace battery. **Crowd** computed while calm. **Street attacks** between Firms are a world setting, on for the official world. Drawing counts as ENGAGE. Rescue and capture take time; sight and shots cross water. D1 revised: up to four agents ordered directly. **Order:** look work and connecting commands now, engine balance after the 36% |
| D76 | Weapons in the hand (Q81–Q86) | A withdrawing agent takes orders; the suppressor fails in a standoff; AI Firms never draw first; no standoffs in compounds; ENGAGE will draw instead of dealing 55 (WH-3); protection ships before any fire button |
| D77 | The guard and the hand (Q80, Q87–Q95) | Landing protection follows the agent and ends with his own hostile act; no D31 grace out of a fight; one rule for AI and people; patrols get a facing (CE-1); suppressor button; camera eases out; lamps 1.4 cells apart |
| D78 | Disconnects, seats, the drawn view (Q96–Q102) | No later grace for a disconnect in a fight; a fight starts with the first shot; a rival in the perimeter is one; a population **band** instead of a count; an other-tab screen; at least 4.5 cells across and 2.9 high while drawn |
| D79 | Whose Firm it is (Q103–Q105) | A Firm that has dropped in is kept for its player for the season; a world may say that it sleeps; limits per address and a random free Firm before the public deploy. Built (`3026d86`) |
| D80 | Seven rulings from the audit (Q106–Q112) | Random seats and names from a secret; careers follow the person; six-word codes; the world is saved: **built** (SV-1, SV-2). A shot at a pact partner ends the pact, and the three upgrades work: **built**, era 14. One slice for the 36%, then street pace goes ahead |
| D81 | Before the baseline (Q113–Q121) | The mark on a rival is for landings only; AI Firms pause and go home when the city sleeps; a job given up is released whole, a contested one has progress per Firm; tokens hashed. Built, era 11. The 25 ticks of a capture: era 14 |
| D82 | Four faults (Q122–Q125) | Raids roll their dice, goods come back, both operatives fly home, a Defend post is attacked. Built, era 12 |
| D83 | The look approved (Q126–Q134) | With paler day walls; `debugging/look/` is the approved set. Baseline on era 12, then A/Bs with several runs, then ONE era with the rescue loop, one load for each job and the looter fault (RL-1). Built, era 13 |
| D84 | Meanwhile (Q135) | A signage slice, sound (CF-5) and the interface tidy-up (CF-8). Built |
| D85 | Sound, zoom, the colour limit (Q136–Q142) | Sound on for a first visit, music a switch, steps heard to 1.6 cells, zoom 1.5 to 70, a standoff closes City Info, the limit is an average and a view stops at about 3%. Built |
| D86 | Six rulings from the second audit (Q143–Q148) | A kept Firm goes to a newcomer after 7 days away, only when no other is free; the informant sells the nearest unknown rival; a loud shot costs Recognition; playable with keys alone; vehicles and the destroyed HQ are V2, the beacon WH-2. Built |
| D87 | After SV-3 and CF-9 (Q149–Q153) | What he is told before landing is the city's plan only; bank and tier stay with a released Firm; bail from the bank only; a bought HQ on the radar; orders without a connection are dropped and said so. Built |
| D88 | The deploy (Q154, Q155) | A rollback restores ledger and world together; daily copies fetched by another machine, the key apart (the owner's to set up) |
| D89 | Distances (Q156) | A distance on the page is a walking time at the present stance. Built |
| D90 | The 36% closed (Q157–Q159) | 2.8% is acceptable, the battery withdrawn; the burned AI as built; a charge wants its man; rescues beside the five jobs. Built, era 14 |
| D91 | Era 14 accepted (Q160–Q162) | Every hostile act ends a pact, **built** (a prisoner and a looted tent in era 15); AI Firms buy upgrades after CE-1's baseline; paid upgrades kept in the ledger (SV-4) |
| D92 | Four rulings from the third audit (Q163–Q166) | Custody after two minutes on the ground; a post in deadlock over after three; protection covers a man who is down; the beacon pauses indoors. **Built**, era 15 |
| D93 | After FX-1, CF-11 and OP-1b (Q167–Q172) | AI Firms give themselves up too; a rival at a dead post is told; `LISTEN` on a public server; SORTIE COMPLETE and LAND I BYEN. **Built**. The first job past patrols waits for the playtest |
| D94 | After CE-1 and CF-12 (Q175–Q177) | A stunned patrol is out, a called one goes by the streets: **built**. It does not keep a charge from being planted: next era. A warning beside PAY BAIL: before the deploy. CONTINUE after a sortie: **built** |
| D95 | After the fourth audit (Q181–Q183) | Three charges in 120 seconds for the disruptor, with Q175: era 17. AI Firms use it too: a later era |
| D96 | Before the playtest (Q180, Q184–Q186) | The looter's name leaves the wire: SL-1. Sleeves in the coat's colour: CF-15. At most one era a week once strangers play. Another first public city than 4711 |
| D97 | The neon upgrade (Q187–Q190) | Half as strong as the painting, new limits of colour, damp nights, an overcast day, own glyphs and Firm names; the owner sees the pictures after NV-3 before the look is pinned |
| D98 | After eras 18 and 19 (Q191–Q193) | The alarm names no Firm: era 19. A look into the market after one AI landing in four: next era of the AI. The rate of the disruptor stays until the playtest |
| D99 | Drawn detail (Q194, Q195) | Relief on roofs and walls approved; an upright phone starts at 2.5 cells; tall things in yards only |
| D100 | After the fifth audit (Q196, Q197) | At most four men to a Firm, the longest held is let go; a building ends the count towards a burn. With `sm-era-20` |
| D101 | Interiors that are places (Q210–Q215) | The trial's look approved; the board names the place; own floor plans after the furniture; guests who react, last, with an era; rooms behind panes; detailed informant, market and cover shop |
| D102 | An AI Firm does not stand still for good (Q216) | It leaves a silent seller, a board with nothing for it, and after 15 minutes a site without a gap. With `sm-era-20` |
| D103 | Cities that differ (Q217–Q226) | New ground in one era before the deploy; one large line a city; 40 to 58% built; three colour sets a district kind; fences after it; night market as cover; upper floors out by 0.1; a shut station; a glyph and a name for each city |
| D104 | Guests who react (Q227–Q230) | 4 to 8 in open places, by kind and hour; they run from a weapon, a man put down or hands at work; two beside him halve how fast guards notice him; AI by the same rule |
| D105 | Floor plans and light (Q231–Q233, LT-1) | Watching the office, club and restaurant stays at the level of the other places; next era: guards inside the shared office plan, own plans for shop, bank, metro and server hall; light: four of five points taken, compounds shown again |
| D106 | The second floor plans (Q234, Q235) | 0.4% of worlds that never reach tier 3 is accepted for era 22; the shared office plan stays the easiest |
| D107 | The guests as built (Q236–Q239); a site keeps its place (Q240) | Stunner indoors on guests only; cover halves a guard's count; OPEN or CLOSED without times; later sites never change older ones (IN-6c) |
| D108 | Repairs of era 25, page and sound inside (Q241–Q243); guests behind a wall, street rules and compounds (Q244, Q245); closed club, clinic and bank (Q246, Q247) | A compound is off the street in every rule; company needs a clear line (GI-2); a shut place looks shut |

**Open owner questions:** Q173 (the pace) and Q174 (four patrols on one round), both for the playtest; Q54 (a band for time to tier 3) after the playtest. **No battery has been run since era 3**; the one
for era 12 was withdrawn (D90), and local runs of the same instrument stand in for it (`systems/S14`).

## Sibling project references

| Project | Location | What it contributes |
|---|---|---|
| Fireline Command | `~/GIT/firepower` | The engine being forked; sim-campaign workflow; batch lane; art pipeline |
| RetroMultiCiv | `~/GIT/multiciv` | The original stack pattern (reducer, twins, session seam, scenario fixtures) |
| Stack write-ups | `~/GIT/retrogradegames/game-stack-overview.md`, `game-stack-revised.md` | Architecture rationale and the earned-gotchas list |
