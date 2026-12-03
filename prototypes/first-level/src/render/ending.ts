import { CREDITS_TICKS, ENDING_HOLD_TICKS } from '../app/flow';
import type { World } from '../sim/world';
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

export interface CreditLine {
  text: string;
  /** Empty space before the line, pixels. */
  gap: number;
  colour: number;
}

/** Relics in the level (the chests, the bells' drops and the loose ones), hidden places and rubber chickens: the totals the ending counts against. */
export const RELIC_TOTAL = 5;
export const PLACES_TOTAL = 13;
export const CHICKEN_TOTAL = 2;

/** What the run came to, taken from the winning world. */
export interface RunSummary {
  ticks: number;
  score: number;
  relics: number;
  /** Hidden places found (the set bits of `World.found`). */
  found: number;
  /** Rubber chickens found (0 to 2). */
  chickens: number;
  /** The (first) rubber chicken, the lure, is found: the credits thank it by this. */
  chicken: boolean;
}

/** The summary of the world as the run is won. Read only. */
export function runSummary(w: World): RunSummary {
  let found = 0;
  for (let b = w.found >>> 0; b !== 0; b &= b - 1) found++;
  return { ticks: w.tick, score: w.score, relics: w.relics, found, chickens: (w.chicken ? 1 : 0) + (w.chicken2 ? 1 : 0), chicken: w.chicken };
}

/** A summary for stills and as the fallback of a bad `?summary=`. */
export const SAMPLE_SUMMARY: RunSummary = { ticks: 10800, score: 7400, relics: 3, found: 7, chickens: 1, chicken: true };

/** Reads `ticks,score,relics,found,chickens[,chicken]` (whole numbers; `chicken` is 0 or 1, missing: chickens > 0); anything else gives the sample summary. */
export function parseSummary(text: string | null): RunSummary {
  if (text === null) return SAMPLE_SUMMARY;
  const n = text.split(',').map((v) => (/^\d{1,9}$/.test(v.trim()) ? Number(v) : NaN));
  if ((n.length !== 5 && n.length !== 6) || n.some((v) => Number.isNaN(v)) || (n.length === 6 && n[5] > 1)) return SAMPLE_SUMMARY;
  const chickens = Math.min(n[4], CHICKEN_TOTAL);
  return { ticks: n[0], score: n[1], relics: Math.min(n[2], RELIC_TOTAL), found: Math.min(n[3], PLACES_TOTAL), chickens, chicken: n.length === 6 ? n[5] === 1 : chickens > 0 };
}

/** Ticks (60 a second) as `m:ss`. */
export function formatTime(ticks: number): string {
  const s = Math.floor(ticks / 60);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** The lines under the ending's two words, top to bottom. */
export function summaryLines(s: RunSummary): string[] {
  return [
    `Time ${formatTime(s.ticks)}`,
    `Score ${s.score}`,
    `Relics ${s.relics} / ${RELIC_TOTAL}`,
    `Hidden places ${s.found} / ${PLACES_TOTAL}`,
    `Rubber chickens ${s.chickens} / ${CHICKEN_TOTAL}`,
  ];
}

/** The credits under the logo, top to bottom: the rubber chicken is thanked by what the run found. Long lines wrap when they are laid out. */
export function creditsFor(s: RunSummary): CreditLine[] {
  return [
    { text: 'A prototype by the No Goblins Please team', gap: 0, colour: TEXT },
    { text: 'Built with TypeScript and WebGL2', gap: GAP, colour: TEXT },
    { text: 'Art: OpenAI image generation via the Codex CLI, converted by our own tools', gap: LINE_HEIGHT, colour: TEXT },
    { text: 'Code and sound: Claude Code (Anthropic)', gap: LINE_HEIGHT, colour: TEXT },
    { text: 'Assets: see ASSETS.md', gap: LINE_HEIGHT, colour: DIM_TEXT },
    { text: s.chicken ? 'Rubber chicken: found' : 'Rubber chicken: still waiting', gap: GAP, colour: TEXT },
    { text: 'Rubber chicken ... as itself', gap: LINE_HEIGHT, colour: DIM_TEXT },
    { text: 'Thanks for playing', gap: GAP * 2, colour: GOLD },
  ];
}

/** The credits laid out from y = 0 (the logo first): each wrapped line with its y, and the total height. */
export function layoutCredits(s: RunSummary): { lines: { text: string; y: number; colour: number }[]; height: number } {
  const lines: { text: string; y: number; colour: number }[] = [];
  let y = LOGO_HEIGHT + GAP;
  for (const c of creditsFor(s)) {
    y += c.gap;
    for (const part of wrapText(c.text, LINE_MAX_W)) {
      lines.push({ text: part, y, colour: c.colour });
      y += LINE_HEIGHT;
    }
  }
  return { lines, height: y };
}

/** The y of the credits' top after `t` ticks of rolling: they enter at the bottom and have left at the top after `CREDITS_TICKS`. */
export function creditsTop(t: number, viewH: number, height: number): number {
  return viewH - Math.floor(((viewH + height) * Math.min(t, CREDITS_TICKS)) / CREDITS_TICKS);
}

/** The ending screen: the held words for `ENDING_HOLD_TICKS`, then the credits roll over a darker screen. `age` is the ticks on the screen. */
export function drawEnding(r: Renderer, age: number, summary: RunSummary): void {
  const mid = Math.floor(r.grid.h / 2);
  if (age < ENDING_HOLD_TICKS) {
    r.rect(0, 0, r.grid.w + 1, r.grid.h + 1, 0x000000b0);
    drawShadowed(r, ENDING_LINES[0], mid - 12, TEXT);
    drawShadowed(r, ENDING_LINES[1], mid, TEXT);
    summaryLines(summary).forEach((line, i) => drawShadowed(r, line, mid + 20 + i * 11, i < 2 ? TEXT : DIM_TEXT));
    return;
  }
  const t = age - ENDING_HOLD_TICKS;
  const alpha = 0xb0 + Math.floor((Math.min(1, t / FADE_TICKS) * (0xf0 - 0xb0)));
  r.rect(0, 0, r.grid.w + 1, r.grid.h + 1, alpha);
  const layout = layoutCredits(summary);
  const top = creditsTop(t, r.grid.h, layout.height);
  drawLogo(r, top);
  for (const l of layout.lines) {
    const y = top + l.y;
    if (y < -LINE_HEIGHT || y > r.grid.h) continue;
    drawText(r, l.text, Math.floor((r.grid.w - textWidth(l.text)) / 2), y, l.colour);
  }
}
