import { A } from '../sim/input';
import type { World } from '../sim/world';

export type Screen = 'title' | 'play' | 'pause' | 'gameover' | 'ending';

/**
 * The screen after this tick. `pressed` holds the input bits that went down this tick
 * (press edges), not the held bits.
 */
export function nextScreen(screen: Screen, w: World | null, pressed: number): Screen {
  const confirm = (pressed & (A.Jump | A.Throw)) !== 0;
  switch (screen) {
    case 'title':
      return confirm ? 'play' : 'title';
    case 'play':
      if (w?.mode === 'gameover') return 'gameover';
      if (w?.mode === 'won') return 'ending';
      return pressed & A.Pause ? 'pause' : 'play';
    case 'pause':
      return pressed & A.Pause ? 'play' : 'pause';
    case 'gameover':
      return confirm ? 'play' : 'gameover';
    case 'ending':
      return pressed !== 0 ? 'title' : 'ending';
  }
}
