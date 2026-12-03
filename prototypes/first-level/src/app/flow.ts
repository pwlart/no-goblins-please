import { A } from '../sim/input';
import type { World } from '../sim/world';

export type Screen = 'title' | 'play' | 'pause' | 'gameover' | 'ending' | 'options' | 'controls';

/** Ticks after game over or the ending starts in which input is ignored (a mashed button must not skip them). */
export const INPUT_LOCK_TICKS = 45;
/** The ending's "It was all an illusion" holds this long (4 s), then the credits roll. */
export const ENDING_HOLD_TICKS = 240;
/** The credits roll this long (12 s), then the title follows. */
export const CREDITS_TICKS = 720;
export const ENDING_TICKS = ENDING_HOLD_TICKS + CREDITS_TICKS;

/** The menu of the title and the pause screen: the first entry starts or resumes. */
export const TITLE_ITEMS = ['START', 'OPTIONS', 'CONTROLS'] as const;
export const PAUSE_ITEMS = ['RESUME', 'OPTIONS', 'CONTROLS'] as const;

/** After this many ticks (10 minutes) in the pause menu a line of ours appears under it. */
export const PAUSE_LINE_TICKS = 36000;

/**
 * The ticks spent away from play, for the pause line: one more while paused or in Options or Controls opened from
 * the pause menu (`back` says where they were opened from); any other screen starts the count over.
 */
export function stepPausedFor(pausedFor: number, screen: Screen, back: 'title' | 'pause'): number {
  const inPause = screen === 'pause' || ((screen === 'options' || screen === 'controls') && back === 'pause');
  return inPause ? pausedFor + 1 : 0;
}

/** Where the cursor of a menu stands, and the screen options and controls go back to. */
export interface MenuState {
  cursor: number;
  back: 'title' | 'pause';
}

const TOP: MenuState = { cursor: 0, back: 'title' };

/** The cursor after this tick's Up or Down press, wrapping around `count` entries. */
export function moveCursor(cursor: number, count: number, pressed: number): number {
  if (pressed & A.Up) return (cursor + count - 1) % count;
  if (pressed & A.Down) return (cursor + 1) % count;
  return cursor;
}

/**
 * The screen after this tick. `pressed` holds the input bits that went down this tick
 * (press edges), not the held bits. `age` is the ticks since the screen was entered (game over and
 * ending ignore input for the first `INPUT_LOCK_TICKS`). `menu` is the title or pause menu's cursor
 * (entry 0 starts or resumes) and where options and controls go back to; on the options screen
 * `optionsBack` says the cursor stands on the Back row.
 */
export function nextScreen(
  screen: Screen,
  w: World | null,
  pressed: number,
  age: number = INPUT_LOCK_TICKS,
  menu: MenuState = TOP,
  optionsBack = false,
): Screen {
  const confirm = (pressed & (A.Jump | A.Throw)) !== 0;
  const unlocked = age >= INPUT_LOCK_TICKS;
  switch (screen) {
    case 'title':
    case 'pause': {
      if (screen === 'pause' && pressed & A.Pause) return 'play';
      if (!confirm) return screen;
      return menu.cursor === 1 ? 'options' : menu.cursor === 2 ? 'controls' : 'play';
    }
    case 'play':
      if (w?.mode === 'gameover') return 'gameover';
      if (w?.mode === 'won') return 'ending';
      return pressed & A.Pause ? 'pause' : 'play';
    case 'options':
      return pressed & A.Pause || (confirm && optionsBack) ? menu.back : 'options';
    case 'controls':
      return pressed & A.Pause || confirm ? menu.back : 'controls';
    case 'gameover':
      return confirm && unlocked ? 'play' : 'gameover';
    case 'ending':
      return age >= ENDING_TICKS || (pressed !== 0 && unlocked) ? 'title' : 'ending';
  }
}
