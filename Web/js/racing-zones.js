import * as THREE from 'three/webgpu';

const START_ZONE_RADIUS = 18;
const TRACK_EDGE_OFFSET = 7.5;
const TRACK_FORFEIT_DISTANCE = 9.5;

// Fixed, road-aligned half-mile course. Keeping these points in source means
// the course stays identical between sessions and does not depend on route search.
const FIXED_CENTRAL_ROUTE = [
  { x: 633.5, z: 492.4 },
  { x: 627.7, z: 197.9 },
  { x: 626.4, z: 145.6 },
  { x: 625.9, z: 119.3 },
  { x: 723.2666666666668, z: 117.09999999999998 },
  { x: 852.0786051886723, z: 115.09726295552613, gate: 'The Diag' },
  { x: 932.3, z: 113.85 },
  { x: 929.5056790783167, z: 36.02816233111969, gate: 'Michigan League' },
  { x: 927.8129860214973, z: -11.113339301300321 }
];

const pointSegment = (p, a, b) => {
  const dx = b.x - a.x, dz = b.z - a.z, d2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / d2));
  const x = a.x + dx * t, z = a.z + dz * t;
  return { x, z, d: Math.hypot(p.x - x, p.z - z), t, segment: a, next: b };
};

function routeMetrics(course) {
  const points = course.route;
  const cumulative = [0];
  for (let i = 1; i < points.length; i++) cumulative.push(cumulative[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z));
  return { points, cumulative, length: cumulative.at(-1), bounds: {
    minX: Math.min(...points.map((p) => p.x)), maxX: Math.max(...points.map((p) => p.x)),
    minZ: Math.min(...points.map((p) => p.z)), maxZ: Math.max(...points.map((p) => p.z))
  } };
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

function buildFixedCentralCourse() {
  const route = FIXED_CENTRAL_ROUTE.map((point) => ({ ...point }));
  const gates = route.flatMap((point, index) => point.gate ? [index] : []);
  const startPoint = { x: route[0].x, z: route[0].z };
  const finishPoint = { x: route.at(-1).x, z: route.at(-1).z };
  const course = {
    id: 'central-car-time-trial-fixed-half-mile-v1',
    name: 'Central Campus Car Time Trial',
    zone: startPoint,
    finish: { label: 'Finish zone' },
    route,
    gates,
    startPoint,
    finishPoint
  };
  const metrics = routeMetrics(course);
  course.distanceLabel = `about ${(metrics.length / 1609.344).toFixed(1)} mi`;
  course.landmarks = gates.map((index) => route[index].gate);
  return { ...course, ...metrics };
}

function mesh(geometry, material) {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = false;
  m.receiveShadow = false;
  return m;
}

function labelSprite(text, color) {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = color; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#07131d'; ctx.font = '900 58px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }));
  sprite.scale.set(8, 2, 1); sprite.renderOrder = 1004;
  return sprite;
}

function ribbonGeometry(course, ground, width, height) {
  const positions = [], indices = [], half = width / 2;
  for (let i = 0; i < course.points.length; i++) {
    const p = course.points[i], before = course.points[Math.max(0, i - 1)], after = course.points[Math.min(course.points.length - 1, i + 1)];
    const dx = after.x - before.x, dz = after.z - before.z, length = Math.hypot(dx, dz) || 1;
    const nx = -dz / length, nz = dx / length, y = ground(p.x, p.z) + height;
    positions.push(p.x + nx * half, y, p.z + nz * half, p.x - nx * half, y, p.z - nz * half);
    if (i) {
      const a = (i - 1) * 2, b = i * 2;
    indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  return geometry;
}

export class RacingZones {
  constructor({ scene, controllerManager, ground, audio, modeChanged, resetCamera }) {
    this.scene = scene;
    this.cm = controllerManager;
    this.ground = ground;
    this.audio = audio;
    this.modeChanged = modeChanged;
    this.resetCamera = resetCamera;
    this.courses = [buildFixedCentralCourse()];
    this.state = 'idle';
    this.course = null;
    this.dialog = null;
    this.elapsed = 0;
    this.countdown = 0;
    this.checkpoint = 0;
    this.blockedZone = null;
    this.raceRoute = null;
    this.exitButton = document.getElementById('race-exit');
    this.onExitClick = () => this.exitRace();
    this.onExitKey = (event) => {
      if (event.code !== 'Escape' || event.repeat || !['countdown', 'racing'].includes(this.state)) return;
      if (document.activeElement?.matches('input, textarea, select, [contenteditable="true"]')) return;
      event.preventDefault();
      this.exitRace();
    };
    this.exitButton?.addEventListener('click', this.onExitClick);
    window.addEventListener('keydown', this.onExitKey, true);
    this.trackGroup = new THREE.Group();
    this.trackGroup.name = 'RacingZones';
    scene.add(this.trackGroup);
    this.buildCourses();
    this.buildDialog();
  }

  buildCourses() {
    const startFill = new THREE.MeshBasicMaterial({ color: 0xffcb05, toneMapped: false, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false });
    const finishFill = new THREE.MeshBasicMaterial({ color: 0x45f09a, toneMapped: false, transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false });
    const startRing = new THREE.MeshBasicMaterial({ color: 0xffe34d, toneMapped: false });
    const finishRing = new THREE.MeshBasicMaterial({ color: 0x20ff92, toneMapped: false });
    const finishCheckLight = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    const finishCheckDark = new THREE.MeshBasicMaterial({ color: 0x101820, toneMapped: false });
    const routeGlow = new THREE.MeshBasicMaterial({ color: 0x00bfff, toneMapped: false, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthTest: false, depthWrite: false });
    const routeCore = new THREE.MeshBasicMaterial({ color: 0x73f2ff, toneMapped: false, side: THREE.DoubleSide, depthTest: false });
    const boundaryMat = new THREE.MeshBasicMaterial({ color: 0xffdd38, toneMapped: false, depthTest: false });
    const startMat = new THREE.MeshBasicMaterial({ color: 0xffcb05, toneMapped: false, side: THREE.DoubleSide, depthTest: false });
    const gatePostMat = new THREE.MeshBasicMaterial({ color: 0xf7fbff, toneMapped: false, depthTest: false });
    const gateMat = new THREE.MeshBasicMaterial({ color: 0x29dcff, toneMapped: false, depthTest: false });
    this.lines = [];
    this.gates = [];
    this.spectators = [];
    this.courseObjects = new Map();
    for (const course of this.courses) {
      const group = new THREE.Group();
      this.trackGroup.add(group);
      const startGround = this.ground(course.zone.x, course.zone.z);
      const startGroup = new THREE.Group(); startGroup.position.set(course.zone.x, startGround, course.zone.z); group.add(startGroup);
      // Keep the in-world start circle and floating label anchored to the exact same point as the map pin.
      // A translucent pad and narrow raised ring mark the full trigger radius without washing out nearby scenery.
      const startPad = mesh(new THREE.CylinderGeometry(START_ZONE_RADIUS, START_ZONE_RADIUS, 0.08, 64), startFill);
      startPad.position.y = 0.12; startPad.renderOrder = 1005; startGroup.add(startPad);
      const startHalo = mesh(new THREE.TorusGeometry(START_ZONE_RADIUS, 0.55, 8, 64), startRing);
      startHalo.rotation.x = Math.PI / 2; startHalo.position.y = 0.56; startHalo.renderOrder = 1006; startGroup.add(startHalo);
      const startLabel = labelSprite('START', '#ffcb05'); startLabel.position.y = 8; startLabel.scale.set(3.5, 0.9, 1); startLabel.renderOrder = 1007; startGroup.add(startLabel);

      const finishGroup = new THREE.Group(); finishGroup.position.set(course.finishPoint.x, this.ground(course.finishPoint.x, course.finishPoint.z), course.finishPoint.z); group.add(finishGroup);
      const finishPad = mesh(new THREE.CircleGeometry(14, 48), finishFill); finishPad.rotation.x = -Math.PI / 2; finishPad.position.y = 0.2; finishPad.renderOrder = 1002; finishGroup.add(finishPad);
      const finishHalo = mesh(new THREE.TorusGeometry(14, 0.6, 10, 64), finishRing); finishHalo.rotation.x = Math.PI / 2; finishHalo.position.y = 0.48; finishHalo.renderOrder = 1003; finishGroup.add(finishHalo);
      const finishLabel = labelSprite('FINISH', '#20ff92'); finishLabel.position.y = 7.4; finishLabel.scale.set(11, 2.75, 1); finishLabel.renderOrder = 1006; finishGroup.add(finishLabel);
      const end = course.points.at(-1), beforeEnd = course.points.at(-2);
      const finishYaw = Math.atan2(end.x - beforeEnd.x, end.z - beforeEnd.z);
      const finishArch = new THREE.Group(); finishArch.position.set(end.x, this.ground(end.x, end.z), end.z); finishArch.rotation.y = finishYaw; group.add(finishArch);
      const finishLeft = mesh(new THREE.BoxGeometry(0.8, 5.5, 0.8), finishRing); finishLeft.position.set(-7, 2.75, 0); finishLeft.renderOrder = 1004;
      const finishRight = mesh(new THREE.BoxGeometry(0.8, 5.5, 0.8), finishRing); finishRight.position.set(7, 2.75, 0); finishRight.renderOrder = 1004;
      const finishTop = mesh(new THREE.BoxGeometry(14.8, 0.8, 0.9), finishRing); finishTop.position.y = 5.5; finishTop.renderOrder = 1004;
      const finishCheckerLine = new THREE.Group(); finishCheckerLine.position.y = 0.12;
      const tileWidth = 13.6 / 10, tileGeometry = new THREE.BoxGeometry(tileWidth, 0.12, 1);
      for (let row = 0; row < 2; row++) for (let column = 0; column < 10; column++) {
        const tile = mesh(tileGeometry, (row + column) % 2 ? finishCheckDark : finishCheckLight);
        tile.position.set(-6.8 + tileWidth * (column + 0.5), 0.12, (row - 0.5) * 1);
        tile.renderOrder = 1005;
        finishCheckerLine.add(tile);
      }
      finishArch.add(finishLeft, finishRight, finishTop, finishCheckerLine);

      const path = new THREE.Group();
      const glow = mesh(ribbonGeometry(course, this.ground, 2.4, 0.24), routeGlow); glow.renderOrder = 1000; path.add(glow);
      const core = mesh(ribbonGeometry(course, this.ground, 0.9, 0.28), routeCore); core.renderOrder = 1001; path.add(core);
      path.visible = false; group.add(path); this.lines.push({ course, path });
      const first = course.points[0], second = course.points[1], startYaw = Math.atan2(second.x - first.x, second.z - first.z);
      const startLine = mesh(new THREE.BoxGeometry(9.4, 0.12, 0.6), startMat); startLine.renderOrder = 1002;
      startLine.position.set(first.x, this.ground(first.x, first.z) + 0.08, first.z); startLine.rotation.y = startYaw;
      startLine.visible = false; group.add(startLine);

      const rails = new THREE.Group();
      const boundarySections = this.sidePoints(course, TRACK_EDGE_OFFSET);
      const postCapacity = boundarySections.reduce((n, [a, b]) => n + Math.ceil(a.distanceTo(b) / 8) + 1, 0);
      const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.48, 5.2, 0.48), boundaryMat, postCapacity);
      posts.frustumCulled = false; posts.renderOrder = 1003;
      const postMatrix = new THREE.Object3D(), beamMatrix = new THREE.Object3D(); let postCount = 0, beamCount = 0;
      const beams = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 0.2, 1, 8), boundaryMat, boundarySections.length * 2);
      beams.frustumCulled = false; beams.renderOrder = 1002;
      for (const [a, b] of boundarySections) {
        const delta = b.clone().sub(a), length = delta.length(); if (length < 0.1) continue;
        const count = Math.max(1, Math.ceil(length / 8));
        for (let i = 0; i <= count && postCount < postCapacity; i++) {
          const t = i / count, x = THREE.MathUtils.lerp(a.x, b.x, t), z = THREE.MathUtils.lerp(a.z, b.z, t);
          postMatrix.position.set(x, this.ground(x, z) + 2.65, z); postMatrix.updateMatrix(); posts.setMatrixAt(postCount++, postMatrix.matrix);
        }
        for (const height of [1.25, 3.35]) {
          const start = new THREE.Vector3(a.x, a.y + height, a.z), end = new THREE.Vector3(b.x, b.y + height, b.z);
          const beam = end.clone().sub(start), beamLength = beam.length();
          if (beamLength < 0.1) continue;
          const direction = beam.normalize();
          beamMatrix.position.copy(start).add(end).multiplyScalar(0.5);
          beamMatrix.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
          beamMatrix.scale.set(1, beamLength, 1); beamMatrix.updateMatrix(); beams.setMatrixAt(beamCount++, beamMatrix.matrix);
        }
      }
      posts.count = postCount; posts.instanceMatrix.needsUpdate = true;
      beams.count = beamCount; beams.instanceMatrix.needsUpdate = true; rails.add(posts, beams);
      rails.visible = false; group.add(rails);

      const courseGates = [];
      for (const index of course.gates) {
        const p = course.points[index], d = course.points[index + 1], yaw = Math.atan2(d.x - p.x, d.z - p.z);
        const gate = new THREE.Group(); gate.position.set(p.x, this.ground(p.x, p.z), p.z); gate.rotation.y = yaw; gate.visible = false;
        const left = mesh(new THREE.BoxGeometry(0.34, 3.2, 0.34), gatePostMat); left.position.set(-4.6, 1.6, 0);
        const right = mesh(new THREE.BoxGeometry(0.34, 3.2, 0.34), gatePostMat); right.position.set(4.6, 1.6, 0);
        const top = mesh(new THREE.BoxGeometry(9.5, 0.38, 0.42), gateMat); top.position.set(0, 3.16, 0);
        const title = labelSprite(course.points[index].gate.toUpperCase(), '#29dcff'); title.position.set(0, 4, 0.1);
        gate.add(left, right, top, title); group.add(gate); courseGates.push(gate);
      }
      const spectators = this.makeSpectators(course, group);
      spectators.bodies.visible = spectators.heads.visible = false;
      this.courseObjects.set(course.id, { group, path, rails, startLine, gates: courseGates, spectators, startGroup, finishGroup, finishArch });
    }
  }

  sidePoints(course, offset) {
    const pairs = [];
    for (let i = 1; i < course.points.length; i++) {
      const a = course.points[i - 1], b = course.points[i], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1;
      const nx = -dz / d, nz = dx / d;
      for (const side of [-1, 1]) {
        const ax = a.x + nx * offset * side, az = a.z + nz * offset * side;
        const bx = b.x + nx * offset * side, bz = b.z + nz * offset * side;
        pairs.push([new THREE.Vector3(ax, this.ground(ax, az) + 0.12, az), new THREE.Vector3(bx, this.ground(bx, bz) + 0.12, bz)]);
      }
    }
    return pairs;
  }

  makeSpectators(course, parent) {
    const bodyGeo = new THREE.CapsuleGeometry(0.2, 0.5, 2, 5), headGeo = new THREE.SphereGeometry(0.17, 7, 6);
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x245a80, roughness: 0.9 });
    const headMat = new THREE.MeshStandardMaterial({ color: 0xd4aa85, roughness: 0.95 });
    const capacity = Math.ceil(course.length / 24) * 2 + course.points.length * 2;
    const bodies = new THREE.InstancedMesh(bodyGeo, bodyMat, capacity), heads = new THREE.InstancedMesh(headGeo, headMat, capacity);
    bodies.frustumCulled = heads.frustumCulled = false;
    const temp = new THREE.Object3D(); let n = 0;
    for (const [a, b] of this.sidePoints(course, 11)) {
      const length = a.distanceTo(b), count = Math.max(1, Math.floor(length / 24));
      for (let i = 0; i < count && n < capacity; i++) {
        const t = (i + 0.5) / count, x = THREE.MathUtils.lerp(a.x, b.x, t), z = THREE.MathUtils.lerp(a.z, b.z, t);
        const y = this.ground(x, z); temp.position.set(x, y + 0.48, z); temp.rotation.set(0, Math.atan2(b.x - a.x, b.z - a.z) + Math.PI / 2, 0); temp.updateMatrix(); bodies.setMatrixAt(n, temp.matrix);
        temp.position.set(x, y + 1.03, z); temp.updateMatrix(); heads.setMatrixAt(n, temp.matrix); n++;
      }
    }
    bodies.count = heads.count = n; bodies.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = true;
    parent.add(bodies, heads);
    return { bodies, heads };
  }

  buildDialog() {
    const wrap = document.createElement('section');
    wrap.className = 'race-dialog hidden'; wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true'); wrap.setAttribute('aria-labelledby', 'race-title');
    wrap.innerHTML = `<div class="race-card"><button class="race-close" type="button" aria-label="Close time trial dialog">×</button><p class="race-kicker">CENTRAL CAMPUS TIME TRIAL</p><h2 id="race-title"></h2><p class="race-summary"></p><div class="race-instructions"><strong>How to drive</strong><p>Drive the blue route from START to the separate FINISH zone. Pass each landmark checkpoint gate in order and use the minimap to plan the route.</p><p>Stay between the tall yellow roadside boundaries. Leaving the marked course forfeits the run; you must pass every gate before your finish time is recorded.</p></div><div class="race-fields"></div><div class="race-actions"><button class="race-start" type="button">Start time trial</button><button class="race-cancel" type="button">Cancel</button></div><div class="race-leaderboard"></div></div>`;
    document.body.appendChild(wrap); this.dialog = wrap;
    wrap.querySelector('.race-close').addEventListener('click', () => {
      if (this.state === 'results') this.dismissResults();
      else this.closeDialog(true);
    });
    wrap.querySelector('.race-cancel').addEventListener('click', () => this.closeDialog(true));
    wrap.querySelector('.race-start').addEventListener('click', () => this.start());
  }

  showCourse(course) {
    if (!['idle', 'inviting'].includes(this.state)) return;
    this.course = course;
    this.dialog.querySelector('.race-instructions').hidden = false;
    this.dialog.querySelector('.race-fields').textContent = `Route length · ${course.distanceLabel} · Checkpoints · ${course.landmarks.join(', ')}`;
    this.dialog.querySelector('.race-actions').innerHTML = '<button class="race-start" type="button">Start time trial</button><button class="race-cancel" type="button">Cancel</button>';
    const eligible = this.cm.activeMode === 'car';
    const startButton = this.dialog.querySelector('.race-start');
    startButton.textContent = eligible ? 'Start time trial' : 'Switch to car';
    startButton.addEventListener('click', () => {
      if (this.cm.activeMode !== 'car') {
        this.cm.setMode('car');
        this.showCourse(course);
        return;
      }
      this.start();
    });
    this.dialog.querySelector('.race-cancel').addEventListener('click', () => this.closeDialog(true));
    this.dialog.querySelector('#race-title').textContent = course.name;
    this.dialog.querySelector('.race-summary').textContent = eligible
      ? `Car only · fixed road route · ${course.distanceLabel}. The finish is separate from the start.`
      : 'A car is required. Switch to a car to begin the time trial.';
    this.dialog.querySelector('.race-leaderboard').innerHTML = this.leaderboardHTML(course);
    this.dialogMode = this.cm.activeMode;
    this.dialog.classList.remove('hidden');
  }

  closeDialog(suppressZone = false) {
    if (suppressZone && this.course) this.blockedZone = this.course.id;
    if (this.dialog) this.dialog.classList.add('hidden');
    if (this.state === 'inviting') this.state = 'idle';
    this.course = null;
  }

  start() {
    if (!this.course || this.cm.activeMode !== 'car' || !['idle', 'inviting'].includes(this.state)) return;
    this.dialog.classList.add('hidden');
    const course = this.course, start = course.points[0], next = course.points[1];
    this.blockedZone = course.id;
    const heading = Math.atan2(next.x - start.x, next.z - start.z);
    this.cm.teleportActiveTo(start.x, start.z, heading);
    const entity = this.cm.getActiveEntity();
    entity.heading = heading; entity.speed = 0; entity.position.y = this.cm.getGroundHeight(entity.position.x, entity.position.z, this.cm.activeMode);
    this.resetCamera?.();
    this.state = 'countdown'; this.countdown = 3.2; this.elapsed = 0;
    this.checkpoint = 0; this.playerProgress = 0;
    this.lastWallClock = performance.now();
    this.raceRoute = course.points;
    const objects = this.courseObjects.get(course.id);
    objects.path.visible = true; objects.rails.visible = true; objects.startLine.visible = true;
    objects.spectators.bodies.visible = objects.spectators.heads.visible = true;
    objects.gates.forEach((g) => { g.visible = true; });
    this.setControls(true);
    this.modeChanged?.(true);
    this.hud('Get ready to drive…');
    this.playTone(440, 0.13);
  }

  setControls(locked) {
    this.cm.timeTrialModeLocked = locked;
    document.body.classList.toggle('time-trial-active', locked);
    if (this.exitButton) this.exitButton.hidden = !locked;
  }

  nearest(point, course = this.course, preferAlong = null) {
    let best = { d: Infinity, along: 0, segmentIndex: 0 };
    for (let i = 0; i < course.points.length - 1; i++) {
      const p = pointSegment(point, course.points[i], course.points[i + 1]);
      const span = Math.hypot(course.points[i + 1].x - course.points[i].x, course.points[i + 1].z - course.points[i].z);
      const along = course.cumulative[i] + span * p.t;
      const tied = Math.abs(p.d - best.d) <= 0.25;
      const followsProgress = tied && preferAlong != null && Math.abs(along - preferAlong) < Math.abs(best.along - preferAlong);
      if (p.d < best.d - 0.25 || followsProgress) best = { ...p, along, segmentIndex: i };
    }
    return best;
  }

  update(dt, camera = null) {
    const entity = this.cm.getActiveEntity(), pos = entity?.position;
    if (this.state === 'idle' && pos) {
      let inside = null;
      for (const course of this.courses) if (Math.hypot(pos.x - course.zone.x, pos.z - course.zone.z) < START_ZONE_RADIUS) { inside = course; break; }
      if (!inside) this.blockedZone = null;
      else if (inside.id !== this.blockedZone) { this.state = 'inviting'; this.showCourse(inside); }
    }
    if (this.state === 'inviting' && (!pos || !this.course || Math.hypot(pos.x - this.course.zone.x, pos.z - this.course.zone.z) > 24)) this.closeDialog();
    else if (this.state === 'inviting' && this.dialogMode !== this.cm.activeMode) this.showCourse(this.course);
    if (!['countdown', 'racing'].includes(this.state) || !pos) return;
    const now = performance.now();
    const raceDt = Math.max(0, (now - (this.lastWallClock ?? now)) / 1000);
    this.lastWallClock = now;
    if (this.state === 'countdown') {
      this.countdown -= raceDt;
      if (this.countdown <= 0) {
        this.state = 'racing'; this.hud('GO!'); this.playTone(880, 0.35);
        const p = this.cm.getActiveEntity()?.position;
        if (p) this.audio?.cue?.('horn', p, 0.75);
      }
      else if (Math.ceil(this.countdown) !== this.countdownShown) { this.countdownShown = Math.ceil(this.countdown); this.hud(String(this.countdownShown)); this.playTone(520, 0.1); }
      return;
    }
    this.elapsed += raceDt;
    const near = this.nearest(pos, this.course, this.playerProgress);
    if (near.d > TRACK_FORFEIT_DISTANCE) { this.finish('Forfeit', 'You left the marked route.'); return; }

    this.playerProgress = Math.max(this.playerProgress, near.along);
    while (this.checkpoint < this.course.gates.length) {
      const gateIndex = this.course.gates[this.checkpoint], gatePoint = this.course.points[gateIndex];
      if (near.along < this.course.cumulative[gateIndex] - 12 || Math.hypot(pos.x - gatePoint.x, pos.z - gatePoint.z) > 9) break;
      this.checkpoint++;
    }
    const finishDistance = Math.hypot(pos.x - this.course.finishPoint.x, pos.z - this.course.finishPoint.z);
    if (this.playerProgress >= this.course.length - 15 && finishDistance < 9 && this.checkpoint >= this.course.gates.length) {
      this.finish('Completed', 'Time recorded. You passed every checkpoint and reached the finish zone.');
      return;
    }
    if (this.elapsed % 0.15 < dt) this.hud(this.hudText());
  }

  hudText() {
    const nextGate = this.course.gates[this.checkpoint];
    const label = nextGate == null ? 'Finish zone' : this.course.points[nextGate].gate;
    return `${this.course.name} · ${this.format(this.elapsed)} · Next: ${label}`;
  }

  hud(text) {
    const el = document.getElementById('race-hud');
    if (el) { el.textContent = text; el.classList.remove('hidden'); }
  }

  format(seconds) { return `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(2).padStart(5, '0')}`; }

  finish(result, detail) {
    const completed = result === 'Completed';
    if (completed && this.course) {
      const vehicle = this.cm.getActiveEntity()?.label || this.cm.entities.car?.label || this.cm.carLook?.kind || 'Car';
      this.saveResult(this.course, this.elapsed, vehicle);
    }
    this.state = 'results'; this.raceRoute = null;
    this.cm.resetInput();
    const entity = this.cm.getActiveEntity();
    if (entity) { entity.speed = 0; entity.verticalVel = 0; }
    this.setCourseVisible(this.course, false);
    this.setControls(false); this.modeChanged?.(false);
    this.showResults(result, detail, this.format(this.elapsed), completed);
    if (completed) this.playCelebration();
    else this.playTone(310, 0.25);
  }

  forfeit(reason = 'You forfeited the time trial.') {
    if (['countdown', 'racing'].includes(this.state)) this.finish('Forfeit', reason);
  }

  exitRace() {
    if (!['countdown', 'racing'].includes(this.state)) return;
    this.forfeit('You exited the time trial. This attempt was forfeited.');
    this.dismissResults();
    this.hud('Time trial forfeited.');
    clearTimeout(this.exitNoticeTimer);
    this.exitNoticeTimer = setTimeout(() => document.getElementById('race-hud')?.classList.add('hidden'), 2200);
  }

  setCourseVisible(course, visible) {
    if (!course) return;
    const objects = this.courseObjects.get(course.id);
    if (!objects) return;
    objects.path.visible = visible; objects.rails.visible = visible; objects.startLine.visible = visible;
    objects.spectators.bodies.visible = objects.spectators.heads.visible = visible;
    objects.gates.forEach((g) => { g.visible = visible; });
  }

  showResults(result, detail, playerTime, completed) {
    this.dialog.querySelector('#race-title').textContent = result;
    this.dialog.querySelector('.race-summary').textContent = detail;
    this.dialog.querySelector('.race-instructions').hidden = true;
    this.dialog.querySelector('.race-fields').textContent = completed ? `Your time · ${playerTime}` : '';
    const actions = this.dialog.querySelector('.race-actions');
    actions.innerHTML = '<button class="race-start" type="button">Drive again</button><button class="race-cancel" type="button">Close</button>';
    actions.querySelector('.race-start').addEventListener('click', () => {
      const course = this.course;
      this.state = 'idle'; this.course = course;
      this.start();
    });
    actions.querySelector('.race-cancel').addEventListener('click', () => this.dismissResults());
    this.dialog.querySelector('.race-leaderboard').innerHTML = completed ? this.leaderboardHTML(this.course) : '';
    this.dialog.classList.remove('hidden');
    const hud = document.getElementById('race-hud'); if (hud) hud.classList.add('hidden');
  }

  dismissResults() {
    this.dialog.classList.add('hidden'); this.state = 'idle'; this.course = null;
    this.checkpoint = 0; this.playerProgress = 0;
  }

  storageKey(course) { return `go-to-ann-arbor:time-trial:${course.id}`; }
  readResults(course) {
    try { const value = JSON.parse(localStorage.getItem(this.storageKey(course)) || '[]'); return Array.isArray(value) ? value : []; }
    catch { return []; }
  }
  saveResult(course, time, vehicle) {
    const rows = this.readResults(course);
    rows.push({ time, date: new Date().toISOString(), vehicle });
    rows.sort((a, b) => a.time - b.time);
    try { localStorage.setItem(this.storageKey(course), JSON.stringify(rows)); } catch { /* local storage can be unavailable */ }
  }
  leaderboardHTML(course) {
    if (!course) return '';
    const rows = this.readResults(course);
    const list = rows.length ? rows.map((r, i) => `<li><b>${i + 1}. ${this.format(r.time)}</b><span>${new Date(r.date).toLocaleDateString()}</span><small>${escapeHTML(r.vehicle || 'Vehicle type unavailable')}</small></li>`).join('') : '<li class="race-empty">No completed times yet.</li>';
    return `<div class="race-board"><h3>Personal times for this route</h3><ol>${list}</ol></div>`;
  }

  isOnTrack(x, z, margin = 22) {
    if (!this.course || !['countdown', 'racing'].includes(this.state)) return false;
    const b = this.course.bounds;
    if (x < b.minX - margin || x > b.maxX + margin || z < b.minZ - margin || z > b.maxZ + margin) return false;
    return this.nearest({ x, z }).d < margin;
  }

  playCelebration() {
    this.playTone(784, 0.18);
    setTimeout(() => this.playTone(988, 0.18), 150);
    setTimeout(() => this.playTone(1175, 0.42), 300);
  }

  playTone(frequency, duration) {
    try {
      if (this.audio && !this.audio.enabled) return;
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = this.audioContext ||= new Ctx();
      if (ctx.state === 'suspended') ctx.resume();
      const oscillator = ctx.createOscillator(), gain = ctx.createGain();
      oscillator.type = 'sine'; oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
      oscillator.connect(gain); gain.connect(ctx.destination); oscillator.start(); oscillator.stop(ctx.currentTime + duration + 0.02);
    } catch { /* audio is optional */ }
  }

  dispose() {
    this.exitButton?.removeEventListener('click', this.onExitClick);
    window.removeEventListener('keydown', this.onExitKey, true);
    clearTimeout(this.exitNoticeTimer);
    this.dialog?.remove(); this.scene.remove(this.trackGroup);
    this.trackGroup.traverse((o) => {
      o.geometry?.dispose?.();
      if (Array.isArray(o.material)) o.material.forEach((m) => { m.map?.dispose?.(); m.dispose(); });
      else { o.material?.map?.dispose?.(); o.material?.dispose?.(); }
    });
    this.audioContext?.close?.();
  }
}
