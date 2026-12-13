// Bundle the same classic scripts used by file:// and the concept gallery into one offline page, in one of two forms:
//   node docs/concept/tools/pack-vesper.cjs OUTPUT.html          the whole page: game scripts inline, tool scripts inline but inert
//                                                                (type text/plain, attribute data-dev), both scores
//   node docs/concept/tools/pack-vesper.cjs --game OUTPUT.html   the game alone: no tool script, no tool markup, one score
// (`--source DIR` packs another copy of the page folder; the tests use it.)
const fs = require('node:fs');
const path = require('node:path');
const { toolScripts, toolGlobals } = require('./vesper-tool-list.cjs');

const usage = 'Usage: node docs/concept/tools/pack-vesper.cjs [--game] OUTPUT.html';
const args = process.argv.slice(2);
const take = flag => { const at = args.indexOf(flag); return at < 0 ? false : (args.splice(at, 1), true); };
const gameOnly = take('--game');
let source = path.resolve(__dirname, '../demos/vesper-lines');
const sourceAt = args.indexOf('--source');
if (sourceAt >= 0) { source = path.resolve(args[sourceAt + 1] ?? ''); args.splice(sourceAt, 2); }
const output = args[0];
if (!output || args.length !== 1 || output.startsWith('--')) { console.error(usage); process.exit(1); }

let page = fs.readFileSync(path.join(source, 'index.html'), 'utf8');

// The tool markup sits between <!--dev--> and <!--/dev-->. The markers must come in pairs and must not nest: a stray one
// would cut too much or too little from the game-only page. Checked for both forms.
{
  let open = false;
  for (const [marker] of page.matchAll(/<!--\/?dev-->/g)) {
    if ((marker === '<!--dev-->') === open) throw new Error('Unbalanced tool marker in index.html: ' + marker + (open ? ' inside an open block' : ' without a start'));
    open = marker === '<!--dev-->';
  }
  if (open) throw new Error('Unbalanced tool marker in index.html: <!--dev--> was never closed');
}

if (gameOnly) {
  // Cut every tool block and every inert tool script, and the switch of the header: nothing is left to start.
  page = page.replace(/[ \t]*<!--dev-->[\s\S]*?<!--\/dev-->[ \t]*\r?\n?/g, '')
    .replace(/[ \t]*<script\b[^>]*\sdata-dev(?=[\s>=])[^>]*><\/script>[ \t]*\r?\n?/g, '');
  const before = page;
  page = page.replace(/<button\b[^>]*\sid="dev-tools"[^>]*>[\s\S]*?<\/button>/, '').replace(/<span\b[^>]*\sid="dev-tools-note"[^>]*>[\s\S]*?<\/span>/, '');
  if (page === before || /\sid="dev-tools(-note)?"/.test(page)) throw new Error('The developer-tools switch was not found in index.html');
}

// A game script becomes an inline script. A tool script (whole page only) is inert on the page (type text/plain, attribute data-dev,
// nothing runs it until the page's loader does) and stays inert, with its source inside: the loader runs a tag without `src` from its text.
const inlined = page.replace(/<script((?: type="text\/plain")?(?: data-dev)?) src="([a-z]+(?:-[a-z]+)*\.js)"><\/script>/g, (_, attributes, file) =>
  '<script' + attributes + '>\n' + fs.readFileSync(path.join(source, file), 'utf8').replace(/<\/script/gi, '<\\/script') + '\n</script>');
if (inlined === page || /<script\b[^>]*\ssrc=/i.test(inlined)) throw new Error('An external script was left in the page');

if (gameOnly) {
  // What the game-only page must not hold, before the scores go in. (The generic mention of the attribute in the page's own rule
  // and in the loader is the game's: the guard looks for the attribute on an element.)
  const left = [];
  if (/<!--\/?dev-->/.test(inlined)) left.push('a marker comment');
  if (/<[^>]*\sdata-dev(?=[\s>=\/])/.test(inlined)) left.push('an element with data-dev');
  for (const file of toolScripts) if (inlined.includes(file)) left.push(file);
  for (const name of toolGlobals) if (new RegExp('\\b' + name + '\\b').test(inlined)) left.push(name);
  if (left.length) throw new Error('The game-only page still holds: ' + left.join(', '));
}

// Keep one canonical FLAC per score in Git. The checkout uses local media URLs,
// while the shareable copy carries those exact lossless bytes alongside the sound bank.
const musicRoot = path.resolve(source, '../../music');
let scores = 0;
const portable = inlined.replace(/(<audio\b[^>]*?\ssrc=")([^"]+)(")/g, (_, before, src, after) => {
  const file = path.resolve(source, src);
  if (path.dirname(file) !== musicRoot || path.extname(file) !== '.flac') throw Error('Unexpected score URL ' + src);
  const bytes = fs.readFileSync(file);
  if (bytes.toString('ascii', 0, 4) !== 'fLaC') throw Error('Expected a FLAC score');
  scores++;
  return before + 'data:audio/flac;base64,' + bytes.toString('base64') + after;
});
const wanted = gameOnly ? 1 : 2;
if (scores !== wanted) throw Error((gameOnly ? 'The game-only page' : 'The whole page') + ' must carry exactly ' + wanted + ' score' + (wanted > 1 ? 's' : '') + ', found ' + scores);
fs.mkdirSync(path.dirname(path.resolve(output)), {recursive:true});
fs.writeFileSync(output, portable);
console.log(output);
