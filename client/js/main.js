// client/js/main.js — the thin DOM layer. All logic lives in models.js and the
// engine; this file only wires elements to a session (S12).

import { loadLocale, t, known, applyStatic } from "./i18n.js";
import { loadArt, terrain, mark, art } from "./assets.js";
import { drawPortrait } from "./portraits.js";
import { createRemoteSession } from "./session.js";
import { createScene } from "./scene.js";
import { createMinimap } from "./minimap.js";
import { cityOf } from "./citylook.js";
import { CITY_PEN } from "./signs.js";
import {
  STANCES, statePill, HEAT_KEYS, HEAT_CLASS,
  ownAgent, heatDisplay, districtUnder, boardRows, activeRows, jobAtHand, objectiveFor,
  objectiveBearing, goalInside, figureKey, newsFor, evacDisplay, toastsFor, debriefRows, reputationBar,
  payloadForBuilding, overlayRows, disguiseFor, districtChoices, standingRows, missionBanner,
  journalLine, gameClock, evacAvailable,
  CITY_TABS, firmPanel, sortiePanel, cityPanel, firmsPanel,
  kitPanel, placesPanel, districtsPanel, historyPanel,
  legendRows, LEGEND_STANCES, LEGEND_COVER, LEGEND_GUESTS,
  cuttableJunction, liftableGuard, dropshipFlight, MAX_PINS,
  beginMission, areaView, areaActions, buildingRole, handsLine, captureSituation, pixelLookOn,
  HEAT_CLASS as HEAT_CLASSES,
} from "./models.js";

import {
  handSlots, targetUnder, aimLabelKey, labelPlace, flashesNow, suppressorUse, hostileStep, secondsOf, shotWord, rejectionKey,
  handPress, firePress, suppressPress, standoffPress,
} from "./hand.js";
import {
  rescueCommand, captureCommand, capturePress, cancelEvacCommand, abandonCommand, raidLine, pactRows,
  downPanel, downLine, surrenderPress, pactLine, alarmLine, createAlarmWatch, createDoorWatch, createHoursWatch, standoffAnswer, hotDistricts, contestedLine, firmLabel, newSeasonLines, sortieLostLines, newEraLine, firmNewsLines,
} from "./controls.js";
import { createAttract } from "./attract.js";
import { createSound } from "./sound.js";
import { createWheel } from "./zoom.js";
import { createToasts, placeFor, freePlace, PLACES } from "./toasts.js";
import { SHORTCUTS, PRINTED, shortcutFor, isTaken, tabAfter, rowAfter } from "./keys.js";
import { createKeyMark, openIn, targetAfter } from "./keymark.js";
import { whereIs, placeText, wayText, offerPlaces, siteName, jobPlace, secondsFor, secondsInside, timeText } from "./places.js";
import { STEPS, STEP_ORDER, createSteps } from "./steps.js";
import { createKeyHints } from "./keyhints.js";
import { isAside, paneShade, pictureShift, arrowPlace, edgePlaces, createWayInWords } from "./panes.js";
import { isLate } from "./smooth.js";

const $ = (sel) => document.querySelector(sel), root = document.documentElement;

// Surface failures ON THE PAGE. A silent client cost three playtest rounds of
// guesswork — an empty canvas looks identical whether the renderer crashed,
// the data never arrived, or everything drew in the fog colour.
function fatal(where, err) {
  const msg = `${where}: ${err?.message ?? err}`;
  console.error(msg, err);
  let bar = document.getElementById("errbar");
  if (!bar) {
    bar = document.createElement("div");
    bar.id = "errbar";
    document.body.appendChild(bar);
  }
  bar.textContent = msg;
  bar.hidden = false;
}
window.addEventListener("error", (e) => fatal("uncaught", e.error ?? e.message));
window.addEventListener("unhandledrejection", (e) => fatal("promise", e.reason));
// Out of the choice of a district by whatever way: nobody waits for it any more, and it does not land him.
const leaveZones = () => { clearInterval(zoneTimer); clearTimeout(zonesLate); session.forgetDropZones(); zonesAsked = landingAsked = false; };
const show = (id) => {
  if (id !== "dropzone" && !$("#dropzone").hidden) leaveZones();
  for (const s of document.querySelectorAll(".screen")) s.hidden = s.id !== id;
  $("#app").dataset.screen = id;
  arrange();
  // The title diorama runs ONLY while the splash is up — the same battery
  // rule that stopped the main diorama drawing behind hidden screens.
  if (id === "splash") attract?.start(); else attract?.stop();
  sound.screen(id);
  printHints();
  if (byKey) focusOn({ splash: "#drop-in", debrief: "#debrief-return", elsewhere: "#take-over", world: "#view" }[id]);
};
// Whoever plays with the keyboard has the focus where he goes on; for a mouse or a finger it
// stays where it is.
let byKey = false;
document.addEventListener("keydown", () => { byKey = true; }, true);
document.addEventListener("pointerdown", () => { byKey = false; }, true);
const focusOn = (to) => { const el = typeof to === "string" ? $(to) : to; if (el?.checkVisibility() && !el.closest("[inert]")) el.focus({ preventScroll: true }); };
const keyHints = createKeyHints(PRINTED.map(([, , selector]) => selector).join());
const printHints = () => { if (root.classList.contains("keys")) keyHints(); };
// The focus went with what had it.
const focusIsLost = () => !document.activeElement || document.activeElement === document.body || !document.activeElement.checkVisibility();
// A list that is made anew takes the button he stands on with it. Returns what gives him the
// one that has come in its place.
function heldFocus(list) {
  const at = [...list.querySelectorAll("button")].indexOf(document.activeElement);
  return () => {
    if (at < 0) return;
    const buttons = [...list.querySelectorAll("button:not(:disabled)")];
    focusOn(buttons[Math.min(at, buttons.length - 1)] ?? list.closest(".overlay"));
  };
}

await loadLocale();
// Art metadata before any renderer exists: createScene() reads style tokens,
// and a scene built without them would fall back to grey and look "fine",
// which is the kind of silent wrongness this project has paid for before.
await loadArt();
// TYPOGRAPHY IS ART DIRECTION (D46), so it arrives as tokens like everything
// else rather than as literals in the stylesheet. The CSS reads only
// `var(--type-*)`, which means a look candidate changes the whole UI without
// touching style.css — and, more importantly, the menus and the city cannot
// drift into two different palettes the way the tile colours once did.
try {
  const { tokens } = art();
  const T = tokens.typography ?? {};
  for (const [key, value] of Object.entries(T)) {
    root.style.setProperty(`--type-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`, value);
  }
} catch (err) {
  fatal("typography", err);
}
applyStatic();
// The splash says that there is sound, and how to be rid of it (D85/Q136); its key is printed
// behind it where there is a keyboard.
$("#sound-note").textContent = t("splash.soundOn", t("city.title"), t("city.tab.settings"));
const sound = createSound({ tokens: art().tokens, t, panel: $("#sound-settings"), onSettings: ({ on }) => { $("#sound-note").hidden = !on; }, onError: (err) => fatal("sound", err) });
$("#drop-in").textContent = t("splash.dropIn");

// ── What lies over what (CF-8) ────────────────────────────────────────────
// A pane never covers a control: the stylesheet gives each its place, and puts away what
// would have been under it (`paned`, `city-open`). The city moves over so that he still
// stands in the free part of the picture.
let arranged = "", arrowMiddle = { x: 0, y: 0 };
const boxOf = (el) => { const { left, right, top, bottom } = el.getBoundingClientRect(); return { left, right, top, bottom }; };
// Where a pane will stand: it is still coming in, a few pixels below its place.
const placeOfPane = ({ offsetLeft: left, offsetTop: top, offsetWidth, offsetHeight }) => ({ left, top, right: left + offsetWidth, bottom: top + offsetHeight });
function arrange() {
  const open = ["cityinfo", "building", "captured"].filter((id) => !$(`#${id}`).hidden);
  const inWorld = !$("#world").hidden;
  const signature = `${open}:${inWorld}:${innerWidth}x${innerHeight}:${$("#evac").hidden}`;      // a ship on its way moves a pane on a small phone
  if (signature === arranged) return;
  arranged = signature;
  const city = open.includes("cityinfo");
  $("#app").classList.toggle("paned", inWorld && open.length > 0);
  $("#app").classList.toggle("city-open", city);
  const aside = inWorld && isAside(open[0], { width: innerWidth, height: innerHeight });
  $("#app").classList.toggle("menu-aside", aside);
  $("#app").classList.toggle("pane-tight", inWorld && open.length > 0 && (aside || innerHeight >= innerWidth));
  // Behind something modal there is nothing to press, by finger or by Tab.
  $("#splash").inert = city;
  const pane = inWorld && open.length ? placeOfPane($(`#${open[0]}`)) : null;
  const at = pictureShift({ width: innerWidth, height: innerHeight, left: pane && !aside ? boxOf($("#hud-left")).right : 0, pane });
  renderer?.shiftPicture(at.x, at.y, pane);
  const shade = paneShade({ width: innerWidth, height: innerHeight, at, pane }), dark = $("#pane-shade");
  dark.hidden = !shade;
  if (shade) { for (const k of ["left", "top", "width", "height"]) dark.style[k] = `${shade[k]}px`; dark.style.setProperty("--reach", `${shade.reach}px`); }
  sound.behind(!!pane);
  for (const arrow of ["#objective-arrow", "#guest-arrow"]) $(arrow).style.translate = `${at.x}px ${at.y}px`;
  arrowMiddle = { x: innerWidth / 2 + at.x, y: innerHeight / 2 + at.y };
  hudReadAt = pageReadAt = 0;
}
window.addEventListener("resize", () => { arrange(); printHints(); requestAnimationFrame(() => placeStep()); });

const session = createRemoteSession({
  url: `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`,
});

// ── What a button says about itself ───────────────────────────────────────
// Ready: as it is. Busy: it has sent something and waits for the answer. Asking: the
// first press only warned (Q94). Refused: the engine said no, and a line says why.
// Not there: hidden. One press at a time, so the last one is the one that is meant.
let pressed = null;
document.addEventListener("click", (ev) => {
  const el = ev.target.closest?.("button");
  if (el) pressed = { el, at: Date.now() };
}, true);
const sendNow = session.send;
session.send = (command) => {
  if (!sendNow(command)) { addToast(t("offline.notSent"), true); return; }
  if (pressed && Date.now() - pressed.at < 50) { pressed.el.setAttribute("aria-busy", "true"); pressed.busy = true; }
};
function answered() {
  if (pressed?.busy) { pressed.el.removeAttribute("aria-busy"); pressed.busy = false; }
}
function markPressed(cls) {
  if (!pressed || Date.now() - pressed.at > 2500) return;
  const { el } = pressed;
  el.classList.add(cls);
  setTimeout(() => el.classList.remove(cls), 1200);
}

let renderer = null;
let minimap = null;
let lastStance = 1;

// Which city this is, from the seed of the view he was sent; nothing before there is one.
const thisCity = () => (session.view ? cityOf(session.view.worldSeed, art().tokens) : null);
// Its glyph, the one on the large signs (signs.js): the same strokes, y up.
function cityGlyph({ glyph }) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"), path = document.createElementNS(svg.namespaceURI, "path");
  svg.setAttribute("viewBox", "0 0 64 64"); svg.setAttribute("class", "city-glyph"); svg.setAttribute("aria-hidden", "true");
  path.setAttribute("d", glyph.map(([a, b, c, d]) => `M${a} ${64 - b}L${c} ${64 - d}`).join(""));
  path.setAttribute("stroke-width", 2 * CITY_PEN);
  svg.append(path);
  return svg;
}
function showTerminal(briefing) {
  const city = thisCity();
  $("#splash-terminal").textContent = splashText(briefing);
  if (city) $("#splash-terminal").append(cityGlyph(city));
}

function splashText(b) {
  const pad = (label, value) => `${label.padEnd(24, ".")} ${value}`;
  const hot = hotDistricts(session.view);
  return [
    // The title itself is the #wordmark element now (playtest 10 ruling);
    // the terminal keeps the boot line and the numbers.
    t("splash.terminal"), "",
    ...sortieLostLines(b, t),
    ...(session.view ? firmNewsLines(session.firmNews, firmLabel(session.content, session.view, session.firmId, t), t) : []),
    // A fresh identity just got its recovery code — this is a NEW director,
    // and the splash should say hello before it says numbers (playtest 3).
    ...(session.recoveryCode ? [t("splash.welcome"), ""] : []),
    pad(t("splash.city"), thisCity()?.name ?? "—"),
    ...standingRows(b?.standing).map(([k, v, ...a]) => pad(t(k), t(v, ...a))),
    pad(t("splash.activeFirms"), b?.activeFirms ?? 0),
    pad(t("splash.contracts"), b?.contracts ?? 0),
    pad(t("splash.yourFirm"), session.view ? firmLabel(session.content, session.view, session.firmId, t) : "—"),
    // Your money, before you commit to a drop (playtest 9): the bank rides on
    // the view from the welcome, so it is known before any deployment.
    pad(t("splash.bank"), session.view?.bank ?? 0),
    pad(t("splash.fieldStatus"), t("splash.undeployed")),
    // For somebody who knows the city already. The first visit has the code to show.
    ...(session.recoveryCode || !hot.length ? [] : ["", t("splash.hot"), ...hot.map(([k, v]) => pad(t(k), t(v)))]),
  ].join("\n");
}

// Q100: another tab has this Firm. Everything here is out of date, so everything
// is put away, and nothing happens until he asks for it back.
let wasElsewhere = false, playedAs = null;
let seasonShown = null;     // from the end of a season until the welcome that follows it
function showElsewhere(asked) {
  if (!wasElsewhere) {
    wasElsewhere = true;
    clearInterval(zoneTimer);
    $("#cityinfo").hidden = true;
    show("elsewhere");
  }
  $("#take-over").disabled = asked;
  $("#take-over").textContent = t(asked ? "elsewhere.wait" : "elsewhere.takeOver");
}
$("#take-over").addEventListener("click", () => {
  showElsewhere(true);
  session.takeOver();
});

// ── "I have a recovery code" (D10/D32) ─────────────────────────────────────
function claimState(reason, waiting = false) {
  $("#claim-error").hidden = !reason;
  if (reason) $("#claim-error").textContent = reason === "offline" ? t("claim.offline") : t(rejectionKey(reason, known));
  $("#claim-send").disabled = waiting;
  $("#claim-send").textContent = t(waiting ? "claim.wait" : "claim.send");
}
claimState(null);
$("#claim-open").addEventListener("click", () => {
  claimState(null);
  show("claim");
  $("#claim-code").focus();
});
$("#claim-back").addEventListener("click", () => show("splash"));
$("#claim-form").addEventListener("submit", (ev) => {
  ev.preventDefault();
  claimState(null, true);
  session.claim($("#claim-code").value);
});

// ── The connection ────────────────────────────────────────────────────────
// Lost: the picture stands still, and the page says why and what it means for him. It
// comes back by itself (session.js), and nothing is put away meanwhile.
let wasLost = false, zonesAsked = false, landingAsked = false, zonesLate = null;
// The page asks until the answer is there (session.js), and says so. What was here is of another moment.
function askForZones() {
  zonesAsked = true; landingAsked = false;
  clearInterval(zoneTimer); clearTimeout(zonesLate);
  $("#dropzone").classList.add("waiting");
  $("#zone-districts").textContent = "";
  $("#zone-hint").textContent = t("dropzone.asking");
  zonesLate = setTimeout(() => { $("#zone-hint").textContent = t("dropzone.late"); }, 6000);
  session.requestDropZones();
}
function showConnection(s) {
  const lost = s.lost && !s.elsewhere;
  if (lost === wasLost) return;
  wasLost = lost;
  $("#app").classList.toggle("offline", lost);
  $("#offline").hidden = !lost;
  if (!lost && !$("#world").hidden) addToast(t("offline.back"));
  if ($("#dropzone").hidden) return;
  // The choice that he was given is of another moment, and the clock would run out on nobody.
  if (!lost) return askForZones();
  clearInterval(zoneTimer); clearTimeout(zonesLate);
  $("#zone-hint").textContent = t("offline.short");
}
// A splash that is left open hears nothing from a city that sleeps, so it looks for itself.
function sayNewEra() {
  const text = newEraLine(session.newEra, performance.now(), t, document.documentElement.lang);
  $("#new-era").hidden = !text;
  if ($("#new-era").textContent !== text) $("#new-era").textContent = text;
}
setInterval(sayNewEra, 1000);

// Why the splash does not let him in: `door`, no seat; `sentBack`, the drop zones were
// refused. The second is over when he tries again.
let door = null, sentBack = null;
function sayRefused() {
  const why = door ?? sentBack, text = why ? t(rejectionKey(why, known)) : wasLost ? t("offline.short") : "";
  $("#refused").hidden = !text;
  if (text) $("#refused").textContent = text;
  $("#drop-in").disabled = !!door || wasLost;
}

session.onChange((s, events) => {
  showConnection(s);
  const noFirm = (events ?? []).find((e) => e.type === "claimRefused");
  if (noFirm) { claimState(noFirm.reason); return; }
  if (s.elsewhere) {
    if ((events ?? []).some((e) => e.type === "seatTaken")) showElsewhere(false);
    return;
  }
  // The other tab may have dropped in or pulled out since.
  if (wasElsewhere) { wasElsewhere = false; show("splash"); }
  // BEFORE the no-view guard, and that ordering is the whole point: a rotation
  // deliberately clears the view, so handling it after `if (!s.view) return`
  // would drop the one message that explains why everything vanished.
  const rotated = (events ?? []).find((e) => e.type === "seasonRotated");
  if (rotated) { showSeasonRotated(rotated); seasonShown = rotated; return; }
  if (seasonShown && s.view) { showSeasonRotated(seasonShown); seasonShown = null; }
  // Turned away at the door: there is no view, so there is only the splash to say it on.
  const refusal = (events ?? []).find((e) => e.type === "serverError");
  if (s.view) door = null; else if (refusal) door = refusal.reason;
  if (s.view && refusal && !$("#dropzone").hidden && (zonesAsked || landingAsked)) { sentBack = refusal.reason; show("splash"); }
  // He could not land where he chose: a toast would be said over a city he is not in.
  const noLanding = (events ?? []).find((e) => e.type === "rejected");
  if (noLanding && !$("#dropzone").hidden) { sentBack = noLanding.reason; show("splash"); }
  sayRefused();
  sayNewEra();
  answered();
  if (!s.view) return;
  events = newsFor(s.view, events ?? []);
  if ((events ?? []).some((e) => e.type === "dropZonesReady")) { zonesAsked = false; if (!$("#dropzone").hidden) showZonePicker(); }
  if ((events ?? []).some((e) => e.type === "debriefReady")) { showDebrief(s); return; }
  for (const e of events ?? []) {
    // The journal (playtest 12): every event with a line gets a timestamped
    // entry — mission taken/completed/failed, what the informant said, burns,
    // evac beats. Session-scoped, capped, rendered on demand.
    const line = journalLine(e, s.firmId);
    if (line) {
      journal.push({ tick: s.view.tick, ...line });
      if (journal.length > 250) journal.shift();
      // A purchase's spoken line ALSO answers in the dialogue, so success
      // reads in character exactly like refusal does.
      if (line.spoken) dialogResponse = { key: line.key, until: Date.now() + 6000 };
    }
    if (e.type === "rejected") {
      markPressed("refused");
      // A refused purchase is the NPC saying no (playtest 8): it answers IN
      // the dialogue, in character — the technical toast is for everything
      // that has no face to speak through.
      if (e.command === "dialogueChoice" || e.command === "buyItem") {
        dialogResponse = {
          key: DIALOG_RESPONSES[e.reason] ?? "dialog.respond.refuse",
          until: Date.now() + 5000,
        };
      } else {
        addToast(t(rejectionKey(e.reason, known)), true);
      }
    }
    if (e.type === "standoffChoice" && e.byHand) choseByHand = e.standoffId;
    if (e.type === "serverError") addToast(t(rejectionKey(e.reason, known)), true);
  }
  if ($("#splash").hidden === false) {
    showTerminal(s.briefing);
    if (s.recoveryCode) {
      const el = $("#recovery");
      el.hidden = false;
      el.textContent = `${t("recovery.title")}: ${s.recoveryCode} — ${t("recovery.note")}`;
    }
  }
  const deployed = s.view.agents.some((a) => a.state !== 0);
  if (deployed && $("#world").hidden) {
    show("world");
    renderer?.resize();
    // First sight of the world this session: fly the ship in.
    if (!flightSeen) { flightSeen = true; startDropship(1); }
  }
  if (!deployed) flightSeen = false;
  if (deployed) { if (s.briefing) s.briefing.sortieLost = false; s.firmNews = null; }
  if (s.firmId !== playedAs) {                    // what is remembered here was another Firm's
    playedAs = s.firmId;
    journal.length = 0; notedFirms.clear(); pinned.clear();
  }
  // The city he was in has been begun again, or his Firm is somebody else's: there is nothing
  // left for him to look at in it.
  if (!deployed && (s.briefing?.sortieLost || s.firmNews) && !$("#world").hidden) {
    $("#cityinfo").hidden = true;
    showTerminal(s.briefing);
    show("splash");
  }
  const late = isLate(lastView, s.view);
  paint(s, events ?? []);
  sound.heard(s.view, events ?? [], s.firmId);
  for (const e of late ? [] : events ?? []) {
    if (e.type === "shotFired") renderer.shot(e, s.view);
    if (e.type === "guestStunned") renderer.stunned(e, s.view);
    const word = shotWord(e, s.view);
    if (word) renderer.word(word, e);
  }
  // Test-only observation surface. The browser gates (tools/client_smoke.mjs,
  // tools/ui_acceptance.mjs) need to assert on what the client actually
  // received, not merely on what it painted — "the tick advanced" and "the
  // stance the SERVER agrees I have" are not readable from the DOM. Read-only
  // and derived; nothing here is an input path, so it cannot become a cheat
  // surface. The sibling project carries the same hook for the same reason.
  window.__smDebug = {
    tick: s.view.tick,
    firmId: session.firmId ?? null,
    agent: ownAgent(s.view) ?? null,
    screen: ["splash", "claim", "dropzone", "elsewhere", "debrief", "world"].find((id) => !$(`#${id}`).hidden) ?? null,
    openOverlays: ["cityinfo", "standoff", "building", "evac"].filter((id) => !$(`#${id}`).hidden),
    boardCount: (s.view.board?.contracts ?? []).length,
    activeCount: (s.view.active ?? []).length,
    lastEvents: (events ?? []).map((e) => e.type),
    step: stepShown && !$("#step").classList.contains("nowhere") ? stepShown.id : null,
    // S05 choreography, exposed for the same reason as everything else here:
    // "the maths is right" and "a ship crossed the screen" are different
    // claims, and only the browser can answer the second.
    dropship: flightStartedAt === null ? null
      : (dropshipFlight(Date.now() - flightStartedAt, flightDir) ?? null),
    // S17 probes: is the operative indoors, and is the compound in the view.
    insideAreaId: ownAgent(s.view)?.insideAreaId ?? -1,
    areaCount: s.view.areas?.length ?? 0,
  };
  // Probe seams (S17 gate): the view is already the player's own data and the
  // socket is already theirs — a probe driving commands through the real
  // session exercises exactly what a devtools user could.
  window.__smView = s.view;
  window.__smSend = (cmd) => session.send(cmd);
  window.__smTiles = session.tiles ?? null;
  // Probe seam: freeze the diorama so a SwiftShader screenshot has a quiet
  // main thread — DC-2's instanced neon pushed live-frame capture over the
  // timeout even at 640x360. Draw once more after freezing so the LAST frame
  // is current, then hold it.
  window.__smFreeze = (on) => { window.__smFrozen = !!on; };
  // For the gate: one picture on this level of quality (null: chosen by itself), in pixels or not, and how many
  // colours there are in it. Read in the same breath, because the canvas keeps nothing after a frame.
  window.__smLook = (level, pixels) => {
    renderer.setQuality(level); renderer.setPixelLook(pixels); renderer.draw(lastView);
    const small = Object.assign(document.createElement("canvas"), { width: 160, height: 90 }), ctx = small.getContext("2d");
    ctx.drawImage($("#view"), 0, 0, 160, 90);
    const { data } = ctx.getImageData(0, 0, 160, 90), seen = new Set();
    for (let i = 0; i < data.length; i += 4) seen.add((data[i] >> 3 << 10) | (data[i + 1] >> 3 << 5) | (data[i + 2] >> 3));
    return seen.size;
  };
  // Camera state for the browser gate: "the view rotated" and "the camera
  // stopped following" are both invisible in the DOM and unreadable from a
  // SwiftShader screenshot.
  // WH-1: what is marked on the picture and where it is NOW, so the gate can tap it.
  window.__smAims = () => overlayNow().aims.map(({ kind, id, blocked, sx, sy }) => ({ kind, id, blocked, sx, sy }));
  window.__smCamera = () => ({
    quarter: renderer?.quarter() ?? 0,
    panned: renderer?.isPanned() ?? false,
    cells: renderer?.inspect().shownCells ?? null,
    calls: renderer?.inspect().renderer.info.render.calls ?? null,
  });
  // CF-8: where he is drawn, and where a place near him is, so that a gate can say
  // whether something lies over either.
  window.__smFigure = () => {
    const own = ownAgent(lastView), at = own && !lastView.inside && renderer?.figureOnScreen(figureKey(lastView, own.id));
    if (!at) return null;
    const half = (at.feet.sy - at.head.sy) * 0.4;
    return { left: at.feet.sx - half, right: at.feet.sx + half, top: at.head.sy, bottom: at.feet.sy };
  };
  // The room behind the menu: where it stands, what must not be covered in it, and the outline it was fitted by.
  window.__smRoom = () => renderer?.inspect().rooms.place() ?? null;
  // And his ring, all of it.
  window.__smRing = () => { const own = ownAgent(lastView); return (own && !lastView.inside && renderer?.ringOnScreen(figureKey(lastView, own.id))) || null; };
  // CF-9: the mark of the arrow keys, or the target that Tab has chosen.
  window.__smMark = () => {
    if (chosen) { const a = overlayNow().aims.find((x) => x.at === chosen); return a ? { target: chosen, sx: a.sx, sy: a.sy } : null; }
    const cell = keyMark.cell;
    if (!cell) return null;
    return { cell, across: renderer.markAcross(), ...(areaView(lastView) ? renderer.inAreaOnScreen(cell.x + 0.5, cell.y + 0.5) : renderer.groundOnScreen(cell.x + 0.5, cell.y + 0.5)) };
  };
  window.__smNear = (dx, dy) => {
    const own = ownAgent(lastView);
    return own && renderer.groundOnScreen(Math.floor(own.x / 256) + 0.5 + dx, Math.floor(own.y / 256) + 0.5 + dy);
  };
});

// S05: the dropship sequence, owned by the client and driven by a wall clock.
// `startedAt` is null when nothing is playing. Presentation only — the HQ is
// already placed server-side before this begins, which is exactly why the
// choreography can be skipped or interrupted without desyncing anything.
let flightStartedAt = null, flightDir = 1, flightSeen = false;
function startDropship(dir) {
  flightStartedAt = Date.now();
  flightDir = dir;
}

// THE FRAME LOOP (playtest 13, finding 6: "movement was completely jerky, lag
// skip"). Drawing used to happen once per SNAPSHOT — ten frames a second, each
// one a hard jump to the new positions. The simulation is unchanged and still
// arrives at 10Hz; the diorama now redraws on rAF and eases toward whatever the
// latest snapshot says, which is the difference between watching a slideshow
// and watching someone walk.
let lastView = null;
let minimapAt = 0;
function frame() {
  requestAnimationFrame(frame);
  // Only draw the diorama when it is on screen. Until 7h it rendered behind the
  // splash and drop-zone screens, where it is completely invisible — a full 3D
  // frame for nobody. It costs real devices battery rather than seconds, which
  // is why it went unnoticed for so long.
  if (!renderer || !lastView || $("#world").hidden || window.__smFrozen) return;
  try {
    // Counted for the browser gate. "The diorama is smooth" is not readable
    // from the DOM and not readable from a screenshot either; the only honest
    // signal is that frames outnumber snapshots, and a revert to
    // snapshot-driven drawing makes the two counts equal.
    window.__smFrames = (window.__smFrames | 0) + 1;
    renderer.draw(lastView, pinned);
    writeOverView();
    // The dropship rides on top of the drawn frame. A null flight hides it,
    // so an interrupted or finished sequence needs no extra bookkeeping.
    const flight = flightStartedAt === null
      ? null : dropshipFlight(Date.now() - flightStartedAt, flightDir);
    if (flightStartedAt !== null && !flight) flightStartedAt = null;
    renderer.drawDropship(flight, lastView.hq ? { x: lastView.hq.cellX, y: lastView.hq.cellY } : null);
    sound.frame(lastView, renderer, session, flight);
    // The radar has nothing to interpolate — it is a dot map of discrete
    // positions — so it stays on its own slow clock rather than riding rAF.
    const now = Date.now();
    if (now - minimapAt > 66) { minimapAt = now; minimap.draw(lastView, pinned, renderer.groundFrame(), keyMark.cell); }
  } catch (err) {
    fatal("render", err);
  }
}
requestAnimationFrame(frame);

function paint(s, events) {
  const view = s.view;
  if (!renderer) {
    renderer = createScene($("#view"));
    renderer.setPixelLook(pixelLook());
    if (localStorage.getItem("sm_rain")) renderer.setRain(rainLook());
  }
  if (!minimap) minimap = createMinimap($("#minimap"));
  // The city comes with every welcome and every drop-zone reply, and is another
  // one after a season change. The scene builds it only when it is.
  try {
    if (session.tiles && renderer.setTerrain(session.tiles, view.size, view.worldSeed ?? 1, session.districtMap, view.sites)) {
      minimap.setTiles(session.tiles, view.size);
    }
  } catch (err) {
    fatal("render", err);
  }
  lastView = view;

  const agent = ownAgent(view);
  if (agent) {
    lastStance = agent.stance;
    const state = statePill(agent), det = $("#detection");
    det.textContent = t(state.key);
    det.className = `pill ${state.cls}`;

    const cell = { x: Math.floor(agent.x / 256), y: Math.floor(agent.y / 256) };
    const district = districtUnder(view, cell.x, cell.y);
    if (district) {
      const { band, exact } = heatDisplay(view, district.id);
      const el = $("#heat");
      el.textContent = exact === null ? t(HEAT_KEYS[band]) : `${t(HEAT_KEYS[band])} ${exact}`;
      el.className = `pill ${HEAT_CLASS[band]}`;
    }
  }
  $("#cache").textContent = `${t("hud.cache")} ${view.hq?.cacheResources ?? 0}`;
  // The bank is what the shops and the informant charge against (D30). A
  // player who cannot see it reads "cannot afford" as "the game is broken"
  // (playtest 5).
  $("#bank").textContent = `${t("hud.bank")} ${view.bank ?? 0}`;
  // D63a: which half of the light cycle we are in — night is when the
  // watchers see 30% shorter, so the phase is tactical information.
  $("#phase").textContent = t(view.night ? "hud.phase.night" : "hud.phase.day");
  $("#phase").className = view.night ? "pill night" : "pill";

  renderStances();
  renderHand(view);
  renderBoard(view);
  renderBanner(view, events);
  renderCityInfo();
  noteFirmsSeen(view);
  // EVAC is offered only where the reducer would accept it (playtest 12).
  $("#evac-btn").hidden = !evacAvailable(view);
  // While he is at it there is nothing to press: the banner says how far he is (Q77).
  const atIt = !!agent?.hands;
  for (const [id, command] of [["#rescue-btn", rescueCommand(view)], ["#capture-btn", captureCommand(view)]]) {
    $(id).hidden = !command;
    $(id).disabled = atIt;
  }
  renderNews(view, events);
  renderDown(view);
  renderActive(view);
  renderArea(view);
  renderObjectiveArrow(view);
  renderBuilding(view);
  renderJunction(view);
  renderLift(view);
  renderStandoff(view);
  renderCaptured(view);
  renderEvac(view);
  arrange();
  renderRoom(view);
  renderStep(view);
  printHints();
  if (!canMark()) clearMark();
  else if (chosen && !renderer.targets().some((x) => x.at === chosen)) choose(null);
  for (const toast of [...toastsFor(events, s.firmId, new Set(view.agents.map((a) => a.id))), ...alarmNews(view).map((n) => ({ ...n, args: [siteName(view, session.districtMap, n.site, t)] }))]) addToast(t(toast.key, ...(toast.args ?? [])), toast.alarm);
  const hours = hoursNews(view);
  if (hours) { addToast(t(hours.key)); journal.push({ tick: view.tick, key: hours.key, args: [] }); }
}
const alarmNews = createAlarmWatch(), hoursNews = createHoursWatch();

// What is going on around him, one line each and only while it is.
function say(id, line) {
  const el = $(id);
  el.hidden = !line;
  if (line) el.textContent = t(line.key, ...(line.args ?? []));
}
const atTheDoor = createDoorWatch();
function renderNews(view, events) {
  const short = narrow.matches;
  // Where he lies, what he can do about it counts; the pact stands in FIRMS too.
  const lies = !!downPanel(view);
  say("#alarm", lies ? null : alarmLine(view));
  say("#outside", atTheDoor(view, events));
  say("#raid", raidLine(view, short));
  say("#man-down", downLine(view, short));
  say("#pact", lies ? null : pactLine(view, (id) => firmLabel(session.content, view, id, t), short));
}
const narrow = matchMedia("(max-height: 480px), (max-width: 600px)");

function renderStances() {
  const host = $("#stance");
  if (!host.children.length) {
    for (const st of STANCES) {
      const b = document.createElement("button");
      b.textContent = t(st.key);
      b.addEventListener("click", () => {
        const a = ownAgent(session.view);
        if (a) session.send({ type: 21, agentId: a.id, stance: st.id });
      });
      host.appendChild(b);
    }
    printKeys();
  }
  [...host.children].forEach((b, i) => b.setAttribute("aria-pressed", String(i === lastStance)));
}

// ── The hand (WH-1) ───────────────────────────────────────────────────────
// Buttons are built once and only their text changes: a button that is replaced
// between mousedown and mouseup never gets its click (playtest 5).
const handButtons = new Map();
// Where the left stack is as narrow as three thumbs a weapon has one line for its state: that it is in his hand is on the button already.
const tightHand = matchMedia("(max-height: 480px), (max-width: 899px) and (orientation: landscape)");
function handState({ stateKey, seconds, charge }, tight) {
  if (tight) {
    if (stateKey === "hand.busy") return t("hand.busyShort", seconds);
    if (stateKey === "hand.empty" || stateKey === "hand.loading") return t("hand.loading", charge.left, charge.of, charge.seconds);
    if (charge) return t("hand.holdsShort", charge.left, charge.of);
  }
  if (stateKey === "hand.empty") return t(stateKey, charge.seconds);
  if (stateKey === "hand.loading") return t(stateKey, charge.left, charge.of, charge.seconds);
  return charge && stateKey !== "hand.busy" ? t("hand.holds", t(stateKey), charge.left, charge.of) : t(stateKey, seconds);
}
function renderHand(view) {
  const host = $("#hand"), rows = handSlots(view, session.content?.items);
  host.hidden = !rows.length;
  $("#world").classList.toggle("armed", rows.some((r) => r.drawn));
  for (const [slot, { b }] of handButtons) b.hidden = !rows.some((r) => r.slot === slot);
  for (const row of rows) {
    if (!handButtons.has(row.slot)) {
      const b = document.createElement("button");
      const [name, state, bar] = ["name", "state", "busy"].map((cls) => {
        const el = document.createElement("span");
        el.className = cls;
        b.appendChild(el);
        return el;
      });
      name.textContent = t(row.nameKey);
      b.dataset.item = String(row.slot);
      b.addEventListener("click", () => pressHand(row.slot));
      host.appendChild(b);
      handButtons.set(row.slot, { b, state, bar });
      printKeys();
    }
    const { b, state, bar } = handButtons.get(row.slot);
    const text = handState(row, tightHand.matches), spoken = `${b.querySelector(".name").textContent}, ${handState(row, false)}`;
    if (state.textContent !== text) state.textContent = text;
    if (b.getAttribute("aria-label") !== spoken) b.setAttribute("aria-label", spoken);      // in whole words, however short it is written
    b.setAttribute("aria-pressed", String(row.drawn));
    bar.style.width = `${Math.round(row.busy * 100)}%`;
  }
  const own = ownAgent(view), shield = $("#protection");
  shield.hidden = !(own?.protectedTicks > 0);
  if (!shield.hidden) shield.textContent = t("hand.protected", secondsOf(own.protectedTicks));
  $("#withdrawing").hidden = !own?.withdrawing;
  $("#stance").hidden = own?.state === 2 || own?.state === 3;
  $("#suppress-btn").hidden = !suppressorUse(view, session.content?.items);
}

// He lies there (Q163).
let armedSurrender = null;
function renderDown(view) {
  const panel = downPanel(view, narrow.matches);
  $("#down").hidden = !panel;
  if (!panel) { armedSurrender = null; return; }
  say("#down-left", panel);
  const button = $("#surrender-btn"), sure = armedSurrender && Date.now() < armedSurrender.until;
  button.hidden = !panel.canSurrender;
  const text = t(sure ? "down.sure" : "down.giveUp");
  if (button.textContent !== text) button.textContent = text;
}
$("#surrender-btn").addEventListener("click", () => {
  const { command, armed } = surrenderPress(session.view, armedSurrender, Date.now());
  armedSurrender = armed;
  if (command) session.send(command); else markPressed("asking");
  renderDown(session.view);
});

// ── Advice for whoever has never played (CF-11, steps.js) ─────────────────
// One at a time. It stands in the pane it speaks of, else where it covers nobody and nothing;
// where there is no such place now, it waits.
const steps = createSteps(localStorage), STEP_PLACES = ["low", "high", "wide", "right"];
let stepShown = null, stepPlacedAt = 0, stepHasRoom = true, asked = null;
const roomForStep = (step) => (step.pane ? !$(`#${step.pane}`).hidden && $("#cityinfo").hidden : !$("#app").classList.contains("paned"));
function renderStep(view) {
  const step = asked ? (roomForStep(asked) ? asked : null) : steps.pick(view, Date.now(), roomForStep), el = $("#step");
  if (step === stepShown) return;
  // One that takes the place of another must not be closed by the press that was meant for that.
  if (stepShown && step) { el.inert = true; setTimeout(() => { el.inert = false; }, 400); }
  stepShown = step;
  el.hidden = !step;
  pageReadAt = 0;
  if (!step) { showToasts(); return; }
  $("#step-text").textContent = t(`step.${step.id}`);
  $("#step-keys").hidden = step.id !== "walk" || !root.classList.contains("keys");
  if (step.pane) $(`#${step.pane} > ul`).before(el); else $("#toasts").after(el);
  el.dataset.at = innerHeight > innerWidth ? "wide" : "low";
  stepHasRoom = true;
  showToasts();
  placeStep();
  printHints();
}
function placeStep(targets = null) {
  stepPlacedAt = Date.now();
  const el = $("#step");
  if (!stepShown || stepShown.pane || el.hidden) return;
  const him = window.__smFigure?.();
  const people = targets ?? (him && ownAgent(lastView)?.drawn ? renderer.overlay().aims.map((a) => boxAround(a, him.bottom - him.top)) : []);
  const boxOf = (x) => { const { left, right, top, bottom } = x.getBoundingClientRect(); return { left, right, top, bottom }; };
  const others = [...document.querySelectorAll("#hud button, #hud .pill, #down, #mission-banner, #evac, #standoff, #offline, .toast, .overlay, #minimap")].filter((x) => !el.contains(x) && x.checkVisibility());
  // `wide`: across the screen, over the radar and whatever else stands at the bottom. On a phone
  // held upright that is the roomiest.
  const floor = Math.min(...["#minimap", "#standoff", "#offline"].map((q) => $(q)).filter((x) => x.checkVisibility()).map((x) => x.getBoundingClientRect().top), innerHeight);
  el.style.setProperty("--floor", `${innerHeight - floor + 6}px`);
  const places = innerHeight > innerWidth ? ["wide", ...STEP_PLACES] : STEP_PLACES;
  const at = freePlace(el.classList.contains("nowhere") ? places : [el.dataset.at, ...places], (place) => {
    el.dataset.at = place;
    $("#dock").style.setProperty("--step-high", `${el.offsetHeight + 6}px`);
    // The messages stand on it when it is at the bottom, and may then stand on him.
    return [el, ...document.querySelectorAll(".toast")].flatMap((x) => (x === el ? [him, window.__smRing?.(), ...people, ...others.map(boxOf)] : [him]).filter(Boolean).map((b) => [boxOf(x), b]));
  });
  stepHasRoom = at !== null;
  el.dataset.at = at ?? "low";
  el.classList.toggle("nowhere", !at);
  pageReadAt = 0;
}
// For the gate: this one, whatever is going on, until it is closed; and with targets where it says.
window.__smAdvise = (id) => { asked = STEPS.find((s) => s.id === id) ?? null; stepShown = null; $("#step").hidden = true; renderStep(session.view); return stepShown?.id ?? null; };
window.__smPlaceStep = (targets) => { placeStep(targets); return stepHasRoom ? $("#step").dataset.at : null; };      // for the gate
$("#step-ok").addEventListener("click", () => {
  if (asked) asked = null; else steps.close(Date.now());
  renderStep(session.view);
  if (byKey && focusIsLost()) focusOn("#view");
});
function labelSteps() {
  $("#steps-on").textContent = t(steps.on() ? "settings.stepsOn" : "settings.stepsOff");
  $("#steps-on").setAttribute("aria-pressed", String(steps.on()));
}
labelSteps();
$("#steps-on").addEventListener("click", () => { steps.set(!steps.on()); labelSteps(); if (session.view) renderStep(session.view); });
let helpBuilt = false;
function buildHelp() {
  if (helpBuilt) return;
  helpBuilt = true;
  const host = $("#city-pane-help"), note = document.createElement("p"), list = document.createElement("dl");
  note.className = "note";
  note.textContent = t("step.note");
  for (const id of STEP_ORDER) {
    list.appendChild(document.createElement("dt")).textContent = t(`step.${id}.name`);
    list.appendChild(document.createElement("dd")).textContent = t(`step.${id}`);
  }
  host.append(list, note);
}

// Anything that would end his protection asks once first (Q94): hand.js decides, this
// says it or sends it.
let armedAct = null;
function perform({ command, warn, armed }) {
  armedAct = armed;
  if (warn) { addToast(t(warn.key, warn.seconds), true); markPressed("asking"); }
  if (command) session.send(command);
  return !!command;
}
const pressHand = (slot) => perform(handPress(session.view, session.content?.items, slot, armedAct, Date.now()));
function fireAt(target) {
  const step = firePress(session.view, target, armedAct, Date.now());
  if (perform(step) && flashesNow(session.view, target)) { renderer.fired(figureKey(session.view, step.command.agentId), target); sound.fired(step.command.slot); }
}
$("#suppress-btn").addEventListener("click", () =>
  perform(suppressPress(session.view, session.content?.items, armedAct, Date.now())));
$("#capture-btn").addEventListener("click", () => perform(capturePress(session.view, armedAct, Date.now())));
$("#rescue-btn").addEventListener("click", () => {
  const command = rescueCommand(session.view);
  if (command) session.send(command);
});

// The words over the picture follow it every frame. They are kept and reused; a
// new element each frame would be thousands a minute.
const overView = [];
let hudButtons = [], hudReadAt = 0;
function overlayNow() {
  // Where the buttons are changes rarely, and asking costs a layout.
  if (ownAgent(lastView)?.drawn && Date.now() - hudReadAt > 300) {
    hudReadAt = Date.now();
    const view = $("#view").getBoundingClientRect();
    hudButtons = [...document.querySelectorAll("#hud button, .overlay")].filter((b) => b.offsetParent).map((b) => {
      const r = b.getBoundingClientRect();
      return { left: r.left - view.left, right: r.right - view.left, top: r.top - view.top, bottom: r.bottom - view.top };
    });
  }
  return renderer.overlay(hudButtons);
}
function writeOverView() {
  const { aims, words, runner } = overlayNow();
  if (toastEls.size && Date.now() - placedAt > 300) placeToasts();
  if (stepShown && Date.now() - stepPlacedAt > 300) placeStep();
  if (wasLost && lastView) renderRoom(lastView);            // no tick comes, and the line that says so has taken a place
  placeRunner(runner, aims);
  placeArrow(aims);
  const rows = [
    ...aims.map((a) => ({ text: t(aimLabelKey(a)), cls: `aim${a.blocked ? " blocked" : ""}${a.at === chosen ? " chosen" : ""}`, sx: a.sx, sy: a.sy + 26, whole: true })),
    ...words.map((w) => ({ text: t(w.key, ...(w.args ?? [])), cls: `word${w.good ? " good" : w.bad ? " bad" : ""}`, sx: w.sx, sy: w.sy })),
  ];
  while (overView.length < rows.length) {
    overView.push($("#over-view").appendChild(document.createElement("span")));
  }
  overView.forEach((el, i) => {
    const row = rows[i];
    el.hidden = !row;
    if (!row) return;
    if (el.textContent !== row.text) el.textContent = row.text;
    if (el.className !== row.cls) el.className = row.cls;
    if (row.whole) Object.assign(row, labelPlace(row, sizeOf(el, row), innerWidth, hudButtons));
    el.style.transform = `translate(${row.sx.toFixed(1)}px, ${row.sy.toFixed(1)}px) translate(-50%, -50%)`;
  });
}

// How large a label is, asked once for each text.
const labelSizes = new Map();
function sizeOf(el, { text }) {
  const key = `${text}:${innerWidth}x${innerHeight}`;
  if (!labelSizes.has(key)) labelSizes.set(key, { width: el.offsetWidth, height: el.offsetHeight });
  return labelSizes.get(key);
}

// THE 10Hz REBUILD BUG (playtest 5): this used to wipe and rebuild the list on
// every tick. A click needs mousedown AND mouseup on the SAME element, and the
// button was being destroyed and replaced between them — so pressing "accept"
// did nothing, forever, with no error. Anything the player clicks must survive
// long enough to be clicked: re-render ONLY when the content actually changes.
let boardSignature = "";

// The NPC's refusal lines (playtest 8): reducer reject reasons that have an
// in-character voice. Anything unmapped gets the generic brush-off.
const DIALOG_RESPONSES = {
  nothing_to_reveal: "dialog.respond.nothingToReveal",
  all_known: "dialog.respond.allKnown",
  cannot_afford: "dialog.respond.cannotAfford",
  already_owned: "dialog.respond.alreadyOwned",
};
let dialogResponse = null;

// The mission banner (playtest 7): what am I doing RIGHT NOW, top-centre —
// mission type, current stage, work progress. Completion and failure are
// EVENTS, not state (a finished contract leaves the active list the same
// tick), so they flash for a few seconds before the banner moves on to the
// next job or hides.
let bannerFlash = null;
function renderBanner(view, events) {
  for (const e of events ?? []) {
    if (e.type === "contractCompleted") {
      bannerFlash = { key: "banner.complete", cls: "good", until: Date.now() + 4000 };
    } else if (e.type === "contractFailed" || e.type === "contractExpired") {
      bannerFlash = { key: "banner.failed", cls: "bad", until: Date.now() + 4000 };
    }
  }
  const el = $("#mission-banner"), hands = handsLine(view);
  if (hands) {
    el.hidden = false;
    el.className = hands.bad ? "bad" : "good";
    $("#mission-kind").textContent = t(hands.key);
    $("#mission-stage").textContent = `${Math.round(hands.progress * 100)}%`;
    return;
  }
  if (bannerFlash) {
    if (Date.now() < bannerFlash.until) {
      el.hidden = false;
      el.className = bannerFlash.cls;
      $("#mission-kind").textContent = t(bannerFlash.key);
      $("#mission-stage").textContent = "";
      return;
    }
    bannerFlash = null;
  }
  const b = missionBanner(view);
  if (!b) { el.hidden = true; el.className = ""; return; }
  el.hidden = false;
  el.className = b.atRisk ? "bad" : "";
  $("#mission-kind").textContent = t(b.kindKey);
  const pct = b.progress !== null ? ` ${Math.round(b.progress * 100)}%` : "";
  const more = b.others > 0 ? ` (+${b.others})` : "";
  // OB-1: the hint outranks the bare stage word — "work" tells a new player
  // nothing; "get to the site and press BEGIN" is the actual next input.
  $("#mission-stage").textContent = b.hintKey
    ? `${t(b.hintKey, ...b.hintArgs)}${b.hintKey === "banner.hold" ? pct : ""}${more}`
    : `${t(b.stageKey)}${pct}${more}`;
}

// ── The journal overlay (playtest 12) ──────────────────────────────────────
const journal = [];
// ── City Info (owner-ruled 2026-08-28) ────────────────────────────────────
// Four reference panels plus the journal, behind one button. Re-rendered only
// when its content changes — the playtest-5 rule: a list rebuilt every tick
// destroys its own buttons between mousedown and mouseup, and these tabs ARE
// buttons.
// BOARD is the default tab: it is the one opened mid-mission, and landing on a
// stats page when you meant to take a contract is friction in the core loop.
let cityTab = "board";
let citySignature = "";

// Rival Firms this session has actually laid eyes on. Accumulated from the
// VIEW, not from journal text: "have I seen this Firm" is a fact about what was
// on screen, and deriving it from formatted log lines would be guesswork about
// which events happen to carry a firmId.
const notedFirms = new Set();
function noteFirmsSeen(view) {
  for (const r of view?.rivals ?? []) if (r.firmId >= 0) notedFirms.add(r.firmId);
  for (const h of view?.rivalHqs ?? []) if (h.firmId >= 0) notedFirms.add(h.firmId);
  if (view?.standoff && view.standoff.rivalFirmId >= 0) notedFirms.add(view.standoff.rivalFirmId);
}

function cityRow(labelKey, value, ...args) {
  const li = document.createElement("li");
  const k = document.createElement("span");
  k.textContent = t(labelKey);
  const v = document.createElement("span");
  v.className = "val";
  // A row value may be an i18n KEY (status words, some of them INTERPOLATED)
  // or a plain number/string. The args matter: rendering "city.firm.rankValue"
  // without them prints "{0} of {1} Firms deployed" verbatim, which is exactly
  // how the season splash once shipped "DAY  OF ....... 0 / 28" — data right,
  // text gibberish, every unit test green.
  v.textContent = typeof value === "string" && value.includes(".")
    ? t(value, ...args)
    : String(value);
  li.append(k, v);
  return li;
}

// The legend is static for the whole session — built once, then only shown and
// hidden like the board pane.
let legendBuilt = false;
// A picture and no dot: a painted edge, and furniture inside it, in the colours that the places have.
function coverRow() {
  const li = document.createElement("li"), left = document.createElement("div"), picture = document.createElement("span"), label = document.createElement("span"), { common } = art().tokens.areaPalette.interiors;
  picture.className = `swatch ${LEGEND_COVER.shape}`;
  ["--edge", "--thing", "--floor"].forEach((name, i) => picture.style.setProperty(name, common[LEGEND_COVER.colours[i]]));
  label.textContent = t(LEGEND_COVER.labelKey);
  left.append(picture, label);
  li.appendChild(left);
  return li;
}
function buildLegend() {
  if (legendBuilt) return;
  legendBuilt = true;
  const host = $("#city-pane-legend");
  host.textContent = "";
  for (const group of legendRows(art().tokens.marks)) {
    const h = document.createElement("h3");
    h.textContent = t(group.groupKey);
    const list = document.createElement("ul");
    list.className = "city-rows legend";
    for (const e of [...group.entries, ...LEGEND_GUESTS.filter((g) => g.group === group.groupKey).map((g) => ({ ...g, colour: g.colour(art().tokens) }))]) {
      const li = document.createElement("li");
      const left = document.createElement("div");
      const dot = document.createElement("span");
      dot.className = `swatch ${e.shape}`;
      // The ONE place a colour is set from data rather than CSS: a legend whose
      // swatches do not come from the same table the renderers read would be a
      // legend that can lie (D46).
      dot.style.color = e.colour;
      const label = document.createElement("span");
      label.textContent = t(e.labelKey);
      left.append(dot, label);
      li.appendChild(left);
      list.appendChild(li);
    }
    if (group.groupKey === LEGEND_COVER.group) list.appendChild(coverRow());
    host.append(h, list);
  }
  const h = document.createElement("h3");
  h.textContent = t("legend.stances");
  const list = document.createElement("ul");
  list.className = "city-rows legend";
  for (const st of LEGEND_STANCES) {
    const li = document.createElement("li");
    const left = document.createElement("div");
    const name = document.createElement("div");
    name.className = "firm-name";
    name.textContent = t(st.key);
    const note = document.createElement("div");
    note.className = "opt-note";
    note.textContent = t(st.noteKey);
    left.append(name, note);
    li.appendChild(left);
    list.appendChild(li);
  }
  host.append(h, list);
}

function renderCityInfo() {
  const panel = $("#cityinfo");
  if (panel.hidden) return;
  const view = session.view ?? null;
  const rows = {
    firm: () => firmPanel(view, session.briefing),
    sortie: () => sortiePanel(view, journal),
    city: () => cityPanel(view, session.briefing, thisCity()?.name),
    kit: () => kitPanel(view, session.content),
    history: () => historyPanel(session.briefing),
  };

  const tabs = $("#city-tabs");
  if (tabs.children.length !== CITY_TABS.length) {
    tabs.textContent = "";
    for (const name of CITY_TABS) {
      const b = document.createElement("button");
      b.textContent = t(`city.tab.${name}`);
      b.setAttribute("role", "tab");
      b.setAttribute("aria-controls", "city-body");
      b.addEventListener("click", () => { cityTab = name; citySignature = ""; renderCityInfo(); });
      tabs.appendChild(b);
    }
  }
  [...tabs.children].forEach((b, i) => {
    const on = CITY_TABS[i] === cityTab;
    if (b.getAttribute("aria-selected") === String(on)) return;
    b.setAttribute("aria-selected", String(on));
    b.tabIndex = on ? 0 : -1;
    // The strip is longer than a phone is wide: the chosen one, and a piece of the next.
    if (on) tabs.scrollTo({ left: b.offsetLeft - tabs.offsetLeft - 48 });
  });
  $("#city-note").hidden = !["sortie", "firms"].includes(cityTab);

  // PANES ARE SHOWN AND HIDDEN, NOT REBUILT. The board's lists carry live
  // buttons and in-place progress bars maintained by renderBoard/renderActive
  // under their own change signatures; regenerating them here every tick would
  // destroy each button between mousedown and mouseup, which is exactly the
  // defect that made ACCEPT do nothing for a whole playtest round.
  const isBoard = cityTab === "board", isLegend = cityTab === "legend", isHelp = cityTab === "help", isSettings = cityTab === "settings";
  $("#city-pane-board").hidden = !isBoard;
  $("#city-pane-legend").hidden = !isLegend;
  $("#city-pane-help").hidden = !isHelp;
  $("#city-pane-settings").hidden = !isSettings;
  const rowsHost = $("#city-pane-rows");
  rowsHost.hidden = isBoard || isLegend || isHelp || isSettings;
  if (isLegend) buildLegend();
  if (isHelp) buildHelp();
  if (rowsHost.hidden) return;

  const signature = `${cityTab}:${journal.length}:${view?.tick ?? -1}:${(view?.firms ?? []).length}`;
  if (signature === citySignature) return;
  citySignature = signature;

  rowsHost.textContent = "";
  const list = document.createElement("ul");
  list.className = "city-rows";

  if (rows[cityTab]) {
    const built = rows[cityTab]();
    // A career panel with no ledger yet must SAY so rather than render as an
    // empty box, which reads as a broken tab.
    if (!built.length) list.appendChild(cityRow(`${cityTab}.none`, ""));
    for (const [labelKey, value, ...args] of built) {
      list.appendChild(cityRow(labelKey, value, ...args));
    }
    if (cityTab === "city" && view) list.querySelector(".val").prepend(cityGlyph(thisCity()));
  } else if (cityTab === "places") {
    const places = placesPanel(view);
    if (!places.length) list.appendChild(cityRow("places.none", ""));
    for (const p of places) {
      const li = document.createElement("li");
      const left = document.createElement("span");
      left.textContent = `${t(p.labelKey)} · ${placeText({ ...placeOf(view, p.cellX, p.cellY), seconds: null }, t)}`;
      const right = document.createElement("span");
      right.className = "val";
      right.textContent = t("places.away", timeText(secondsFor(view, p.distance, art().tokens.walk), t));
      li.append(left, right);
      list.appendChild(li);
    }
  } else if (cityTab === "districts") {
    const districts = districtsPanel(view);
    if (!districts.length) list.appendChild(cityRow("districts.none", ""));
    for (const d of districts) {
      const li = document.createElement("li");
      const left = document.createElement("div");
      const name = document.createElement("div");
      name.className = "firm-name";
      name.textContent = t(d.traitKey);
      const meta = document.createElement("div");
      meta.className = "opt-note";
      // D20: the band always, the exact number only where intel was bought —
      // the view has already decided that, so the panel just reports it.
      const heat = d.heatExact === null
        ? t(d.heatKey)
        : `${t(d.heatKey)} (${t("districts.heat")} ${d.heatExact})`;
      meta.textContent = [
        heat,
        t("districts.offers", d.offers),
        ...(d.hasHq ? [t("districts.yourHq")] : []),
        ...(d.holdsYours ? [t("districts.holdsYours")] : []),
      ].join(" · ");
      left.append(name, meta);
      li.appendChild(left);
      list.appendChild(li);
    }
  } else if (cityTab === "firms") {
    const firms = firmsPanel(view, notedFirms);
    if (!firms.length) {
      list.appendChild(cityRow("city.firms.none", ""));
    } else {
      for (const f of firms) {
        const li = document.createElement("li");
        const left = document.createElement("div");
        const name = document.createElement("div");
        name.className = "firm-name";
        name.textContent = firmLabel(session.content, view, f.id, t);
        const meta = document.createElement("div");
        meta.className = "opt-note";
        // EARNED OR BOUGHT ONLY: an unknown HQ says so, and says where to buy
        // it. A blank would read as "this Firm has no base".
        meta.textContent = [
          t("city.firms.tier", f.tier),
          f.hqKnown ? t("city.firms.hqAt", placeText(placeOf(view, f.cellX, f.cellY), t, true)) : t("city.firms.hqUnknown"),
          t(f.met ? "city.firms.met" : "city.firms.unmet"),
          ...pactRows(view).filter((p) => p.firmId === f.id).map((p) => t("city.firms.pact", p.left)),
        ].join(" · ");
        left.append(name, meta);
        li.appendChild(left);
        list.appendChild(li);
      }
    }
  } else {
    // The journal, folded in as a tab (its own button is gone).
    if (!journal.length) list.appendChild(cityRow("city.log.empty", ""));
    for (const entry of [...journal].reverse()) {
      const li = document.createElement("li");
      const when = document.createElement("span");
      when.className = "when";
      when.textContent = gameClock(entry.tick).label;
      const what = document.createElement("span");
      what.textContent = t(entry.key, ...(entry.args ?? []).map((a) =>
        typeof a === "string" && a.includes(".") ? t(a) : a));
      li.append(when, what);
      list.appendChild(li);
    }
  }
  rowsHost.appendChild(list);
}

// Better pay, and somebody else is after it (8g).
function contestedTag(row) {
  const line = contestedLine(row);
  if (!line) return [];
  const tag = document.createElement("span");
  tag.className = "tag";
  tag.textContent = t(line.key, ...line.args);
  return [tag];
}

// Where a job is, under its name. He walks, so it changes all the time: only the text does.
const boardPlaces = new Map(), activePlaces = new Map();      // contractId -> its line
function placeLine(host, id, lines) {
  const at = document.createElement("div");
  at.className = "job-place";
  host.appendChild(at);
  lines.set(id, at);
}
function writePlaces(view, jobs, lines) {
  if (!lines.size || $("#cityinfo").hidden) return;
  const places = offerPlaces(view, jobs, session.districtMap, art().tokens.walk, t);
  for (const [id, el] of lines) { const text = places.get(id) ?? ""; if (el.textContent !== text) el.textContent = text; }
}

function renderBoard(view) {
  renderOffers(view);
  writePlaces(view, view.board?.contracts ?? [], boardPlaces);
}
function renderOffers(view) {
  const rows = boardRows(view);
  const signature = rows.map((r) => `${r.id}:${r.tier}:${r.reward}:${r.accepted}:${r.locked}:${r.contested}:${r.rivals}`).join("|");
  if (signature === boardSignature) return;
  boardSignature = signature;

  const list = $("#board-list"), focusBack = heldFocus(list);
  list.textContent = "";
  boardPlaces.clear();
  $("#board-empty").hidden = rows.length > 0;
  for (const row of rows) {
    const li = document.createElement("li");
    if (row.locked) li.className = "locked";
    const label = document.createElement("span");
    label.textContent = `${t("board.tier")} ${row.tier}  ${t(row.kindKey)}`;
    const right = document.createElement("span");
    right.className = "pay";
    right.textContent = `+${row.reward}`;
    if (!row.locked) placeLine(label, row.id, boardPlaces);
    label.append(...contestedTag(row));
    li.append(label, right);
    if (row.accepted) {
      const mark = document.createElement("span");
      mark.className = "tag";
      mark.textContent = t("board.accepted");
      li.appendChild(mark);
    } else if (!row.locked) {
      const take = document.createElement("button");
      take.textContent = t("board.accept");
      take.addEventListener("click", () => {
        const a = ownAgent(session.view);
        if (a) session.send({ type: 40, agentId: a.id, contractId: row.id });
      });
      li.appendChild(take);
    } else {
      const shut = document.createElement("span");
      shut.className = "tag";
      shut.textContent = t("board.locked");
      li.appendChild(shut);
    }
    list.appendChild(li);
  }
  focusBack();
}

// Pinned contract ids (playtest 3): session-local, cleared with each debrief.
// A stale id simply stops resolving in pinnedCells, so nothing here has to
// chase contract lifecycles.
const pinned = new Set();

let activeSignature = "";
const progressBars = new Map();   // contractId -> the fill element
// Giving a job up cannot be taken back, so it takes two presses. The button keeps its
// place and only its text changes.
const abandonButtons = new Map(); // contractId -> its button
let armedAbandon = null;
function pressAbandon(id) {
  const step = hostileStep(armedAbandon, `abandon${id}`, 1, Date.now());
  armedAbandon = step.armed;
  const command = step.go && abandonCommand(session.view, id);
  if (command) session.send(command);
  labelAbandon();
}
function labelAbandon() {
  const sure = armedAbandon && Date.now() < armedAbandon.until ? armedAbandon.act : null;
  for (const [id, b] of abandonButtons) {
    const text = t(sure === `abandon${id}` ? "board.abandonSure" : "board.abandon");
    if (b.textContent !== text) b.textContent = text;
  }
}
let running = 0;
function renderActive(view) {
  const rows = activeRows(view);
  const signature = rows.map((r) =>
    `${r.id}:${r.stageKey}:${r.atRisk}:${pinned.has(r.id) ? 1 : 0}:${r.contested}:${r.rivals}:${!!abandonCommand(view, r.id)}`).join("|");
  if (signature !== activeSignature) {
    activeSignature = signature;
    const list = $("#active-list"), focusBack = heldFocus(list);
    list.textContent = "";
    $("#active-title").hidden = !rows.length;
    progressBars.clear();
    activePlaces.clear();
    abandonButtons.clear();
    for (const row of rows) {
      const li = document.createElement("li");
      if (row.atRisk) li.className = "at-risk";
      const label = document.createElement("span");
      label.textContent = `${t(row.kindKey)} — ${t(row.stageKey)}`;
      const right = document.createElement("span");
      right.className = "pay";
      right.textContent = `+${row.reward}`;
      placeLine(label, row.id, activePlaces);
      label.append(...contestedTag(row));
      if (row.atRisk) {
        const risk = document.createElement("span");
        risk.className = "tag";
        risk.textContent = t("board.atRisk");
        label.append(risk);
      }
      li.append(label, right);
      // Pin toggle (playtest 3): tracked contracts carry an extra ring on the
      // radar and in the world, up to MAX_PINS at once.
      const pin = document.createElement("button");
      pin.className = "pin";
      pin.textContent = t(pinned.has(row.id) ? "board.unpin" : "board.pin");
      pin.addEventListener("click", () => {
        if (pinned.has(row.id)) pinned.delete(row.id);
        else if (pinned.size < MAX_PINS) pinned.add(row.id);
        activeSignature = "";   // membership is in the signature; force redraw
      });
      li.appendChild(pin);
      if (abandonCommand(view, row.id)) {
        const drop = document.createElement("button");
        drop.className = "abandon";
        drop.addEventListener("click", () => pressAbandon(row.id));
        li.appendChild(drop);
        abandonButtons.set(row.id, drop);
      }
      if (row.working) {
        // Built ONCE here and only its width mutated below. Putting progress in
        // the signature above would rebuild this list ten times a second, which
        // is the defect that made the contract button unclickable in playtest 5.
        const track = document.createElement("span");
        track.className = "prog";
        const fill = document.createElement("i");
        track.appendChild(fill);
        li.appendChild(track);
        progressBars.set(row.id, fill);
      }
      list.appendChild(li);
    }
    labelAbandon();
    focusBack();
    // The list stands on top of the board. The browser keeps the offers where they were, so on a
    // phone what he has just taken came in above the edge, unseen (CF-13).
    if (rows.length > running) $("#city-body").scrollTop = 0;
    running = rows.length;
  }

  // Per-tick, structure untouched.
  labelAbandon();
  writePlaces(view, (view.active ?? []).map((c) => ({ ...c, siteIdB: -1 })), activePlaces);
  for (const row of rows) {
    const fill = progressBars.get(row.id);
    if (fill) fill.style.width = `${Math.round(row.progress * 100)}%`;
  }

  // Point at the current objective, so an accepted contract is not a mystery.
  const first = jobAtHand(view), inside = areaView(view);
  const target = objectiveFor(view, first);
  // While he has his hands on somebody, and once he lies there, the way to a job is not what counts.
  const quiet = handsLine(view) || !onHisFeet(view) || !inside && (!first || !target);
  const inWords = !quiet && !inside && arrowTo && wayInWords, place = (brief) => jobPlace(view, session.districtMap, first, art().tokens.walk, t, brief);
  writePlace(quiet ? "" : inWords ? wayText(placeOf(view, target.cellX, target.cellY), t) : narrow.matches ? place(true) : place(false), quiet || inWords || narrow.matches ? "" : place(true));
}
// Where it is, at the end of the line at the top. In full if the line has room for that, and never cut off: else the shorter text, if there is one.
let placeAsked = "", placeWritten = "";
function writePlace(full, brief) {
  const el = $("#objective"), stage = $("#mission-stage"), asked = [full, brief, $("#mission-kind").textContent, stage.textContent.replace(/\d/g, "0"), innerWidth, $("#mission-banner").offsetWidth > 0].join("|");
  if (asked !== placeAsked) {
    placeAsked = asked;
    placeWritten = full;
    el.hidden = !full;
    el.textContent = full;
    const cramped = () => el.scrollWidth > el.clientWidth + 1 || stage.getClientRects().length && stage.offsetHeight > 2 * parseFloat(getComputedStyle(stage).fontSize);
    if (brief && brief !== full && cramped()) { placeWritten = brief; el.textContent = brief; }
  }
  el.hidden = !placeWritten;
}

// The edge pointer. The beacon handles "where is it" when the objective is on
// screen; this handles the much more common case where it is not.
// The payoff. Without this an extraction — the thing the whole deployment is
// aimed at — looked exactly like the game freezing.
// A season ended while this player was in the world (D33). Reuses the debrief
// terminal deliberately: it is already the screen that means "your sortie is
// over, here is what it came to", and a season ending is the largest version of
// that. Sending them back to the splash silently would be indistinguishable
// from a crash.
function showSeasonRotated(e) {
  const lines = [
    ...newSeasonLines(e, session.content, session.view, session.firmId, t),
    ...standingRows(e.opened).map(([k, v, ...a]) => `${t(k).padEnd(26, ".")} ${t(v, ...a)}`),
  ];
  $("#debrief-terminal").textContent = lines.join("\n");
  boardSignature = ""; activeSignature = "";
  pinned.clear();   // those contracts went with the old city
  show("debrief");
}

function showDebrief(s) {
  const d = s.debrief;
  const ledger = s.briefing?.ledger ?? null;
  const pad = (label, value) => `${t(label).padEnd(26, ".")} ${value}`;
  const lines = [
    t(d.emergency ? "evac.emergency" : "debrief.title"), "",
    ...debriefRows(d, ledger).map(([k, v]) =>
      pad(k, v.startsWith("common.") ? t(v) : v)),
    "",
    `${t("debrief.reputation")}  ${reputationBar(ledger?.reputation ?? 0)}  ` +
      `${d.reputationDelta >= 0 ? "+" : ""}${d.reputationDelta}`,
  ];
  $("#debrief-terminal").textContent = lines.join("\n");
  pinned.clear();   // the contracts these ids named left with the sortie
  show("debrief");
}

$("#debrief-return").addEventListener("click", () => {
  session.debrief = null;
  boardSignature = ""; activeSignature = "";
  showTerminal(session.briefing);
  show("splash");
});

const onHisFeet = (view) => [1, 4].includes(ownAgent(view)?.state);
const placeOf = (view, cellX, cellY) => whereIs(view, session.districtMap, cellX, cellY, art().tokens.walk);

// What it points at: decided with each view, drawn with each frame, because the camera turns.
let arrowTo = null, wayInWords = false;
const sayTheWay = createWayInWords();
function renderObjectiveArrow(view) {
  const agent = ownAgent(view), here = agent && { x: Math.floor(agent.x / 256), y: Math.floor(agent.y / 256) };
  const inside = areaView(view), goal = inside && goalInside(view);
  const bearing = !here ? null : !inside ? objectiveBearing(view, here.x, here.y)
    : goal && { inside: goal.at, cellX: goal.x, cellY: goal.y, distance: Math.abs(goal.x - agent.areaCol) + Math.abs(goal.y - agent.areaRow) };
  arrowTo = bearing && (bearing.inside || bearing.distance > 6) && onHisFeet(view) && !renderer.inspect().rooms.kind() ? bearing : null;   // in a room there is no way to point along
}
// A compound is small and its picture is the street's, so there the arrow goes by what can be seen: its own ring is in the picture or it is not.
const IN_SIGHT = 24;
const isInSight = ({ sx, sy }) => sx > IN_SIGHT && sy > IN_SIGHT && sx < innerWidth - IN_SIGHT && sy < innerHeight - IN_SIGHT
  && !overPicture().some((b) => sx - arrowMiddle.x > b.left && sx - arrowMiddle.x < b.right && sy - arrowMiddle.y > b.top && sy - arrowMiddle.y < b.bottom);
// What of the page stands over the picture, from the arrow's middle. It changes rarely, and
// asking costs a layout.
let pageBoxes = [], pageReadAt = 0, pageFrame = null;
const fromArrow = (r) => ({ left: r.left - arrowMiddle.x, right: r.right - arrowMiddle.x, top: r.top - arrowMiddle.y, bottom: r.bottom - arrowMiddle.y });
function overPicture() {
  if (Date.now() - pageReadAt < 250) return pageBoxes;
  pageReadAt = Date.now();
  pageBoxes = [...document.querySelectorAll("#hud button, #hud .pill, #mission-banner, #down, #step:not(.nowhere), #evac, #offline, .toast, #standoff, .overlay, #minimap")].filter((el) => el.checkVisibility()).map((el) => fromArrow(el.getBoundingClientRect()));
  const top = $("#hud-top").getBoundingClientRect(), { left, right } = top;
  pageFrame = fromArrow({ left, right, top: top.top, bottom: innerHeight - Math.max(top.top, innerWidth - right) });
  return pageBoxes;
}
// A tip and the words on its inner side, as `arrowPlace` has put them.
function drawArrow(arrow, tip, label, at) {
  arrow.hidden = !at;
  if (!at) return;
  tip.style.transform = `translate(${at.tip.x}px, ${at.tip.y}px) rotate(${Math.atan2(at.tip.y, at.tip.x)}rad)`;
  label.style.left = `${at.text.x}px`;
  label.style.top = `${at.text.y}px`;
}
// The nearest guest who runs and is not in the picture (D104): at its edge, and one of them only. The arrow to the objective makes way for it.
let runnerBoxes = [], runnerSize = null;
function placeRunner(runner, aims) {
  const el = $("#guest-arrow"), label = $("#guest-label");
  runnerBoxes = [];
  if (!runner || !onHisFeet(lastView)) { el.hidden = true; return; }
  el.hidden = false;
  if (runnerSize?.at !== innerWidth) runnerSize = { at: innerWidth, width: label.offsetWidth, height: label.offsetHeight };
  const angle = angleTo({ sx: arrowMiddle.x, sy: arrowMiddle.y }, runner), him = window.__smFigure(), behind = him ? [...overPicture(), fromArrow(him)] : overPicture();
  const at = arrowPlace({ angle, radii: edgePlaces(angle, pageFrame), behind, label: runnerSize, clear: aims.map(fromMiddle) });
  drawArrow(el, $("#guest-tip"), label, at);
  const round = ({ x, y }, wide, high) => ({ left: x - wide, right: x + wide, top: y - high, bottom: y + high });
  if (at) runnerBoxes = [round(at.tip, 14, 14), round(at.text, runnerSize.width / 2, runnerSize.height / 2)];
}
const fromMiddle = ({ sx, sy }) => ({ x: sx - arrowMiddle.x, y: sy - arrowMiddle.y });
function placeArrow(aims, angle = null) {
  const place = (x, y) => (arrowTo.inside ? renderer.inAreaOnScreen(x, y) : renderer.groundOnScreen(x, y)), goal = arrowTo && place(arrowTo.cellX + 0.5, arrowTo.cellY + 0.5);
  const el = $("#objective-arrow"), own = arrowTo && !(arrowTo.inside && angle === null && isInSight(goal)) && ownAgent(lastView), label = $("#objective-distance"), him = own && window.__smFigure();
  if (own) {
    const { inside, distance } = arrowTo, walk = art().tokens.walk, time = timeText(inside ? secondsInside(lastView, distance, walk) : secondsFor(lastView, distance, walk), t), text = inside ? t(`arrow.${inside}`, time) : time;
    if (label.textContent !== text) { label.textContent = text; labelSize = null; }
    el.hidden = false;
    labelSize ??= { width: label.offsetWidth, height: label.offsetHeight };
  }
  const at = own && arrowPlace({
    angle: angle ?? angleTo(arrowTo.inside ? place(own.areaCol + 0.5, own.areaRow + 0.5) : place(own.x / 256, own.y / 256), goal),
    width: innerWidth, height: innerHeight, behind: [...overPicture(), ...runnerBoxes, ...(him ? [fromArrow(him)] : [])], label: labelSize ?? undefined,
    clear: aims.map(fromMiddle),
  });
  wayInWords = !!own && sayTheWay(!!at, Date.now());
  drawArrow(el, $("#objective-tip"), label, at || null);
}
let labelSize = null;
// For the gate: as if the objective lay that way, or placed anew where it does lie. True when there is a place for the arrow.
window.__smPointAt = (angle) => { pageReadAt = 0; if (arrowTo) placeArrow([], angle); return !!arrowTo && !$("#objective-arrow").hidden; };
const angleTo = (from, to) => Math.atan2(to.sy - from.sy, to.sx - from.sx);

// Portrait glyphs stand in until there is art. The point of the cover shop is
// that you can SEE what you paid for, so a placeholder that changes with the
// disguise is worth more than a blank square.

let buildingSignature = "";
let inSince = null;              // when he went in; 0: he is outside; null: nobody has looked yet
const doorMs = art().tokens.walk.doorSeconds * 1000;
// S16 8d. The counter-play needs a control or it does not exist for a player:
// the mechanism was fully testable and completely unreachable until this.
function renderJunction(view) {
  const btn = $("#cut-btn");
  const j = cuttableJunction(view);
  btn.hidden = !j;
  btn.dataset.junctionId = j ? String(j.id) : "";
}

// S16 8k. The third credential source was written, tested, and unreachable —
// no command and no control. Both halves exist now.
function renderLift(view) {
  const btn = $("#lift-btn");
  const g = liftableGuard(view);
  btn.hidden = !g;
  btn.dataset.patrolId = g ? String(g.id) : "";
}

// S17 mission areas. The BEGIN button is the threshold; inside, the three
// indoor actions appear by adjacency (the same decisions the models file
// tests headlessly). The canvas fades briefly on the mode flip so entering
// reads as going somewhere, not as the map glitching.
let wasInsideArea = false;
function renderArea(view) {
  const begin = beginMission(view);
  const btn = $("#begin-btn");
  btn.hidden = !begin;
  if (begin) btn.textContent = t(begin.labelKey);

  const inside = !!areaView(view);
  if (inside !== wasInsideArea) {
    wasInsideArea = inside;
    // A pan is an offset from the thing being followed, and crossing the
    // threshold changes that thing completely — carrying the offset over would
    // open the compound looking at a wall.
    renderer?.recentre();
    clearMark();
    $("#recentre").hidden = true;
    const canvas = $("#view");
    canvas.classList.remove("area-fade");
    void canvas.offsetWidth;               // restart the animation
    canvas.classList.add("area-fade");
  }
  // The street chrome makes no sense indoors: the radar shows a city you are
  // not standing in, and the compound has no board to walk to.
  $("#minimap").style.display = inside ? "none" : "";
  const acts = areaActions(view);
  $("#exit-area-btn").hidden = !acts.exit;
  $("#takedown-btn").hidden = !acts.takedown;
  $("#hack-btn").hidden = !acts.hack;
}

// The room behind the menu: as long as the menu is open, and never over an encounter in the street (IN-5).
// It is as large as the page leaves room for: a menu that grows or a button that comes moves it over.
const OVER_ROOM = "#hud button, #hud-top .pill, #mission-banner, #evac, #offline, #minimap, #building", DOOR_LINE = { two: 44, one: 22, wide: 180 };
function overRoom() {
  const boxes = [...document.querySelectorAll(OVER_ROOM)].filter((el) => !el.closest(".overlay") && el.checkVisibility()).map((el) => boxOf(el));
  // Messages come and go, and the room does not hop for each: one has its place kept, under his gait and his weapons.
  // It is one row where a menu stands at the right edge or the ship's clock above it, if there is the width, elsewhere on a phone two.
  const has = (name) => $("#app").classList.contains(name), one = has("menu-aside") || has("pane-tight") && !$("#evac").hidden, line = boxOf($("#notices"));
  const right = has("menu-aside") ? Math.min(line.right, line.left + DOOR_LINE.wide) : boxOf($("#hud-left")).right, high = one && right - line.left >= DOOR_LINE.wide ? DOOR_LINE.one : DOOR_LINE.two;
  const pane = $("#cityinfo").hidden ? "#building" : "#cityinfo";
  return [...boxes, placeOfPane($(pane)), { ...line, right, bottom: line.top + high }].map((b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, Math.round(v)])));
}
let roomAs = "", roomReadAt = 0;
function renderRoom(view) {
  const kind = view.inside && !$("#building").hidden && !view.standoff ? buildingRole(view.inside.kind) : null;
  if (roomAs.startsWith(`${kind}:${arranged}:`) && (!kind || Date.now() - roomReadAt < 250)) return;
  roomReadAt = Date.now();
  $("#app").classList.toggle("in-room", !!kind);
  const boxes = kind ? overRoom() : [], as = `${kind}:${arranged}:${JSON.stringify(boxes)}`;
  if (as === roomAs) return;
  roomAs = as;
  if (!renderer.showRoom(kind, boxes)) return;
  // He is let in slowly and is out at once.
  const canvas = $("#view");
  canvas.classList.remove("area-fade");
  if (kind) { void canvas.offsetWidth; canvas.classList.add("area-fade"); }
}

function renderBuilding(view) {
  // The "go inside" button appears only when standing on a door.
  const enter = $("#enter-btn");
  enter.hidden = !view.atDoor || !!view.inside || !!areaView(view);

  const panel = $("#building");
  if (!view.inside) {
    if (!panel.hidden) { panel.hidden = true; if (byKey && focusIsLost()) focusOn("#view"); }
    inSince = 0;
    buildingSignature = "";
    dialogResponse = null;
    return;
  }
  // He goes through the door first (scene.js). Back from another tab he has been in for long.
  inSince ??= -1e9;
  if (!inSince) inSince = performance.now();
  if (performance.now() - inSince < doorMs) return;
  const agent = ownAgent(view);
  const district = view.districts.find((d) => d.id === view.inside.districtId);
  const payload = payloadForBuilding(session.content, view.inside, district?.heatBand ?? 0);
  const owned = view.firm?.upgrades ?? [];
  const rows = overlayRows(payload, !!view.night, owned, view.bank ?? 0);
  // The bank is part of the signature: affordability greys rows, so a balance
  // change must re-render the list (and only then — see boardSignature).
  const signature = `${view.inside.id}:${payload?.quiet ? 1 : 0}:${rows.length}:${agent?.disguiseId ?? 0}:${view.bank ?? 0}:${view.night ? 1 : 0}:${owned}`;
  if (panel.hidden) { panel.hidden = false; if (byKey) focusOn(panel); }
  // The greeting line doubles as the NPC's mouth (playtest 8): for a few
  // seconds after a refusal it carries the in-character answer, then falls
  // back to the greeting. Runs every frame, BEFORE the rebuild early-return,
  // because the response must appear without the list rebuilding.
  // S09: while a wait is in progress the greet line IS the state — without
  // this, choosing "until nightfall" looked like a button that did nothing.
  // WD-2: the countdown makes the wait legible — minutes to nightfall,
  // engine-computed (view.ticksUntilNight), ticking down in the greet line.
  const nightEta = Math.ceil((view.ticksUntilNight ?? 0) / 10);
  const nightClock = `${Math.floor(nightEta / 60)}:${String(nightEta % 60).padStart(2, "0")}`;
  $("#building-greet").textContent =
    agent?.waitUntilDark
      ? `${t("toast.waitingForDark")} · ${nightClock}`
      : dialogResponse && Date.now() < dialogResponse.until
        ? t(dialogResponse.key)
        : (payload ? t(payload.quiet ? payload.quietKey : payload.greetKey) : "");
  if (dialogResponse && Date.now() >= dialogResponse.until) dialogResponse = null;
  if (signature === buildingSignature) return;    // do not rebuild under the cursor
  buildingSignature = signature;

  // D47: the portrait is composed from feature layers, so a disguise is a DIFF
  // on the stack rather than a different picture. That is what makes the Cover
  // Shop legible — the moustache changes and the person does not.
  const disguiseId = agent?.disguiseId ?? 0;
  const disguise = disguiseFor(session.content, disguiseId);
  const canvas = $("#portrait");
  // S09: a cubby has no person in it — no portrait to compose.
  canvas.hidden = payload?.portrait === null;
  if (!canvas.hidden) {
    try {
      drawPortrait(canvas.getContext("2d"), disguiseId, canvas.width);
    } catch (err) {
      fatal("portrait", err);
    }
  }
  canvas.title = disguise ? t(disguise.key) : "";
  $("#building-title").textContent = t(
    view.inside.kind === 0 ? "building.informant"
      : view.inside.kind === 1 ? "building.market"
        : view.inside.kind === 3 ? "building.cubby" : "building.coverShop");

  const list = $("#building-options"), focusBack = heldFocus(list);
  list.textContent = "";
  for (const row of rows) {
    const li = document.createElement("li");
    const label = document.createElement("span");
    label.textContent = t(row.key);
    if (row.noteKey) {                               // what it does, before he pays for it (Q109)
      const note = document.createElement("div");
      note.className = "opt-note";
      note.textContent = t(row.noteKey);
      label.appendChild(note);
    }
    li.appendChild(label);
    if (row.owned) {
      const have = document.createElement("span");
      have.className = "tag owned";
      have.textContent = t("shop.owned");
      li.appendChild(have);
      list.appendChild(li);
      continue;
    }
    if (row.cost > 0) {
      const cost = document.createElement("span");
      cost.className = "cost";
      cost.textContent = `${row.cost}`;
      li.appendChild(cost);
    }
    const go = document.createElement("button");
    go.textContent = t(row.kind === "buy" ? "shop.buy" : "common.confirm");
    // A row the bank cannot cover is visibly out of reach, not a button that
    // silently does nothing (playtest 5: every refusal read as a dead click).
    if (row.short) {
      go.disabled = true;
      li.classList.add("unaffordable");
      const lacks = document.createElement("div");
      lacks.className = "opt-note";
      lacks.textContent = t("shop.short", row.short);
      label.appendChild(lacks);
    }
    go.addEventListener("click", () => {
      const a = ownAgent(session.view);
      if (!a) return;
      if (row.kind === "buy") session.send({ type: 37, agentId: a.id, itemIdx: row.idx });
      else session.send({ type: 36, agentId: a.id, optionIdx: row.idx });
    });
    li.appendChild(go);
    list.appendChild(li);
  }
  focusBack();
}

// PLAYTEST 13 (finding 2). The options are REAL commands that already existed,
// not new mechanics — the defect was that a captured player had no way to learn
// any of them. Rebuilt only when the situation changes, for the playtest-5
// reason: a list rebuilt every tick destroys its own buttons between mousedown
// and mouseup, and the click never lands.
let capturedSignature = "";
// Beside PAY BAIL, and one element for good: a patrol comes and goes, and neither the buttons nor
// what a screen reader listens to may be built anew for that. It has its room from the start, so
// that no button slides away under a finger.
const doorNote = Object.assign(document.createElement("div"), { id: "captured-door", role: "status" });
const DOOR_REASONS = { patrolAtDoor: "captured.patrolAtDoor", hotAtDoor: "captured.hotAtDoor" };
const doorText = (sit) => Object.keys(DOOR_REASONS).filter((why) => sit[why]).map((why) => t(DOOR_REASONS[why])).join(" ");
function writeDoor(sit) {
  const text = sit?.canBail ? doorText(sit) : "";
  if (doorNote.textContent !== text) doorNote.textContent = text;
}
function keepRoomForDoor(canBail) {
  const was = doorNote.textContent;
  doorNote.style.minHeight = "";
  if (!canBail) return;
  doorNote.textContent = doorText({ patrolAtDoor: true, hotAtDoor: true });
  doorNote.style.minHeight = `${doorNote.getBoundingClientRect().height}px`;
  doorNote.textContent = was;
}
function renderCaptured(view) {
  const panel = $("#captured");
  const sit = captureSituation(view);
  if (!sit) {
    if (!panel.hidden) { panel.hidden = true; if (byKey && focusIsLost()) focusOn("#view"); }
    capturedSignature = "";
    writeDoor(null);
    return;
  }
  // On the panel, not on its first button: Enter was perhaps meant for something else.
  if (panel.hidden) { panel.hidden = false; if (byKey) focusOn(panel); }
  const signature = `${sit.heldCount}:${sit.bailCost}:${sit.canBail}:${sit.canRedrop}:${sit.redropCost}:${sit.canPullOut}:${sit.evacRunning}`;
  if (signature === capturedSignature) { writeDoor(sit); return; }
  capturedSignature = signature;

  $("#captured-where").textContent = sit.cellX >= 0
    ? t("captured.where", placeText(placeOf(view, sit.cellX, sit.cellY), t))
    : t("captured.whereUnknown");

  const list = $("#captured-options"), focusBack = heldFocus(list);
  list.textContent = "";
  // `noteArgs` because not every price is money: the redrop is paid in
  // standing, which must NOT render in the cost chip — that chip is coloured
  // against the bank, and a reputation number sitting in it reads as currency
  // the player could check their balance for.
  const option = (labelKey, noteKey, enabled, cost, onGo, noteArgs = []) => {
    const li = document.createElement("li");
    const text = document.createElement("div");
    const label = document.createElement("div");
    label.className = "opt-label";
    label.textContent = t(labelKey);
    const note = document.createElement("div");
    note.className = "opt-note";
    note.textContent = t(noteKey, ...noteArgs);
    text.append(label, note);
    li.appendChild(text);
    if (cost > 0) {
      const c = document.createElement("span");
      c.className = "cost";
      c.textContent = String(cost);
      li.appendChild(c);
    }
    const go = document.createElement("button");
    go.textContent = t("common.confirm");
    go.disabled = !enabled;
    if (!enabled) li.classList.add("unaffordable");
    go.addEventListener("click", onGo);
    li.appendChild(go);
    list.appendChild(li);
    return { text, go };
  };

  const held = (view.agents ?? []).find((a) => a.state === 3);
  const bail = option("captured.bail", view.bank > 0 ? "captured.bailNote" : "captured.bailBroke", sit.canBail, sit.bailCost, () => {
    if (held) session.send({ type: 33, agentId: held.id, firmId: session.firmId });
  });
  bail.text.after(doorNote);
  bail.go.setAttribute("aria-describedby", doorNote.id);
  keepRoomForDoor(sit.canBail);
  // Q48: bring in a replacement without leaving the field. Listed second
  // because it is the middle option — bail gets THIS operative back, the redrop
  // gets you a different one, pulling out gets you neither and banks the cache.
  option("captured.redrop", "captured.redropNote", sit.canRedrop, 0,
    () => session.send({ type: 14, firmId: session.firmId }), [sit.redropCost]);
  // D51: folding with everyone in custody is allowed, and the prisoner becomes
  // a recovery job on the next drop-in. That IS "bring in another agent" — it
  // just goes through the debrief, and nothing ever said so.
  option("captured.pullOut", "captured.pullOutNote",
    sit.canPullOut, 0, () => session.send({ type: 11, firmId: session.firmId }));
  if (sit.evacRunning) {
    const li = document.createElement("li");
    li.textContent = t("captured.evacRunning");
    list.appendChild(li);
  }
  focusBack();
}

let choseByHand = -1;    // the standoff in which a weapon gave the answer
function renderStandoff(view) {
  const panel = $("#standoff");
  if (!view.standoff) { panel.hidden = true; return; }
  if (panel.hidden) {
    // Ten seconds to answer: whatever he was reading goes away. A finger that was on its
    // way to something else must not answer for him.
    $("#cityinfo").hidden = true;
    if (byKey && focusIsLost()) focusOn("#view");
    panel.inert = true;
    setTimeout(() => { panel.inert = false; }, 400);
  }
  if (panel.hidden) pageReadAt = 0;
  panel.hidden = false;
  const armed = view.rivals?.find((r) => r.id === view.standoff.rivalAgentId)?.drawn;
  $("#standoff-who").textContent = t(armed ? "standoff.whoArmed" : "standoff.who",
    firmLabel(session.content, view, view.standoff.rivalFirmId, t), view.standoff.rivalReputation);
  const pct = Math.max(0, Math.min(100, (view.standoff.ticksLeft / 100) * 100));
  $("#standoff-timer span").style.width = `${pct}%`;
  // One answer each: a second press could only be refused.
  const answer = standoffAnswer(view, choseByHand);
  say("#standoff-answer", answer && { key: answer.key, args: answer.args.map((k) => t(k)) });
  for (const b of panel.querySelectorAll("[data-choice]")) {
    b.disabled = !!answer;
    b.setAttribute("aria-pressed", String(answer?.choice === Number(b.dataset.choice)));
  }
}

function renderEvac(view) {
  const panel = $("#evac");
  const evac = evacDisplay(view);
  if (!evac) { panel.hidden = true; return; }
  panel.hidden = false;
  $("#evac-eta").textContent = t("evac.eta", evac.seconds);
  $("#evac-note").textContent = t(evac.noteKey);
  $("#evac-cancel").hidden = !cancelEvacCommand(view, session.firmId);
}

// ── Short messages ────────────────────────────────────────────────────────
// toasts.js says which are up; how many there is room for, the height of the screen.
const toasts = createToasts(), toastEls = new Map();
let toastTimer = null;
const toastRoom = () => (innerHeight <= 480 || stepShown ? 1 : 2);
function addToast(text, alarm) {
  toasts.add(text, alarm, toastRoom(), Date.now());
  showToasts();
}
// With a weapon in his hand somebody he can hit may stand where they would be; and in a low
// window a pane in the dock pushes them up as far as himself.
let placedAt = 0;
const boxAround = ({ sx, sy }, tall) => ({ left: sx - tall * 0.4, right: sx + tall * 0.4, top: sy - tall * 0.7, bottom: sy + tall * 0.7 });
function placeToasts(targets = null) {
  placedAt = Date.now();
  const dock = $("#dock"), him = lastView && ownAgent(lastView) ? window.__smFigure?.() : null;
  if (!him || !toastEls.size) { dock.dataset.toasts = PLACES[0]; return; }
  const people = targets ?? renderer.overlay().aims.map((a) => boxAround(a, him.bottom - him.top));
  const fixed = [...document.querySelectorAll("#hud button, #evac, #standoff, #mission-banner, #down, .overlay, #hud .pill, #minimap")].filter((el) => el.checkVisibility()).map((el) => el.getBoundingClientRect());      // not the advice: it makes way for a message (placeStep)
  // The line about the connection stands on top of them, and goes where they push it.
  const boxes = PLACES.map((at) => { dock.dataset.toasts = at; return ["#toasts", "#offline"].map((id) => $(id).getBoundingClientRect()); });
  dock.dataset.toasts = placeFor(boxes, [him, ...people, ...fixed]);
}
window.__smPlaceToasts = placeToasts;      // for the gate: with targets where it says
window.__smSay = (text) => addToast(text, false);                // for the gate: a message when it is wanted
window.__smHush = () => { toasts.clear(); showToasts(); };      // for the gate: what was said is read
function showToasts() {
  const { shown, next } = toasts.at(toastRoom(), Date.now());
  for (const [id, el] of toastEls) if (!shown.some((x) => x.id === id)) { el.remove(); toastEls.delete(id); }
  let added = false;
  for (const { id, text, alarm } of shown) {
    if (toastEls.has(id)) continue;
    added = true;
    const el = document.createElement("div");
    el.className = `toast${alarm ? " alarm" : ""}`;
    el.textContent = text;
    toastEls.set(id, $("#toasts").appendChild(el));
    pageReadAt = 0;
  }
  placeToasts();
  if (stepShown && added) placeStep();         // at once, and not with the next look round
  clearTimeout(toastTimer);
  if (next !== null) toastTimer = setTimeout(showToasts, next);
}

// ── Input: tap to move, double-tap to hurry (S12 touch model) ─────────────
let lastTap = 0;
$("#view").addEventListener("pointerdown", (ev) => {
  // The RIGHT button drags the camera (playtest 13, finding 3) and must never
  // also be a move order. `pointerdown` fires for every button, so without this
  // the old handler was already routing right-clicks into the engine.
  if (ev.button === 2) { startPan(ev); return; }
  if (!renderer) return;
  clearMark();
  // A finger is an order when it is lifted, because it may be the first of two. (It used
  // to be one at once, and every pinch began with a walk.)
  if (ev.pointerType === "touch") { fingerDown(ev); return; }
  tapAt(ev);
});
function tapAt(ev) {
  const agent = ownAgent(session.view);
  if (!agent) return;
  const rect = $("#view").getBoundingClientRect();
  // A marked target is under the finger: that is a shot, not a walk.
  const target = targetUnder(overlayNow().aims, ev.clientX - rect.left, ev.clientY - rect.top);
  if (target) { fireAt(target); return; }
  const cell = renderer.screenToCell(ev.clientX - rect.left, ev.clientY - rect.top);
  if (!cell) return;
  const now = Date.now();
  const isDouble = now - lastTap < 300;
  lastTap = now;
  // With a weapon drawn nobody hurries; the engine would only refuse it.
  if (isDouble && !agent.drawn) session.send({ type: 21, agentId: agent.id, stance: 2 });
  // S17: indoors the tap is an AREA cell — same command, compound
  // coordinates, and no kerb-lane hint (a compound has no kerbs).
  if (areaView(session.view)) {
    const ac = renderer.screenToAreaCell(ev.clientX - rect.left, ev.clientY - rect.top);
    if (ac) session.send({ type: 20, agentId: agent.id, cellX: ac.x, cellY: ac.y });
    return;
  }
  // The tap's sub-cell position picks the walking position (playtest 9):
  // tap by the kerb and the operative takes that sidewalk. The engine still
  // receives only the cell — it is cell-granular by doctrine.
  renderer.setMoveHint({ dx: cell.fx - 0.5, dz: cell.fz - 0.5 });
  session.send({ type: 20, agentId: agent.id, cellX: cell.x, cellY: cell.y });
}

// ── Zoom (playtest 6): wheel on desktop, pinch on touch, buttons for both ──
// All three end on one of the steps in the tokens (zoom.js).
const wheel = createWheel();
$("#view").addEventListener("wheel", (ev) => {
  if (!renderer) return;
  ev.preventDefault();
  const step = wheel(ev, Date.now());
  if (step) renderer.zoomStep(step);
}, { passive: false });
$("#zoom-in").addEventListener("click", () => renderer?.zoomStep(-1));
$("#zoom-out").addEventListener("click", () => renderer?.zoomStep(1));

// ── Free look: hold the right button and drag (playtest 13, finding 3) ─────
// The camera stops following the operative while panned, and a recentre button
// appears the moment it does — a camera that has silently stopped following is
// indistinguishable from an operative who has stopped moving, which is exactly
// the class of ambiguity this client has been burned by before.
let panning = null;
function startPan(ev) {
  panning = { x: ev.clientX, y: ev.clientY };
  // Capture keeps the drag alive when the cursor leaves the canvas, but it
  // THROWS for a pointer id the element does not own — and a throw here takes
  // the whole pointerdown handler with it, which would also kill tap-to-move.
  // The pan works without capture; it just ends at the canvas edge.
  try { $("#view").setPointerCapture?.(ev.pointerId); } catch { /* not captured */ }
  ev.preventDefault();
}
$("#view").addEventListener("contextmenu", (ev) => ev.preventDefault());
$("#view").addEventListener("pointermove", (ev) => {
  if (panning && renderer) {
    renderer.panByPixels(ev.clientX - panning.x, ev.clientY - panning.y);
    panning = { x: ev.clientX, y: ev.clientY };
    $("#recentre").hidden = !renderer.isPanned();
  }
});
for (const type of ["pointerup", "pointercancel", "pointerleave"]) {
  $("#view").addEventListener(type, (ev) => { if (ev.button === 2 || panning) panning = null; });
}
// The pixel look (D75): off until asked for, remembered on this browser.
const pixelLook = () => pixelLookOn(localStorage.getItem("sm_pixel_look"));
function labelPixelLook() {
  $("#pixel-look").textContent = t(pixelLook() ? "settings.pixelOn" : "settings.pixelOff");
  $("#pixel-look").setAttribute("aria-pressed", String(pixelLook()));
}
labelPixelLook();
$("#pixel-look").addEventListener("click", () => {
  localStorage.setItem("sm_pixel_look", pixelLook() ? "0" : "1");
  renderer?.setPixelLook(pixelLook());
  labelPixelLook();
});
// Q74: rain is a setting, on by default but for phones. It changes the picture only.
const rainLook = () => (localStorage.getItem("sm_rain") ?? (matchMedia("(pointer: coarse)").matches ? "0" : "1")) === "1";
function labelRain() {
  $("#rain-look").textContent = t(rainLook() ? "settings.rainOn" : "settings.rainOff");
  $("#rain-look").setAttribute("aria-pressed", String(rainLook()));
}
labelRain();
$("#rain-look").addEventListener("click", () => {
  localStorage.setItem("sm_rain", rainLook() ? "0" : "1");
  renderer?.setRain(rainLook());
  labelRain();
});
$("#rot-left").addEventListener("click", () => renderer?.rotateBy(-1));
$("#rot-right").addEventListener("click", () => renderer?.rotateBy(1));
$("#recentre").addEventListener("click", () => {
  renderer?.recentre();
  $("#recentre").hidden = true;
});

// The page can be zoomed like any other (S12). On the picture two fingers are the game's own
// zoom; once the page is enlarged they are the browser's there too, or nobody could get back
// from a picture that fills the screen.
visualViewport?.addEventListener("resize", () => root.classList.toggle("enlarged", visualViewport.scale > 1.01));

// ── Fingers ───────────────────────────────────────────────────────────────
// One finger, lifted near where it came down: a tap. Two: the picture is stretched
// between them while they are down and goes to the nearest step when they are gone, and
// moving them both drags the city, as the right button does.
const TAP_SLIP = 24, DRAG_FROM = 20;
const fingers = new Map();            // pointerId -> { x, y }
let gesture = null;                   // { apart, mid, dragging } while two are down
let single = null;                    // the finger that may still be a tap
const between = () => {
  const [a, b] = [...fingers.values()];
  return { apart: Math.hypot(a.x - b.x, a.y - b.y), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
};
function fingerDown(ev) {
  fingers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
  single = fingers.size === 1 ? { id: ev.pointerId, x: ev.clientX, y: ev.clientY } : null;
  if (fingers.size === 2) gesture = { ...between(), dragging: false };
}
$("#view").addEventListener("pointermove", (ev) => {
  if (!fingers.has(ev.pointerId)) return;
  fingers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
  if (fingers.size !== 2 || !gesture || !renderer) return;
  const { apart, mid } = between();
  if (gesture.apart > 0 && apart > 0) renderer.zoomBy(gesture.apart / apart);
  gesture.apart = apart;
  const moved = { x: mid.x - gesture.mid.x, y: mid.y - gesture.mid.y };
  if (!gesture.dragging && Math.hypot(moved.x, moved.y) < DRAG_FROM) return;
  if (gesture.dragging) {
    renderer.panByPixels(moved.x, moved.y);
    $("#recentre").hidden = !renderer.isPanned();
  }
  gesture.dragging = true;
  gesture.mid = mid;
});
for (const type of ["pointerup", "pointercancel"]) {
  $("#view").addEventListener(type, (ev) => {
    if (!fingers.delete(ev.pointerId)) return;
    if (gesture && fingers.size < 2) { gesture = null; renderer?.settleZoom(); }
    if (type === "pointerup" && single?.id === ev.pointerId
      && Math.hypot(ev.clientX - single.x, ev.clientY - single.y) <= TAP_SLIP) tapAt(ev);
    single = null;
  });
}

// ── The keyboard ──────────────────────────────────────────────────────────
// Letters are printed only where there is a keyboard: a mouse says so, and so does the first
// key that is pressed. On a button only where there is room for one (keyhints.js).
if (matchMedia("(hover: hover) and (pointer: fine)").matches) root.classList.add("keys");
function printKeys() {
  for (const [, print, selector] of PRINTED) {
    for (const el of document.querySelectorAll(selector)) {
      el.dataset.key = print;
      el.setAttribute("aria-keyshortcuts", print);
    }
  }
  for (const [id, textKey] of [["#sound-note", "keys.sound"], ["#step-keys", "keys.list"]]) $(id).dataset.key = SHORTCUTS.find((s) => s.textKey === textKey).keys[0][1];
}
printKeys();
function buildKeyList() {
  const host = $("#key-list"), title = document.createElement("h3"), list = document.createElement("ul");
  title.textContent = t("keys.title");
  list.className = "city-rows";
  for (const { keys, textKey } of SHORTCUTS) {
    const li = document.createElement("li"), what = document.createElement("span"), caps = document.createElement("span");
    what.textContent = t(textKey);
    for (const [, print] of keys) caps.appendChild(document.createElement("kbd")).textContent = print;
    li.append(what, caps);
    list.appendChild(li);
  }
  host.append(title, list);
}
buildKeyList();

// ── The mark of the arrow keys, and the target of Tab (D86/Q145) ──────────
// They are there while the picture has the focus, so that Enter always means what can be
// seen. What they send is what a tap sends.
const keyMark = createKeyMark(), HELD_KEY_MS = 90;
let chosen = null, markedAt = 0;
const canMark = () => !$("#world").hidden && ownAgent(session.view)?.state === 1;
function choose(at) { chosen = at; renderer?.chooseTarget(at); }
function clearMark() {
  if (!keyMark.cell && !chosen) return false;
  keyMark.clear();
  renderer?.setMark(null);
  choose(null);
  return true;
}
$("#app").addEventListener("focusin", (ev) => { if (ev.target !== $("#view")) clearMark(); });
function moveMark(ev) {
  if (!canMark() || !renderer) return false;
  if (ev.repeat && performance.now() - markedAt < HELD_KEY_MS) return true;
  markedAt = performance.now();
  const view = session.view, own = ownAgent(view), inside = areaView(view)?.area;
  focusOn("#view");
  choose(null);
  renderer.setMark(keyMark.press(ev.key, {
    from: inside ? { x: own.areaCol, y: own.areaRow } : { x: Math.floor(own.x / 256), y: Math.floor(own.y / 256) },
    quarter: renderer.quarter(), width: inside?.width ?? view.size, height: inside?.height ?? view.size,
    open: inside ? openIn(inside.tiles, inside.width) : openIn(session.tiles, view.size),
  }));
  return true;
}
function goToMark() {
  if (!canMark()) return false;
  const own = ownAgent(session.view), { cell } = keyMark;
  if (chosen) {
    const target = overlayNow().aims.find((a) => a.at === chosen);
    if (target) fireAt(target);
    return true;
  }
  if (!cell) return false;
  if (!areaView(session.view)) renderer.setMoveHint(null);
  session.send({ type: 20, agentId: own.id, cellX: cell.x, cellY: cell.y });
  clearMark();
  return true;
}
// Only from the picture, or from the weapon he has just drawn; past the last one Tab goes on
// to the buttons.
function nextTarget(ev) {
  const focus = document.activeElement;
  if (!canMark() || !(focusIsLost() || focus === $("#view") || focus.closest("#hand"))) return false;
  const targets = renderer?.targets() ?? [], to = targetAfter(targets, chosen, ev.shiftKey);
  if (!targets.length || to === null) { choose(null); return false; }
  focusOn("#view");
  clearMark();
  choose(to);
  return true;
}
function moveRow(key) {
  const rows = [...$("#zone-districts").children], at = rows.indexOf(document.activeElement);
  const to = rowAfter(key, at < 0 ? rows.findIndex((li) => li.className === "recommended") - (key === "ArrowDown" ? 1 : -1) : at, rows.length);
  if (to === null) return false;
  rows[to].focus();
  return true;
}
// What a key does that has no button. True when it has done it.
const ACTS = {
  mark: (ev) => ($("#dropzone").hidden ? moveMark(ev) : moveRow(ev.key)),
  go: goToMark,
  away: clearMark,
  target: nextTarget,
  sound: () => { addToast(t(sound.toggle() ? "settings.soundOn" : "settings.soundOff")); return true; },
  list() {
    if ($("#splash").hidden && $("#world").hidden) return false;
    openCity("settings");
    $("#key-list").scrollIntoView();
    return true;
  },
};
// The standoff is shut for a moment for a finger on its way to something else; its keys mean
// nothing else, and he has ten seconds.
const canPress = (el) => !el.disabled && [null, "standoff"].includes(el.closest("[inert]")?.id ?? null) && el.checkVisibility();
document.addEventListener("keydown", (ev) => {
  if (ev.defaultPrevented) return;
  const focus = document.activeElement;
  if (isTaken(ev.key, focus && focus !== document.body ? { tag: focus.tagName, type: focus.type, role: focus.getAttribute("role"), pane: !!focus.closest(".overlay") } : null)) return;
  const hit = shortcutFor(ev);
  if (!hit) return;
  root.classList.add("keys");
  printHints();
  if (ev.repeat && hit.act !== "mark" && !/zoom/.test(hit.selector ?? "")) return;
  if (hit.act && ACTS[hit.act](ev)) { ev.preventDefault(); return; }
  if (!hit.selector) return;
  const button = [...document.querySelectorAll(hit.selector)].find(canPress);
  if (!button) return;
  ev.preventDefault();
  button.click();
});
$("#city-tabs").addEventListener("keydown", (ev) => {
  const tabs = [...ev.currentTarget.children], to = tabAfter(ev.key, tabs.indexOf(document.activeElement), tabs.length);
  if (to === null) return;
  ev.preventDefault();
  tabs[to].click();
  tabs[to].focus();
});

// The drop-in flow. The first build sent cellX:-1 straight to the engine,
// which is always "unlandable" — the button did nothing and said nothing
// (playtest 1). Now: ask for zones, let the player choose, auto-pick on the
// 15-second timeout exactly as the design describes.
let zoneTimer = null;
$("#drop-in").addEventListener("click", () => {
  sentBack = null;
  show("dropzone");
  askForZones();
});
$("#zone-back").addEventListener("click", () => show("splash"));

function deployAt(zone) {
  if (!zone) return;
  clearInterval(zoneTimer);
  landingAsked = true;
  $("#zone-hint").textContent = t("dropzone.landing");
  session.send({ type: 10, firmId: session.firmId, cellX: zone.cellX, cellY: zone.cellY });
}

function showZonePicker() {
  clearTimeout(zonesLate);
  $("#dropzone").classList.remove("waiting");
  const canvas = $("#zone-map");
  const ctx = canvas.getContext("2d");
  const size = session.view?.size ?? 64;
  const px = canvas.width / size;
  // This is the THIRD surface that draws the world's tiles, and it kept its own
  // copy of the palette until 8d — the 7a-4 guard scanned scene.js, minimap.js
  // and terrain3d.js and never looked here. Same lesson, one file wider: a
  // guard only protects what it reads.
  const T = terrain();
  ctx.fillStyle = T.backdrop;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (session.tiles) {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        ctx.fillStyle = T.tiles[session.tiles[y * size + x]] ?? T.unknown;
        ctx.fillRect(x * px, y * px, px + 0.5, px + 0.5);
      }
    }
  }
  for (const z of session.dropZones ?? []) {
    ctx.fillStyle = mark("dropZone");
    ctx.fillRect(z.cellX * px - 1, z.cellY * px - 1, px + 2, px + 2);
  }
  if (session.autoZone) {
    ctx.strokeStyle = mark("dropZoneAuto"); ctx.lineWidth = 2;
    ctx.strokeRect(session.autoZone.cellX * px - 3, session.autoZone.cellY * px - 3, px + 6, px + 6);
  }
  // Where a drop lands (playtest 10): the HQ emblem at the safehouse of each district's
  // pick. No promise: the server does not say when somebody is near it (S11), and the
  // line beside the list says "or near it".
  const drawLanding = (lx, ly) => {
    ctx.strokeStyle = mark("ownHq"); ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(lx * px + px / 2, ly * px + px / 2, Math.max(4, px), 0, Math.PI * 2);
    ctx.stroke();
  };
  for (const p of session.zonePicks ?? []) drawLanding(p.landingX, p.landingY);
  if (session.autoLanding) drawLanding(session.autoLanding.cellX, session.autoLanding.cellY);

  // The district list: choosing between 240 identical squares is not a choice.
  const list = $("#zone-districts");
  list.textContent = "";
  for (const d of districtChoices(session.zoneDistricts)) {
    const li = document.createElement("li");
    if (session.autoZone && d.id === session.autoZone.districtId) li.className = "recommended";
    const left = document.createElement("div");
    const name = document.createElement("div");
    name.textContent = t(d.traitKey);
    const meta = document.createElement("div");
    meta.className = "meta";
    const automatic = session.autoZone && d.id === session.autoZone.districtId;
    meta.textContent = [`${d.contracts} ${t("dropzone.contracts")}`, ...(automatic ? [t("dropzone.automatic")] : [])].join(" · ");
    left.append(name, meta);
    const right = document.createElement("span");
    right.className = HEAT_CLASSES[d.heatBand ?? 0];
    right.textContent = t(d.heatKey);
    li.append(left, right);
    li.tabIndex = 0;
    li.setAttribute("role", "button");
    li.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); li.click(); }
    });
    li.addEventListener("click", () => {
      // The server's own pick for the district. If somebody is near its door he lands at
      // another one in the district, and the picture goes by his HQ in the view.
      const pick = (session.zonePicks ?? []).find((p) => p.districtId === d.id);
      const inDistrict = (session.dropZones ?? []).filter((z) => z.districtId === d.id);
      deployAt(pick ?? inDistrict[Math.floor(inDistrict.length / 2)] ?? session.autoZone);
    });
    list.appendChild(li);
  }

  if (byKey) focusOn($("#zone-districts .recommended") ?? list.firstElementChild);

  let left = 15;
  const hint = $("#zone-hint");
  hint.textContent = `${t("dropzone.auto")} (${left})`;
  clearInterval(zoneTimer);
  zoneTimer = setInterval(() => {
    left -= 1;
    hint.textContent = `${t("dropzone.auto")} (${left})`;
    if (left <= 0) deployAt(session.autoZone ?? (session.dropZones ?? [])[0]);
  }, 1000);
}

$("#zone-map").addEventListener("pointerdown", (ev) => {
  const canvas = $("#zone-map");
  const rect = canvas.getBoundingClientRect();
  const size = session.view?.size ?? 64;
  const cx = Math.floor((ev.clientX - rect.left) / rect.width * size);
  const cy = Math.floor((ev.clientY - rect.top) / rect.height * size);
  // Snap to the nearest offered zone: a pixel-perfect tap on a 64-grid scaled
  // into a phone screen is not a reasonable thing to ask of anyone.
  let best = null, bestD = Infinity;
  for (const z of session.dropZones ?? []) {
    const d = Math.abs(z.cellX - cx) + Math.abs(z.cellY - cy);
    if (d < bestD) { bestD = d; best = z; }
  }
  if (best && bestD <= 6) deployAt(best);
});
$("#lift-btn").addEventListener("click", () => {
  const a = ownAgent(session.view);
  const id = Number($("#lift-btn").dataset.patrolId);
  if (a && Number.isInteger(id)) session.send({ type: 44, agentId: a.id, patrolId: id });
});

$("#cut-btn").addEventListener("click", () => {
  const a = ownAgent(session.view);
  const id = Number($("#cut-btn").dataset.junctionId);
  if (a && Number.isInteger(id)) session.send({ type: 43, agentId: a.id, junctionId: id });
});

$("#enter-btn").addEventListener("click", () => {
  const a = ownAgent(session.view);
  if (a) session.send({ type: 34, agentId: a.id });
});
$("#evac-btn").addEventListener("click", () => session.send({ type: 11, firmId: session.firmId }));
$("#evac-cancel").addEventListener("click", () => {
  const command = cancelEvacCommand(session.view, session.firmId);
  if (command) session.send(command);
});
// S17: the four indoor commands. BEGIN is the enter command wearing the
// contract's name; the rest are the compound verbs.
$("#begin-btn").addEventListener("click", () => {
  const a = ownAgent(session.view);
  if (a) session.send({ type: 45, agentId: a.id });
});
$("#exit-area-btn").addEventListener("click", () => {
  const a = ownAgent(session.view);
  if (a) session.send({ type: 46, agentId: a.id });
});
$("#takedown-btn").addEventListener("click", () => {
  const a = ownAgent(session.view);
  if (a) session.send({ type: 47, agentId: a.id, ...areaActions(session.view).takedown });
});
$("#hack-btn").addEventListener("click", () => {
  const a = ownAgent(session.view);
  if (a) session.send({ type: 48, agentId: a.id });
});
// Where the focus was before the pane, to give it back.
let cityOpener = null;
function openCity(tab = cityTab) {
  if ($("#cityinfo").hidden) cityOpener = document.activeElement;
  cityTab = tab;
  $("#cityinfo").hidden = false;
  citySignature = "";          // force a rebuild on open
  renderCityInfo();
  arrange();
  $("#city-tabs [aria-selected=true]").focus({ preventScroll: true });
}
function closeCity() {
  $("#cityinfo").hidden = true;
  arrange();
  if (cityOpener?.checkVisibility?.()) cityOpener.focus({ preventScroll: true });
  cityOpener = null;
}
const toggleCity = () => ($("#cityinfo").hidden ? openCity() : closeCity());
$("#city-btn").addEventListener("click", toggleCity);
// Reachable from the SPLASH too (owner-ruled): reading the city and your own
// standing matters most BEFORE committing to a drop.
$("#splash-city").addEventListener("click", toggleCity);
for (const b of document.querySelectorAll("#standoff [data-choice]")) {
  b.addEventListener("click", () => {
    perform(standoffPress(session.view, Number(b.dataset.choice), armedAct, Date.now()));
  });
}
$("#cityinfo .close").addEventListener("click", closeCity);
// The building's ✕ is a REAL action, not a dismissal: he is inside engine-side, and only
// hiding the panel left him trapped there (renderBuilding shows it again every tick). It
// sends exitBuilding; the panel goes when the view agrees that he is out.
$("#building .close").addEventListener("click", () => {
  const a = ownAgent(session.view);
  if (a) session.send({ type: 35, agentId: a.id });
});
// The title diorama (playtest 10): built after loadArt so it has tokens, and
// wrapped in try — a broken splash decoration must never block DROP IN.
let attract = null;
try {
  attract = createAttract($("#attract"));
} catch (err) {
  fatal("attract", err);
}
show("splash");
showTerminal(null);
