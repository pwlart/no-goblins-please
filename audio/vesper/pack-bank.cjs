// Bundle mono WAV files as one lossless, file://-safe browser asset, or restore them.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const prefix = '// Original MAM renders for No Goblins Please. See audio/vesper and the project MIT licence.\nglobalThis.VesperBank = ';
const namePattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const sampleRate = 48000;
const sha = data => createHash('sha256').update(data).digest('hex');

function parseWave(file) {
  const b = fs.readFileSync(file);
  if (b.length < 44 || b.toString('ascii', 0, 4) !== 'RIFF' ||
      b.readUInt32LE(4) !== b.length - 8 || b.toString('ascii', 8, 12) !== 'WAVE')
    throw Error('Invalid RIFF/WAVE length or signature in ' + file);
  let fmt, data;
  for (let at = 12; at < b.length;) {
    if (at + 8 > b.length) throw Error('Incomplete WAV chunk in ' + file);
    const id = b.toString('ascii', at, at + 4), size = b.readUInt32LE(at + 4), begin = at + 8;
    at = begin + size + size % 2;
    if (at > b.length) throw Error('Truncated WAV chunk in ' + file);
    if (id === 'fmt ') {
      if (fmt || size < 16) throw Error('Invalid WAV format chunk in ' + file);
      fmt = b.subarray(begin, begin + size);
    } else if (id === 'data') {
      if (data) throw Error('Duplicate WAV data chunk in ' + file);
      data = b.subarray(begin, begin + size);
    }
  }
  if (!fmt || fmt.readUInt16LE(0) !== 1 || fmt.readUInt16LE(2) !== 1 || fmt.readUInt32LE(4) !== sampleRate ||
      fmt.readUInt32LE(8) !== sampleRate * 2 || fmt.readUInt16LE(12) !== 2 || fmt.readUInt16LE(14) !== 16 ||
      !data?.length || data.length % 2) throw Error('Expected 48 kHz mono PCM16 in ' + file);
  return data;
}

function wave(data, channels = 1) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(data.length + 36, 4); h.write('WAVEfmt ', 8);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(channels, 22);
  h.writeUInt32LE(sampleRate, 24); h.writeUInt32LE(sampleRate * channels * 2, 28);
  h.writeUInt16LE(channels * 2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

function pack(input, output) {
  const names = fs.readdirSync(input).filter(n => n.endsWith('.wav')).sort();
  if (!names.length) throw Error('No WAVs to pack');
  const clips = Object.create(null), chunks = [];
  let start = 0;
  for (const file of names) {
    const cue = file.slice(0, -4);
    if (!namePattern.test(cue)) throw Error('Invalid cue ID ' + cue);
    const bytes = parseWave(path.join(input, file)), frames = bytes.length / 2;
    clips[cue] = { start, frames }; chunks.push(bytes); start += frames;
  }
  const bank = { sampleRate, clips, pcm: Buffer.concat(chunks).toString('base64') };
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, prefix + JSON.stringify(bank) + ';\n');
}

function readBank(file) {
  const js = fs.readFileSync(file, 'utf8');
  if (!js.startsWith(prefix) || !js.endsWith(';\n')) throw Error('Unrecognised sound bank');
  const bank = JSON.parse(js.slice(prefix.length, -2));
  if (bank.sampleRate !== sampleRate || typeof bank.pcm !== 'string' || !bank.clips ||
      typeof bank.clips !== 'object' || Array.isArray(bank.clips)) throw Error('Invalid bank format');
  const data = Buffer.from(bank.pcm, 'base64');
  if (!data.length || data.toString('base64') !== bank.pcm) throw Error('Invalid bank PCM');
  let next = 0;
  for (const [cue, entry] of Object.entries(bank.clips)) {
    if (!namePattern.test(cue) || entry.start !== next || !Number.isSafeInteger(entry.frames) ||
        entry.frames < 1 || (next + entry.frames) * 2 > data.length) throw Error('Invalid slice for ' + cue);
    next += entry.frames;
  }
  if (next * 2 !== data.length) throw Error('Unreferenced frames in bank');
  return { data, clips: bank.clips, sampleRate };
}

function extract(file, out) {
  const { data, clips } = readBank(file);
  const manifest = { version: 1, sampleRate, channels: 1, encoding: 'PCM signed 16-bit little-endian', cues: {} };
  fs.mkdirSync(out, { recursive: true });
  for (const [cue, { start, frames }] of Object.entries(clips)) {
    const pcm = data.subarray(start * 2, (start + frames) * 2);
    const name = cue + '.wav';
    fs.writeFileSync(path.join(out, name), wave(pcm));
    manifest.cues[cue] = { file: name, frames, pcmSha256: sha(pcm) };
  }
  fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  fs.copyFileSync(path.resolve(__dirname, '../../LICENSE'), path.join(out, 'LICENSE.txt'));
  fs.writeFileSync(path.join(out, 'README.md'), [
    '# No Goblins Please · Vesper sound effects', '',
    'Original sound effects synthesised with the MAM C++20 audio core for No Goblins Please. The project MIT licence is included in LICENSE.txt.', '',
    'Import the 48 kHz mono PCM WAVs directly into a game engine. Pan them at the sound source and set their levels in the game mixer. Each file contains one complete one-shot, including its release. The cue IDs, lengths in sample frames and SHA-256 digests of the PCM payloads are in manifest.json.', '',
    'The editable synthesis recipes and rebuild instructions live in audio/vesper in the [No Goblins Please repository](https://github.com/pwlart/no-goblins-please).', ''
  ].join('\n'));
}

module.exports = { readBank, wave, sampleRate };
if (require.main === module) {
  const [op, input, output] = process.argv.slice(2);
  if (!['pack','extract'].includes(op) || !input || !output || process.argv.length !== 5)
    throw Error('Usage: node audio/vesper/pack-bank.cjs pack WAV_DIRECTORY BANK.js | extract BANK.js WAV_DIRECTORY');
  (op === 'pack' ? pack : extract)(input, output);
  console.log(output);
}
