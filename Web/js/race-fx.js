// Street Races: the meshes and effects (feat-races/design.md §4.1, §7.1). Built in code: no models, no textures.
// The glowing circle: ONE mesh (a flat ring with a faint column of light over it), laid on the ground and moved to
// whichever race spot is nearest, drawn only within SHOW_M of it. Its glow and pulse are in the shader (the clock node),
// so nothing is written per frame but the mesh's place, and only when the nearest spot changes.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { attribute, float, vec3, sin, time, length, positionLocal, smoothstep, uv, mix, floor, mod, abs, uniform } from 'three/tsl';
import { groundHeight } from './terrain.js';

const _o = new THREE.Euler(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _m = new THREE.Matrix4(), _one = new THREE.Vector3(1, 1, 1);
const _hidden = new THREE.Matrix4().makeScale(0, 0, 0);
// a gate part's vertices marked: which side of the gate it is on (-1, 0, 1) and which part it is (pylon, band, curtain)
function tag(g, side, part) {
  g.deleteAttribute('normal');
  const n = g.attributes.position.count;
  g.setAttribute('aSide', new THREE.BufferAttribute(new Float32Array(n).fill(side), 1));
  g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(n).fill(part), 1));
  return g;
}
const _p2 = new THREE.Vector3(), _Z = new THREE.Vector3(0, 0, 1);
const SHOW_M = 300; // the circle is drawn (and its place worked out) only this close to a spot
const COLUMN_H = 14;

export class RaceFx {
  constructor(scene, tracks) {
    this.scene = scene; this.tracks = tracks;
    this.at = null; // the track whose spot the circle is on now
    this.mesh = null;
    this.build();
  }

  build() {
    // one geometry: the disc the ring is drawn on (aKind 1) and the open column over it (aKind 0)
    const R = 3.05; // a hair past the spot's radius of 3 for the soft edge: about 6 m across
    const disc = new THREE.CircleGeometry(R, 48).rotateX(-Math.PI / 2);
    const column = new THREE.CylinderGeometry(R - 0.1, R - 0.1, COLUMN_H, 32, 1, true).translate(0, COLUMN_H / 2, 0);
    for (const [g, k] of [[disc, 1], [column, 0]]) {
      g.deleteAttribute('normal'); g.deleteAttribute('uv');
      g.setAttribute('aKind', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(k), 1));
    }
    const geo = mergeGeometries([disc, column]);
    disc.dispose(); column.dispose();
    const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false });
    mat.blending = THREE.AdditiveBlending;
    mat.toneMapped = false;
    const kind = attribute('aKind', 'float');
    const r = length(positionLocal.xz), pulse = sin(time.mul(3)).mul(0.2).add(0.8);
    // the ring: a bright band at the edge, a soft glow inside it
    const ring = smoothstep(2.4, 2.75, r).mul(float(1).sub(smoothstep(2.95, 3.05, r)));
    const fill = float(1).sub(smoothstep(0, 2.6, r)).mul(0.12).add(0.05);
    // the column: brightest low, gone at the top
    const up = positionLocal.y.div(COLUMN_H).clamp(0, 1);
    const beam = float(1).sub(up).pow(2).mul(0.3);
    const a = kind.mul(ring.add(fill)).add(float(1).sub(kind).mul(beam)).mul(pulse);
    mat.colorNode = vec3(0.1, 0.85, 1.0).mul(a).mul(2.4); // electric cyan (design §8.1)
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.name = 'RaceCircle';
    this.mesh.visible = false;
    this.mesh.renderOrder = 5;
    this.scene.add(this.mesh);
  }

  // each frame, with the player's place: shows the circle on the nearest spot within SHOW_M, else hides it. A squared
  // distance to each spot, nothing allocated
  update(px, pz) {
    let near = null, best = SHOW_M * SHOW_M;
    for (const t of this.tracks) {
      const dx = px - t.spot.x, dz = pz - t.spot.z, d = dx * dx + dz * dz;
      if (d < best) { best = d; near = t; }
    }
    if (near !== this.at) {
      this.at = near;
      this.mesh.visible = !!near;
      if (near) this.mesh.position.set(near.spot.x, groundHeight(near.spot.x, near.spot.z) + 0.12, near.spot.z);
    }
  }

  hide() { this.at = null; this.mesh.visible = false; }

  // --- the gates (design §7.1) ---------------------------------------------------------------------------------------
  // ONE InstancedMesh for every gate of the race: two pylons, a light band across their tops and a faint curtain between,
  // built here. The pylons keep their size whatever the road's width (each vertex's `aSide` says which side it is on; the
  // gate's half width is per instance), so no matrix scales them. Only the next gate (bright) and the one after (dim) are
  // drawn: the rest have a zero-scale matrix. The finish gate is maize and chequered.
  buildGates(g, finishIndex) {
    this.clearGates();
    const n = g.n;
    const pylon = (side) => { const b = new THREE.BoxGeometry(0.5, 4.4, 0.5).translate(0, 2.2, 0); return tag(b, side, 0); };
    const bar = tag(new THREE.BoxGeometry(2, 0.5, 0.3).translate(0, 4.2, 0), 0, 1);
    const curtain = tag(new THREE.PlaneGeometry(2, 3.8).translate(0, 1.9, 0), 0, 2);
    const geo = mergeGeometries([pylon(-1), pylon(1), bar, curtain]);
    const info = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); // half width, brightness, finish
    geo.setAttribute('aInfo', info);
    const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false });
    mat.blending = THREE.AdditiveBlending;
    mat.toneMapped = false;
    const aInfo = attribute('aInfo', 'vec3'), aSide = attribute('aSide', 'float'), aPart = attribute('aPart', 'float');
    const half = aInfo.x;
    mat.positionNode = vec3(mix(positionLocal.x.mul(half), aSide.mul(half).add(positionLocal.x), abs(aSide)), positionLocal.y, positionLocal.z);
    const pulse = sin(time.mul(5)).mul(0.15).add(0.85);
    const lit = aInfo.y.mul(mix(float(1), pulse, aInfo.y));
    const check = mod(floor(uv().x.mul(26)).add(floor(uv().y.mul(3))), 2);
    const cyan = vec3(0.1, 0.85, 1.0), maize = vec3(1.0, 0.8, 0.02), white = vec3(1, 1, 1);
    const col = mix(cyan, mix(maize, white, check), aInfo.z);
    // the curtain's faint, brightest at the top; the pylons and band solid
    const part = aPart.lessThan(1.5).select(float(1), float(0.16).mul(uv().y.mul(0.8).add(0.2)));
    mat.colorNode = col.mul(lit).mul(part).mul(2.2);
    const mesh = this.gates = new THREE.InstancedMesh(geo, mat, n);
    mesh.name = 'RaceGates';
    mesh.frustumCulled = false; // (its instances are all over the track)
    mesh.renderOrder = 6;
    this.gateInfo = info;
    this.gateG = g;
    this.gateFinish = finishIndex;
    this.gateShown = new Int16Array(3).fill(-1); // what is shown now: next, the one after, (a dev draw of all)
    const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < n; i++) { mesh.setMatrixAt(i, hidden); info.setXYZ(i, g.half[i], 0, i === finishIndex ? 1 : 0); }
    info.needsUpdate = true; mesh.instanceMatrix.needsUpdate = true;
    this.scene.add(mesh);
  }

  // which gates show: `next` bright, `after` dim (-1 for none); `all` draws every gate dim (?dev&raceDebug)
  showGates(next, after, all = false) {
    const mesh = this.gates;
    if (!mesh) return;
    const g = this.gateG, info = this.gateInfo, s = this.gateShown;
    if (s[0] === next && s[1] === after) return;
    s[0] = next; s[1] = after;
    for (let i = 0; i < g.n; i++) {
      const on = i === next || i === after || all;
      if (on) {
        const y = groundHeight(g.x[i], g.z[i]) + 0.05;
        _o.set(0, g.heading[i], 0); _q.setFromEuler(_o); _p.set(g.x[i], y, g.z[i]);
        mesh.setMatrixAt(i, _m.compose(_p, _q, _one));
      } else mesh.setMatrixAt(i, _hidden);
      info.setY(i, i === next ? 1 : on ? 0.3 : 0);
    }
    info.needsUpdate = true; mesh.instanceMatrix.needsUpdate = true;
  }

  clearGates() {
    if (!this.gates) return;
    this.gates.removeFromParent();
    this.gates.geometry.dispose(); this.gates.material.dispose(); this.gates.dispose();
    this.gates = null;
  }

  // Speed lines (design §10): 40 thin streaks in ONE instanced mesh, in front of the camera and flying out from its centre, faded in
  // by the nitrous. Built when first wanted; hidden (not drawn at all) at 0. Only on the tiers with the post pass (race-play.js)
  buildLines() {
    const N = 40;
    this.lineA = uniform(0);
    const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false });
    mat.blending = THREE.AdditiveBlending; mat.toneMapped = false;
    mat.colorNode = vec3(0.7, 0.95, 1.0).mul(this.lineA);
    this.lines = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, N);
    this.lines.frustumCulled = false; this.lines.renderOrder = 20; this.lines.visible = false; this.lines.name = 'RaceSpeedLines';
    this.lineS = Array.from({ length: N }, () => ({ a: Math.random() * Math.PI * 2, ph: Math.random(), v: 1.6 + Math.random() * 1.4, len: 0.5 + Math.random() * 0.7 }));
    this.scene.add(this.lines);
  }
  // `amt` 0..1 (the nitrous); the camera the streaks sit in front of
  updateLines(camera, amt, dt) {
    if (amt < 0.02) { if (this.lines) this.lines.visible = false; return; }
    if (!this.lines) this.buildLines();
    const L = this.lines; L.visible = true;
    this.lineA.value = 0.55 * amt;
    L.position.copy(camera.position); L.quaternion.copy(camera.quaternion);
    const asp = camera.aspect || 1.6, z = -1.2, half = Math.tan(camera.fov * Math.PI / 360) * 1.2;
    for (let i = 0; i < this.lineS.length; i++) {
      const s = this.lineS[i];
      s.ph += dt * s.v; if (s.ph > 1) { s.ph -= 1; s.a = Math.random() * Math.PI * 2; }
      const r = 0.45 + 0.75 * s.ph, len = s.len * (0.12 + 0.5 * s.ph);
      _p.set(Math.cos(s.a) * r * half * asp, Math.sin(s.a) * r * half, z);
      _q.setFromAxisAngle(_Z, s.a);
      _m.compose(_p, _q, _p2.set(len * half, 0.010 + 0.012 * s.ph, 1));
      L.setMatrixAt(i, _m);
    }
    L.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    if (this.lines) { this.scene.remove(this.lines); this.lines.geometry.dispose(); this.lines.material.dispose(); this.lines.dispose(); this.lines = null; }
    this.clearGates();
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
