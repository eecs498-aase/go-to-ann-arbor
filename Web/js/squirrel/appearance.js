import * as THREE from 'three/webgpu';
import { createSquirrelKit, poseSquirrel } from '../animal-models.js';
import { load, save } from '../../lamp-game.js';
import { blend, clamp } from './motion.js';

let models;
const MEALS_KEY = 'squirrelMeals';
export const savedMeals = value => Number.isInteger(value) ? clamp(value, 0, 99) : 0;
export const headFrame = () => ({ position: new THREE.Vector3(), rotation: new THREE.Quaternion(), up: new THREE.Vector3() });
function bellyGeometry(body) {
  const geometry = body.mesh.geometry.clone(), positions = geometry.attributes.position;
  const indices = geometry.attributes.skinIndex.array, weights = geometry.attributes.skinWeight.array;
  const torso = new Set(body.bones.flatMap((bone, i) => ['hips', 'spine', 'chest'].includes(bone.name) ? [i] : []));
  const expanded = positions.array.slice();
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
    let influence = 0;
    for (let slot = 0; slot < 4; slot++) if (torso.has(indices[i * 4 + slot])) influence += weights[i * 4 + slot];
    const belly = influence * clamp((z + 0.15) / 0.05, 0, 1) * clamp((0.11 - z) / 0.07, 0, 1)
      * clamp((y - 0.025) / 0.035, 0, 1) * clamp((0.18 - y) / 0.05, 0, 1);
    expanded[i * 3] = x * (1 + 1.7 * belly);
    expanded[i * 3 + 1] = 0.09 + (y - 0.09) * (1 + 0.65 * belly);
    expanded[i * 3 + 2] = z * (1 + 0.12 * belly);
  }
  const target = new THREE.Float32BufferAttribute(expanded, 3); target.name = 'Snack belly';
  const normals = geometry.clone(); normals.setAttribute('position', target); normals.computeVertexNormals();
  geometry.morphAttributes.position = [target];
  geometry.morphAttributes.normal = [normals.attributes.normal.clone()];
  normals.dispose();
  body.mesh.geometry = geometry; body.mesh.updateMorphTargets();
  body.widthBones = body.bones.filter(b => ['shoulderL', 'shoulderR', 'thighL', 'thighR'].includes(b.name))
    .map(bone => ({ bone, x: bone.position.x }));
}
export function createAppearance(scene) {
  models ??= createSquirrelKit({ farCount: 1 });
  const body = models.make('gray');
  bellyGeometry(body);
  body.mesh.material = body.mesh.material.clone();
  // This wildlife normal map is not valid on the skinned WebGL player.
  body.mesh.material.normalNode = null;
  body.mesh.frustumCulled = false;
  const mesh = new THREE.Group(); mesh.name = 'PlayerSquirrel'; mesh.visible = false;
  mesh.add(body.mesh); scene.add(mesh);
  const meals = savedMeals(load(MEALS_KEY)?.meals);
  return { body, mesh, meals, belly: Math.min(1, meals / 5), bellyTarget: Math.min(1, meals / 5), chewTime: 0 };
}
function applyBelly(s) {
  if (s.body.mesh.morphTargetInfluences) s.body.mesh.morphTargetInfluences[0] = s.belly;
  for (const { bone, x } of s.body.widthBones) bone.position.x = x + Math.sign(x) * s.belly * 0.055;
}
export function feed(s) {
  s.meals = Math.min(99, savedMeals(s.meals) + 1);
  s.bellyTarget = Math.min(1, s.meals / 5); s.chewTime = 1.4;
  save(MEALS_KEY, { meals: s.meals });
  return s.meals;
}
export function clearMeals(s) {
  s.meals = s.belly = s.bellyTarget = s.chewTime = 0;
  applyBelly(s); save(MEALS_KEY, { meals: 0 });
}
export function animatePlayer(s, input, dt, elapsed, attachment = null) {
  s.belly = blend(s.belly, s.bellyTarget, 3, dt);
  s.chewTime = Math.max(0, s.chewTime - dt);
  applyBelly(s);
  const eating = s.chewTime > 0 && s.grounded;
  s.sit = blend(s.sit, eating && Math.abs(s.speed) < 0.3 ? 0.95 : s.idle > 1.2 ? 0.8 : 0, 6, dt);
  const pose = { gait: s.gait * (1 - s.glideBlend), phase: s.phase, sit: s.sit,
    climb: 0, headDown: 0, glide: s.glideBlend, dig: 0,
    flick: 0.18 + Math.abs(input.turn) * 0.3, time: elapsed,
    yaw: s.idle > 1 ? Math.sin(elapsed * 1.6) * 0.3 : 0,
    pitch: eating ? Math.sin(elapsed * 20) * 0.2 : s.jumping ? -0.12 : 0,
    alert: s.idle < 1 ? 0.25 : 0, seed: 21 };
  if (attachment) Object.assign(pose, { gait: attachment.perched ? 0 : attachment.movement,
    sit: attachment.perched ? 0.8 : 0, climb: attachment.perched ? 0 : 1,
    headDown: attachment.down ? 1 : 0, glide: 0, flick: 0.2, yaw: 0, pitch: 0,
    alert: attachment.movement ? 0 : 0.5 });
  const lift = poseSquirrel(s.body.bones, pose);
  s.body.mesh.position.y = attachment ? attachment.perched ? lift : 0 : s.grounded ? lift : 0;
  const pitch = attachment ? attachment.perched ? 0 : -Math.PI / 2
    : s.gliding ? 0.08 : s.jumping ? clamp(-s.verticalVel * 0.045, -0.25, 0.25) : 0;
  const yaw = attachment && !attachment.perched && attachment.down ? Math.PI : 0;
  s.body.mesh.rotation.set(pitch, yaw, s.gliding ? -input.turn * 0.22 : 0, 'XYZ');
}
