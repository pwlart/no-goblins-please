// Exercise the WebGL sky in the page already loaded by the offline browser check.
const assert = require('node:assert/strict');

module.exports = async function checkSky(page) {
  const result = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 640; canvas.height = 280;
    const gl = canvas.getContext('webgl', { alpha: false, antialias: false });
    if (!gl) throw Error('A WebGL context is required for the sky check');
    try {
      const render = makeVesperRenderer(gl);
      function pixels(seconds, starDensity, orbit) {
        const view = VesperScene.viewAt(seconds, { settings: { starDensity, orbit } });
        // Hold the camera still while the sky follows the scene clock. The crop is
        // wholly above the lunar disc and the highest roof.
        render({ ...view, offset: () => 0 });
        const rgba = new Uint8Array(512 * 32 * 4);
        gl.readPixels(24, 246, 512, 32, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
        return rgba;
      }
      function stars(seconds, orbit) {
        const full = pixels(seconds, 1, orbit), dark = pixels(seconds, 0, orbit);
        const light = new Uint8Array(full.length / 4);
        for (let i = 0; i < light.length; i++) {
          const k = 4 * i;
          light[i] = Math.max(0, full[k] - dark[k], full[k+1] - dark[k+1], full[k+2] - dark[k+2]);
        }
        return light;
      }
      const still = stars(0, 0), stillLater = stars(6, 0), moving = stars(0, 1), later = stars(6, 1);
      const again = stars(24, 1), repeat = stars(0, 1);
      const count = (a, predicate) => a.reduce((n, value, i) => n + Number(predicate(value, i)), 0);
      return {
        stars: count(moving, v => v > 12),
        frozen: count(still, (v, i) => Math.abs(v - stillLater[i]) > 5),
        gained: count(later, (v, i) => v - moving[i] > 12),
        lost: count(moving, (v, i) => v - later[i] > 12),
        changedAtSeam: count(moving, (v, i) => v !== again[i] || v !== repeat[i]),
      };
    } finally { gl.getExtension('WEBGL_lose_context')?.loseContext(); }
  });
  assert.ok(result.stars >= 10, 'density reveals stars in the sky above the moon');
  assert.ok(result.frozen <= Math.max(3, result.stars * .02), 'zero orbit keeps the stars still');
  assert.ok(result.gained >= 8 && result.lost >= 8, 'orbital motion relocates stars with the camera held still');
  assert.equal(result.changedAtSeam, 0, 'seeking and looping reproduce the same star pixels');
};
