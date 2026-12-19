import { SourceTextModule, createContext } from 'node:vm';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const root = new URL('../Web/js/', import.meta.url);
const allowed = new Set(['quest-profile.js','quest-system.js','shop-hours.js','drink-quests.js','building-collision.js','town-clock.js','city-geodata.js'].map((name) => new URL(name, root).href));
export function createQuestModuleLoader() {
  const cache = new Map(), context = createContext({ console, structuredClone });
  async function moduleAt(url) {
    if (!allowed.has(url.href)) throw new Error(`Module outside pure allow-list: ${url.href}`);
    if (!cache.has(url.href)) {
      cache.set(url.href, (async () => {
        const source = await readFile(fileURLToPath(url), 'utf8');
        return new SourceTextModule(source, { context, identifier: url.href });
      })());
    }
    return await cache.get(url.href);
  }
  return async function load(name) {
    const mod = await moduleAt(new URL(name, root));
    if (mod.status === 'unlinked') await mod.link((specifier, parent) => moduleAt(new URL(specifier, parent.identifier)));
    if (mod.status === 'linked') await mod.evaluate();
    return mod.namespace;
  };
}
export const loadQuestModule = createQuestModuleLoader();
