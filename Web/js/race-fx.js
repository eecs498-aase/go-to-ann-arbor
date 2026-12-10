// Street Races: the meshes and effects (feat-races/design.md §4.1, §7.1). Built in code: no models, no textures.
// The glowing circle: ONE mesh (a flat ring with a faint column of light over it), laid on the ground and moved to
// whichever race spot is nearest, drawn only within SHOW_M of it. Its glow and pulse are in the shader (the clock node),
// so nothing is written per frame but the mesh's place, and only when the nearest spot changes.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { attribute, float, vec3, sin, time, length, positionLocal, smoothstep } from 'three/tsl';
import { groundHeight } from './terrain.js';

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

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
