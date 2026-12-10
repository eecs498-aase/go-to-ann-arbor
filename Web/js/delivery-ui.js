import * as THREE from 'three/webgpu';
import { DELIVERY_PICKUP, DELIVERY_DESTINATIONS } from './delivery-data.js';
import { createDeliverySystem } from './delivery-system.js';

export function createDeliveryUI({ scene, cm, map, groundHeight }) {
  const pickup = { ...DELIVERY_PICKUP, y: groundHeight(DELIVERY_PICKUP.x, DELIVERY_PICKUP.z) };
  const destinations = DELIVERY_DESTINATIONS.map(d => ({ ...d, y: groundHeight(d.x, d.z) }));
  const system = createDeliverySystem({ pickup, destinations });
  const root = document.createElement('section');
  root.id = 'delivery-panel'; root.setAttribute('aria-label', 'Food delivery');
  root.innerHTML = `<div class="delivery-eyebrow">ANN ARBOR FOOD DELIVERY · FIRST ROUTE</div>
    <h2>Joe's Pizza</h2><p class="delivery-objective"></p>
    <p class="delivery-progress"></p><p class="delivery-hint"></p>
    <p class="delivery-result" role="status" aria-live="polite"></p>
    <div class="delivery-actions"><button type="button" data-delivery="action">Start delivery [P]</button>
    <button type="button" data-delivery="cancel" hidden>Cancel</button>
    <button type="button" data-delivery="find">Find pickup on map</button></div>
    <small>Orders last for this session. Deliver by car, bike, or on foot.</small>`;
  document.body.appendChild(root);
  const objective = root.querySelector('.delivery-objective'), progress = root.querySelector('.delivery-progress');
  const hint = root.querySelector('.delivery-hint'), result = root.querySelector('.delivery-result');
  const action = root.querySelector('[data-delivery="action"]'), cancel = root.querySelector('[data-delivery="cancel"]');
  const find = root.querySelector('[data-delivery="find"]');
  const ring = new THREE.Mesh(new THREE.RingGeometry(2.7, 3.2, 40), new THREE.MeshBasicMaterial({ color: 0xffc857, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.name = 'DeliveryObjective'; scene.add(ring);
  function player() {
    const e = cm.getActiveEntity(), p = cm.entities.person, mode = cm.activeMode;
    const car = cm.entities.car, kind = cm.carLook?.kind;
    const supported = !p.onBus && (mode === 'person' || mode === 'cyclist' ||
      (mode === 'car' && !car.machine && kind !== 'train' && (!car.bike || ['bicycle', 'ebike'].includes(kind))));
    const speed = e.speed;
    const horizontalSpeed = mode === 'car' ? Math.hypot(Math.sin(e.heading) * speed + (e.vx ?? 0), Math.cos(e.heading) * speed + (e.vz ?? 0)) : Math.abs(speed);
    const focused = document.activeElement;
    const typing = focused && (['INPUT', 'TEXTAREA', 'SELECT'].includes(focused.tagName) || focused.isContentEditable);
    const modal = [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].some(el => !el.classList.contains('hidden') && !el.hidden && getComputedStyle(el).visibility !== 'hidden' && el.getClientRects().length);
    return { x: e.position.x, y: e.position.y, z: e.position.z, horizontalSpeed, supported,
      grounded: !e.airborne && !e.tumble && !p.fallen && !p.chute && !e.jumping && !p.swimming && Math.abs(e.position.y - groundHeight(e.position.x, e.position.z)) < 3,
      interactionBlocked: !!(typing || map.isFullMapOpen || modal || document.querySelector('.popover:popover-open') || p.golf || p.fishing || p.sitting || p.swing) };
  }
  const duration = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
  const put = (el, text) => { if (el.textContent !== text) el.textContent = text; };
  let previousTarget = null;
  function render() {
    root.hidden = map.isFullMapOpen;
    const p = player(); system.update(p);
    const s = system.snapshot(), at = s.target, reason = system.eligibility(p);
    put(objective, s.status === 'active' ? `Deliver to ${at.name}` : "Pick up at Joe's Pizza");
    const distance = Math.round(Math.hypot(p.x - at.x, p.z - at.z));
    put(progress, `${distance} m straight-line${s.status === 'active' ? ` · ${duration(s.elapsedSeconds)} elapsed` : ''}`);
    put(hint, s.status === 'result' ? 'Dismiss the result, then return for another order.' : reason || (s.status === 'active' ? 'You have arrived. Deliver your order.' : 'Ready for your next delivery.'));
    const r = s.result;
    put(result, r ? r.outcome === 'completed' ? `Delivered to ${r.destination.name} in ${duration(r.elapsedSeconds)}!` : r.reason : '');
    put(action, s.status === 'result' ? 'Dismiss result [P]' : s.status === 'active' ? 'Deliver order [P]' : 'Start delivery [P]');
    action.disabled = s.status !== 'result' && !!reason;
    cancel.hidden = s.status !== 'active';
    put(find, s.status === 'active' ? 'Find destination on map' : 'Find pickup on map');
    ring.position.set(at.x, at.y + 0.15, at.z);
    if (previousTarget !== at.id) { map.deliveryObjective = at; map.queueFullMap(); previousTarget = at.id; }
  }
  function act() {
    const p = player(); system.update(p);
    const s = system.snapshot();
    if (s.status === 'result') system.dismiss();
    else if (s.status === 'active') system.deliver(p);
    else system.start(p);
    render();
  }
  const onCancel = () => { system.cancel('Delivery canceled by you'); render(); };
  const onFind = () => {
    const at = system.snapshot().target;
    map.waypoint = { x: at.x, z: at.z, name: at.name };
    map.toggleFullMap(true);
    map.viewCenterX = at.x; map.viewCenterZ = at.z; map.viewZoom = Math.max(map.viewZoom, 1.6); map.queueFullMap();
  };
  const onKey = e => {
    if (e.code !== 'KeyP' || e.repeat || e.metaKey || e.ctrlKey || e.altKey || player().interactionBlocked) return;
    e.preventDefault(); act();
  };
  const onVisibility = () => system.setVisible(!document.hidden);
  action.addEventListener('click', act); cancel.addEventListener('click', onCancel); find.addEventListener('click', onFind);
  window.addEventListener('keydown', onKey); document.addEventListener('visibilitychange', onVisibility); onVisibility(); render();
  return {
    update: render,
    cancel(reason) { system.cancel(reason); render(); },
    reset() { system.reset(); render(); },
    dispose() { window.removeEventListener('keydown', onKey); document.removeEventListener('visibilitychange', onVisibility); root.remove(); ring.removeFromParent(); ring.geometry.dispose(); ring.material.dispose(); map.deliveryObjective = null; }
  };
}
