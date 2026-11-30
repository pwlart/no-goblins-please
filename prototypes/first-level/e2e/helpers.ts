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
