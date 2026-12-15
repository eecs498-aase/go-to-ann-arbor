import * as THREE from 'three/webgpu';
import { huntItems, huntStart } from './diag-hunt-rules.js';

export function createHuntScene(scene, ground) {
  const group = new THREE.Group();
  group.name = 'Lost & Found Club';
  scene.add(group);
  const cube = new THREE.BoxGeometry();
  const plane = new THREE.PlaneGeometry();
  const materials = [];
  const textures = [];
  const material = (options) => {
    const value = new THREE.MeshBasicNodeMaterial(options);
    materials.push(value);
    return value;
  };
  const navy = material({ color: '#193d64' }), maize = material({ color: '#ffd25a' });
  const wood = material({ color: '#a26f48' }), cream = material({ color: '#fff0cb' });
  const skin = material({ color: '#b98259' }), hair = material({ color: '#2e2536' });
  function box(parent, style, x, y, z, w, h, d) {
    const mesh = new THREE.Mesh(cube, style);
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    parent.add(mesh);
    return mesh;
  }
  function card(width, height, draw, transparent = false) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    draw(ctx);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    textures.push(texture);
    return material({ map: texture, transparent, depthWrite: !transparent, side: THREE.DoubleSide, toneMapped: false });
  }
  function sign(parent, style, x, y, z, w, h) {
    const mesh = new THREE.Mesh(plane, style);
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, 1);
    parent.add(mesh);
    return mesh;
  }

  const booth = new THREE.Group();
  booth.name = 'Scavenger Hunt booth';
  booth.position.set(huntStart.x + 5, ground(huntStart.x + 5, huntStart.z), huntStart.z);
  booth.rotation.y = -Math.PI / 2;
  booth.scale.setScalar(1.8);
  group.add(booth);
  for (const x of [-1.6, 1.6]) {
    for (const z of [-0.85, 0.8]) box(booth, wood, x, 1.27, z, 0.13, 2.54, 0.13);
    box(booth, wood, x * 0.85, 0.47, 0.24, 0.11, 0.95, 0.11);
  }
  for (let i = 0; i < 9; i++) {
    box(booth, i % 2 ? navy : maize, (i - 4) * 0.4, 2.58, 0, 0.41, 0.13, 2.2).rotation.x = 0.14;
  }
  box(booth, wood, 0, 0.95, 0.39, 3, 0.14, 0.85);
  box(booth, maize, -1.03, 1.08, 0.43, 0.35, 0.14, 0.32).rotation.z = 0.17;
  box(booth, cream, 0.45, 1.035, 0.5, 1.43, 0.05, 0.38);
  for (let i = 0; i < 5; i++) box(booth, navy, -0.09 + i * 0.26, 1.066, 0.52, 0.16, 0.012, 0.19);

  const title = card(768, 256, (ctx) => {
    ctx.fillStyle = '#ffd25a'; ctx.fillRect(0, 0, 768, 256);
    ctx.fillStyle = '#102d4b'; ctx.fillRect(9, 9, 750, 238);
    ctx.fillStyle = '#ffd25a'; ctx.font = 'bold 67px system-ui';
    ctx.textAlign = 'center'; ctx.fillText('SCAVENGER HUNT', 384, 92);
    ctx.fillStyle = '#fff4ce'; ctx.font = 'bold 42px system-ui';
    ctx.fillText('🐿  LOST & FOUND CLUB  🔍', 384, 186);
  });
  for (const side of [-1, 1]) {
    const face = sign(booth, title, 0, 3.22, side * 0.85, 3.8, 1.25);
    if (side < 0) face.rotation.y = Math.PI;
  }
  for (const side of [-1, 1]) {
    sign(booth, title, side * 1.82, 2.92, 0, 2.2, 0.74).rotation.y = side * Math.PI / 2;
  }
  const trayLabel = card(256, 64, (ctx) => {
    ctx.fillStyle = '#ffd25a'; ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = '#102d4b'; ctx.font = 'bold 32px system-ui';
    ctx.textAlign = 'center'; ctx.fillText('FOUND THINGS', 128, 43);
  });
  sign(booth, trayLabel, 0.45, 0.8, 0.84, 1.2, 0.3);

  // Jun and the waving arm use the same simple shapes as the booth.
  const jun = new THREE.Group();
  jun.position.set(0.86, 0, -0.26);
  jun.scale.setScalar(1 / booth.scale.x);
  jun.position.y = 0.44;
  booth.add(jun);
  box(jun, navy, 0, 1.25, 0, 0.43, 0.57, 0.27);
  box(jun, skin, 0, 1.72, 0, 0.32, 0.32, 0.29);
  box(jun, hair, 0, 1.89, -0.02, 0.35, 0.11, 0.31);
  box(jun, maize, 0, 1.43, 0.15, 0.22, 0.14, 0.04);
  for (const x of [-0.14, 0.14]) box(jun, hair, x, 0.49, 0, 0.16, 0.98, 0.2);
  const arm = new THREE.Group();
  arm.position.set(-0.25, 1.48, 0.04);
  jun.add(arm);
  box(arm, skin, 0, 0.19, 0, 0.12, 0.42, 0.11);

  const props = new Map(huntItems.map((item) => {
    const style = card(96, 96, (ctx) => {
      ctx.fillStyle = item.color; ctx.fillRect(11, 11, 74, 74);
      ctx.strokeStyle = '#fff4ce'; ctx.lineWidth = 4; ctx.strokeRect(11, 11, 74, 74);
      ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.font = 'bold 55px system-ui';
      ctx.fillText(item.icon, 48, 69);
    }, true);
    return [item.id, sign(group, style, 0, 0, 0, 0.39, 0.39)];
  }));
  const sparkle = card(64, 64, (ctx) => {
    ctx.fillStyle = '#ffd25a';
    ctx.strokeStyle = '#492e13';
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(32, 4); ctx.lineTo(37, 26); ctx.lineTo(59, 32); ctx.lineTo(37, 38);
    ctx.lineTo(32, 60); ctx.lineTo(27, 38); ctx.lineTo(5, 32); ctx.lineTo(27, 26);
    ctx.closePath(); ctx.stroke(); ctx.fill();
  }, true);
  const glints = new Map(huntItems.map(({ id }) => [id, sign(group, sparkle, 0, 0, 0, 0.45, 0.45)]));
  for (const mesh of [...props.values(), ...glints.values()]) mesh.visible = false;
  // The city disables automatic scene-wide matrix updates.
  group.updateMatrixWorld(true);
  const { x, y, z } = booth.position;

  return {
    collider: { minX: x - 1.95, maxX: x + 1.95, minY: y, maxY: y + 4.75, minZ: z - 3.15, maxZ: z + 3.15 },
    update(camera, player, run, clearView, now, reducedMotion, secondCamera) {
      booth.visible = [camera, secondCamera].some((view) => view && Math.hypot(view.position.x - huntStart.x, view.position.z - huntStart.z) < 155);
      const near = Math.hypot(player.x - huntStart.x, player.z - huntStart.z) < 9;
      arm.rotation.z = near ? (reducedMotion ? 0.58 : 0.58 + Math.sin(now / 160) * 0.28) : Math.PI;
      for (const mesh of [...props.values(), ...glints.values()]) mesh.visible = false;
      for (const entry of run?.state === 'running' ? run.layout : []) {
        if (run.found.has(entry.id)) continue;
        const distance = Math.hypot(player.x - entry.x, player.z - entry.z);
        if (distance > 12) continue;
        const prop = props.get(entry.id), glint = glints.get(entry.id);
        const glintY = entry.y + 0.9;
        prop.visible = distance < 6 && clearView(entry.x, entry.y + 0.25, entry.z);
        prop.position.set(entry.x, entry.y + 0.25, entry.z);
        prop.quaternion.copy(camera.quaternion);
        glint.visible = clearView(entry.x, glintY, entry.z);
        glint.position.set(entry.x, glintY, entry.z);
        glint.quaternion.copy(camera.quaternion);
        const pulse = reducedMotion ? 0.65 : (1 - Math.cos(now * 2 * Math.PI / 1400)) / 2;
        glint.scale.setScalar(0.4 + 0.15 * pulse);
        sparkle.opacity = 0.75 + 0.25 * pulse;
      }
      group.updateMatrixWorld();
    },
    dispose() {
      group.removeFromParent();
      cube.dispose(); plane.dispose();
      materials.forEach((value) => value.dispose());
      textures.forEach((value) => value.dispose());
    },
  };
}
