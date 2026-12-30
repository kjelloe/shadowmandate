// client/js/soundsettings.js — what this browser wants to hear (CF-5, S15). Pure but for
// the storage it is handed. Whatever is stored may be old, broken or edited by hand.

export const SOUND_KEY = "sm_sound";
export const LEVELS = ["master", "ambience", "effects", "interface"];
const SWITCHES = ["on", "quiet", "music"];

const level = (v, or) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : or);

export function readSoundSettings(storage, defaults) {
  let kept = null;
  try { kept = JSON.parse(storage.getItem(SOUND_KEY)); } catch { /* not ours, or no storage */ }
  const out = {};
  for (const k of LEVELS) out[k] = level(kept?.[k], defaults[k]);
  for (const k of SWITCHES) out[k] = typeof kept?.[k] === "boolean" ? kept[k] : defaults[k];
  return out;
}

export function writeSoundSettings(storage, settings) {
  try { storage.setItem(SOUND_KEY, JSON.stringify(settings)); } catch { /* private window: it lasts as long as the page */ }
}

// How loud each bus is. Quiet lowers the city and leaves what tells the player something. So does
// a pane he reads in, `behind` which the city lies then.
export function busGains(settings, { quiet, behindPane, headroom }, behind = false) {
  return {
    master: settings.on ? settings.master ** 2 * headroom : 0,
    ambience: settings.ambience ** 2 * (settings.quiet ? quiet : behind ? behindPane : 1),
    effects: settings.effects ** 2,
    interface: settings.interface ** 2,
  };
}
