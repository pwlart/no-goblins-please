/**
 * The lit composite (see `PresentPass` in `gl.ts`): a pixel layer drawn at device resolution with its
 * light, `lit = base * (ambient + light) + emissive glow`, plus a faint moon rim on the playfield's
 * edges that face the moon. Where the playfield's unlit mask is set (a sprite flashing white), the
 * pixel keeps its own colour. GLSL ES 3.00, drawn with `FULL_VS` (see `stage.glsl.ts`) under the
 * view's scissor.
 *
 * The lit colour goes through a soft shoulder before the glow is added: above `SHOULDER_KNEE` the
 * brightest channel is compressed towards 1 and the others keep their ratio to it, so a sprite next to
 * a torch gets brighter in its own hue instead of clipping to cream. Only the glow cores (the flames
 * themselves) may rise above 1, which the scene's float target and the bloom use.
 *
 * Characters (the unlit mask's green channel) get the light capped and cooled: the light's brightness is
 * compressed towards `ACTOR_CAP` and mostly stripped of its colour, so next to a torch the hero stays
 * cool silver against the warm stone instead of turning peach.
 */
export const COMPOSITE_FS = `#version 300 es
precision highp float;
uniform sampler2D u_layer;   // the pixel layer, row 0 its top row, premultiplied
uniform sampler2D u_light;   // light / range over the view, LINEAR, row 0 the bottom of the view
uniform sampler2D u_glow;    // the glow cores, the same way
uniform sampler2D u_unlit;   // the playfield's unlit mask, like the layer: red, the share left unlit
uniform vec2 u_layerOrigin;  // device px of layer pixel (0, 0)
uniform float u_layerScale;  // device px per layer px
uniform float u_canvasH;
uniform vec4 u_view;         // left, top, width, height (device px)
uniform vec3 u_ambient;
uniform float u_lightGain;   // range times the share of the light this layer takes
uniform float u_glowGain;    // range for the playfield, 0 for the background
uniform float u_unlitGain;   // 1 for the playfield, 0 for the background
uniform vec3 u_rim;          // moon rim colour times strength; 0: no rim
uniform vec2 u_moon;         // device px
uniform int u_rimOffset;     // layer px to the neighbour that is looked at
out vec4 o_color;
const float SHOULDER_KNEE = 0.7;
vec3 shoulder(vec3 c) {
  float m = max(c.r, max(c.g, c.b));
  if (m <= SHOULDER_KNEE) return c;
  float room = 1.0 - SHOULDER_KNEE;
  return c * ((SHOULDER_KNEE + room * (1.0 - exp(-(m - SHOULDER_KNEE) / room))) / m);
}
// The most light an actor takes (its luminance), the share of the light's colour it loses, and the cool
// tint of what is left (a counterweight to the warm highlights of the grade).
const float ACTOR_CAP = 0.42;
const float ACTOR_GREY = 0.8;
// The share of the emissive glow an actor does not take.
const float ACTOR_GLOW_CUT = 0.85;
const vec3 ACTOR_TINT = vec3(0.9, 0.98, 1.12);
vec3 actorLight(vec3 light) {
  float lum = dot(light, vec3(0.299, 0.587, 0.114));
  if (lum <= 1e-4) return light;
  float capped = ACTOR_CAP * (1.0 - exp(-lum / ACTOR_CAP));
  return mix(light * (capped / lum), vec3(capped) * ACTOR_TINT, ACTOR_GREY);
}
vec4 layerTexel(ivec2 t) {
  return texelFetch(u_layer, clamp(t, ivec2(0), textureSize(u_layer, 0) - 1), 0);
}
void main() {
  vec2 dev = vec2(gl_FragCoord.x, u_canvasH - gl_FragCoord.y);
  // The same layer pixel a NEAREST-sampled quad of the layer would show here.
  ivec2 t = ivec2(floor((dev - u_layerOrigin) / u_layerScale));
  vec4 base = layerTexel(t);
  vec2 uv = vec2((dev.x - u_view.x) / u_view.z, 1.0 - (dev.y - u_view.y) / u_view.w);
  vec4 mask = texelFetch(u_unlit, clamp(t, ivec2(0), textureSize(u_unlit, 0) - 1), 0);
  vec3 light = texture(u_light, uv).rgb * u_lightGain;
  float actor = clamp(mask.g * u_unlitGain, 0.0, 1.0);
  if (actor > 0.0) light = mix(light, actorLight(light), actor);
  vec3 rgb = base.rgb * (u_ambient + light);
  if (base.a > 0.0 && max(u_rim.r, max(u_rim.g, u_rim.b)) > 0.0) {
    // How open the layer is next to this pixel, towards the moon: the alpha's step across the edge,
    // looked at horizontally and vertically and weighted by the moon's direction. Per layer pixel, so
    // the rim stays on whole art pixels.
    vec2 moon = (u_moon - u_layerOrigin) / u_layerScale;
    vec2 dir = moon - (vec2(t) + 0.5);
    vec2 w = abs(dir) / max(abs(dir.x) + abs(dir.y), 1e-3);
    ivec2 s = ivec2(sign(dir)) * u_rimOffset;
    float open = w.x * (1.0 - layerTexel(t + ivec2(s.x, 0)).a) + w.y * (1.0 - layerTexel(t + ivec2(0, s.y)).a);
    rgb += u_rim * base.a * open;
  }
  rgb = shoulder(rgb);
  rgb = mix(rgb, base.rgb, clamp(mask.r * u_unlitGain, 0.0, 1.0));
  // A flame behind a character does not make the character shine.
  rgb += texture(u_glow, uv).rgb * u_glowGain * (1.0 - ACTOR_GLOW_CUT * actor);
  o_color = vec4(rgb, base.a);
}`;
