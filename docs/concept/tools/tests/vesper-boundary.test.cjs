// The line between the game and its development tools, checked as text. A cheap early warning: the proof that the game
// runs without the tools is the browser check. The lists come from index.html: a script with the attribute `data-dev`
// is a tool, every other script is the game.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { toolScripts, toolGlobals } = require('../vesper-tool-list.cjs');   // the one list, shared with the pack script

const dir = path.resolve(__dirname, '../../demos/vesper-lines');
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script\b([^>]*)><\/script>/g)].map(m => ({
  file: /\ssrc="([^"]+)"/.exec(m[1])[1],
  tool: /(^|\s)data-dev(\s|=|$)/.test(m[1]),
  inert: /\stype="text\/plain"/.test(m[1]),
}));
const game = scripts.filter(s => !s.tool).map(s => s.file);
const tools = scripts.filter(s => s.tool).map(s => s.file);
const logic = ['play.js', 'level-data.js', 'monsters.js'];

// The markup of the tools sits between marker comments, <!--dev--> and <!--/dev-->, and every element of it carries `data-dev`.
const blocks = [...html.matchAll(/<!--dev-->([\s\S]*?)<!--\/dev-->/g)].map(m => ({from: m.index, to: m.index + m[0].length, text: m[1]}));
const toolIds = blocks.flatMap(block => [...block.text.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]));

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
  for (const script of scripts) assert.equal(script.inert, script.tool, script.file + (script.tool ? ' is inert: a loader runs it' : ' is an ordinary script'));
  assert.equal(game[0], 'shell-dock.js', 'the dock exists before any tool registers');
  assert.equal(scripts.at(-1).file, 'app.js');
  assert.ok(!scripts.at(-1).tool);
  assert.deepEqual(tools, toolScripts, 'the page lists the tool scripts of the shared list, in its order');
  for (const name of toolScripts) {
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

test('every data-dev element lies inside a marker block, and the blocks hold only tool markup', () => {
  const elements = [...html.matchAll(/<(?!script\b)([a-z][a-z0-9]*)\b[^>]*\sdata-dev(?=[\s>=])[^>]*>/g)];
  assert.ok(elements.length >= 12, 'the page has tool markup: ' + elements.length);
  for (const element of elements) {
    assert.ok(blocks.some(block => element.index > block.from && element.index < block.to), 'outside every marker block: ' + element[0].slice(0, 70));
  }
  assert.ok(blocks.length >= 12);
  for (const block of blocks) {
    const first = /<([a-z][a-z0-9]*)\b[^>]*>/.exec(block.text.trim());
    assert.ok(first && /\sdata-dev(\s|>|=)/.test(first[0]), 'a marker block starts with a data-dev element: ' + block.text.trim().slice(0, 70));
  }
  assert.equal((html.match(/<!--dev-->/g) ?? []).length, (html.match(/<!--\/dev-->/g) ?? []).length, 'markers come in pairs');
});

test('app.js names no id of an element inside a marker block', () => {
  const {code, strings} = read('app.js');
  assert.ok(toolIds.length > 40, 'the marker blocks hold the tool ids: ' + toolIds.length);
  for (const name of toolIds) {
    for (const literal of strings) {
      assert.ok(literal.trim() !== name && !literal.includes('#' + name),
        'app.js names the element "' + name + '" in the string "' + literal + '"');
    }
  }
  assert.ok(!/#tuning/.test(strings.join('\n')), 'the Space guard asks for [data-own-keys], not for #tuning');
  assert.ok(code.length > 1000, 'the scan reached the code of app.js');
});

// Fullscreen is the game's; the tools only say where their elements go (data-fs) and which controls exist for fullscreen alone (data-fs-only).
const fullscreenToggles = ['bar-more', 'palette-toggle', 'check-toggle'];
test('app.js names no id of a fullscreen toggle', () => {
  const {code, strings} = read('app.js');
  for (const name of fullscreenToggles) {
    assert.ok(toolIds.includes(name), name + ' is a tool element inside a marker block');
    assert.ok(!new RegExp('\\b' + name + '\\b').test(code), 'app.js names ' + name + ' in code');
    for (const literal of strings) assert.ok(!literal.includes(name), 'app.js names "' + name + '" in the string "' + literal + '"');
  }
  assert.ok(!/\b(fs-more|fs-shut|fs-list)\b/.test(strings.join('\n') + code), 'app.js names no fullscreen class of a tool');
});

test('every [data-fs] element except those of the game lies inside a tool marker block', () => {
  const gameAreas = [];   // the game has none: its own elements are placed by id in the page's style sheet
  const elements = [...html.matchAll(/<([a-z][a-z0-9]*)\b[^>]*\sdata-fs(?:-only)?(?=[\s>=])[^>]*>/g)];
  assert.ok(elements.length >= 4, 'the page places tool elements: ' + elements.length);
  for (const element of elements) {
    const id = /\sid="([^"]+)"/.exec(element[0])?.[1];
    if (gameAreas.includes(id)) continue;
    assert.ok(blocks.some(block => element.index > block.from && element.index < block.to), 'outside every marker block: ' + element[0].slice(0, 80));
    assert.ok(/\sdata-dev(\s|>|=)/.test(element[0]) || /\sdata-fs-only/.test(element[0]), 'a placed element is a tool element: ' + element[0].slice(0, 80));
    const area = /\sdata-fs="([^"]*)"/.exec(element[0])?.[1];
    if (area !== undefined) assert.ok(['top', 'left', 'bottom'].includes(area), 'a known area: ' + area);
  }
  assert.ok(elements.some(e => /data-fs="top"/.test(e[0])) && elements.some(e => /data-fs="left"/.test(e[0])) && elements.some(e => /data-fs="bottom"/.test(e[0])));
});

test('the shell\'s fullscreen rules name no tool id', () => {
  const shell = html.replace(/<!--dev-->[\s\S]*?<!--\/dev-->/g, '');   // the style sheet of the tools is a marker block of its own
  const selectors = [...[...shell.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n').matchAll(/([^{}]*data-fullscreen[^{}]*)\{/g)].map(m => m[1]);
  assert.ok(selectors.length > 10, 'the shell has fullscreen rules: ' + selectors.length);
  for (const selector of selectors) for (const name of toolIds) assert.ok(!new RegExp('#' + name + '(?![\\w-])').test(selector), 'the fullscreen rule "' + selector.trim().slice(0, 90) + '" names ' + name);
});

// The inert tool tags stay between the game scripts and app.js: tool scripts after every game script, app.js last of all.
// (app.js starts the loader that runs them; their order among themselves is the order the loader runs them in.)
test('every tool script comes after every game script, app.js (which runs the tool scripts) last of all', () => {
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
