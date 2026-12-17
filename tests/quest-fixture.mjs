import { registerHooks } from 'node:module';

// Keep actual landmarks and quest content. Only replace GPU and world services.
const substitutes = new Map([
  ['three/webgpu', 'export class Vector3 { set(x,y,z) { Object.assign(this,{x,y,z}); } }'],
  ['./terrain.js', 'export const groundHeight = () => 0, waterLevel = () => 0;'],
  ['./pedestrians.js', 'export class PersonRig {} export class PersonCrowd { meshes = []; begin() {} end() {} }'],
]);
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (!substitutes.has(specifier)) return next(specifier, context);
    return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(substitutes.get(specifier)) };
  },
});
const { createQuests } = await import('../Web/js/quests.js');
hooks.deregister();
export const { quests, locals } = await import('../Web/js/quest-content.js');

class Element extends EventTarget {
  constructor(tag) { super(); this.tag = tag; }
  children = [];
  dataset = {};
  classList = { contains: () => false, toggle() {} };
  style = { setProperty() {} };
  setAttribute() {}
  append(...items) { this.children.push(...items); }
  replaceChildren(...items) { this.children = items; }
  get firstElementChild() { return this.children[0]; }
  get lastElementChild() { return this.children.at(-1); }
  contains(item) { return this.children.includes(item); }
  querySelector(tag) { return this.children.find(child => child.tag === tag); }
  focus() { document.activeElement = this; }
  click() { this.dispatchEvent(new Event('click')); }
  showModal() { this.open = true; }
  close() { this.open = false; }
}

export function setup(t) {
  const elements = new Map();
  const get = id => {
    if (!elements.has(id)) elements.set(id, new Element());
    return elements.get(id);
  };
  globalThis.document = {
    getElementById: get, createElement: tag => new Element(tag),
    body: new Element(), querySelector: () => null,
  };
  globalThis.window = new EventTarget();
  get('quest-prompt').append(new Element(), new Element());
  const state = { changes: 0, busy: false, pursuit: false, blocked: false, input: 'keyboard' };
  const person = { grounded: true, heading: 0, position: {} };
  const vehicle = {};
  const controller = {
    entities: { person }, activeMode: 'person',
    getActiveEntity: () => controller.activeMode === 'person' ? person : vehicle,
    getGroundHeight: () => 0, solidAt: () => state.blocked,
  };
  const game = createQuests({
    controller, scene: {}, canvas: { getBoundingClientRect: () => ({ width: 800, left: 0 }) },
    // Keep the camera outside rendering range while running normal game updates.
    camera: { position: { x: -100000, z: 0 }, updateMatrixWorld() {} },
    inputBusy: () => state.busy, pursuitActive: () => state.pursuit,
    inputKind: () => state.input, setTouchAction: text => { state.touch = text; },
    onProgress: () => state.changes++, onDialogue: open => { state.open = open; }, notify() {},
  });
  t.after(() => {
    game.dispose();
    delete globalThis.document;
    delete globalThis.window;
  });
  function walk({ x, z }) {
    controller.activeMode = 'person';
    person.position = { x, y: 0, z: z - 1 };
  }
  function pass(step, { mode = step.mode, speed = 2, dx = 0, y = 0, ...flags } = {}) {
    controller.activeMode = mode;
    Object.assign(vehicle, { speed, groundSpeed: speed, position: { x: step.x + dx, y, z: step.z } });
    Object.assign(state, flags);
    game.update(0.016);
    state.busy = state.pursuit = false;
  }
  const choose = (index = 0) => get('quest-dialogue-actions').children[index].click();
  return { game, get, walk, pass, choose, person, controller, state };
}
