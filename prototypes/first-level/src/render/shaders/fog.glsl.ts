/**
 * Shaders of the atmosphere's full-resolution passes: fog with ground mist, and moonbeams. GLSL ES
 * 3.00, drawn with `RECT_VS` (see `stage.glsl.ts`). Every position is in device pixels, y down from
 * the top of the canvas.
 */

/** Hash-based value noise; no texture needed. */
const NOISE = `
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p, int octaves) {
  float sum = 0.0;
  float norm = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 3; i++) {
    if (i >= octaves) break;
    sum += amp * vnoise(p);
    norm += amp;
    p = p * 2.03 + 17.1;
    amp *= 0.5;
  }
  return sum / norm;
}`;

/**
 * Up to three layers of drifting value-noise fog, each scrolling with its own parallax factor and
 * thicker towards the world floor, plus a band of ground mist lying on the floor. With no layers it
 * draws only the mist (the thin foreground mist). Output is premultiplied: blend with ONE,
 * ONE_MINUS_SRC_ALPHA.
 */
export const FOG_FS = `#version 300 es
precision highp float;
uniform vec2 u_origin;    // device px of world (0, 0)
uniform float u_ppw;      // device px per world px
uniform vec2 u_cam;       // world px at the top left of the view
uniform float u_canvasH;
uniform float u_time;     // ticks
uniform vec3 u_tint;
uniform float u_strength;
uniform float u_floor;    // world y of the floor line
uniform float u_mist;     // ground mist at the view centre, 0 to 1
uniform float u_mistAlpha; // opacity of thick mist
uniform int u_layers;     // 0 to 3
uniform int u_octaves;    // 1 to 3
uniform float u_flash;    // lightning, 0 to 1
out vec4 o_color;
${NOISE}
// Per layer: parallax factor, noise scale (1 / world px), drift (world px per tick), opacity.
const vec3 FACTOR = vec3(0.3, 0.55, 0.85);
const vec3 SCALE = vec3(1.0 / 120.0, 1.0 / 75.0, 1.0 / 48.0);
const vec3 DRIFT = vec3(0.04, 0.07, 0.11);
const vec3 OPACITY = vec3(0.3, 0.24, 0.18);
// World px above the floor over which the fog thins out.
const float DEPTH = 170.0;
// The mist band around the floor line (world y minus the floor): it rises from -28 to -6, stays
// thick down to 4 and is gone at 16. Keep in step with MIST_BAND in fog.ts.
float mistBand(float dy) {
  return smoothstep(-28.0, -6.0, dy) * (1.0 - smoothstep(4.0, 16.0, dy));
}
void main() {
  vec2 dev = vec2(gl_FragCoord.x, u_canvasH - gl_FragCoord.y);
  vec2 w = (dev - u_origin) / u_ppw;  // world px
  vec2 s = w - u_cam;                  // position in the view, world px
  float keep = 1.0;
  if (u_layers > 0) {
    float low = mix(0.15, 1.0, smoothstep(u_floor - DEPTH, u_floor - 8.0, w.y));
    for (int i = 0; i < 3; i++) {
      if (i >= u_layers) break;
      // Wide, flat fog banks: the noise is stretched horizontally.
      vec2 p = vec2(s.x + u_cam.x * FACTOR[i] + u_time * DRIFT[i], (s.y + u_cam.y * FACTOR[i] * 0.2) * 2.2) * SCALE[i];
      float n = fbm(p + float(i) * 31.7, u_octaves);
      keep *= 1.0 - smoothstep(0.42, 0.82, n) * OPACITY[i] * low;
    }
  }
  float band = mistBand(w.y - u_floor);
  // The mist's noise only where the band is.
  if (u_mist > 0.0 && band > 0.0) {
    vec2 q = vec2((s.x + u_cam.x * 0.9 + u_time * 0.12) / 64.0, w.y / 9.0);
    keep *= 1.0 - band * u_mist * smoothstep(0.25, 0.75, fbm(q, u_octaves)) * u_mistAlpha;
  }
  float a = (1.0 - keep) * u_strength * (1.0 + u_flash * 0.5);
  vec3 col = mix(u_tint, vec3(0.80, 0.86, 1.0), u_flash * 0.5);
  // Dither against banding in the soft gradients.
  a = clamp(a + (hash(gl_FragCoord.xy) - 0.5) / 255.0, 0.0, 1.0);
  o_color = vec4(col * a, a);
}`;

/**
 * Moonbeams: shafts of moonlight in the air in front of the background. For each pixel the shader
 * marches towards the moon through the mid background layer's alpha (a radial blur of its
 * silhouette): how open that line is decides how much light reaches the pixel, so the ruins and the
 * trees cast long shadow rays with lit shafts between them, and the arches let light through. A slow
 * angular pattern splits the light into beams, and it fades out at `u_reach` from the moon; the pass
 * only covers that circle's box. Additive output.
 */
export const MOONBEAM_FS = `#version 300 es
precision highp float;
uniform sampler2D u_mid;
uniform vec2 u_midSize;      // image size, texels
uniform float u_midScale;    // layer px per texel
uniform float u_midShift;    // layer px the tiled layer is shifted left
uniform float u_midTop;      // layer px of the image's top edge
uniform vec2 u_layerOrigin;  // device px of layer pixel (0, 0)
uniform float u_layerScale;  // device px per layer px
uniform vec2 u_moon;         // device px
uniform float u_glow;        // radius of the bright halo round the moon, device px
uniform float u_reach;       // device px from the moon where the beams have faded out
uniform float u_time;        // ticks
uniform float u_strength;
uniform float u_canvasH;
out vec4 o_color;
${NOISE}
float midAlpha(vec2 dev) {
  vec2 lp = (dev - u_layerOrigin) / u_layerScale;
  float iy = (lp.y - u_midTop) / u_midScale;
  if (iy < 0.0 || iy >= u_midSize.y) return 0.0;
  float ix = mod((lp.x + u_midShift) / u_midScale, u_midSize.x);
  return texelFetch(u_mid, ivec2(int(ix), int(iy)), 0).a;
}
const int SAMPLES = 12;
void main() {
  vec2 dev = vec2(gl_FragCoord.x, u_canvasH - gl_FragCoord.y);
  vec2 toMoon = u_moon - dev;
  float dist = length(toMoon);
  float r = dist / u_reach;
  if (r >= 1.0) discard;
  // How open the line to the moon is. A per-pixel offset turns sampling steps into fine noise.
  float jitter = hash(gl_FragCoord.xy);
  float open = 0.0;
  for (int i = 0; i < SAMPLES; i++) {
    float t = (float(i) + jitter) / float(SAMPLES);
    open += 1.0 - midAlpha(dev + toMoon * t);
  }
  open /= float(SAMPLES);
  open *= open;
  // A few soft, wide beams fanning out from the moon, drifting very slowly. They fall into the
  // scene: rays pointing down are full, rays pointing up into the sky fade away.
  // Noise over the direction (not the angle, which jumps at +-pi and would leave a seam).
  vec2 dir = toMoon / max(dist, 1.0);
  float beams = 0.35 + 0.65 * smoothstep(0.25, 0.8, vnoise(dir * 4.0 + vec2(3.0 + u_time * 0.0015, 7.0)));
  float down = smoothstep(-0.3, 0.5, -dir.y);
  float halo = exp(-(dist * dist) / (u_glow * u_glow));
  float shaft = (1.0 - smoothstep(0.15, 1.0, r)) * beams * down;
  float a = open * (0.5 * halo + 0.5 * shaft) * u_strength;
  o_color = vec4(vec3(0.62, 0.72, 0.95) * a, 0.0);
}`;
