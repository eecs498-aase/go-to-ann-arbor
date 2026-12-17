import * as THREE from 'three/webgpu';
import { groundHeight, waterLevel } from './terrain.js';
import { LIFT } from './ground-lifts.js';
import { createDogToy } from './dog-toys.js';

const ROAM_RADIUS = 5;
const ROAM_SPEED = 1.05;
const PET_DISTANCE = 2;
const PET_DURATION = 2;
const FOLLOW_BACK = 1;
const FOLLOW_SIDE = 0.6;
const LEASH_SEGMENTS = 5;
const FETCH_DISTANCE = 2;

function isDryGround(x, z) {
  const water = waterLevel(x, z);
  return water == null || groundHeight(x, z) >= water - 0.12;
}

function nearestDryGround(x, z, maxDistance = 24) {
  if (isDryGround(x, z)) return { x, z };
  for (let radius = 1; radius <= maxDistance; radius += 1) {
    const count = Math.max(12, Math.ceil(radius * 2 * Math.PI / 2));
    for (let i = 0; i < count; i++) {
      const angle = i * Math.PI * 2 / count;
      const px = x + Math.cos(angle) * radius;
      const pz = z + Math.sin(angle) * radius;
      if (isDryGround(px, pz)) return { x: px, z: pz };
    }
  }
  return null;
}

// A stocky, naturally eared pit bull with a short brindle coat and a broad, defined head.
export function buildDog(group) {
  group.name = 'Dog';

  const dog = new THREE.Group();
  dog.name = 'Brindle pit bull';
  dog.scale.setScalar(0.45);
  group.add(dog);

  function makeBrindleTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#805344';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Soft, irregular dark bands give the short coat a restrained brindle pattern.
    for (let i = 0; i < 155; i++) {
      const x = Math.random() * canvas.width;
      const y = Math.random() * canvas.height;
      const length = 24 + Math.random() * 90;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(x - 12 + Math.random() * 24, y + length * 0.3,
        x - 12 + Math.random() * 24, y + length * 0.7, x - 8 + Math.random() * 16, y + length);
      ctx.strokeStyle = `rgba(34, 25, 23, ${0.18 + Math.random() * 0.24})`;
      ctx.lineWidth = 1.5 + Math.random() * 4;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
    // Fine flecks break up the smooth color without reading as a painted or spotted coat.
    for (let i = 0; i < 1700; i++) {
      ctx.fillStyle = Math.random() < 0.58 ? 'rgba(224, 181, 144, 0.09)' : 'rgba(30, 22, 20, 0.08)';
      ctx.fillRect(Math.random() * canvas.width, Math.random() * canvas.height, 1, 1 + Math.random() * 3);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(1.4, 1);
    texture.anisotropy = 4;
    return texture;
  }

  const coat = new THREE.MeshStandardMaterial({ map: makeBrindleTexture(), roughness: 0.91 });
  const warmCoat = new THREE.MeshStandardMaterial({ color: 0x714535, roughness: 0.92 });
  const white = new THREE.MeshStandardMaterial({ color: 0xe8dfd2, roughness: 0.9 });
  const earInner = new THREE.MeshStandardMaterial({ color: 0x7c4740, roughness: 0.92 });
  const noseMat = new THREE.MeshStandardMaterial({ color: 0x171719, roughness: 0.48 });
  const mouthMat = new THREE.MeshStandardMaterial({ color: 0x271d1a, roughness: 0.8 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x9a6334, roughness: 0.35 });
  const pupilMat = new THREE.MeshStandardMaterial({ color: 0x11100f, roughness: 0.2 });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xfff3de });
  const collarMat = new THREE.MeshStandardMaterial({ color: 0x292d30, roughness: 0.72 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc69a4c, roughness: 0.42, metalness: 0.55 });
  const sphere = new THREE.SphereGeometry(1, 32, 24);
  const legs = [];

  function ellipsoid(name, material, at, size, rotation = null) {
    const mesh = new THREE.Mesh(sphere, material);
    mesh.name = name;
    mesh.position.set(...at);
    mesh.scale.set(...size);
    if (rotation) mesh.rotation.set(...rotation);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    dog.add(mesh);
    return mesh;
  }

  function capsule(name, material, at, radius, length, rotation = null) {
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, length, 6, 12), material);
    mesh.name = name;
    mesh.position.set(...at);
    if (rotation) mesh.rotation.set(...rotation);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    dog.add(mesh);
    return mesh;
  }

  // Deep rib cage, tucked waist, and broad shoulders form the breed's heavy, athletic silhouette.
  ellipsoid('rib cage', coat, [0, 0.69, -0.015], [0.34, 0.36, 0.66]);
  ellipsoid('back and loin', coat, [0, 0.79, -0.22], [0.32, 0.28, 0.43]);
  ellipsoid('broad chest', coat, [0, 0.68, 0.39], [0.43, 0.42, 0.38]);
  ellipsoid('chest blaze', white, [0, 0.59, 0.62], [0.225, 0.32, 0.085], [-0.12, 0, 0]);
  ellipsoid('throat', warmCoat, [0, 0.91, 0.43], [0.31, 0.31, 0.32]);

  // Muscular legs are planted wide, with compact paws and small, dark nails. Each leg swings
  // from the hip like the legs in the pedestrian rigs, rather than pivoting at its own centre.
  for (const side of [-1, 1]) {
    for (const front of [true, false]) {
      const hip = new THREE.Group();
      hip.name = `${front ? 'front' : 'rear'} leg ${side}`;
      hip.position.set(side * (front ? 0.285 : 0.245), front ? 0.63 : 0.59, front ? 0.39 : -0.39);
      dog.add(hip);
      const leg = capsule('leg', coat, [0, -0.21, 0], front ? 0.125 : 0.14, front ? 0.27 : 0.25,
        [front ? 0.04 : 0.05, 0, side * (front ? -0.06 : 0.08)]);
      hip.add(leg);
      const paw = ellipsoid('paw', warmCoat, [0, -0.52, 0.07], front ? [0.135, 0.075, 0.18] : [0.13, 0.075, 0.17]);
      hip.add(paw);
      for (let toe = -1; toe <= 1; toe++) {
        const nail = ellipsoid('nail', noseMat, [toe * 0.055, -(front ? 0.63 : 0.59) + 0.043, 0.205], [0.018, 0.012, 0.035]);
        hip.add(nail);
      }
      legs.push({ mesh: hip, phase: front === (side < 0) ? 0 : Math.PI });
    }
  }

  // A broad skull, pronounced cheeks and short muzzle replace the long retriever face.
  ellipsoid('skull', coat, [0, 1.055, 0.59], [0.355, 0.315, 0.345]);
  ellipsoid('brow', warmCoat, [0, 1.17, 0.75], [0.325, 0.155, 0.23]);
  for (const side of [-1, 1]) {
    ellipsoid(`cheek ${side}`, coat, [side * 0.22, 0.965, 0.75], [0.17, 0.18, 0.19]);
    // Natural rose ears: short, folded close to the head rather than long or cropped.
    ellipsoid(`ear ${side}`, warmCoat, [side * 0.285, 1.245, 0.43], [0.125, 0.16, 0.095], [0.22, 0, side * 0.32]);
    ellipsoid(`ear fold ${side}`, earInner, [side * 0.305, 1.245, 0.488], [0.067, 0.085, 0.027], [0.18, 0, side * 0.28]);
    ellipsoid(`eye ${side}`, eyeMat, [side * 0.255, 1.12, 0.865], [0.067, 0.057, 0.043]);
    ellipsoid(`pupil ${side}`, pupilMat, [side * 0.256, 1.119, 0.902], [0.031, 0.04, 0.018]);
    ellipsoid(`eye glint ${side}`, glintMat, [side * 0.263 - 0.012, 1.137, 0.917], [0.012, 0.012, 0.008]);
  }
  ellipsoid('white muzzle blaze', white, [0, 1.015, 0.91], [0.105, 0.135, 0.09]);
  ellipsoid('muzzle', warmCoat, [0, 0.97, 0.975], [0.245, 0.15, 0.235]);
  ellipsoid('lower jaw', warmCoat, [0, 0.85, 0.925], [0.19, 0.09, 0.175]);
  ellipsoid('nose', noseMat, [0, 1.035, 1.16], [0.135, 0.087, 0.075]);
  for (const side of [-1, 1]) {
    ellipsoid(`nostril ${side}`, mouthMat, [side * 0.066, 1.04, 1.224], [0.024, 0.019, 0.012]);
    const lip = new THREE.Mesh(new THREE.TubeGeometry(
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(0, 0.88, 1.075),
        new THREE.Vector3(side * 0.13, 0.855, 1.11),
        new THREE.Vector3(side * 0.19, 0.91, 1.075)),
      12, 0.009, 5, false), mouthMat);
    lip.name = `mouth line ${side}`;
    dog.add(lip);
  }

  // A short, tapered tail and understated collar with a small brass tag.
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.76, -0.55), new THREE.Vector3(0, 0.69, -0.75),
    new THREE.Vector3(0, 0.53, -0.92), new THREE.Vector3(0, 0.34, -0.98)
  ]);
  const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 16, 0.055, 8, false), coat);
  tail.name = 'tail';
  tail.castShadow = true;
  dog.add(tail);
  const tailBase = tail.rotation.z;
  const heartShape = new THREE.Shape();
  heartShape.moveTo(0, -0.35);
  heartShape.bezierCurveTo(-0.1, -0.22, -0.45, 0.03, -0.38, 0.24);
  heartShape.bezierCurveTo(-0.3, 0.48, -0.05, 0.42, 0, 0.26);
  heartShape.bezierCurveTo(0.05, 0.42, 0.3, 0.48, 0.38, 0.24);
  heartShape.bezierCurveTo(0.45, 0.03, 0.1, -0.22, 0, -0.35);
  const heartGeometry = new THREE.ShapeGeometry(heartShape);
  const heartMaterial = new THREE.MeshBasicMaterial({
    color: 0xff6fae, side: THREE.DoubleSide, depthWrite: false
  });
  const petHearts = [];
  for (let i = 0; i < 3; i++) {
    const heart = new THREE.Mesh(heartGeometry, heartMaterial);
    heart.name = `petting heart ${i + 1}`;
    heart.position.set((i - 1) * 0.36, i === 1 ? 2.02 : 1.91, 0.12);
    heart.scale.setScalar(i === 1 ? 0.72 : 0.62);
    heart.visible = false;
    dog.add(heart);
    petHearts.push(heart);
  }
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.295, 0.026, 10, 32), collarMat);
  collar.name = 'collar';
  collar.position.set(0, 0.91, 0.35);
  dog.add(collar);
  ellipsoid('collar buckle', brassMat, [0, 0.66, 0.626], [0.07, 0.045, 0.025]);
  ellipsoid('brass name tag', brassMat, [0, 0.54, 0.664], [0.052, 0.068, 0.018]);
  const leashPositions = new Float32Array(LEASH_SEGMENTS * 2 * 3);
  const leashGeometry = new THREE.BufferGeometry();
  const leashAttribute = new THREE.BufferAttribute(leashPositions, 3).setUsage(THREE.DynamicDrawUsage);
  leashGeometry.setAttribute('position', leashAttribute);
  leashGeometry.setDrawRange(0, 0);
  const leash = new THREE.LineSegments(leashGeometry, new THREE.LineBasicNodeMaterial({ color: 0x2a1a14 }));
  leash.name = 'DogLeash';
  leash.frustumCulled = false;
  leash.visible = false;
  group.add(leash);

  let walkPhase = 0;
  let walkBlend = 0;
  let tailPhase = 0;
  let roamCenter = { x: 0, z: 0 };
  let roamTarget = null;
  let pauseFor = 0;
  let petFor = 0;
  let petHeartsFor = 0;
  let petHeading = null;
  let leashed = false;
  let lastFollowPosition = null;
  let fetch = null;
  const collarWorld = new THREE.Vector3();
  const leashStart = new THREE.Vector3();
  const leashEnd = new THREE.Vector3();
  const collarLocal = new THREE.Vector3(0, 0.91, 0.35);
  const collisionBody = { type: 'person', heading: 0, speed: 0 };

  function updateLeash(hand) {
    if (!leashed || !hand) {
      leash.visible = false;
      leashGeometry.setDrawRange(0, 0);
      return;
    }
    // The player rig's hand and the dog's collar are both sampled in world space, then stored relative to this
    // city part so the line follows its parent matrix without inheriting the dog's own rotation.
    group.updateMatrixWorld(true);
    dog.updateMatrixWorld(true);
    leashStart.copy(hand);
    collarWorld.copy(collarLocal);
    dog.localToWorld(collarWorld);
    group.worldToLocal(leashStart);
    group.worldToLocal(leashEnd.copy(collarWorld));
    const span = leashStart.distanceTo(leashEnd);
    const sag = Math.min(0.32, span * 0.09);
    for (let i = 0; i < LEASH_SEGMENTS; i++) {
      const t0 = i / LEASH_SEGMENTS, t1 = (i + 1) / LEASH_SEGMENTS;
      const x0 = leashStart.x + (leashEnd.x - leashStart.x) * t0;
      const y0 = leashStart.y + (leashEnd.y - leashStart.y) * t0 - Math.sin(Math.PI * t0) * sag;
      const z0 = leashStart.z + (leashEnd.z - leashStart.z) * t0;
      const x1 = leashStart.x + (leashEnd.x - leashStart.x) * t1;
      const y1 = leashStart.y + (leashEnd.y - leashStart.y) * t1 - Math.sin(Math.PI * t1) * sag;
      const z1 = leashStart.z + (leashEnd.z - leashStart.z) * t1;
      const j = i * 6;
      leashPositions[j] = x0; leashPositions[j + 1] = y0; leashPositions[j + 2] = z0;
      leashPositions[j + 3] = x1; leashPositions[j + 4] = y1; leashPositions[j + 5] = z1;
    }
    leashGeometry.setDrawRange(0, LEASH_SEGMENTS * 2);
    leashAttribute.clearUpdateRanges();
    leashAttribute.addUpdateRange(0, leashPositions.length);
    leashAttribute.needsUpdate = true;
    leash.updateMatrix();
    leash.updateMatrixWorld(true);
    leash.visible = true;
  }

  function chooseRoamTarget() {
    roamTarget = null;
    // Pick a nearby point inside the dog's small home area. Reject wet ground here so it never
    // tries to take a shortcut across the river.
    for (let attempt = 0; attempt < 16; attempt++) {
      const angle = Math.random() * Math.PI * 2;
      const distance = 1.1 + Math.random() * (ROAM_RADIUS - 1.1);
      const x = roamCenter.x + Math.cos(angle) * distance;
      const z = roamCenter.z + Math.sin(angle) * distance;
      if (isDryGround(x, z)) {
        roamTarget = { x, z };
        return;
      }
    }
    pauseFor = 0.5;
  }

  function clearFetch(restore = true) {
    if (!fetch) return;
    const wasLeashed = fetch.wasLeashed;
    fetch.toy?.traverse((part) => part.geometry?.dispose?.());
    fetch.toy?.removeFromParent();
    fetch = null;
    if (restore) {
      leashed = wasLeashed;
      lastFollowPosition = null;
      leash.visible = false;
      leashGeometry.setDrawRange(0, 0);
      if (!leashed) {
        roamCenter = { x: dog.position.x, z: dog.position.z };
        roamTarget = null;
        pauseFor = 0.8;
      }
    }
  }

  function dryReachableLine(from, to, collisionManager) {
    const distance = Math.hypot(to.x - from.x, to.z - from.z);
    const steps = Math.max(2, Math.ceil(distance / 0.55));
    const probeBody = { type: 'person', heading: 0, speed: 0 };
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const x = from.x + (to.x - from.x) * t;
      const z = from.z + (to.z - from.z) * t;
      const ground = groundHeight(x, z);
      if (!isDryGround(x, z) || collisionManager?.solidAt?.(x, ground + 0.55, z)) return false;
      if (collisionManager?.resolveHorizontalCollision) {
        const probe = { x, y: ground, z };
        collisionManager.resolveHorizontalCollision(probe, 0.24, null, probeBody);
        if (Math.hypot(probe.x - x, probe.z - z) > 0.3) return false;
      }
    }
    return true;
  }

  function landingFor(position, heading, collisionManager) {
    const dirs = [0, -0.2, 0.2, -0.38, 0.38];
    const distances = [8.5, 7.5, 9.5, 6.5];
    for (const distance of distances) for (const angle of dirs) {
      const h = heading + angle;
      const target = { x: position.x + Math.sin(h) * distance, z: position.z + Math.cos(h) * distance };
      if (!isDryGround(target.x, target.z) || !dryReachableLine(position, target, collisionManager)
        || !dryReachableLine({ x: dog.position.x, z: dog.position.z }, target, collisionManager)) continue;
      return { ...target, distance };
    }
    return null;
  }

  function moveToward(target, dt, collisionManager, maxSpeed) {
    const dx = target.x - dog.position.x;
    const dz = target.z - dog.position.z;
    const distance = Math.hypot(dx, dz);
    if (distance <= 0.18 || distance < 0.001) return { distance, speed: 0, moved: 0 };
    const speed = Math.min(maxSpeed, Math.max(1.8, distance * 2.2));
    const step = Math.min(distance, speed * dt);
    const candidate = { x: dog.position.x + dx / distance * step, y: dog.position.y, z: dog.position.z + dz / distance * step };
    collisionBody.heading = Math.atan2(dx, dz);
    collisionBody.speed = speed;
    collisionManager?.resolveHorizontalCollision?.(candidate, 0.24, null, collisionBody);
    if (!isDryGround(candidate.x, candidate.z)) return { distance, speed: 0, moved: 0 };
    const moved = Math.hypot(candidate.x - dog.position.x, candidate.z - dog.position.z);
    const movedX = candidate.x - dog.position.x;
    const movedZ = candidate.z - dog.position.z;
    dog.position.x = candidate.x;
    dog.position.z = candidate.z;
    if (moved > 0.001) {
      const desiredHeading = Math.atan2(movedX, movedZ);
      const turn = Math.atan2(Math.sin(desiredHeading - dog.rotation.y), Math.cos(desiredHeading - dog.rotation.y));
      dog.rotation.y += turn * Math.min(1, dt * 8);
    }
    return { distance, speed, moved };
  }

  function updateFetch(dt, collisionManager, player) {
    if (!fetch) return null;
    if (collisionManager?.activeMode !== 'person') { clearFetch(); return null; }
    fetch.elapsed += dt;
    let speed = 0;
    if (fetch.state === 'throwing') {
      const t = Math.min(1, fetch.elapsed / fetch.flightTime);
      const x = fetch.start.x + (fetch.landing.x - fetch.start.x) * t;
      const z = fetch.start.z + (fetch.landing.z - fetch.start.z) * t;
      const floor = fetch.startY + (fetch.landingY - fetch.startY) * t;
      fetch.toy.position.set(x, floor + Math.sin(Math.PI * t) * 2.15, z);
      fetch.toy.rotation.y += dt * (fetch.type === 'frisbee' ? 15 : 5);
      if (fetch.type === 'frisbee') fetch.toy.rotation.z += dt * 3.5;
      fetch.toy.updateMatrixWorld(true);
      if (t >= 1) {
        fetch.state = 'chasing';
        fetch.elapsed = 0;
        fetch.toy.position.set(fetch.landing.x, fetch.landingY, fetch.landing.z);
      }
    } else if (fetch.state === 'chasing') {
      const move = moveToward(fetch.landing, dt, collisionManager, 3.15);
      speed = move.speed;
      const floor = groundHeight(fetch.landing.x, fetch.landing.z) + 0.16;
      if (fetch.type === 'tennis') {
        fetch.toy.position.y = floor + Math.abs(Math.sin(fetch.elapsed * 11)) * 0.24 * Math.exp(-fetch.elapsed * 1.35);
      } else {
        fetch.toy.position.y = floor;
        fetch.toy.rotation.y += dt * (fetch.type === 'frisbee' ? 12 : 5);
        if (fetch.type === 'stick' || fetch.type === 'bone') fetch.toy.rotation.z += dt * 2.1;
      }
      fetch.toy.updateMatrixWorld(true);
      fetch.blockedFor = move.moved < 0.006 ? fetch.blockedFor + dt : 0;
      if (Math.hypot(fetch.landing.x - dog.position.x, fetch.landing.z - dog.position.z) < 0.58) {
        fetch.state = 'retrieving';
        fetch.elapsed = 0;
      } else if (fetch.blockedFor > 2.5 || fetch.elapsed > 25) clearFetch();
    } else if (fetch.state === 'retrieving') {
      if (fetch.elapsed > 0.22) {
        fetch.state = 'returning';
        fetch.elapsed = 0;
      }
      group.updateMatrixWorld(true);
      dog.updateMatrixWorld(true);
      const mouth = dog.localToWorld(new THREE.Vector3(0, 0.98, 1.04));
      group.worldToLocal(mouth);
      fetch.toy.position.copy(mouth);
      fetch.toy.rotation.set(0, dog.rotation.y, 0);
      fetch.toy.updateMatrixWorld(true);
    } else if (fetch.state === 'returning') {
      const move = moveToward(player.position, dt, collisionManager, 2.8);
      speed = move.speed;
      fetch.blockedFor = move.moved < 0.006 ? fetch.blockedFor + dt : 0;
      group.updateMatrixWorld(true);
      dog.updateMatrixWorld(true);
      const mouth = dog.localToWorld(new THREE.Vector3(0, 0.98, 1.04));
      group.worldToLocal(mouth);
      fetch.toy.position.copy(mouth);
      fetch.toy.rotation.set(0, dog.rotation.y, 0);
      fetch.toy.updateMatrixWorld(true);
      if (Math.hypot(player.position.x - dog.position.x, player.position.z - dog.position.z) < 0.95) {
        fetch.state = 'completing';
        fetch.elapsed = 0;
        fetch.toy.visible = false;
        petHeartsFor = 2.4;
        for (const heart of petHearts) heart.visible = true;
      } else if (fetch.blockedFor > 3 || fetch.elapsed > 40) clearFetch();
    } else if (fetch.state === 'completing') {
      petHeartsFor = Math.max(petHeartsFor, 0.1);
      if (fetch.elapsed > 1.6) clearFetch();
    }
    return { speed, active: fetch !== null, state: fetch?.state };
  }

  return {
    // Set the center of the dog's designated roaming area at its spawn point.
    placeAt(x, z, heading) {
      const dry = nearestDryGround(x, z) || { x, z };
      dog.position.set(dry.x, groundHeight(dry.x, dry.z) + LIFT.slab, dry.z);
      dog.rotation.y = Number.isFinite(heading) ? heading : 0;
      roamCenter = { x: dry.x, z: dry.z };
      roamTarget = null;
      pauseFor = 0.2;
    },
    // Petting is only offered on foot while the player is within two metres of the dog.
    canPet(playerPosition, activeMode) {
      return activeMode === 'person' && !fetch && petFor <= 0 && Number.isFinite(playerPosition?.x) && Number.isFinite(playerPosition?.z)
        && Math.hypot(playerPosition.x - dog.position.x, playerPosition.z - dog.position.z) <= PET_DISTANCE;
    },
    canLeash(playerPosition, activeMode) {
      return activeMode === 'person' && !fetch && !leashed && Number.isFinite(playerPosition?.x) && Number.isFinite(playerPosition?.z)
        && Math.hypot(playerPosition.x - dog.position.x, playerPosition.z - dog.position.z) <= PET_DISTANCE;
    },
    canPlayFetch(playerPosition, activeMode) {
      return activeMode === 'person' && !fetch && petFor <= 0 && Number.isFinite(playerPosition?.x) && Number.isFinite(playerPosition?.z)
        && Math.hypot(playerPosition.x - dog.position.x, playerPosition.z - dog.position.z) <= FETCH_DISTANCE;
    },
    get fetchState() { return fetch?.state || null; },
    startFetch(playerPosition, activeMode) {
      if (!this.canPlayFetch(playerPosition, activeMode)) return false;
      fetch = { state: 'waiting', elapsed: 0, wasLeashed: leashed, toy: null, type: null };
      leashed = false;
      lastFollowPosition = null;
      roamTarget = null;
      leash.visible = false;
      leashGeometry.setDrawRange(0, 0);
      return true;
    },
    throwFetchToy(type, playerPosition, heading, collisionManager) {
      if (fetch?.state !== 'waiting') return false;
      const landing = landingFor(playerPosition, Number.isFinite(heading) ? heading : 0, collisionManager);
      if (!landing) return false;
      const toy = createDogToy(type);
      group.add(toy);
      const start = { x: playerPosition.x, z: playerPosition.z };
      const startY = groundHeight(start.x, start.z) + 1.1;
      const landingY = groundHeight(landing.x, landing.z) + 0.16;
      toy.position.set(start.x, startY, start.z);
      toy.updateMatrixWorld(true);
      Object.assign(fetch, { state: 'throwing', elapsed: 0, type, landing, start, startY, landingY, toy, flightTime: 1.05, blockedFor: 0 });
      return true;
    },
    cancelFetch() { if (!fetch) return false; clearFetch(); return true; },
    get isLeashed() { return leashed; },
    // Leashing suspends roaming; releasing starts a fresh roaming area at the dog's current position.
    setLeashed(value) {
      const next = Boolean(value);
      if (next === leashed) return;
      leashed = next;
      lastFollowPosition = null;
      roamTarget = null;
      if (leashed) { pauseFor = 0; leash.visible = true; }
      else {
        leash.visible = false;
        leashGeometry.setDrawRange(0, 0);
        roamCenter = { x: dog.position.x, z: dog.position.z };
        pauseFor = 0.8;
      }
    },
    // Stop roaming briefly, face the player, and show floating hearts with an excited tail wag.
    pet(playerPosition, activeMode) {
      if (!this.canPet(playerPosition, activeMode)) return false;
      const dx = playerPosition.x - dog.position.x;
      const dz = playerPosition.z - dog.position.z;
      petHeading = Math.hypot(dx, dz) > 0.001 ? Math.atan2(dx, dz) : dog.rotation.y;
      petFor = PET_DURATION;
      petHeartsFor = 3;
      for (const heart of petHearts) heart.visible = true;
      return true;
    },
    get isPetting() { return petFor > 0; },
    // Roam around the current home area or follow the on-foot player, using the same static collision resolver.
    update(dt, collisionManager = null, follow = null) {
      let speed = 0;
      const fetchMotion = updateFetch(dt, collisionManager, collisionManager?.entities?.person || { position: { x: dog.position.x, z: dog.position.z } });
      const fetching = Boolean(fetch);
      const petting = petFor > 0;
      if (petting) {
        petFor = Math.max(0, petFor - dt);
        if (petFor === 0) {
          petHeading = null;
        }
      } else if (!leashed) {
        pauseFor = Math.max(0, pauseFor - dt);
        if (!roamTarget && pauseFor === 0) chooseRoamTarget();
      }
      const followPlayerSpeed = leashed && follow?.position
        ? lastFollowPosition && dt > 0
          ? Math.hypot(follow.position.x - lastFollowPosition.x, follow.position.z - lastFollowPosition.z) / dt
          : Math.max(0, follow.speed || 0)
        : 0;
      if (leashed && follow?.position) lastFollowPosition = { x: follow.position.x, z: follow.position.z };

      if (!fetching && !petting && leashed && follow?.position) {
        const h = Number.isFinite(follow.heading) ? follow.heading : 0;
        const sin = Math.sin(h), cos = Math.cos(h);
        const targetX = follow.position.x - sin * FOLLOW_BACK + cos * FOLLOW_SIDE;
        const targetZ = follow.position.z - cos * FOLLOW_BACK - sin * FOLLOW_SIDE;
        const dx = targetX - dog.position.x;
        const dz = targetZ - dog.position.z;
        const distance = Math.hypot(dx, dz);
        const playerSpeed = Number.isFinite(followPlayerSpeed) ? followPlayerSpeed : 0;
        if (distance > 0.16) {
          // Match the player's pace, adding just enough speed to close the gap without snapping to the target.
          const followSpeed = Math.min(3.4, Math.max(playerSpeed, Math.min(3.4, distance * 1.8)));
          const step = Math.min(distance, followSpeed * dt);
          const candidate = {
            x: dog.position.x + dx / distance * step,
            y: dog.position.y,
            z: dog.position.z + dz / distance * step
          };
          collisionBody.heading = Math.atan2(dx, dz);
          collisionBody.speed = followSpeed;
          collisionManager?.resolveHorizontalCollision?.(candidate, 0.24, null, collisionBody);
          if (isDryGround(candidate.x, candidate.z)) {
            const movedX = candidate.x - dog.position.x;
            const movedZ = candidate.z - dog.position.z;
            const moved = Math.hypot(movedX, movedZ);
            dog.position.x = candidate.x;
            dog.position.z = candidate.z;
            speed = moved / Math.max(dt, 0.001);
            if (moved > 0.001) {
              const desiredHeading = Math.atan2(movedX, movedZ);
              const turn = Math.atan2(Math.sin(desiredHeading - dog.rotation.y), Math.cos(desiredHeading - dog.rotation.y));
              dog.rotation.y += turn * Math.min(1, dt * 7);
            }
          }
        }
      } else if (!fetching && !petting && !leashed && roamTarget) {
        const dx = roamTarget.x - dog.position.x;
        const dz = roamTarget.z - dog.position.z;
        const distance = Math.hypot(dx, dz);
        if (distance < 0.28) {
          roamTarget = null;
          pauseFor = 0.8 + Math.random() * 1.7;
        } else {
          const step = Math.min(distance, ROAM_SPEED * dt);
          const candidate = {
            x: dog.position.x + dx / distance * step,
            y: dog.position.y,
            z: dog.position.z + dz / distance * step
          };
          collisionBody.heading = Math.atan2(dx, dz);
          collisionBody.speed = ROAM_SPEED;
          collisionManager?.resolveHorizontalCollision?.(candidate, 0.24, null, collisionBody);
          const insideArea = Math.hypot(candidate.x - roamCenter.x, candidate.z - roamCenter.z) <= ROAM_RADIUS;
          if (insideArea && isDryGround(candidate.x, candidate.z)) {
            const moved = Math.hypot(candidate.x - dog.position.x, candidate.z - dog.position.z);
            dog.position.x = candidate.x;
            dog.position.z = candidate.z;
            speed = moved / Math.max(dt, 0.001);
            if (moved < step * 0.2) {
              // A wall or other solid collider blocked this heading; try another path shortly.
              roamTarget = null;
              pauseFor = 0.2;
            }
          } else {
            roamTarget = null;
            pauseFor = 0.2;
          }
          const desiredHeading = Math.atan2(dx, dz);
          const turn = Math.atan2(Math.sin(desiredHeading - dog.rotation.y), Math.cos(desiredHeading - dog.rotation.y));
          dog.rotation.y += turn * Math.min(1, dt * 7);
        }
      }

      if (fetchMotion?.active) speed = Math.max(speed, fetchMotion.speed || 0);
      const active = speed > 0.3 ? 1 : 0;
      walkBlend += (active - walkBlend) * Math.min(1, dt * 9);
      walkPhase += dt * (7 + Math.min(7, speed * 1.05)) * (0.15 + walkBlend * 0.85);
      const fetchHappy = fetch?.state === 'completing';
      tailPhase += dt * (petting || fetchHappy ? 12 : fetchMotion?.active ? 5 : (leashed || roamTarget) ? 2.5 : 1.4);
      for (const leg of legs) leg.mesh.rotation.x = Math.sin(walkPhase + leg.phase) * 0.34 * walkBlend;
      tail.rotation.z = tailBase + Math.sin(tailPhase) * (petting || fetchHappy ? 0.48 : fetchMotion?.active ? 0.3 : 0.12 * (roamTarget ? 1 : 0.35));
      if (petting && petHeading != null) {
        const turn = Math.atan2(Math.sin(petHeading - dog.rotation.y), Math.cos(petHeading - dog.rotation.y));
        dog.rotation.y += turn * Math.min(1, dt * 8);
      }
      if (petHeartsFor > 0) petHeartsFor = Math.max(0, petHeartsFor - dt);
      for (let i = 0; i < petHearts.length; i++) {
        const heart = petHearts[i];
        if (petHeartsFor === 0) heart.visible = false;
        const phase = tailPhase * 0.55 + i * Math.PI * 0.7;
        heart.position.y = (i === 1 ? 2.02 : 1.91) + Math.sin(phase) * 0.07;
        heart.rotation.z = Math.sin(phase * 0.72) * 0.12;
      }
      const bob = Math.abs(Math.sin(walkPhase)) * 0.025 * walkBlend;
      const ground = groundHeight(dog.position.x, dog.position.z);
      dog.position.y = ground + LIFT.slab + bob;
      updateLeash(leashed && follow ? follow.hand : null);
    }
  };
}
