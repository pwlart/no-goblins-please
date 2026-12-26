// Small vector, quaternion and matrix helpers. Matrices are column-major arrays of 16 like WebGL wants them.
export const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  len: a => Math.hypot(a[0], a[1], a[2]),
  norm(a) { const l = V.len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  mix: (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k],
};

// Quaternions as [x, y, z, w].
export const Q = {
  axis(x, y, z, a) { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; },
  mul: (a, b) => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]],
  rot(q, v) { const c = V.cross(q, v), t = V.mul(c, 2), d = V.cross(q, t); return [v[0] + q[3] * t[0] + d[0], v[1] + q[3] * t[1] + d[1], v[2] + q[3] * t[2] + d[2]]; },
  // Shortest rotation that turns +Y into the unit vector d.
  fromY(d) { const c = [d[2], 0, -d[0]], w = 1 + d[1]; if (w < 1e-4) return [1, 0, 0, 0]; const l = Math.hypot(c[0], c[2], w); return [c[0] / l, 0, c[2] / l, w / l]; },
};

export const M = {
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; },
  persp(fy, as, n, f) { const t = 1 / Math.tan(fy / 2); return [t / as, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]; },
  ortho(w, h, n, f) { return [1 / w, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]; },
  look(e, t, u) { const z = V.norm(V.sub(e, t)), x = V.norm(V.cross(u, z)), y = V.cross(z, x); return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V.dot(x, e), -V.dot(y, e), -V.dot(z, e), 1]; },
  inv(a) {
    const o = new Float32Array(16), g = (i, j, k, l) => a[i] * a[j] - a[k] * a[l];
    const s = [g(0, 5, 1, 4), g(0, 6, 2, 4), g(0, 7, 3, 4), g(1, 6, 2, 5), g(1, 7, 3, 5), g(2, 7, 3, 6), g(8, 13, 9, 12), g(8, 14, 10, 12), g(8, 15, 11, 12), g(9, 14, 10, 13), g(9, 15, 11, 13), g(10, 15, 11, 14)];
    const d = 1 / (s[0] * s[11] - s[1] * s[10] + s[2] * s[9] + s[3] * s[8] - s[4] * s[7] + s[5] * s[6]);
    o[0] = (a[5] * s[11] - a[6] * s[10] + a[7] * s[9]) * d; o[1] = (a[2] * s[10] - a[1] * s[11] - a[3] * s[9]) * d; o[2] = (a[13] * s[5] - a[14] * s[4] + a[15] * s[3]) * d; o[3] = (a[10] * s[4] - a[9] * s[5] - a[11] * s[3]) * d;
    o[4] = (a[6] * s[8] - a[4] * s[11] - a[7] * s[7]) * d; o[5] = (a[0] * s[11] - a[2] * s[8] + a[3] * s[7]) * d; o[6] = (a[14] * s[2] - a[12] * s[5] - a[15] * s[1]) * d; o[7] = (a[8] * s[5] - a[10] * s[2] + a[11] * s[1]) * d;
    o[8] = (a[4] * s[10] - a[5] * s[8] + a[7] * s[6]) * d; o[9] = (a[1] * s[8] - a[0] * s[10] - a[3] * s[6]) * d; o[10] = (a[12] * s[4] - a[13] * s[2] + a[15] * s[0]) * d; o[11] = (a[9] * s[2] - a[8] * s[4] - a[11] * s[0]) * d;
    o[12] = (a[5] * s[7] - a[4] * s[9] - a[6] * s[6]) * d; o[13] = (a[0] * s[9] - a[1] * s[7] + a[2] * s[6]) * d; o[14] = (a[13] * s[1] - a[12] * s[3] - a[14] * s[0]) * d; o[15] = (a[8] * s[3] - a[9] * s[1] + a[10] * s[0]) * d;
    return o;
  },
  // The six clip planes of a view-projection matrix, each [a, b, c, d] with a*x + b*y + c*z + d >= 0 inside.
  planes(m) { const o = []; for (let i = 0; i < 3; i++) for (const s of [1, -1]) o.push([m[3] + s * m[i], m[7] + s * m[4 + i], m[11] + s * m[8 + i], m[15] + s * m[12 + i]]); return o; },
  // Is the box [x0, y0, z0, x1, y1, z1] at least partly inside all planes?
  sees(planes, b) { for (const p of planes) if (p[0] * (p[0] > 0 ? b[3] : b[0]) + p[1] * (p[1] > 0 ? b[4] : b[1]) + p[2] * (p[2] > 0 ? b[5] : b[2]) + p[3] < 0) return false; return true; },
};
