import * as THREE from 'three/webgpu';
import { Fn, float, vec3, abs, sin, floor, max, mix, uniform, positionLocal, instancedBufferAttribute, attribute } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { STADIUM, radiiAt, AISLE_IN, CONCOURSE } from './stadium-shape.js';
import { TIER } from './device-tier.js';

// Game Day's crowd in the Big House (game-day.js): a fan on every seat or so of the bowl's rows, between the aisles,
// mostly in maize and blue, the visitors in their colours in a corner of the south end. One instanced mesh of plain
// shapes (a body, a head), so tens of thousands cost one draw. They move in the vertex shader: a little sway, the
// wave running round the bowl (`wave`), and jumping as one when Michigan scores (`cheer`).

const TAU = Math.PI * 2;
const MAIZE = 0xffcb05, BLUE = 0x00274c;
const SKIN = [0xf1c9a5, 0xd9a47c, 0xa8714a, 0x7a4a2c, 0x5a3622];

// the fan: legs and body as one box, a head; `part` 1 on the head (its colour is skin, the rest the shirt's)
function fanGeometry() {
  const body = new THREE.BoxGeometry(0.44, 1.32, 0.3).translate(0, 0.66, 0);
  const head = new THREE.BoxGeometry(0.22, 0.24, 0.22).translate(0, 1.47, 0);
  for (const [g, p] of [[body, 0], [head, 1]]) {
    g.deleteAttribute('uv');
    g.setAttribute('part', new THREE.Float32BufferAttribute(new Array(g.attributes.position.count).fill(p), 1));
  }
  return mergeGeometries([body, head]);
}

export class StadiumCrowd {
  // `seatAt(x, z)`: the stands' height there; `away`: the visitors' colours [shirt, other]; `keepClear`: { x, z } (the
  // player's seat and round it): whether (x, z) is left empty
  constructor({ seatAt, away = [0x9a1b2f, 0xffffff], keepClear }) {
    const phone = TIER.name === 'phone' || TIER.name === 'slow';
    const ROW = phone ? 1.5 : 1.25, SEAT = phone ? 1.25 : 1.05;
    const pos = [], aux = [], col = [], skin = [];
    const c = new THREE.Color();
    let n = 0;
    for (let k = 0; k < 360; k++) {
      const a0 = (k / 360) * TAU, [rIn, rOut] = radiiAt(a0);
      const s0 = rIn + AISLE_IN + 0.7, s1 = rOut - CONCOURSE - 0.5;
      // the visitors: the south end's south-west corner (round the angle a half-pi turned)
      const visitors = a0 > 1.75 && a0 < 2.15;
      for (let r = s0; r < s1; r += ROW) {
        // seats along this row, in this degree of the bowl (staggered row to row)
        const arc = (TAU / 360) * r, m = Math.max(1, Math.round(arc / SEAT));
        for (let i = 0; i < m; i++) {
          const a = a0 + ((i + 0.5 + ((r / ROW) % 2) * 0.25) / m) * (TAU / 360);
          // the aisles, every 22 m or so round the bowl
          if (((a * r) % 22 + 22) % 22 < 1.3) continue;
          const x = STADIUM.cx + Math.cos(a) * r, z = STADIUM.cz + Math.sin(a) * r;
          if (keepClear?.(x, z)) continue;
          const y = seatAt(x, z);
          if (y == null || !Number.isFinite(y)) continue;
          const seed = (Math.sin(n * 12.9898 + k * 78.233) * 43758.5453) % 1, u = Math.abs(seed);
          pos.push(x, y, z, 0.9 + u * 0.18);
          aux.push(a, u);
          c.set(visitors ? (u < 0.7 ? away[0] : away[1]) : u < 0.5 ? MAIZE : u < 0.8 ? BLUE : u < 0.9 ? 0xf4f4f0 : u < 0.95 ? 0x7d8288 : 0x1d1f23);
          col.push(c.r, c.g, c.b);
          c.set(SKIN[Math.floor(((u * 97) % 1) * SKIN.length)]);
          skin.push(c.r, c.g, c.b);
          n++;
        }
      }
    }
    this.count = n;
    const geo = fanGeometry();
    this.wave = uniform(-10);   // the wave's crest, its angle round the bowl (far off when there's none)
    this.cheer = uniform(0);    // 0 to 1: how much they're all jumping
    this.time = uniform(0);
    const at = new THREE.InstancedBufferAttribute(new Float32Array(aux), 2);
    const shirt = new THREE.InstancedBufferAttribute(new Float32Array(col), 3);
    const face = new THREE.InstancedBufferAttribute(new Float32Array(skin), 3);
    const material = new THREE.MeshStandardNodeMaterial({ roughness: 0.9 });
    const seat = instancedBufferAttribute(at);
    material.colorNode = mix(instancedBufferAttribute(shirt), instancedBufferAttribute(face), attribute('part', 'float'));
    material.positionNode = Fn(() => {
      const a = seat.x, u = seat.y;
      // how near the crest is (round the bowl either way)
      const d = a.sub(this.wave), w = abs(d.sub(floor(d.div(TAU).add(0.5)).mul(TAU)));
      const up = max(float(0), float(1).sub(w.div(0.2))).mul(0.75);
      const jump = abs(sin(this.time.mul(8.5).add(u.mul(40)))).mul(0.32).mul(this.cheer);
      const sway = sin(this.time.mul(1.4).add(u.mul(25))).mul(0.025);
      return positionLocal.add(vec3(0, up.add(jump).add(sway), 0));
    })();
    const mesh = this.mesh = new THREE.InstancedMesh(geo, material, n);
    const mat = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const x = pos[i * 4], y = pos[i * 4 + 1], z = pos[i * 4 + 2], s = pos[i * 4 + 3];
      // facing the field
      q.setFromAxisAngle(v.set(0, 1, 0), Math.atan2(STADIUM.cx - x, STADIUM.cz - z));
      mat.compose(v.set(x, y, z), q, sc.set(s, s, s));
      mesh.setMatrixAt(i, mat);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.name = 'Game Day crowd';
    mesh.updateMatrixWorld(true);
    this.waveT = -1;
  }

  // Each frame: `elapsed` the clock; `cheering` 0..1
  update(dt, elapsed, cheering) {
    this.time.value = elapsed % 1000;
    this.cheer.value += (cheering - this.cheer.value) * Math.min(1, dt * 4);
    if (this.waveT >= 0) {
      this.waveT += dt;
      // twice round the bowl in about 22 s, then it dies out
      this.wave.value = this.waveStart + this.waveT * 0.57;
      if (this.waveT > 22) { this.waveT = -1; this.wave.value = -10; }
    }
  }
  // the wave, starting `from` an angle (where the player is: it comes round to them)
  startWave(from) {
    if (this.waveT >= 0) return;
    this.waveT = 0;
    this.waveStart = from - 1.2;
  }
  get waving() { return this.waveT >= 0; }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose?.();
  }
}

export const AWAY = {
  wmu: [0x6c4023, 0xf1c400], oklahoma: [0x841617, 0xfdf9d8], utep: [0xff8200, 0x041e42], iowa: [0x111111, 0xffcd00],
  pennstate: [0x041e42, 0xffffff], indiana: [0x990000, 0xffffff], msu: [0x18453b, 0xffffff], ucla: [0x2d68c4, 0xf2a900]
};
