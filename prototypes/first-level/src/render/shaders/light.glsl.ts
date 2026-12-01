/**
 * Shaders of the light buffer (see `light.ts`): additive point lights with soft shadows, drawn as one
 * quad per light into the view at reduced resolution. GLSL ES 3.00. The buffer's row 0 is
 * the bottom of the view (GL orientation); positions are device pixels, y down from the canvas top,
 * unless stated otherwise.
 */

/** The quad of a light: its radius box, in the light buffer's clip space. */
export const LIGHT_VS = `#version 300 es
layout(location = 0) in vec4 a_light;  // x, y, radius (world px), intensity
layout(location = 1) in vec3 a_color;  // 0 to 1
layout(location = 2) in vec2 a_corner; // -1 or 1 on each axis
uniform vec2 u_origin;  // device px of world (0, 0)
uniform float u_ppw;    // device px per world px
uniform vec4 u_view;    // the view: left, top, width, height (device px)
flat out vec4 v_light;
flat out vec3 v_color;
void main() {
  vec2 dev = u_origin + (a_light.xy + a_corner * a_light.z) * u_ppw;
  vec2 uv = (dev - u_view.xy) / u_view.zw;
  gl_Position = vec4(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, 0.0, 1.0);
  v_light = a_light;
  v_color = a_color;
}`;

/**
 * One light at one buffer pixel. The diffuse light falls off smoothly to 0 at the radius; with
 * `u_steps` above 0 a march towards the light through the occlusion texture (one texel per tile, 1
 * for a solid tile) darkens it by the solid it passes: fully once SOFTNESS world px of rock lie on
 * the line, partly where the line only grazes a corner, which softens the shadow's edge, and a
 * per-pixel offset of the samples turns their steps into fine noise. The march leaves out the first
 * SKIP_RECEIVER px at the lit point, so the faces of walls and floors that look at the light are lit
 * a little way in, and the last SKIP_LIGHT px at the light, so a light at a wall (a spear's tip in
 * the rock) does not shadow itself. A small glow core around the light goes to the second target
 * (the emissive glow): never shadowed. Both outputs are divided by the buffer's range (`u_gain`).
 */
export const LIGHT_FS = `#version 300 es
precision highp float;
uniform vec2 u_origin;
uniform float u_ppw;
uniform vec4 u_view;
uniform vec2 u_size;       // the light buffer, px
uniform sampler2D u_occ;   // occlusion, one texel per tile, row 0 the top tile row
uniform int u_steps;       // march steps, at most 24; 0: no shadows
uniform float u_gain;      // 1 / range
flat in vec4 v_light;
flat in vec3 v_color;
layout(location = 0) out vec4 o_light;
layout(location = 1) out vec4 o_glow;
const float TILE = 16.0;
const float SKIP_RECEIVER = 10.0;
const float SKIP_LIGHT = 6.0;
// World px between two samples; fewer samples on short lines.
const float STEP = 4.0;
const float SOFTNESS = 14.0;
// Glow core: its strength at the centre and its radius as a share of the light's (at least 3 px).
const float GLOW = 0.3;
const float CORE = 0.07;
// The share of its light a source gives at distance 0, rising to the full amount at NEAR_RANGE world px.
const float NEAR_CAP = 0.32;
const float NEAR_RANGE = 48.0;
// Interleaved gradient noise: an even, fine-grained offset per pixel that the upsampling smooths.
float ign(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}
// Outside the map nothing blocks the light.
float solid(vec2 w) {
  ivec2 t = ivec2(floor(w / TILE));
  ivec2 size = textureSize(u_occ, 0);
  if (t.x < 0 || t.y < 0 || t.x >= size.x || t.y >= size.y) return 0.0;
  return texelFetch(u_occ, t, 0).r;
}
float shadow(vec2 p, vec2 l, float d) {
  float len = d - SKIP_RECEIVER - SKIP_LIGHT;
  if (len <= 0.0) return 1.0;
  vec2 dir = (l - p) / d;
  int n = min(u_steps, int(ceil(len / STEP)));
  float stepLen = len / float(n);
  float jitter = ign(gl_FragCoord.xy);
  float depth = 0.0;
  for (int i = 0; i < 24; i++) {
    if (i >= n) break;
    depth += solid(p + dir * (SKIP_RECEIVER + (float(i) + jitter) * stepLen)) * stepLen;
  }
  return 1.0 - smoothstep(0.0, SOFTNESS, depth);
}
void main() {
  vec2 dev = vec2(u_view.x + gl_FragCoord.x / u_size.x * u_view.z, u_view.y + (1.0 - gl_FragCoord.y / u_size.y) * u_view.w);
  vec2 p = (dev - u_origin) / u_ppw;
  float d = length(v_light.xy - p);
  float r = v_light.z;
  if (d >= r) discard;
  float q = 1.0 - (d * d) / (r * r);
  float lit = q * q;
  // Close to the source the light is capped, so what stands at a torch (the hero) keeps its shading
  // instead of clipping to one flat colour; the glow core below still makes the flame itself shine.
  lit *= mix(NEAR_CAP, 1.0, smoothstep(0.0, NEAR_RANGE, d));
  if (u_steps > 0) lit *= shadow(p, v_light.xy, d);
  float core = max(3.0, r * CORE);
  float glow = exp(-(d * d) / (core * core)) * GLOW;
  vec3 c = v_color * v_light.w * u_gain;
  o_light = vec4(c * lit, 1.0);
  o_glow = vec4(c * glow, 1.0);
}`;
