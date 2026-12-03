import { describe, expect, it } from 'vitest';
import { ENDING_TICKS, INPUT_LOCK_TICKS, moveCursor, nextScreen, PAUSE_LINE_TICKS, stepPausedFor } from '../../src/app/flow';
import type { Renderer } from '../../src/render/gl';
import { textWidth } from '../../src/render/font';
import { drawScreen, NO_UI, PAUSE_LINE, pauseLineShown, pauseLines } from '../../src/render/hud';
import { A } from '../../src/sim/input';
import { parseLevel } from '../../src/sim/level';
import { continueGame, createWorld, step, type World, type WorldMode } from '../../src/sim/world';
import { START_LIVES } from '../../src/sim/tuning';

const LEVEL = ['---', '.....', 'P.S..', '#####'].join('\n');

function world(mode: WorldMode = 'play'): World {
  const w = createWorld(parseLevel(LEVEL), 1, { jumpMode: 'fixed' });
  w.mode = mode;
  return w;
}

describe('nextScreen', () => {
  it('title goes to play on Jump or Throw only', () => {
    expect(nextScreen('title', null, A.Jump)).toBe('play');
    expect(nextScreen('title', null, A.Throw)).toBe('play');
    expect(nextScreen('title', null, A.Left | A.Pause)).toBe('title');
    expect(nextScreen('title', null, 0)).toBe('title');
  });

  it('play and pause toggle on Pause', () => {
    expect(nextScreen('play', world(), A.Pause)).toBe('pause');
    expect(nextScreen('pause', world(), A.Pause)).toBe('play');
    expect(nextScreen('play', world(), A.Jump | A.Left)).toBe('play');
    expect(nextScreen('pause', world(), A.Left)).toBe('pause');
    expect(nextScreen('pause', world(), A.Jump)).toBe('play'); // the first entry resumes
  });

  it('play goes to gameover and ending with the world mode', () => {
    expect(nextScreen('play', world('dying'), 0)).toBe('play');
    expect(nextScreen('play', world('gameover'), 0)).toBe('gameover');
    expect(nextScreen('play', world('won'), 0)).toBe('ending');
  });

  it('gameover goes back to play on Jump or Throw only', () => {
    const w = world('gameover');
    expect(nextScreen('gameover', w, A.Jump)).toBe('play');
    expect(nextScreen('gameover', w, A.Throw)).toBe('play');
    expect(nextScreen('gameover', w, A.Pause | A.Right)).toBe('gameover');
    expect(nextScreen('gameover', w, 0)).toBe('gameover');
  });

  it('ending goes to title on a press', () => {
    expect(nextScreen('ending', world('won'), A.Jump)).toBe('title');
    expect(nextScreen('ending', world('won'), 0)).toBe('ending');
  });
});

describe('input lock', () => {
  it('gameover and ending ignore every press for the first ticks', () => {
    const over = world('gameover');
    expect(nextScreen('gameover', over, A.Jump, INPUT_LOCK_TICKS - 1)).toBe('gameover');
    expect(nextScreen('gameover', over, A.Jump, INPUT_LOCK_TICKS)).toBe('play');
    expect(nextScreen('ending', world('won'), A.Jump, INPUT_LOCK_TICKS - 1)).toBe('ending');
    expect(nextScreen('ending', world('won'), A.Pause, INPUT_LOCK_TICKS)).toBe('title');
  });

  it('the ending goes to the title by itself after the credits', () => {
    expect(nextScreen('ending', world('won'), 0, ENDING_TICKS - 1)).toBe('ending');
    expect(nextScreen('ending', world('won'), 0, ENDING_TICKS)).toBe('title');
  });
});

describe('menus', () => {
  it('the title menu starts, or opens options and controls', () => {
    expect(nextScreen('title', null, A.Jump, 0, { cursor: 0, back: 'title' })).toBe('play');
    expect(nextScreen('title', null, A.Jump, 0, { cursor: 1, back: 'title' })).toBe('options');
    expect(nextScreen('title', null, A.Throw, 0, { cursor: 2, back: 'title' })).toBe('controls');
    expect(nextScreen('title', null, A.Pause, 0, { cursor: 1, back: 'title' })).toBe('title');
  });

  it('options and controls go back to where they were opened', () => {
    for (const back of ['title', 'pause'] as const) {
      expect(nextScreen('options', null, A.Pause, 0, { cursor: 0, back })).toBe(back);
      expect(nextScreen('options', null, A.Jump, 0, { cursor: 0, back })).toBe('options');
      expect(nextScreen('options', null, A.Jump, 0, { cursor: 0, back }, true)).toBe(back);
      expect(nextScreen('controls', null, A.Jump, 0, { cursor: 0, back })).toBe(back);
    }
  });

  it('the cursor wraps around', () => {
    expect(moveCursor(0, 3, A.Up)).toBe(2);
    expect(moveCursor(2, 3, A.Down)).toBe(0);
    expect(moveCursor(1, 3, A.Left)).toBe(1);
  });
});

describe('continueGame', () => {
  it('restores 3 lives, play mode and a hero with armour at the checkpoint', () => {
    const w = world();
    w.checkpoint = { tx: 2, ty: 1 };
    w.lives = 0;
    w.mode = 'gameover';
    w.hero.armour = 0;
    w.hero.body.x = 0;
    continueGame(w);
    expect(w.lives).toBe(START_LIVES);
    expect(w.mode).toBe('play');
    expect(w.hero.armour).toBe(1);
    expect(w.hero.body.x >> 8).toBeGreaterThanOrEqual(32);
    step(w, 0);
    expect(w.mode).toBe('play');
  });
});

describe('the pause line waits ten minutes', () => {
  /** The rectangles the pause screen draws (the font is drawn with them). */
  const rects = (pausedFor: number): number => {
    let n = 0;
    const r = { grid: { w: 320, h: 180 }, rect: () => n++ } as unknown as Renderer;
    drawScreen(r, 'pause', { ...NO_UI, pausedFor });
    return n;
  };

  it('is absent at 35999 ticks and present at 36000', () => {
    expect(PAUSE_LINE_TICKS).toBe(36000);
    expect(pauseLineShown(35999)).toBe(false);
    expect(pauseLineShown(36000)).toBe(true);
    expect(pauseLines(35999)).toEqual([]);
    expect(pauseLines(36000).join(' ')).toBe(PAUSE_LINE);
    expect(rects(36000)).toBeGreaterThan(rects(35999));
    expect(rects(0)).toBe(rects(35999));
  });

  it('fits on one line inside the 320 px screen', () => {
    expect(pauseLines(36000)).toHaveLength(1);
    expect(textWidth(PAUSE_LINE)).toBeLessThanOrEqual(316);
  });

  it('the line is ours, verbatim', () => {
    expect(PAUSE_LINE).toBe('Ten minutes. Lucky he can hold his breath that long.');
  });

  it('counts in pause and in Options or Controls opened from it, and resets in play', () => {
    let n = 0;
    n = stepPausedFor(n, 'pause', 'pause');
    n = stepPausedFor(n, 'pause', 'pause');
    expect(n).toBe(2);
    n = stepPausedFor(n, 'options', 'pause');
    n = stepPausedFor(n, 'controls', 'pause');
    expect(n).toBe(4);
    n = stepPausedFor(n, 'pause', 'pause');
    expect(n).toBe(5);
    expect(stepPausedFor(n, 'play', 'pause')).toBe(0);
  });

  it('does not count Options or Controls opened from the title', () => {
    expect(stepPausedFor(7, 'options', 'title')).toBe(0);
    expect(stepPausedFor(7, 'title', 'title')).toBe(0);
    expect(stepPausedFor(7, 'gameover', 'pause')).toBe(0);
  });
});
