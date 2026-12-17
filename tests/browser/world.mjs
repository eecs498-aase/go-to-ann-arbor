// Served only in the browser tests in place of main.js.
import * as THREE from 'three/webgpu';
import { TouchControls } from './touch-controls.js';
import { GamepadControls } from './gamepad-controls.js';
import { save, load, BUTTON } from '../lamp-game.js';
import { createDiagHunt } from './diag-hunt.js';
import { createTimeTrial } from './time-trial.js';
import { createQuests } from './quests.js';
import { createQuestUI } from './quest-ui.js';
import { quests } from './quest-content.js';
import { huntStart, huntLayout } from './diag-hunt-rules.js';
import { COUNTDOWN_MS } from './time-trial-rules.js';

window.cityCodeLoaded = true;
document.querySelector('#loading-overlay').remove();
const scene = new THREE.Scene();
const cameraSystem = { camera: new THREE.PerspectiveCamera(), resetForTeleport() {} };
const renderer = { domElement: document.body };
const noop = () => {};
const addColliders = noop, removeColliders = noop, suspendCityInput = noop, showNotice = noop;
const split = { drawn: false }, audioSystem = { cue: noop };
const fishing = {}, golf = {}, championFlying = false, input = () => ({ kind: navigator.maxTouchPoints ? 'touch' : 'keyboard' });
const trafficSystem = { cars: [], buses: [] };
const person = { grounded: true, heading: 0, position: new THREE.Vector3() };
const vehicle = { speed: 0, position: new THREE.Vector3() };
const controllerManager = {
  setTouchInput: noop, clearTouchInput: noop, activeMode: 'person', entities: { person }, carLook: { kind: 'sports' },
  getActiveEntity() { return this.activeMode === 'person' ? person : vehicle; },
  getGroundHeight: () => 0, solidAt: () => false, resetInput: noop,
  findTeleportPosition: (x, z) => ({ x, z }),
  teleportActiveTo(x, z, heading = 0) {
    const entity = this.getActiveEntity();
    entity.position.set(x, 0, z);
    entity.heading = heading;
  },
};
const touchControls = new TouchControls(controllerManager);
if (input().kind === 'touch') {
  touchControls.available = true;
  document.body.classList.add('touch-enabled');
  touchControls.setEnabled(true);
}
const mapSystem = {
  controllerManager,
  setQuestMarkers(markers, route) { this.questMarkers = markers; this.route = route; },
  toggleFullMap(open) { this.isFullMapOpen = open; },
};
let diagHunt, timeTrial, now = 0;
const clock = () => now;
const random = () => 0;
// ACTIVITY_WIRING

function tick(ms = 16) {
  now += ms;
  diagHunt.update();
  timeTrial.update();
  questSystem.update(0.016);
}
function move({ x, z, heading }, mode = 'person') {
  controllerManager.activeMode = mode;
  controllerManager.teleportActiveTo(x, z, heading);
}
function driveCourse() {
  tick(COUNTDOWN_MS);
  for (const { path } of timeTrial.mapState().course.legs) {
    for (let i = 1; i < path.length; i++) {
      const [x, z] = path[i - 1];
      const dx = path[i][0] - x, dz = path[i][1] - z;
      const count = Math.ceil(Math.hypot(dx, dz));
      for (let j = 1; j <= count; j++) {
        vehicle.position.set(x + dx * j / count, 0, z + dz * j / count);
        now += controllerManager.activeMode === 'car' ? 85 : 125;
        timeTrial.update();
      }
    }
  }
}
// Supply Lamp button states to the same controller callbacks used in the city.
function makePad(primary) {
  const movement = {};
  const controller = {
    get activeMode() { return primary ? controllerManager.activeMode : 'person'; },
    setGamepadInput(key, value) { movement[key] = value; },
    clearGamepadInput() { for (const key in movement) movement[key] = 0; },
  };
  const pad = new GamepadControls(controller, { applyGamepadInput: noop }, primary ? {
    // PAD_CALLBACKS
  } : {});
  pad.viewIsSplit = true;
  function frame(key, forward = 0) {
    if (key && !BUTTON[key]) throw Error('Unknown button ' + key);
    pad.supply({ down: BUTTON[key] || 0, lx: 0, ly: forward, rx: 0, ry: 0, lt: 0, rt: 0 });
    pad.update(1 / 60);
  }
  frame();
  return { frame, movement };
}
window.world = {
  fishing, golf, makePad, camera: cameraSystem.camera,
  tick, move, driveCourse, quests, questSystem, questUI, diagHunt, timeTrial, trafficSystem,
  map: mapSystem, controller: controllerManager, huntStart, items: huntLayout(random),
  start: timeTrial.mapState().course.start,
};
