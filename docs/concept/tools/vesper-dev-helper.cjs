// One way for the browser checks to get the development tools of the Vesper page.
// The tools are switched off on a first visit and load only when switched on (the page keeps the choice in
// localStorage['vesper-dev-tools']). A check that uses a tool calls `devOn(context)` before it opens the page, then
// `waitDev(page)` after each navigation; a check that opens #builder, #action or #greeting gets the tools through the hash
// and only needs `waitDev`.
const key = 'vesper-dev-tools';

// Set the switch to "on" before the page loads, for every page of the context (and every reload).
async function devOn(context) {
  await context.addInitScript(storageKey => { try { localStorage.setItem(storageKey, 'on'); } catch { /* storage may be blocked */ } }, key);
}

// Wait until the page reports the state of its tools ('on' by default; 'off', 'loading' and 'failed' are the others).
// A page without the switch (a game-only page) never reports one and is not waited for when `optional` is true.
async function waitDev(page, state = 'on', { optional = false } = {}) {
  if (optional && !(await page.evaluate(() => Boolean(document.getElementById('dev-tools'))))) return;
  // Poll on a timer: some checks replace requestAnimationFrame, which is what waitForFunction polls on by default.
  await page.waitForFunction(wanted => document.documentElement.dataset.devTools === wanted, state, { polling: 50 });
}

// After this, a `goto` or `reload` of the page returns only when the tools have settled: not 'loading', and 'on' (or 'failed') when
// the stored choice or a hash that names a tool scene asks for them. A check that opens its page with #play, #builder or #action
// can then use the page as it did before the tools were loaded on demand.
function followDev(page) {
  for (const name of ['goto', 'reload']) {
    const original = page[name].bind(page);
    page[name] = async (...args) => {
      const result = await original(...args);
      await page.waitForFunction(() => {
        const state = document.documentElement.dataset.devTools;
        if (state === 'loading') return false;
        const scene = location.hash.slice(1);
        const wanted = scene && document.querySelector('[data-dev]#mode-' + CSS.escape(scene));
        return !(wanted && state === 'off');
      }, null, { polling: 50 });
      return result;
    };
  }
  return page;
}

module.exports = { devOn, waitDev, followDev, devKey: key };
