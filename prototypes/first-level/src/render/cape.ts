/**
 * Shifts the hero's pink cape towards crimson, in place (RGBA bytes): pixels of a saturated red to
 * magenta hue lose most of their blue and a little red and green. Brown, skin and metal are not touched.
 */
export function crimsonCape(data: Uint8ClampedArray): void {
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    // Red is the largest channel, blue is clearly above green (pink, not orange or brown), and it is saturated.
    if (data[i + 3] === 0 || r !== max || max === 0 || (max - min) / max < 0.5 || b <= g || b < 0.2 * r) continue;
    data[i] = Math.round(r * 0.93);
    data[i + 1] = Math.round(g * 0.85);
    data[i + 2] = Math.round(b * 0.5);
  }
}
