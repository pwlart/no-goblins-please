// Builds laser-studies.html: one page with the code and every picture inside. Usage: node build.cjs
const fs = require('node:fs'), path = require('node:path');
const at = (...p) => path.join(__dirname, ...p), read = f => fs.readFileSync(at('src', f), 'utf8').replace(/\r\n/g, '\n');
const uri = (...p) => `'data:image/webp;base64,${fs.readFileSync(at(...p)).toString('base64')}'`;
const PICTURES = ['concrete', 'graffiti', 'crypt', 'cathedral-then', 'cathedral-now', 'city', 'ruins'];
const TILES = ['concrete', 'colours', 'wall', 'reaper', 'snake', 'bell', 'echo', 'swarm']; // in the order of META in main.js
const code = [
  ...['engine.js', 'figure.js', 'walls.js', 'levels.js', 'dark.js'].map(read), // one shared scope, so the order matters
  `const PICS={${PICTURES.map(n => `'${n}':${uri('pictures', n + '.webp')}`).join(',\n')}};`,
  `const SHOTS=[${TILES.map(n => uri('docs', n + '.webp')).join(',\n')}];`,
  read('main.js'),
].join('\n');
fs.writeFileSync(at('laser-studies.html'), read('shell.html').replace('/*CODE*/', () => code));
console.log('laser-studies.html', Math.round(fs.statSync(at('laser-studies.html')).size / 1024), 'KB');
