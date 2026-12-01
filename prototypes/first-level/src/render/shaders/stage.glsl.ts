/**
 * Generic shaders of the full-resolution stage (see `screen.ts`): drawing a pixel layer upscaled,
 * copying the composed scene to the canvas, quads over the canvas or a device-pixel rectangle, and
 * the soft additive quads. GLSL ES 3.00. Positions are device pixels, y down from the top of the
 * canvas, unless stated otherwise.
 */

/**
 * A pixel layer as a textured quad. `u_rect` is left, top, right, bottom in clip space; texture row 0
 * (the layer's top row) goes to the `top` edge.
 */
export const LAYER_VS = `#version 300 es
uniform vec4 u_rect;
out vec2 v_uv;
void main() {
  // Triangle strip: top left, top right, bottom left, bottom right.
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  v_uv = corner;
  gl_Position = vec4(mix(u_rect.xy, u_rect.zw, corner), 0.0, 1.0);
}`;

/** Samples the layer (NEAREST: every layer pixel covers whole device pixels). */
export const LAYER_FS = `#version 300 es
precision highp float;
uniform sampler2D u_layer;
in vec2 v_uv;
out vec4 o_color;
void main() {
  o_color = texture(u_layer, v_uv);
}`;

/** A quad over the whole render target; the scissor limits it. */
export const FULL_VS = `#version 300 es
void main() {
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

/** A quad over the device-pixel rectangle `u_rect` (left, top, right, bottom) of a `u_canvas`-sized target. */
export const RECT_VS = `#version 300 es
uniform vec4 u_rect;
uniform vec2 u_canvas;
void main() {
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  vec2 dev = mix(u_rect.xy, u_rect.zw, corner);
  gl_Position = vec4(dev.x / u_canvas.x * 2.0 - 1.0, 1.0 - dev.y / u_canvas.y * 2.0, 0.0, 1.0);
}`;

/** Copies a canvas-sized texture pixel for pixel (with `FULL_VS`): the composed scene to the canvas. */
export const COPY_FS = `#version 300 es
precision highp float;
uniform sampler2D u_scene;
out vec4 o_color;
void main() {
  o_color = vec4(texelFetch(u_scene, ivec2(gl_FragCoord.xy), 0).rgb, 1.0);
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
