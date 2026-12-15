import * as THREE from 'three/webgpu';
import { downtownCourse, TimeTrialRun, inStartArea, trialGate, trialDirection, trialStartCue, readTrialRecords, trialRecordPayload, formatTrialTime } from './time-trial-rules.js';

const categoryName = (category) => category === 'car' ? 'Car' : 'Bicycle';
const point = (entity) => ({ x: entity.position.x, y: entity.position.y, z: entity.position.z });
const groundTolerance = 2.5;

export function createTimeTrial({ controller, scene, camera, canvas, ground, busy, stageVehicle,
  onResults, saveRecords, saved, notify, cue, map, clock = () => performance.now() }) {
  const course = downtownCourse;
  let records = readTrialRecords(saved, course);
  let run = null;
  let vehicle = null;
  let vehicleSetup = null;
  let placement = 0;

  const hud = document.getElementById('trial-hud');
  const status = document.getElementById('trial-status');
  const timer = document.getElementById('trial-timer');
  const start = document.getElementById('trial-start');
  const quit = document.getElementById('trial-quit');
  const dismiss = document.getElementById('trial-dismiss');
  const arrow = document.getElementById('trial-arrow');
  const countdown = document.getElementById('trial-countdown');
  const results = document.getElementById('trial-results');
  const resultTime = document.getElementById('trial-result-time');
  const resultBest = document.getElementById('trial-result-best');
  const resultTitle = document.getElementById('trial-result-title');
  const retry = document.getElementById('trial-retry');
  const retryMessage = document.getElementById('trial-retry-message');
  const done = document.getElementById('trial-done');
  const mapAction = document.getElementById('trial-map-action');
  const mapFind = document.getElementById('trial-map-find');
  const mapText = document.getElementById('trial-map-text');
  const events = new AbortController();

  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshBasicNodeMaterial({ color: 0xffda58 });
  const frame = new THREE.Group();
  frame.name = 'Time trial gate';
  const beam = new THREE.Mesh(geometry, material);
  const left = new THREE.Mesh(geometry, material);
  const right = new THREE.Mesh(geometry, material);
  const checkpointPad = new THREE.Mesh(geometry, material);
  frame.add(left, right, beam, checkpointPad);
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 768;
  signCanvas.height = 192;
  const signInk = signCanvas.getContext('2d');
  signInk.fillStyle = '#ffda58';
  signInk.fillRect(0, 0, 768, 192);
  signInk.fillStyle = '#10243b';
  signInk.fillRect(8, 8, 752, 176);
  signInk.textAlign = 'center';
  signInk.fillStyle = '#ffda58';
  signInk.font = 'bold 78px system-ui';
  signInk.fillText('TIME TRIAL', 384, 93);
  signInk.fillStyle = '#fff';
  signInk.font = 'bold 35px system-ui';
  signInk.fillText('MAIN STREET LOOP  ·  START', 384, 155);
  const signTexture = new THREE.CanvasTexture(signCanvas);
  signTexture.colorSpace = THREE.SRGBColorSpace;
  const signGeometry = new THREE.PlaneGeometry(10, 2.5);
  const signMaterial = new THREE.MeshBasicNodeMaterial({ map: signTexture, toneMapped: false });
  const startSign = new THREE.Group();
  startSign.position.y = 6.7;
  for (const side of [-1, 1]) {
    const face = new THREE.Mesh(signGeometry, signMaterial);
    face.rotation.y = side < 0 ? Math.PI : 0;
    face.position.z = side * 0.02;
    startSign.add(face);
  }
  frame.add(startSign);
  frame.visible = false;
  scene.add(frame);
  const guidance = new THREE.Group();
  const paint = new THREE.MeshBasicNodeMaterial({ color: 0xffda58, transparent: true, opacity: 0.88 });
  const guides = Array.from({ length: 32 }, () => new THREE.Mesh(geometry, paint));
  guidance.add(...guides);
  guidance.visible = false;
  scene.add(guidance);
  let paintedLeg;
  const screen = new THREE.Vector3();

  function paintRoute(leg) {
    if (paintedLeg === leg) return;
    paintedLeg = leg;
    const { x, z, halfWidth: w, halfLength: l } = course.start;
    const path = leg?.path || [[x - w, z + l], [x - w, z - l], [x + w, z - l], [x + w, z + l], [x - w, z + l]];
    let index = 0;
    for (let i = 1; i < path.length; i++) {
      const [ax, az] = path[i - 1], [bx, bz] = path[i];
      const dx = bx - ax, dz = bz - az;
      const count = Math.ceil(Math.hypot(dx, dz) / (leg ? 12 : 3));
      for (let j = 0; j < count && index < guides.length; j++) {
        const t = (j + 0.5) / count;
        const px = ax + dx * t, pz = az + dz * t;
        const mesh = guides[index++];
        const y = ground(px, pz);
        mesh.visible = Number.isFinite(y);
        mesh.position.set(px, y + (leg ? 0.34 : 0.18), pz);
        mesh.rotation.y = Math.atan2(dx, dz);
        mesh.scale.set(leg ? 0.65 : 0.58, 0.08, leg ? 2.2 : Math.hypot(dx, dz) / count + 0.1);
      }
    }
    for (; index < guides.length; index++) guides[index].visible = false;
  }

  const active = () => run?.state === 'countdown' || run?.state === 'running';
  const locked = () => run?.state === 'countdown' || results.open;
  const nearStart = () => {
    const p = controller.getActiveEntity().position;
    return Math.hypot(p.x - course.start.x, p.z - course.start.z) < 48;
  };

  function eligibleVehicle() {
    const mode = controller.activeMode;
    const entity = controller.getActiveEntity();
    return mode === 'cyclist' || (mode === 'car' && controller.carLook?.kind === 'sports'
      && !entity.train && !entity.bike && !entity.machine && !entity.trailer && !entity.lifted);
  }

  function startReason() {
    const entity = controller.getActiveEntity();
    if (!eligibleVehicle()) return 'Use the yellow sports car or a bicycle';
    if (!inStartArea(course, entity.position)) return 'Stop inside the yellow start box on Main';
    if (Math.abs(entity.speed) > 0.45 || Math.hypot(entity.vx || 0, entity.vz || 0) > 0.6) return 'Stop at the start line';
    if (Math.cos(entity.heading - course.start.heading) < 0.8) return 'Face north toward Liberty';
    if (entity.airborne || entity.tumble || !onStreet(entity.position)) return 'Settle the vehicle on the road';
    if (busy()) return 'Close the current activity to start';
    return '';
  }

  function onStreet(position) {
    const y = ground(position.x, position.z);
    return Number.isFinite(y) && Math.abs(y - position.y) <= groundTolerance;
  }

  function begin() {
    if (active() || results.open || !nearStart() || startReason()) return false;
    const p = controller.getActiveEntity().position;
    if ((Math.abs(p.z - course.start.z) > 0.35 || Math.abs(p.x - course.start.x) > 0.35) && !stageVehicle(course)) {
      notify('The start slot is blocked. Wait for it to clear.', 3);
      return false;
    }
    vehicle = controller.getActiveEntity();
    vehicleSetup = controller.carLook;
    placement = controller.placementRevision || 0;
    controller.resetInput();
    vehicle.speed = 0;
    if ('vx' in vehicle) vehicle.vx = vehicle.vz = 0;
    if (vehicle.nos) {
      vehicle.nos.on = 0;
      vehicle.nos.wanted = false;
    }
    run = new TimeTrialRun(course, controller.activeMode, point(vehicle), clock(), ground);
    return true;
  }

  function invalidate(reason) {
    if (!active()) return false;
    run.end(reason);
    controller.resetInput();
    notify(reason, 3);
    return true;
  }

  function closeResults() {
    if (!results.open) return;
    results.close();
    onResults(false);
  }

  function retryRun() {
    const category = run?.category;
    if (controller.activeMode !== category || !eligibleVehicle() || !stageVehicle(course)) {
      retryMessage.textContent = 'The start is blocked. Try again when it clears.';
      retryMessage.hidden = false;
      return;
    }
    closeResults();
    if (!begin()) notify(startReason() || 'The start is blocked.', 3);
  }

  function finish() {
    const previous = records[run.category];
    const newBest = previous === undefined || run.elapsed < previous;
    if (newBest && Number.isFinite(run.elapsed) && run.elapsed > 0) {
      records = { ...records, [run.category]: run.elapsed };
      saveRecords(trialRecordPayload(course, records));
    }
    if (map.isFullMapOpen) map.toggleFullMap(false);
    vehicle.speed = 0;
    if ('vx' in vehicle) vehicle.vx = vehicle.vz = 0;
    resultTitle.textContent = newBest ? 'New personal best' : 'Time trial complete';
    resultTime.textContent = formatTrialTime(run.elapsed);
    resultBest.textContent = formatTrialTime(records[run.category]);
    done.textContent = run.category === 'car' ? 'Back to driving' : 'Back to riding';
    retryMessage.hidden = true;
    results.showModal();
    onResults(true);
    retry.focus();
  }

  function guardRun() {
    if (controller.activeMode !== run.category || controller.getActiveEntity() !== vehicle || !eligibleVehicle()
        || (run.category === 'car' && controller.carLook !== vehicleSetup)) {
      invalidate('Vehicle changed. Attempt ended.');
    } else if ((controller.placementRevision || 0) !== placement) {
      invalidate('Position reset. Attempt ended.');
    }
  }

  function drawGate(secondCamera) {
    const timing = active();
    const leg = timing ? course.legs[run.next] : null;
    const target = leg ? trialGate(leg) : course.start;
    const direction = leg && trialDirection(leg, vehicle.position);
    const entity = controller.getActiveEntity();
    const insideStart = !timing && inStartArea(course, entity.position);
    const startDistance = Math.hypot(entity.position.x - course.start.x, entity.position.z - course.start.z);
    const y = ground(target.x, target.z);
    const distance = Math.hypot(camera.position.x - target.x, camera.position.z - target.z);
    frame.visible = Number.isFinite(y) && distance < 155;
    startSign.visible = !timing;
    arrow.hidden = true;
    guidance.visible = timing || startDistance < 155;
    arrow.classList.toggle('trial-start-marker', !timing);
    if (guidance.visible) paintRoute(leg);
    if (frame.visible) {
      const [fx, fz] = leg?.forward || [0, -1];
      const width = timing ? course.gateWidth * 2 : course.start.halfWidth * 2;
      frame.position.set(target.x, y, target.z);
      frame.rotation.y = Math.atan2(fx, fz);
      const height = timing ? 3 : 5.5;
      left.position.set(-width / 2, height / 2, 0);
      right.position.set(width / 2, height / 2, 0);
      left.scale.set(timing ? 0.2 : 0.38, height, 0.32);
      right.scale.copy(left.scale);
      beam.position.set(0, height, 0);
      beam.scale.set(width + 0.2, timing ? 0.18 : 0.48, 0.32);
      checkpointPad.visible = timing;
      checkpointPad.position.set(0, 0.17, 0);
      checkpointPad.scale.set(width, 0.04, course.gateDepth * 2);
      material.color.setHex(leg?.name === 'Finish' ? 0xffffff : 0xffda58);
    }
    if ((!timing && startDistance >= 155) || !Number.isFinite(y) || map.isFullMapOpen || results.open) return;
    camera.updateMatrixWorld();
    const aim = direction?.target || target;
    const aimY = ground(aim.x, aim.z);
    if (!Number.isFinite(aimY)) return;
    screen.set(aim.x, aimY + (timing ? 3.6 : 6.2), aim.z).project(camera);
    const rect = canvas.getBoundingClientRect();
    const width = secondCamera ? rect.width / 2 : rect.width;
    const behind = screen.z > 1;
    const fixedStart = !timing && (insideStart || behind || !Number.isFinite(screen.x) || !Number.isFinite(screen.y));
    const x = fixedStart ? 0 : Math.max(-0.83, Math.min(0.83, behind ? -screen.x : screen.x));
    const yi = fixedStart ? -0.05 : Math.max(-0.62, Math.min(timing ? 0.76 : 0.28, behind ? -0.1 : screen.y));
    arrow.style.left = `${rect.left + (x + 1) * width / 2}px`;
    arrow.style.top = `${rect.top + (1 - yi) * rect.height / 2}px`;
    const label = timing ? `${leg.turn && direction.text.startsWith('Right') ? '↱ ' + direction.text : leg.name === 'Finish' ? '🏁 Finish' : `Gate ${run.next + 1}`} · ${Math.round(Math.hypot(vehicle.position.x - aim.x, vehicle.position.z - aim.z))} m` : trialStartCue(course, entity.position, entity.heading);
    if (arrow.textContent !== label) arrow.textContent = label;
    arrow.hidden = false;
  }

  function drawHud(now) {
    const timing = active();
    const preview = !timing && !results.open && nearStart() && !busy();
    const ended = run?.state === 'ended' && Boolean(run.reason);
    const instruction = timing ? trialDirection(course.legs[run.next], vehicle.position).text : '';
    hud.hidden = (!timing && !preview && !ended) || map.isFullMapOpen;
    dismiss.hidden = !ended;
    start.hidden = !preview;
    quit.hidden = !timing;
    timer.hidden = !timing;
    const showGo = timing && run.state === 'running' && now - run.started < 650;
    countdown.hidden = !timing || (run.state !== 'countdown' && !showGo) || map.isFullMapOpen;
    if (!countdown.hidden) {
      const number = showGo ? 'GO' : String(Math.max(1, Math.ceil((run.releaseAt - now) / 1000)));
      if (countdown.textContent !== number) countdown.textContent = number;
    }
    if (!hud.hidden) {
      const category = timing ? run.category : controller.activeMode;
      const text = timing ? `${categoryName(category)} · ${run.next + 1}/${course.legs.length} · ${instruction}`
        : ended ? run.reason : startReason() || `${categoryName(category)} best · ${formatTrialTime(records[category])}`;
      if (status.textContent !== text) status.textContent = text;
      if (preview) start.disabled = Boolean(startReason());
      if (timing) timer.textContent = formatTrialTime(run.state === 'running' ? now - run.started : 0);
    }
    mapFind.hidden = timing;
    const mapLabel = timing ? `Quit trial · ${formatTrialTime(run.state === 'running' ? now - run.started : 0)}` : 'Set route to start';
    if (mapAction.textContent !== mapLabel) mapAction.textContent = mapLabel;
    const mapLabelText = timing ? `Gate ${run.next + 1} · ${instruction}` : ended ? run.reason : `Car ${formatTrialTime(records.car)} · Bike ${formatTrialTime(records.cyclist)}`;
    if (mapText.textContent !== mapLabelText) mapText.textContent = mapLabelText;
  }

  function update(secondCamera) {
    const now = clock();
    if (active()) {
      guardRun();
      if (active()) {
        const waiting = run.state === 'countdown';
        const previousGate = run.next;
        run.update(point(vehicle), now);
        if (waiting && run.state === 'running') {
          controller.resetInput();
          cue?.(vehicle.position);
        } else if (run.state === 'ended') {
          controller.resetInput();
          notify(run.reason, 3);
        } else if (run.state === 'finished') finish();
        else if (run.next > previousGate) {
          cue?.(vehicle.position);
          notify(`Checkpoint ${run.next} cleared`, 1.25);
        }
      }
    }
    drawHud(now);
    drawGate(secondCamera);
  }

  function waypoint() {
    if (active()) {
      invalidate('Time trial quit.');
      return;
    }
    map.waypoint = { ...course.start, name: course.name };
    map.renderFullMap();
  }

  for (const [element, callback] of [
    [mapFind, () => map.focusTrial(course.start)],
    [start, begin], [dismiss, () => { run = null; }], [quit, () => invalidate('Time trial quit.')], [mapAction, waypoint], [retry, retryRun], [done, closeResults],
  ]) element.addEventListener('click', callback, { signal: events.signal });

  window.addEventListener('keydown', (event) => {
    if (results.open) {
      event.stopImmediatePropagation();
      if (!event.isTrusted) event.preventDefault();
      else if (event.code === 'Escape') { event.preventDefault(); closeResults(); }
      else if (event.code === 'Enter' || event.code === 'Space') {
        event.preventDefault();
        if (!event.repeat && (document.activeElement === done || document.activeElement === retry)) document.activeElement.click();
      }
      return;
    }
    if (!event.isTrusted || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.code === 'Escape' && active() && (!event.target.matches?.('input, textarea') || map.isFullMapOpen)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      invalidate('Time trial quit.');
    } else if (event.code === 'KeyO' && !event.target.matches?.('input, textarea, [contenteditable]') && begin()) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, { capture: true, signal: events.signal });
  results.addEventListener('cancel', (event) => { event.preventDefault(); closeResults(); }, { signal: events.signal });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) invalidate('Time trial ended when the game lost visibility.');
  }, { signal: events.signal });
  window.addEventListener('pagehide', () => invalidate('Time trial interrupted.'), { signal: events.signal });

  return {
    active, locked, begin, update, invalidate,
    controllerAction() {
      if (!nearStart() || active() || busy()) return false;
      if (!begin()) notify(startReason(), 2.5);
      return true;
    },
    pad({ go, back, next, previous }) {
      if (back && active()) return invalidate('Time trial quit.');
      if (!results.open) return false;
      if (back) closeResults();
      else if (next || previous) (document.activeElement === retry ? done : retry).focus();
      else if (go && (document.activeElement === retry || document.activeElement === done)) document.activeElement.click();
      return true;
    },
    mapState: () => ({ course, next: active() ? run.next : null }),
    revealMap() {
      map.focusTrial?.(course.start);
      mapAction.focus();
    },
    snapshot: () => trialRecordPayload(course, records),
    restore(saved) {
      if (saved?.version !== 1 || saved.course !== course.id || saved.revision !== course.revision) return;
      const incoming = readTrialRecords(saved, course);
      for (const [mode, time] of Object.entries(incoming)) {
        if (records[mode] === undefined || time < records[mode]) records[mode] = time;
      }
      saveRecords(trialRecordPayload(course, records));
    },
    dispose() {
      closeResults();
      events.abort();
      frame.removeFromParent();
      guidance.removeFromParent();
      paint.dispose();
      signGeometry.dispose();
      signMaterial.dispose();
      signTexture.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}
