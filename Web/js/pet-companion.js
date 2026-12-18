import * as THREE from 'three/webgpu';
import { createPetModel, updatePetPose } from './pet-models.js?v=20261217-ferret';
import { riverDepth, waterLevel } from './terrain.js';

const FOLLOW_SIDE = 1.3;
const FOLLOW_BACK = 0.25;
// When stopped, the pet settles level with the player, with its tail clear of the lower screen edge.
const REST_FORWARD = 0.2;
const CATCH_UP_DISTANCE = 12;
const STEP_HEIGHT = 0.55;
const RADIUS = { dog: 0.53, cat: 0.35, ferret: 0.38 };
const CALL = { dog: 'bark', cat: 'meow', ferret: 'dook' };

function isWet(x, y, z) {
  return riverDepth(x, z) > 0.08 && (waterLevel(x, z) ?? -Infinity) > y + 0.08;
}

export class PetCompanion {
  constructor(controllers, onCall) {
    this.controllers = controllers;
    this.onCall = onCall;
    this.pet = null;
    this.side = 1;
  }

  equip(species) {
    if ((this.pet?.species ?? null) === species) return;
    this.pet?.root.removeFromParent();
    this.pet = species ? createPetModel(species) : null;
    if (!this.pet) return;
    this.callIn = 12 + Math.random() * 16;
    this.pet.root.name = 'PlayerPet';
    this.pet.groundScale = this.pet.root.scale.x;
    this.pet.root.traverse((part) => { if (part.isMesh) part.castShadow = true; });
  }

  update(dt, elapsed) {
    const pet = this.pet;
    if (!pet) return null;
    const { activeMode, entities } = this.controllers;
    const { car, person } = entities;
    if (activeMode === 'car' && car.frontSeats) {
      this.ride(car, elapsed);
      this.updateCall(dt);
      return 'passenger';
    }
    const at = person.position;
    if (activeMode !== 'person' || person.swimming || person.onBus || person.chute || isWet(at.x, at.y, at.z)) {
      pet.root.removeFromParent();
      return 'waiting';
    }
    this.follow(person, dt, elapsed);
    if (!pet.root.parent) return 'blocked';
    // The city leaves scene-wide matrix updates off. A walking pet is a separate scene root.
    pet.root.updateMatrixWorld();
    this.updateCall(dt);
    return 'following';
  }

  updateCall(dt) {
    if (!this.onCall || document.hidden) return;
    this.callIn -= dt;
    if (this.callIn > 0) return;
    this.callIn = 35 + Math.random() * 40;
    const pet = this.pet;
    const position = new THREE.Vector3();
    this.onCall(CALL[pet.species], () =>
      this.pet === pet && pet.root.parent ? pet.head.getWorldPosition(position) : null);
  }

  ride(car, elapsed) {
    const pet = this.pet, { root } = pet;
    if (root.parent !== car.chassisPivot) {
      root.removeFromParent();
      root.position.set(0, 0, 0);
      root.rotation.set(0, 0, 0);
      root.scale.setScalar(pet.groundScale);
      updatePetPose(pet, 'seated', 0);
      const bounds = new THREE.Box3().setFromObject(root, true);
      const { x, z, floor, roof } = car.frontSeats;
      const fit = Math.min(1, (roof - floor - 0.05) / (bounds.max.y - bounds.min.y));
      root.scale.multiplyScalar(fit);
      root.position.set(-x, floor - bounds.min.y * fit, z);
      car.chassisPivot.add(root);
    }
    updatePetPose(pet, 'seated', elapsed);
  }

  dryGround(x, z, radius) {
    const cm = this.controllers;
    const y = cm.personFloor(x, z);
    if (isWet(x, y, z)) return null;
    if (!cm.clearSpot(x, z, radius, y)) return null;
    // The driver's own car is not in the static collider index after they step out.
    const car = cm.entities.car;
    const dx = x - car.position.x, dz = z - car.position.z;
    if (Math.abs(y - car.position.y) < 1.5 &&
        Math.abs(dx * Math.cos(car.heading) - dz * Math.sin(car.heading)) < (car.boxW ?? 0.85) + radius &&
        Math.abs(dx * Math.sin(car.heading) + dz * Math.cos(car.heading)) < (car.boxL ?? 2.2) + radius) return null;
    return y;
  }

  follow(person, dt, elapsed) {
    const pet = this.pet, { root } = pet;
    const { scene } = this.controllers;
    const { position, heading, speed } = person;
    const radius = RADIUS[pet.species];
    const sideDistance = pet.species === 'ferret' ? 0.9 : FOLLOW_SIDE;
    const sin = Math.sin(heading), cos = Math.cos(heading);
    const back = Math.abs(speed) < 0.3 ? -REST_FORWARD : Math.sign(speed) * FOLLOW_BACK;
    const ground = this.controllers.personFloor(position.x, position.z);
    const arrive = root.parent !== scene || this.teleports !== person.teleports ||
      root.position.distanceToSquared(position) > CATCH_UP_DISTANCE ** 2;
    this.teleports = person.teleports;
    if (arrive) root.removeFromParent();

    for (const side of [this.side, -this.side]) {
      const x = position.x + cos * sideDistance * side - sin * back;
      const z = position.z - sin * sideDistance * side - cos * back;
      const y = this.dryGround(x, z, radius);
      if (y === null || Math.abs(y - ground) > STEP_HEIGHT) continue;

      if (arrive) {
        root.position.set(x, y, z);
        root.rotation.y = heading;
        root.scale.setScalar(pet.groundScale);
        scene.add(root);
        this.side = side;
        break;
      }

      const dx = x - root.position.x, dz = z - root.position.z;
      const distance = Math.hypot(dx, dz);
      if (distance < 0.12) break;
      const step = Math.min(distance, dt * Math.min(10.5, Math.abs(speed) + Math.max(1.8, distance * 3)));
      if (step <= 0) break;
      const nextX = root.position.x + dx / distance * step;
      const nextZ = root.position.z + dz / distance * step;
      const nextY = this.dryGround(nextX, nextZ, radius);
      if (nextY === null || Math.abs(nextY - root.position.y) > STEP_HEIGHT) continue;
      root.position.set(nextX, nextY, nextZ);
      const turn = Math.atan2(dx, dz) - root.rotation.y;
      root.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 12);
      this.side = side;
      updatePetPose(pet, step / dt > 0.15 ? 'trotting' : 'idle', elapsed);
      return;
    }
    updatePetPose(pet, 'idle', elapsed);
  }
}
