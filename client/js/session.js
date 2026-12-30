// client/js/session.js — THE SESSION SEAM.
//
// Every UI module reads `session.view` and calls `session.send()`. None of them
// know whether a socket is involved. That is the whole point: V2 multiplayer,
// spectators and replays all arrive behind this interface rather than through
// the UI. It is the cheapest investment in the stack and it is made on day one.
//
// This file is the REMOTE implementation. A local/offline session would
// implement the same three members and the UI would not notice.

// A view comes ten times a second for as long as he has a seat. Nothing at all for this many
// looks, one every two seconds, and the line is dead, whatever the browser believes. Looks
// are counted and not seconds: a page that was busy or asleep has not listened.
// The first word of a server is a long one, and a slow line may take a while over it.
const LOOK_MS = 2000, QUIET_LOOKS = 5, FIRST_LOOKS = 15;
// What he asks for gets an answer or is asked for again: one that is lost would leave him before an empty screen.
const ASK_AGAIN_MS = 3000, CLAIM_MS = 20000;

export function createRemoteSession({ url }) {
  const listeners = new Set();
  let socket = null;
  let backoff = 500;
  let claiming = null;   // the clock of a recovery code that is out and has no answer yet
  let asking = null;     // the clock of the choice of a district, until it is here
  let seated = false;    // on this connection
  let parked = false;    // another tab has the seat, and nobody asked for it back

  const session = {
    view: null,
    firmId: null,
    briefing: null,
    newEra: null,        // when the operator brings a new version: { at, isDay, until }
    connected: false,
    lost: false,         // from losing the connection until the welcome that brings it back
    elsewhere: false,    // from losing the seat until the welcome that gives it back
    firmNews: null,      // "released" or "season": why his Firm is another than last time, until he lands
    recoveryCode: null,
    debrief: null,
    content: null,
    dropZones: null,
    autoZone: null,
    tiles: null,
    districtMap: null,   // {owner, traits} — the district identity pass (playtest 5)

    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },

    // False when there is nobody to send it to.
    send(command) {
      if (session.lost || socket?.readyState !== WebSocket.OPEN) return false;
      socket.send(JSON.stringify({ type: "command", command }));
      return true;
    },

    // Until they come or he does not want them any more.
    requestDropZones() {
      const ask = () => { if (seated && socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: "dropZones" })); };
      session.forgetDropZones();
      asking = setInterval(ask, ASK_AGAIN_MS);
      ask();
    },
    forgetDropZones() { clearInterval(asking); asking = null; },

    // Every code gets one answer: the Firm (the page loads again), or "claimRefused".
    // It needs no seat, so somebody who was turned away can use it too.
    claim(code) {
      clearTimeout(claiming);
      claiming = setTimeout(() => claimRefused("offline"), CLAIM_MS);
      if (socket?.readyState !== WebSocket.OPEN) return claimRefused("offline");
      socket.send(JSON.stringify({ type: "claim", code }));
    },

    // The only way back for a tab that has lost its seat (Q100). By itself it
    // would take the seat from the tab in use.
    takeOver() {
      if (!parked) return;
      parked = false;
      backoff = 500;
      const old = socket;
      connect();
      old?.close();
    },
  };

  const emit = (events = []) => {
    // The view says how hot each district is, the welcome which cells are its own.
    if (session.view) session.view.districtOwner = session.districtMap?.owner ?? null;
    for (const fn of listeners) fn(session, events);
  };

  function claimRefused(reason) {
    if (!claiming) return false;
    clearTimeout(claiming);
    claiming = null;
    emit([{ type: "claimRefused", reason }]);
    return true;
  }

  // Which Firm he had in which season is kept in the browser: a Firm that nobody has come back
  // to for a week may be somebody else's (D86/Q143), and the server does not say so.
  function noteFirm({ briefing, firmId, recoveryCode }) {
    const season = `${briefing?.worldId}/${briefing?.standing?.season}`;
    const was = JSON.parse(localStorage.getItem("sm.firm") ?? "null");
    if (was && !recoveryCode && was.firmId !== firmId) session.firmNews = was.season === season ? "released" : "season";
    localStorage.setItem("sm.firm", JSON.stringify({ season, firmId }));
  }

  let quiet = 0, watch = null;
  function listenFor(mine, looks = QUIET_LOOKS) {
    clearInterval(watch);
    quiet = 0;
    watch = setInterval(() => {
      quiet += 1;
      if (quiet < looks) return;
      // Its own "close" can take minutes when nobody answers.
      mine.close();
      gone(mine);
    }, LOOK_MS);
  }

  function gone(mine) {
    if (mine !== socket) return;
    socket = null;
    seated = false;
    clearInterval(watch);
    session.connected = false;
    claimRefused("offline");
    if (parked) return;
    session.lost = true;
    emit([{ type: "disconnected" }]);
    // Reconnect with backoff: D31 gives 120s of grace, so a blip must not
    // cost the deployment. The world keeps running either way.
    setTimeout(connect, backoff);
    backoff = Math.min(backoff * 2, 8000);
  }

  function connect() {
    const mine = socket = new WebSocket(url);
    seated = false;
    listenFor(mine, FIRST_LOOKS);
    mine.addEventListener("open", () => {
      session.connected = true;
      mine.send(JSON.stringify({ type: "hello", token: localStorage.getItem("sm.token") }));
    });
    mine.addEventListener("message", (ev) => {
      if (mine !== socket) return;
      quiet = 0;
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      switch (msg.type) {
        case "welcome":
          backoff = 500;               // not when it opens: a server may open and refuse
          session.elsewhere = false;
          session.lost = false;
          seated = true;
          listenFor(mine);
          noteFirm(msg);
          session.firmId = msg.firmId;
          session.briefing = msg.briefing;
          session.newEra = msg.briefing?.newEra ? { ...msg.briefing.newEra, until: performance.now() + msg.briefing.newEra.leftMs } : null;
          session.view = msg.view;
          if (msg.tiles) session.tiles = msg.tiles;
          if (msg.districtMap) session.districtMap = msg.districtMap;
          if (msg.content) session.content = msg.content;
          if (msg.token) localStorage.setItem("sm.token", msg.token);
          // Shown once, and only once — after this the server only has a hash.
          if (msg.recoveryCode) session.recoveryCode = msg.recoveryCode;
          emit();
          break;
        case "view":
          session.view = msg.view;
          emit(msg.events ?? []);
          break;
        case "debrief":
          session.debrief = msg.debrief;
          session.briefing = { ...(session.briefing ?? {}), ledger: msg.ledger };
          emit([{ type: "debriefReady" }]);
          break;
        case "dropZones":
          session.forgetDropZones();
          session.dropZones = msg.zones;
          session.autoZone = msg.auto;
          session.tiles = msg.tiles;
          session.districtMap = msg.districtMap ?? session.districtMap;
          session.zoneDistricts = msg.districts ?? [];
          session.zonePicks = msg.picks ?? [];
          session.autoLanding = msg.autoLanding ?? null;
          emit([{ type: "dropZonesReady" }]);
          break;
        // The world just reset under this player's feet (D33/D50). Their agent,
        // HQ and contracts belong to a season that no longer exists, so the
        // stale view must be dropped rather than left on screen: a diorama
        // still showing a city that has been redrawn is worse than no diorama.
        case "seasonRotated":
          localStorage.removeItem("sm.firm");      // the page says it itself
          session.view = null;
          session.tiles = null;
          session.districtMap = null;
          session.seasonRotated = { closed: msg.closed, opened: msg.opened };
          session.briefing = { ...(session.briefing ?? {}), standing: msg.opened };
          emit([{ type: "seasonRotated", closed: msg.closed, opened: msg.opened }]);
          break;
        case "claimed":
          localStorage.setItem("sm.token", msg.token);
          localStorage.removeItem("sm.firm");
          location.reload();
          break;
        case "error":
          session.forgetDropZones();
          if (!seated) clearInterval(watch);       // turned away: nothing more will come, and he can read why
          if (msg.reason === "seat_taken") {
            parked = session.elsewhere = true;
            emit([{ type: "seatTaken" }]);
            break;
          }
          if (!claimRefused(msg.reason)) emit([{ type: "serverError", reason: msg.reason }]);
          break;
        default: break;
      }
    });
    mine.addEventListener("close", () => gone(mine));
  }

  connect();
  return session;
}
