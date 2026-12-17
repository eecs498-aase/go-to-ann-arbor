// Module hooks for the unit tests (registered by env.mjs).
//
// - The game's modules under Web/ are ES modules in .js files with no package.json to say so: load them as modules.
// - Web/lamp-game.js is the Lamp runtime and needs a browser window as soon as it loads, so a module under Web/js that
//   imports it gets lamp-game-stub.mjs instead: the same log, save and load, kept in memory where the tests can see them.
const WEB = new URL('../../Web/', import.meta.url).href;
const STUB = new URL('./lamp-game-stub.mjs', import.meta.url).href;

export async function resolve(specifier, context, next) {
  if (context.parentURL?.startsWith(WEB) && /(^|\/)lamp-game\.js$/.test(specifier)) return { url: STUB, shortCircuit: true };
  return next(specifier, context);
}

export async function load(url, context, next) {
  if (url.startsWith(WEB) && url.endsWith('.js')) return next(url, { ...context, format: 'module' });
  return next(url, context);
}
