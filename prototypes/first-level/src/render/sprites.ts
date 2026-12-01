/** Sprite sheet description for one pixel density, and the pure helpers that read it. */
export interface Animation {
  /** Cell indices into the sheet, counted left to right, top to bottom. */
  frames: number[];
  fps: number;
  loop: boolean;
  /** Index inside `frames` at whose start a throw spawns its projectile (hero animations only). */
  spawnFrame?: number;
}

export interface SheetMeta {
  /** Cell size in sheet pixels. */
  cell: [number, number];
  /** Anchor in cell pixels: where the sprite stands (bottom centre of the hitbox). */
  anchor: [number, number];
  grid: { columns: number; rows: number };
  animations: Record<string, Animation>;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

function pair(v: unknown): [number, number] | undefined {
  if (!Array.isArray(v) || v.length !== 2) return undefined;
  const [a, b] = v as unknown[];
  return typeof a === 'number' && typeof b === 'number' ? [a, b] : undefined;
}

/**
 * Turns an `assets/**.json` file (values per density under `x1` and `x2`) into the view for one
 * density. Extra keys (`variants`, `notes`, `weakSpot`, ...) are ignored. Returns `undefined`
 * when a required field is missing.
 */
export function parseSheetMeta(json: unknown, density: 1 | 2): SheetMeta | undefined {
  if (!isRecord(json) || !isRecord(json.cell) || !isRecord(json.anchor) || !isRecord(json.grid)) return undefined;
  const key = density === 1 ? 'x1' : 'x2';
  const cell = pair(json.cell[key]);
  const anchor = pair(json.anchor[key]);
  const { columns, rows } = json.grid;
  if (!cell || !anchor || typeof columns !== 'number' || typeof rows !== 'number') return undefined;

  const animations: Record<string, Animation> = {};
  if (isRecord(json.animations)) {
    for (const [name, a] of Object.entries(json.animations)) {
      if (!isRecord(a) || !Array.isArray(a.frames) || typeof a.fps !== 'number') continue;
      const anim: Animation = { frames: a.frames as number[], fps: a.fps, loop: a.loop === true };
      if (typeof a.spawnFrame === 'number') anim.spawnFrame = a.spawnFrame;
      animations[name] = anim;
    }
  }
  return { cell, anchor, grid: { columns, rows }, animations };
}

/** Top left corner of a cell in the sheet image, in sheet pixels. */
export function frameRect(meta: SheetMeta, frame: number): { sx: number; sy: number } {
  const col = frame % meta.grid.columns;
  const row = Math.floor(frame / meta.grid.columns);
  return { sx: col * meta.cell[0], sy: row * meta.cell[1] };
}

/** Cell index shown `tick` 60 Hz ticks after the animation started. Loops or holds the last frame. */
export function animFrame(anim: Pick<Animation, 'frames' | 'fps' | 'loop'>, tick: number): number {
  const n = anim.frames.length;
  const step = Math.floor((tick * anim.fps) / 60);
  return anim.frames[anim.loop ? step % n : Math.min(step, n - 1)];
}
