// Just enough of three.js for paintball.js to build its guns, balls and splats without WebGL
class Vec { constructor() { this.x = 0; this.y = 0; this.z = 0; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } }
export class Object3D {
  constructor() { this.position = new Vec(); this.rotation = new Vec(); this.scale = new Vec().set(1, 1, 1); this.children = []; this.parent = null; this.visible = true; }
  add(o) { o.parent = this; this.children.push(o); return this; }
  removeFromParent() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); this.parent = null; return this; }
}
export class Group extends Object3D {}
export class Scene extends Object3D {}
export class Mesh extends Object3D { constructor(geometry, material) { super(); this.geometry = geometry; this.material = material; } }
class Geometry { constructor(...args) { this.args = args; } rotateX() { return this; } }
export class BoxGeometry extends Geometry {}
export class CylinderGeometry extends Geometry {}
export class SphereGeometry extends Geometry {}
class Material { constructor(opts = {}) { Object.assign(this, opts); } }
export class MeshStandardMaterial extends Material {}
export class MeshBasicMaterial extends Material {}
