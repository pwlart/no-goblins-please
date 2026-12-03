import { execFileSync } from 'node:child_process';

/** Run either an installed executable or the Node launcher produced by Emscripten. */
export function runCli(executable: string, args: string[]): string {
  const wasmLauncher = /\.(?:js|cjs)$/.test(executable);
  return execFileSync(wasmLauncher ? process.execPath : executable, wasmLauncher ? [executable, ...args] : args,
    { encoding: 'utf8' }).trimEnd();
}
