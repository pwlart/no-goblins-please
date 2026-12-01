import { CREDITS_TICKS, ENDING_HOLD_TICKS } from '../app/flow';
import { drawText, textWidth } from './font';
import type { Renderer } from './gl';
import { wrapText } from './hud';
import { drawLogo, drawShadowed } from './title';

const TEXT = 0xe8ecf4ff;
const DIM_TEXT = 0x8a90a8ff;
const GOLD = 0xe8c070ff;
const LINE_MAX_W = 300;
const LINE_HEIGHT = 12;
const GAP = 18;
const LOGO_HEIGHT = 14;
/** Frames the black behind the credits takes to come in. */
const FADE_TICKS = 30;

/** The ending's words, held for `ENDING_HOLD_TICKS` at the start. */
export const ENDING_LINES = ['It was all an illusion.', 'Start again.'] as const;

interface CreditLine {
  text: string;
  /** Empty space before the line, pixels. */
  gap: number;
  colour: number;
}

/** The credits under the logo, top to bottom. Long lines wrap when they are laid out. */
export const CREDITS: readonly CreditLine[] = [
  { text: 'A prototype by the No Goblins Please team', gap: 0, colour: TEXT },
  { text: 'Built with TypeScript and WebGL2', gap: GAP, colour: TEXT },
  { text: 'Art: OpenAI image generation via the Codex CLI, converted by our own tools', gap: LINE_HEIGHT, colour: TEXT },
  { text: 'Code and sound: Claude Code (Anthropic)', gap: LINE_HEIGHT, colour: TEXT },
  { text: 'Assets: see ASSETS.md', gap: LINE_HEIGHT, colour: DIM_TEXT },
  { text: 'Thanks for playing', gap: GAP * 2, colour: GOLD },
];

/** The credits laid out from y = 0 (the logo first): each wrapped line with its y, and the total height. */
export function layoutCredits(): { lines: { text: string; y: number; colour: number }[]; height: number } {
  const lines: { text: string; y: number; colour: number }[] = [];
  let y = LOGO_HEIGHT + GAP;
  for (const c of CREDITS) {
    y += c.gap;
    for (const part of wrapText(c.text, LINE_MAX_W)) {
      lines.push({ text: part, y, colour: c.colour });
      y += LINE_HEIGHT;
    }
  }
  return { lines, height: y };
}

const LAYOUT = layoutCredits();

/** The y of the credits' top after `t` ticks of rolling: they enter at the bottom and have left at the top after `CREDITS_TICKS`. */
export function creditsTop(t: number, viewH: number, height: number): number {
  return viewH - Math.floor(((viewH + height) * Math.min(t, CREDITS_TICKS)) / CREDITS_TICKS);
}

/** The ending screen: the held words for `ENDING_HOLD_TICKS`, then the credits roll over a darker screen. `age` is the ticks on the screen. */
export function drawEnding(r: Renderer, age: number): void {
  const mid = Math.floor(r.grid.h / 2);
  if (age < ENDING_HOLD_TICKS) {
    r.rect(0, 0, r.grid.w + 1, r.grid.h + 1, 0x000000b0);
    drawShadowed(r, ENDING_LINES[0], mid - 12, TEXT);
    drawShadowed(r, ENDING_LINES[1], mid, TEXT);
    return;
  }
  const t = age - ENDING_HOLD_TICKS;
  const alpha = 0xb0 + Math.floor((Math.min(1, t / FADE_TICKS) * (0xf0 - 0xb0)));
  r.rect(0, 0, r.grid.w + 1, r.grid.h + 1, alpha);
  const top = creditsTop(t, r.grid.h, LAYOUT.height);
  drawLogo(r, top);
  for (const l of LAYOUT.lines) {
    const y = top + l.y;
    if (y < -LINE_HEIGHT || y > r.grid.h) continue;
    drawText(r, l.text, Math.floor((r.grid.w - textWidth(l.text)) / 2), y, l.colour);
  }
}
