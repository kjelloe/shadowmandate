// client/js/quality.js — how much is drawn, chosen from the time it takes (S15). Pure.
//
// THE RULE. A machine begins where its kind suggests: a phone (coarse pointer or a
// narrow screen) in the middle, everything else at the top. Every WINDOW seconds the
// frames are judged by their 75th percentile. Two bad windows in a row take one step
// down. A step up needs six good ones, and a level that was left because it was too
// slow is tried once more and then never again in this visit, so that the picture
// does not swing between two looks.

export const LEVELS = ["low", "medium", "high"];
const WINDOW = 2, BAD_MS = 24, GOOD_MS = 18.5, PATIENCE = 2, CONFIDENCE = 6;

export function startLevel({ coarse = false, narrow = false } = {}) { return coarse || narrow ? 1 : 2; }

export function createQuality(start, { fixed = null } = {}) {
  let level = fixed ?? start, bad = 0, good = 0, spent = 0;
  const left = [0, 0, 0], frames = [];
  return {
    get level() { return level; },
    get name() { return LEVELS[level]; },
    fix(to) { fixed = to === null ? null : LEVELS.indexOf(to); if (fixed !== null) level = fixed; },
    // One frame of `seconds`. True when the level has changed. A gap longer than a
    // quarter of a second is a tab that was away, not a slow machine... unless they
    // all are, which the window still sees, because the gap is counted as that.
    frame(seconds) {
      if (fixed !== null) return false;
      frames.push(Math.min(seconds, 0.25) * 1000);
      spent += Math.min(seconds, 0.25);
      if (spent < WINDOW || frames.length < 8) return false;
      frames.sort((a, b) => a - b);
      const late = frames[Math.floor(frames.length * 0.75)];
      frames.length = 0; spent = 0;
      if (late > BAD_MS) { bad++; good = 0; } else if (late < GOOD_MS) { good++; bad = 0; } else { bad = 0; good = 0; }
      if (bad >= PATIENCE && level > 0) { left[level]++; level--; bad = 0; return true; }
      if (good >= CONFIDENCE && level < LEVELS.length - 1 && left[level + 1] < 2) { level++; good = 0; return true; }
      return false;
    },
  };
}
