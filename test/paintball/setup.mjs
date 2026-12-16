// Imported first by every paintball test: installs the module hooks and a tiny window and document.
import { register } from 'node:module';

register('./hooks.mjs', import.meta.url);

class FakeTarget {
  constructor() { this.listeners = new Map(); }
  addEventListener(type, fn, capture) { if (!this.listeners.has(type)) this.listeners.set(type, []); this.listeners.get(type).push(fn); }
  removeEventListener(type, fn) { const l = this.listeners.get(type); if (l) this.listeners.set(type, l.filter((f) => f !== fn)); }
  dispatch(type, event = {}) { for (const fn of [...(this.listeners.get(type) || [])]) fn(event); }
  count(type) { return (this.listeners.get(type) || []).length; }
}

const win = new FakeTarget();
const doc = new FakeTarget();
doc.hidden = false;
doc.body = { children: [], append(el) { this.children.push(el); el.parent = this; } };
doc.createElement = (tag) => ({
  tag, style: {}, attrs: {}, textContent: '',
  setAttribute(k, v) { this.attrs[k] = v; },
  remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); this.parent = null; }
});
globalThis.window = win;
globalThis.document = doc;

// A key event as the browser would send it (isTrusted true unless said otherwise)
export function keyEvent(code, extra = {}) {
  return { code, key: code, isTrusted: true, metaKey: false, ctrlKey: false, altKey: false, repeat: false,
    target: { tagName: 'BODY' }, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...extra };
}
export const press = (code, extra) => { const e = keyEvent(code, extra); win.dispatch('keydown', e); return e; };
export const release = (code, extra) => { const e = keyEvent(code, extra); win.dispatch('keyup', e); return e; };
export { win, doc };
