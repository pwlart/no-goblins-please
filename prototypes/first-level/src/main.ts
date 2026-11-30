const canvas = document.getElementById('game') as HTMLCanvasElement;
const gl = canvas.getContext('webgl2');

if (!gl) {
  document.body.textContent = 'This prototype needs a browser with WebGL2.';
} else {
  gl.clearColor(0x0b / 255, 0x0e / 255, 0x1a / 255, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);
}
