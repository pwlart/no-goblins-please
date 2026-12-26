// Tiny static server for local play. Usage: node serve.mjs [port] [--open]   --open shows the game in the browser once the server listens
// The one thing it takes in is the tester's notes (POST /notiz, see notes.mjs); they go to the folder notizen beside this one (tests: TG_NOTES).
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { receive } from './notes.mjs';

const root = normalize(fileURLToPath(new URL('.', import.meta.url))), notes = process.env.TG_NOTES || join(root, '..', 'notizen'), args = process.argv.slice(2), first = Number(args.find(a => /^\d+$/.test(a))) || 8123;
const VERSION = '3'; // sent with every answer; raise it when the page needs something new from this server
let port = first, url = `http://localhost:${port}/`;
// The region set in Windows picks the first language: with an English Windows the browser reports English even in Austria. The player's choice (L) wins.
const page = () => `${url}?sys=${Intl.DateTimeFormat().resolvedOptions().locale.slice(0, 2)}`;
// The game gets its own Edge or Chrome window. Laptops with two graphics cards run a normal browser on the weak one; the switch
// below picks the fast one, but a browser that is already open ignores it, so the window needs a profile of its own.
// That also helps when hardware acceleration is switched off in the user's own profile.
// The profile lives in the temp folder; nothing in the user's browser or in Windows is changed. For tests: TG_PROFILE is another folder, TG_ARGS more switches.
function browsers() {
  const e = process.env, on = process.platform; if (on !== 'win32') return on === 'darwin' ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'] : [];
  const at = [e.ProgramFiles, e['ProgramFiles(x86)'], e.LOCALAPPDATA].filter(Boolean); return ['Microsoft/Edge/Application/msedge.exe', 'Google/Chrome/Application/chrome.exe'].flatMap(f => at.map(d => join(d, f)));
}
function plain() { const [c, a] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', page()]] : [process.platform === 'darwin' ? 'open' : 'xdg-open', [page()]]; run(c, a, () => console.log(`Please open ${url}`)); }
function run(c, a, fail) { spawn(c, a, { stdio: 'ignore', detached: true, windowsHide: c === 'cmd' }).on('error', fail).unref(); }
function show() {
  if (!args.includes('--open') || process.env.TG_NO_BROWSER) return; const exe = browsers().find(f => existsSync(f)); if (!exe) return plain();
  const own = process.env.TG_PROFILE || join(tmpdir(), 'totengelaeut-' + (exe.endsWith('msedge.exe') ? 'edge' : 'chrome'));
  run(exe, [`--user-data-dir=${own}`, '--force_high_performance_gpu', '--no-first-run', '--no-default-browser-check', '--disable-sync', '--disable-features=msImplicitSignin', '--disable-background-mode', '--start-fullscreen', ...(process.env.TG_ARGS || '').split(' ').filter(Boolean), `--app=${page()}&app`], plain); // app: the page knows it has a window of its own (main.js)
  console.log('F11: full screen on and off. Alt+F4: close the game. / F11: Vollbild an und aus. Alt+F4: Spiel schliessen.');
}
// Port taken. By this very server: only the window is missing. By an older one of ours: leave it alone and take the next port.
async function taken() {
  let v = null, ours = false; try { const a = await fetch(url, { signal: AbortSignal.timeout(3000) }); v = a.headers.get('x-totengelaeut'); ours = (await a.text()).includes('<title>Totengel'); } catch { /* another program */ }
  if (ours && args.includes('--open')) {
    if (v === VERSION) { console.log('The game server already runs; opening its window. / Der Server laeuft schon; das Fenster wird geoeffnet.'); return show(); }
    if (port < first + 9) { console.log(`An older game server runs on port ${port}; using the next one. / Auf Port ${port} laeuft ein aelterer Server; der naechste Port wird genommen.`); port++; url = `http://localhost:${port}/`; return listen(); }
  }
  console.error(busy()); process.exitCode = 1;
}
const busy = () => `Port ${port} is taken: another program uses the port.\nNothing was opened. Another port: start.cmd ${port + 1}\n\nPort ${port} ist belegt: Ein anderes Programm nutzt den Port.\nEs wurde nichts geoeffnet. Anderer Port: start.cmd ${port + 1}`;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.map': 'application/json', '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav' };

const server = createServer((req, res) => {
  res.setHeader('X-Totengelaeut', VERSION);
  const fail = code => { res.writeHead(code, { 'Content-Type': 'text/plain' }); res.end(String(code)); };
  if (req.method === 'POST' && req.url === '/notiz') return receive(req, res, port, notes);
  if (req.method !== 'GET' && req.method !== 'HEAD') { fail(405); return req.resume(); }
  let path; try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { return fail(400); }
  if (path.endsWith('/')) path += 'index.html';
  const file = normalize(join(root, path)); if (!file.startsWith(root.endsWith(sep) ? root : root + sep)) return fail(403);
  let st; try { st = statSync(file); } catch { return fail(404); } if (!st.isFile()) return fail(404);
  const head = { 'Content-Type': MIME[extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store', 'Accept-Ranges': 'bytes' };
  const r = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || ''); // audio elements ask for parts
  if (r) { const a = +r[1], b = r[2] ? Math.min(+r[2], st.size - 1) : st.size - 1; if (a > b) return fail(416); res.writeHead(206, { ...head, 'Content-Length': b - a + 1, 'Content-Range': `bytes ${a}-${b}/${st.size}` }); if (req.method === 'HEAD') return res.end(); return createReadStream(file, { start: a, end: b }).pipe(res); }
  res.writeHead(200, { ...head, 'Content-Length': st.size }); if (req.method === 'HEAD') return res.end(); createReadStream(file).pipe(res);
}).on('error', e => { if (e.code === 'EADDRINUSE') return taken(); console.error(e.message); process.exit(1); });
function listen() { server.listen(port, '127.0.0.1'); }
server.on('listening', () => { console.log(url); show(); });
listen();
