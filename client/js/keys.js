// client/js/keys.js — the keyboard (CF-8, S12). Pure.
//
// A KEY PRESSES A BUTTON. Each entry names the button it stands for, and does nothing
// while that button is not on the page or is switched off. So a key can never do what the
// page does not offer, and a new rule for a button is a rule for its key.
//
// Letters are taken as they are printed (`key`), digits by their place (`code`), because
// a French keyboard has them on Shift. What has no button on the picture names what the
// page does instead (`act`): the mark on the ground, the targets, the sound, the list. Enter
// and Esc have both; the mark comes first.

// { keys: [[what `matches` looks for, what the page prints, the button]], textKey }
export const SHORTCUTS = [
  { textKey: "keys.mark", keys: [["ArrowUp", "\u2191", null, "mark"], ["ArrowDown", "\u2193", null, "mark"], ["ArrowLeft", "\u2190", null, "mark"], ["ArrowRight", "\u2192", null, "mark"]] },
  { textKey: "keys.goOn", keys: [["Enter", "Enter", "#step-ok, #drop-in, #zone-districts .recommended, #debrief-return, #take-over", "go"]] },
  { textKey: "keys.target", keys: [["Tab", "Tab", null, "target"]] },
  { textKey: "keys.away", keys: [["Escape", "Esc", "#cityinfo .close, #claim-back, #zone-back, #building .close", "away"]] },
  { textKey: "keys.stances", keys: [["Digit1", "1", "#stance button:nth-child(1)"], ["Digit2", "2", "#stance button:nth-child(2)"], ["Digit3", "3", "#stance button:nth-child(3)"]] },
  { textKey: "keys.hand", keys: [["Digit4", "4", "#hand button:nth-child(1)"], ["Digit5", "5", "#hand button:nth-child(2)"]] },
  { textKey: "keys.begin", keys: [["b", "B", "#begin-btn"]] },
  { textKey: "keys.enter", keys: [["e", "E", "#enter-btn"]] },
  { textKey: "keys.rescue", keys: [["h", "H", "#rescue-btn"]] },
  { textKey: "keys.giveUp", keys: [["u", "U", "#surrender-btn"]] },
  { textKey: "keys.step", keys: [["q", "Q", "#step-ok"]] },
  { textKey: "keys.capture", keys: [["p", "P", "#capture-btn"]] },
  { textKey: "keys.suppress", keys: [["s", "S", "#suppress-btn"]] },
  { textKey: "keys.cut", keys: [["x", "X", "#cut-btn"]] },
  { textKey: "keys.lift", keys: [["g", "G", "#lift-btn"]] },
  { textKey: "keys.takedown", keys: [["t", "T", "#takedown-btn"]] },
  { textKey: "keys.hack", keys: [["k", "K", "#hack-btn"]] },
  { textKey: "keys.exitArea", keys: [["l", "L", "#exit-area-btn"]] },
  { textKey: "keys.evac", keys: [["v", "V", "#evac-btn"]] },
  { textKey: "keys.callOff", keys: [["c", "C", "#evac-cancel"]] },
  { textKey: "keys.standoff", keys: [["f", "F", "#standoff [data-choice=\"0\"]"], ["w", "W", "#standoff [data-choice=\"1\"]"], ["n", "N", "#standoff [data-choice=\"2\"]"]] },
  { textKey: "keys.city", keys: [["i", "I", "#city-btn, #splash-city"]] },
  { textKey: "keys.zoom", keys: [["+", "+", "#zoom-in"], ["-", "\u2212", "#zoom-out"]] },
  { textKey: "keys.turn", keys: [[",", ",", "#rot-left"], [".", ".", "#rot-right"]] },
  { textKey: "keys.recentre", keys: [["r", "R", "#recentre"]] },
  { textKey: "keys.abandon", keys: [["j", "J", "#active-list button.abandon"]] },
  { textKey: "keys.claim", keys: [["o", "O", "#claim-open"]] },
  { textKey: "keys.sound", keys: [["m", "M", null, "sound"]] },
  { textKey: "keys.list", keys: [["?", "?", null, "list"]] },
];
const ALL = SHORTCUTS.flatMap((s) => s.keys);

// Which entry a key is: { print, selector, act }, or null.
export function shortcutFor({ key = "", code = "", ctrlKey, metaKey, altKey }) {
  if (ctrlKey || metaKey || altKey) return null;
  const typed = key === "=" ? "+" : key.length === 1 ? key.toLowerCase() : key;   // + without Shift
  const hit = ALL.find(([match]) => match === code || match === typed);
  return hit ? { print: hit[1], selector: hit[2], act: hit[3] ?? null } : null;
}

// Whether the page should leave this key alone: he is typing, or the key already means
// something to what has the focus.
// `pane`: it is in a panel, which the arrows scroll.
export function isTaken(key, focus) {
  if (!focus) return false;
  if (focus.tag === "INPUT" && focus.type !== "range") return key !== "Escape";
  if (key.startsWith("Arrow")) return focus.tag === "INPUT" || !!focus.pane;
  return key === "Enter" && (focus.tag === "BUTTON" || focus.role === "button");
}

// A letter is printed on a button only if the button has a word on it.
export const PRINTED = ALL.filter(([, print, selector]) => selector && print.length === 1 && !/zoom|rot-|recentre|active-list/.test(selector));

// Where the arrow keys go in a row of `count` tabs.
export function tabAfter(key, at, count) {
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  const by = { ArrowRight: 1, ArrowLeft: -1 }[key];
  return by ? (at + by + count) % count : null;
}

// And in a column of `count` rows, which has ends.
export function rowAfter(key, at, count) {
  const by = { ArrowDown: 1, ArrowUp: -1 }[key];
  return by && count ? Math.max(0, Math.min(count - 1, at + by)) : null;
}
