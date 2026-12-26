// The way out of the game's window: Escape on the title, asked twice like "anew" (hud.js twice), saves and closes. A page
// may not close every window: if this one is still there a moment later, left() says how to do it by hand.
import { twice, SURE } from './hud.js';

export const GONE = 600; // ms a window that lets itself be closed has for it

export function quitter({ save, close, left, later = (f, ms) => setTimeout(f, ms) }) {
  let at = null;
  return {
    get asked() { return at !== null; },
    press(now) { const r = twice(at, now); at = r.at; if (r.erase) { save(); close(); later(left, GONE); } },
    forget() { at = null; },
    // True once, when the question has stood long enough and is taken back.
    lapsed(now) { if (at === null || now - at <= SURE[1]) return false; at = null; return true; },
  };
}
