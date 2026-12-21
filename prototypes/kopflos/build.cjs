// Joins the sources into one offline page: node build.cjs
const fs = require('fs'), p = f => require('path').join(__dirname, f), read = f => fs.readFileSync(p('src/' + f), 'utf8');
const js = ['sim.js', 'gl.js', 'world.js', 'actors.js', 'audio.js', 'main.js'].map(read).join('\n').replace(/^if \(typeof module.*$/m, '');
fs.writeFileSync(p('kopflos.html'), read('index.html').replace('/*SCRIPT*/', () => js)); console.log('kopflos.html', (fs.statSync(p('kopflos.html')).size / 1024).toFixed(0) + ' kB');
