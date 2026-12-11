import * as THREE from 'three/webgpu';
import { PERSON_BONES } from './pedestrians.js';

export function buildTrialEffects(scene) {
  const root = new THREE.Group();
  root.name = 'DiagTrialEffects';
  scene.add(root);
  const kits = new Map();
  const projectiles = new Map();
  const smoke = new Set();
  const materials = new Set();
  const geometries = new Set();

  function matte(color) {
    const material = new THREE.MeshStandardNodeMaterial({ color, roughness: 0.82 });
    materials.add(material);
    return material;
  }

  function glow(color) {
    const material = new THREE.MeshBasicNodeMaterial({ color, toneMapped: false, side: THREE.DoubleSide });
    materials.add(material);
    return material;
  }

  const canvas = matte(0x253d68), trim = matte(0x9b643a), gold = glow(0xffca59);
  const cloth = matte(0x1d2332), violet = matte(0x655486), stone = matte(0xa69b8b);
  const steel = glow(0xb5d8ef);
  const warningColors = { throw: gold, heavy: glow(0xff6845), leap: glow(0xd39eff) };

  function mesh(geometry, material, x = 0, y = 0, z = 0) {
    geometries.add(geometry);
    const part = new THREE.Mesh(geometry, material);
    part.position.set(x, y, z);
    return part;
  }

  // Props share geometry and materials across all fighters and throws.
  const bag = new THREE.Group();
  bag.add(mesh(new THREE.BoxGeometry(0.34, 0.43, 0.20, 2, 2, 1), canvas));
  bag.add(mesh(new THREE.BoxGeometry(0.27, 0.16, 0.045), trim, 0, -0.09, 0.116));
  bag.add(mesh(new THREE.BoxGeometry(0.055, 0.05, 0.014), gold, 0.065, 0.055, 0.106));
  bag.add(mesh(new THREE.TorusGeometry(0.065, 0.013, 5, 12, Math.PI), cloth, 0, 0.215, 0));

  const mask = new THREE.Group();
  const faceCover = mesh(new THREE.SphereGeometry(1, 12, 8), cloth, 0, 0.105, 0.038);
  faceCover.scale.set(0.105, 0.073, 0.102);
  mask.add(faceCover);
  const band = mesh(new THREE.SphereGeometry(1, 12, 8), violet, 0, 0.204, 0);
  band.scale.set(0.112, 0.03, 0.104);
  mask.add(band);
  const sword = new THREE.Group();
  sword.add(mesh(new THREE.BoxGeometry(0.053, 0.89, 0.024), steel, 0, 0.46, 0));
  sword.add(mesh(new THREE.BoxGeometry(0.137, 0.024, 0.057), violet));
  sword.add(mesh(new THREE.CylinderGeometry(0.027, 0.027, 0.13, 7), cloth, 0, -0.065, 0));

  const karambit = new THREE.Group();
  const hook = new THREE.Shape();
  hook.moveTo(-0.02, 0);
  hook.quadraticCurveTo(0.17, 0.08, 0.075, 0.28);
  hook.quadraticCurveTo(0.09, 0.11, -0.043, 0.075);
  hook.closePath();
  karambit.add(mesh(new THREE.ShapeGeometry(hook), steel));
  karambit.add(mesh(new THREE.BoxGeometry(0.048, 0.13, 0.032), violet, 0, -0.058, 0));
  const staff = new THREE.Group();
  staff.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.0, 8), trim, 0, 0.43, 0));
  for (const y of [-0.54, 1.4]) {
    staff.add(mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.085, 8), violet, 0, y, 0));
  }

  const wristband = mesh(new THREE.CylinderGeometry(0.057, 0.061, 0.08, 10), gold);
  const stoneProp = mesh(new THREE.DodecahedronGeometry(0.13), stone);
  const smokeProp = mesh(new THREE.IcosahedronGeometry(0.125, 0), violet);
  const starShape = new THREE.Shape();
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4, radius = i % 2 === 0 ? 0.155 : 0.052;
    const x = Math.cos(angle) * radius, y = Math.sin(angle) * radius;
    if (i === 0) starShape.moveTo(x, y);
    else starShape.lineTo(x, y);
  }
  starShape.closePath();
  const starProp = mesh(new THREE.ShapeGeometry(starShape), steel);
  const props = { stone: stoneProp, backpack: bag, star: starProp, smoke: smokeProp };
  const signalGeometry = new THREE.TorusGeometry(0.40, 0.024, 6, 25);
  geometries.add(signalGeometry);
  const puffGeometry = new THREE.IcosahedronGeometry(1, 2);
  geometries.add(puffGeometry);
  const fogMaterial = new THREE.MeshStandardNodeMaterial({ color: 0x655771, transparent: true, opacity: 0.64,
    roughness: 1, depthWrite: false, emissive: 0x1e1b2f });
  materials.add(fogMaterial);
  const rotation = new THREE.Quaternion();
  const offset = new THREE.Vector3();
  let time = 0;

  function addFighter(npc, role) {
    if (!role) return;
    const group = new THREE.Group();
    group.name = 'TrialFighter-' + role;
    const warning = new THREE.Mesh(signalGeometry, gold);
    warning.rotation.x = -Math.PI / 2;
    warning.visible = false;
    group.add(warning);
    const gear = role === 'student' ? bag.clone() : role === 'ninja' ? mask.clone()
      : role === 'athlete' ? wristband.clone() : role === 'thrower' ? stoneProp.clone() : null;
    const specialty = npc.fighter.type.specialty;
    const weapon = role === 'ninja' ? ({
      sword, karambit, staff, smoke: smokeProp, shuriken: starProp
    }[specialty] ?? sword).clone() : null;
    if (gear) group.add(gear);
    if (weapon) { weapon.name = specialty ?? 'sword'; group.add(weapon); }
    kits.set(npc, { role, group, gear, weapon, warning });
    root.add(group);
  }

  function removeFighter(npc) {
    kits.get(npc)?.group.removeFromParent();
    kits.delete(npc);
  }

  function addProjectile(shot) {
    const model = props[shot.kind].clone();
    model.name = 'TrialProjectile-' + shot.kind;
    projectiles.set(shot, model);
    root.add(model);
  }

  function removeProjectile(shot) {
    projectiles.get(shot)?.removeFromParent();
    projectiles.delete(shot);
  }

  function addSmoke(x, y, z, radius) {
    const cloud = new THREE.Group();
    cloud.name = 'TrialSmoke';
    cloud.position.set(x, y, z);
    const material = fogMaterial.clone();
    for (let i = 0; i < 18; i++) {
      const puff = new THREE.Mesh(puffGeometry, material);
      puff.rotation.y = i * 1.12;
      cloud.add(puff);
    }
    smoke.add({ cloud, material, age: 0, radius });
    root.add(cloud);
  }

  function removeSmoke(entry) {
    entry.cloud.removeFromParent();
    entry.material.dispose();
    smoke.delete(entry);
  }

  function clearAttacks() {
    for (const shot of projectiles.keys()) removeProjectile(shot);
    for (const entry of smoke) removeSmoke(entry);
  }

  function update(dt) {
    time += dt;
    for (const [npc, kit] of kits) {
      const { rig, combat: state } = npc;
      const { group, gear, weapon, role, warning } = kit;
      group.visible = npc.placed && rig.placed && !!state;
      if (!group.visible) continue;
      const pose = rig.combatPose;
      const signal = pose?.warning ?? (state.tackle?.windup > 0 ? 'heavy' : null);
      warning.visible = !!signal && !npc.ragdoll;
      if (warning.visible) {
        warning.material = warningColors[signal];
        warning.position.set(npc.x, state.y + 0.025, npc.z);
        warning.scale.setScalar((0.9 + Math.sin(time * 20) * 0.11) * rig.s);
      }
      if (!gear) continue;
      gear.scale.setScalar(rig.s);
      gear.visible = role === 'student' ? !state.bagMissing
        : role !== 'thrower' || (state.action?.key === 'stone' && !state.action.landed);
      if (role === 'ninja') {
        rig.boneTransform(PERSON_BONES.HEAD, gear.position, gear.quaternion);
        rig.handAt(1, weapon.position);
        rig.boneTransform(PERSON_BONES.FOREARM_R, offset, rotation);
        weapon.quaternion.copy(rotation);
        weapon.rotateX(Math.PI * 0.55);
        weapon.scale.setScalar(rig.s);
      } else if (role === 'student' && pose?.trialAction !== 'throw' && pose?.trialAction !== 'slash') {
        rig.boneTransform(PERSON_BONES.CHEST, gear.position, gear.quaternion);
        gear.position.add(offset.set(0, 0.13, -0.213).multiplyScalar(rig.s).applyQuaternion(gear.quaternion));
        gear.rotateY(Math.PI);
      } else {
        rig.boneTransform(PERSON_BONES.FOREARM_R, offset, gear.quaternion);
        rig.handAt(1, gear.position);
        if (role === 'athlete') gear.position.add(offset.set(0, 0.074 * rig.s, 0).applyQuaternion(gear.quaternion));
      }
    }
    for (const [shot, model] of projectiles) {
      model.position.set(shot.x, shot.y, shot.z);
      model.rotation.set(shot.age * 8, Math.atan2(shot.vx, shot.vz), shot.age * (shot.kind === 'star' ? 29 : 6));
    }
    for (const entry of smoke) {
      const { cloud, material, radius } = entry;
      entry.age += dt;
      const age = entry.age, life = 3.8;
      if (age >= life) { removeSmoke(entry); continue; }
      const bloom = Math.min(1, age / 0.55);
      material.opacity = 0.65 * bloom * (1 - Math.max(0, (age - 1.65) / (life - 1.65)));
      for (let i = 0; i < cloud.children.length; i++) {
        const puff = cloud.children[i], angle = i * 2.4;
        const spread = radius * (0.12 + (i % 5) * 0.13) * bloom + age * 0.25;
        puff.position.set(Math.sin(angle) * spread, 0.5 + bloom * (i % 3) * 0.55 + age * 0.19, Math.cos(angle) * spread);
        puff.scale.setScalar((1.05 + (i % 5) * 0.16) * (0.32 + bloom));
      }
    }
  }

  return { root, addFighter, removeFighter, addProjectile, removeProjectile, addSmoke, clearAttacks, update,
    dispose() {
      clearAttacks();
      kits.clear();
      root.removeFromParent();
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
    } };
}
