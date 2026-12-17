import * as THREE from 'three/webgpu';
import { NPC_REQUESTS } from './npc-request-data.js';

const CAPACITY = 8;
const SAVE_VERSION = 2;

const ITEMS = {
  flyer: { name: 'Campus event flyer', description: 'A folded blue flyer from around campus.', icon: '📄', color: 0x4d83bd },
  produce: { name: 'Red apple', description: 'A bright, easy-to-spot red apple.', icon: '🍎', color: 0xc83d35 },
  brochure: { name: 'Trail brochure', description: 'A small guide to the river paths.', icon: '🗺️', color: 0xd2b879 }
};

// These are intentionally authored world objects, separate from the city's ordinary props. Coordinates follow the
// game's x/z map; y is sampled from the walkable ground when the inventory is created.
const PICKUPS = [
  { id: 'campus-flyer-01', type: 'flyer', x: 830, z: 305 },
  { id: 'diag-apple-test-01', type: 'produce', x: 845, z: 242 },
  { id: 'umma-apple-01', type: 'produce', x: 750, z: 437 },
  { id: 'union-brochure-01', type: 'brochure', x: 648, z: 470 },
  { id: 'market-apple-01', type: 'produce', x: 174, z: -467 },
  { id: 'kerrytown-flyer-01', type: 'flyer', x: 95, z: -545 },
  { id: 'west-park-brochure-01', type: 'brochure', x: -650, z: -390 },
  { id: 'fuller-flyer-01', type: 'flyer', x: 1650, z: -995 },
  { id: 'gallup-brochure-01', type: 'brochure', x: 3912, z: 520 },
  { id: 'gallup-apple-01', type: 'produce', x: 3980, z: 359 }
];

function newPlayer() { return { items: [], held: null }; }
const itemOffset = () => 0.012;
const itemArtTextures = new Map();
let appleShape = null;
let pickupGlowTexture = null;

function appleGeometry() {
  if (appleShape) return appleShape;
  const profile = [
    new THREE.Vector2(0, 0.025), new THREE.Vector2(0.055, 0.012), new THREE.Vector2(0.11, 0.035),
    new THREE.Vector2(0.16, 0.09), new THREE.Vector2(0.195, 0.17), new THREE.Vector2(0.205, 0.245),
    new THREE.Vector2(0.19, 0.31), new THREE.Vector2(0.15, 0.355), new THREE.Vector2(0.10, 0.375),
    new THREE.Vector2(0.055, 0.36), new THREE.Vector2(0.025, 0.345), new THREE.Vector2(0, 0.35)
  ];
  appleShape = new THREE.LatheGeometry(profile, 24);
  const positions = appleShape.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
    const angle = Math.atan2(z, x);
    const topLobes = Math.max(0, 1 - Math.abs(y - 0.36) / 0.07);
    const bottomLobes = Math.max(0, 1 - Math.abs(y - 0.035) / 0.055);
    const lobe = Math.cos(angle * 5);
    const radius = 1 + lobe * 0.075 * (topLobes + bottomLobes);
    positions.setXYZ(i, x * radius, y + lobe * 0.004 * (topLobes - bottomLobes), z * radius);
  }
  positions.needsUpdate = true;
  appleShape.computeVertexNormals();
  return appleShape;
}

function glowTexture() {
  if (pickupGlowTexture) return pickupGlowTexture;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  gradient.addColorStop(0, 'rgba(255, 248, 198, 0.82)');
  gradient.addColorStop(0.18, 'rgba(255, 211, 78, 0.48)');
  gradient.addColorStop(0.55, 'rgba(255, 166, 24, 0.16)');
  gradient.addColorStop(1, 'rgba(255, 166, 24, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  pickupGlowTexture = new THREE.CanvasTexture(canvas);
  pickupGlowTexture.colorSpace = THREE.SRGBColorSpace;
  return pickupGlowTexture;
}

function itemArtTexture(typeId) {
  if (itemArtTextures.has(typeId)) return itemArtTextures.get(typeId);
  const canvas = document.createElement('canvas');
  canvas.width = 320; canvas.height = 420;
  const ctx = canvas.getContext('2d');
  if (typeId === 'flyer') {
    ctx.fillStyle = '#1d5790'; ctx.fillRect(0, 0, 320, 420);
    ctx.fillStyle = '#f2ce57'; ctx.fillRect(18, 18, 284, 70);
    ctx.fillStyle = '#173c63'; ctx.font = '700 36px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('CAMPUS', 160, 65);
    ctx.fillStyle = '#ffffff'; ctx.font = '800 63px system-ui, sans-serif';
    ctx.fillText('EVENT', 160, 183);
    ctx.font = '700 33px system-ui, sans-serif'; ctx.fillText('THIS WEEK', 160, 231);
    ctx.fillStyle = '#f2ce57'; ctx.fillRect(58, 260, 204, 7);
    ctx.fillStyle = '#dce9f5'; ctx.font = '24px system-ui, sans-serif';
    ctx.fillText('MUSIC  ·  FOOD  ·  COMMUNITY', 160, 310);
    ctx.fillStyle = '#f2ce57'; ctx.beginPath(); ctx.arc(160, 365, 21, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#173c63'; ctx.font = '700 24px system-ui, sans-serif'; ctx.fillText('U', 160, 374);
  } else {
    ctx.fillStyle = '#d8c894'; ctx.fillRect(0, 0, 320, 420);
    ctx.strokeStyle = '#526e45'; ctx.lineWidth = 12; ctx.strokeRect(12, 12, 296, 396);
    ctx.fillStyle = '#344b31'; ctx.font = '700 38px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('TRAIL GUIDE', 160, 70);
    ctx.fillStyle = '#a8c49a'; ctx.fillRect(35, 105, 250, 220);
    ctx.strokeStyle = '#e6f0df'; ctx.lineWidth = 18; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(65, 290); ctx.bezierCurveTo(220, 250, 60, 175, 250, 135); ctx.stroke();
    ctx.strokeStyle = '#d17a37'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(65, 290); ctx.bezierCurveTo(220, 250, 60, 175, 250, 135); ctx.stroke();
    ctx.fillStyle = '#344b31'; ctx.font = '24px system-ui, sans-serif'; ctx.fillText('RIVER PATHS', 160, 370);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  itemArtTextures.set(typeId, texture);
  return texture;
}

function itemMesh(typeId, held = false, pickupMarker = false) {
  const item = ITEMS[typeId];
  const group = new THREE.Group();
  group.name = `Inventory ${typeId}${held ? ' held' : ''}`;
  const mat = new THREE.MeshStandardMaterial({ color: item.color, roughness: 0.78 });
  if (typeId === 'produce') {
    const fruitGroup = new THREE.Group();
    fruitGroup.position.x = pickupMarker && !held ? 0.56 : 0;
    const fruit = new THREE.Mesh(appleGeometry(), mat);
    fruit.userData.pickupPhysical = true;
    fruit.castShadow = true;
    fruitGroup.add(fruit);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.09, 6), new THREE.MeshStandardMaterial({ color: 0x493923 }));
    stem.userData.pickupPhysical = true;
    stem.position.set(0, 0.405, 0); stem.rotation.z = -0.12;
    fruitGroup.add(stem);
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.07, 9, 6), new THREE.MeshStandardMaterial({ color: 0x52763a, roughness: 0.82 }));
    leaf.userData.pickupPhysical = true;
    leaf.scale.set(1.5, 0.22, 0.58); leaf.position.set(0.055, 0.435, 0); leaf.rotation.z = -0.35;
    fruitGroup.add(leaf);
    group.add(fruitGroup);
  } else {
    // The old paper mesh was a 42 × 30 cm wafer lying flat on the ground, nearly invisible from the player camera.
    // Show a printed sheet upright at pickup scale; held versions shrink to a plausible hand-sized leaflet.
    const width = held ? 0.24 : 0.72, height = held ? 0.32 : 0.94;
    const paperGroup = new THREE.Group();
    paperGroup.position.set(held ? 0 : 0.56, height * 0.5 + 0.025, 0);
    paperGroup.rotation.x = -0.12;
    const backing = new THREE.Mesh(new THREE.BoxGeometry(width, height, held ? 0.012 : 0.035), mat);
    backing.userData.pickupPhysical = true;
    backing.castShadow = true;
    paperGroup.add(backing);
    const art = itemArtTexture(typeId);
    const faceMat = new THREE.MeshStandardMaterial({ map: art, roughness: 0.85, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 });
    const front = new THREE.Mesh(new THREE.PlaneGeometry(width * 0.94, height * 0.94), faceMat);
    front.userData.pickupPhysical = true;
    front.position.z = held ? 0.007 : 0.018;
    const back = new THREE.Mesh(new THREE.PlaneGeometry(width * 0.94, height * 0.94), faceMat);
    back.userData.pickupPhysical = true;
    back.rotation.y = Math.PI;
    back.position.z = held ? -0.007 : -0.018;
    paperGroup.add(front, back);
    group.add(paperGroup);
  }
  if (pickupMarker) {
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffdf78, transparent: true, opacity: 0.68, depthWrite: false, toneMapped: false }));
    glow.name = `Inventory ${typeId} pickup glow`;
    glow.position.set(0.56, 0.42, 0);
    glow.scale.set(1.2, 1.2, 1);
    glow.renderOrder = 2;
    group.add(glow);
    group.userData.pickupGlow = glow;

    const gold = new THREE.MeshBasicMaterial({ color: 0xffd34e, toneMapped: false });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.018, 6, 32), gold);
    ring.rotation.x = Math.PI / 2; ring.position.set(0.56, 0.035, 0);
    group.add(ring);

    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 112;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(13, 16, 20, 0.94)';
    ctx.strokeStyle = '#ffd34e'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.roundRect(4, 4, 504, 104, 26); ctx.fill(); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '58px system-ui, sans-serif'; ctx.fillStyle = '#ffffff';
    ctx.fillText(ITEMS[typeId].icon, 62, 56);
    ctx.font = '700 34px system-ui, sans-serif'; ctx.fillStyle = '#ffffff';
    ctx.fillText(ITEMS[typeId].name.toUpperCase(), 294, 58, 390);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
    label.name = `Inventory ${typeId} pickup label`;
    label.position.set(0.56, 1.55, 0);
    label.scale.set(2.3, 0.5, 1);
    label.renderOrder = 20;
    group.add(label);
    group.userData.pickupLabel = label;
    // These are gameplay objects: keep the collectible itself visible when it lands behind a small city prop.
    // The player still has to reach the actual world position to collect it.
    group.traverse((part) => {
      if (!part.isMesh && !part.isSprite) return;
      part.frustumCulled = false;
      part.renderOrder = part === label ? 100 : part.userData.pickupPhysical ? 0 : 90;
      const materials = Array.isArray(part.material) ? part.material : part.material ? [part.material] : [];
      if (part.userData.pickupPhysical) return;
      for (const material of materials) {
        material.depthTest = false;
        material.depthWrite = false;
      }
    });
  }
  if (held) group.scale.setScalar(typeId === 'produce' ? 0.55 : 0.85);
  return group;
}

function initialState() {
  const instances = {};
  for (const pickup of PICKUPS) {
    for (const seat of ['p1', 'p2']) {
      const id = `${pickup.id}:${seat}`;
      instances[id] = { type: pickup.type, source: pickup.id, place: 'pickup', seat };
    }
  }
  return { version: SAVE_VERSION, players: { p1: newPlayer(), p2: newPlayer() }, instances,
    requests: { p1: Object.fromEntries(NPC_REQUESTS.map(({ id }) => [id, false])), p2: Object.fromEntries(NPC_REQUESTS.map(({ id }) => [id, false])) } };
}

function normalize(saved) {
  const state = initialState();
  if (!saved || ![1, SAVE_VERSION].includes(saved.version) || !saved.instances || typeof saved.instances !== 'object') return state;
  for (const [id, base] of Object.entries(state.instances)) {
    const incoming = saved.instances[id];
    if (!incoming || incoming.type !== base.type) continue;
    if (incoming.place === 'dropped' && [incoming.x, incoming.y, incoming.z].every(Number.isFinite)) {
      state.instances[id] = { ...base, place: 'dropped', x: incoming.x, y: incoming.y, z: incoming.z, heading: Number.isFinite(incoming.heading) ? incoming.heading : 0 };
    } else if (incoming.place === 'inventory') {
      const owner = incoming.owner === 'p2' ? 'p2' : incoming.owner === 'p1' ? 'p1' : base.seat;
      state.instances[id] = { ...base, place: 'inventory', owner };
    }
  }
  for (const seat of ['p1', 'p2']) {
    const source = saved.players?.[seat];
    if (!source) continue;
    const unique = [];
    for (const id of Array.isArray(source.items) ? source.items : []) {
      if (unique.length >= CAPACITY || !state.instances[id] || state.instances[id].place !== 'inventory' || state.instances[id].owner !== seat || unique.includes(id)) continue;
      unique.push(id);
    }
    state.players[seat].items = unique;
    state.players[seat].held = unique.includes(source.held) ? source.held : null;
  }
  if (saved.version >= 2 && saved.requests && typeof saved.requests === 'object') {
    for (const seat of ['p1', 'p2']) {
      const source = saved.requests[seat];
      if (!source || typeof source !== 'object') continue;
      for (const { id } of NPC_REQUESTS) state.requests[seat][id] = source[id] === true;
    }
  }
  // Any inventory instance not claimed by a valid seat list is returned to its authored source.
  for (const [id, instance] of Object.entries(state.instances)) {
    if (instance.place === 'inventory' && !state.players[instance.owner]?.items.includes(id)) {
      state.instances[id] = { type: instance.type, source: instance.source, seat: instance.seat, place: 'pickup' };
    }
  }
  return state;
}

class InventorySystem {
  constructor({ scene, load, save, ground, water, road, notice, getController, getOtherController, onOpenChange, isOtherModalOpen }) {
    this.scene = scene;
    // The game disables automatic scene matrix updates after startup. Keep inventory objects under one root so the
    // frame loop can refresh every current and future pickup, dropped item and held item together.
    this.worldRoot = new THREE.Group();
    this.worldRoot.name = 'Inventory world items';
    scene.add(this.worldRoot);
    this.save = save;
    this.ground = ground;
    this.water = water;
    this.road = road;
    this.notice = notice;
    this.getController = getController;
    this.getOtherController = getOtherController;
    this.onOpenChange = onOpenChange;
    this.isOtherModalOpen = isOtherModalOpen;
    this.state = normalize(load('inventory'));
    this.meshes = new Map();
    this.handPosition = new THREE.Vector3();
    this.heldMeshes = { p1: itemMesh('flyer', true), p2: itemMesh('flyer', true) };
    this.heldMeshes.p1.visible = this.heldMeshes.p2.visible = false;
    this.worldRoot.add(this.heldMeshes.p1, this.heldMeshes.p2);
    this.openSeats = new Set();
    this.protection = new Map();
    this.selected = {
      p1: Math.max(0, this.state.players.p1.items.indexOf(this.state.players.p1.held)),
      p2: Math.max(0, this.state.players.p2.items.indexOf(this.state.players.p2.held))
    };
    this.prompts = { p1: this.makePrompt('p1'), p2: this.makePrompt('p2') };
    this.shields = { p1: this.makeShield('p1'), p2: this.makeShield('p2') };
    this.panels = { p1: this.makePanel('p1'), p2: this.makePanel('p2') };
    this.buttons = {};
    this.createMeshes();
    this.button('btn-inventory', document.querySelector('#hud-toolbar'), 'Inventory [I / L3]', 'p1');
    const p2Hud = document.querySelector('.p2-hud');
    if (p2Hud) this.installPlayerTwoButton(p2Hud);
    const compact = document.getElementById('compact-bar');
    if (compact) this.button('btn-touch-inventory', compact, 'Inventory', 'p1');
    window.addEventListener('keydown', (event) => {
      const target = event.target;
      const typing = target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.isContentEditable;
      if (event.code === 'KeyI' && !this.isOtherModalOpen?.('p1') && !typing && !event.repeat && !event.metaKey && !event.ctrlKey && !event.altKey) {
        event.preventDefault(); event.stopImmediatePropagation(); this.toggle('p1'); return;
      }
      if (!this.isOpen('p1')) return;
      if (['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(event.key)) {
        event.preventDefault(); event.stopImmediatePropagation();
        const delta = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1;
        this.selectSlot('p1', Math.max(0, Math.min(CAPACITY - 1, this.selected.p1 + delta))); this.renderPanel('p1');
      } else if (event.code === 'Escape') {
        event.preventDefault(); event.stopImmediatePropagation(); this.close('p1');
      } else if (event.code === 'KeyH') {
        event.preventDefault(); event.stopImmediatePropagation(); this.toggleHeld('p1');
      } else if (event.code === 'KeyG') {
        event.preventDefault(); event.stopImmediatePropagation(); this.drop('p1');
      } else if (/^Digit[1-8]$/.test(event.code)) {
        event.preventDefault(); event.stopImmediatePropagation(); this.selectSlot('p1', Number(event.code.slice(5)) - 1); this.renderPanel('p1');
      } else if (event.code === 'KeyF') { event.preventDefault(); event.stopImmediatePropagation(); }
      else if (event.key === 'Tab') {
        event.preventDefault(); event.stopImmediatePropagation();
        const buttons = [...this.panels.p1.querySelectorAll('button:not(:disabled)')];
        const current = buttons.indexOf(document.activeElement);
        const next = (current + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length;
        buttons[next]?.focus({ preventScroll: true });
      } else if (event.key !== 'Enter' && event.key !== ' ') {
        event.preventDefault(); event.stopImmediatePropagation();
      }
    }, true);
    this.persist();
  }

  button(id, root, label, seat) {
    if (!root || document.getElementById(id)) return;
    const b = document.createElement('button');
    b.id = id; b.type = 'button';
    b.className = id === 'btn-touch-inventory' ? 'compact-btn inventory-open-btn' : 'tool-btn inventory-open-btn';
    const caption = document.createElement('span');
    caption.textContent = seat === 'p1' ? 'Inventory' : 'Bag';
    const count = document.createElement('span');
    count.className = 'inventory-count';
    b.append(caption, count);
    (this.buttons[seat] ||= []).push({ button: b, caption, count });
    if (id !== 'btn-touch-inventory') {
      const hint = document.createElement('kbd');
      if (seat === 'p1') hint.dataset.key = 'KeyI';
      hint.dataset.pad = 'LSTICK'; hint.textContent = seat === 'p1' ? 'I' : 'L3';
      b.append(hint);
    }
    b.setAttribute('aria-label', label); b.title = label;
    b.setAttribute('aria-haspopup', 'dialog'); b.setAttribute('aria-expanded', 'false');
    b.addEventListener('click', () => this.toggle(seat));
    root.append(b);
    this.updateButtonCount(seat);
  }

  updateButtonCount(seat) {
    const buttons = this.buttons?.[seat];
    if (!buttons?.length) return;
    const count = this.state.players[seat].items.length;
    for (const parts of buttons) {
      parts.count.textContent = `${count}/${CAPACITY}`;
      parts.button.setAttribute('aria-label', `${seat === 'p1' ? 'Player 1' : 'Player 2'} inventory, ${count} of ${CAPACITY} items`);
    }
  }

  installPlayerTwoButton(root) { this.button('btn-p2-inventory', root, 'Player 2 inventory [L3]', 'p2'); }

  makePrompt(seat) {
    const el = document.createElement('div');
    el.className = `inventory-prompt inventory-${seat}`;
    el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); el.hidden = true;
    document.body.append(el);
    return el;
  }

  makeShield(seat) {
    const el = document.createElement('div');
    el.className = `inventory-shield inventory-${seat}`;
    el.hidden = true; el.setAttribute('aria-hidden', 'true');
    document.body.append(el);
    return el;
  }

  makePanel(seat) {
    const root = document.createElement('section');
    root.className = `inventory-panel inventory-${seat}`;
    root.hidden = true; root.setAttribute('aria-label', `Player ${seat === 'p1' ? '1' : '2'} inventory`);
    root.setAttribute('aria-modal', 'true'); root.setAttribute('role', 'dialog');
    const header = document.createElement('header');
    const title = document.createElement('h2'); title.textContent = `Player ${seat === 'p1' ? '1' : '2'} inventory`;
    const close = document.createElement('button'); close.type = 'button'; close.textContent = 'Close'; close.className = 'inventory-close';
    close.addEventListener('click', () => this.close(seat));
    header.append(title, close);
    const slots = document.createElement('div'); slots.className = 'inventory-slots';
    const detail = document.createElement('div'); detail.className = 'inventory-detail';
    const name = document.createElement('h3'); const desc = document.createElement('p');
    detail.append(name, desc);
    const actions = document.createElement('div'); actions.className = 'inventory-actions';
    const toggle = document.createElement('button'); toggle.type = 'button'; toggle.textContent = 'Hold item';
    const drop = document.createElement('button'); drop.type = 'button'; drop.textContent = 'Drop item';
    toggle.addEventListener('click', () => this.toggleHeld(seat));
    drop.addEventListener('click', () => this.drop(seat));
    actions.append(toggle, drop);
    const help = document.createElement('p'); help.className = 'inventory-help';
    help.textContent = `${seat === 'p1' ? 'Keyboard: arrows select, H hold or stow, G drop, Esc close. ' : ''}Controller: D-pad select, A hold or stow, X drop, B or L3 close.${seat === 'p1' ? ' Touch: tap a slot, then use the buttons.' : ''}`;
    root.append(header, slots, detail, actions, help);
    document.body.append(root);
    root._slots = slots; root._name = name; root._desc = desc; root._toggle = toggle; root._drop = drop;
    return root;
  }

  createMeshes() {
    for (const pickup of PICKUPS) {
      const spot = this.resolvePickupSpot(pickup);
      if (!spot) {
        console.warn(`[inventory] No clear outdoor pickup spot found for ${pickup.id}`);
        continue;
      }
      pickup.x = spot.x; pickup.z = spot.z; pickup.y = spot.y;
      for (const seat of ['p1', 'p2']) {
        const id = `${pickup.id}:${seat}`;
        const mesh = itemMesh(pickup.type, false, true);
        mesh.position.set(pickup.x, pickup.y + itemOffset(pickup.type), pickup.z);
        mesh.rotation.y = (pickup.x * 0.01 + pickup.z * 0.013) % (Math.PI * 2);
        mesh.userData.floatBaseY = mesh.position.y;
        mesh.userData.floatBaseYaw = mesh.rotation.y;
        mesh.userData.floatPhase = Math.abs(Math.sin(pickup.x * 12.9898 + pickup.z * 78.233)) * Math.PI * 2;
        mesh.userData.instanceId = id;
        mesh.userData.pickup = true;
        this.worldRoot.add(mesh); this.meshes.set(`pickup:${id}`, mesh);
      }
    }
    this.syncDroppedMeshes();
  }

  // The map uses the same resolved positions as the pickup meshes, so its markers stay aligned with the objects.
  // Authored pickups belong to one seat; dropped items are shared and visible to both players.
  mapMarkers(seat = 'p1') {
    const markers = [];
    for (const [id, instance] of Object.entries(this.state.instances)) {
      if (instance.place === 'pickup') {
        if (instance.seat !== seat) continue;
        const mesh = this.meshes.get(`pickup:${id}`);
        if (mesh) markers.push({ id, type: instance.type, name: ITEMS[instance.type].name, x: mesh.position.x, z: mesh.position.z, dropped: false });
      } else if (instance.place === 'dropped') {
        markers.push({ id, type: instance.type, name: ITEMS[instance.type].name, x: instance.x, z: instance.z, dropped: true });
      }
    }
    return markers;
  }

  resolvePickupSpot(pickup) {
    const cm = this.getController('p1');
    const candidates = [{ x: pickup.x, z: pickup.z }];
    for (let ring = 1; ring <= 10; ring++) {
      const radius = ring * 0.5;
      for (let step = 0; step < 16; step++) {
        const angle = step * Math.PI / 8;
        candidates.push({ x: pickup.x + Math.cos(angle) * radius, z: pickup.z + Math.sin(angle) * radius });
      }
    }
    // If an authored coordinate is inside a large building, search beyond the immediate doorway before giving up.
    // The former fallback returned the original coordinate when the 5 m search failed, leaving pickups inside walls.
    for (const radius of [7.5, 10, 12.5, 15, 20, 25, 30, 35, 40]) {
      for (let step = 0; step < 32; step++) {
        const angle = step * Math.PI / 16;
        candidates.push({ x: pickup.x + Math.cos(angle) * radius, z: pickup.z + Math.sin(angle) * radius });
      }
    }
    for (const point of candidates) {
      const y = cm?.getGroundHeight(point.x, point.z, 'person') ?? this.ground(point.x, point.z);
      if (!Number.isFinite(y) || this.water(point.x, point.z, y) || this.road(point.x, point.z)) continue;
      if (cm && !cm.clearSpot(point.x, point.z, 0.22, y)) continue;
      if (Math.abs(cm?.getGroundHeight(point.x + 0.6, point.z, 'person', y) - cm?.getGroundHeight(point.x - 0.6, point.z, 'person', y)) > 0.4) continue;
      if (Math.abs(cm?.getGroundHeight(point.x, point.z + 0.6, 'person', y) - cm?.getGroundHeight(point.x, point.z - 0.6, 'person', y)) > 0.4) continue;
      return { ...point, y };
    }
    return null;
  }

  persist() {
    this.save('inventory', this.state);
    for (const seat of ['p1', 'p2']) this.updateButtonCount(seat);
  }
  isOpen(seat = 'p1') { return this.openSeats.has(seat); }
  toggle(seat) { this.isOpen(seat) ? this.close(seat) : this.open(seat); }

  open(seat) {
    if (this.openSeats.has(seat)) return;
    this.openSeats.add(seat);
    this.shields[seat].hidden = false;
    document.getElementById(seat === 'p1' ? 'btn-inventory' : 'btn-p2-inventory')?.setAttribute('aria-expanded', 'true');
    const cm = this.getController(seat);
    const entity = cm?.getActiveEntity();
    if (entity) this.protection.set(seat, { cm, entity, position: entity.position.clone(), heading: entity.heading });
    this.panels[seat].hidden = false;
    this.renderPanel(seat);
    this.panels[seat]._slots.querySelector('button')?.focus({ preventScroll: true });
    this.prompts[seat].hidden = true;
    cm?.resetInput?.();
    this.onOpenChange?.(seat, true);
  }

  close(seat) {
    this.openSeats.delete(seat);
    this.shields[seat].hidden = true;
    document.getElementById(seat === 'p1' ? 'btn-inventory' : 'btn-p2-inventory')?.setAttribute('aria-expanded', 'false');
    this.protection.delete(seat);
    this.panels[seat].hidden = true;
    const cm = this.getController(seat);
    cm?.resetInput?.();
    this.onOpenChange?.(seat, false);
    const opener = document.getElementById(seat === 'p1' ? 'btn-inventory' : 'btn-p2-inventory');
    opener?.focus({ preventScroll: true });
  }

  enforceProtection(seat) {
    const saved = this.protection.get(seat);
    if (!saved || saved.cm !== this.getController(seat)) return;
    const entity = saved.entity;
    entity.position.copy(saved.position); entity.heading = saved.heading;
    if (entity.mesh) { entity.mesh.position.copy(entity.position); entity.mesh.rotation.y = entity.heading; }
    for (const key of ['speed', 'vx', 'vz', 'verticalVel', 'vy', 'angularVel']) if (key in entity) entity[key] = 0;
    if (entity.fallen) entity.fallen = null;
  }

  renderPanel(seat) {
    const panel = this.panels[seat], player = this.state.players[seat];
    const restoreFocus = panel.contains(document.activeElement);
    panel._slots.replaceChildren();
    for (let i = 0; i < CAPACITY; i++) {
      const id = player.items[i], inst = id ? this.state.instances[id] : null;
      const slot = document.createElement('button');
      slot.type = 'button'; slot.className = 'inventory-slot';
      slot.setAttribute('aria-label', inst ? `Slot ${i + 1}: ${ITEMS[inst.type].name}${player.held === id ? ', held' : ''}` : `Slot ${i + 1}: empty`);
      slot.setAttribute('aria-pressed', String(i === this.selected[seat]));
      if (i === this.selected[seat]) slot.classList.add('selected');
      if (inst) {
        const icon = document.createElement('span'); icon.className = 'inventory-icon'; icon.textContent = ITEMS[inst.type].icon;
        const text = document.createElement('span'); text.textContent = ITEMS[inst.type].name;
        slot.append(icon, text);
        if (player.held === id) { const held = document.createElement('b'); held.className = 'inventory-held'; held.textContent = 'Held'; slot.append(held); }
      } else slot.textContent = 'Empty';
      slot.addEventListener('click', () => { this.selectSlot(seat, i); this.renderPanel(seat); });
      panel._slots.append(slot);
    }
    const selectedId = player.items[this.selected[seat]];
    const instance = selectedId && this.state.instances[selectedId];
    const item = instance && ITEMS[instance.type];
    panel._name.textContent = item?.name || 'Empty slot';
    panel._desc.textContent = item?.description || 'Pick up an item while exploring on foot.';
    panel._toggle.disabled = !instance;
    panel._drop.disabled = !instance;
    panel._toggle.textContent = selectedId && player.held === selectedId ? 'Stow item' : 'Hold item';
    if (restoreFocus) panel._slots.querySelectorAll('button')[this.selected[seat]]?.focus({ preventScroll: true });
  }

  selectedId(seat) { return this.state.players[seat].items[this.selected[seat]] || null; }

  nearbyName(seat, cm, allowed = true) {
    const person = cm?.entities?.person;
    if (!allowed || cm?.activeMode !== 'person' || this.isOpen(seat) || person?.fallen || person?.chute || person?.onBus || person?.sitting || person?.swing || person?.golf || person?.fishing) return '';
    const found = this.closest(seat, cm);
    if (!found) return '';
    return `${ITEMS[found.instance.type].name}${this.state.players[seat].items.length >= CAPACITY ? ' · Inventory full' : ''}`;
  }

  selectSlot(seat, index) {
    const player = this.state.players[seat];
    this.selected[seat] = index;
    const next = player.items[index] || null;
    const cm = this.getController(seat), person = cm?.entities?.person;
    const canHold = cm?.activeMode === 'person' && !person?.onBus && !person?.sitting && !person?.swing && !person?.fallen && !person?.chute && !person?.golf && !person?.fishing;
    const held = canHold ? next : null;
    if (player.held !== held) { player.held = held; this.persist(); }
  }

  toggleHeld(seat) {
    const id = this.selectedId(seat), player = this.state.players[seat];
    if (!id) return;
    const cm = this.getController(seat), person = cm?.entities?.person;
    if (player.held !== id && (cm?.activeMode !== 'person' || person?.onBus || person?.sitting || person?.swing || person?.fallen || person?.chute || person?.golf || person?.fishing)) {
      this.notice('You need to be on foot to hold an item'); return;
    }
    player.held = player.held === id ? null : id;
    this.persist(); this.renderPanel(seat); this.notice(player.held ? `${ITEMS[this.state.instances[id].type].name} held` : 'Item stowed');
  }

  drop(seat) {
    const id = this.selectedId(seat), player = this.state.players[seat], instance = id && this.state.instances[id];
    if (!instance) return;
    const cm = this.getController(seat), ent = cm?.getActiveEntity();
    const person = cm?.entities?.person;
    if (!ent || cm.activeMode !== 'person' || person?.onBus || person?.sitting || person?.swing || person?.fallen || person?.chute || person?.golf || person?.fishing) { this.notice('You need to be on foot to drop an item'); return; }
    const yaw = ent.heading || 0, forward = { x: Math.sin(yaw), z: Math.cos(yaw) };
    const origin = { x: ent.position.x + forward.x * 0.85, z: ent.position.z + forward.z * 0.85 };
    const candidates = [];
    for (let ring = 0; ring <= 6; ring++) for (let step = 0; step < (ring ? 16 : 1); step++) {
      const a = step * Math.PI / 8, r = ring * 0.24;
      const x = origin.x + Math.cos(a) * r, z = origin.z + Math.sin(a) * r;
      candidates.push({ x, z, d: r });
    }
    candidates.sort((a, b) => a.d - b.d);
    const spot = candidates.find(({ x, z }) => {
      const y = cm.getGroundHeight(x, z, 'person', ent.position.y);
      if (!Number.isFinite(y) || Math.abs(y - ent.position.y) > 2.5) return false;
      if (this.water(x, z, y) || this.road(x, z)) return false;
      for (const [key, mesh] of this.meshes) {
        const otherId = key.slice(key.indexOf(':') + 1), other = this.state.instances[otherId];
        if (!other || (other.place !== 'pickup' && other.place !== 'dropped') || otherId === id) continue;
        if (Math.hypot(mesh.position.x - x, mesh.position.z - z) < 0.42) return false;
      }
      if (Math.abs(cm.getGroundHeight(x + 0.65, z, 'person', y) - cm.getGroundHeight(x - 0.65, z, 'person', y)) > 0.35) return false;
      if (Math.abs(cm.getGroundHeight(x, z + 0.65, 'person', y) - cm.getGroundHeight(x, z - 0.65, 'person', y)) > 0.35) return false;
      for (const owner of ['p1', 'p2']) {
        const other = this.getController(owner);
        for (const mode of ['person', 'car', 'cyclist', 'helicopter', 'kayak']) {
          const entity = other?.entities?.[mode];
          if (!entity || entity === person || Math.abs(entity.position.y - y) > 2.5) continue;
          if (Math.hypot(entity.position.x - x, entity.position.z - z) < 0.8) return false;
        }
      }
      return cm.clearSpot(x, z, 0.25, y);
    });
    if (!spot) { this.notice('No safe place to drop it'); return; }
    const y = cm.getGroundHeight(spot.x, spot.z, 'person', ent.position.y);
    player.items.splice(player.items.indexOf(id), 1);
    if (player.held === id) player.held = null;
    this.state.instances[id] = { ...instance, place: 'dropped', x: spot.x, y, z: spot.z, heading: yaw };
    this.selected[seat] = Math.min(this.selected[seat], Math.max(0, player.items.length - 1));
    this.syncDroppedMeshes(); this.persist(); this.renderPanel(seat); this.notice(`${ITEMS[instance.type].name} dropped`);
  }

  closest(seat, cm, position = cm?.entities?.person?.position) {
    if (!position) return null;
    let nearest = null, best = 3 * 3;
    for (const [key, mesh] of this.meshes) {
      if (!key.startsWith('pickup:')) continue;
      const id = key.slice(7), inst = this.state.instances[id];
      if (!inst || inst.place !== 'pickup' || inst.seat !== seat || Math.abs(mesh.position.y - position.y) > 2.5) continue;
      const dx = mesh.position.x - position.x, dz = mesh.position.z - position.z, d = dx * dx + dz * dz;
      if (d < best) { best = d; nearest = { id, instance: inst, mesh, d }; }
    }
    for (const [id, inst] of Object.entries(this.state.instances)) {
      if (inst.place !== 'dropped' || Math.abs(inst.y - position.y) > 2.5) continue;
      const dx = inst.x - position.x, dz = inst.z - position.z, d = dx * dx + dz * dz;
      if (d < best) { best = d; nearest = { id, instance: inst, mesh: this.meshes.get(`dropped:${id}`), d }; }
    }
    return nearest;
  }

  tryPickup(seat, cm, allowed = true) {
    if (!allowed || cm?.activeMode !== 'person' || this.isOpen(seat)) return false;
    const found = this.closest(seat, cm);
    if (!found) return false;
    const player = this.state.players[seat];
    if (player.items.length >= CAPACITY) { this.notice('Inventory full'); return true; }
    const current = this.state.instances[found.id];
    if (current.place === 'pickup' && current.seat !== seat) return false;
    player.items.push(found.id);
    current.place = 'inventory'; current.owner = seat;
    delete current.x; delete current.y; delete current.z;
    this.selected[seat] = player.items.length - 1;
    this.syncDroppedMeshes(); this.persist(); this.renderPanel(seat);
    this.notice(`${ITEMS[current.type].name} picked up`);
    return true;
  }

  hasItemType(seat, type) {
    return this.state.players[seat].items.some((id) => this.state.instances[id]?.type === type);
  }

  giveToNpc(seat, type, recipient) {
    const player = this.state.players[seat];
    if (!player || !NPC_REQUESTS.some((request) => request.id === recipient && request.itemType === type) || this.state.requests?.[seat]?.[recipient]) return false;
    const index = player.items.findIndex((id) => this.state.instances[id]?.type === type);
    if (index < 0) return false;
    const [id] = player.items.splice(index, 1);
    const instance = this.state.instances[id];
    // Giving the item completes the request, then respawns that same logical pickup at its authored source.
    // Source and seat identify the original location and which player's pickup copy it is.
    this.state.instances[id] = { type: instance.type, source: instance.source, place: 'pickup', seat: instance.seat };
    if (player.held === id) player.held = null;
    this.state.requests[seat][recipient] = true;
    this.selected[seat] = Math.min(this.selected[seat], Math.max(0, player.items.length - 1));
    this.syncDroppedMeshes();
    this.syncPickupMeshVisibility(seat);
    this.persist();
    this.renderPanel(seat);
    return true;
  }

  updateSeat(seat, cm, dt = 0, allowed = true, showPickupPrompt = true) {
    if (!cm) return;
    if (seat === 'p1') this.animateWorldItems();
    const player = this.state.players[seat];
    if (cm.activeMode !== 'person' && player.held) {
      player.held = null; this.persist();
      if (!this.panels[seat].hidden) this.renderPanel(seat);
    }
    const id = player.held, heldType = id ? this.state.instances[id]?.type : null;
    const heldMesh = this.heldMeshes[seat];
    if (heldType && cm.activeMode === 'person') {
      if (heldMesh.userData.type !== heldType) {
        heldMesh.removeFromParent();
        this.heldMeshes[seat] = itemMesh(heldType, true);
        this.heldMeshes[seat].userData.type = heldType;
        heldMesh.visible = false;
        this.worldRoot.add(this.heldMeshes[seat]);
      }
      const held = this.heldMeshes[seat], p = cm.entities.person, h = p.heading || 0;
      if (p.rig?.handAt) held.position.copy(p.rig.handAt(1, this.handPosition));
      else held.position.set(p.position.x + Math.sin(h) * 0.34 + Math.cos(h) * 0.36, p.position.y + 0.94, p.position.z + Math.cos(h) * 0.34 - Math.sin(h) * 0.36);
      held.rotation.set(0, h, 0);
      held.visible = seat === 'p1';
    } else heldMesh.visible = false;
    const person = cm.entities.person;
    const canPickup = allowed && cm.activeMode === 'person' && !this.isOpen(seat) && !person.fallen && !person.onBus && !person.sitting && !person.swing && !person.chute && !person.golf && !person.fishing;
    const active = cm.getActiveEntity();
    const near = this.isOpen(seat) ? null : this.closest(seat, cm, active?.position);
    const prompt = this.prompts[seat];
    prompt.hidden = !near || !showPickupPrompt || (cm.activeMode === 'person' && !canPickup);
    if (near && cm.activeMode !== 'person') prompt.textContent = `Get on foot to pick up ${ITEMS[near.instance.type].name}`;
    else if (near) {
      const action = seat === 'p1' && (!document.body.dataset.input || document.body.dataset.input === 'keyboard') ? 'Press F' : 'Interact';
      prompt.textContent = `${action} · Pick up ${ITEMS[near.instance.type].name}${player.items.length >= CAPACITY ? ' · Inventory full' : ''}`;
    }
    this.syncPickupMeshVisibility(seat);
    this.enforceProtection(seat);
  }

  syncPickupMeshVisibility(seat) {
    const viewer = this.getController(seat)?.getActiveEntity()?.position;
    const playerTwoPresent = Boolean(this.getController('p2'));
    for (const [key, mesh] of this.meshes) {
      const id = key.slice(key.indexOf(':') + 1), inst = this.state.instances[id];
      if (key.startsWith('pickup:')) {
        // The two seats have separate pickup ownership, but share one visible world object at each source.
        // Prefer P1's copy; if P1 collected it, show P2's remaining copy only when P2 is actually in the world.
        const p1 = inst?.source && this.state.instances[`${inst.source}:p1`];
        const p2 = playerTwoPresent && inst?.source && this.state.instances[`${inst.source}:p2`];
        const visibleSeat = p1?.place === 'pickup' ? 'p1' : p2?.place === 'pickup' ? 'p2' : null;
        mesh.visible = inst?.place === 'pickup' && inst.seat === visibleSeat;
      } else mesh.visible = inst?.place === 'dropped';
      if (mesh.userData.pickupLabel) {
        const closeEnough = !viewer || Math.hypot(mesh.position.x - viewer.x, mesh.position.z - viewer.z) < 45;
        mesh.userData.pickupLabel.visible = mesh.visible && closeEnough;
      }
    }
    // Held objects are visible only in their owner's camera pass and only while walking.
    for (const s of ['p1', 'p2']) this.heldMeshes[s].visible = s === seat && Boolean(this.state.players[s].held && this.getController(s)?.activeMode === 'person');
  }

  setViewSeat(seat) { this.syncPickupMeshVisibility(seat); }

  syncDroppedMeshes() {
    for (const [id, inst] of Object.entries(this.state.instances)) {
      const key = `dropped:${id}`;
      if (inst.place !== 'dropped') {
        const old = this.meshes.get(key);
        if (old) { old.removeFromParent(); this.meshes.delete(key); }
        continue;
      }
      let mesh = this.meshes.get(key);
      if (!mesh) { mesh = itemMesh(inst.type, false, true); mesh.userData.instanceId = id; this.meshes.set(key, mesh); this.worldRoot.add(mesh); }
      mesh.position.set(inst.x, inst.y + itemOffset(inst.type), inst.z); mesh.rotation.y = inst.heading || 0; mesh.visible = true;
      mesh.userData.floatBaseY = mesh.position.y;
      mesh.userData.floatBaseYaw = mesh.rotation.y;
      mesh.userData.floatPhase = Math.abs(Math.sin(inst.x * 12.9898 + inst.z * 78.233)) * Math.PI * 2;
    }
  }

  animateWorldItems() {
    const t = performance.now() * 0.001;
    for (const [key, mesh] of this.meshes) {
      if (!key.startsWith('pickup:') && !key.startsWith('dropped:')) continue;
      const phase = mesh.userData.floatPhase || 0;
      const wave = Math.sin(t * 1.7 + phase);
      mesh.position.y = mesh.userData.floatBaseY + 0.09 + wave * 0.04;
      mesh.rotation.y = mesh.userData.floatBaseYaw + Math.sin(t * 0.55 + phase) * 0.12;
      const glow = mesh.userData.pickupGlow;
      if (glow) {
        const pulse = (Math.sin(t * 2.1 + phase) + 1) * 0.5;
        glow.material.opacity = 0.55 + pulse * 0.27;
      const size = 1.1 + pulse * 0.18;
        glow.scale.set(size, size, 1);
      }
    }
  }

  gamepad(seat, action) {
    if (!this.isOpen(seat)) {
      if (action.toggle) this.toggle(seat);
      return;
    }
    if (action.close || action.toggle) { this.close(seat); return; }
    if (action.step) {
      this.selectSlot(seat, Math.max(0, Math.min(CAPACITY - 1, this.selected[seat] + action.step)));
      this.renderPanel(seat);
    }
    if (action.hold) this.toggleHeld(seat);
    if (action.drop) this.drop(seat);
  }

  reset() {
    this.state = initialState();
    this.selected = { p1: 0, p2: 0 };
    this.syncDroppedMeshes();
    this.persist();
    for (const seat of ['p1', 'p2']) this.renderPanel(seat);
  }

  dispose() {
    for (const mesh of this.meshes.values()) mesh.removeFromParent();
    for (const mesh of Object.values(this.heldMeshes)) mesh.removeFromParent();
    this.worldRoot.removeFromParent();
    for (const prompt of Object.values(this.prompts)) prompt.remove();
    for (const shield of Object.values(this.shields)) shield.remove();
    for (const panel of Object.values(this.panels)) panel.remove();
  }
}

export { InventorySystem, ITEMS as INVENTORY_ITEMS, PICKUPS as INVENTORY_PICKUPS };
