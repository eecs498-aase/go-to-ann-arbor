import * as THREE from 'three/webgpu';
import { STADIUM, N, radiiAt, FIELD_Y, WALL_TOP, SEAT_TOP, AISLE_IN, CONCOURSE } from './stadium-shape.js';
import { stadiumGround } from './terrain.js';
import { TIER, XBOX } from './device-tier.js';

const BLUE = 0x00274c, MAIZE = 0xffcb05, SCARLET = 0xbb0000;
const GAME_HOURS = 3.5;
const PUNT_AT = 0.30, OSU_END = 0.34, TD_AT = 0.88, GOAL_LINE = 45.7;
export const ALL_LOOP_SECONDS = 360;
export const GAME_DAY_PLAYS = [
  { name: 'Power Left', runner: 4, lateral: -11, cut: -3, formation: 0, pass: false },
  { name: 'Sweep Right', runner: 6, lateral: 16, cut: 2, formation: 1, pass: false },
  { name: 'Deep Post', runner: 9, lateral: 7, cut: -5, formation: 2, pass: true, throwAt: .17, catchAt: .48 },
  { name: 'Screen Left', runner: 2, lateral: -16, cut: 4, formation: 3, pass: true, throwAt: .12, catchAt: .3 },
  { name: 'Quarterback Draw', runner: 5, lateral: 1, cut: 5, formation: 4, pass: false },
  { name: 'Reverse Right', runner: 8, lateral: 18, cut: -6, formation: 5, pass: false },
  { name: 'Corner Route', runner: 10, lateral: 14, cut: 3, formation: 6, pass: true, throwAt: .2, catchAt: .52 },
  { name: 'Option Left', runner: 3, lateral: -14, cut: -2, formation: 7, pass: false },
  { name: 'Crossing Pass', runner: 7, lateral: -6, cut: 7, formation: 8, pass: true, throwAt: .14, catchAt: .42 },
  { name: 'Goal Line Push', runner: 5, lateral: 3, cut: -3, formation: 9, pass: false }
];

const clamp = (n) => Math.min(1, Math.max(0, n));
const lerp = (a, b, t) => a + (b - a) * t;
export function possessionAtHour(hour) {
  if (hour < 12 || hour >= 15.5) return null;
  const drive = (hour - 12) / GAME_HOURS * 10;
  const index = Math.min(9, Math.floor(drive));
  const progress = drive - index;
  if (progress < PUNT_AT) return { index, progress, phase: 'osu', down: Math.min(3, Math.floor(progress / PUNT_AT * 3) + 1),
    downProgress: progress / PUNT_AT * 3 % 1 };
  if (progress < OSU_END) return { index, progress, phase: 'punt', down: 4,
    downProgress: (progress - PUNT_AT) / (OSU_END - PUNT_AT) };
  if (progress < TD_AT) return { index, progress, phase: 'michigan', action: (progress - OSU_END) / (TD_AT - OSU_END) };
  return { index, progress, phase: 'celebrate', action: 1 };
}
export const scoreAtHour = (hour) => {
  if (hour <= 12) return 0;
  if (hour >= 15.5) return 70;
  const state = possessionAtHour(hour);
  return (state.index + (state.phase === 'celebrate' && ballPose(state).z >= GOAL_LINE ? 1 : 0)) * 7;
};
export const scoreAtPreviewSeconds = (seconds) => scoreAtHour(12 + seconds / 50 * GAME_HOURS);
export const allHourAtSeconds = (seconds) => 8 + (((seconds % ALL_LOOP_SECONDS) + ALL_LOOP_SECONDS) % ALL_LOOP_SECONDS) / ALL_LOOP_SECONDS * 9;
export const crowdShareAtHour = (hour) => hour < 10 ? 0 : hour < 12 ? (hour - 10) / 2
  : hour < 15.5 ? 1 : hour < 16 ? (16 - hour) / 0.5 : 0;
export const playAtHour = possessionAtHour;
export function playerPose(state, teamIndex, i) {
  const play = GAME_DAY_PLAYS[state.index];
  const lane = i - 5;
  if (state.phase === 'osu' || state.phase === 'punt') {
    const t = state.downProgress;
    if (teamIndex === 1) {
      const carrier = i === 5;
      return { x: carrier ? (state.down - 2) * 3 + t * (state.down - 2) * 2 : lane * 3.2 + Math.sin(i * 1.7 + state.down) * t * 2,
        z: carrier ? 19 - t * 5 : 20 + (i % 3) * 1.3 - t * (2 + i % 4), celebrate: false };
    }
    return { x: lane * 3.1 + Math.sin(i + state.down) * t * 1.7,
      z: 5 + (i % 3) * 1.3 + t * (6 + i % 4), celebrate: false };
  }
  const t = state.action;
  if (teamIndex === 0) {
    if (state.phase === 'celebrate') {
      return { x: play.lateral * .38 + lane * .75, z: 47.2 + (i % 3) * 1.4,
        celebrate: true };
    }
    if (i === play.runner) {
      const catchAt = play.catchAt ?? .1;
      const route = play.pass ? clamp(t / catchAt) : clamp(t / .1);
      const carry = play.pass ? clamp((t - catchAt) / (1 - catchAt)) : clamp((t - .1) / .9);
      const x = play.lateral * (play.pass ? .55 * route + .45 * carry : carry) + play.cut * Math.sin(carry * Math.PI);
      return { x, z: play.pass ? lerp(-28, 5 + state.index % 3 * 4, route) + (47.2 - (5 + state.index % 3 * 4)) * carry
        : lerp(-28, 47.2, carry), celebrate: false };
    }
    if (i === 5) return { x: Math.sin(t * 4 + state.index) * 1.2, z: -29 + t * (play.runner === 5 ? 76.2 : 7), celebrate: false };
    // Linemen hold blocks; receivers and backs take different cuts and depths.
    const blocker = i < 5;
    return { x: lane * 3.1 + (blocker ? Math.sin(t * 8 + i) * .7 : play.lateral * .27 * t + Math.sin(i * 2 + state.index) * 2 * t),
      z: -25 + (blocker ? t * 9 : t * (35 + (i * 7 + state.index * 3) % 22)), celebrate: false };
  }
  return { x: lane * 3.15 + play.lateral * .22 * t + Math.sin(i * 1.9 + state.index) * t * 1.6,
    z: -12 + (i % 3) * 1.6 + t * (22 + (i * 3 + state.index) % 12), celebrate: false };
}
export function ballPose(state) {
  if (state.phase === 'punt') {
    const t = state.downProgress;
    return { x: lerp(2, 0, t), y: 1.6 + Math.sin(t * Math.PI) * 5, z: lerp(18, -29, t), airborne: true };
  }
  if (state.phase === 'osu') {
    const carrier = playerPose(state, 1, 5);
    return { x: carrier.x, y: 1.25, z: carrier.z, airborne: false };
  }
  const play = GAME_DAY_PLAYS[state.index];
  const carrier = playerPose(state, 0, play.runner);
  if (state.phase === 'celebrate') return { x: carrier.x, y: 2.5, z: carrier.z, airborne: false };
  if (play.pass && state.action >= play.throwAt && state.action < play.catchAt) {
    const from = playerPose({ ...state, action: play.throwAt }, 0, 5);
    const to = playerPose({ ...state, action: play.catchAt }, 0, play.runner);
    const t = (state.action - play.throwAt) / (play.catchAt - play.throwAt);
    return { x: lerp(from.x, to.x, t), y: 1.8 + Math.sin(t * Math.PI) * 5.5,
      z: lerp(from.z, to.z, t), airborne: true };
  }
  if (play.pass && state.action < play.throwAt || !play.pass && state.action < .1) {
    const qb = playerPose(state, 0, 5);
    return { x: qb.x, y: 1.35, z: qb.z, airborne: false };
  }
  return { x: carrier.x, y: 1.25, z: carrier.z, airborne: false };
}

export function createMichiganGameDayStadium(scene) {
  const group = new THREE.Group();
  group.name = 'MichiganGameDayStadium';
  group.visible = false;
  scene.add(group);
  const geometries = new Set(), materials = new Set();
  const geo = (g) => { geometries.add(g); return g; };
  const mat = (hex) => { const m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.92 }); materials.add(m); return m; };
  const G = stadiumGround(), { cx, cz } = STADIUM;
  const dummy = new THREE.Object3D();

  // The seating follows the surveyed bowl. Two instanced meshes draw the whole crowd.
  const compact = TIER.name === 'phone' || TIER.name === 'slow' || XBOX;
  const rows = compact ? 38 : 68, columns = compact ? 72 : 112;
  const seats = [];
  for (let row = 0; row < rows; row++) for (let col = 0; col < columns; col++) {
    const a = (col + (row & 1) * 0.5) / columns * Math.PI * 2;
    if (Math.floor(a / (Math.PI * 2) * N) % 6 === 0) continue; // the stadium's existing aisles
    const [inner, outer] = radiiAt(a), seatRow = Math.floor((row + 0.5) * 72 / rows);
    const t = (seatRow + 0.5) / 72, tread = (seatRow + 1) / 72;
    const r = inner + AISLE_IN + (outer - CONCOURSE - inner - AISLE_IN) * t;
    seats.push({ x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r,
      y: G + WALL_TOP + (SEAT_TOP - WALL_TOP) * tread, yaw: a + Math.PI / 2,
      order: (Math.imul(row + 1, 2654435761) ^ Math.imul(col + 1, 2246822519)) >>> 0,
      color: [BLUE, BLUE, BLUE, MAIZE, 0xe4e0d2, 0x253957][(row * 19 + col * 7) % 6] });
  }
  seats.sort((a, b) => a.order - b.order); // filling/emptying stays spread around the bowl
  const crowd = new THREE.Group();
  crowd.name = 'MichiganStadiumSpectators';
  group.add(crowd);
  const crowdColors = [BLUE, MAIZE, 0xe4e0d2, 0x253957].map((hex) => new THREE.Color(hex));
  const body = new THREE.InstancedMesh(geo(new THREE.CylinderGeometry(0.29, 0.34, 0.78, 5)), mat(0xffffff), seats.length);
  const heads = new THREE.InstancedMesh(geo(new THREE.SphereGeometry(0.2, 5, 3)), mat(0xc99a75), seats.length);
  for (let i = 0; i < seats.length; i++) {
    const s = seats[i];
    dummy.position.set(s.x, s.y + 0.52, s.z);
    dummy.rotation.set(0, s.yaw, 0);
    dummy.updateMatrix(); body.setMatrixAt(i, dummy.matrix);
    body.setColorAt(i, crowdColors[s.color === BLUE ? 0 : s.color === MAIZE ? 1 : s.color === 0xe4e0d2 ? 2 : 3]);
    dummy.position.y = s.y + 1.12;
    dummy.updateMatrix(); heads.setMatrixAt(i, dummy.matrix);
  }
  for (const mesh of [body, heads]) {
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.castShadow = false;
    crowd.add(mesh);
  }
  body.instanceColor.needsUpdate = true;

  // The pitch in landmarks.js has this same centre and rotation.
  const field = new THREE.Group();
  field.name = 'MichiganOhioStatePlayers';
  field.position.set(STADIUM.pitch.cx, G + FIELD_Y + 0.04, STADIUM.pitch.cz);
  field.rotation.y = Math.PI / 2 - STADIUM.pitch.angle;
  group.add(field);
  const torso = geo(new THREE.CylinderGeometry(0.32, 0.38, 0.85, 6));
  const helmet = geo(new THREE.SphereGeometry(0.28, 7, 5));
  const legs = geo(new THREE.CylinderGeometry(0.13, 0.15, 0.65, 5));
  const arms = geo(new THREE.CylinderGeometry(0.105, 0.12, 0.65, 5));
  const teams = [
    { body: new THREE.InstancedMesh(torso, mat(BLUE), 11), helmet: new THREE.InstancedMesh(helmet, mat(MAIZE), 11) },
    { body: new THREE.InstancedMesh(torso, mat(SCARLET), 11), helmet: new THREE.InstancedMesh(helmet, mat(0xd8d8d8), 11) }
  ];
  const playerLegs = new THREE.InstancedMesh(legs, mat(0xf0f0ed), 44);
  const playerArms = new THREE.InstancedMesh(arms, mat(0xe7e4db), 44);
  for (const team of teams) { field.add(team.body, team.helmet); team.body.frustumCulled = team.helmet.frustumCulled = false; }
  field.add(playerLegs, playerArms);
  playerLegs.frustumCulled = playerArms.frustumCulled = false;
  const football = new THREE.Group();
  football.add(new THREE.Mesh(geo(new THREE.SphereGeometry(0.27, 10, 7)), mat(0x704126)));
  football.scale.set(0.75, 0.75, 1.1);
  for (const z of [-0.16, 0.16]) {
    const stripe = new THREE.Mesh(geo(new THREE.TorusGeometry(0.223, 0.02, 4, 12)), mat(0xf6f0de));
    stripe.position.z = z;
    football.add(stripe);
  }
  field.add(football);

  // A small dynamic plane sits in front of each existing GO BLUE video board.
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 330;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const boardMat = new THREE.MeshBasicNodeMaterial({ map: texture, side: THREE.DoubleSide });
  materials.add(boardMat);
  const boardGeo = geo(new THREE.PlaneGeometry(30.5, 9.6));
  const boards = new THREE.Group();
  boards.name = 'MichiganGameDayBoards';
  group.add(boards);
  for (const side of [-1, 1]) {
    const outer = radiiAt(side * Math.PI / 2)[1];
    const screen = new THREE.Mesh(boardGeo, boardMat);
    screen.position.set(cx, G + 23.5, cz + side * (outer - 2) - side * 1.25);
    if (side > 0) screen.rotation.y = Math.PI;
    boards.add(screen);
  }
  let shownScore = -1, shownStatus = '', lastMove = -Infinity, lastMotion = '';
  function drawBoard(status, score) {
    if (!ctx || (shownScore === score && shownStatus === status)) return;
    shownScore = score; shownStatus = status;
    ctx.fillStyle = '#00274c'; ctx.fillRect(0, 0, 1024, 330);
    ctx.strokeStyle = '#ffcb05'; ctx.lineWidth = 12; ctx.strokeRect(12, 12, 1000, 306);
    ctx.fillStyle = '#ffcb05'; ctx.textAlign = 'center';
    ctx.font = 'bold 48px system-ui'; ctx.fillText(status, 512, 69);
    ctx.font = 'bold 54px system-ui'; ctx.fillText('MICHIGAN     OHIO STATE', 512, 142);
    ctx.font = 'bold 126px system-ui'; ctx.fillText(`${score}  –  0`, 512, 282);
    texture.needsUpdate = true;
  }
  function movePlayers(state, exitProgress, seconds) {
    const ball = ballPose(state);
    for (let teamIndex = 0; teamIndex < 2; teamIndex++) for (let i = 0; i < 11; i++) {
      const team = teams[teamIndex];
      const lane = i - 5;
      const pose = playerPose(state, teamIndex, i);
      let { x, z } = pose;
      if (exitProgress >= 0) {
        const exit = Math.min(1, exitProgress);
        x += ((teamIndex ? 34 : -34) + lane * 0.3 - x) * exit;
        z += ((teamIndex ? 37 : -37) - z) * exit;
      }
      dummy.rotation.set(0, teamIndex ? Math.PI : 0, 0);
      dummy.position.set(x, 1.15, z); dummy.updateMatrix(); team.body.setMatrixAt(i, dummy.matrix);
      dummy.position.y = 1.8; dummy.updateMatrix(); team.helmet.setMatrixAt(i, dummy.matrix);
      for (const side of [-1, 1]) {
        dummy.position.set(x + side * 0.17, 0.43, z + side * Math.sin(seconds * 12 + i) * (pose.celebrate ? .04 : .12));
        dummy.updateMatrix(); playerLegs.setMatrixAt((teamIndex * 11 + i) * 2 + (side + 1) / 2, dummy.matrix);
        dummy.rotation.z = pose.celebrate ? side * .58 : side * (state.phase === 'osu' ? .18 : .27);
        dummy.position.set(x + side * .43, pose.celebrate ? 2.08 + Math.sin(seconds * 9 + i) * .12 : 1.2, z + .12);
        dummy.updateMatrix(); playerArms.setMatrixAt((teamIndex * 11 + i) * 2 + (side + 1) / 2, dummy.matrix);
        dummy.rotation.z = 0;
      }
    }
    for (const team of teams) { team.body.instanceMatrix.needsUpdate = true; team.helmet.instanceMatrix.needsUpdate = true; }
    playerLegs.instanceMatrix.needsUpdate = playerArms.instanceMatrix.needsUpdate = true;
    football.position.set(ball.x, ball.y, ball.z);
    football.rotation.x = ball.airborne ? seconds * 19 : 0;
  }
  function update(hour, seconds, finalPreview = false) {
    const occupancy = finalPreview ? 0 : crowdShareAtHour(hour);
    const count = Math.round(seats.length * occupancy);
    body.count = heads.count = count;
    crowd.visible = count > 0;
    const play = finalPreview ? null : possessionAtHour(hour);
    const leaving = !finalPreview && hour >= 15.5 && hour < 15.55;
    field.visible = !!play || leaving;
    football.visible = !!play;
    boards.visible = hour >= 12;
    group.visible = crowd.visible || field.visible || boards.visible;
    if (boards.visible) drawBoard(play ? play.phase === 'osu' ? `OHIO STATE · DOWN ${play.down}`
      : play.phase === 'punt' ? 'OHIO STATE · PUNT'
      : play.phase === 'celebrate' ? `TOUCHDOWN · ${play.index + 1}/10`
        : `MICHIGAN · ${GAME_DAY_PLAYS[play.index].name.toUpperCase()}` : 'FINAL', scoreAtHour(hour));
    if (!field.visible) { lastMotion = ''; return; }
    const key = play ? `${play.index}-${play.phase}-${play.down ?? 0}` : 'exit';
    if (key !== lastMotion || seconds - lastMove >= 0.05 || seconds < lastMove) {
      movePlayers(play ?? { index: 9, phase: 'celebrate', action: 1 }, leaving ? (hour - 15.5) / 0.05 : -1, seconds);
      lastMove = seconds;
      lastMotion = key;
    }
  }
  return { update, spectatorCount: seats.length, playerCount: 22,
    dispose() {
      group.removeFromParent();
      texture.dispose();
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    } };
}
