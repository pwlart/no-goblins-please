import { A } from '../sim/input';

const KEY_ACTIONS: Record<string, number> = {
  ArrowLeft: A.Left,
  KeyA: A.Left,
  ArrowRight: A.Right,
  KeyD: A.Right,
  ArrowUp: A.Up,
  KeyW: A.Up,
  ArrowDown: A.Down,
  KeyS: A.Down,
  KeyZ: A.Jump,
  Space: A.Jump,
  KeyK: A.Jump,
  KeyX: A.Throw,
  KeyJ: A.Throw,
  ControlLeft: A.Throw,
  Escape: A.Pause,
  KeyP: A.Pause,
};

/** Keys whose default action (page scroll) is suppressed while playing. */
const GAME_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space']);

/** Action bits for the keys (by `KeyboardEvent.code`) that are held. */
export function keysToActions(down: ReadonlySet<string>): number {
  let bits = 0;
  for (const code of down) bits |= KEY_ACTIONS[code] ?? 0;
  return bits;
}

/** Tracks held keys on `target`. `onKey` is called for each keydown (not repeats), e.g. for hotkeys. */
export function trackKeyboard(
  target: Window,
  onKey?: (code: string) => void,
): { down: ReadonlySet<string> } {
  const down = new Set<string>();
  target.addEventListener('keydown', (e) => {
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    down.add(e.code);
    onKey?.(e.code);
  });
  target.addEventListener('keyup', (e) => {
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    down.delete(e.code);
  });
  target.addEventListener('blur', () => down.clear());
  return { down };
}
