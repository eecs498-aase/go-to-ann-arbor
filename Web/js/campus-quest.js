import * as THREE from 'three/webgpu';
import { PersonCrowd, PersonRig } from './pedestrians.js';
import { TELEPORT_LOCATIONS } from './city-config.js';

const STOPS = [
  // East Quad's sidewalk is west of the 615 E University Ave address point.
  { landmark: 'East Quad', guide: 'Alex', x: 1047.5, z: 582, heading: -Math.PI / 2,
    line: 'Head northwest to the Diag and look for the Block M.' },
  { landmark: 'The Diag', guide: 'Sam', x: TELEPORT_LOCATIONS.diag.x, z: 302, heading: Math.PI,
    line: 'Next stop is the Michigan Union. Look for Jordan by the State Street entrance.' },
  { landmark: 'Michigan Union', guide: 'Jordan', x: TELEPORT_LOCATIONS.union.x - 24, z: 494, heading: Math.PI / 2,
    line: 'That’s all three stops. Thanks for taking the tour!' }
];
const TALK_RANGE = 4;
const COMPLETION = 'Campus Tour complete! You visited all 3 checkpoints.';

function setText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

function makeNameTag(name) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#00274c';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, 128, 32);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, toneMapped: false }));
  tag.scale.set(1.5, 0.375, 1);
  tag.visible = false;
  return tag;
}

export function createCampusQuest(scene, controllers, isMapOpen) {
  const panel = document.getElementById('campus-tour');
  const start = panel.querySelector('[data-tour-start]');
  const status = panel.querySelector('[data-tour-status]');
  const distance = panel.querySelector('[data-tour-distance]');
  const talk = panel.querySelector('[data-tour-talk]');
  const dialogue = panel.querySelector('[data-tour-dialogue]');
  const dismiss = panel.querySelector('[data-tour-dismiss]');
  const events = new AbortController();
  const group = new THREE.Group();
  group.name = 'Campus Tour';
  scene.add(group);

  const crowd = new PersonCrowd(STOPS.length, { farDistance: Infinity, castShadow: false });
  group.add(...crowd.meshes);
  crowd.meshes.forEach((mesh) => { mesh.visible = false; });
  const ground = (_, x, z) => controllers.getGroundHeight(x, z, 'person', Infinity);
  const guides = STOPS.map((stop, index) => {
    const y = ground(null, stop.x, stop.z);
    const rig = new PersonRig({ seed: index + 23 });
    rig.reset(stop.x, stop.z, stop.heading, ground);
    const tag = makeNameTag(stop.guide);
    tag.position.set(stop.x, y + 2.15, stop.z);
    group.add(tag);
    return { ...stop, index, y, rig, tag };
  });

  const marker = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.55),
    new THREE.MeshBasicMaterial({ color: 0xffcb05 })
  );
  marker.scale.y = 1.45;
  group.add(marker);

  let run = null;
  let drawnGuides = [];
  function nearbyGuide() {
    const person = controllers.getActiveEntity();
    if (!run || controllers.activeMode !== 'person' || person.onBus || person.riding ||
        person.jumping || person.chute || person.fallen || person.swimming || isMapOpen() ||
        document.body.classList.contains('hud-minimized')) return null;
    const { x, y, z } = person.position;
    return guides.find((guide) => Math.abs(y - guide.y) <= 0.75 &&
      Math.hypot(x - guide.x, z - guide.z) <= TALK_RANGE) ?? null;
  }

  function update() {
    const next = run ? guides[run.nextIndex] : null;
    const { x, z } = controllers.getActiveEntity().position;
    group.visible = Boolean(run);
    if (run) {
      const inView = guides.filter((guide) => {
        const meters = Math.hypot(x - guide.x, z - guide.z);
        guide.tag.visible = meters < 18;
        return meters < 100;
      });
      if (inView.length !== drawnGuides.length ||
          inView.some((guide, index) => guide !== drawnGuides[index])) {
        crowd.begin();
        inView.forEach((guide) => crowd.add(guide.rig));
        crowd.end();
        if (!inView.length) crowd.meshes.forEach((mesh) => { mesh.visible = false; });
        drawnGuides = inView;
      }
    }
    marker.visible = Boolean(next);
    if (next) {
      marker.position.set(next.x, next.y + 3.1, next.z);
      setText(status, `Next: ${next.landmark} · ${run.nextIndex}/${guides.length}`);
      setText(distance, `${Math.round(Math.hypot(x - next.x, z - next.z))} m`);
    } else {
      setText(status, run?.showCompletion ? COMPLETION : '');
      setText(distance, '');
    }

    const guide = nearbyGuide();
    talk.hidden = !guide;
    if (guide) setText(talk, `Talk to ${guide.guide}`);
    dismiss.hidden = !run?.showCompletion;
  }

  // Space activates a focused tour button without also jumping or braking.
  panel.addEventListener('keydown', (event) => {
    if (event.code === 'Space' && event.target.matches('button')) event.stopPropagation();
  }, { signal: events.signal });

  start.addEventListener('click', () => {
    run = { nextIndex: 0, showCompletion: false };
    setText(start, 'Restart Tour');
    setText(dialogue, '');
    update();
  }, { signal: events.signal });

  talk.addEventListener('click', () => {
    const guide = nearbyGuide();
    if (!guide) return;
    const next = guides[run.nextIndex];
    let line = 'Thanks for taking the tour!';
    if (guide === next) {
      line = guide.line;
      run.nextIndex++;
      run.showCompletion = run.nextIndex === guides.length;
    } else if (next) {
      line = `Your next check-in is at ${next.landmark}.`;
    }
    setText(dialogue, `${guide.guide}: ${line}`);
    update();
    if (run.showCompletion && document.activeElement === talk) dismiss.focus();
  }, { signal: events.signal });

  dismiss.addEventListener('click', () => {
    run.showCompletion = false;
    setText(dialogue, '');
    update();
    start.focus();
  }, { signal: events.signal });

  update();
  return {
    update,
    dispose() {
      events.abort();
      group.removeFromParent();
      group.traverse((object) => {
        if (object === marker) marker.geometry.dispose();
        object.material?.map?.dispose();
        object.material?.dispose();
      });
      setText(start, 'Start Campus Tour');
      setText(dialogue, '');
      setText(status, '');
      setText(distance, '');
      talk.hidden = dismiss.hidden = true;
    }
  };
}
