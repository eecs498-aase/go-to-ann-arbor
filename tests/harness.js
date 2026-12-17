// tests/harness.js — a small test runner for the game's browser modules (run-tests.py drives it in headless Chrome
// and measures coverage; opened in a browser by `python3 run-tests.py --show`, it lists the results on the page).
//
//   import { suite, test, assert, eq, near, wait, waitFor } from '../harness.js';
//   suite('Witch', () => { test('deals three cards', async () => { ... }); });
//
// Each test gets a clean slate: the game's saves in localStorage are cleared, and anything it registered with
// `cleanup(fn)` is undone after it (a Witch disposed, a stub put back).

const suites = [];
let current = null;
const afters = [];

function suite(name, body) {
  current = { name, tests: [] };
  suites.push(current);
  body();
  current = null;
}
function test(name, fn) { current.tests.push({ name, fn }); }
function cleanup(fn) { afters.push(fn); }

class AssertionError extends Error {}
function assert(cond, msg = 'expected true') { if (!cond) throw new AssertionError(msg); }
function eq(actual, expected, msg = '') {
  const a = JSON.stringify(actual), e = JSON.stringify(expected);
  if (a !== e) throw new AssertionError(`${msg ? msg + ': ' : ''}expected ${e}, got ${a}`);
}
function near(actual, expected, tol, msg = '') {
  if (!(Math.abs(actual - expected) <= tol)) throw new AssertionError(`${msg ? msg + ': ' : ''}expected ${expected} ± ${tol}, got ${actual}`);
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(cond, ms = 3000, what = 'condition') {
  const end = performance.now() + ms;
  while (performance.now() < end) { if (await cond()) return; await wait(20); }
  throw new AssertionError(`timed out waiting for ${what}`);
}
// a stand-in for Math.random for the length of one test
function stubRandom(values) {
  const real = Math.random;
  let i = 0;
  Math.random = Array.isArray(values) ? () => values[i++ % values.length] : () => values;
  cleanup(() => { Math.random = real; });
}
function key(code, target = window) {
  const e = new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true });
  target.dispatchEvent(e);
  return e;
}

function clearSaves() {
  try { for (const k of Object.keys(localStorage)) if (k.startsWith('lamp.save.')) localStorage.removeItem(k); } catch { /* none */ }
}

async function run() {
  const results = [];
  const list = document.getElementById('results');
  for (const s of suites) {
    const h = document.createElement('h2'); h.textContent = s.name; list?.append(h);
    for (const t of s.tests) {
      clearSaves();
      const t0 = performance.now();
      let error = null;
      try { await t.fn(); } catch (e) { error = e; }
      while (afters.length) { try { await afters.pop()(); } catch (e) { error ??= e; } }
      const r = { suite: s.name, name: t.name, ok: !error, ms: Math.round(performance.now() - t0), error: error ? String(error.stack || error) : null };
      results.push(r);
      const li = document.createElement('div');
      li.className = r.ok ? 'pass' : 'fail';
      li.textContent = `${r.ok ? '✓' : '✗'} ${t.name}${r.ok ? '' : `\n    ${error.message || error}`}`;
      list?.append(li);
    }
  }
  clearSaves();
  const failed = results.filter((r) => !r.ok).length;
  const sum = document.getElementById('summary');
  if (sum) { sum.textContent = `${results.length - failed} passed, ${failed} failed`; sum.className = failed ? 'fail' : 'pass'; }
  window.__testResults = results;
  return results;
}

export { suite, test, cleanup, assert, eq, near, wait, waitFor, stubRandom, key, run, AssertionError };
