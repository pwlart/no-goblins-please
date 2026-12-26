// Bundles src/main.js to dist/game.js and src/demo.js to dist/demo.js. Usage: node build.mjs [--watch]
import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const at = p => fileURLToPath(new URL(p, import.meta.url));
const entryPoints = Object.fromEntries([['game', 'src/main.js'], ['demo', 'src/demo.js']].filter(([, f]) => existsSync(at(f))).map(([k, f]) => [k, at(f)]));
// The demo asks only for files that exist, so its console stays clean while assets are still being made.
const files = d => existsSync(at(d)) ? readdirSync(at(d)) : [];
const define = { __ASSETS__: JSON.stringify({ models: files('assets/models').filter(f => f.endsWith('.glb')).map(f => f.slice(0, -4)), light: files('assets/models/light'), textures: files('assets/textures'), planes: files('assets/planes') }) };
const options = { define, entryPoints, outdir: at('dist'), bundle: true, format: 'esm', target: 'es2022', minify: !process.argv.includes('--watch'), sourcemap: true, logLevel: 'info' };
if (process.argv.includes('--watch')) await (await esbuild.context(options)).watch(); else await esbuild.build(options);
