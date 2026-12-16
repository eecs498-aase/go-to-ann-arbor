import * as THREE from 'three/webgpu';
import { controls, frameTime, resetMotion, beginFrame, stepMotion, TUNING } from './squirrel/motion.js';
import { tryAttachment, stepAttachment, syncAttachment } from './squirrel/climbing.js';
import { createAppearance, animatePlayer, headFrame, feed, clearMeals } from './squirrel/appearance.js';

// Stable entry points for the game's controller manager, missions, and reset flow.
export function createPlayerSquirrel(scene) {
  const s = { type: 'squirrel', label: 'Squirrel', ...createAppearance(scene),
    boxW: TUNING.radius, boxL: 0.24, position: new THREE.Vector3(845, 0, 242), heading: Math.PI,
    prevX: 845, prevZ: 242, cameraTargetOffset: new THREE.Vector3(0, 0.18, 0),
    chaseDistance: 1.8, chaseHeight: 0.62 };
  resetMotion(s);
  animatePlayer(s, controls(), 0, 0);
  return s;
}
export function resetSquirrel(s) {
  resetMotion(s); s.chewTime = 0;
  s.body.mesh.position.y = 0; s.body.mesh.rotation.set(0, 0, 0);
}
export function updatePlayerSquirrel(cm, dt, elapsed) {
  dt = frameTime(dt);
  if (!dt) return;
  const s = cm.entities.squirrel, input = controls(cm.keys);
  const pressed = beginFrame(s, input, dt);
  if (!s.climbing && !pressed) tryAttachment(s, input, cm);
  const pose = stepAttachment(s, input, cm, dt, pressed, headFrame);
  if (!pose) stepMotion(s, input, cm, dt);
  animatePlayer(s, input, dt, elapsed, pose);
}
export function syncSquirrelClimb(cm) {
  const s = cm.entities.squirrel;
  if (cm.activeMode !== 'squirrel' || s.climbing?.kind !== 'person') return;
  syncAttachment(s, cm, headFrame);
  s.mesh.position.copy(s.position); s.mesh.rotation.y = s.heading;
}
export { feed as feedSquirrel, clearMeals as clearSquirrelMeals };
