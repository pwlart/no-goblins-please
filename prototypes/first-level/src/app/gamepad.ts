import { A } from '../sim/input';

export interface PadState {
  readonly buttons: readonly { readonly pressed: boolean }[];
  readonly axes: readonly number[];
}

const STICK_DEAD_ZONE = 0.5;

/** Action bits for a pad with the standard mapping. `null` (no pad) gives 0. */
export function padToActions(pad: PadState | null): number {
  if (!pad) return 0;
  const held = (i: number): boolean => pad.buttons[i]?.pressed === true;
  const x = pad.axes[0] ?? 0;
  const y = pad.axes[1] ?? 0;
  let bits = 0;
  if (held(14) || x <= -STICK_DEAD_ZONE) bits |= A.Left;
  if (held(15) || x >= STICK_DEAD_ZONE) bits |= A.Right;
  if (held(12) || y <= -STICK_DEAD_ZONE) bits |= A.Up;
  if (held(13) || y >= STICK_DEAD_ZONE) bits |= A.Down;
  if (held(0)) bits |= A.Jump;
  if (held(1) || held(2)) bits |= A.Throw;
  if (held(3)) bits |= A.Swap;
  if (held(9)) bits |= A.Pause;
  return bits;
}

/** Reads the first connected pad now; a pad plugged in later is found on the next call. */
export function readPad(): number {
  const pads = navigator.getGamepads?.() ?? [];
  for (const pad of pads) if (pad?.connected) return padToActions(pad);
  return 0;
}
