import * as THREE from 'three/webgpu';
import { TRIAL_WEAPONS } from './trial-weapons.js';

export const DIAG_SHRINE_SITE = { x: 847.5, z: 297.5 };
const TRIGGER_RANGE = 5;
const TRIAL_RANGE = 44;
const INTERMISSION = 2.7;
const CHOICE_INTERMISSION = 7;
const PICKUP_RANGE = 1.15;

const runner = { role: 'runner', hp: 40, power: 0.68, speed: 7.0, attackInterval: 1.15 };
const thrower = { role: 'thrower', hp: 57, power: 0.9, speed: 3.8, attackInterval: 1.55 };
const student = { role: 'student', hp: 62, power: 0.94, speed: 4.55, attackInterval: 1.38 };
const athlete = { role: 'athlete', hp: 91, power: 1.03, speed: 6.25, attackInterval: 1.25 };
const ninja = { role: 'ninja', hp: 106, power: 1.14, speed: 7.15, attackInterval: 1.25 };

const waves = [
  { name: 'The Scrappers', drops: [[0, 'health']], fighters: [
    { hp: 26, power: 0.48, skill: 0.12, speed: 4.7, attackInterval: 1.75, kickChance: 0.12 },
    { hp: 28, power: 0.55, skill: 0.22, speed: 4.0, attackInterval: 1.65, kickChance: 0.72 },
    { hp: 32, power: 0.52, skill: 0.58, speed: 3.6, attackInterval: 1.85, kickChance: 0.24 },
    { hp: 34, power: 0.61, skill: 0.12, speed: 3.7, attackInterval: 1.75, kickChance: 0.08 },
    { hp: 38, power: 0.50, skill: 0.31, speed: 4.4, attackInterval: 1.50, kickChance: 0.44 }
  ] },
  { name: 'The Counterpunchers', drops: [[0, 'health']], fighters: [
    { hp: 48, power: 0.76, skill: 0.56, speed: 4.7, attackInterval: 1.45, kickChance: 0.22 },
    { hp: 54, power: 0.81, skill: 0.26, speed: 5.4, attackInterval: 1.28, kickChance: 0.34 },
    { hp: 57, power: 0.88, skill: 0.38, speed: 4.3, attackInterval: 1.56, kickChance: 0.77 },
    { hp: 64, power: 0.84, skill: 0.71, speed: 4.0, attackInterval: 1.56, kickChance: 0.15 },
    { hp: 48, power: 0.76, skill: 0.56, speed: 4.7, attackInterval: 1.45, kickChance: 0.22 },
    { hp: 54, power: 0.81, skill: 0.26, speed: 5.4, attackInterval: 1.28, kickChance: 0.34 },
    { hp: 57, power: 0.88, skill: 0.38, speed: 4.3, attackInterval: 1.56, kickChance: 0.77 },
    { hp: 64, power: 0.84, skill: 0.71, speed: 4.0, attackInterval: 1.56, kickChance: 0.15 }
  ] },
  { name: 'The Stone Skirmishers', drops: [[0, 'health']], fighters: [
    thrower, runner, runner, { ...thrower, hp: 64 }, { ...runner, hp: 44 }, thrower, runner, runner, { ...thrower, hp: 64 }
  ] },
  { name: 'The Diag Guardians', drops: [[0, 'health'], [1, 'health']], fighters: [
    student, { hp: 110, power: 1.10, skill: 0.65, speed: 5.4, attackInterval: 1.2, kickChance: 0.70, tackle: true },
    { ...student, hp: 70 }, { hp: 125, power: 1.19, skill: 0.50, speed: 4.9, attackInterval: 1.2, kickChance: 0.30, tackle: true },
    student, { ...student, hp: 70 },
    { hp: 110, power: 1.10, skill: 0.65, speed: 5.4, attackInterval: 1.2, kickChance: 0.70, tackle: true },
    { hp: 125, power: 1.19, skill: 0.50, speed: 4.9, attackInterval: 1.2, kickChance: 0.30, tackle: true }
  ] },
  { name: 'The Colossus and His Crew', drops: [[1, 'health']], fighters: [
    { role: 'giant', hp: 225, power: 1.14, speed: 3.55, attackInterval: 2.1,
      radius: 0.45, knockbackTaken: 0.12 },
    { ...runner, hp: 46 }, { ...thrower, hp: 68 }, { ...runner, hp: 48 }, { ...thrower, hp: 72 },
    { ...runner, hp: 46 }, { ...thrower, hp: 68 }, { ...runner, hp: 48 }, { ...thrower, hp: 72 }
  ] },
  { name: 'The Varsity', drops: [[0, 'health'], [1, 'health']], fighters: [
    athlete, { ...student, hp: 83, power: 1.04 }, { ...athlete, hp: 96, speed: 6.6 },
    { ...student, hp: 88, power: 1.07 }, { ...athlete, hp: 104, power: 1.13 },
    athlete, { ...student, hp: 83, power: 1.04 }, { ...athlete, hp: 96, speed: 6.6 }, { ...student, hp: 88, power: 1.07 }
  ] },
  { name: 'The Eleven Shadows', drops: [[0, 'health'], [5, 'health'], [7, 'health']], fighters: [
    { ...ninja, specialty: 'karambit', hp: 116, speed: 7.9 },
    { ...ninja, specialty: 'shuriken' },
    { ...ninja, specialty: 'sword', hp: 128 },
    { ...ninja, specialty: 'staff', hp: 118 },
    { ...ninja, specialty: 'smoke' },
    { ...ninja, specialty: 'karambit', hp: 120, speed: 8.0 },
    { ...ninja, specialty: 'sword', hp: 132 },
    { ...ninja, specialty: 'shuriken' },
    { ...ninja, specialty: 'staff', hp: 122 },
    { ...ninja, specialty: 'archer' }, { ...ninja, specialty: 'archer' }
  ] }
];

export function buildDiagShrine(scene, at) {
  const root = new THREE.Group();
  root.name = 'DiagShrine';
  root.position.set(at.x, at.y, at.z);
  const stone = new THREE.MeshStandardNodeMaterial({ color: 0x222c37, roughness: 0.86 });
  const trim = new THREE.MeshStandardNodeMaterial({ color: 0xb09152, metalness: 0.6, roughness: 0.38 });
  const gold = new THREE.MeshBasicNodeMaterial({ color: 0xffcd65, toneMapped: false });
  const blue = new THREE.MeshBasicNodeMaterial({ color: 0x71d7ff, toneMapped: false });
  const green = new THREE.MeshBasicNodeMaterial({ color: 0x72eaa8, toneMapped: false });

  function cylinder(top, bottom, height, y, material) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, height, 8), material);
    mesh.position.y = y;
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
  }
  cylinder(0.93, 1.02, 0.17, 0.085, stone);
  cylinder(0.71, 0.83, 0.17, 0.255, stone);
  cylinder(0.47, 0.61, 0.95, 0.815, stone);
  cylinder(0.54, 0.54, 0.055, 1.22, trim);
  cylinder(0.67, 0.48, 0.18, 1.38, stone);
  cylinder(0.62, 0.67, 0.065, 1.502, trim);

  const crown = new THREE.Group();
  crown.position.y = 2.02;
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.31), gold);
  crystal.scale.y = 1.38;
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.49, 0.022, 6, 36), trim);
  halo.rotation.x = Math.PI * 0.29;
  crown.add(crystal, halo);
  root.add(crown);
  const lamps = waves.map((_, i) => {
    const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.085), gold);
    const angle = (i + 0.5) * Math.PI * 2 / waves.length;
    lamp.position.set(Math.sin(angle) * 0.56, 1.6, Math.cos(angle) * 0.56);
    root.add(lamp);
    return lamp;
  });
  scene.add(root);
  root.updateMatrixWorld();
  const collider = { minX: at.x - 0.7, maxX: at.x + 0.7, minZ: at.z - 0.7, maxZ: at.z + 0.7, minY: at.y, maxY: at.y + 1.5 };
  let time = 0;

  return {
    root,
    collider,
    update(dt, active, cleared) {
      time += dt;
      crown.rotation.y += dt * (active ? 1.9 : 0.75);
      crown.position.y = 2.02 + Math.sin(time * 2.2) * 0.10;
      crystal.material = cleared === waves.length ? green : active ? blue : gold;
      for (let i = 0; i < lamps.length; i++) {
        lamps[i].material = i < cleared ? green : active && i === cleared ? blue : gold;
      }
    },
    dispose() {
      root.removeFromParent();
      root.traverse((object) => object.geometry?.dispose());
      for (const material of [stone, trim, gold, blue, green]) material.dispose();
    }
  };
}

export function createShrineTrial({ at, player, combat, findGround, spawnClear, potions, notice }) {
  const spawned = new Set();
  const carriers = new Map();
  const pickups = new Map();
  let fighters = [], index = -1, cleared = 0, rest = 0, weapon = null;

  const distance = () => Math.hypot(player().x - at.x, player().z - at.z);
  const near = () => distance() <= TRIGGER_RANGE && Math.abs(player().y - at.y) < 2.5;

  function clearFighters() {
    for (const npc of spawned) if (npc.placed) combat.removeTrialOpponent(npc);
    spawned.clear();
    fighters = [];
  }

  function clearPickups() {
    for (const pickup of pickups.keys()) pickup.removeFromParent();
    pickups.clear();
  }

  function end(message, keepProgress = false) {
    weapon = null;
    combat.setTrialWeapon(null);
    combat.clearTrialAttacks?.();
    carriers.clear();
    if (keepProgress) {
      fighters = [];
      for (const [pickup, kind] of pickups) {
        if (kind === 'health') continue;
        pickup.removeFromParent();
        pickups.delete(pickup);
      }
    } else {
      clearFighters();
      clearPickups();
    }
    index = -1;
    rest = 0;
    if (!keepProgress) cleared = 0;
    if (message) notice(message, 3.2);
  }

  function spawnWave() {
    const wave = waves[index];
    const points = [];
    const count = wave.fighters.length;
    const p = player();
    for (const radius of [Math.min(10 + index, 13), 15 + index, 7, 17, 20]) {
      for (let i = 0; i < 20 && points.length < count; i++) {
        const angle = index * 0.57 + Math.PI * 2 * ((i * 7 % 20) / 20);
        const x = at.x + Math.cos(angle) * radius, z = at.z + Math.sin(angle) * radius;
        if (Math.hypot(x - p.x, z - p.z) < 4 || points.some((other) => Math.hypot(x - other.x, z - other.z) < 2.6)) continue;
        const y = findGround(x, z);
        if (Math.abs(y - at.y) < 1.2 && spawnClear(x, z, y, wave.fighters[points.length].radius)) points.push({ x, z });
      }
      if (points.length === count) break;
    }
    if (points.length < count) {
      end('The trial needs more room. Try the shrine again.');
      return false;
    }
    fighters = points.map(({ x, z }, i) => {
      const type = wave.fighters[i];
      const npc = combat.addTrialOpponent({ x, z, heading: Math.atan2(p.x - x, p.z - z),
        seed: 381.7 + index * 13.21 + i * 7.14, role: type.role ?? (type.tackle ? 'guardian' : null),
        specialty: type.specialty }, { ...type, hp: Math.round((type.role === 'ninja' ? type.hp : Math.round(type.hp * 1.3)) * 1.5), regen: 0 });
      spawned.add(npc);
      return npc;
    });
    for (const [slot, kind] of wave.drops) carriers.set(fighters[slot], kind);
    notice(`Wave ${index + 1} of ${waves.length} · ${wave.name}`, 2);
    return true;
  }

  function start() {
    if (index >= 0 || !near()) return false;
    clearFighters();
    clearPickups();
    cleared = 0;
    index = 0;
    if (!spawnWave()) return false;
    weapon = 'bat';
    combat.setTrialWeapon(weapon);
    return true;
  }

  function cycleWeapon() {
    if (rest <= 0 || cleared < 3) return false;
    const choices = cleared < 5 ? ['bat', 'staff'] : ['bat', 'staff', 'sword'];
    weapon = choices[(choices.indexOf(weapon) + 1) % choices.length];
    combat.setTrialWeapon(weapon);
    notice(`${TRIAL_WEAPONS[weapon].name} equipped`, 1.2);
    return true;
  }

  function update(dt, { onFoot, knockedOut, canCollect = onFoot }) {
    for (const npc of spawned) if (!npc.placed) spawned.delete(npc);
    if (index < 0 && !pickups.size) return;
    if (knockedOut || !onFoot || distance() > TRIAL_RANGE) {
      if (index >= 0) end(knockedOut ? 'Shrine trial lost' : 'Shrine trial ended when you left the Diag');
      else clearPickups();
      return;
    }
    for (const [npc, kind] of carriers) {
      if (npc.fighter.hp > 0) continue;
      const { x, z } = npc;
      pickups.set(potions.add(kind, x, findGround(x, z), z), kind);
      carriers.delete(npc);
    }
    if (canCollect) {
      const p = player();
      for (const [pickup, kind] of pickups) {
        const { x, y, z } = pickup.position;
        if (Math.hypot(x - p.x, z - p.z) > PICKUP_RANGE || Math.abs(y - p.y) > 1.35) continue;
        if (!combat.useTrialPotion(kind)) continue;
        pickup.removeFromParent();
        pickups.delete(pickup);
        notice('Health restored', 1.6);
      }
    }
    if (index < 0) return;
    if (rest > 0) {
      rest -= dt;
      if (rest <= 0) { rest = 0; index++; spawnWave(); }
    } else if (!fighters.some((npc) => npc.placed && npc.fighter.hp > 0)) {
      cleared = index + 1;
      if (cleared === waves.length) end('Diag Shrine Trial complete', true);
      else {
        combat.clearTrialAttacks?.();
        rest = [3, 5, 6].includes(cleared) ? CHOICE_INTERMISSION : INTERMISSION;
        if (cleared === 3) notice('Staff available · Press U to switch weapons', 4);
        if (cleared === 5) notice('Training Sword available · Press U to switch weapons', 4);
        if (cleared === 6) notice('Choose your weapon for the finale · Press U to switch', 4);
      }
    }
  }

  return { start, cycleWeapon, update, near, reset: () => end(),
    get active() { return index >= 0; },
    get cleared() { return cleared; },
    get weapon() { return weapon; },
    get canChooseWeapon() { return rest > 0 && cleared >= 3; },
    get status() {
      if (index < 0) return '';
      const heading = `Wave ${index + 1} / ${waves.length}`;
      const left = fighters.filter((npc) => npc.placed && npc.fighter.hp > 0).length;
      return rest > 0 ? `${heading} cleared` : `${heading} · ${left} left`;
    } };
}
