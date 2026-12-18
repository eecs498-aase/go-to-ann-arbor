// Full models for the nearest remote players (design.md §5.4, milestone M2): the game's own person, car, bike,
// helicopter and kayak, built by the same controllers.js factories the local player uses, posed from the smoothed
// frames each frame. Players further away (and planes, motorboats and trains) keep the light stand-ins in
// remote-players.js. Nothing here is a collider: remote players stay ghosts.
//
// Two things a factory does for the local player must not happen for a remote one:
// - It adds real lights (headlights). Any change in the number of lights in the scene makes the renderer rebuild the
//   shader of every lit material in the city (over a hundred programs), on every join, leave or change of vehicle:
//   long freezes that crash the page on laptops. Remote vehicles keep their glowing lamp materials and no lights.
// - A car is painted through the player's own paint slot (controllers.js paintSlot), whose material is shared: built
//   with it, a remote car would repaint the player's own car. Each remote player gets a slot of their own.

import { PersonCrowd, PersonRig } from '../pedestrians.js';

const MAX_WALKERS = 16;
const SLOT_BASE = 10000; // remote players' paint slots, well clear of the game's own (controllers.js paintSlots)
const FULL = new Set(['person', 'golf', 'fishing', 'swing', 'car', 'cyclist', 'helicopter', 'kayak']);
const kindOf = (mode) => (mode === 'golf' || mode === 'fishing' || mode === 'swing' ? 'person' : mode);

export const hasFullModel = (mode) => FULL.has(mode);

export function createRemoteModels({ scene, controllerManager: cm }) {
  // one crowd draws every remote walker (each with its own rig), as the town's pedestrians are drawn
  const walkers = new PersonCrowd(MAX_WALKERS, { farDistance: Infinity });
  walkers.meshes.forEach((m) => { m.name = 'RemoteWalkers'; scene.add(m); });
  const ground = (owner, x, z) => owner.personFloor(x, z);

  function carLook(look) {
    const c = look?.car;
    return c && typeof c.kind === 'string' && Number.isFinite(c.hex) ? { kind: c.kind, hex: c.hex, style: Number.isFinite(c.style) ? c.style : 0 } : { ...cm.carLook, hex: parseInt(String(look?.color || '#4fa3ff').slice(1), 16) || 0x4fa3ff };
  }

  function build(mode, look, id) {
    const kind = kindOf(mode);
    if (kind === 'person') {
      return { kind, rig: new PersonRig({ seed: 1.3 + id * 0.731, scale: 0.96 + (id % 5) * 0.02, girth: 1, hair: 0.2 }), placed: false, extras: [] };
    }
    const before = new Set(scene.children);
    // the factories, run as the controller manager but with this player's own paint slot
    const maker = Object.create(cm, { paintSlot: { value: SLOT_BASE + id, writable: true, configurable: true } });
    let e;
    try {
      if (kind === 'car') e = cm.createCarEntity.call(maker, carLook(look));
      else if (kind === 'cyclist') e = cm.createCyclistEntity.call(maker);
      else if (kind === 'helicopter') e = cm.createHelicopterEntity.call(maker);
      else if (kind === 'kayak') e = cm.createKayakEntity.call(maker);
    } catch (err) {
      console.warn('[multiplayer] could not build a', kind, 'for a remote player', err);
      for (const c of scene.children.filter((c) => !before.has(c))) c.removeFromParent();
      return null;
    }
    // whatever the factory put in the scene (the body, a rider's crowd, a helmet, earbuds) goes when this does
    const extras = scene.children.filter((c) => !before.has(c));
    // no real lights (see the top of this file), taken out before the scene is drawn again
    const lights = [];
    for (const root of [e?.mesh, ...extras]) root?.traverse((o) => { if (o.isLight) lights.push(o); });
    for (const l of lights) { l.target?.removeFromParent(); l.removeFromParent(); }
    if (e?.mesh && !extras.includes(e.mesh)) { scene.add(e.mesh); extras.push(e.mesh); }
    if (e?.earbuds) e.earbuds.visible = false;
    return { kind, entity: e, extras, phase: 0, spin: 0 };
  }

  function dispose(model) {
    if (!model) return;
    for (const o of model.extras) o.removeFromParent();
  }

  // s: the smoothed state (x, y, z, yaw, pitch, roll, speed); distance: from the camera
  function pose(model, s, dt, distance) {
    if (model.kind === 'person') {
      const r = model.rig;
      if (!model.placed || Math.hypot(r.x - s.x, r.z - s.z) > 20) { r.reset(s.x, s.z, s.yaw, ground, cm); model.placed = true; }
      const air = Math.max(0, s.y - cm.personFloor(s.x, s.z) - 0.3);
      r.update(dt, s.x, s.z, s.yaw, ground, cm, air);
      walkers.add(r, distance);
      return;
    }
    const e = model.entity, mesh = e.mesh;
    mesh.visible = true;
    mesh.position.set(s.x, s.y, s.z);
    mesh.rotation.set(0, s.yaw, 0);
    model.spin += dt * s.speed;
    if (model.kind === 'helicopter') {
      e.tiltPivot?.rotation.set(s.pitch, 0, s.roll);
      if (e.mainRotorPivot) e.mainRotorPivot.rotation.y += dt * 38;
      if (e.tailRotorPivot) e.tailRotorPivot.rotation.x += dt * 60;
    } else if (model.kind === 'cyclist') {
      if (e.leanPivot) e.leanPivot.rotation.z = s.roll;
      model.phase += dt * s.speed * 1.4;
      if (e.crankPivot) e.crankPivot.rotation.x = -model.phase;
    } else if (model.kind === 'car') {
      for (const w of e.wheels || []) if (w?.rotation) w.rotation.x = model.spin / (e.wheelRadius || 0.35);
    }
    mesh.updateMatrixWorld(true);
    // riders: posed on the frame the same way the local player's are (controllers.js update)
    if (model.kind === 'cyclist' && e.riderRig) {
      e.riderRig.ride(e.leanPivot, model.phase, e.bikeFrame);
      e.riderCrowd.begin(); e.riderCrowd.add(e.riderRig, 0); e.riderCrowd.end();
      if (e.helmet && e.riderRig.headQuaternion) {
        e.helmet.quaternion.copy(e.riderRig.headQuaternion);
        e.helmet.position.set(0, 0.175, -0.012).applyQuaternion(e.helmet.quaternion).add(e.riderRig.headPosition);
        e.helmet.updateMatrixWorld(true);
      }
    } else if (model.kind === 'kayak' && e.paddlerRig) {
      e.paddlerRig.paddle(e.tiltPivot, e.seat, e.hands, e.twist, false);
      e.paddlerCrowd.begin(); e.paddlerCrowd.add(e.paddlerRig, 0); e.paddlerCrowd.end();
    }
  }

  return {
    build, dispose, pose, kindOf,
    begin() { walkers.begin(); },
    end() { walkers.end(); },
    destroy() { walkers.meshes.forEach((m) => m.removeFromParent()); }
  };
}
