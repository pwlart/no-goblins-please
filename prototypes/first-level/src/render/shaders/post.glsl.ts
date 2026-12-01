/**
 * The post-processing shaders (see `post.ts`): the bloom chain (threshold, downsample, upsample) and
 * the final composite to the canvas (shake, bloom, grading, vignette, grain). GLSL ES 3.00, all drawn
 * with `FULL_VS` over a whole render target, device pixels, y up from the bottom (GL orientation).
 */

/**
 * The first bloom level: the scene at half resolution, each 2 x 2 block averaged after a soft
 * threshold on its brightest channel, so only what is brighter than `u_threshold` (plus a knee) blooms,
 * in its own colour.
 */
export const BLOOM_PREFILTER_FS = `#version 300 es
precision highp float;
uniform sampler2D u_scene;
uniform float u_threshold;
uniform float u_knee;
out vec4 o_color;
vec3 bright(vec3 c) {
  float b = max(c.r, max(c.g, c.b));
  float soft = clamp(b - u_threshold + u_knee, 0.0, 2.0 * u_knee);
  soft = soft * soft / (4.0 * u_knee + 1e-4);
  return c * (max(soft, b - u_threshold) / max(b, 1e-4));
}
void main() {
  ivec2 size = textureSize(u_scene, 0);
  ivec2 p = ivec2(gl_FragCoord.xy) * 2;
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    ivec2 q = clamp(p + ivec2(i & 1, i >> 1), ivec2(0), size - 1);
    sum += bright(texelFetch(u_scene, q, 0).rgb);
  }
  o_color = vec4(sum * 0.25, 1.0);
}`;

/** Half the resolution of a bloom level: four bilinear taps, each covering a 2 x 2 block of the source. */
export const BLOOM_DOWN_FS = `#version 300 es
precision highp float;
uniform sampler2D u_src;
uniform vec2 u_dst;   // size of the target in px
out vec4 o_color;
void main() {
  vec2 uv = gl_FragCoord.xy / u_dst;
  vec2 t = 1.0 / vec2(textureSize(u_src, 0));
  vec3 c = texture(u_src, uv + vec2(-1.0, -1.0) * t).rgb
         + texture(u_src, uv + vec2( 1.0, -1.0) * t).rgb
         + texture(u_src, uv + vec2(-1.0,  1.0) * t).rgb
         + texture(u_src, uv + vec2( 1.0,  1.0) * t).rgb;
  o_color = vec4(c * 0.25, 1.0);
}`;

/** A 3 x 3 tent filter of a smaller level, added onto the next larger one (blend ONE, ONE). */
export const BLOOM_UP_FS = `#version 300 es
precision highp float;
uniform sampler2D u_src;
uniform vec2 u_dst;
uniform float u_weight;
out vec4 o_color;
void main() {
  vec2 uv = gl_FragCoord.xy / u_dst;
  vec2 t = 1.0 / vec2(textureSize(u_src, 0));
  vec3 c = texture(u_src, uv + vec2(-1.0, -1.0) * t).rgb
         + texture(u_src, uv + vec2( 0.0, -1.0) * t).rgb * 2.0
         + texture(u_src, uv + vec2( 1.0, -1.0) * t).rgb
         + texture(u_src, uv + vec2(-1.0,  0.0) * t).rgb * 2.0
         + texture(u_src, uv).rgb * 4.0
         + texture(u_src, uv + vec2( 1.0,  0.0) * t).rgb * 2.0
         + texture(u_src, uv + vec2(-1.0,  1.0) * t).rgb
         + texture(u_src, uv + vec2( 0.0,  1.0) * t).rgb * 2.0
         + texture(u_src, uv + vec2( 1.0,  1.0) * t).rgb;
  o_color = vec4(c * (u_weight / 16.0), 1.0);
}`;

/**
 * The final composite, the scene to the canvas inside the view (outside it the scene is copied):
 *   1. the scene, shifted by the shake (whole device pixels, edge pixels repeat at the view's border)
 *   2. plus the bloom, then a hue-keeping shoulder: the brightest channel above `TONE_KNEE` is compressed
 *      into 1 and the others keep their ratio to it, with a slow turn to white far above 1, so hot cores
 *      stay gold (white only at the very centre) and a lit hero next to a torch keeps his colours
 *   3. grading: gain, lift (raises the shadows), gamma, saturation, a tint on the highlights and, in the
 *      storm and the arena, a correction of the olive and sage that warm torch light makes of teal stone
 *   4. vignette, from the unshaken view
 *   5. grain, one value per art pixel, from a hash of the pixel and the tick's seed
 */
export const POST_FS = `#version 300 es
precision highp float;
uniform sampler2D u_scene;
uniform sampler2D u_bloom;
uniform vec4 u_view;          // left, bottom, width, height of the view in device px (GL orientation); width 0: no view
uniform vec2 u_shake;         // device px
uniform float u_scale;        // device px per art pixel
uniform float u_bloomGain;
uniform float u_tonemap;
uniform vec3 u_lift;
uniform vec3 u_gamma;
uniform vec3 u_gain;
uniform float u_saturation;
uniform vec3 u_highlight;
uniform float u_warmFix;
uniform float u_vignette;
uniform float u_grain;
uniform uint u_seed;
out vec4 o_color;

const float TONE_KNEE = 0.9;
vec3 tonemap(vec3 c) {
  float m = max(c.r, max(c.g, c.b));
  if (m <= TONE_KNEE) return c;
  float room = 1.0 - TONE_KNEE;
  float s = TONE_KNEE + room * (1.0 - exp(-(m - TONE_KNEE) / room));
  vec3 mapped = c * (s / m);
  return mix(mapped, vec3(s), 0.55 * smoothstep(1.2, 4.0, m));
}

uint pcg(uint v) {
  uint s = v * 747796405u + 2891336453u;
  uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u;
  return (w >> 22u) ^ w;
}

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec2 f = gl_FragCoord.xy;
  bool inside = u_view.z > 0.0 && f.x >= u_view.x && f.x < u_view.x + u_view.z && f.y >= u_view.y && f.y < u_view.y + u_view.w;
  if (!inside) {
    o_color = vec4(texelFetch(u_scene, p, 0).rgb, 1.0);
    return;
  }
  ivec2 lo = ivec2(u_view.xy);
  ivec2 hi = lo + ivec2(u_view.zw) - 1;
  ivec2 sp = clamp(p - ivec2(u_shake), lo, hi);
  vec3 c = texelFetch(u_scene, sp, 0).rgb;
  c += texture(u_bloom, (vec2(sp) + 0.5) / vec2(textureSize(u_scene, 0))).rgb * u_bloomGain;
  if (u_tonemap > 0.5) c = tonemap(c);

  c *= u_gain;
  c += u_lift * (1.0 - clamp(c, 0.0, 1.0));
  c = pow(max(c, vec3(0.0)), 1.0 / u_gamma);
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, u_saturation);
  c *= mix(vec3(1.0), u_highlight, smoothstep(0.08, 0.6, l));
  // Warm light on teal stone multiplies to olive or sage: where green stands out over red and blue, pull it
  // down to their mean, which leaves grey-teal for the cool tones and brown for the yellow-green ones.
  float rb = 0.5 * (c.r + c.b);
  c.g = mix(c.g, rb, u_warmFix * clamp((c.g - rb) * 20.0, 0.0, 1.0));

  vec2 q = (f - u_view.xy) / u_view.zw * 2.0 - 1.0;
  c *= 1.0 - u_vignette * smoothstep(0.4, 1.5, length(q * vec2(1.0, 1.25)));
  // The lower part of the view sinks into a cool haze (q.y is -1 at the bottom): the brick of the floor fades out.
  c = mix(c, c * 0.42 + vec3(0.025, 0.035, 0.08), 1.3 * u_vignette * smoothstep(-0.1, -1.0, q.y));

  // One grain value per art pixel; mids carry it most, the darkest and brightest least.
  ivec2 cell = ivec2(floor((f - u_view.xy) / u_scale));
  uint h = pcg(uint(cell.x) + pcg(uint(cell.y) + pcg(u_seed)));
  float n = float(h & 0xffffu) / 65535.0 - 0.5;
  c += n * u_grain * (1.0 - 0.6 * abs(2.0 * l - 1.0));

  o_color = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;
