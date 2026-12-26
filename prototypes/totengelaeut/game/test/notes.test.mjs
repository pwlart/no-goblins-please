import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import * as fs from 'node:fs';
import { request } from 'node:http';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { save, check, LIMIT } from '../notes.mjs';

const here = p => fileURLToPath(new URL(p, import.meta.url));
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpXFAAAAABJRU5ErkJggg==', URI = 'data:image/png;base64,' + PNG;
const note = (o = {}) => ({ text: 'Größe ändern, bitte! äöüß ../..\\x', time: '2026-12-25T10:11:12.345Z', x: 12.5, y: 0, area: 'A', checkpoint: 0, language: 'de', quality: { tier: 'high', level: 0 }, god: true, state: { t: 1.5, p: { x: 12.5 } }, marked: URI, clean: URI, ...o });

const free = () => new Promise(r => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)); }); });
// A game folder of its own, so that the default place for notes (beside it) is a throwaway one too.
// A port that was free a moment ago can be gone when the server asks for it (tests run side by side): then another one.
async function server(env = {}) {
  const top = mkdtempSync(join(tmpdir(), 'tg-notes-')), game = join(top, 'game');
  mkdirSync(game); for (const f of ['serve.mjs', 'notes.mjs']) copyFileSync(here('../' + f), join(game, f)); writeFileSync(join(game, 'index.html'), '<title>Totengeläut</title>');
  let port, child;
  for (let tries = 1; ; tries++) {
    port = await free(); child = spawn(process.execPath, [join(game, 'serve.mjs'), String(port)], { env: { ...process.env, TG_NO_BROWSER: '1', TG_NOTES: '', ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    let said = ''; child.stderr.on('data', d => { said += d; });
    if (await new Promise(ok => { child.stdout.once('data', () => ok(true)); child.once('close', () => ok(false)); })) break;
    assert.ok(tries < 5 && said.includes(`Port ${port} is taken`), `the server did not start: ${said}`);
  }
  const stop = async () => { const gone = new Promise(r => child.once('exit', r)); child.kill(); await gone; rmSync(top, { recursive: true, force: true }); };
  return { top, game, port, stop, notes: join(top, 'notizen') };
}
// Every header can be set, also Host and Origin, which fetch() would not allow.
function send(port, { method = 'POST', path = '/notiz', headers = {}, body, chunked = false } = {}) {
  const data = body === undefined ? undefined : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
  const head = { host: `localhost:${port}`, origin: `http://localhost:${port}`, 'content-type': 'application/json', 'sec-fetch-site': 'same-origin', ...(data && !chunked ? { 'content-length': data.length } : {}), ...headers };
  for (const k in head) if (head[k] === null) delete head[k];
  return new Promise((ok, no) => {
    let got = false;
    const r = request({ host: '127.0.0.1', port, method, path, headers: head, agent: false }, res => { got = true; const a = []; res.on('data', d => a.push(d)); res.on('end', () => ok({ code: res.statusCode, head: res.headers, body: Buffer.concat(a).toString() })); });
    r.on('error', e => { if (!got) no(e); }); r.end(data);
  });
}
const listed = d => existsSync(d) ? readdirSync(d).sort() : [];

test('a note is written as three files beside the game, under a name the server chose', async () => {
  const s = await server();
  try {
    const a = await send(s.port, { body: note() });
    assert.equal(a.code, 200, a.body);
    const { name } = JSON.parse(a.body);
    assert.match(name, /^\d{4}-\d\d-\d\d_\d\d-\d\d-\d\d-\d{3}$/);
    assert.deepEqual(listed(s.notes), [`${name}-clean.png`, `${name}.json`, `${name}.png`]);
    for (const f of [`${name}.png`, `${name}-clean.png`]) assert.deepEqual(readFileSync(join(s.notes, f)), Buffer.from(PNG, 'base64'));
    const j = JSON.parse(readFileSync(join(s.notes, `${name}.json`), 'utf8')), n = note();
    for (const k of ['text', 'time', 'x', 'y', 'area', 'checkpoint', 'language', 'quality', 'god', 'state']) assert.deepEqual(j[k], n[k], k);
    assert.equal(j.marked, undefined);
    // The same second again: another name, nothing overwritten. 127.0.0.1 works like localhost.
    const b = await send(s.port, { body: note(), headers: { host: `127.0.0.1:${s.port}`, origin: `http://127.0.0.1:${s.port}`, 'sec-fetch-site': null, 'content-type': 'application/json; charset=utf-8' } });
    assert.equal(b.code, 200, b.body);
    assert.notEqual(JSON.parse(b.body).name, name);
    assert.equal(listed(s.notes).length, 6);
    assert.deepEqual(listed(s.game).sort(), ['index.html', 'notes.mjs', 'serve.mjs']);
  } finally { await s.stop(); }
});

test('what a foreign page could send is refused and leaves nothing behind', async () => {
  const s = await server();
  try {
    const p = s.port, cases = [
      ['foreign origin', 403, { origin: 'http://evil.example' }], ['no origin', 403, { origin: null }], ['null origin', 403, { origin: 'null' }],
      ['origin on another port', 403, { origin: `http://localhost:${p + 1}` }], ['https origin', 403, { origin: `https://localhost:${p}` }], ['origin of the other name', 403, { origin: `http://127.0.0.1:${p}` }],
      ['foreign host', 403, { host: `evil.example:${p}`, origin: `http://evil.example:${p}` }], ['host without port', 403, { host: 'localhost', origin: 'http://localhost' }],
      ['cross site', 403, { 'sec-fetch-site': 'cross-site' }], ['same site', 403, { 'sec-fetch-site': 'same-site' }], ['none', 403, { 'sec-fetch-site': 'none' }],
      ['no content type', 415, { 'content-type': null }], ['text/plain', 415, { 'content-type': 'text/plain' }], ['form', 415, { 'content-type': 'application/x-www-form-urlencoded' }], ['multipart', 415, { 'content-type': 'multipart/form-data; boundary=x' }],
      ['look-alike type', 415, { 'content-type': 'text/plain; application/json' }],
    ];
    for (const [what, code, headers] of cases) assert.equal((await send(p, { body: note(), headers })).code, code, what);
    const pre = await send(p, { method: 'OPTIONS', headers: { origin: 'http://evil.example' } });
    assert.ok(pre.code >= 400 && !pre.head['access-control-allow-origin'], 'a preflight is not answered');
    for (const method of ['PUT', 'DELETE']) assert.equal((await send(p, { method, body: note() })).code, 405, method);
    for (const path of ['/notiz/', '/notiz?a=1', '/notizen/x', '/index.html']) assert.equal((await send(p, { path, body: note() })).code, 405, path);
    assert.ok(!existsSync(s.notes));
  } finally { await s.stop(); }
});

test('too large, broken or tricky notes are refused and leave nothing behind', async () => {
  const s = await server();
  try {
    const cut = 'data:image/png;base64,' + Buffer.from(PNG, 'base64').subarray(0, 30).toString('base64');
    const cases = [
      ['not JSON', '{"text":'], ['not an object', '[1]'], ['null', 'null'], ['a picture that is none', note({ marked: 'data:image/png;base64,' + Buffer.from('<svg onload=x>').toString('base64') })],
      ['a jpeg', note({ clean: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==' })], ['a jpeg called png', note({ clean: 'data:image/png;base64,/9j/4AAQSkZJRg==' })], ['a cut off picture', note({ marked: cut })],
      ['no picture', note({ clean: undefined })], ['bad base64', note({ marked: URI + '*' })], ['unknown field', note({ name: '../../evil' })], ['file field', note({ file: 'C:\\x.png' })], ['path in quality', note({ quality: { tier: '../x', level: 0 } })], ['extra in quality', note({ quality: { tier: 'high', level: 0, dir: '..' } })],
      ['path in area', note({ area: '../A' })], ['path in time', note({ time: '../../2026' })], ['path in language', note({ language: '..' })], ['path in x', note({ x: '../1' })], ['path in checkpoint', note({ checkpoint: '..\\..' })],
      ['text not a string', note({ text: { a: 1 } })], ['text far too long', note({ text: 'x'.repeat(100001) })], ['god not a flag', note({ god: 'yes' })], ['state a string', note({ state: '../..' })], ['x infinite', JSON.stringify(note()).replace('"x":12.5,', '"x":1e999,')],
    ];
    for (const [what, body] of cases) assert.equal((await send(s.port, { body })).code, 400, what);
    const big = Buffer.alloc(LIMIT + 1024, 32).toString();
    assert.equal((await send(s.port, { body: big })).code, 413, 'announced too large');
    assert.equal((await send(s.port, { body: big, chunked: true })).code, 413, 'too large without saying so');
    assert.ok(!existsSync(s.notes));
    assert.equal((await send(s.port, { body: note() })).code, 200, 'the server still works');
  } finally { await s.stop(); }
});

test('TG_NOTES chooses another folder; one that cannot be written is a clear failure', async () => {
  const other = mkdtempSync(join(tmpdir(), 'tg-other-'));
  writeFileSync(join(other, 'file'), 'a file, not a folder');
  try {
    const s = await server({ TG_NOTES: join(other, 'here') });
    try { assert.equal((await send(s.port, { body: note() })).code, 200); assert.equal(listed(join(other, 'here')).length, 3); assert.ok(!existsSync(s.notes)); } finally { await s.stop(); }
    const t = await server({ TG_NOTES: join(other, 'file', 'below') });
    try { assert.equal((await send(t.port, { body: note() })).code, 500); assert.ok(!existsSync(t.notes)); } finally { await t.stop(); }
    assert.deepEqual(listed(other), ['file', 'here']);
  } finally { rmSync(other, { recursive: true, force: true }); }
});

test('a failure halfway through removes what was written', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tg-half-')), parsed = check(Buffer.from(JSON.stringify(note())));
  try {
    for (const [call, on] of [['writeFileSync', 1], ['writeFileSync', 2], ['writeFileSync', 3], ['renameSync', 1], ['renameSync', 2], ['renameSync', 3]]) {
      let n = 0;
      const io = { ...fs, [call]: (...a) => { if (++n === on) { if (call === 'writeFileSync') writeFileSync(a[0], 'half'); throw Object.assign(new Error('disk full'), { code: 'ENOSPC' }); } return fs[call](...a); } };
      assert.throws(() => save(dir, parsed, new Date(), io), /disk full/);
      assert.deepEqual(readdirSync(dir), [], `${call} ${on}`);
    }
    save(dir, parsed);
    assert.equal(readdirSync(dir).length, 3);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('GET still serves the game, says it is version 3, and cannot reach the notes', async () => {
  const s = await server();
  try {
    mkdirSync(s.notes); writeFileSync(join(s.notes, 'secret.json'), 'SECRET');
    const home = await send(s.port, { method: 'GET', path: '/' });
    assert.equal(home.code, 200); assert.match(home.body, /<title>Totengel/); assert.equal(home.head['x-totengelaeut'], '3');
    assert.equal((await send(s.port, { method: 'HEAD', path: '/index.html' })).code, 200);
    for (const path of ['/notiz', '/notizen/secret.json', '/../notizen/secret.json', '/%2e%2e/notizen/secret.json', '/..%2fnotizen%2fsecret.json', '/..%5cnotizen%5csecret.json', '/%2e%2e%2f%2e%2e%2fnotizen/secret.json', '/x/..%2f..%2fnotizen/secret.json', '//..//notizen/secret.json']) {
      const r = await send(s.port, { method: 'GET', path });
      assert.ok(r.code >= 400 && !r.body.includes('SECRET'), `${path}: ${r.code}`);
    }
  } finally { await s.stop(); }
});
