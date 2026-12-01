import type { Page } from '@playwright/test';
import '../src/app/lab';

/** Opens the game in lab mode and waits for `window.lab`. Returns the live list of console errors. */
export async function openLab(page: Page, query = ''): Promise<string[]> {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`/?lab${query}`);
  await page.waitForFunction(() => window.lab !== undefined);
  return errors;
}

/**
 * Starts collecting the page's WebGL warnings: the browsers' own (Chrome's `RENDER WARNING`s,
 * Firefox's `WebGL warning`s, where they reach the page's console) and those of a check added to the
 * page, because headless browsers do not report an incomplete texture to the page at all: before
 * every draw call, each sampler the current program uses must be bound to a texture that was given an
 * image (`texImage2D` or `texStorage2D`). Chrome's driver performance notes ("GL Driver Message (...,
 * Performance, ...)", from headless read-backs) are not WebGL misuse and are left out. Call it before
 * `openLab`.
 */
export async function webglWarnings(page: Page): Promise<string[]> {
  const warnings: string[] = [];
  page.on('console', (m) => {
    const text = m.text();
    if (m.type() === 'warning' && /webgl/i.test(text) && !/GL Driver Message \([^)]*Performance/.test(text)) warnings.push(text);
  });
  await page.addInitScript(() => {
    const proto = WebGL2RenderingContext.prototype;
    const withImage = new WeakSet<WebGLTexture>();
    for (const name of ['texImage2D', 'texStorage2D'] as const) {
      const upload = proto[name] as (...args: unknown[]) => void;
      (proto as unknown as Record<string, unknown>)[name] = function (this: WebGL2RenderingContext, ...args: unknown[]) {
        upload.apply(this, args);
        const tex = this.getParameter(this.TEXTURE_BINDING_2D) as WebGLTexture | null;
        if (args[0] === this.TEXTURE_2D && tex) withImage.add(tex);
      };
    }
    const check = (gl: WebGL2RenderingContext, call: string): void => {
      const program = gl.getParameter(gl.CURRENT_PROGRAM) as WebGLProgram | null;
      if (!program) return;
      const active = gl.getParameter(gl.ACTIVE_TEXTURE) as number;
      const uniforms = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
      for (let i = 0; i < uniforms; i++) {
        const info = gl.getActiveUniform(program, i);
        if (!info || info.type !== gl.SAMPLER_2D) continue;
        const unit = gl.getUniform(program, gl.getUniformLocation(program, info.name)!) as number;
        gl.activeTexture(gl.TEXTURE0 + unit);
        const tex = gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture | null;
        if (!tex || !withImage.has(tex)) {
          console.warn(`WebGL warning: ${call}: ${info.name} samples unit ${unit}, ${tex ? 'a texture without an image' : 'no texture'}`);
        }
      }
      gl.activeTexture(active);
    };
    for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced'] as const) {
      const draw = proto[name] as (...args: unknown[]) => void;
      (proto as unknown as Record<string, unknown>)[name] = function (this: WebGL2RenderingContext, ...args: unknown[]) {
        check(this, name);
        draw.apply(this, args);
      };
    }
  });
  return warnings;
}
