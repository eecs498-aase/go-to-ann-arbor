import * as THREE from 'three/webgpu';
import { groundHeight } from './terrain.js';

const MAX_RANGE = 40;
const STREAM_RADIUS = 0.55;
const STREAM_SAMPLES = 20;
const NEAR_RADIUS = 0.16;
const FAR_RADIUS = 0.045;
const IMPACT_MIST_POOL = 96;
const MAX_DT = 1 / 20;
const RECOIL_ACCELERATION = 0.42;
const clampDt = (dt) => Math.max(0, Math.min(MAX_DT, Number.isFinite(dt) ? dt : 0));

// First terrain crossing along the finite world-space stream. Exported for browser-side geometry checks.
function streamImpact(origin, direction, heightAt = groundHeight) {
  const length = Math.hypot(direction.x, direction.y, direction.z);
  if (!length) return { distance: 0, x: origin.x, y: origin.y, z: origin.z, ground: false };
  const dx = direction.x / length, dy = direction.y / length, dz = direction.z / length;
  let px = origin.x, py = origin.y, pz = origin.z, above = py - heightAt(px, pz);
  for (let i = 1; i <= STREAM_SAMPLES; i++) {
    const distance = MAX_RANGE * i / STREAM_SAMPLES, x = origin.x + dx * distance, y = origin.y + dy * distance, z = origin.z + dz * distance;
    const nextAbove = y - heightAt(x, z);
    if (nextAbove <= 0 && above >= 0) {
      const part = above / Math.max(1e-6, above - nextAbove), hitDistance = MAX_RANGE * ((i - 1 + part) / STREAM_SAMPLES);
      return { distance: hitDistance, x: px + (x - px) * part, y: py + (y - py) * part, z: pz + (z - pz) * part, ground: true };
    }
    px = x; py = y; pz = z; above = nextAbove;
  }
  return { distance: MAX_RANGE, x: origin.x + dx * MAX_RANGE, y: origin.y + dy * MAX_RANGE, z: origin.z + dz * MAX_RANGE, ground: false };
}

function createFiretruckWater(scene, targets = null) {
  for (const old of scene.children.filter((child) => child.name === 'FiretruckWater')) scene.remove(old);
  const group = new THREE.Group(); group.name = 'FiretruckWater'; group.visible = false; scene.add(group);
  const streamMaterial = new THREE.MeshStandardNodeMaterial({ color: 0xccecff, emissive: 0x17313d, roughness: 0.12, transparent: true, opacity: 0.7, depthWrite: false });
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 12, 1, true).translate(0, 0.5, 0), streamMaterial);
  stream.frustumCulled = false; group.add(stream);
  const mistPositions = new Float32Array(IMPACT_MIST_POOL * 3), mistGeometry = new THREE.BufferGeometry();
  mistGeometry.setAttribute('position', new THREE.BufferAttribute(mistPositions, 3));
  const mistMaterial = new THREE.PointsMaterial({ color: 0xe6f6ff, size: 0.34, transparent: true, opacity: 0, depthWrite: false, sizeAttenuation: true });
  const mist = new THREE.Points(mistGeometry, mistMaterial); mist.frustumCulled = false; group.add(mist);
  const axis = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), direction = new THREE.Vector3(), recoil = { x: 0, z: 0, acceleration: 0 };
  let fade = 0, clock = 0;
  function update(dt, nozzlePose, active) {
    dt = clampDt(dt); clock += dt;
    if (!nozzlePose?.origin || !nozzlePose?.direction) active = false;
    fade += ((active ? 1 : 0) - fade) * (1 - Math.exp(-dt * (active ? 16 : 8)));
    if (fade < 0.01 || !nozzlePose) { group.visible = false; recoil.x = recoil.z = recoil.acceleration = 0; return recoil; }
    at.copy(nozzlePose.origin); direction.copy(nozzlePose.direction).normalize();
    const hit = streamImpact(at, direction), radius = NEAR_RADIUS + (FAR_RADIUS - NEAR_RADIUS) * 0.35;
    stream.position.copy(at); stream.quaternion.setFromUnitVectors(axis, direction); stream.scale.set(radius, Math.max(0.02, hit.distance), radius);
    streamMaterial.opacity = 0.28 + fade * 0.48; group.visible = true; mistMaterial.opacity = hit.ground ? fade * 0.6 : 0;
    if (hit.ground) for (let i = 0; i < IMPACT_MIST_POOL; i++) {
      const angle = i * 2.399963229728653 + clock * 4, radius = STREAM_RADIUS * (0.18 + (i % 12) / 12), o = i * 3;
      mistPositions[o] = hit.x + Math.cos(angle) * radius; mistPositions[o + 1] = hit.y + 0.05 + (i % 7) * 0.045; mistPositions[o + 2] = hit.z + Math.sin(angle) * radius;
    }
    mistGeometry.attributes.position.needsUpdate = true;
    void targets; // Stage 3 uses this registry; Stage 2 intentionally has no target effects.
    const horizontal = Math.hypot(direction.x, direction.z); recoil.acceleration = active ? RECOIL_ACCELERATION : 0;
    recoil.x = horizontal ? -direction.x / horizontal * recoil.acceleration : 0; recoil.z = horizontal ? -direction.z / horizontal * recoil.acceleration : 0;
    return recoil;
  }
  function reset() { fade = 0; group.visible = false; recoil.x = recoil.z = recoil.acceleration = 0; }
  function dispose() { reset(); group.removeFromParent(); stream.geometry.dispose(); streamMaterial.dispose(); mistGeometry.dispose(); mistMaterial.dispose(); }
  return { update, reset, dispose, group };
}

export { MAX_RANGE, STREAM_RADIUS, STREAM_SAMPLES, MAX_DT, RECOIL_ACCELERATION, streamImpact, createFiretruckWater };
