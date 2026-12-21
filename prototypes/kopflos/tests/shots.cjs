// Steps the bot through the game in Chromium and takes pictures: node tests/shots.cjs <out-dir> [width] [names]
const { chromium } = require('playwright'), path = require('path');
const at = { title: ['title', g => g.t > 1.2], grave: ['', g => g.p.x > 9 && g.s.st === 'fly'], ledge: ['', g => g.p.x > 35.5], crypt: ['', g => g.p.x > 77], beetle: ['', g => g.p.x > 80 && g.s.st === 'fly' && g.s.idle > .2], nib: ['', g => g.nib.st === 'run' && g.nib.x > 114.5], hen: ['', g => g.hen && g.hen.t > .45], lift: ['', g => g.lift.y1 > 9], boss: ['', g => g.boss.st === 'slam' && g.boss.t > .6], wave: ['', g => g.waves.length && g.waves[0].t > .25], shards: ['', g => g.shards.length && g.shards[0].y < 20], win: ['', g => g.phase === 'win'] };
(async () => {
  const [dir, w = 960, names] = process.argv.slice(2), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); let bad = 0;
  const pg = await b.newPage({ viewport: { width: +w, height: Math.round(w * 9 / 16) } }); pg.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !m.text().includes('ReadPixels')) { bad++; console.log(m.type(), m.text().slice(0, 600)); } }); pg.on('pageerror', e => { bad++; console.log('PAGE', e.stack.slice(0, 500)); });
  for (const [n, [q, f]] of Object.entries(at)) {
    if (names && !names.split(',').includes(n)) continue;
    await pg.goto('file://' + path.join(__dirname, '../kopflos.html') + '?capture&q=high&lang=de&' + q);
    const t = await pg.evaluate(f => { const c = eval(f); K.light(); let n = 0; while (!c(K.G) && n++ < 9000) K.run(1); K.show(1, .001); K.show(1, 1); for (let i = 0; i < 4; i++) { K.run(K.G.phase === 'win' ? 40 : 1); K.show(1, K.G.phase === 'win' ? .7 : 1 / 60); } return [K.G.t, K.G.p.x]; }, f.toString());
    await pg.waitForTimeout(700); await pg.screenshot({ path: path.join(dir, n + '.png') }); console.log(n, t.map(x => x.toFixed(1)).join(' '));
  }
  await b.close(); process.exitCode = bad ? 1 : 0;
})();
