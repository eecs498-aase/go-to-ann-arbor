// Quests (docs/quests/README.md): a list of quests the player picks from (the Quests button in the toolbar), the one
// that's active shown on the HUD under the place name with its type, colour-coded, and the way there marked on the
// minimap, the full map (a GPS route and a marker in the type's colour) and in the world (a beacon over the spot).
// Each type has its own play; for now only Exploration (docs/quests/exploration.md): go to a place, order, wait,
// grab, read a little about it. The statuses are kept with Lamp's save(); a quest under way is not.

import * as THREE from 'three/webgpu';
import { save, load, log } from '../lamp-game.js';
import { GEO } from './city-geodata.js';
import { groundHeight } from './terrain.js';
import { shopBays, bayDoorLeft } from './shop-types.js';
import { LIFT } from './ground-lifts.js';

export const QUEST_TYPES = {
  explore: { label: 'Exploration', color: '#4cd18a' },
  combat: { label: 'Combat', color: '#ff5d5d' },
  race: { label: 'Racing', color: '#ff9d3a' }
};

export const QUESTS = [
  {
    id: 'comet-coffee', type: 'explore', name: 'Grab coffee at Comet Coffee', place: 'Nickels Arcade · State St',
    shop: 'Comet Coffee', // its door is found from its sign (GEO.signs) and its bay (shop-types.js)
    radius: 2.6, leaveRadius: 10, waitSecs: 9,
    menu: ['Drip coffee', 'Latte', 'Cappuccino', 'Tea'],
    fact: 'Comet Coffee pours from a narrow storefront in Nickels Arcade, the glass-roofed passage between State St and Maynard St that opened in 1918.'
  }
];

// what the player can use for a quest (a door to order at) glows in this, and nothing else does (docs/quests/README.md)
export const INTERACT_COLOR = '#35e0ff';
const GLOW_RANGE = 40; // metres the glow shows from
const PROMPT_RANGE = 15; // metres the on-screen prompt shows from, growing as the player nears
const STAND_OUT = 1.3; // metres in front of the door the player stands to use it

const STATUS_WORDS = { available: 'Not started', active: 'Active', won: 'Won', lost: 'Lost' };

// a named business's front from its sign (x, z, heading in degrees, width, height, name index, category): the spot
// `out` metres in front of its sign, on the sidewalk
function shopFront(name, out = 2) {
  const { names = [], list = [] } = GEO.signs || {};
  const ni = names.indexOf(name);
  for (let i = 0; i < list.length / 7; i++) {
    if (list[i * 7 + 5] !== ni) continue;
    const x = list[i * 7], z = list[i * 7 + 1], a = (list[i * 7 + 2] * Math.PI) / 180;
    return { x: x + Math.sin(a) * out, z: z + Math.cos(a) * out };
  }
  return null;
}

// a named business's door, as the storefront shader paints it (tsl-materials.js createStorefront): in its own bay
// (shopBays, recorded as the buildings were made), 1.12 m wide, 0.24 m in from the bay's left edge or 1.36 m in from
// its right (bayDoorLeft), left to right being along the wall's direction (ux, uz); the outward normal is (-uz, ux).
// null until the buildings have recorded their bays
function shopDoor(name) {
  const { names = [], list = [] } = GEO.signs || {};
  const ni = names.indexOf(name);
  const signs = new Set();
  for (let i = 0; i < list.length / 7; i++) if (list[i * 7 + 5] === ni) signs.add(i);
  const bay = shopBays().find((b) => signs.has(b.sign) && b.own);
  if (!bay) return null;
  const doorX = bayDoorLeft(bay.biz, bay.col) ? 0.24 : bay.width - 1.36;
  const off = doorX + 0.56 - bay.width / 2;
  const x = bay.x + bay.ux * off, z = bay.z + bay.uz * off, nx = -bay.uz, nz = bay.ux;
  const y = Number.isFinite(bay.record?.ground) ? bay.record.ground : groundHeight(x, z);
  return { x, z, y, nx, nz };
}

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
// the type's label under a quest's name: a dot and the word, in the type's colour
function typeLabel(type) {
  const t = QUEST_TYPES[type];
  const e = el('span', 'quest-type', t.label);
  e.style.setProperty('--quest-color', t.color);
  return e;
}
const distWords = (m) => (m >= 1000 ? `${(m / 1609.34).toFixed(1)} mi` : m < 30 ? `${Math.max(1, Math.round(m))} m` : `${Math.round(m / 10) * 10} m`);

export class QuestSystem {
  constructor({ scene, cm, mapSystem, notice, onChange, keyGlyph, press }) {
    this.scene = scene;
    this.cm = cm;
    this.mapSystem = mapSystem;
    this.notice = notice;
    this.onChange = onChange || (() => {});
    this.keyGlyph = keyGlyph || (() => el('kbd', null, 'F')); // the interact key as this input draws it
    this.press = press || (() => this.interact());
    this.quests = QUESTS.map((q) => ({ ...q, target: shopFront(q.shop) })).filter((q) => q.target);
    const kept = load('quests') || {};
    this.status = Object.fromEntries(this.quests.map((q) => [q.id, ['won', 'lost'].includes(kept.status?.[q.id]) ? kept.status[q.id] : 'available']));
    this.active = null; // the quest being followed
    this.step = null; // explore: 'go' → 'menu' → 'wait' → 'ready'
    this.drink = null;
    this.waitLeft = 0;
    this.shown = '';
    this.card = document.getElementById('hud-quest');
    this.list = document.getElementById('quests-list');
    this.dialog = document.getElementById('quest-dialog');
    this.prompt = document.getElementById('quest-prompt');
    this.promptKey = '';
    this.prompt?.addEventListener('click', () => this.press());
    this.buildBeacon();
    this.buildGlow();
    document.getElementById('quests-popover')?.addEventListener('beforetoggle', (e) => { if (e.newState === 'open') this.renderList(); });
    this.renderList();
    if (kept.active && this.quests.some((q) => q.id === kept.active && this.status[q.id] !== 'lost')) this.start(kept.active, true);
  }

  // a tall, faint column of the type's colour over where the quest is headed, seen over the roofs
  buildBeacon() {
    const geo = new THREE.CylinderGeometry(0.7, 0.7, 60, 16, 1, true);
    this.beaconMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.beacon = new THREE.Mesh(geo, this.beaconMat);
    this.beacon.name = 'QuestBeacon';
    this.beacon.visible = false;
    this.beacon.frustumCulled = false;
    this.scene.add(this.beacon);
  }

  // the glow on the door the player uses: a thin outline round it, softly pulsing, a faint wash over it and a faint
  // strip on the sidewalk where to stand, all in INTERACT_COLOR; set on the wall in the door's own frame (local +z
  // out of the wall)
  buildGlow() {
    const hot = new THREE.Color(INTERACT_COLOR).multiplyScalar(1.15);
    const mat = (opacity) => new THREE.MeshBasicMaterial({ color: hot, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide,
      fog: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const g = new THREE.Group();
    g.name = 'QuestInteract';
    const W = 1.12, H = 2.5, T = 0.045;
    const plane = (w, h, m, x, y, z) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.position.set(x, y, z); g.add(o); return o; };
    this.glowEdge = mat(0.5);
    this.glowWash = mat(0.06);
    plane(W, H, this.glowWash, 0, H / 2, 0.04);
    plane(T, H + T, this.glowEdge, -W / 2, H / 2, 0.05);
    plane(T, H + T, this.glowEdge, W / 2, H / 2, 0.05);
    plane(W + T, T, this.glowEdge, 0, H, 0.05);
    this.glowStep = mat(0.07);
    const step = plane(1.4, 1.0, this.glowStep, 0, LIFT.slab + 0.02, STAND_OUT - 0.4);
    step.rotation.x = -Math.PI / 2;
    g.traverse((m) => { m.frustumCulled = false; m.renderOrder = 5; });
    g.visible = false;
    this.glow = g;
    this.glowClock = 0;
    this.scene.add(g);
  }

  // the quest's door, once the buildings have recorded it: the glow set on it, and the spot to stand in front of it
  placeDoor(q) {
    const d = shopDoor(q.shop);
    if (!d) return false;
    q.door = d;
    q.target = { x: d.x + d.nx * STAND_OUT, z: d.z + d.nz * STAND_OUT };
    if (this.active === q) {
      this.beacon.position.set(q.target.x, this.beacon.position.y, q.target.z);
      this.glow.position.set(d.x, d.y, d.z);
      this.glow.rotation.set(0, Math.atan2(d.nx, d.nz), 0);
      this.mapSystem.questMark = { ...this.mapSystem.questMark, x: q.target.x, z: q.target.z };
      // (the route moved onto the door too, if it's still the quest's)
      if (this.mapSystem.waypoint?.name === q.name) this.mapSystem.waypoint = { x: q.target.x, z: q.target.z, name: q.name };
      log(`[quests] ${q.shop}'s door at ${d.x.toFixed(1)}, ${d.z.toFixed(1)}`);
    }
    return true;
  }

  keep() { save('quests', { status: this.status, active: this.active?.id ?? null }); }

  // makes a quest the one followed (`quiet`: brought back from the save, no notice)
  start(id, quiet = false) {
    const q = this.quests.find((o) => o.id === id);
    if (!q || this.status[id] === 'lost') return;
    this.closeDialog();
    this.active = q;
    this.step = 'go';
    this.drink = null;
    const t = QUEST_TYPES[q.type];
    this.beaconMat.color.set(t.color);
    this.beacon.position.set(q.target.x, groundHeight(q.target.x, q.target.z) + 30, q.target.z);
    this.beacon.visible = true;
    this.mapSystem.questMark = { x: q.target.x, z: q.target.z, color: t.color };
    q.door = null;
    this.placeDoor(q);
    // (the GPS route too when brought back from the save, unless the player is already there)
    this.mapSystem.waypoint = { x: q.target.x, z: q.target.z, name: q.name };
    if (!quiet) this.notice(q.name, 2.2);
    log(`[quests] following ${q.id}`);
    this.keep();
    this.renderList();
    this.onChange();
  }

  stop() {
    if (!this.active) return;
    log(`[quests] stopped ${this.active.id}`);
    if (this.mapSystem.waypoint?.name === this.active.name) this.mapSystem.waypoint = null;
    this.clear();
  }

  clear() {
    this.active = null;
    this.step = null;
    this.beacon.visible = false;
    this.glow.visible = false;
    this.mapSystem.questMark = null;
    this.closeDialog();
    this.keep();
    this.renderList();
    this.onChange();
  }

  distance() {
    const p = this.cm.getActiveEntity().position, t = this.active.target;
    return Math.hypot(p.x - t.x, p.z - t.z);
  }
  // on foot, standing, close enough to the door to order or pick up
  atDoor() {
    const p = this.cm.entities.person;
    return this.cm.activeMode === 'person' && !p.sitting && !p.fallen && !p.onBus && this.distance() < this.active.radius;
  }

  // what the get-in key does here, for its hint ('' nothing)
  hintWords() {
    if (!this.active) return '';
    if (this.step === 'go' && this.atDoor()) return 'Order coffee';
    if (this.step === 'menu') return `Order ${this.menuPick().toLowerCase()}`;
    if (this.step === 'ready' && this.atDoor()) return `Grab ${this.drink.toLowerCase()}`;
    return '';
  }
  // the get-in key pressed: true if the quest took it
  interact() {
    if (!this.active) return false;
    if (this.step === 'go' && this.atDoor()) { this.openMenu(); return true; }
    if (this.step === 'menu') { this.order(this.menuPick()); return true; }
    if (this.step === 'ready' && this.atDoor()) { this.complete(); return true; }
    if (this.dialog && !this.dialog.hidden) { this.closeDialog(); return true; }
    return false;
  }

  openMenu() {
    this.step = 'menu';
    const q = this.active;
    const body = [el('div', 'quest-dialog-title', 'Comet Coffee'), el('div', 'quest-dialog-sub', 'What can we get you?')];
    const items = q.menu.map((d, i) => {
      const b = el('button', 'pop-item quest-menu-item', d);
      b.type = 'button';
      b.addEventListener('click', () => this.order(d));
      b.addEventListener('focus', () => { this.pick = i; this.onChange(); });
      return b;
    });
    this.pick = 0;
    const close = el('button', 'quest-dialog-close', 'Not now');
    close.type = 'button';
    close.addEventListener('click', () => { this.closeDialog(); this.step = 'go'; this.onChange(); });
    this.openDialog([...body, ...items, close]);
    items[0].focus({ preventScroll: true });
    this.onChange();
  }
  menuPick() { return this.active.menu[this.pick] ?? this.active.menu[0]; }

  order(drink) {
    this.closeDialog();
    this.drink = drink;
    this.step = 'wait';
    this.waitLeft = this.active.waitSecs;
    this.notice(`Ordered a ${drink.toLowerCase()}`, 1.6);
    log(`[quests] ordered ${drink}`);
    this.onChange();
  }

  complete() {
    const q = this.active;
    this.status[q.id] = 'won';
    log(`[quests] won ${q.id}`);
    this.notice('Quest complete', 2.2);
    const drink = this.drink;
    this.clear();
    this.openDialog([
      typeLabel(q.type),
      el('div', 'quest-dialog-title', q.name),
      el('div', 'quest-dialog-sub', `You grabbed a ${drink.toLowerCase()}.`),
      el('p', 'quest-dialog-fact', q.fact),
      (() => { const b = el('button', 'pop-item quest-menu-item', 'Close'); b.type = 'button'; b.addEventListener('click', () => this.closeDialog()); return b; })()
    ]);
  }

  openDialog(children) {
    if (!this.dialog) return;
    this.dialog.replaceChildren(...children);
    this.dialog.hidden = false;
  }
  closeDialog() {
    if (!this.dialog || this.dialog.hidden) return;
    this.dialog.hidden = true;
    this.dialog.replaceChildren();
    document.activeElement?.blur?.();
  }

  update(dt) {
    const q = this.active;
    if (q) {
      if (this.step === 'menu' && this.distance() > q.leaveRadius) { this.closeDialog(); this.step = 'go'; this.onChange(); }
      if (this.step === 'wait') {
        if (this.distance() > q.leaveRadius) {
          this.step = 'go';
          this.notice(`You left before your ${this.drink.toLowerCase()} was ready`, 2.2);
          this.onChange();
        } else if ((this.waitLeft -= dt) <= 0) {
          this.step = 'ready';
          this.notice(`Your ${this.drink.toLowerCase()} is ready`, 2);
          this.onChange();
        }
      }
      if (!q.door && (this.doorWait = (this.doorWait || 0) - dt) <= 0) { this.doorWait = 0.5; this.placeDoor(q); }
      // the beacon only while there's still somewhere to go; the glow on the door once it's near
      const d = this.distance();
      this.beacon.visible = this.step === 'go' && d > 6;
      this.glow.visible = !!q.door && d < GLOW_RANGE;
      if (this.glow.visible) {
        const t = (this.glowClock += dt);
        // (fainter while the drink is being made: nothing to press yet)
        const live = this.step === 'wait' ? 0.4 : 1;
        this.glowEdge.opacity = live * (0.42 + 0.16 * Math.sin(t * 2.4));
        this.glowWash.opacity = live * (0.05 + 0.025 * Math.sin(t * 2.4));
        this.glowStep.opacity = live * 0.07;
      }
    }
    this.renderPrompt();
    this.renderCard();
  }

  objective() {
    const q = this.active, d = this.distance();
    if (this.step === 'go') {
      if (d < 20 && this.cm.activeMode !== 'person') return 'Get out and walk to the door';
      if (d < q.radius) return 'Order at the door';
      return d < GLOW_RANGE ? `Go to the glowing door · ${distWords(d)}` : `Walk to Comet Coffee · ${distWords(d)}`;
    }
    if (this.step === 'menu') return 'Choose a drink';
    if (this.step === 'wait') return `Waiting for your ${this.drink.toLowerCase()} · ${Math.ceil(this.waitLeft)} s`;
    if (this.step === 'ready') return `Grab your ${this.drink.toLowerCase()} at the door`;
    return '';
  }

  // the action front and centre on screen: the interact key and what it does, small and faint from PROMPT_RANGE,
  // growing as the player nears the door, full size and bright once the key will work (docs/quests/README.md)
  renderPrompt() {
    const e = this.prompt;
    if (!e) return;
    const q = this.active;
    const words = !q || this.cm.activeMode !== 'person' ? ''
      : this.step === 'go' ? 'Order coffee' : this.step === 'ready' ? `Grab ${this.drink.toLowerCase()}` : '';
    const d = words ? this.distance() : Infinity;
    if (!words || d > PROMPT_RANGE) { if (!e.hidden) e.hidden = true; return; }
    const near = Math.min(1, Math.max(0, (PROMPT_RANGE - d) / (PROMPT_RANGE - q.radius)));
    const ready = this.atDoor();
    e.style.setProperty('--near', ready ? 1 : near.toFixed(3));
    e.classList.toggle('ready', ready);
    // (the key drawn again only when the input changes: a keyboard's F, a controller's own button)
    const glyph = this.keyGlyph();
    const key = `${words}|${glyph?.outerHTML ?? ''}`;
    if (key !== this.promptKey) {
      this.promptKey = key;
      const k = el('span', 'qp-key');
      if (glyph) k.appendChild(glyph);
      e.replaceChildren(k, el('span', 'qp-words', words));
    }
    e.hidden = false;
  }

  // the card under the place name: the quest's name, its type in its colour, what to do now
  renderCard() {
    if (!this.card) return;
    const q = this.active;
    const goal = q ? this.objective() : '';
    const share = q && this.step === 'wait' ? 1 - this.waitLeft / q.waitSecs : -1;
    const key = q ? `${q.id}|${goal}|${share >= 0 ? Math.round(share * 50) : ''}` : '';
    if (key === this.shown) return;
    this.shown = key;
    this.card.hidden = !q;
    if (!q) { this.card.replaceChildren(); return; }
    this.card.style.setProperty('--quest-color', QUEST_TYPES[q.type].color);
    const parts = [el('div', 'quest-name', q.name), typeLabel(q.type), el('div', 'quest-goal', goal)];
    if (share >= 0) {
      const bar = el('div', 'quest-bar'), fill = el('span');
      fill.style.width = `${Math.min(100, share * 100).toFixed(0)}%`;
      bar.appendChild(fill);
      parts.push(bar);
    }
    this.card.replaceChildren(...parts);
  }

  // the Quests panel: each quest, its type under its name, its place and how it stands; a pick follows it
  renderList() {
    if (!this.list) return;
    const rows = this.quests.map((q) => {
      const st = this.active?.id === q.id ? 'active' : this.status[q.id];
      const b = el('button', `pop-item tp-btn quest-item${st === 'active' ? ' active' : ''}`);
      b.type = 'button';
      b.disabled = st === 'lost';
      b.append(el('span', 'pop-name', q.name), typeLabel(q.type), el('span', 'pop-sub', `${q.place} · ${STATUS_WORDS[st]}`));
      b.addEventListener('click', () => {
        if (st === 'active') this.stop(); else this.start(q.id);
        document.getElementById('quests-popover')?.hidePopover?.();
      });
      return b;
    });
    if (this.active) {
      const stop = el('button', 'pop-item tp-btn', '');
      stop.type = 'button';
      stop.append(el('span', 'pop-name', 'Stop following'), el('span', 'pop-sub', this.active.name));
      stop.addEventListener('click', () => { this.stop(); document.getElementById('quests-popover')?.hidePopover?.(); });
      rows.push(stop);
    }
    this.list.replaceChildren(...rows);
  }

  dispose() {
    this.beacon.removeFromParent();
    this.beacon.geometry.dispose();
    this.beaconMat.dispose();
    this.glow.removeFromParent();
    this.glow.traverse((m) => { m.geometry?.dispose(); m.material?.dispose(); });
  }
}
