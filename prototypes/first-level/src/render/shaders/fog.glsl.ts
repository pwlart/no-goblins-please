/**
 * Shaders of the atmosphere's full-resolution passes: fog with ground mist, moonbeams, and the soft
 * additive quads that draw rain streaks, glow particles and the lightning flash. GLSL ES 3.00.
 * Every position is in device pixels, y down from the top of the canvas.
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

/** A quad over the whole canvas; the scissor keeps the pass inside the view. */
export const FULL_VS = `#version 300 es
void main() {
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

/**
 * Up to three layers of drifting value-noise fog, each scrolling with its own parallax factor,
 * thicker towards the bottom of the view, plus a flat band of ground mist at the bottom. Output is
 * premultiplied: blend with ONE, ONE_MINUS_SRC_ALPHA.
 */
export const FOG_FS = `#version 300 es
precision highp float;
uniform vec2 u_origin;    // device px of world (0, 0)
uniform float u_ppw;      // device px per world px
uniform vec2 u_cam;       // world px at the top left of the view
uniform vec2 u_view;      // view size, world px
uniform float u_canvasH;
uniform float u_time;     // ticks
uniform vec3 u_tint;
uniform float u_strength;
uniform float u_mist;     // ground mist, 0 to 1
uniform int u_layers;     // 1 to 3
uniform int u_octaves;    // 2 or 3
uniform float u_flash;    // lightning, 0 to 1
out vec4 o_color;
${NOISE}
// Per layer: parallax factor, noise scale (1 / world px), drift (world px per tick), opacity.
const vec3 FACTOR = vec3(0.3, 0.55, 0.85);
const vec3 SCALE = vec3(1.0 / 120.0, 1.0 / 75.0, 1.0 / 48.0);
const vec3 DRIFT = vec3(0.04, 0.07, 0.11);
const vec3 OPACITY = vec3(0.2, 0.15, 0.12);
void main() {
  vec2 dev = vec2(gl_FragCoord.x, u_canvasH - gl_FragCoord.y);
  vec2 s = (dev - u_origin) / u_ppw - u_cam;   // position in the view, world px
  float h = clamp(s.y / u_view.y, 0.0, 1.0);    // 0 at the top, 1 at the bottom
  float low = mix(0.12, 1.0, smoothstep(0.2, 1.0, h));
  float keep = 1.0;
  for (int i = 0; i < 3; i++) {
    if (i >= u_layers) break;
    // Wide, flat fog banks: the noise is stretched horizontally.
    vec2 p = vec2(s.x + u_cam.x * FACTOR[i] + u_time * DRIFT[i], (s.y + u_cam.y * FACTOR[i] * 0.2) * 2.2) * SCALE[i];
    float n = fbm(p + float(i) * 31.7, u_octaves);
    keep *= 1.0 - smoothstep(0.42, 0.82, n) * OPACITY[i] * low;
  }
  if (u_mist > 0.0) {
    vec2 q = vec2((s.x + u_cam.x * 0.9 + u_time * 0.12) / 64.0, (s.y + u_cam.y * 0.18) / 9.0);
    float band = smoothstep(0.66, 1.0, h);
    keep *= 1.0 - band * u_mist * smoothstep(0.25, 0.75, fbm(q, u_octaves)) * 0.42;
  }
  float a = (1.0 - keep) * u_strength * (1.0 + u_flash * 0.5);
  vec3 col = mix(u_tint, vec3(0.80, 0.86, 1.0), u_flash * 0.5);
  // Dither against banding in the soft gradients.
  a = clamp(a + (hash(gl_FragCoord.xy) - 0.5) / 255.0, 0.0, 1.0);
  o_color = vec4(col * a, a);
}`;

/**
 * Moonbeams: a screen-space radial blur towards the moon of what the moon lights, the sky around it
 * where the mid background layer does not cover it. Gaps in the layer's silhouettes (arches,
 * windows) become soft shafts. Additive output.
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
uniform float u_glow;        // radius of the moon's glow, device px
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
// What the moon lights at a point: its glow, unless the mid layer covers the point.
float lit(vec2 dev) {
  float d = length(dev - u_moon) / u_glow;
  return (1.0 - midAlpha(dev)) * exp(-d * d);
}
const int SAMPLES = 20;
void main() {
  vec2 dev = vec2(gl_FragCoord.x, u_canvasH - gl_FragCoord.y);
  vec2 toMoon = u_moon - dev;
  // A per-pixel offset turns sampling steps into fine noise instead of bands.
  float jitter = hash(gl_FragCoord.xy);
  float sum = 0.0;
  float weight = 1.0;
  float total = 0.0;
  for (int i = 0; i < SAMPLES; i++) {
    float t = (float(i) + jitter) / float(SAMPLES);
    sum += lit(dev + toMoon * t) * weight;
    total += weight;
    weight *= 0.93;
  }
  float a = sum / total * u_strength;
  o_color = vec4(vec3(0.62, 0.72, 0.95) * a, 0.0);
}`;

/** Soft additive quads (see `SoftQuads`). */
export const SOFT_VS = `#version 300 es
layout(location = 0) in vec2 a_pos;
layout(location = 1) in vec2 a_uv;
layout(location = 2) in float a_shape;
layout(location = 3) in vec4 a_color;
uniform vec2 u_canvas;
out vec2 v_uv;
flat out float v_shape;
flat out vec4 v_color;
void main() {
  v_uv = a_uv;
  v_shape = a_shape;
  v_color = a_color;
  gl_Position = vec4(a_pos.x / u_canvas.x * 2.0 - 1.0, 1.0 - a_pos.y / u_canvas.y * 2.0, 0.0, 1.0);
}`;

export const SOFT_FS = `#version 300 es
precision highp float;
in vec2 v_uv;
flat in float v_shape;
flat in vec4 v_color;
out vec4 o_color;
void main() {
  float a = v_color.a;
  if (v_shape > 1.5) {
    // Glow: a soft disc.
    float d = clamp(1.0 - length(v_uv), 0.0, 1.0);
    a *= d * d;
  } else if (v_shape > 0.5) {
    // Streak: soft across, fading from the head (v = 1) to the tail (v = 0).
    a *= (1.0 - abs(v_uv.x)) * v_uv.y;
  }
  o_color = vec4(v_color.rgb * a, a);
}`;
