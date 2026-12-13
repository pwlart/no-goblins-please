// The pack script writes two forms of the page: the whole page, and the game alone. Each test runs the script into a temporary directory.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { toolScripts, toolGlobals } = require('../vesper-tool-list.cjs');

const script = path.resolve(__dirname, '../pack-vesper.cjs');
const demo = path.resolve(__dirname, '../../demos/vesper-lines');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'vesper-pack-'));
process.on('exit', () => fs.rmSync(temp, { recursive: true, force: true }));
const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', maxBuffer: 1 << 28 });
const pack = (name, ...flags) => {
  const out = path.join(temp, name), result = run(...flags, out);
  assert.equal(result.status, 0, result.stderr);
  return fs.readFileSync(out, 'utf8');
};
// Build once per form; the packs carry the scores, so each is a few megabytes.
let whole, game;
const getWhole = () => whole ??= pack('whole.html');
const getGame = () => game ??= pack('game.html', '--game');
const count = (text, pattern) => (text.match(pattern) ?? []).length;

test('whole pack has no src script and keeps twelve inert tool blocks in order', () => {
  const html = getWhole();
  assert.ok(!/<script\b[^>]*\ssrc=/i.test(html), 'no script with src is left');
  const blocks = [...html.matchAll(/<script type="text\/plain" data-dev>\n([\s\S]*?)\n<\/script>/g)].map(m => m[1]);
  assert.equal(blocks.length, 12);
  assert.equal(toolScripts.length, 12);
  toolScripts.forEach((file, i) => assert.equal(blocks[i], fs.readFileSync(path.join(demo, file), 'utf8').replace(/<\/script/gi, '<\\/script'), file + ' is block ' + i));
  assert.equal(count(html, /<script>\n/g), 15, 'the game scripts are ordinary inline scripts');
  assert.equal(count(html, /<audio\b[^>]*src="data:audio\/flac;base64,/g), 2, 'both scores are embedded');
  assert.ok(html.includes('<!--dev-->'), 'the markers stay in the whole page');
});

test('game pack has no data-dev, no marker, no tool name and one embedded score', () => {
  const html = getGame();
  assert.ok(!/<[^>]*\sdata-dev(?=[\s>=\/])/.test(html), 'no element carries data-dev');
  assert.ok(!/<!--\/?dev-->/.test(html), 'no marker comment');
  for (const file of toolScripts) assert.ok(!html.includes(file), file + ' is not in the game page');
  for (const name of toolGlobals) assert.ok(!new RegExp('\\b' + name + '\\b').test(html), name + ' is not in the game page');
  assert.ok(!/\sid="(dev-tools|dev-tools-note)"/.test(html), 'the switch and its notice are gone');
  assert.ok(!/<script\b[^>]*\ssrc=/i.test(html));
  assert.equal(count(html, /<audio\b[^>]*src="data:audio\/flac;base64,/g), 1, 'one score');
  assert.ok(/<audio id="music-action"[^>]*src="data:audio\/flac/.test(html), 'the score is the crossing\'s');
  for (const id of ['stage', 'mode-play', 'mode-watch', 'mode-toad', 'mode-belfry', 'restart-crossing']) assert.ok(html.includes('id="' + id + '"'), id + ' is kept');
  assert.equal(count(html, /<script>\n/g), 15, 'the game scripts: fourteen and app.js');
});

test('game pack is smaller than the whole pack', () => {
  assert.ok(Buffer.byteLength(getGame()) < Buffer.byteLength(getWhole()) - 100000);
});

// A page with the tool markers out of balance: the script fails before it writes anything. The page is a copy of the demo (no scores:
// the failure comes first).
function brokenPage(edit) {
  const dir = path.join(temp, 'broken-' + Math.random().toString(36).slice(2));
  fs.mkdirSync(dir);
  for (const file of fs.readdirSync(demo)) fs.copyFileSync(path.join(demo, file), path.join(dir, file));
  fs.writeFileSync(path.join(dir, 'index.html'), edit(fs.readFileSync(path.join(demo, 'index.html'), 'utf8')));
  return dir;
}
test('an unbalanced marker in the page makes the script fail', () => {
  for (const [name, edit] of [
    ['a missing end marker', html => html.replace('<!--/dev-->', '')],
    ['a missing start marker', html => html.replace('<!--dev-->', '')],
    ['a nested start marker', html => html.replace('<!--dev-->', '<!--dev--><!--dev-->')],
  ]) {
    for (const flags of [[], ['--game']]) {
      const out = path.join(temp, 'never.html'), result = run('--source', brokenPage(edit), ...flags, out);
      assert.notEqual(result.status, 0, name + ' ' + flags.join(' '));
      assert.match(result.stderr, /marker/i, name);
      assert.ok(!fs.existsSync(out), 'nothing is written');
    }
  }
});

test('--game without an output path fails with the usage line', () => {
  for (const args of [['--game'], []]) {
    const result = run(...args);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Usage: node docs\/concept\/tools\/pack-vesper\.cjs \[--game\] OUTPUT\.html/);
  }
});

test('a tool name left in the game page makes the script fail', () => {
  const dir = brokenPage(html => html.replace('<main>', '<main><!-- builder.js -->'));
  const result = run('--source', dir, '--game', path.join(temp, 'never2.html'));
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /builder\.js/);
});
