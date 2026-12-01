import type { Renderer } from './gl';

/**
 * A hero drawn from code, used when a hero sheet is missing: a hooded spearman with a cape.
 * Poses are stacked from head, torso and legs strips, 16 pixels wide, facing right. Column 8 is
 * the centre line the feet stand on. Letters are palette entries, `.` is empty.
 */
export const POSE_WIDTH = 16;
const CENTRE = 8;

const HEAD = [
  '................',
  '.....hhhhh......',
  '....hhhhhhh.....',
  '...hhhhhhhhh....',
  '...hhssssshh....',
  '...hhsessshh....',
  '...hhssssshh....',
  '....hhsssh......',
  '....hhhhhh......',
  '.....hhhh.......',
];

const TORSO = [
  '...cccaaaaa.....',
  '..ccccaaaaaa....',
  '..cccaaAaaaaA...',
  '..cccaaAaaaa....',
  '..cccaaaAaaa....',
  '..ccccaaaaaa....',
  '..cccaaAAAAa....',
  '..ccccaaaaaa....',
  '..cccc.aaaa.....',
  '..ccc..aaaa.....',
  '..cc...aaaa.....',
  '...c...aaaa.....',
];

/** Arm and spear held forward, ready to throw. */
const TORSO_THROW = [
  '...cccaaaaa.....',
  '..ccccaaaaaaa...',
  '..cccaaAaaaaaaaa',
  '..cccaaAaaaapppp',
  '..cccaaaAaaa....',
  '..ccccaaaaaa....',
  '..cccaaAAAAa....',
  '..ccccaaaaaa....',
  '..cccc.aaaa.....',
  '..ccc..aaaa.....',
  '..cc...aaaa.....',
  '...c...aaaa.....',
];

/** Back view for climbing: the cape covers the back. */
const TORSO_BACK = TORSO.map((r) => r.replace(/[aA]/g, 'c'));

const LEG_ROWS = 14;

function row(parts: [number, number, string][]): string {
  const cells = Array<string>(POSE_WIDTH).fill('.');
  for (const [x, w, ch] of parts) for (let i = 0; i < w; i++) if (x + i >= 0 && x + i < POSE_WIDTH) cells[x + i] = ch;
  return cells.join('');
}

/**
 * Two legs of `rows` rows, boots on the last two. Each leg drifts by `front` or `back` pixels
 * from its resting column over the length of the leg.
 */
function legs(rows: number, front: number, back: number): string[] {
  const out: string[] = [];
  for (let r = 0; r < rows; r++) {
    const t = r / Math.max(1, rows - 1);
    const a = 4 + Math.round(front * t);
    const b = 9 + Math.round(back * t);
    const boot = r >= rows - 2;
    out.push(
      row([
        [a, boot ? 4 : 3, boot ? 'b' : 'l'],
        [b, boot ? 4 : 3, boot ? 'b' : 'l'],
      ]),
    );
  }
  return out;
}

function shift(rows: string[], dx: number): string[] {
  if (dx === 0) return rows;
  return rows.map((r) => (dx > 0 ? '.'.repeat(dx) + r.slice(0, POSE_WIDTH - dx) : r.slice(-dx) + '.'.repeat(-dx)));
}

/** The hood seen from behind: no face. */
function faceless(rows: string[]): string[] {
  return rows.map((r) => r.replace(/[se]/g, 'h'));
}

/** Adds the resting spear: a column of `p` to the right of the torso, from the third row down. */
function withSpear(rows: string[]): string[] {
  return rows.map((r, i) => (i < 2 || r[13] !== '.' ? r : r.slice(0, 13) + 'p' + r.slice(14)));
}

const BODY = withSpear(TORSO);

/**
 * The pose for hero animation `name`, `elapsed` ticks after it started. Every pose is 16 pixels
 * wide and stands on its last row.
 */
export function fallbackPose(name: string, elapsed: number): string[] {
  const stride = Math.floor(elapsed / 6) % 2;
  switch (name) {
    case 'run':
      return [...HEAD, ...BODY, ...(stride === 0 ? legs(LEG_ROWS, 4, -3) : legs(LEG_ROWS, -3, 4))];
    case 'jump-up':
      return [...HEAD, ...BODY, ...legs(LEG_ROWS - 3, 2, -2)];
    case 'jump-down':
      return [...HEAD, ...BODY, ...legs(LEG_ROWS, 3, -3)];
    case 'crouch':
      return [...HEAD, ...BODY.slice(0, 7), ...legs(6, 3, -1)];
    case 'throw':
      return [...HEAD, ...TORSO_THROW, ...legs(LEG_ROWS, 0, 0)];
    case 'crouch-throw':
      return [...HEAD, ...TORSO_THROW.slice(0, 7), ...legs(6, 3, -1)];
    case 'climb':
      return [...faceless(HEAD), ...TORSO_BACK, ...(stride === 0 ? legs(LEG_ROWS, 2, -2) : legs(LEG_ROWS, -2, 2))];
    case 'hurt':
      return [...shift(HEAD, -2), ...shift(BODY, -1), ...legs(LEG_ROWS, 3, -3)];
    case 'death':
      return [...shift(HEAD, elapsed < 30 ? -2 : -3), ...BODY.slice(0, 7), ...legs(6, 3, -1)];
    default:
      return [...HEAD, ...BODY, ...legs(LEG_ROWS, 0, 0)];
  }
}

const ARMOUR_PALETTE: Record<string, number> = {
  h: 0x3a3f55ff,
  s: 0xe8c9a0ff,
  e: 0x20232fff,
  a: 0xaeb4c4ff,
  A: 0x6f7690ff,
  c: 0x7a2f3aff,
  l: 0x4a4f66ff,
  b: 0x2c2a30ff,
  p: 0xd8c070ff,
};

/** Without armour: a plain shirt, the cape stays. */
const SHIRT_PALETTE: Record<string, number> = { ...ARMOUR_PALETTE, a: 0xe0d6c0ff, A: 0xa89c84ff };

/**
 * Draws a pose with its feet centre at world pixel (`ax`, `ay`), where `ay` is the first pixel row
 * below the feet. Facing left mirrors it around that centre. Runs of one colour become one rectangle.
 */
export function drawFallbackHero(
  r: Renderer,
  pose: string[],
  variant: 'armour' | 'shirt',
  facing: 1 | -1,
  ax: number,
  ay: number,
): void {
  const palette = variant === 'armour' ? ARMOUR_PALETTE : SHIRT_PALETTE;
  const top = ay - pose.length;
  for (let j = 0; j < pose.length; j++) {
    const line = pose[j];
    let i = 0;
    while (i < line.length) {
      const ch = line[i];
      let n = 1;
      while (i + n < line.length && line[i + n] === ch) n++;
      const colour = palette[ch];
      if (colour !== undefined) {
        const x = facing === 1 ? ax - CENTRE + i : ax + CENTRE - i - n;
        r.rect(x, top + j, n, 1, colour, true);
      }
      i += n;
    }
  }
}
