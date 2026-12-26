// The server side of the tester's notes (POST /notiz): who may send one, what it may hold, how it is written.
// A note becomes three files under one name that the server chooses: .png (with the drawing), -clean.png and .json.
import * as nodeFs from 'node:fs';
import { join } from 'node:path';

export const LIMIT = 25 * 1024 * 1024;

// The status that turns a request away, decided before anything of its body is kept, or 0. Only the game's own page on this computer may post:
// Host and Origin must name us, and a JSON type cannot be sent by a foreign page without asking first (preflight).
export function refuse(h, port) {
  if (![`localhost:${port}`, `127.0.0.1:${port}`].includes(h.host) || h.origin !== `http://${h.host}`) return 403;
  if (h['sec-fetch-site'] !== undefined && h['sec-fetch-site'] !== 'same-origin') return 403;
  if ((h['content-type'] || '').split(';')[0].trim().toLowerCase() !== 'application/json') return 415;
  return +h['content-length'] > LIMIT ? 413 : 0;
}

const plain = v => v !== null && typeof v === 'object' && !Array.isArray(v), int = v => Number.isInteger(v) && v >= 0 && v < 100;
const only = (o, keys) => plain(o) && Object.keys(o).length === keys.length && keys.every(k => Object.hasOwn(o, k));
const RULES = {
  text: v => typeof v === 'string' && v.length <= 100000, time: v => typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/.test(v),
  x: Number.isFinite, y: Number.isFinite, area: v => typeof v === 'string' && /^[A-G]$/.test(v), checkpoint: int, language: v => v === 'de' || v === 'en',
  quality: v => only(v, ['tier', 'level']) && ['high', 'mid', 'low'].includes(v.tier) && int(v.level), god: v => typeof v === 'boolean', state: v => v === null || plain(v),
};
// A PNG by its signature, its first chunk and its last one, so that a cut off picture does not pass.
function png(uri) {
  const head = 'data:image/png;base64,'; if (typeof uri !== 'string' || !uri.startsWith(head)) throw new Error('not a PNG');
  const text = uri.slice(head.length); if (!/^[A-Za-z0-9+/]+={0,2}$/.test(text)) throw new Error('bad base64');
  const b = Buffer.from(text, 'base64');
  if (b.length < 45 || b.toString('hex', 0, 8) !== '89504e470d0a1a0a' || b.toString('latin1', 12, 16) !== 'IHDR' || b.toString('hex', b.length - 12) !== '0000000049454e44ae426082') throw new Error('not a PNG');
  return b;
}
// The body as { meta, marked, clean }; throws at anything else, also at a field it does not know.
export function check(body) {
  const o = JSON.parse(body.toString('utf8'));
  if (!only(o, [...Object.keys(RULES), 'marked', 'clean'])) throw new Error('fields');
  const meta = {}; for (const [k, ok] of Object.entries(RULES)) { if (!ok(o[k])) throw new Error(k); meta[k] = o[k]; }
  return { meta, marked: png(o.marked), clean: png(o.clean) };
}

// Complete or not at all: everything goes to temporary names first and is renamed then, the .json last. Returns the name.
export function save(dir, { meta, marked, clean }, now = new Date(), fs = nodeFs) {
  fs.mkdirSync(dir, { recursive: true });
  const two = n => String(n).padStart(2, '0'), stamp = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}_${two(now.getHours())}-${two(now.getMinutes())}-${two(now.getSeconds())}`;
  let name, names, n = 0;
  do { name = `${stamp}-${String(++n).padStart(3, '0')}`; names = [`${name}.png`, `${name}-clean.png`, `${name}.json`]; } while (names.some(f => fs.existsSync(join(dir, f)) || fs.existsSync(join(dir, f + '.tmp'))));
  const json = JSON.stringify({ name, saved: now.toISOString(), ...meta, images: { marked: names[0], clean: names[1] } }, null, 2), data = [marked, clean, json], made = [];
  try {
    names.forEach((f, i) => { made[i] = join(dir, f + '.tmp'); fs.writeFileSync(made[i], data[i], { flag: 'wx' }); });
    names.forEach((f, i) => { fs.renameSync(made[i], join(dir, f)); made[i] = join(dir, f); });
  } catch (e) { for (const f of made) try { fs.rmSync(f, { force: true }); } catch { /* the first failure is the one to report */ } throw e; }
  return name;
}

export function receive(req, res, port, dir) {
  const answer = (code, text = String(code), type = 'text/plain') => { res.writeHead(code, { 'Content-Type': type }); res.end(text); };
  // What is turned away is still read to its end, and thrown away: an answer given while the body is arriving closes the
  // connection under the sender, who then often sees a reset instead of the status.
  const no = refuse(req.headers, port); if (no) return void req.on('end', () => answer(no)).resume();
  let parts = [], size = 0;
  req.on('data', d => { if (!parts) return; if ((size += d.length) > LIMIT) parts = null; else parts.push(d); });
  req.on('error', () => { parts = null; });
  req.on('end', () => {
    if (size > LIMIT) return answer(413);
    if (!parts) return;
    let note; try { note = check(Buffer.concat(parts)); } catch { return answer(400); }
    try { answer(200, JSON.stringify({ name: save(dir, note) }), 'application/json'); } catch (e) { console.error(`Note not saved: ${e.message}`); answer(500); }
  });
}
