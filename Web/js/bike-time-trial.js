import * as THREE from 'three/webgpu';

const START = { x: 1036, z: 548, heading: 0 };
const GATE_POINTS = [
  { x: 1040, z: 595, heading: 0.015 },
  { x: 1041.5, z: 740, heading: 0.018 },
  { x: 1093, z: 841, heading: Math.PI / 2 + 0.055 },
  { x: 1141.2, z: 770, heading: Math.PI + 0.013 },
  { x: 1139.4, z: 635, heading: Math.PI + 0.013 }
];
const HALF_WIDTH = 5;
const HEIGHT = 3;
const COUNTDOWN_MS = 3000;

export function crossesBikeGate(from, to, gate) {
  const { x, y, z, heading } = gate;
  const forwardX = Math.sin(heading);
  const forwardZ = Math.cos(heading);
  const before = (from.x - x) * forwardX + (from.z - z) * forwardZ;
  const after = (to.x - x) * forwardX + (to.z - z) * forwardZ;
  if (before >= 0 || after < 0) return false;

  const fraction = -before / (after - before);
  const crossingX = from.x + (to.x - from.x) * fraction;
  const crossingZ = from.z + (to.z - from.z) * fraction;
  const crossingY = from.y + (to.y - from.y) * fraction;
  const across = (crossingX - x) * forwardZ - (crossingZ - z) * forwardX;
  return Math.abs(across) < HALF_WIDTH && crossingY >= y - 0.6 && crossingY < y + HEIGHT;
}

function makeGateSign(number) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#10303c';
  ctx.fillRect(0, 0, 128, 64);
  ctx.fillStyle = '#eaffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText(String(number), 64, 32);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, toneMapped: false }));
  sign.position.y = HEIGHT + 0.48;
  sign.scale.set(1.5, 0.75, 1);
  return sign;
}

function makeGate(gate, number, geometry, materials) {
  const group = new THREE.Group();
  group.position.set(gate.x, gate.y, gate.z);
  group.rotation.y = gate.heading;
  const parts = [
    new THREE.Mesh(geometry.post, materials.upcoming),
    new THREE.Mesh(geometry.post, materials.upcoming),
    new THREE.Mesh(geometry.bar, materials.upcoming),
    new THREE.Mesh(geometry.arrow, materials.upcoming)
  ];
  parts[0].position.set(-HALF_WIDTH - 0.12, (HEIGHT - 0.5) / 2, 0);
  parts[1].position.set(HALF_WIDTH + 0.12, (HEIGHT - 0.5) / 2, 0);
  parts[2].position.y = HEIGHT + 0.12;
  // The road arrow points through the opening from the approach side.
  parts[3].position.set(0, 0.13, -2.3);
  parts[3].rotation.x = Math.PI / 2;
  group.add(...parts, makeGateSign(number));
  return { ...gate, group, parts };
}

function seconds(ms) {
  return (ms / 1000).toFixed(2) + ' s';
}

export function createBikeTimeTrial({ scene, controllers, map, placeAtStart, loadBest, saveBest }) {
  const panel = document.getElementById('bike-trial');
  const start = panel.querySelector('[data-bike-start]');
  const cancel = panel.querySelector('[data-bike-cancel]');
  const courseMap = panel.querySelector('[data-bike-map]');
  const status = panel.querySelector('[data-bike-status]');
  const clock = panel.querySelector('[data-bike-clock]');
  const bestLabel = panel.querySelector('[data-bike-best]');
  const events = new AbortController();
  const world = new THREE.Group();
  world.name = 'Bike Trial Gates';
  world.visible = false;
  scene.add(world);

  const arrow = new THREE.Shape();
  arrow.moveTo(-0.26, -0.9);
  arrow.lineTo(0.26, -0.9);
  arrow.lineTo(0.26, 0.06);
  arrow.lineTo(0.70, 0.06);
  arrow.lineTo(0, 0.9);
  arrow.lineTo(-0.70, 0.06);
  arrow.lineTo(-0.26, 0.06);
  const geometry = {
    post: new THREE.BoxGeometry(0.24, HEIGHT + 0.5, 0.24),
    bar: new THREE.BoxGeometry(2 * HALF_WIDTH + 0.48, 0.24, 0.32),
    arrow: new THREE.ShapeGeometry(arrow)
  };
  const materials = {
    next: new THREE.MeshBasicMaterial({ color: '#66ffec', side: THREE.DoubleSide }),
    upcoming: new THREE.MeshBasicMaterial({ color: '#4b9eb2', side: THREE.DoubleSide }),
    cleared: new THREE.MeshBasicMaterial({ color: '#507468', side: THREE.DoubleSide })
  };
  const gates = GATE_POINTS.map((point, index) => {
    const y = controllers.getGroundHeight(point.x, point.z, 'cyclist', -Infinity);
    return makeGate({ ...point, y }, index + 1, geometry, materials);
  });
  world.add(...gates.map(({ group }) => group));

  const savedBest = loadBest();
  let best = Number.isFinite(savedBest) && savedBest > 0 ? savedBest : null;
  let run = null;

  function updateBest() {
    bestLabel.textContent = best === null ? '' : `Personal best: ${seconds(best)}`;
  }

  function showCourse() {
    const active = run?.state === 'riding';
    world.visible = active;
    courseMap.hidden = !active;
    if (active) {
      for (const [index, gate] of gates.entries()) {
        const material = index < run.next ? materials.cleared : index === run.next ? materials.next : materials.upcoming;
        gate.parts.forEach((part) => { part.material = material; });
      }
      map.bikeTrial = { gates, next: run.next };
    } else {
      map.bikeTrial = null;
    }
    if (map.isFullMapOpen) map.renderFullMap();
  }

  function end(message, time = null) {
    run = null;
    start.hidden = false;
    start.textContent = 'Retry Bike Trial';
    cancel.hidden = true;
    status.textContent = message;
    clock.textContent = time === null ? '' : seconds(time);
    showCourse();
  }

  function relocateToStart() {
    // This reposition belongs to the trial itself; other teleports cancel it.
    const activeRun = run;
    run = null;
    try { placeAtStart(START); } finally { run = activeRun; }
  }

  function update(now) {
    if (!run) return;
    if (controllers.activeMode !== 'cyclist') {
      end('Trial canceled. Stay on the bike to finish.');
      return;
    }
    const position = controllers.getActiveEntity().position;
    if (run.state === 'countdown') {
      const remaining = run.goAt - now;
      if (remaining > 0) {
        const text = `Starts in ${Math.ceil(remaining / 1000)}`;
        if (status.textContent !== text) status.textContent = text;
        return;
      }
      relocateToStart();
      run.state = 'riding';
      run.started = now;
      run.previous.copy(position);
      clock.textContent = seconds(0);
      status.textContent = `Go! Ride through gate 1 · 0/${gates.length}`;
      showCourse();
      return;
    }

    const elapsed = now - run.started;
    const text = seconds(elapsed);
    if (clock.textContent !== text) clock.textContent = text;
    if (run.previous.distanceToSquared(position) > 20 ** 2) {
      end('Trial canceled after leaving the course by teleport.');
      return;
    }
    const crossed = crossesBikeGate(run.previous, position, gates[run.next]);
    run.previous.copy(position);
    if (!crossed) return;

    run.next++;
    if (run.next === gates.length) {
      const finish = Math.max(1, Math.round(elapsed));
      const record = best === null || finish < best;
      if (record) {
        best = finish;
        saveBest(best);
        updateBest();
      }
      end(record ? 'Finished! New personal best.' : 'Bike trial finished!', finish);
      return;
    }
    status.textContent = `Next gate: ${run.next + 1} · ${run.next}/${gates.length}`;
    showCourse();
  }

  panel.addEventListener('keydown', (event) => {
    if ((event.code === 'Space' || event.key === 'Enter') && event.target.matches('button')) event.stopPropagation();
  }, { signal: events.signal });
  start.addEventListener('click', () => {
    if (run) return;
    relocateToStart();
    run = { state: 'countdown', goAt: performance.now() + COUNTDOWN_MS, next: 0, previous: new THREE.Vector3() };
    start.hidden = true;
    cancel.hidden = false;
    status.textContent = 'Starts in 3';
    clock.textContent = '';
  }, { signal: events.signal });
  cancel.addEventListener('click', () => {
    if (run) end('Bike trial canceled.');
  }, { signal: events.signal });
  courseMap.addEventListener('click', () => {
    if (run?.state === 'riding') map.openBikeTrialMap();
  }, { signal: events.signal });

  start.hidden = false;
  start.textContent = 'Start Bike Trial';
  cancel.hidden = courseMap.hidden = true;
  status.textContent = clock.textContent = '';
  updateBest();
  return {
    update,
    cancelTeleport() {
      if (run) end('Trial canceled after teleporting.');
    },
    dispose() {
      events.abort();
      map.bikeTrial = null;
      world.removeFromParent();
      Object.values(geometry).forEach((mesh) => mesh.dispose());
      Object.values(materials).forEach((material) => material.dispose());
      for (const gate of gates) {
        const sign = gate.group.children.at(-1);
        sign.material.map.dispose();
        sign.material.dispose();
      }
    }
  };
}
