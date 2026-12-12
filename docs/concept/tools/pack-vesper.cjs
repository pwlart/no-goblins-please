// Bundle the same classic scripts used by file:// and the concept gallery into one offline page.
const fs = require('node:fs');
const path = require('node:path');
const source = path.resolve(__dirname, '../demos/vesper-lines');
const output = process.argv[2];
if (!output) throw new Error('Usage: node docs/concept/tools/pack-vesper.cjs OUTPUT.html');
const page = fs.readFileSync(path.join(source, 'index.html'), 'utf8');
// A game script becomes an inline script. A tool script is inert on the page (type text/plain, attribute data-dev, nothing runs it
// until the page's loader does) and stays inert, with its source inside: the loader runs a tag without `src` from its text.
const inlined = page.replace(/<script((?: type="text\/plain")?(?: data-dev)?) src="([a-z]+(?:-[a-z]+)*\.js)"><\/script>/g, (_, attributes, file) =>
  '<script' + attributes + '>\n' + fs.readFileSync(path.join(source, file), 'utf8').replace(/<\/script/gi, '<\\/script') + '\n</script>');
if (inlined === page || /<script\b[^>]*\ssrc=/i.test(inlined)) throw new Error('An external script was left in the page');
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
if (scores !== 2) throw Error('Both scene scores must be included in the offline export');
fs.mkdirSync(path.dirname(path.resolve(output)), {recursive:true});
fs.writeFileSync(output, portable);
console.log(output);
