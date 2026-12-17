import * as THREE from 'three/webgpu';
import { INVENTORY_ITEMS } from './inventory.js';
import { NPC_REQUESTS } from './npc-request-data.js';

const INTERACTION_RANGE = 3.4;

function makeRequester(definition) {
  const root = new THREE.Group();
  root.name = `Request giver ${definition.name}`;
  root.rotation.y = definition.heading;
  const skin = new THREE.MeshStandardMaterial({ color: 0xc98d68, roughness: 0.9 });
  const hair = new THREE.MeshStandardMaterial({ color: 0x382c26, roughness: 0.95 });
  const coat = new THREE.MeshStandardMaterial({ color: definition.color, roughness: 0.88 });
  const trim = new THREE.MeshStandardMaterial({ color: definition.accent, roughness: 0.88 });
  const trousers = new THREE.MeshStandardMaterial({ color: 0x303744, roughness: 0.92 });
  const shoes = new THREE.MeshStandardMaterial({ color: 0x24272b, roughness: 0.9 });
  const add = (geometry, material, position, scale = null) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...position);
    if (scale) mesh.scale.set(...scale);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };
  const leg = new THREE.CapsuleGeometry(0.085, 0.62, 3, 7);
  const arm = new THREE.CapsuleGeometry(0.07, 0.48, 3, 7);
  const headGeo = new THREE.SphereGeometry(0.145, 14, 10);
  add(leg, trousers, [-0.105, 0.48, 0]);
  add(leg, trousers, [0.105, 0.48, 0]);
  add(new THREE.BoxGeometry(0.12, 0.075, 0.23), shoes, [-0.105, 0.055, 0.045]);
  add(new THREE.BoxGeometry(0.12, 0.075, 0.23), shoes, [0.105, 0.055, 0.045]);
  add(new THREE.CapsuleGeometry(0.235, 0.37, 4, 10), coat, [0, 1.12, 0]);
  add(arm, coat, [-0.29, 1.12, 0.015], [1, 1, 1]);
  add(arm, coat, [0.29, 1.12, 0.015], [1, 1, 1]);
  add(new THREE.CylinderGeometry(0.075, 0.08, 0.13, 10), trim, [0, 1.36, 0]);
  add(headGeo, skin, [0, 1.61, 0.015]);
  add(new THREE.SphereGeometry(0.15, 14, 8), hair, [0, 1.69, -0.015], [1.02, 0.62, 1.03]);
  // A small colored chest badge makes the three fixed requesters easier to tell apart at close range.
  add(new THREE.BoxGeometry(0.13, 0.12, 0.025), trim, [0.06, 1.18, 0.226]);
  return root;
}

class NpcItemRequests {
  constructor({ scene, inventory, getController, ground, water, road, onOpenChange }) {
    this.scene = scene;
    this.inventory = inventory;
    this.getController = getController;
    this.ground = ground;
    this.water = water;
    this.road = road;
    this.onOpenChange = onOpenChange;
    this.worldRoot = new THREE.Group();
    this.worldRoot.name = 'Stationary item request givers';
    scene.add(this.worldRoot);
    this.positions = new Map();
    this.models = new Map();
    this.openDialogs = new Map();
    this.protection = new Map();
    this.returnFocus = new Map();
    this.prompts = { p1: this.makePrompt('p1'), p2: this.makePrompt('p2') };
    this.shields = { p1: this.makeShield('p1'), p2: this.makeShield('p2') };
    this.panels = { p1: this.makePanel('p1'), p2: this.makePanel('p2') };
    this.resolveAndCreate();
    this.handleKeyDown = (event) => this.onKeyDown(event);
    this.handleKeyUp = (event) => {
      if (!this.isOpen('p1')) return;
      event.stopImmediatePropagation();
    };
    window.addEventListener('keydown', this.handleKeyDown, true);
    window.addEventListener('keyup', this.handleKeyUp, true);
  }

  makePrompt(seat) {
    const element = document.createElement('div');
    element.className = `npc-request-prompt npc-request-${seat}`;
    element.setAttribute('role', 'status');
    element.setAttribute('aria-live', 'polite');
    element.hidden = true;
    document.body.append(element);
    return element;
  }

  makeShield(seat) {
    const element = document.createElement('div');
    element.className = `npc-request-shield npc-request-${seat}`;
    element.hidden = true;
    element.setAttribute('aria-hidden', 'true');
    document.body.append(element);
    return element;
  }

  makePanel(seat) {
    const panel = document.createElement('section');
    panel.className = `npc-request-panel npc-request-${seat}`;
    panel.hidden = true;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-label', `Conversation with request giver, Player ${seat === 'p1' ? '1' : '2'}`);
    const heading = document.createElement('h2');
    heading.id = `npc-request-heading-${seat}`;
    panel.setAttribute('aria-labelledby', heading.id);
    const text = document.createElement('p');
    text.className = 'npc-request-copy';
    text.setAttribute('aria-live', 'polite');
    const status = document.createElement('p');
    status.className = 'npc-request-status';
    status.setAttribute('aria-live', 'polite');
    const actions = document.createElement('div');
    actions.className = 'npc-request-actions';
    const give = document.createElement('button');
    give.type = 'button';
    give.addEventListener('click', () => this.give(seat));
    const close = document.createElement('button');
    close.type = 'button'; close.textContent = 'Close';
    close.addEventListener('click', () => this.close(seat));
    actions.append(give, close);
    const help = document.createElement('p');
    help.className = 'npc-request-help';
    help.textContent = seat === 'p1'
      ? 'Keyboard: Enter give, Esc close. Controller: A give, B close.'
      : 'Controller: A give, B close.';
    panel.append(heading, text, status, actions, help);
    document.body.append(panel);
    panel._heading = heading; panel._copy = text; panel._status = status;
    panel._give = give; panel._close = close;
    return panel;
  }

  resolveAndCreate() {
    const cm = this.getController('p1');
    for (const definition of NPC_REQUESTS) {
      const pickup = this.inventory.meshes.get(`pickup:${definition.anchorPickup}:p1`);
      const anchor = pickup ? { x: pickup.position.x, z: pickup.position.z } : { x: 0, z: 0 };
      const spot = this.resolveSpot(definition, anchor, cm);
      if (!spot) {
        console.warn(`[npc requests] No clear outdoor location found for ${definition.id}`);
        continue;
      }
      this.positions.set(definition.id, spot);
      const model = makeRequester(definition);
      model.position.set(spot.x, spot.y, spot.z);
      model.userData.requesterId = definition.id;
      this.worldRoot.add(model);
      this.models.set(definition.id, model);
    }
  }

  resolveSpot(definition, anchor, cm) {
    const points = [{ x: anchor.x + 7, z: anchor.z + 2 }, { x: anchor.x - 7, z: anchor.z - 2 }];
    for (const radius of [6, 8, 10, 12, 15, 18, 22, 28, 35, 42]) {
      for (let step = 0; step < 32; step++) {
        const angle = step * Math.PI / 16;
        points.push({ x: anchor.x + Math.cos(angle) * radius, z: anchor.z + Math.sin(angle) * radius });
      }
    }
    const otherPositions = [...this.positions.values()];
    for (const point of points) {
      const y = cm?.getGroundHeight(point.x, point.z, 'person') ?? this.ground(point.x, point.z);
      if (!Number.isFinite(y) || this.water(point.x, point.z, y) || this.road(point.x, point.z)) continue;
      if (cm && !cm.clearSpot(point.x, point.z, 0.38, y)) continue;
      if (otherPositions.some((other) => Math.hypot(other.x - point.x, other.z - point.z) < 35)) continue;
      if ([...this.inventory.meshes.values()].some((mesh) => mesh.userData.instanceId && Math.hypot(mesh.position.x - point.x, mesh.position.z - point.z) < 4.5)) continue;
      if (Math.abs(cm?.getGroundHeight(point.x + 0.6, point.z, 'person', y) - cm?.getGroundHeight(point.x - 0.6, point.z, 'person', y)) > 0.4) continue;
      if (Math.abs(cm?.getGroundHeight(point.x, point.z + 0.6, 'person', y) - cm?.getGroundHeight(point.x, point.z - 0.6, 'person', y)) > 0.4) continue;
      return { ...point, y };
    }
    return null;
  }

  isOpen(seat) { return this.openDialogs.has(seat); }

  nearest(seat, cm, allowed = true, position = cm?.entities?.person?.position) {
    const person = cm?.entities?.person;
    if (!allowed || cm?.activeMode !== 'person' || !position || person?.fallen || person?.chute || person?.onBus || person?.sitting || person?.swing || person?.golf || person?.fishing || this.isOpen(seat)) return null;
    let best = INTERACTION_RANGE * INTERACTION_RANGE, found = null;
    for (const definition of NPC_REQUESTS) {
      const spot = this.positions.get(definition.id);
      if (!spot) continue;
      if (Math.abs(spot.y - position.y) > 2.5) continue;
      const d = (spot.x - position.x) ** 2 + (spot.z - position.z) ** 2;
      if (d < best) { best = d; found = { definition, spot, d, type: 'npc' }; }
    }
    return found;
  }

  mapMarkers(seat = 'p1') {
    return NPC_REQUESTS.flatMap((definition) => {
      const spot = this.positions.get(definition.id);
      if (!spot) return [];
      const item = INVENTORY_ITEMS[definition.itemType];
      const completed = Boolean(this.inventory.state.requests?.[seat]?.[definition.id]);
      return [{ id: definition.id, x: spot.x, z: spot.z, name: definition.name, itemName: item.name, completed,
        label: `${definition.name} · ${item.name}${completed ? ' · Done' : ''}` }];
    });
  }

  updateSeat(seat, cm, target = null) {
    const prompt = this.prompts[seat];
    const selected = target?.type === 'npc' ? target : null;
    prompt.hidden = !selected || this.isOpen(seat);
    if (selected && !this.isOpen(seat)) {
      const action = seat === 'p1' && (!document.body.dataset.input || document.body.dataset.input === 'keyboard') ? 'Press F' : 'Interact';
      prompt.textContent = `${action} · Talk to ${selected.definition.name}`;
    }
    this.enforceProtection(seat);
  }

  interact(seat, requesterId) {
    const definition = NPC_REQUESTS.find((entry) => entry.id === requesterId);
    if (!definition || !this.positions.has(requesterId)) return false;
    this.returnFocus.set(seat, document.activeElement);
    this.openDialogs.set(seat, requesterId);
    const cm = this.getController(seat);
    const entity = cm?.getActiveEntity();
    if (entity) this.protection.set(seat, { cm, entity, position: entity.position.clone(), heading: entity.heading });
    this.shields[seat].hidden = false;
    this.panels[seat].hidden = false;
    this.prompts[seat].hidden = true;
    this.renderDialog(seat);
    cm?.resetInput?.();
    this.onOpenChange?.(seat, true);
    return true;
  }

  renderDialog(seat) {
    const requesterId = this.openDialogs.get(seat);
    const definition = NPC_REQUESTS.find((entry) => entry.id === requesterId);
    if (!definition) return;
    const panel = this.panels[seat];
    const item = INVENTORY_ITEMS[definition.itemType];
    const complete = Boolean(this.inventory.state.requests?.[seat]?.[definition.id]);
    const hasItem = this.inventory.hasItemType(seat, definition.itemType);
    panel._heading.textContent = definition.name;
    panel._copy.textContent = complete ? definition.thanks : definition.request;
    panel._status.textContent = complete ? 'Request complete · The item respawned at its original pickup spot.' : hasItem ? `You have a ${item.name}.` : `You need a ${item.name} to help.`;
    panel._give.textContent = `Give ${item.name}`;
    panel._give.hidden = complete;
    panel._give.disabled = complete || !hasItem;
    panel._close.textContent = complete ? 'Done' : 'Close';
    const first = !panel._give.hidden && !panel._give.disabled ? panel._give : panel._close;
    first.focus({ preventScroll: true });
  }

  give(seat) {
    const requesterId = this.openDialogs.get(seat);
    const definition = NPC_REQUESTS.find((entry) => entry.id === requesterId);
    if (!definition) return false;
    if (!this.inventory.giveToNpc(seat, definition.itemType, definition.id)) {
      this.renderDialog(seat);
      return false;
    }
    this.renderDialog(seat);
    return true;
  }

  close(seat) {
    if (!this.openDialogs.has(seat)) return;
    this.openDialogs.delete(seat);
    this.protection.delete(seat);
    this.shields[seat].hidden = true;
    this.panels[seat].hidden = true;
    const cm = this.getController(seat);
    cm?.resetInput?.();
    this.onOpenChange?.(seat, false);
    this.prompts[seat].hidden = true;
    const focus = this.returnFocus.get(seat);
    this.returnFocus.delete(seat);
    if (focus?.isConnected && typeof focus.focus === 'function') focus.focus({ preventScroll: true });
  }

  enforceProtection(seat) {
    const saved = this.protection.get(seat);
    if (!saved || saved.cm !== this.getController(seat)) return;
    saved.entity.position.copy(saved.position);
    saved.entity.heading = saved.heading;
    if (saved.entity.mesh) {
      saved.entity.mesh.position.copy(saved.entity.position);
      saved.entity.mesh.rotation.y = saved.entity.heading;
    }
    for (const key of ['speed', 'vx', 'vz', 'verticalVel', 'vy', 'angularVel']) if (key in saved.entity) saved.entity[key] = 0;
    if (saved.entity.fallen) saved.entity.fallen = null;
  }

  gamepad(seat, action) {
    if (!this.isOpen(seat)) return;
    if (action.close || action.toggle) { this.close(seat); return; }
    if (action.step) {
      const panel = this.panels[seat];
      const buttons = [panel._give, panel._close].filter((button) => !button.hidden && !button.disabled);
      const current = buttons.indexOf(document.activeElement);
      const next = (current + action.step + buttons.length) % buttons.length;
      buttons[next]?.focus({ preventScroll: true });
    }
    if (action.hold) document.activeElement?.click?.();
  }

  onKeyDown(event) {
    if (!this.isOpen('p1')) return;
    if (event.code === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); this.close('p1'); return; }
    if (event.key === 'Tab') {
      event.preventDefault(); event.stopImmediatePropagation();
      const buttons = [...this.panels.p1.querySelectorAll('button:not(:disabled):not([hidden])')];
      const current = buttons.indexOf(document.activeElement);
      const next = (current + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length;
      buttons[next]?.focus({ preventScroll: true });
      return;
    }
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault(); event.stopImmediatePropagation();
      const buttons = [...this.panels.p1.querySelectorAll('button:not(:disabled):not([hidden])')];
      const current = buttons.indexOf(document.activeElement);
      buttons[(current + 1) % buttons.length]?.focus({ preventScroll: true });
      return;
    }
    if (event.code === 'KeyF') { event.preventDefault(); event.stopImmediatePropagation(); return; }
    const target = event.target;
    const isButton = target instanceof HTMLButtonElement;
    if (!isButton) event.preventDefault();
    event.stopImmediatePropagation();
  }

  reset() {
    for (const seat of ['p1', 'p2']) this.close(seat);
  }

  dispose() {
    window.removeEventListener('keydown', this.handleKeyDown, true);
    window.removeEventListener('keyup', this.handleKeyUp, true);
    for (const root of this.models.values()) root.removeFromParent();
    this.worldRoot.removeFromParent();
    for (const element of Object.values(this.prompts)) element.remove();
    for (const element of Object.values(this.shields)) element.remove();
    for (const element of Object.values(this.panels)) element.remove();
  }
}

export { NpcItemRequests, NPC_REQUESTS };
