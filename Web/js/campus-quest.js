import * as THREE from 'three/webgpu';
import { PersonCrowd, PersonRig } from './pedestrians.js';
import { TELEPORT_LOCATIONS } from './city-config.js';

const STOPS = [
  // East Quad's sidewalk is west of the 615 E University Ave address point.
  { landmark: 'East Quad', guide: 'Alex', x: 1047.5, z: 582, heading: -Math.PI / 2,
    clue: 'Look for Alex on the sidewalk near the entrance.',
    line: 'Welcome to the campus tour! Check the street sign by East Quad.',
    question: 'Which street runs past this entrance?',
    choices: ['State Street', 'East University Avenue', 'Church Street'], answer: 1,
    hint: 'Look for E University Ave on the street sign or the location display.' },
  { landmark: 'The Diag', guide: 'Sam', x: TELEPORT_LOCATIONS.diag.x, z: 302, heading: Math.PI,
    clue: 'Find Sam beside the letter set into the pavement.',
    line: 'Campus lore says stepping on the bronze letter before your first blue-book exam brings bad luck.',
    question: 'What letter is set into the pavement?',
    choices: ['U', 'A', 'M'], answer: 2, hint: 'Look down at the bronze emblem in the center of the crossing.' },
  { landmark: 'Hill Auditorium', guide: 'Morgan', ...TELEPORT_LOCATIONS.hill,
    clue: 'Meet Morgan on the plaza facing the auditorium entrance.',
    line: 'Take a look at the front of the auditorium.',
    question: 'What architectural feature frames the entrance?',
    choices: ['A row of columns', 'A clock tower', 'A glass dome'], answer: 0,
    hint: 'Look for tall vertical supports across the entrance.' },
  { landmark: 'Michigan League', guide: 'Taylor', ...TELEPORT_LOCATIONS.league,
    clue: 'Find Taylor in front of the League, east of Hill Auditorium.',
    line: 'Open the tour map and find the pin just east of Hill Auditorium.',
    question: 'Which landmark is shown at pin 4?',
    choices: ['Michigan Union', 'Michigan League', 'Hill Auditorium'], answer: 1,
    hint: 'Use Show on Map and select pin 4 to read its name.' },
  { landmark: 'University of Michigan Museum of Art', guide: 'Casey', ...TELEPORT_LOCATIONS.umma, x: 642, z: 445,
    clue: 'Find Casey on the State Street sidewalk near the museum.',
    line: 'This museum is usually called UMMA, an abbreviation of its full name.',
    question: 'What does UMMA stand for?',
    choices: ['University Memorial Museum of Art', 'University of Michigan Music Archive',
      'University of Michigan Museum of Art'], answer: 2,
    hint: 'The full name is on this stop’s map pin.' },
  { landmark: 'Michigan Union', guide: 'Jordan', x: TELEPORT_LOCATIONS.union.x - 24, z: 494, heading: Math.PI / 2,
    clue: 'Meet Jordan on the sidewalk by the State Street entrance.',
    line: 'One last question from your walk across campus.',
    question: 'Where did you find the Block M in the pavement?',
    choices: ['The Diag', 'East Quad', 'Michigan League'], answer: 0,
    hint: 'Think back to your conversation with Sam at stop 2.' }
];
const TALK_RANGE = 4;
const COMPLETION = `Campus Tour complete! You visited all ${STOPS.length} checkpoints.`;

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

export function createCampusQuest(scene, controllers, map) {
  const panel = document.getElementById('campus-tour');
  const start = panel.querySelector('[data-tour-start]');
  const status = panel.querySelector('[data-tour-status]');
  const distance = panel.querySelector('[data-tour-distance]');
  const talk = panel.querySelector('[data-tour-talk]');
  const dialogue = panel.querySelector('[data-tour-dialogue]');
  const dismiss = panel.querySelector('[data-tour-dismiss]');
  const showMap = panel.querySelector('[data-tour-map]');
  const activity = panel.querySelector('[data-tour-activity]');
  const question = activity.querySelector('[data-tour-question]');
  const choices = [...activity.querySelectorAll('[data-tour-choice]')];
  const feedback = activity.querySelector('[data-tour-feedback]');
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
  let activityStop = null;
  function nearbyGuide() {
    const person = controllers.getActiveEntity();
    if (!run || controllers.activeMode !== 'person' || person.onBus || person.riding ||
        person.jumping || person.chute || person.fallen || person.swimming) return null;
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
    if (activityStop && guide !== activityStop) {
      activityStop = null;
      setText(dialogue, '');
      setText(feedback, '');
    }
    const canInteract = guide && !map.isFullMapOpen && !document.body.classList.contains('hud-minimized');
    talk.hidden = !canInteract || Boolean(activityStop);
    if (canInteract) setText(talk, `Talk to ${guide.guide}`);
    activity.hidden = !canInteract || !activityStop;
    showMap.hidden = !run;
    dismiss.hidden = !run?.showCompletion;
  }

  // Keep keyboard activation on the focused tour button.
  panel.addEventListener('keydown', (event) => {
    if ((event.code === 'Space' || event.key === 'Enter') && event.target.matches('button')) event.stopPropagation();
  }, { signal: events.signal });

  start.addEventListener('click', () => {
    run = { nextIndex: 0, showCompletion: false };
    activityStop = null;
    setText(start, 'Restart Tour');
    setText(dialogue, '');
    setText(feedback, '');
    update();
    map.setCampusTour(STOPS, run.nextIndex);
  }, { signal: events.signal });

  showMap.addEventListener('click', () => {
    map.openCampusTourMap();
  }, { signal: events.signal });

  talk.addEventListener('click', () => {
    const guide = nearbyGuide();
    if (!guide || talk.hidden || map.isFullMapOpen) return;
    const next = guides[run.nextIndex];
    if (guide !== next) {
      setText(dialogue, next ? `${guide.guide}: Your next check-in is at ${next.landmark}.` :
        `${guide.guide}: Thanks for taking the tour!`);
      return;
    }
    activityStop = guide;
    setText(dialogue, `${guide.guide}: ${guide.line}`);
    setText(question, guide.question);
    choices.forEach((button, index) => setText(button, guide.choices[index]));
    const wasFocused = document.activeElement === talk;
    update();
    if (wasFocused) choices[0].focus();
  }, { signal: events.signal });

  choices.forEach((button, index) => {
    button.addEventListener('click', () => {
      const guide = activityStop;
      if (!guide || guide !== nearbyGuide() || activity.hidden || map.isFullMapOpen) return;
      if (index !== guide.answer) {
        setText(feedback, `Try again. ${guide.hint}`);
        return;
      }
      activityStop = null;
      run.nextIndex++;
      run.showCompletion = run.nextIndex === guides.length;
      setText(dialogue, run.showCompletion ? '' : `Checkpoint complete. Head to ${guides[run.nextIndex].landmark}.`);
      setText(feedback, '');
      update();
      map.setCampusTour(STOPS, run.nextIndex);
      (run.showCompletion ? dismiss : showMap).focus();
    }, { signal: events.signal });
  });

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
      setText(feedback, '');
      talk.hidden = dismiss.hidden = showMap.hidden = activity.hidden = true;
      map.setCampusTour([], 0);
    }
  };
}
