import * as THREE from 'three/webgpu';
import { createSquirrelKit, poseSquirrel } from './animal-models.js';
import { load, save } from '../lamp-game.js';

// Metres and seconds: small enough that a sidewalk feels big, quick enough to explore.
const RUN = 3.2, SPRINT = 6.2, RADIUS = 0.14;
const GLIDE_SPEED = 5.4, GLIDE_FAST = 7.2, GLIDE_SINK = 1.4;
let kit;
const MEAL_KEY = 'squirrelMeals';

function addBellyMorph(body) {
  // Change only this player's torso in bind space; keep the shared wildlife model intact.
  const geometry = body.mesh.geometry.clone(), position = geometry.attributes.position;
  const indices = geometry.attributes.skinIndex, weights = geometry.attributes.skinWeight;
  const core = new Set(body.bones.map((b, i) => ['hips', 'spine', 'chest'].includes(b.name) ? i : -1));
  const grown = position.array.slice(), clamp = (v) => Math.max(0, Math.min(1, v));
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    let weight = 0;
    for (let j = 0; j < 4; j++) if (core.has(indices.array[i * 4 + j])) weight += weights.array[i * 4 + j];
    const belly = weight * clamp((z + 0.15) / 0.05) * clamp((0.11 - z) / 0.07)
      * clamp((y - 0.025) / 0.035) * clamp((0.18 - y) / 0.05);
    grown[i * 3] = x * (1 + 1.7 * belly);
    grown[i * 3 + 1] = 0.09 + (y - 0.09) * (1 + 0.65 * belly);
    grown[i * 3 + 2] = z * (1 + 0.12 * belly);
  }
  const full = new THREE.Float32BufferAttribute(grown, 3); full.name = 'Snack belly';
  const normalGeometry = geometry.clone(); normalGeometry.setAttribute('position', full); normalGeometry.computeVertexNormals();
  geometry.morphAttributes.position = [full];
  geometry.morphAttributes.normal = [normalGeometry.attributes.normal.clone()];
  normalGeometry.dispose();
  body.mesh.geometry = geometry; body.mesh.updateMorphTargets();
  body.widthBones = body.bones.filter((b) => ['shoulderL', 'shoulderR', 'thighL', 'thighR'].includes(b.name))
    .map((bone) => ({ bone, x: bone.position.x }));
}

export function feedSquirrel(s) {
  s.meals = Math.min(99, (s.meals || 0) + 1);
  s.bellyTarget = Math.min(1, s.meals / 5);
  s.chewTime = 1.4;
  save(MEAL_KEY, { meals: s.meals });
  return s.meals;
}

export function clearSquirrelMeals(s) {
  s.meals = 0; s.belly = 0; s.bellyTarget = 0; s.chewTime = 0;
  updateBelly(s, 0);
  save(MEAL_KEY, { meals: 0 });
}

function updateBelly(s, dt) {
  s.belly = (s.belly || 0) + ((s.bellyTarget || 0) - (s.belly || 0)) * (1 - Math.exp(-dt * 3));
  s.chewTime = Math.max(0, (s.chewTime || 0) - dt);
  if (s.body.mesh.morphTargetInfluences) s.body.mesh.morphTargetInfluences[0] = s.belly;
  for (const { bone, x } of s.body.widthBones || []) bone.position.x = x + Math.sign(x) * s.belly * 0.055;
}

export function createPlayerSquirrel(scene) {
  kit ??= createSquirrelKit({ farCount: 1 });
  const body = kit.make('gray');
  addBellyMorph(body);
  // The wildlife tangent-space fur normal map renders black on the skinned WebGL
  // player. Keep the textured coat, using the body's own normals for lighting.
  body.mesh.material = body.mesh.material.clone();
  body.mesh.material.normalNode = null;
  // Animation can extend past the wildlife model's small static bounding sphere.
  body.mesh.frustumCulled = false;
  const root = new THREE.Group();
  root.name = 'PlayerSquirrel';
  root.visible = false;
  root.add(body.mesh);
  scene.add(root);
  const savedMeals = load(MEAL_KEY);
  const meals = Number.isInteger(savedMeals?.meals) ? Math.max(0, Math.min(99, savedMeals.meals)) : 0;
  const entity = {
    type: 'squirrel', label: 'Squirrel', mesh: root, body, boxW: RADIUS, boxL: 0.24,
    position: new THREE.Vector3(845, 0, 242), heading: Math.PI,
    speed: 0, verticalVel: 0, grounded: true, jumping: false,
    phase: 0, gait: 0, sit: 0, idle: 0, coyote: 0, jumpBuffer: 0,
    jumpHeld: false, prevX: 845, prevZ: 242, climbing: null, climbCooldown: 0, gliding: false, glideBlend: 0,
    meals, belly: Math.min(1, meals / 5), bellyTarget: Math.min(1, meals / 5), chewTime: 0,
    cameraTargetOffset: new THREE.Vector3(0, 0.18, 0),
    chaseDistance: 1.8, chaseHeight: 0.62
  };
  updateBelly(entity, 0);
  return entity;
}

export function resetSquirrel(s) {
  s.speed = s.verticalVel = s.jumpBuffer = s.coyote = s.idle = 0;
  s.grounded = true;
  s.jumping = s.jumpHeld = false;
  s.climbing = null;
  s.gliding = false; s.glideBlend = 0;
  s.chewTime = 0;
  s.climbCooldown = 0;
  s.body.mesh.rotation.set(0, 0, 0);
}

// Match the flared, tapering bark used by the wildlife squirrels.
const barkRadius = (tree, height) => (tree.trunk || 0.2) * (1 + 0.75 * Math.exp(-height / 0.28))
  * Math.max(0.35, 1 - 0.65 * height / Math.max(2, tree.height || 6)) + 0.04;

function grabTree(cm, s) {
  if (s.climbCooldown > 0 || !(cm.keys.forward > 0.1)) return;
  let best = null, nearest = Infinity;
  for (const collider of [...cm.nearColliders(s.position.x, s.position.z, 2)]) {
    const tree = collider.knock;
    if (tree?.kind !== 'tree' || tree.down || !(tree.height > 1.5)) continue;
    const dx = tree.x - s.position.x, dz = tree.z - s.position.z, gap = Math.hypot(dx, dz);
    if (gap > barkRadius(tree, 0) + RADIUS + 0.28 || gap >= nearest) continue;
    if ((Math.sin(s.heading) * dx + Math.cos(s.heading) * dz) / Math.max(0.001, gap) < 0.4) continue;
    const base = cm.getGroundHeight(tree.x, tree.z, 'squirrel', s.position.y);
    const height = s.position.y - base;
    if (height < -0.25 || height > 1.3) continue;
    nearest = gap;
    best = { kind: 'tree', tree, collider, base, height: Math.max(0.08, height), angle: Math.atan2(-dz, -dx), max: Math.min(6, tree.height * 0.42), down: false };
  }
  if (best) {
    s.climbing = best;
    s.gliding = false;
    s.grounded = s.jumping = false;
    s.speed = s.verticalVel = s.jumpBuffer = s.coyote = s.sit = 0;
  }
}

function grabPerson(cm, s) {
  if (s.climbing || s.climbCooldown > 0 || !(cm.keys.forward > 0.1)) return;
  let best = null, nearest = 0.65;
  const consider = (person) => {
    if (!person || person.placed === false || person.ragdoll || person.rig?.ragdolling || person.seat) return;
    const p = person.position || person;
    const dx = p.x - s.position.x, dz = p.z - s.position.z, gap = Math.hypot(dx, dz);
    if (gap >= nearest || (Math.sin(s.heading) * dx + Math.cos(s.heading) * dz) / Math.max(0.001, gap) < 0.35) return;
    const base = cm.getGroundHeight(p.x, p.z, 'person');
    const height = s.position.y - base, max = 1.65 * (person.rig?.s || 1);
    if (height < -0.25 || height > max + 0.15) return;
    nearest = gap;
    best = { kind: 'person', person, tree: { x: p.x, z: p.z }, base, height: Math.max(0.08, Math.min(max, height)), max, angle: Math.atan2(-dz, -dx), down: false, grip: 0 };
  };
  consider(cm.squirrelStudent?.());
  for (const person of cm.squirrelPeople || []) consider(person);
  if (best) { s.climbing = best; s.gliding = false; s.grounded = s.jumping = false; s.speed = s.verticalVel = s.jumpBuffer = s.coyote = s.sit = 0; }
}

const surfaceRadius = (c) => c.kind === 'person' ? 0.24 : barkRadius(c.tree, c.height);

function placeClimber(s) {
  const c = s.climbing;
  const perched = c.kind === 'person' && c.height >= c.max - 0.04;
  const radius = perched ? 0 : surfaceRadius(c);
  s.position.set(c.tree.x + Math.cos(c.angle) * radius, c.base + c.height + (perched ? 0.12 : 0), c.tree.z + Math.sin(c.angle) * radius);
  if (perched && c.person.rig?.headTransform) {
    c.headPosition ??= new THREE.Vector3(); c.headRotation ??= new THREE.Quaternion(); c.headUp ??= new THREE.Vector3();
    c.person.rig.headTransform(c.headPosition, c.headRotation);
    c.headUp.set(0, 0.235 * c.person.rig.s, 0).applyQuaternion(c.headRotation);
    s.position.copy(c.headPosition).add(c.headUp);
  }
  s.heading = perched ? (c.person.rig?.yaw ?? s.heading) : Math.atan2(c.tree.x - s.position.x, c.tree.z - s.position.z);
  return perched;
}

function followPerson(cm, s) {
  const c = s.climbing, person = c.person, p = person.position || person;
  if (person.placed === false || person.ragdoll || person.rig?.ragdolling || Math.hypot(p.x - c.tree.x, p.z - c.tree.z) > 5) return false;
  c.tree.x = p.x; c.tree.z = p.z;
  c.base = cm.getGroundHeight(p.x, p.z, 'person');
  return true;
}

// Pedestrians move after the player; keep a clinging squirrel attached to their final rendered position.
export function syncSquirrelClimb(cm) {
  const s = cm.entities.squirrel;
  if (cm.activeMode !== 'squirrel' || s.climbing?.kind !== 'person') return;
  if (!followPerson(cm, s)) leaveTree(s, false); else placeClimber(s);
  s.mesh.position.copy(s.position); s.mesh.rotation.y = s.heading;
}

function leaveTree(s, jump, heading = s.heading) {
  const c = s.climbing, radius = surfaceRadius(c) + RADIUS + 0.16;
  if (jump) {
    // Launch along the view, clearing the trunk along that ray instead of turning 180 degrees.
    heading = Number.isFinite(heading) ? heading : s.heading;
    const fx = Math.sin(heading), fz = Math.cos(heading);
    const dx = s.position.x - c.tree.x, dz = s.position.z - c.tree.z;
    const projection = dx * fx + dz * fz;
    const clear = Math.max(0, -projection + Math.sqrt(Math.max(0, projection * projection + radius * radius - dx * dx - dz * dz)));
    s.position.x += fx * clear; s.position.z += fz * clear;
    s.heading = heading;
  } else {
    s.position.x = c.tree.x + Math.cos(c.angle) * radius;
    s.position.z = c.tree.z + Math.sin(c.angle) * radius;
  }
  // Only a deliberate leap from a tree deploys the glide.
  s.gliding = !!jump && c.kind === 'tree';
  s.climbing = null;
  s.climbCooldown = 0.7;
  s.grounded = false; s.jumping = true;
  s.verticalVel = jump ? 3.8 : 0;
  s.speed = s.gliding ? GLIDE_SPEED : jump ? 3.6 : 0;
  s.jumpBuffer = s.coyote = 0;
  s.body.mesh.position.y = 0;
  s.body.mesh.rotation.set(0, 0, 0);
}

function climbTree(cm, s, dt, elapsed, jumpPressed) {
  const c = s.climbing;
  if (jumpPressed || c.tree.down || c.collider?.maxY < -1e5 || (c.kind === 'person' && (!followPerson(cm, s) || (c.grip += dt) > 4))) {
    leaveTree(s, jumpPressed, jumpPressed ? (cm.squirrelJumpHeading?.() ?? s.heading) : s.heading);
    return false;
  }
  const vertical = Number(cm.keys.forward || 0) - Number(cm.keys.backward || 0);
  const steer = Number(cm.keys.left || 0) - Number(cm.keys.right || 0);
  const before = c.height;
  c.height = Math.max(0.08, Math.min(c.max, c.height + vertical * (cm.keys.boost ? 3.8 : 2.6) * dt));
  c.angle += steer * 1.8 * dt;
  if (c.height <= 0.08 && vertical < 0) { leaveTree(s, false); return false; }
  if (vertical) c.down = vertical < 0;
  const radius = surfaceRadius(c);
  const perched = placeClimber(s);
  s.speed = Math.abs(c.height - before) / dt;
  const movement = Math.min(1, (Math.abs(c.height - before) / dt + Math.abs(steer) * radius) / 2.6);
  s.phase = (s.phase + (Math.abs(c.height - before) + Math.abs(steer) * radius * dt) / 0.4) % 1;
  const lift = poseSquirrel(s.body.bones, {
    gait: perched ? 0 : movement, phase: s.phase, sit: perched ? 0.8 : 0, climb: perched ? 0 : 1, headDown: c.down ? 1 : 0,
    dig: 0, flick: 0.2, time: elapsed, yaw: 0, pitch: 0, alert: movement ? 0 : 0.5, seed: 21
  });
  s.body.mesh.position.y = perched ? lift : 0;
  // Belly toward the bark; reversing faces the head down while keeping the paws on it.
  s.body.mesh.rotation.set(perched ? 0 : -Math.PI / 2, !perched && c.down ? Math.PI : 0, 0, 'XYZ');
  return true;
}

export function updatePlayerSquirrel(cm, dt, elapsed) {
  const s = cm.entities.squirrel, keys = cm.keys;
  if (!(dt > 0)) return;
  updateBelly(s, dt);
  // A press can land just before touchdown; holding Space never repeats jumps.
  const jump = !!keys.up;
  const jumpPressed = jump && !s.jumpHeld;
  if (jumpPressed) s.jumpBuffer = 0.12;
  s.jumpHeld = jump;
  s.climbCooldown = Math.max(0, (s.climbCooldown || 0) - dt);
  if (!s.climbing && !jumpPressed) { grabTree(cm, s); grabPerson(cm, s); }
  if (s.climbing && climbTree(cm, s, Math.min(dt, 0.1), elapsed, jumpPressed)) return;
  // Small steps keep quick sprints and landings stable on slower machines.
  const steps = Math.ceil(Math.min(dt, 0.1) / (1 / 120));
  const h = Math.min(dt, 0.1) / steps;
  for (let i = 0; i < steps; i++) {
    const steer = Number(keys.left || 0) - Number(keys.right || 0);
    const throttle = Number(keys.forward || 0) - Number(keys.backward || 0);
    s.heading += steer * (s.gliding ? 2 : s.grounded ? 4.8 : 3.2) * h;
    // A tree leap carries forward even with W released; S trades range for a quick descent.
    const target = s.gliding ? (keys.backward ? 3 : keys.boost ? GLIDE_FAST : GLIDE_SPEED + Number(keys.forward || 0) * 0.6) : throttle * (keys.boost ? SPRINT : RUN);
    const rate = Math.abs(target) > Math.abs(s.speed) ? 22 : 32;
    s.speed += Math.max(-rate * h, Math.min(rate * h, target - s.speed));
    const groundBefore = cm.getGroundHeight(s.position.x, s.position.z, 'squirrel', s.position.y);
    s.coyote = s.grounded ? 0.09 : Math.max(0, s.coyote - h);
    s.jumpBuffer = Math.max(0, s.jumpBuffer - h);
    if (s.jumpBuffer > 0 && s.coyote > 0) {
      s.verticalVel = 4.6;
      s.grounded = false;
      s.jumping = true;
      s.coyote = s.jumpBuffer = 0;
    }
    // Release early for a short hop, hold for the full leap.
    if (!s.gliding && !jump && s.verticalVel > 2.0) s.verticalVel *= Math.exp(-h * 12);
    if (!s.grounded) {
      if (s.gliding) {
        const sink = keys.backward ? 3.2 : keys.boost ? 2 : GLIDE_SINK;
        s.verticalVel = Math.max(-sink, s.verticalVel - 5.5 * h);
      } else s.verticalVel -= 16 * h;
    }
    s.position.y += s.verticalVel * h;
    const x = s.position.x, z = s.position.z;
    s.prevX = x; s.prevZ = z;
    const sin = Math.sin(s.heading), cos = Math.cos(s.heading);
    s.position.x += sin * s.speed * h;
    s.position.z += cos * s.speed * h;
    cm.resolveHorizontalCollision(s.position, RADIUS, null, s);
    const actual = ((s.position.x - x) * sin + (s.position.z - z) * cos) / h;
    if (Math.abs(actual) < Math.abs(s.speed)) s.speed = actual;
    const ground = cm.getGroundHeight(s.position.x, s.position.z, 'squirrel', s.position.y);
    const step = s.grounded && ground >= groundBefore - 0.24 && ground <= groundBefore + 0.24;
    if (step || (s.position.y <= ground && s.verticalVel <= 0)) {
      s.position.y = ground;
      s.verticalVel = 0;
      s.grounded = true;
      s.jumping = false;
      s.gliding = false;
    } else {
      s.grounded = false;
      s.jumping = true;
    }
    s.phase = (s.phase + Math.abs(s.speed) * h / 0.65) % 1;
  }
  s.glideBlend = (s.glideBlend || 0) + ((s.gliding ? 1 : 0) - (s.glideBlend || 0)) * (1 - Math.exp(-dt * 12));
  const moving = Math.abs(s.speed) > 0.1;
  s.idle = moving || !s.grounded ? 0 : s.idle + dt;
  s.gait += ((s.grounded ? Math.min(1, Math.abs(s.speed) / RUN) : 0.8) - s.gait) * (1 - Math.exp(-dt * 18));
  const eating = s.chewTime > 0 && s.grounded;
  const chewing = eating && Math.abs(s.speed) < 0.3;
  s.sit += ((chewing ? 0.95 : s.idle > 1.2 ? 0.8 : 0) - s.sit) * (1 - Math.exp(-dt * 6));
  const lift = poseSquirrel(s.body.bones, {
    gait: s.gait * (1 - s.glideBlend), phase: s.phase, sit: s.sit, climb: 0, headDown: 0, glide: s.glideBlend,
    dig: 0, flick: 0.18 + Math.abs(Number(keys.left || 0) - Number(keys.right || 0)) * 0.3,
    time: elapsed, yaw: s.idle > 1 ? Math.sin(elapsed * 1.6) * 0.3 : 0,
    pitch: eating ? Math.sin(elapsed * 20) * 0.2 : s.jumping ? -0.12 : 0, alert: s.idle < 1 ? 0.25 : 0, seed: 21
  });
  s.body.mesh.position.y = s.grounded ? lift : 0;
  s.body.mesh.rotation.x = s.gliding ? 0.08 : s.jumping ? Math.max(-0.25, Math.min(0.25, -s.verticalVel * 0.045)) : 0;
  s.body.mesh.rotation.z = s.gliding ? (Number(keys.right || 0) - Number(keys.left || 0)) * 0.22 : 0;
}
