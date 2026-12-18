// Other players in the room (design.md §5.4): one smoothed stand-in each, with a nameplate.
//
// The nearest few (4 on phones, 8 elsewhere) are drawn with the game's own models (remote-models.js); the rest,
// and anyone leaving, as a light stand-in shaped by their mode (a figure, a car, a bike, a helicopter or
// plane, a boat) in their own colour. They are never added to the game's static colliders; remote-physics.js makes
// them solid against this player.

import * as THREE from 'three/webgpu';
import { decodeRelayed, MODES, FLAG, PAINT } from './protocol.js';
import { createInterpBuffer } from './interp.js';
import { roomNow } from './room-clock.js';
import { createRemoteModels, hasFullModel } from './remote-models.js';

const LABEL_HIDE_M = 1500, LEAVE_FADE_MS = 2000, RANK_MS = 1000;

const geo = {};
function geometries() {
  if (geo.body) return geo;
  geo.body = new THREE.CapsuleGeometry(0.28, 1.1, 4, 10).translate(0, 0.83, 0);
  geo.head = new THREE.SphereGeometry(0.2, 12, 8).translate(0, 1.72, 0);
  geo.car = new THREE.BoxGeometry(1.85, 0.75, 4.4).translate(0, 0.62, 0);
  geo.cabin = new THREE.BoxGeometry(1.6, 0.6, 2.2).translate(0, 1.28, -0.2);
  geo.bike = new THREE.BoxGeometry(0.12, 0.7, 1.7).translate(0, 0.5, 0);
  geo.rider = new THREE.CapsuleGeometry(0.25, 0.7, 4, 8).translate(0, 1.35, -0.1);
  geo.heli = new THREE.CapsuleGeometry(0.9, 2.4, 4, 10).rotateX(Math.PI / 2).translate(0, 1.2, 0);
  geo.tail = new THREE.BoxGeometry(0.25, 0.35, 4).translate(0, 1.5, -3.2);
  geo.rotor = new THREE.CylinderGeometry(4.5, 4.5, 0.05, 24).translate(0, 2.35, 0);
  geo.wings = new THREE.BoxGeometry(11, 0.15, 1.6).translate(0, 1.2, 0.2);
  geo.boat = new THREE.BoxGeometry(0.8, 0.35, 4.2).translate(0, 0.15, 0);
  geo.loco = new THREE.BoxGeometry(3.1, 4.3, 21).translate(0, 2.4, -8);
  return geo;
}

function shapeFor(mode) {
  switch (mode) {
    case 'car': return ['car', 'cabin'];
    case 'train': return ['loco'];
    case 'cyclist': return ['bike', 'rider'];
    case 'helicopter': return ['heli', 'tail', 'rotor'];
    case 'plane': return ['heli', 'tail', 'wings'];
    case 'kayak': case 'motorboat': return ['boat', 'rider'];
    default: return ['body', 'head'];
  }
}

// hp: their paintball health, drawn as a bar under the name while it's under full
function labelSprite(text, color, hp = null) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.font = '600 30px system-ui, sans-serif';
  const w = Math.min(248, g.measureText(text).width + 28);
  g.fillStyle = 'rgba(16,18,22,0.72)';
  g.beginPath(); g.roundRect((256 - w) / 2, 8, w, 46, 23); g.fill();
  g.fillStyle = color;
  g.beginPath(); g.arc((256 - w) / 2 + 16, 31, 6, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#fff';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 128 + 7, 32, 220);
  if (hp !== null && hp < PAINT.maxHp) {
    const bw = 120, x0 = 128 - bw / 2;
    g.fillStyle = 'rgba(16,18,22,0.8)'; g.fillRect(x0 - 2, 55, bw + 4, 8);
    g.fillStyle = hp > 50 ? '#5ad16a' : hp > 25 ? '#ffb400' : '#ff4d4d';
    g.fillRect(x0, 57, (bw * hp) / PAINT.maxHp, 4);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteNodeMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(4, 1, 1);
  sprite.renderOrder = 10;
  return sprite;
}

export function createRemotePlayers({ scene, getCameraPosition, controllerManager, tier }) {
  const players = new Map(); // id → player
  const sample = {};
  const models = controllerManager ? createRemoteModels({ scene, controllerManager }) : null;
  const maxFull = tier === 'phone' ? 4 : 8;
  let rankedAt = -Infinity;

  function dropModel(p) {
    if (!p.model) return;
    models.dispose(p.model);
    p.model = null;
  }

  // the nearest players get full models
  function rank(cam) {
    const list = [...players.values()].filter((p) => p.root.visible);
    if (cam) list.sort((a, b) => cam.distanceTo(a.root.position) - cam.distanceTo(b.root.position));
    list.forEach((p, i) => { p.full = i < maxFull; });
  }

  function colorOf(look) {
    return typeof look?.color === 'string' && /^#[0-9a-f]{3,8}$/i.test(look.color) ? look.color : '#4fa3ff';
  }

  function build(p, mode) {
    const g = geometries();
    p.root.remove(...p.root.children.filter((c) => c !== p.label));
    for (const part of shapeFor(mode)) {
      const mesh = new THREE.Mesh(g[part], part === 'rotor' ? p.rotorMat : p.mat);
      mesh.castShadow = part !== 'rotor';
      p.root.add(mesh);
    }
    p.mode = mode;
    p.standIn = p.root.children.filter((c) => c !== p.label);
    p.label.position.y = mode === 'helicopter' || mode === 'plane' || mode === 'train' ? 5 : mode === 'car' ? 2.6 : 2.4;
  }

  function add(info) {
    const existing = players.get(info.id);
    if (existing) {
      existing.leftAt = null;
      setLook(existing, info);
      existing.away = !!info.away;
      if (info.hp !== undefined) existing.hp = info.hp;
      relabel(existing);
      return existing;
    }
    const color = colorOf(info.look);
    const p = {
      id: info.id, name: info.name, look: info.look, away: !!info.away, hp: info.hp ?? PAINT.maxHp, leftAt: null, mode: null, opacity: 1,
      full: false, model: null, standIn: [],
      buffer: createInterpBuffer(),
      root: new THREE.Group(),
      mat: new THREE.MeshStandardNodeMaterial({ color, roughness: 0.55, metalness: 0.1, transparent: true }),
      rotorMat: new THREE.MeshStandardNodeMaterial({ color: 0x222222, transparent: true, opacity: 0.35, depthWrite: false }),
      label: labelSprite(info.name, color)
    };
    p.root.name = 'RemotePlayer:' + info.id;
    p.root.add(p.label);
    p.labelText = info.name; p.labelHp = PAINT.maxHp;
    relabel(p); // (already away when they were added)
    p.root.visible = false; // until a first frame says where
    scene.add(p.root);
    players.set(info.id, p);
    return p;
  }

  // the nameplate: their name, and "away" while their game is in the background (their car stays as it was)
  function relabel(p) {
    const text = p.away ? `${p.name} · away` : p.name;
    const hp = p.hp ?? PAINT.maxHp;
    if (p.labelText === text && p.labelHp === hp) return;
    p.labelText = text; p.labelHp = hp;
    const old = p.label;
    p.label = labelSprite(text, colorOf(p.look), hp);
    p.label.position.copy(old.position);
    p.label.scale.copy(old.scale);
    p.root.remove(old); old.material.map.dispose(); old.material.dispose();
    p.root.add(p.label);
  }

  function setLook(p, info) {
    if (info.look !== undefined) p.look = info.look;
    if (info.name && info.name !== p.name) { p.name = info.name; relabel(p); }
    p.mat.color.set(colorOf(p.look));
    dropModel(p); // rebuilt in the new look (a car's paint) on the next frame
    p.failedKind = null;
  }

  function dispose(p) {
    dropModel(p);
    scene.remove(p.root);
    p.mat.dispose(); p.rotorMat.dispose();
    p.label.material.map.dispose(); p.label.material.dispose();
    players.delete(p.id);
  }

  return {
    players,
    add,
    look(id, look) { const p = players.get(id); if (p) setLook(p, { look }); },
    setHp(id, hp) { const p = players.get(id); if (p && p.hp !== hp) { p.hp = hp; relabel(p); } },
    setAway(id, away) { const p = players.get(id); if (p && p.away !== !!away) { p.away = !!away; relabel(p); } },
    // the server said they left: faded out over 2 s, unless they rejoin with the same id first (design.md §6.2)
    left(id) { const p = players.get(id); if (p) p.leftAt = performance.now(); },
    clear() { for (const p of [...players.values()]) dispose(p); },
    destroy() { this.clear(); models?.destroy(); },

    frame(buf) {
      if (buf.byteLength !== 30) return;
      const f = decodeRelayed(buf);
      const p = players.get(f.id);
      if (p) p.buffer.push(f);
    },

    update(dt) {
      const now = performance.now();
      const cam = getCameraPosition();
      if (now - rankedAt > RANK_MS) { rankedAt = now; rank(cam); }
      models?.begin();
      for (const p of [...players.values()]) {
        if (p.leftAt !== null && now - p.leftAt > LEAVE_FADE_MS) { dispose(p); continue; }
        const s = p.buffer.sample(roomNow() - p.buffer.delay, sample);
        if (!s) continue;
        const mode = MODES[s.mode] || 'person';
        if (mode !== p.mode) build(p, mode);
        p.root.visible = true;
        p.root.position.set(s.x, s.y, s.z);
        p.root.rotation.set(0, s.yaw, 0);
        // where they are for the collisions (remote-physics.js): moved since the last frame, at what velocity
        const body = p.body ??= { x: s.x, y: s.y, z: s.z, yaw: 0, mode, prevX: s.x, prevZ: s.z, vx: 0, vz: 0 };
        body.prevX = body.x; body.prevZ = body.z;
        body.x = s.x; body.y = s.y; body.z = s.z; body.yaw = s.yaw; body.mode = mode; body.armed = !!(s.flags & FLAG.armed);
        if (dt > 0) {
          const k = Math.min(1, dt * 12); // (smoothed: one frame's step is noisy)
          body.vx += ((body.x - body.prevX) / dt - body.vx) * k;
          body.vz += ((body.z - body.prevZ) / dt - body.vz) * k;
        }
        // (a jump, a teleport: no speed through it)
        if (Math.hypot(body.x - body.prevX, body.z - body.prevZ) > 50) { body.prevX = body.x; body.prevZ = body.z; body.vx = body.vz = 0; }
        // a full model while near and here, away or not (away shows on the nameplate); otherwise the stand-in, which
        // fades out when they leave (the models don't)
        const wantFull = models && p.full && hasFullModel(mode) && p.leftAt === null;
        if (wantFull && p.model && p.model.kind !== models.kindOf(mode)) dropModel(p);
        // (a model that couldn't be built isn't tried again every frame: once more after a new look or vehicle)
        if (wantFull && !p.model && p.failedKind !== models.kindOf(mode)) {
          p.model = models.build(mode, p.look, p.id);
          p.failedKind = p.model ? null : models.kindOf(mode);
        }
        if (!wantFull) dropModel(p);
        for (const c of p.standIn) c.visible = !p.model;
        if (p.model) models.pose(p.model, s, dt, cam ? cam.distanceTo(p.root.position) : 0);
        // tilt the craft, not the nameplate
        for (const c of p.root.children) if (c !== p.label) c.rotation.set(s.pitch, 0, s.roll);
        const target = p.leftAt !== null ? Math.max(0, 1 - (now - p.leftAt) / LEAVE_FADE_MS) : p.away ? 0.6 : 1;
        p.opacity += (target - p.opacity) * Math.min(1, dt * 6);
        p.mat.opacity = p.opacity;
        p.mat.depthWrite = p.opacity > 0.95;
        p.rotorMat.opacity = 0.35 * p.opacity;
        p.label.material.opacity = p.opacity;
        p.label.visible = !cam || cam.distanceTo(p.root.position) < LABEL_HIDE_M;
        // keep the nameplate readable from far off
        if (cam) { const d = cam.distanceTo(p.root.position); const k = Math.max(1, d / 40); p.label.scale.set(4 * k, k, 1); }
        // the scene doesn't update matrices on its own (main.js turns matrixWorldAutoUpdate off after loading)
        p.root.updateMatrixWorld(true);
      }
      models?.end();
    }
  };
}
