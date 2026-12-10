import * as THREE from 'three/webgpu';

// Lamp: loot crates about the town, and what the player carries (the inventory). Each crate stands a few steps in front
// of a teleport spot (city-config.js TELEPORT_LOCATIONS, moved to the nearest clear ground if a wall or fixture is
// there), turning slowly just over the ground under a thin beam of its item's color, and shows on the minimap and the
// full map as a small square of that color (city-map.js lootSpots). Walked up to on foot it's picked up: its items go
// into the inventory, up to what can be carried of each, and it's gone; what didn't fit stays in it. Driving or riding
// up to one says to get out. The inventory is the panel over the minimap (index.html #inventory-card), shown once
// there's something in it: I folds it to the selected item and back, Z selects the next item. What's carried and which
// crates are gone are kept in this browser ('loot'); Reset game empties the inventory and puts every crate back.
// Using the items (`spend`) is for later.

export const ITEMS = {
  bomb: { name: 'Bomb', one: 'a bomb', many: 'bombs', color: 0xe0482b, max: 5 },
  pistol: { name: 'Pistol', one: 'a pistol', many: 'pistols', color: 0xb8c0ca, max: 1 },
  ammo: { name: 'Ammo', one: 'a round of ammo', many: 'rounds of ammo', color: 0xffcb05, max: 60 }
};
const KINDS = Object.keys(ITEMS);

// Each crate: a stable id (what's kept once it's taken), the teleport spot it's by, what's in it and how many; `ahead`
// (m, along the way that spot faces) and `side` (m, to its right) place it, AHEAD and SIDE if not given
export const CRATES = [
  { id: 'diag', at: 'diag', item: 'bomb', count: 2 },
  { id: 'mainst', at: 'mainst', item: 'pistol', count: 1 },
  { id: 'kerrytown', at: 'kerrytown', item: 'ammo', count: 12 },
  { id: 'hill', at: 'hill', item: 'bomb', count: 1 },
  { id: 'union', at: 'union', item: 'ammo', count: 12 },
  { id: 'library', at: 'library', item: 'bomb', count: 1 },
  { id: 'graffiti', at: 'graffiti', item: 'pistol', count: 1 },
  { id: 'league', at: 'league', item: 'ammo', count: 12 },
  { id: 'market', at: 'market', item: 'bomb', count: 2 },
  { id: 'nickels', at: 'nickels', item: 'ammo', count: 24 },
  { id: 'atomic', at: 'atomic', item: 'bomb', count: 1 },
  { id: 'bandshell', at: 'bandshell', item: 'pistol', count: 1 }
];

const AHEAD = 3.5; // m in front of its teleport spot: out of reach on arriving there, a step or two away
const SIDE = 1.2; // and m to its right, so the player standing there doesn't hide it from the camera behind them
const PICK = 1.6; // m across the ground within which someone on foot picks one up
const PICK_RISE = 2.2; // and m above or below it
const SHOWN = 450; // m within which a crate and its beam are drawn
const SETTLE = 160; // m within which its place is checked for clear ground and its height looked up again each second
const HINT = 5; // m within which someone in a car or on a bike is told to get out
const SAVE_KEY = 'loot';

const css = (hex) => `#${hex.toString(16).padStart(6, '0')}`;
const amount = (it, n) => (n === 1 ? it.one : `${n} ${it.many}`);

// The crates' geometry and materials, one set for them all, made when the first is
let parts = null;
function crateParts() {
  if (parts) return parts;
  const glow = {}, ray = {};
  for (const k of KINDS) {
    const color = ITEMS[k].color;
    glow[k] = new THREE.MeshStandardNodeMaterial({ color, emissive: color, emissiveIntensity: 1.6, roughness: 0.4 });
    ray[k] = new THREE.MeshBasicNodeMaterial({ color, transparent: true, opacity: 0.28, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  }
  parts = {
    body: new THREE.BoxGeometry(0.8, 0.46, 0.55),
    lid: new THREE.BoxGeometry(0.86, 0.07, 0.61),
    band: new THREE.BoxGeometry(0.82, 0.09, 0.57),
    beam: new THREE.CylinderGeometry(0.09, 0.16, 9, 10, 1, true),
    wood: new THREE.MeshStandardNodeMaterial({ color: 0x4f5a2c, roughness: 0.85 }),
    trim: new THREE.MeshStandardNodeMaterial({ color: 0x2c3119, roughness: 0.7, metalness: 0.3 }),
    glow, ray
  };
  return parts;
}

export class Loot {
  // scene: where the crates go; cm: the controller manager (where the player is, and in what); places: the teleport
  // spots; groundAt(x, z): the ground's height there for someone on foot; clearAt(x, z): whether someone on foot could
  // stand there; notice(text, secs); store: { save, load }; cue(kind, at): a sound there; keyLabel(code): a key's name
  constructor({ scene, cm, places, groundAt, clearAt = () => true, notice = () => {}, store = null, cue = () => {},
    keyLabel = (code) => code.replace(/^Key/, ''), onChange = () => {} }) {
    Object.assign(this, { scene, cm, groundAt, clearAt, notice, store, cue, keyLabel, onChange });
    this.items = Object.fromEntries(KINDS.map((k) => [k, 0]));
    this.taken = new Set(); // ids of the crates picked up
    this.rest = {}; // what's left in a crate whose items couldn't all be carried, by its id
    this.selected = null;
    this.open = true; // the panel showing every item, not just the selected one
    this.t = 0;
    this.markers = []; // the crates still out, for the maps (city-map.js lootSpots): { id, x, z, color }
    this.group = new THREE.Group();
    this.group.name = 'Loot';
    this.group.matrixAutoUpdate = false; // (it stays where it is, at the origin)
    scene?.add(this.group);
    this.crates = [];
    CRATES.forEach((def, i) => {
      const at = places?.[def.at];
      if (!at || !Number.isFinite(at.x) || !Number.isFinite(at.z) || !ITEMS[def.item]) return;
      const h = Number.isFinite(at.heading) ? at.heading : 0;
      const ahead = def.ahead ?? AHEAD, side = def.side ?? SIDE;
      // (facing `heading` is facing (sin, cos) in x and z, its right (-cos, sin))
      this.crates.push({ def, x: at.x + Math.sin(h) * ahead - Math.cos(h) * side, z: at.z + Math.cos(h) * ahead + Math.sin(h) * side,
        y: null, placed: false, mesh: null, box: null, settleAt: 0, phase: i * 1.7, hinted: false, warned: false });
    });
    this.restore();
    for (const c of this.crates) if (!this.taken.has(c.def.id)) this.makeCrate(c);
    this.refreshMarkers();
    this.render();
  }

  // --- what's carried ---------------------------------------------------------------------------------------------

  count(kind) { return this.items[kind] || 0; }
  hasItems() { return KINDS.some((k) => this.items[k] > 0); }
  get selectedItem() { return this.selected; }

  // Takes n of an item out of the inventory (for using it), false if there aren't that many
  spend(kind, n = 1) {
    if (!(this.items[kind] >= n)) return false;
    this.items[kind] -= n;
    if (!this.items[kind] && this.selected === kind) this.selected = KINDS.find((k) => this.items[k] > 0) || null;
    this.keep();
    this.render();
    return true;
  }

  // Z: the next item carried
  selectNext() {
    const held = KINDS.filter((k) => this.items[k] > 0);
    if (!held.length) { this.notice('Nothing in your inventory yet', 1.6); return; }
    this.selected = held[(held.indexOf(this.selected) + 1) % held.length];
    if (!this.open) this.notice(`${ITEMS[this.selected].name} selected`, 1.2);
    this.keep();
    this.render();
  }

  // I: the panel folded to the selected item, or open to every item
  toggle() {
    if (!this.hasItems()) { this.notice('Nothing in your inventory yet', 1.6); return; }
    this.open = !this.open;
    this.keep();
    this.render();
  }

  // Reset game: nothing carried, every crate back where it was, full
  reset() {
    for (const k of KINDS) this.items[k] = 0;
    this.taken.clear();
    this.rest = {};
    this.selected = null;
    for (const c of this.crates) {
      c.hinted = c.warned = false;
      if (!c.mesh) this.makeCrate(c);
    }
    this.refreshMarkers();
    this.keep();
    this.render();
  }

  // --- the crates ---------------------------------------------------------------------------------------------------

  // Each frame; a crate that fails never stops the game: the loot is set aside (hidden, its keys say nothing) and
  // what went wrong is said once in the log
  update(dt) {
    if (this.off || !this.crates.length) return;
    try { this.step(dt); } catch (e) { this.stop(e); }
  }

  stop(e) {
    this.off = true;
    this.group.visible = false;
    this.markers.length = 0;
    console.error(`[loot] set aside: ${e?.stack || e}`);
  }

  // (a change to the game's code while it's played makes a new Loot: this one's crates go)
  dispose() { this.group.removeFromParent(); }

  step(dt) {
    this.t += dt;
    const mode = this.cm?.activeMode;
    const ent = this.cm?.getActiveEntity?.();
    if (!ent?.position) return;
    const px = ent.position.x, py = ent.position.y, pz = ent.position.z;
    // on foot and free to bend down: not on the bus, under a parachute, sitting or on a swing
    const onFoot = mode === 'person' && !ent.onBus && !ent.chute && !ent.sitting && !ent.swing;
    for (const c of this.crates) {
      if (!c.mesh) continue;
      const d = Math.hypot(px - c.x, pz - c.z);
      // its height at once from afar, then again each second while near (the ground nearer the player streams in
      // finer), and its place checked for clear ground the first time it's near (when what's around it is built)
      if (c.y == null || (d < SETTLE && this.t >= c.settleAt)) { this.settle(c, d < SETTLE); c.settleAt = this.t + 1; }
      c.mesh.visible = c.y != null && d < SHOWN;
      if (!c.mesh.visible) continue;
      c.box.rotation.y = this.t * 0.7 + c.phase;
      c.box.position.y = 0.12 + Math.sin(this.t * 2.1 + c.phase) * 0.05;
      // (the scene's matrices aren't updated for it each frame, main.js matrixWorldAutoUpdate: each part does its own)
      c.mesh.updateMatrixWorld(true);
      const level = Math.abs(py - c.y);
      if (onFoot && d < PICK && level < PICK_RISE) this.take(c);
      else if (!onFoot && (mode === 'car' || mode === 'cyclist') && d < HINT && level < 4 && !c.hinted) {
        c.hinted = true;
        this.notice(`Get out to pick up the ${ITEMS[c.def.item].name.toLowerCase()}`, 2);
      }
      if (d > HINT * 2) c.hinted = c.warned = false;
    }
  }

  settle(c, near) {
    if (near && !c.placed) {
      c.placed = true;
      if (!this.clearAt(c.x, c.z)) {
        const spot = this.findClear(c.x, c.z);
        if (spot) { c.x = spot.x; c.z = spot.z; this.refreshMarkers(); }
      }
    }
    const y = this.groundAt?.(c.x, c.z);
    if (Number.isFinite(y)) {
      c.y = y;
      c.mesh?.position.set(c.x, y, c.z);
    }
  }

  // The nearest clear ground, in rings a step and a half apart out to 12 m
  findClear(x, z) {
    for (let r = 1.5; r <= 12; r += 1.5) {
      for (let i = 0; i < 12; i++) {
        const a = i * Math.PI / 6, cx = x + Math.cos(a) * r, cz = z + Math.sin(a) * r;
        if (this.clearAt(cx, cz)) return { x: cx, z: cz };
      }
    }
    return null;
  }

  take(c) {
    const kind = c.def.item, it = ITEMS[kind];
    const inCrate = this.rest[c.def.id] ?? c.def.count;
    const room = it.max - this.items[kind];
    if (room <= 0) {
      // said once, until they've walked off from it
      if (!c.warned) { c.warned = true; this.notice(it.max === 1 ? `You already have ${it.one}` : `You can't carry any more ${it.many}`, 2); }
      return;
    }
    const got = Math.min(room, inCrate);
    this.items[kind] += got;
    if (got < inCrate) {
      this.rest[c.def.id] = inCrate - got;
      c.warned = true;
    } else {
      delete this.rest[c.def.id];
      this.taken.add(c.def.id);
      this.group.remove(c.mesh);
      c.mesh = c.box = null;
      this.refreshMarkers();
    }
    if (!this.selected) this.selected = kind;
    this.cue('thud', { x: c.x, y: c.y ?? 0, z: c.z });
    this.notice(`Picked up ${amount(it, got)}${got < inCrate ? ` · ${inCrate - got} left in the crate` : ''}`, 2);
    this.keep();
    this.render();
  }

  makeCrate(c) {
    const p = crateParts();
    const g = new THREE.Group();
    g.name = `LootCrate:${c.def.id}`;
    // the crate itself, turning and bobbing (update), on the ground under the group
    const box = new THREE.Group();
    const body = new THREE.Mesh(p.body, p.wood);
    body.position.y = 0.23;
    const lid = new THREE.Mesh(p.lid, p.trim);
    lid.position.y = 0.495;
    const band = new THREE.Mesh(p.band, p.glow[c.def.item]);
    band.position.y = 0.23;
    body.castShadow = lid.castShadow = true;
    box.add(body, lid, band);
    const beam = new THREE.Mesh(p.beam, p.ray[c.def.item]);
    beam.position.y = 4.5;
    beam.renderOrder = 2;
    g.add(box, beam);
    g.position.set(c.x, c.y ?? 0, c.z);
    g.visible = false;
    c.mesh = g;
    c.box = box;
    this.group.add(g);
  }

  // (in place, so the maps keep the same list)
  refreshMarkers() {
    this.markers.length = 0;
    for (const c of this.crates) {
      if (!this.taken.has(c.def.id)) this.markers.push({ id: c.def.id, x: c.x, z: c.z, color: css(ITEMS[c.def.item].color) });
    }
  }

  // --- kept in this browser -----------------------------------------------------------------------------------------

  restore() {
    const s = this.store?.load?.(SAVE_KEY);
    if (!s || s.version !== 1) return;
    for (const k of KINDS) this.items[k] = Math.max(0, Math.min(ITEMS[k].max, Math.floor(Number(s.items?.[k]) || 0)));
    const ids = new Set(CRATES.map((d) => d.id));
    for (const id of Array.isArray(s.taken) ? s.taken : []) if (ids.has(id)) this.taken.add(id);
    for (const [id, n] of Object.entries(s.rest || {})) if (ids.has(id) && n > 0) this.rest[id] = Math.floor(n);
    this.selected = KINDS.includes(s.selected) && this.items[s.selected] > 0 ? s.selected : KINDS.find((k) => this.items[k] > 0) || null;
    this.open = s.open !== false;
  }

  keep() {
    this.store?.save?.(SAVE_KEY, { version: 1, items: this.items, taken: [...this.taken], rest: this.rest, selected: this.selected, open: this.open });
    // (what's carried changed: main.js shows the keys for it)
    try { this.onChange(); } catch (e) { console.warn('[loot] onChange:', e); }
  }

  // --- the panel ----------------------------------------------------------------------------------------------------

  render() {
    if (typeof document === 'undefined') return;
    const el = document.getElementById('inventory-card');
    if (!el) return;
    const held = KINDS.filter((k) => this.items[k] > 0);
    el.hidden = !held.length;
    if (!held.length) { el.replaceChildren(); return; }
    if (!held.includes(this.selected)) this.selected = held[0];
    el.classList.toggle('folded', !this.open);
    const make = (tag, cls, text) => {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text != null) n.textContent = text;
      return n;
    };
    const kbd = (code) => {
      const k = make('kbd', null, this.keyLabel(code));
      k.dataset.key = code;
      return k;
    };
    const head = make('div', 'inv-head');
    head.append(make('span', 'inv-title', 'Inventory'), kbd('KeyI'));
    const list = make('ul', 'inv-list');
    for (const k of this.open ? held : [this.selected]) {
      const row = make('li', `inv-row${k === this.selected ? ' selected' : ''}`);
      if (k === this.selected) row.setAttribute('aria-current', 'true');
      const swatch = make('span', 'inv-swatch');
      swatch.style.setProperty('--c', css(ITEMS[k].color));
      row.append(swatch, make('span', 'inv-name', ITEMS[k].name), make('span', 'inv-count', `×${this.items[k]}`));
      list.append(row);
    }
    const parts = [head, list];
    if (this.open && held.length > 1) {
      const foot = make('div', 'inv-foot');
      foot.append(kbd('KeyZ'), make('span', null, 'Next item'));
      parts.push(foot);
    }
    el.replaceChildren(...parts);
  }
}
