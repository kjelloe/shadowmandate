# Shadow Mandate

*Run the mission. Don't get burned.*

A drop-in / drop-out covert-ops game in a persistent city-region: drop in by
dropship, establish a Field HQ, run contracts for your Firm, and extract
cleanly — while rival Firms work the same streets. Browser (desktop + mobile),
self-hostable Node server, deterministic engine. Sibling of **Fireline
Command**, built on the same forked stack (pure reducer, fog-filtered views,
painted low-poly art).

**Status: playable in a browser; no public server yet.** Rulings D1–D103. **M0–M6
and M8 are complete, M7 is done but for the deploy:** seeded city generation,
agents with stances, detection and heat, day and night, disable-only combat with
weapons you draw and holster, the Field HQ session loop with a world ledger, six
contract types, guarded compounds, AI rival Firms, seasons, and site security
(alarms, cameras, sensor beams, junction boxes, credentials). The client is a
three.js diorama whose art is code: streets you can see yourself walk down, in
six districts, wet at night and lit by neon, with traffic, weather, signs and sound, all made in code; the guarded insides are places, a club, a metro station, an office. People and
patrols walk at a person's pace. Next: the owner's playtest, a public server, and a crowd (`specs/10`, section 14).

```bash
npm install && npm start     # then open http://localhost:8080 and play
npm test                     # about 1900 tests
npm run gallery              # every visual and portrait -> reports/gallery.png
```

See `RUNNING.md` to play. The battery lane goes through this repository (`batch/README.md`); the deploy
runbooks live in a private ops repo.

| Start here | |
|---|---|
| `specs/00_document_index.md` | Document map and all design rulings |
| `plan-version1.md` (+ `.html`) | V1 "The Operative" — milestones M0–M7 |
| `plan-version2.md` (+ `.html`) | V2 "The Squad" |
| `specs/07_spec_map.md` | System-spec structure for implementation |
| `CLAUDE.md` | Working rules for AI-assisted development |

Licence: MIT (matching the sibling projects).
