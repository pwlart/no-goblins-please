// The way out of the window: Escape on the title, asked twice.
import test from 'node:test';
import assert from 'node:assert/strict';
import { quitter, GONE } from '../src/quit.js';
import { SURE } from '../src/hud.js';
import { TX, T, setLang } from '../src/texts.js';

function door() {
  const did = [], later = [];
  const quit = quitter({ save: () => did.push('save'), close: () => did.push('close'), left: () => did.push('left'), later: (f, ms) => later.push([f, ms]) });
  return { did, later, quit };
}

test('the first press only asks', () => {
  const { did, quit } = door();
  assert.equal(quit.asked, false);
  quit.press(1000);
  assert.equal(quit.asked, true); assert.deepEqual(did, []);
});

test('the second saves and then closes; a window that is still there after a moment is told about', () => {
  const { did, later, quit } = door();
  quit.press(1000); quit.press(1000 + SURE[0]);
  assert.deepEqual(did, ['save', 'close']); assert.equal(quit.asked, false);
  assert.equal(later.length, 1); assert.equal(later[0][1], GONE);
  later[0][0](); assert.deepEqual(did, ['save', 'close', 'left']);
});

test('presses in a hurry, or long after one another, end nothing', () => {
  const { did, quit } = door();
  quit.press(1000); quit.press(1100); quit.press(1200);
  assert.deepEqual(did, []);
  quit.press(20000); quit.press(20000 + SURE[1] + 1);
  assert.deepEqual(did, []);
});

test('the question lapses, and is forgotten when the title is left', () => {
  const { did, quit } = door();
  quit.press(1000);
  assert.equal(quit.lapsed(1000 + SURE[1]), false); assert.equal(quit.asked, true);
  assert.equal(quit.lapsed(1001 + SURE[1]), true); assert.equal(quit.asked, false);
  assert.equal(quit.lapsed(99999), false);
  quit.press(50000); quit.forget(); quit.press(50000 + SURE[0]);
  assert.deepEqual(did, []);
});

test('the title says so in both languages', () => {
  setLang(true);
  assert.equal(T('quit'), 'Escape: Spiel beenden'); assert.equal(T('quitSure'), 'Noch einmal Escape, dann ist Feierabend.'); assert.match(T('byeHow'), /Alt\+F4/);
  setLang(false);
  assert.equal(T('quit'), 'Escape: quit'); assert.equal(T('quitSure'), 'Escape once more and we call it a night.'); assert.match(T('byeHow'), /Alt\+F4/);
  for (const k of ['quit', 'quitSure', 'bye', 'byeHow', 'byeServer']) assert.equal(TX[k].length, 2, k);
  setLang(true);
});
