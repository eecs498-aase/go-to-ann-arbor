import * as THREE from 'three/webgpu';
import { mix, step, instancedBufferAttribute, attribute } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { STADIUM, FIELD_Y } from './stadium-shape.js';
import { stadiumGround } from './terrain.js';

// Game Day's players on the Big House's field (game-day.js): Michigan in blue jerseys, maize pants and maize helmets,
// the visitors in white with their colour's pants and helmets, and four officials. They line up at the line of
// scrimmage and run the play: the line pushes, the backs and receivers go, the defense comes after the ball. What's
// played isn't the real game's plays (the score is: game-day-games.js), only football going on. One instanced mesh
// of plain shapes; 26 of them placed each frame.

const W = 48.8, L = 91.4; // the field (stadium's landmarks.js): 53⅓ yards across, 100 long
const YD = L / 100;
const PANTS = 0, JERSEY = 1, HELMET = 2;

// legs and pants, the jersey over shoulder pads, the helmet; `part` says which
function playerGeometry() {
  const parts = [
    [new THREE.BoxGeometry(0.42, 0.9, 0.28).translate(0, 0.45, 0), PANTS],
    [new THREE.BoxGeometry(0.62, 0.62, 0.36).translate(0, 1.2, 0), JERSEY],
    [new THREE.BoxGeometry(0.28, 0.3, 0.3).translate(0, 1.66, 0.02), HELMET]
  ];
  for (const [g, p] of parts) {
    g.deleteAttribute('uv');
    g.setAttribute('part', new THREE.Float32BufferAttribute(new Array(g.attributes.position.count).fill(p), 1));
  }
  return mergeGeometries(parts.map(([g]) => g));
}

// The formation, offense going toward +z from the line at 0 (x across the field, z yards upfield): [x, z, role]
const OFFENSE = [[-2.6, -0.6, 'ol'], [-1.3, -0.6, 'ol'], [0, -0.6, 'c'], [1.3, -0.6, 'ol'], [2.6, -0.6, 'ol'], [4, -0.8, 'te'],
  [0, -4.5, 'qb'], [0, -7, 'rb'], [-18, -0.8, 'wr'], [17, -0.8, 'wr'], [-11, -1.5, 'wr']];
const DEFENSE = [[-2, 0.8, 'dl'], [-0.7, 0.8, 'dl'], [0.7, 0.8, 'dl'], [2, 0.8, 'dl'], [-4, 4.5, 'lb'], [0, 4.5, 'lb'], [4, 4.5, 'lb'],
  [-17, 6, 'cb'], [16, 6, 'cb'], [-7, 12, 's'], [7, 12, 's']];
const REFS = [[0, 9, 'ref'], [-W / 2 - 2, 0, 'ref'], [W / 2 + 2, 0, 'ref'], [0, -12, 'ref']];

export class FieldPlay {
  constructor({ away = [0x9a1b2f, 0xffffff] }) {
    const P = STADIUM.pitch;
    this.r = Math.PI / 2 - P.angle;
    this.c = Math.cos(this.r); this.s = Math.sin(this.r);
    this.ox = P.cx; this.oz = P.cz;
    this.y = stadiumGround() + FIELD_Y + 0.03;
    const n = 26, jersey = [], helmet = [], pants = [], C = new THREE.Color();
    const dress = (j, h, p) => { for (const [arr, hex] of [[jersey, j], [helmet, h], [pants, p]]) { C.set(hex); arr.push(C.r, C.g, C.b); } };
    for (let i = 0; i < 11; i++) dress(0x00274c, 0xffcb05, 0xffcb05);
    for (let i = 0; i < 11; i++) dress(0xf4f4f2, away[0], away[0] === 0xffffff ? 0x041e42 : away[0]);
    for (let i = 0; i < 4; i++) dress(0x2a2a2a, 0xffffff, 0xf0f0f0);
    const material = new THREE.MeshStandardNodeMaterial({ roughness: 0.7 });
    const part = attribute('part', 'float');
    material.colorNode = mix(mix(instancedBufferAttribute(new THREE.InstancedBufferAttribute(new Float32Array(pants), 3)),
      instancedBufferAttribute(new THREE.InstancedBufferAttribute(new Float32Array(jersey), 3)), step(0.5, part)),
    instancedBufferAttribute(new THREE.InstancedBufferAttribute(new Float32Array(helmet), 3)), step(1.5, part));
    this.mesh = new THREE.InstancedMesh(playerGeometry(), material, n);
    this.mesh.frustumCulled = false;
    this.mesh.name = 'Game Day players';
    this.mesh.castShadow = true;
    this.people = Array.from({ length: n }, (_, i) => ({ x: 0, z: 0, h: 0, tx: 0, tz: 0, speed: 0, bob: i * 1.7 }));
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.one = new THREE.Vector3(1, 1, 1);
    this.up = new THREE.Vector3(0, 1, 0);
    // the ball: on Michigan's own 25, Michigan going toward +z
    this.line = -25; this.dir = 1; this.mich = true; this.down = 1; this.toGo = 10;
    this.onPlay = null; // told each play's result: { mich, pass, gain, first, punt, line }
    this.phase = 'huddle'; this.t = 0;
    this.lineUp(true);
  }

  // field (x across, z along: 0 the 50) to the world
  world(x, z) { return [this.ox + x * this.c + z * this.s, this.oz - x * this.s + z * this.c]; }

  // everyone to the formation round the ball (`snap`: put there at once)
  lineUp(snap) {
    const d = this.dir, off = this.mich ? 0 : 11, def = this.mich ? 11 : 0;
    const at = (i, [x, z], speed) => {
      const p = this.people[i];
      p.tx = x * d; p.tz = this.line * YD + z * YD * d;
      p.role = null; p.speed = speed;
      if (snap) { p.x = p.tx; p.z = p.tz; }
    };
    OFFENSE.forEach((f, i) => { at(off + i, f, 4); this.people[off + i].role = f[2]; this.people[off + i].face = d; });
    DEFENSE.forEach((f, i) => { at(def + i, f, 4); this.people[def + i].role = f[2]; this.people[def + i].face = -d; });
    REFS.forEach((f, i) => { at(22 + i, f, 3); this.people[22 + i].role = 'ref'; this.people[22 + i].face = d; });
  }

  // the play from the snap: where each goes (a run up the middle or a pass out wide, the defense after the ball)
  runPlay() {
    const d = this.dir, off = this.mich ? 0 : 11, def = this.mich ? 11 : 0, pass = this.pass = Math.random() < 0.45;
    this.gain = Math.round((Math.random() < 0.15 ? -2 : 0) + Math.random() * (pass ? 14 : 7));
    const end = this.line * YD + this.gain * YD * d;
    this.carrier = off + (pass ? 8 + Math.floor(Math.random() * 3) : 7);
    for (let i = 0; i < 11; i++) {
      const p = this.people[off + i];
      if (p.role === 'ol' || p.role === 'c') { p.tz += 1.5 * d; p.speed = 1.5; }
      else if (p.role === 'qb') { p.tz -= 2.5 * d; p.speed = 3; }
      else if (off + i === this.carrier) { p.tz = end; p.tx = pass ? p.tx * 0.7 : (Math.random() - 0.5) * 6; p.speed = pass ? 7.5 : 6.5; }
      else { p.tz += (pass ? 12 : 4) * YD * d; p.speed = 6; }
    }
    const c = this.people[this.carrier];
    for (let i = 0; i < 11; i++) {
      const p = this.people[def + i];
      p.tx = c.tx + (Math.random() - 0.5) * (p.role === 'dl' ? 3 : 8); p.tz = end + (Math.random() - 0.3) * 3 * d; p.speed = p.role === 'dl' ? 4.5 : 6.5;
    }
    for (let i = 22; i < 26; i++) { const p = this.people[i]; if (i !== 22) p.tz = end; p.speed = 3.5; }
  }

  // after the whistle: the ball where the carrier was stopped, a first down or the ball over after four
  spot() {
    const mich = this.mich, gain = this.gain;
    // (short of the goal line: the touchdowns are the real game's, game-day-games.js)
    this.line = Math.max(-45, Math.min(45, this.line + gain * this.dir));
    this.toGo -= gain;
    const first = this.toGo <= 0;
    this.down = first ? 1 : this.down + 1;
    if (first) this.toGo = 10;
    const punt = this.down > 4 || Math.abs(this.line) >= 45;
    if (punt) { this.mich = !this.mich; this.dir = -this.dir; this.line = -25 * this.dir; this.down = 1; this.toGo = 10; }
    this.onPlay?.({ mich, pass: this.pass, gain, first: first && !punt, punt, down: this.down, toGo: this.toGo, line: this.line });
  }

  // after a real score (game-day.js): the other side gets the ball, on its own 25 after the kickoff
  scored(mich) {
    this.mich = !mich; this.dir = this.mich ? 1 : -1; this.line = -25 * this.dir; this.down = 1; this.toGo = 10;
    this.phase = 'huddle'; this.t = 0;
    this.lineUp(false);
  }

  // `on`: football's being played (not at halftime, before kickoff or after the final whistle)
  update(dt, elapsed, on) {
    this.mesh.visible = on;
    if (!on) return;
    this.t += dt;
    if (this.phase === 'huddle' && this.t > 6) { this.phase = 'set'; this.t = 0; this.lineUp(false); }
    else if (this.phase === 'set' && this.t > 4) { this.phase = 'play'; this.t = 0; this.runPlay(); }
    else if (this.phase === 'play' && this.t > 4.5) { this.phase = 'huddle'; this.t = 0; this.spot(); for (const p of this.people) { p.speed = 2; p.tz += (Math.random() - 0.5) * 3; p.tx += (Math.random() - 0.5) * 3; } }
    for (let i = 0; i < this.people.length; i++) {
      const p = this.people[i], dx = p.tx - p.x, dz = p.tz - p.z, dist = Math.hypot(dx, dz);
      const go = Math.min(dist, p.speed * dt), moving = dist > 0.05;
      if (moving) { p.x += (dx / dist) * go; p.z += (dz / dist) * go; }
      const h = moving && dist > 0.4 ? Math.atan2(dx, dz) : p.face > 0 ? 0 : Math.PI;
      p.h += ((h - p.h + Math.PI * 3) % (Math.PI * 2) - Math.PI) * Math.min(1, dt * 8);
      const [wx, wz] = this.world(p.x, p.z);
      const lift = moving && dist > 0.4 ? Math.abs(Math.sin(elapsed * 9 + p.bob)) * 0.12 : 0;
      this.q.setFromAxisAngle(this.up, p.h + this.r);
      this.m.compose(this.v.set(wx, this.y + lift, wz), this.q, this.one);
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose?.();
  }
}
