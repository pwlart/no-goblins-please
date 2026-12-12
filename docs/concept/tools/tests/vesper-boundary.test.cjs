// The line between the game and its development tools, checked as text. A cheap early warning: the proof that the game
// runs without the tools is the browser check. The lists come from index.html: a script with the attribute `data-dev`
// is a tool, every other script is the game.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const dir = path.resolve(__dirname, '../../demos/vesper-lines');
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script\b([^>]*)><\/script>/g)].map(m => ({
  file: /\ssrc="([^"]+)"/.exec(m[1])[1],
  tool: /(^|\s)data-dev(\s|=|$)/.test(m[1]),
}));
const game = scripts.filter(s => !s.tool).map(s => s.file);
const tools = scripts.filter(s => s.tool).map(s => s.file);
const logic = ['play.js', 'level-data.js', 'monsters.js'];

// The globals a tool publishes, and the one debugging handle the builder leaves on `globalThis`.
const toolGlobals = ['VesperBuilder', 'VesperBuilderUI', 'VesperReach', 'VesperLevelFile', 'VesperMinimap', 'VesperEnhance',
  'VesperFrameHUD', 'VesperFrameMeter', 'mountVesperPanel', '__builder'];
// Elements that belong to a tool. Task 3 finds them between marker comments; until then this list stands in.
const toolIds = ['scrub', 'time', 'film-clock', 'slow', 'cues', 'depth', 'glow', 'tuning', 'tuning-canvas', 'numeric-settings',
  'marks-used', 'sound-choice', 'audition-sound', 'toggle-meter', 'toggle-pressure', 'frame-meter', 'perf-hud', 'cpu-state',
  'music-greeting', 'mode-builder', 'mode-action', 'mode-greeting'];

// Split a script into its code (comments dropped, string and template text emptied, so only code is left) and its string
// literals. Regular expression literals are skipped by the usual guess: a slash after an operator or an opening bracket.
function scan(source) {
  let code = '', i = 0, previous = '';
  const strings = [], braces = [];   // braces: for each open `${` of a template, the depth of the plain braces around it
  const regexAfter = /[(,=:[!&|?{};+\-*%<>~^]$|(^|[^\w$.])(return|typeof|case|in|of|delete|void|throw|new)$/;
  const template = () => {
    let text = '';
    while (i < source.length) {
      const c = source[i];
      if (c === '\\') { text += source.slice(i, i + 2); i += 2; continue; }
      if (c === '`') { i++; strings.push(text); return; }
      if (c === '$' && source[i + 1] === '{') { i += 2; strings.push(text); braces.push(0); return; }
      text += c; i++;
    }
  };
  while (i < source.length) {
    const c = source[i], next = source[i + 1];
    if (c === '/' && next === '/') { while (i < source.length && source[i] !== '\n') i++; continue; }
    if (c === '/' && next === '*') { i = source.indexOf('*/', i + 2); i = i < 0 ? source.length : i + 2; continue; }
    if (c === '\'' || c === '"') {
      let text = ''; i++;
      while (i < source.length && source[i] !== c && source[i] !== '\n') {
        if (source[i] === '\\') { text += source.slice(i, i + 2); i += 2; } else text += source[i++];
      }
      i++; strings.push(text); code += c + c; previous = c; continue;
    }
    if (c === '`') { i++; code += '``'; template(); previous = '`'; continue; }
    if (c === '{' && braces.length) braces[braces.length - 1]++;
    if (c === '}' && braces.length) {
      if (braces[braces.length - 1] === 0) { braces.pop(); i++; template(); code += ' '; continue; }
      braces[braces.length - 1]--;
    }
    if (c === '/' && regexAfter.test(code.trimEnd().slice(-12) || ';')) {
      let inClass = false; i++;
      while (i < source.length && (inClass || source[i] !== '/') && source[i] !== '\n') {
        if (source[i] === '\\') i++;
        else if (source[i] === '[') inClass = true;
        else if (source[i] === ']') inClass = false;
        i++;
      }
      i++; while (/[a-z]/i.test(source[i] ?? '')) i++;
      code += '/./'; continue;
    }
    code += c; i++;
  }
  return {code, strings};
}
const read = file => scan(fs.readFileSync(path.join(dir, file), 'utf8'));

test('the page lists its scripts: the game first, the dock first of all, app.js last', () => {
  assert.ok(game.length > 10 && tools.length > 5);
  assert.equal(game[0], 'shell-dock.js', 'the dock exists before any tool registers');
  assert.equal(scripts.at(-1).file, 'app.js');
  assert.ok(!scripts.at(-1).tool);
  for (const name of ['reach.js', 'level-file.js', 'minimap.js', 'builder.js', 'enhance.js', 'builder-ui.js', 'frame-meter.js',
    'frame-hud.js', 'imguiwasm.js', 'panel.js', 'dev-studies.js', 'dev-kit.js']) {
    assert.ok(tools.includes(name), name + ' is a development tool');
  }
  for (const name of ['app.js', 'scene.js', 'scenery.js', 'cast.js', 'action.js', 'play-art.js', 'play-input.js', 'renderer.js', 'sound.js',
    'soundevents.js', 'soundbank.js', 'shell-dock.js', ...logic]) {
    assert.ok(game.includes(name), name + ' is the game');
  }
  for (const file of [...game, ...tools]) assert.ok(fs.existsSync(path.join(dir, file)), file + ' exists');
});

test('no game file names a tool global', () => {
  for (const file of game) {
    const {code} = read(file);
    for (const name of toolGlobals) assert.ok(!code.includes(name), file + ' names ' + name);
  }
});

test('no game-logic file names document, window, localStorage or navigator', () => {
  for (const file of logic) {
    const {code} = read(file);
    for (const name of ['document', 'window', 'localStorage', 'navigator']) {
      assert.ok(!new RegExp('\\b' + name + '\\b').test(code), file + ' names ' + name);
    }
  }
});

test('app.js names no tool element id', () => {
  const {code, strings} = read('app.js');
  for (const name of toolIds) {
    for (const literal of strings) {
      assert.ok(literal !== name && !literal.includes('#' + name) && !new RegExp('^' + name + '$').test(literal.trim()),
        'app.js names the element "' + name + '" in the string "' + literal + '"');
    }
    assert.ok(!/\.dataset\.\w+/.test(name), name);
  }
  assert.ok(!/#tuning/.test(strings.join('\n')), 'the Space guard asks for [data-own-keys], not for #tuning');
  assert.ok(code.length > 1000, 'the scan reached the code of app.js');
});

test('every tool script comes after every game script, app.js (which starts the dock) last of all', () => {
  const files = scripts.map(s => s.file), lastGame = Math.max(...game.filter(f => f !== 'app.js').map(f => files.indexOf(f)));
  for (const file of tools) assert.ok(files.indexOf(file) > lastGame, file + ' is loaded before a game script');
  assert.ok(files.indexOf('app.js') > Math.max(...tools.map(f => files.indexOf(f))), 'app.js starts the dock: it follows the tools it starts');
});

test('the scanner drops comments and strings and keeps what is code', () => {
  const {code, strings} = scan('const a = "VesperReach"; // VesperReach\n/* __builder */ const b = `x${VesperEnhance}y`; const r = /["\']/g; f(a / 2)');
  assert.ok(!code.includes('VesperReach') && !code.includes('__builder'));
  assert.ok(code.includes('VesperEnhance'), 'a template expression is code');
  assert.deepEqual(strings.filter(s => s === 'VesperReach'), ['VesperReach']);
  assert.ok(code.includes('f(a / 2)'), 'a division is not a regular expression');
});
