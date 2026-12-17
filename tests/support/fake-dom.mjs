// The little of the page that TourPlay uses, for Node: elements with classes, text, data-* and attributes, children,
// click listeners that bubble (and end with an AbortSignal), closest/matches/querySelector on simple selectors
// (tag, .class, [attr], [attr="value"]) and a popover's open state. Nothing is laid out or drawn.
const camel = (name) => name.replace(/-([a-z])/g, (_, c) => c.toUpperCase());

export class FakeElement {
  constructor(tag) {
    this.tagName = String(tag).toUpperCase();
    this.children = [];
    this.parentNode = null;
    this.dataset = {};
    this.attributes = new Map();
    this.listeners = [];
    this.classes = new Set();
    this.ownText = '';
    const el = this;
    this.classList = {
      add: (...names) => names.forEach((n) => el.classes.add(n)),
      remove: (...names) => names.forEach((n) => el.classes.delete(n)),
      contains: (n) => el.classes.has(n),
      toggle: (n, force) => {
        const on = force === undefined ? !el.classes.has(n) : !!force;
        if (on) el.classes.add(n); else el.classes.delete(n);
        return on;
      },
    };
  }

  get className() { return [...this.classes].join(' '); }
  set className(v) { this.classes = new Set(String(v).split(/\s+/).filter(Boolean)); }

  get textContent() { return this.children.length ? this.children.map((c) => c.textContent).join('') : this.ownText; }
  set textContent(v) {
    for (const c of this.children) c.parentNode = null;
    this.children = [];
    this.ownText = String(v);
  }

  setAttribute(name, value) {
    this.attributes.set(name, String(value));
    if (name.startsWith('data-')) this.dataset[camel(name.slice(5))] = String(value);
  }
  getAttribute(name) {
    if (name.startsWith('data-')) return this.dataset[camel(name.slice(5))] ?? null;
    return this.attributes.has(name) ? this.attributes.get(name) : null;
  }
  hasAttribute(name) { return this.getAttribute(name) !== null; }

  append(...nodes) { for (const n of nodes) this.appendChild(n); }
  appendChild(node) {
    node.remove();
    node.parentNode = this;
    this.children.push(node);
    this.ownText = '';
    return node;
  }
  remove() {
    if (!this.parentNode) return;
    const kids = this.parentNode.children;
    kids.splice(kids.indexOf(this), 1);
    this.parentNode = null;
  }
  replaceChildren(...nodes) {
    for (const c of this.children) c.parentNode = null;
    this.children = [];
    this.ownText = '';
    this.append(...nodes);
  }
  contains(node) {
    for (let n = node; n; n = n.parentNode) if (n === this) return true;
    return false;
  }

  addEventListener(type, fn, opts = {}) {
    if (opts.signal?.aborted) return;
    this.listeners.push({ type, fn, signal: opts.signal });
  }
  // a click on this element, heard here and by every element it's inside
  click() {
    const event = { type: 'click', target: this, currentTarget: null };
    for (let n = this; n; n = n.parentNode) {
      event.currentTarget = n;
      for (const l of [...n.listeners]) if (l.type === 'click' && !l.signal?.aborted) l.fn(event);
    }
  }

  matches(selector) {
    if (selector === ':popover-open') return !!this.popoverOpen;
    const m = /^([a-z]*)((?:\.[\w-]+)*)((?:\[[\w-]+(?:="[^"]*")?\])*)$/i.exec(selector.trim());
    if (!m) throw new Error(`fake-dom: selector not supported: ${selector}`);
    const [, tag, classes, attrs] = m;
    if (tag && this.tagName !== tag.toUpperCase()) return false;
    for (const c of classes.split('.').filter(Boolean)) if (!this.classes.has(c)) return false;
    for (const [, name, value] of attrs.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)) {
      const have = this.getAttribute(name);
      if (have === null || (value !== undefined && have !== value)) return false;
    }
    return true;
  }
  closest(selector) {
    for (let n = this; n; n = n.parentNode) if (n.matches(selector)) return n;
    return null;
  }
  querySelectorAll(selector) {
    const found = [];
    const walk = (n) => n.children.forEach((c) => { if (c.matches(selector)) found.push(c); walk(c); });
    walk(this);
    return found;
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
}

// a [popover] element: shown or hidden, as the browser keeps it
export function fakePopover(tag = 'div') {
  const el = new FakeElement(tag);
  el.popoverOpen = true;
  el.hidePopover = () => { el.popoverOpen = false; };
  el.showPopover = () => { el.popoverOpen = true; };
  return el;
}

// document and Element for the code under test; called again before each test for an empty page
export function installDom() {
  const body = new FakeElement('body');
  globalThis.Element = FakeElement;
  globalThis.document = {
    body,
    createElement: (tag) => new FakeElement(tag),
  };
  return document;
}
