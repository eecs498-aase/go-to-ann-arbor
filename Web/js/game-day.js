import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hot, save, load, log } from '../lamp-game.js';
import { groundHeight } from './terrain.js';
import { STADIUM, radiiAt, carSurface, CONCOURSE } from './stadium-shape.js';
import { PersonCrowd, PersonRig, PERSON_STYLE } from './pedestrians.js';
import { findRoute } from './city-map.js';
import { GAMES, HALF, timeline, standing, won } from './game-day-games.js';

// Game Day: a football Saturday, played as a quest (class GameDay, made in main.js). The toolbar's Game Day list picks
// one of Michigan's real home games (game-day-games.js); the player wakes up at home, and the steps below take them to
// the tailgate on Ferry Field, Zingerman's, the marching band, the Big House (watched, not played: the score goes as
// it really went) and the bars of South U. What's drawn is plain for now: shapes standing in for the scenes to come.
//
// Rooms (home, the bars): a room is built when it's walked into, high over where its building stands (ROOM_UP), so
// nothing has to be cut out of the city; while the player is in one, `person.room` gives them its floor and walls
// (controllers.js getGroundHeight, resolveHorizontalCollision).
const ROOM_UP = 160;
const D2R = Math.PI / 180;
const out = (x, z, deg, d = 3) => ({ x: x + Math.sin(deg * D2R) * d, z: z + Math.cos(deg * D2R) * d, h: deg * D2R });

const HOME = { x: 725, z: -520, h: Math.PI / 2 };
const TAILGATE = { x: 400, z: 1215 };
const DELI = out(264.4, -557.8, -127);
const REVELLI = { x: 312, z: 1136 };
const GATE_A = -0.95; // the gate's angle round the bowl: its north-east side
const ring = (a, r) => ({ x: STADIUM.cx + Math.cos(a) * r, z: STADIUM.cz + Math.sin(a) * r });
const GATE = ring(GATE_A, radiiAt(GATE_A)[1] + 6), GATE_IN = ring(GATE_A, radiiAt(GATE_A)[1] - 3.5);
const SEAT = (() => { const [a, b] = radiiAt(Math.PI); return ring(Math.PI, a + (b - CONCOURSE - a) * 0.45); })();
const BARS = {
  jug: { name: 'The Brown Jug', ...out(1161.7, 525.6, -179), w: 11, d: 13, tall: 3.4, wall: 0x5d3a22, floor: 0x3b2a1e, trim: 0xd9b45a, frames: 22, tvs: 2 },
  charleys: { name: 'Good Time Charley\'s', ...out(1119.3, 527.6, 134), w: 15, d: 14, tall: 3.8, wall: 0x2f4034, floor: 0x55402c, trim: 0xffcb05, frames: 6, tvs: 5 },
  ricks: { name: 'Rick\'s American Cafe', ...out(1147.6, 576.9, -89), w: 13, d: 15, tall: 2.7, wall: 0x3a3544, floor: 0x35323a, trim: 0x7b2fd0, frames: 3, tvs: 2 },
  garage: { name: 'The Garage Bar', ...out(1127.7, 617.4, 91), w: 14, d: 11, tall: 3.2, wall: 0x6b6f73, floor: 0x85817a, trim: 0xd0552c, frames: 0, tvs: 2, open: true }
};
const STAND = { hip: [0, 0.95, 0], shoulder: [0, 1.45, 0], hand: [0.27, 0.86, 0.08], foot: [0.13, 0.07, 0], standing: true };
const CHEER = { hip: [0, 0.95, 0], shoulder: [0, 1.45, -0.02], hand: [0.3, 1.92, 0.12], foot: [0.16, 0.07, 0], standing: true };
const MAIZE = 0xffcb05, BLUE = 0x00274c;

// ---------------------------------------------------------------------------------------------------------------------
// Plain shapes: boxes [w, h, d, x, y (its foot), z, color], merged, shaded by which way each face looks
function boxes(list, dark = 1) {
  const c = new THREE.Color();
  const geo = mergeGeometries(list.map(([w, h, d, x, y, z, color]) => {
    const g = new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z).toNonIndexed(), n = g.attributes.normal, col = [];
    for (let i = 0; i < n.count; i++) {
      c.set(color).multiplyScalar(dark * (n.getY(i) > 0.5 ? 1 : n.getY(i) < -0.5 ? 0.5 : Math.abs(n.getX(i)) > 0.5 ? 0.72 : 0.86));
      col.push(c.r, c.g, c.b);
    }
    g.deleteAttribute('uv');
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return g;
  }));
  return geo;
}

const el = (tag, id, parent = document.body) => {
  document.getElementById(id)?.remove();
  const e = document.createElement(tag);
  e.id = id;
  parent.appendChild(e);
  return e;
};

export class GameDay {
  // teleport(x, z, heading), selectMode, selectTime, season(ymd or null), notice, onChange (the F hint's words changed)
  constructor(o) {
    Object.assign(this, o);
    this.s = null;       // the quest as it stands (saved): { id, step, did, corn, hits, beats, t, half, bars, drinks }
    this.near = null;    // what F would do here: { x, z, r, words, go }
    this.talk = null;    // the open dialog
    this.npcs = [];
    this.group = new THREE.Group();
    this.group.name = 'GameDay';
    this.scene.add(this.group);
    // rooms light themselves; what stands outdoors takes the sky's light
    this.indoor = new THREE.MeshBasicNodeMaterial({ vertexColors: true, fog: false });
    this.outdoor = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.85 });
    this.crowd = new PersonCrowd(48, { farDistance: 22, castShadow: false });
    this.crowd.meshes.forEach((m) => { m.visible = false; this.group.add(m); });
    this.root = new THREE.Object3D();
    const pin = new THREE.Mesh(new THREE.OctahedronGeometry(0.45).scale(1, 1.5, 1), new THREE.MeshBasicNodeMaterial({ color: MAIZE, fog: false }));
    pin.visible = false;
    this.group.add(this.pin = pin);
    this.card = el('div', 'game-day-card', document.querySelector('.hud-top-left') || document.body);
    this.bug = el('div', 'game-day-score');
    this.beatEl = el('div', 'game-day-beat');
    this.beatEl.innerHTML = '<b></b><div><i></i><u></u></div>';
    this.talkEl = el('div', 'game-day-talk');
    this.bindKeys();
    this.fillMenu();
  }

  get active() { return !!this.s; }
  get game() { return GAMES.find((g) => g.id === this.s?.id); }
  get person() { return this.cm.entities.person; }
  get onFoot() { const p = this.person; return this.cm.activeMode === 'person' && !p.fallen && !p.onBus && !p.chute; }
  // what the hint bar shows for what's held: 'cornhole', 'cheer' or null
  get holding() { return this.corn ? 'cornhole' : this.s?.step === 'watch' && !this.talk ? 'cheer' : null; }

  // ------------------------------------------------------------------------------------------------------------------
  // The steps
  start(id) {
    if (!GAMES.some((g) => g.id === id)) return;
    this.quit(true);
    this.s = { id, step: 'home', did: {}, corn: 0, hits: 0, beats: 0, t: 0, half: false, bars: [], drinks: 0 };
    this.dress();
    this.cm.entities.person.fallen = null;
    if (this.cm.activeMode !== 'person') this.selectMode('person');
    this.wakeUp();
    log(`[game day] started: ${this.game.name}`);
  }

  // the sky and the season of that Saturday
  dress() {
    this.season(this.game.date);
    this.selectTime(this.game.sky);
  }

  wakeUp() {
    this.teleport(HOME.x, HOME.z, HOME.h);
    this.enterRoom('home');
    this.go('home');
  }

  go(step) {
    const s = this.s;
    s.step = step;
    const at = this.target();
    this.mapSystem.waypoint = at && !this.room && step !== 'seat' ? { x: at.x, z: at.z, name: at.name } : null;
    this.makeScene();
    this.say();
    this.keep();
    this.onChange?.();
    log(`[game day] ${step}`);
  }

  // where this step is
  target() {
    switch (this.s?.step) {
      case 'tailgate': return { ...TAILGATE, name: 'Ferry Field' };
      case 'deli': return { ...DELI, name: 'Zingerman\'s Deli' };
      case 'band': return { ...REVELLI, name: 'Revelli Hall' };
      case 'gate': return { ...GATE, name: 'The Big House' };
      case 'seat': return { ...SEAT, name: 'Your seat' };
      case 'bars': return { ...BARS.jug, name: 'South U' };
      default: return null;
    }
  }

  say() {
    const s = this.s;
    if (!s) { this.card.classList.remove('show'); return; }
    const d = s.did, tick = (k) => (d[k] ? '✓' : '○');
    const [head, sub] = {
      home: ['Wake up', 'It\'s game day. Walk out the front door.'],
      tailgate: ['Tailgate at Ferry Field', `${tick('corn')} Play cornhole   ${tick('dog')} Eat a hot dog   ${tick('ticket')} Get your ticket from Sam`],
      deli: ['Zingerman\'s Deli', 'Pick up a sandwich before kickoff.'],
      band: ['Revelli Hall', 'Find the marching band.'],
      gate: ['To the Big House', 'March with the band to the gate.'],
      seat: ['Find your seat', 'It\'s on the west side, about halfway up.'],
      watch: ['Cheer!', 'Press when the bar reaches the mark.'],
      bars: [s.t >= timeline(this.game).end ? (won(this.game) ? 'Celebrate on South U' : 'Drown your sorrows') : 'Second half on South U', 'Pick a bar: Charley\'s, the Jug, Rick\'s or the Garage Bar.'],
      done: ['What a day', 'Head out whenever you like.']
    }[s.step];
    this.card.innerHTML = `<small>Game Day · vs. ${this.game.name}</small><b>${head}</b><span>${sub}</span>`;
    this.card.classList.add('show');
  }

  keep() { save('gameDay', this.s); }

  // taken up again where it was left (the app closed, or its code changed under it)
  resume() {
    const s = load('gameDay');
    if (!s || !GAMES.some((g) => g.id === s.id) || !s.did) return;
    this.s = s;
    if (s.step === 'done') { this.s = null; this.keep(); return; }
    if (s.step === 'watch' || s.step === 'seat') s.step = 'gate';
    this.dress();
    if (s.step === 'home') { if (this.cm.activeMode !== 'person') this.selectMode('person'); this.wakeUp(); return; }
    this.go(s.step);
  }

  quit(quiet) {
    if (!this.s) return;
    if (this.room) this.leaveRoom();
    this.closeTalk();
    this.corn = null; this.beat = null;
    this.person.quest = null;
    this.person.rig.placed = false;
    if (this.cameraSystem.override === this.seatCam) this.cameraSystem.override = null;
    this.s = null;
    this.mapSystem.waypoint = null;
    this.clearScene();
    this.bug.classList.remove('show');
    this.beatEl.classList.remove('show');
    this.say();
    this.keep();
    this.season(null);
    if (!quiet) { this.selectTime('now'); this.notice('Game Day is over', 2.5); }
    this.onChange?.();
    log('[game day] ended');
  }

  // straight to where this step is (the list's Skip ahead)
  skip() {
    const s = this.s;
    if (!s) return;
    this.closeTalk();
    if (s.step === 'watch') { s.t = s.t < HALF ? HALF : timeline(this.game).end; return; }
    if (s.step === 'bars' && this.room) { s.t = timeline(this.game).end; return; }
    if (this.room) this.leaveRoom();
    if (this.s?.step === 'home') this.go('tailgate');
    if (!this.s) return;
    if (this.cm.activeMode !== 'person') this.selectMode('person');
    if (this.s.step === 'seat') { this.put(SEAT.x, SEAT.z, Math.PI / 2); return; }
    const at = this.target();
    if (!at) return;
    this.teleport(at.x, at.z, at.h ?? 0);
    this.mapSystem.waypoint = null;
  }

  // ------------------------------------------------------------------------------------------------------------------
  // Getting about
  put(x, z, heading, y) {
    const p = this.person;
    p.position.set(x, y ?? this.cm.getGroundHeight(x, z, 'person'), z);
    p.heading = heading;
    p.speed = p.verticalVel = 0;
    p.jumping = false; p.jumpPrep = 0; p.fallen = null; p.swimming = false;
    p.rig.placed = false;
    this.cm.resetInput();
    this.cameraSystem.resetForTeleport();
  }

  enterRoom(id) {
    const p = this.person;
    const at = id === 'home' ? { ...HOME, name: 'Home', w: 9, d: 10, tall: 2.8, wall: 0xd9cfb8, floor: 0x8a6a48, trim: BLUE, tvs: 0, frames: 3 } : BARS[id];
    const back = { x: at.x, y: groundHeight(at.x, at.z), z: at.z };
    const y = back.y + ROOM_UP, hw = at.w / 2, hd = at.d / 2;
    const L = [], solid = [];
    const add = (w, h, d, x, yy, z, color, block) => { L.push([w, h, d, x, yy, z, color]); if (block) solid.push([x - w / 2, x + w / 2, z - d / 2, z + d / 2]); };
    const T = 0.2;
    add(at.w, T, at.d, 0, -T, 0, at.floor);
    if (!at.open) add(at.w, T, at.d, 0, at.tall, 0, new THREE.Color(at.wall).multiplyScalar(0.7).getHex());
    for (const s of [-1, 1]) {
      add(T, at.tall, at.d, s * (hw + T / 2), 0, 0, at.wall);
      add(at.w, at.tall, T, 0, 0, s * (hd + T / 2), at.wall);
      add(0.04, 0.12, at.d, s * (hw - 0.02), 1, 0, at.trim);
    }
    // the front door, on +z
    add(1.2, 2.2, 0.08, 0, 0, hd - 0.04, at.trim);
    add(0.08, 0.08, 0.12, 0.45, 1, hd - 0.12, 0xdddddd);
    for (let i = 0; i < at.frames; i++) {
      const left = i % 2 ? 1 : -1, k = Math.floor(i / 2);
      add(0.05, 0.5, 0.65, left * (hw - 0.03), 1.4 + (k % 2) * 0.65, -hd + 1 + (k * 0.9) % (at.d - 2), k % 3 ? (k % 2 ? MAIZE : 0xe8e2d2) : BLUE);
    }
    const spots = [], people = [];
    const room = this.room = { id, at, from: back, y, ox: at.x, oz: at.z };
    const exit = { x: at.x, z: at.z + hd - 0.6, r: 1.7, words: id === 'home' ? 'Walk out' : 'Leave', go: () => this.walkOut() };
    if (id === 'home') {
      add(2, 0.5, 2.2, -2.9, 0, -3.4, 0x6b4a30, true); add(1.9, 0.15, 1.5, -2.9, 0.5, -3.1, BLUE); add(1.5, 0.15, 0.5, -2.9, 0.5, -4.2, 0xf2f2f2);
      add(1.6, 0.75, 0.7, 3.2, 0, -4, 0x7a5a3a, true); add(0.5, 0.35, 0.05, 3.2, 0.8, -4.1, 0x222831);
      add(0.9, 0.8, 2.2, 3.7, 0, 0.5, 0x4a5a78, true);
      add(0.05, 1, 1.6, -hw + 0.03, 1.2, 1, MAIZE);
    } else {
      // the bar along the far wall, its shelf and stools
      add(at.w * 0.7, 1.05, 0.7, 0, 0, -hd + 2, 0x4a2f1c, true);
      add(at.w * 0.72, 0.06, 0.85, 0, 1.05, -hd + 2, 0x7a4c2a);
      for (let i = 0; i < 12; i++) add(0.1, 0.32, 0.1, -at.w * 0.3 + i * at.w * 0.055, 1.6, -hd + 0.2, [0x9c4a1a, 0x2f6f3a, 0xc9a94a, 0x8a1f2a][i % 4]);
      for (let i = -2; i <= 2; i++) add(0.35, 0.72, 0.35, i * at.w * 0.13, 0, -hd + 3, 0x22242a, true);
      for (const s of [-1, 1]) for (const z of [-0.5, 2.8]) add(1.1, 0.95, 1.1, s * (hw - 1.8), 0, z, 0x6a4528, true);
      spots.push({ x: at.x, z: at.z - hd + 3.2, r: 2.2, words: 'Order at the bar', go: () => this.order() });
      people.push([0, -hd + 1.1, 0, 'Bartender']);
      for (let i = 0; i < 11; i++) people.push([(i % 2 ? 1 : -1) * (1.5 + (i * 1.37) % (hw - 2.6)), -hd + 3.9 + (i * 1.9) % (at.d - 6.2), Math.PI, '']);
    }
    const mesh = new THREE.Mesh(boxes(L), this.indoor);
    room.group = new THREE.Group();
    room.group.position.set(at.x, y, at.z);
    room.group.add(mesh);
    // the televisions, over the bar and along the sides
    for (let i = 0; i < at.tvs; i++) {
      const tv = new THREE.Mesh(this.tvGeo ??= new THREE.PlaneGeometry(1.9, 0.95), this.tvMaterial());
      const side = i < 1 || (i < 3 && at.tvs > 2);
      if (side) tv.position.set(i === 0 ? 0 : i === 1 ? -at.w * 0.3 : at.w * 0.3, Math.min(2.35, at.tall - 0.6), -hd + 0.12);
      else { const s = i % 2 ? 1 : -1; tv.position.set(s * (hw - 0.12), Math.min(2.3, at.tall - 0.6), 0.5); tv.rotation.y = -s * Math.PI / 2; }
      room.group.add(tv);
    }
    this.group.add(room.group);
    room.spots = [exit, ...spots];
    // `floor` the floor's height there (null away from it), `keep` holds whoever's in it between the walls
    p.room = {
      from: back,
      floor: (x, z) => (Math.abs(x - at.x) < hw + 1 && Math.abs(z - at.z) < hd + 1 ? y : null),
      keep: (pos) => {
        const m = 0.4;
        pos.x = Math.max(at.x - hw + m, Math.min(at.x + hw - m, pos.x));
        pos.z = Math.max(at.z - hd + m, Math.min(at.z + hd - m, pos.z));
        for (const [x0, x1, z0, z1] of solid) {
          const lx = pos.x - at.x, lz = pos.z - at.z;
          if (lx <= x0 - m || lx >= x1 + m || lz <= z0 - m || lz >= z1 + m) continue;
          const push = [lx - x0 + m, x1 + m - lx, lz - z0 + m, z1 + m - lz], k = push.indexOf(Math.min(...push));
          if (k === 0) pos.x -= push[0]; else if (k === 1) pos.x += push[1]; else if (k === 2) pos.z -= push[2]; else pos.z += push[3];
        }
      }
    };
    this.npcs = people.map(([x, z, h, name], i) => this.person3(at.x + x, at.z + z, h, name, '', i + 40, y));
    this.put(at.x, id === 'home' ? at.z - 1 : at.z + hd - 1.6, id === 'home' ? 0 : Math.PI, y);
    this.roomCam ??= (dt, pos, look) => this.inside(dt, pos, look);
    this.cameraSystem.override = this.roomCam;
    this.mapSystem.waypoint = null;
    this.onChange?.();
  }

  // the view in a room: over the player's shoulder, kept between its walls
  inside(dt, pos, look) {
    const r = this.room, p = this.person;
    if (!r) return false;
    const a = p.heading + this.cameraSystem.orbitYawOffset, hw = r.at.w / 2 - 0.35, hd = r.at.d / 2 - 0.35;
    const x = p.position.x - Math.sin(a) * 3.4, z = p.position.z - Math.cos(a) * 3.4;
    pos.set(Math.max(r.ox - hw, Math.min(r.ox + hw, x)), r.y + Math.min(2.3, r.at.tall - 0.3), Math.max(r.oz - hd, Math.min(r.oz + hd, z)));
    look.set(p.position.x + Math.sin(a) * 2, r.y + 1.35, p.position.z + Math.cos(a) * 2);
    return 8;
  }

  // out of the room; `moved`: the player is somewhere else already (a teleport, another way of getting about)
  leaveRoom(moved = false) {
    const r = this.room;
    if (!r) return;
    this.room = null;
    this.person.room = null;
    r.group.removeFromParent();
    r.group.children[0].geometry.dispose();
    this.npcs = [];
    if (this.cameraSystem.override === this.roomCam) { this.cameraSystem.override = null; this.cameraSystem.followEntity = null; }
    if (!moved) this.teleport(r.at.x, r.at.z, r.at.h);
    if (this.s) this.makeScene();
  }

  walkOut() {
    const home = this.room.id === 'home';
    this.leaveRoom();
    if (!this.s) return;
    if (home) { this.go('tailgate'); this.notice('Follow the GPS to Ferry Field', 3); }
    else if (this.s.step === 'done') this.quit();
    else this.go(this.s.step);
  }

  tvMaterial() {
    if (this.tv) return this.tv.material;
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 256;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    this.tv = { canvas, texture, shown: '', material: new THREE.MeshBasicNodeMaterial({ map: texture, fog: false }) };
    return this.tv.material;
  }
  drawTv(st) {
    const key = `${st.us}-${st.them}-${st.label}`;
    if (!this.tv || this.tv.shown === key) return;
    this.tv.shown = key;
    const c = this.tv.canvas.getContext('2d');
    c.fillStyle = '#2f6b34'; c.fillRect(0, 0, 512, 256);
    c.fillStyle = '#3a7a3f'; for (let i = 0; i < 6; i += 2) c.fillRect(i * 86, 0, 86, 160);
    c.fillStyle = '#00274c'; c.fillRect(0, 150, 256, 106);
    c.fillStyle = '#4a4f55'; c.fillRect(256, 150, 256, 106);
    c.font = '800 46px system-ui, sans-serif'; c.textAlign = 'center';
    c.fillStyle = '#ffcb05'; c.fillText(`MICH ${st.us}`, 128, 205);
    c.fillStyle = '#fff'; c.fillText(`${this.game.abbr} ${st.them}`, 384, 205);
    c.font = '600 26px system-ui, sans-serif'; c.fillText(st.label, 256, 245);
    this.tv.texture.needsUpdate = true;
  }

  // ------------------------------------------------------------------------------------------------------------------
  // People and what stands about
  person3(x, z, h, name, line, seed, y) {
    const female = (seed * 7) % 3 === 0;
    const rig = new PersonRig({ seed: 900 + seed * 3.7, female, scale: 0.92 + ((seed * 0.37) % 1) * 0.12, hair: (seed * 0.61) % 1 });
    rig.setStyle(PERSON_STYLE.CASUAL + (seed % 4 ? PERSON_STYLE.MAIZE_BLUE : 0));
    return { x, z, h, name, line, rig, y: y ?? this.cm.getGroundHeight(x, z, 'person'), seed };
  }

  clearScene() {
    this.npcs = this.room ? this.npcs : [];
    this.band = null;
    if (this.set) { this.set.mesh.removeFromParent(); this.set.mesh.geometry.dispose(); if (this.set.bag) this.set.bag.removeFromParent(); this.set = null; }
  }

  makeScene() {
    if (this.room) return;
    const step = this.s.step;
    if (step === 'tailgate' && this.set?.name === 'tailgate') return;
    if ((step === 'band' || step === 'gate') && this.band) return;
    this.clearScene();
    if (step === 'tailgate') this.makeTailgate();
    if (step === 'band' || step === 'gate') this.makeBand();
  }

  makeTailgate() {
    const { x: X, z: Z } = TAILGATE, L = [], y0 = groundHeight(X, Z);
    const g = (x, z) => groundHeight(X + x, Z + z) - y0;
    const add = (w, h, d, x, y, z, c) => L.push([w, h, d, x, g(x, z) + y, z, c]);
    for (let i = 0; i < 12; i++) {
      const x = (i % 6) * 8 - 20, z = i < 6 ? -9 : 9, c = i % 2 ? MAIZE : BLUE;
      for (const px of [-1.7, 1.7]) for (const pz of [-1.7, 1.7]) add(0.07, 2.5, 0.07, x + px, 0, z + pz, 0xd8dadc);
      for (let k = 0; k < 4; k++) add(3.8 - k * 0.95, 0.24, 3.8 - k * 0.95, x, 2.4 + k * 0.24, z, c);
      add(1.8, 0.06, 0.75, x, 0.72, z - 0.6, 0xe9e6dd); add(0.06, 0.72, 0.6, x - 0.8, 0, z - 0.6, 0x888888); add(0.06, 0.72, 0.6, x + 0.8, 0, z - 0.6, 0x888888);
      add(0.6, 0.4, 0.4, x + 1.2, 0, z + 0.9, i % 3 ? 0xc23b30 : 0x2b65b5);
    }
    // the grill, the cooler, and the two cornhole boards 8 m apart
    add(1.1, 0.35, 0.6, 4, 0.75, 4.5, 0x22252a); for (const s of [-0.45, 0.45]) add(0.07, 0.75, 0.5, 4 + s, 0, 4.5, 0x22252a);
    add(0.8, 0.5, 0.5, -4, 0, 5, 0xd23b2f);
    for (const x of [-4, 4]) { add(1.2, 0.2, 0.62, x, 0.05, 0, x < 0 ? BLUE : MAIZE); add(0.16, 0.02, 0.16, x + 0.3, 0.25, 0, 0x111111); }
    const mesh = new THREE.Mesh(boxes(L), this.outdoor);
    mesh.position.set(X, y0, Z);
    mesh.castShadow = mesh.receiveShadow = true;
    this.group.add(mesh);
    const bag = new THREE.Mesh(this.bagGeo ??= new THREE.BoxGeometry(0.16, 0.06, 0.16), new THREE.MeshBasicNodeMaterial({ color: 0xc9362c }));
    bag.visible = false;
    this.group.add(bag);
    this.set = { name: 'tailgate', mesh, bag };
    const P = [
      [5.2, 5.6, Math.PI, 'Dave', 'Dogs are hot! Best on Ferry Field. Grab one off the grill.'],
      [-12, 5.5, 1, 'Maya', 'I\'ve been out here since six. My voice is already gone. Go Blue!'],
      [-11, 6.4, 2.6, 'Chris', 'My grandpa has had the same seats since 1969. Row 62, bench, no back.'],
      [12, -5, 2, 'Priya', 'You\'re a senior, right? Soak it in. It goes by fast.'],
      [13, -6, -1.4, 'Tom', 'The band marches from Revelli Hall before kickoff. Don\'t miss it.'],
      [20, 5.5, -2, 'Jess', 'South U is going to be a zoo after this. Get to Rick\'s before the line does.'],
      [-19, -5, 0.6, 'Marcus', 'If you\'ve had a drink, don\'t drive. AAPD is everywhere today.'],
      [-3, -5.5, 0, 'Sam', ''],
      [2, -2.2, -0.6, '', ''], [0.5, 2.4, Math.PI, '', ''], [9, 8, 3, '', ''], [-20, 8, 1.5, '', ''], [-5, 8.5, 2, '', ''], [19, -8, -1, '', '']
    ];
    this.npcs = P.map(([x, z, h, name, line], i) => this.person3(X + x, Z + z, h, name, line, i + 1));
  }

  // the band: six ranks of four, along the streets from Revelli Hall to the gate once the player comes up
  makeBand() {
    const pts = findRoute(REVELLI.x, REVELLI.z, GATE.x, GATE.z);
    let d = 0;
    const path = pts.map((p, i) => { if (i) d += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z); return { x: p.x, z: p.z, d }; });
    this.band = { path, len: d, at: 14, going: this.s.step === 'gate' };
    this.npcs = [];
    for (let i = 0; i < 24; i++) this.npcs.push({ ...this.person3(REVELLI.x, REVELLI.z, 0, '', '', i * 4 + 1), file: i % 4, rank: Math.floor(i / 4) });
    log(`[game day] the band's march is ${Math.round(d)} m`);
  }
  bandFrame(dt) {
    const b = this.band, n = b.path.length;
    if (b.going) b.at = Math.min(b.len, b.at + 1.9 * dt);
    for (const p of this.npcs) {
      const d = Math.max(0, b.at - p.rank * 2);
      let i = 1;
      while (i < n - 1 && b.path[i].d < d) i++;
      const A = b.path[i - 1], B = b.path[i], len = B.d - A.d || 1, k = Math.min(1, (d - A.d) / len);
      const ux = (B.x - A.x) / len, uz = (B.z - A.z) / len, side = (p.file - 1.5) * 1.3;
      p.x = A.x + (B.x - A.x) * k - uz * side;
      p.z = A.z + (B.z - A.z) * k + ux * side;
      p.h = Math.atan2(ux, uz);
      p.y = this.cm.getGroundHeight(p.x, p.z, 'person');
    }
  }

  drawPeople(dt) {
    const c = this.crowd, cam = this.cameraSystem.camera.position;
    c.begin();
    let shown = 0;
    const cheering = this.room && this.room.id !== 'home' && this.s && this.s.t >= timeline(this.game).end && won(this.game);
    for (const p of this.npcs) {
      const d = Math.hypot(cam.x - p.x, cam.z - p.z);
      if (d > 140) continue;
      if (cheering && p.name !== 'Bartender') {
        this.root.position.set(p.x, p.y + Math.abs(Math.sin(this.clock * 6 + p.seed)) * 0.22, p.z);
        this.root.rotation.set(0, p.h, 0);
        p.rig.perch(this.root, CHEER);
      } else p.rig.update(dt, p.x, p.z, p.h, () => p.y);
      c.add(p.rig, d);
      shown++;
    }
    c.end();
    for (const m of c.meshes) if (!shown) m.visible = false;
  }

  // ------------------------------------------------------------------------------------------------------------------
  // What F does here
  spots() {
    const s = this.s;
    if (!s) return [];
    if (this.room) return this.room.spots;
    const L = [];
    if (s.step === 'tailgate') {
      const { x, z } = TAILGATE;
      L.push({ x: x - 4, z: z + 1.2, r: 2.2, words: 'Play cornhole', go: () => this.playCornhole() });
      L.push({ x: x + 4, z: z + 3.6, r: 2, words: 'Eat a hot dog', go: () => this.eat() });
      L.push({ x: x - 4, z: z + 5, r: 1.8, words: 'Grab a beer', go: () => this.drink('That hits the spot.') });
      for (const p of this.npcs) if (p.name && !(p.name === 'Dave' && !s.did.dog)) L.push({ x: p.x, z: p.z, r: 2, words: `Talk to ${p.name}`, go: () => this.chat(p) });
    } else if (s.step === 'deli') L.push({ ...DELI, r: 5, words: 'Order a sandwich', go: () => this.sandwich() });
    else if (s.step === 'gate') L.push({ ...GATE, r: 9, words: 'Show your ticket', go: () => this.enterStadium() });
    else if (s.step === 'seat') L.push({ ...SEAT, r: 3.5, words: 'Take your seat', go: () => this.sit() });
    else if (s.step === 'bars') for (const [id, b] of Object.entries(BARS)) L.push({ x: b.x, z: b.z, r: 5, words: `Go into ${b.name}`, go: () => this.enterBar(id) });
    return L;
  }

  // the words for F, or null where it isn't this quest's business
  words() {
    if (!this.s) return null;
    if (this.talk) return '';
    if (this.corn) return 'Stop playing';
    if (this.s.step === 'watch') return '';
    return this.near ? this.near.words : this.room ? '' : null;
  }
  // F: whether it was taken
  act() {
    if (!this.s || !this.onFoot) return false;
    if (this.talk) { this.choose(); return true; }
    if (this.corn) { this.corn = null; this.letGo(); return true; }
    if (this.s.step === 'watch') return true;
    if (this.near) { const n = this.near; this.near = null; n.go(); return true; }
    return !!this.room;
  }

  chat(p) {
    const s = this.s;
    p.h = Math.atan2(this.person.position.x - p.x, this.person.position.z - p.z);
    if (p.name !== 'Sam') { this.open(p.name, p.line, [['Go Blue!']]); return; }
    if (s.did.corn && s.did.dog) {
      this.open('Sam', `There you are! Here's your ticket for ${this.game.name}. Grab a sandwich at Zingerman's and I'll see you inside.`, [['Thanks, Sam', () => { s.did.ticket = true; this.go('deli'); }]]);
    } else this.open('Sam', `I've got your ticket. But first: ${[!s.did.corn && 'beat me at cornhole', !s.did.dog && 'eat a hot dog'].filter(Boolean).join(' and ')}. It's tradition.`, [['Deal']]);
  }

  eat() {
    this.s.did.dog = true;
    this.say(); this.keep();
    this.open('Dave', 'One with everything, coming up. ... Good, right?', [['So good']]);
  }

  // (the drinks are counted for what the police make of driving after one)
  drink(words) {
    this.s.drinks++;
    this.keep();
    this.notice(words, 2);
  }

  sandwich() {
    const done = (what) => { this.s.did.sandwich = what; this.go('band'); this.notice('Now find the marching band at Revelli Hall', 3); };
    this.open('Zingerman\'s', 'Welcome to Zingerman\'s! What can we make you?', [['Corned beef Reuben', () => done('reuben')], ['Turkey sandwich', () => done('turkey')], ['Veggie sandwich', () => done('veggie')]]);
  }

  enterStadium() {
    this.put(GATE_IN.x, GATE_IN.z, Math.atan2(STADIUM.cx - GATE_IN.x, STADIUM.cz - GATE_IN.z));
    this.go('seat');
    this.notice('Welcome to the Big House', 3);
  }
  leaveStadium() {
    this.person.quest = null;
    if (this.cameraSystem.override === this.seatCam) { this.cameraSystem.override = null; this.cameraSystem.followEntity = null; }
    this.beat = null;
    this.beatEl.classList.remove('show');
    this.teleport(GATE.x, GATE.z, GATE_A + Math.PI / 2);
    this.go('bars');
  }

  sit() {
    this.put(SEAT.x, SEAT.z, Math.PI / 2);
    this.sitPose = { ...this.cm._sitPose({ hipY: 0.45 }) };
    this.person.quest = { pose: this.sitPose };
    this.seatCam ??= (dt, pos, look) => {
      if (this.s?.step !== 'watch') return false;
      const p = this.person.position;
      pos.set(p.x - 3.2, p.y + 2.6, p.z + 0.9);
      look.set(STADIUM.cx, p.y - 6, STADIUM.cz);
      return 3;
    };
    this.cameraSystem.override = this.seatCam;
    this.beatIn = 5;
    this.go('watch');
    this.mapSystem.waypoint = null;
    this.notice(`Kickoff! Michigan vs. ${this.game.rank ? `No. ${this.game.rank} ` : ''}${this.game.name}`, 3);
  }

  enterBar(id) {
    this.enterRoom(id);
    if (!this.s.bars.includes(id)) this.s.bars.push(id);
    this.keep();
    if (this.s.t >= timeline(this.game).end) this.notice(won(this.game) ? 'The whole bar is celebrating!' : 'It\'s quiet in here.', 3);
  }

  order() {
    const over = this.s.t >= timeline(this.game).end, win = won(this.game);
    const after = () => { if (over && this.s.step !== 'done') this.finish(); };
    this.open('Bartender', !over ? 'Big second half. What\'ll it be?' : win ? 'What a win! What are you having?' : 'Tough one. What\'ll it be?', [
      [over && win ? 'A round for everyone' : 'A beer', () => { this.drink('Cheers!'); after(); }],
      ['Just water', () => { this.notice('Good call.', 2); after(); }],
      ['Nothing yet', null]
    ]);
  }

  finish() {
    const s = this.s, st = standing(this.game, 1e9);
    s.step = 'done';
    this.say(); this.keep();
    const spirit = s.beats ? Math.round(100 * s.hits / s.beats) : 0;
    this.open(won(this.game) ? 'Hail to the Victors!' : 'There\'s always next week',
      `Michigan ${st.us}, ${this.game.name} ${st.them}. Cornhole: ${s.corn} points. ${s.beats ? `Spirit: ${spirit}%. ` : ''}Bars: ${s.bars.length} of 4.`, [['What a day']]);
  }

  // ------------------------------------------------------------------------------------------------------------------
  // Talking: who, what they say, and the answers [[words, what it does]]
  open(who, text, answers) {
    this.cm.resetInput();
    this.talk = { answers, i: 0, stick: 0, up: true, t: 0 };
    this.person.quest ||= { pose: STAND };
    this.talkEl.replaceChildren();
    const b = document.createElement('b'), t = document.createElement('p'), row = document.createElement('div');
    b.textContent = who; t.textContent = text;
    answers.forEach(([words], i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.tabIndex = -1;
      btn.textContent = words;
      btn.addEventListener('click', () => { if (this.talk) { this.talk.i = i; this.choose(); } });
      row.appendChild(btn);
    });
    this.talkEl.append(b, t, row);
    this.talkEl.classList.add('show');
    document.body.classList.add('game-day-talking');
    this.mark();
    this.onChange?.();
  }
  mark() { [...this.talkEl.querySelectorAll('button')].forEach((b, i) => b.classList.toggle('on', i === this.talk?.i)); }
  step(n) { const t = this.talk, k = t.answers.length; t.i = (t.i + n + k) % k; this.mark(); }
  choose() {
    const t = this.talk;
    if (!t || t.t < 0.25) return; // (not by the press that opened it)
    const f = t.answers[t.i][1];
    this.closeTalk();
    f?.();
  }
  closeTalk() {
    if (!this.talk) return;
    this.talk = null;
    this.talkEl.classList.remove('show');
    document.body.classList.remove('game-day-talking');
    this.mute = 0.3;
    if (this.s?.step !== 'watch') this.letGo();
    this.onChange?.();
  }
  letGo() { this.person.quest = null; this.person.rig.placed = false; this.beatEl.classList.remove('show'); this.onChange?.(); }

  // while it's open, the keys are the dialog's
  bindKeys() {
    this.listening = new AbortController();
    window.addEventListener('keydown', (e) => {
      if (!this.talk) return;
      const k = e.code, n = { ArrowUp: -1, ArrowLeft: -1, KeyW: -1, KeyA: -1, ArrowDown: 1, ArrowRight: 1, KeyS: 1, KeyD: 1 }[k];
      if (!n && k !== 'Enter' && k !== 'Space' && k !== 'KeyF') return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.repeat) return;
      if (n) this.step(n); else this.choose();
    }, { capture: true, signal: this.listening.signal });
  }

  // ------------------------------------------------------------------------------------------------------------------
  // Cornhole: four bags; the bar sweeps, and the nearer its mark the throw, the nearer the hole
  playCornhole() {
    this.put(TAILGATE.x - 4.6, TAILGATE.z + 0.6, Math.PI / 2);
    this.person.quest = { pose: STAND };
    this.corn = { bag: 0, pts: 0, t: 0, fly: null };
    this.notice('Four bags. Throw when the bar hits the mark.', 3);
    this.onChange?.();
  }
  cornFrame(dt, press) {
    const c = this.corn, bag = this.set?.bag;
    if (!bag || this.s.step !== 'tailgate') { this.corn = null; return; }
    c.t += dt;
    const x0 = TAILGATE.x - 4.2, z = TAILGATE.z, y0 = this.person.position.y;
    if (c.fly) {
      const f = c.fly;
      f.t += dt;
      const u = Math.min(1, f.t / 0.9);
      bag.position.set(x0 + (f.x - x0) * u, y0 + 1 + (f.y - y0 - 1) * u + Math.sin(u * Math.PI) * 2, z + 0.5 * (1 - u));
      bag.rotation.set(f.t * 5, f.t * 3, 0);
      this.person.quest.pose = u < 0.3 ? CHEER : STAND;
      if (f.t < 1.7) return;
      c.fly = null; bag.visible = false;
      if (c.bag >= 4) {
        this.s.did.corn = true;
        this.s.corn = Math.max(this.s.corn, c.pts);
        this.corn = null;
        this.letGo(); this.say(); this.keep();
        this.open('Sam', c.pts >= 8 ? `${c.pts} points? You're a ringer!` : c.pts >= 3 ? `${c.pts} points. Not bad, not bad.` : `${c.pts} points. We'll call that a warm-up.`, [['Good game']]);
      }
      return;
    }
    const sweep = 0.5 - 0.5 * Math.cos(c.t * 3.6);
    this.showBar(`Bag ${c.bag + 1} of 4 · ${c.pts} points`, sweep, 0.72, 0.09);
    if (!press) return;
    const off = sweep - 0.72, pts = Math.abs(off) < 0.045 ? 3 : Math.abs(off) < 0.14 ? 1 : 0;
    c.pts += pts; c.bag++;
    const x = TAILGATE.x + 4.3 + off * 6;
    c.fly = { t: 0, x, y: (pts ? y0 + (pts === 3 ? 0.05 : 0.28) : groundHeight(x, z) + 0.05) };
    bag.visible = true;
    this.notice(pts === 3 ? 'In the hole! 3 points' : pts ? 'On the board. 1 point' : off > 0 ? 'Too long' : 'Too short', 1.4);
    this.beatEl.classList.remove('show');
  }

  // the bar over the hints: its words, how far it's filled, and the mark to press at (its middle and width)
  showBar(words, fill, mark, width) {
    const b = this.beatEl;
    if (b.firstChild.textContent !== words) b.firstChild.textContent = words;
    const [i, u] = b.lastChild.children;
    i.style.transform = `scaleX(${fill.toFixed(3)})`;
    u.style.left = `${(mark - width / 2) * 100}%`;
    u.style.width = `${width * 100}%`;
    b.classList.add('show');
  }

  // ------------------------------------------------------------------------------------------------------------------
  // The game: the clock, the scores as they came, and the cheers to time
  gameFrame(dt, press) {
    const s = this.s, g = this.game, end = timeline(g).end, inBar = s.step === 'bars' && this.room;
    const watching = s.step === 'watch';
    if (!watching && !inBar) { this.bug.classList.toggle('show', s.step === 'bars'); if (s.step !== 'bars') return; }
    if ((watching || inBar) && !this.talk && s.t < end) {
      s.t = Math.min(end, s.t + dt);
      if (watching && !s.half && s.t >= HALF) { s.t = HALF; s.half = true; this.halftime(); }
    }
    if (watching && s.t >= end && !this.talk) this.finalWhistle();
    if (!this.s) return;
    const st = standing(g, s.t);
    this.drawTv(st);
    const key = `${st.us}|${st.them}|${st.label}`;
    if (this.bugShown !== key) {
      this.bugShown = key;
      this.bug.innerHTML = `<b class="m">MICH <i>${st.us}</i></b><b>${g.abbr} <i>${st.them}</i></b><span>${s.t === HALF ? 'Halftime' : st.label}</span>`;
    }
    this.bug.classList.add('show');
    // a score since the last frame (not those already in as it's first looked at)
    const points = st.us + st.them;
    if (this.points != null && points > this.points && st.last) {
      const us = st.last.who === 'M';
      this.notice(`${us ? 'Michigan' : g.name}! ${st.last.what}`, 3.5);
      if (us && watching) this.beatIn = 1.2;
    }
    this.points = points;
    if (st.over && inBar && !this.over) { this.over = true; this.say(); this.notice(won(g) ? 'MICHIGAN WINS! The bar erupts!' : 'That\'s the game.', 4); }
    if (!st.over) this.over = false;
    if (watching && !this.talk) this.beatFrame(dt, press);
    if ((this.keepIn = (this.keepIn ?? 10) - dt) < 0) { this.keepIn = 10; this.keep(); }
  }

  beatFrame(dt, press) {
    const s = this.s, p = this.person;
    if (!this.beat) {
      if ((this.beatIn -= dt) > 0) return;
      // the wave once a quarter or so, else three Hails
      this.beatN = (this.beatN ?? 0) + 1;
      this.beat = this.beatN % 4 === 0 ? { words: 'HERE COMES THE WAVE', dur: 2.6, left: 1, t: 0 } : { words: 'HAIL!', dur: 1.1, left: 3, t: 0 };
    }
    const b = this.beat;
    b.t += dt;
    const u = b.t / b.dur;
    this.showBar(b.words, Math.min(1, u), 0.87, 0.22);
    if (press && !b.hit) {
      b.hit = true;
      s.beats++;
      if (u > 0.74) { s.hits++; b.good = true; this.beatEl.classList.add('good'); }
    }
    p.quest = { pose: b.good ? CHEER : this.sitPose ?? STAND };
    if (u < 1.05) return;
    if (!b.hit) s.beats++;
    this.beatEl.classList.remove('good');
    b.t = 0; b.hit = b.good = false;
    if (--b.left <= 0) { this.beat = null; this.beatIn = 12; this.beatEl.classList.remove('show'); p.quest = { pose: this.sitPose ?? STAND }; }
  }

  halftime() {
    this.beat = null; this.beatEl.classList.remove('show');
    const st = standing(this.game, HALF);
    this.open('Halftime', `Michigan ${st.us}, ${this.game.name} ${st.them}. Watch the second half from your seat, or beat the crowd to South U?`,
      [['Stay for the second half'], ['Head to the bars', () => this.leaveStadium()]]);
  }
  finalWhistle() {
    this.beat = null; this.beatEl.classList.remove('show');
    const st = standing(this.game, 1e9);
    this.open(won(this.game) ? 'Michigan wins!' : 'Final', `Michigan ${st.us}, ${this.game.name} ${st.them}. ${won(this.game) ? 'South U is going to be wild tonight.' : 'At least the bars are open.'}`,
      [['Head to the bars', () => this.leaveStadium()]]);
  }

  // ------------------------------------------------------------------------------------------------------------------
  update(dt, elapsed) {
    this.frame(dt, elapsed);
    // (the scene doesn't place its own things each frame: main.js turns that off once the city's built)
    if (this.s) this.group.updateMatrixWorld(true);
  }
  frame(dt, elapsed) {
    this.clock = elapsed;
    const s = this.s, cm = this.cm, p = this.person, k = cm.keys;
    if (!s) { if (this.pin.visible) this.pin.visible = false; if (this.npcs.length) this.npcs = []; if (this.crowdShown) { this.drawPeople(dt); this.crowdShown = false; } return; }
    this.crowdShown = true;
    // off somewhere else from a room (a teleport, the car): out of it
    const r = this.room;
    if (r && (cm.activeMode !== 'person' || p.room?.floor(p.position.x, p.position.z) == null)) {
      this.leaveRoom(true);
      if (s.step === 'home') this.go('tailgate'); else if (s.step === 'done') { this.quit(); return; } else this.go(s.step);
    }
    const held = this.talk || this.corn || s.step === 'watch';
    // pulled away from what they were doing (a fall, another way of getting about, a teleport)
    if (held && !this.onFoot) { this.talk && this.closeTalk(); this.corn = null; this.letGo(); if (s.step === 'watch') s.step = 'seat'; }
    const far = (at, d) => Math.hypot(p.position.x - at.x, p.position.z - at.z) > d;
    if (this.corn && far(TAILGATE, 15)) { this.corn = null; this.letGo(); }
    if (s.step === 'watch' && far(SEAT, 8)) { this.closeTalk(); this.letGo(); s.step = 'seat'; }
    if (s.step === 'seat' && carSurface(p.position.x, p.position.z) === null) { this.go('gate'); }
    // the pad's and the touch screen's way through a dialog; a press is a new one only
    const up = !!k.up, press = up && !this.wasUp && !this.talk && !(this.mute > 0);
    if (this.talk) {
      const t = this.talk, way = (Number(k.backward) || 0) + (Number(k.right) || 0) - (Number(k.forward) || 0) - (Number(k.left) || 0);
      t.t += dt;
      if (Math.abs(way) > 0.6 && !t.stick) { t.stick = 1; this.step(Math.sign(way)); } else if (Math.abs(way) < 0.3) t.stick = 0;
      if (up && !t.up) { t.up = true; this.choose(); } else t.up = up && t.up;
    }
    this.wasUp = up;
    if (this.mute > 0) { this.mute -= dt; k.up = false; }
    // what's within reach, the nearest of it
    let near = null, best = Infinity;
    if (this.onFoot && !this.talk && !held && !p.sitting) for (const q of this.spots()) {
      const d = Math.hypot(p.position.x - q.x, p.position.z - q.z);
      if (d < q.r && d < best) { best = d; near = q; }
    }
    const changed = near?.words !== this.near?.words;
    this.near = near;
    if (changed) this.onChange?.();
    // found the band: it steps off
    if (s.step === 'band' && !far(this.band?.path[0] ?? REVELLI, 26)) { this.band.going = true; this.go('gate'); this.notice('The band steps off! March with them to the Big House', 3.5); }
    if (this.corn) this.cornFrame(dt, press);
    this.gameFrame(dt, press);
    if (!this.s) return;
    if (this.band) this.bandFrame(dt);
    this.drawPeople(dt);
    // a maize pin over where to go
    const at = s.step === 'tailgate' && !far(TAILGATE, 35) ? this.tailgateNext() : this.target();
    const pin = this.pin;
    pin.visible = !!at && !this.room && !held && far(at, 2.5);
    if (pin.visible) {
      const gy = s.step === 'seat' ? cm.getGroundHeight(at.x, at.z, 'person') : groundHeight(at.x, at.z);
      const d = Math.hypot(p.position.x - at.x, p.position.z - at.z), k2 = Math.max(1, Math.min(12, d / 25));
      pin.position.set(at.x, gy + 3 + k2 * 1.2 + Math.sin(elapsed * 2.4) * 0.15, at.z);
      pin.scale.setScalar(k2);
      pin.rotation.y = elapsed * 1.6;
    }
  }

  tailgateNext() {
    const d = this.s.did, { x, z } = TAILGATE;
    return !d.corn ? { x: x - 4, z: z + 1.2 } : !d.dog ? { x: x + 4, z: z + 3.6 } : { x: x - 3, z: z - 5.5 };
  }

  // ------------------------------------------------------------------------------------------------------------------
  // The toolbar's list: the games, or while one's on, skipping ahead and ending it
  fillMenu() {
    const pop = document.getElementById('game-day-popover');
    if (!pop) return;
    const item = (name, sub, go) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pop-item';
      b.innerHTML = '<span class="pop-name"></span><span class="pop-sub"></span>';
      b.children[0].textContent = name; b.children[1].textContent = sub;
      b.addEventListener('click', () => { this.closePopovers(); go(); });
      pop.appendChild(b);
    };
    const title = (t) => { const d = document.createElement('div'); d.className = 'pop-title'; d.textContent = t; pop.appendChild(d); };
    const fill = () => {
      pop.replaceChildren();
      if (this.s) {
        title(`Game Day · vs. ${this.game.name}`);
        item('Skip ahead', 'Straight to where you\'re going', () => this.skip());
        item('End Game Day', 'Back to exploring', () => this.quit());
      }
      title('2026 home games');
      for (const g of GAMES) {
        const d = new Date(`${g.date}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        item(`${g.rank ? `No. ${g.rank} ` : ''}${g.name}`, `${d} · ${g.at}${g.note ? ` · ${g.note}` : ''}`, () => this.start(g.id));
      }
    };
    fill();
    pop.addEventListener('beforetoggle', (e) => { if (e.newState === 'open') fill(); }, { signal: this.listening.signal });
  }

  dispose() {
    this.listening.abort();
    if (this.room) this.leaveRoom(true);
    this.person.quest = null;
    if (this.cameraSystem.override === this.seatCam || this.cameraSystem.override === this.roomCam) this.cameraSystem.override = null;
    this.clearScene();
    this.group.removeFromParent();
    document.body.classList.remove('game-day-talking');
    for (const e of [this.card, this.bug, this.beatEl, this.talkEl]) e.remove();
  }
}

hot(import.meta).accept();
