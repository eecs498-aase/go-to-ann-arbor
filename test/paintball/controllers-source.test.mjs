// Checks on controllers.js's source: the class is too big to build in Node, so these read the file
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../../Web/js/controllers.js', import.meta.url), 'utf8');

test('no method of the controller manager is defined twice (a second one silently replaces the first)', () => {
  const start = src.indexOf('class ThirdPersonControllerManager');
  const body = src.slice(start);
  const names = [...body.matchAll(/^ {2}(?:static |async |get |set )?([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*\{/gm)].map((m) => m[1]);
  const seen = new Set(), twice = new Set();
  for (const n of names) { if (n === 'if' || n === 'for' || n === 'while' || n === 'switch') continue; (seen.has(n) ? twice : seen).add(n); }
  assert.deepEqual([...twice], []);
});

test('paintball.js calls a shot test that exists on the controller manager', () => {
  const pb = readFileSync(new URL('../../Web/js/paintball.js', import.meta.url), 'utf8');
  const called = [...pb.matchAll(/cm\.(\w+)\(/g)].map((m) => m[1]);
  for (const name of new Set(called)) assert.match(src, new RegExp(`^ {2}${name}\\(`, 'm'), `controllers.js has ${name}`);
});

test('main.js puts the paintball group among the moving parts whose matrices it updates', async () => {
  const { readFile } = await import('node:fs/promises');
  const main = await readFile(new URL('../../Web/js/main.js', import.meta.url), 'utf8');
  assert.match(main, /dynamicRoots\.push\(paintball\.root\)/);
});

test('the left player\'s paintball keys: X is the helicopter\'s down (not look back), V is left to open their map', () => {
  const table = src.slice(src.indexOf('const paintBindings = {'), src.indexOf('};', src.indexOf('const paintBindings = {')));
  assert.match(table, /down: \['KeyX'\]/);
  assert.match(table, /lookBack: \[\]/);
  assert.doesNotMatch(table, /KeyZ/);
  assert.doesNotMatch(table, /KeyV|KeyM/);
});

test('main.js opens each player\'s map on V and M in paintball mode, and the full map\'s M stands aside', async () => {
  const { readFile } = await import('node:fs/promises');
  const main = await readFile(new URL('../../Web/js/main.js', import.meta.url), 'utf8');
  const map = await readFile(new URL('../../Web/js/city-map.js', import.meta.url), 'utf8');
  assert.match(main, /e\.code === 'KeyV' \|\| e\.code === 'KeyM'/);
  assert.match(main, /mapSystem\.paintPlayers = \[controllerManager, split\.second\.cm\]/);
  assert.match(main, /mapSystem\.paintPlayers = null/);
  assert.match(map, /e\.code === 'KeyM' && !this\.paintPlayers/);
});
