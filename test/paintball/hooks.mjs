// Node module hooks for the paintball tests: the browser-only imports of paintball.js and keyboard-pad.js are swapped
// for small fakes (fakes/), and the game's .js files are read as ES modules (the repo has no package.json).
const fake = (name) => new URL(`./fakes/${name}`, import.meta.url).href;

export async function resolve(specifier, context, next) {
  if (specifier === 'three/webgpu' || specifier === 'three') return { url: fake('three.mjs'), shortCircuit: true };
  if (specifier.endsWith('/lamp-game.js')) return { url: fake('lamp-game.mjs'), shortCircuit: true };
  if (specifier.endsWith('/city-config.js')) return { url: fake('city-config.mjs'), shortCircuit: true };
  return next(specifier, context);
}

export async function load(url, context, next) {
  if (url.includes('/Web/js/') && url.endsWith('.js')) return next(url, { ...context, format: 'module' });
  return next(url, context);
}
