import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hot, save, load, log } from '../lamp-game.js';
import { groundHeight } from './terrain.js';
import { STADIUM, radiiAt, carSurface, CONCOURSE } from './stadium-shape.js';
import { PersonCrowd, PersonRig, PERSON_STYLE } from './pedestrians.js';
import { findRoute } from './city-map.js';
import { cityUniforms } from './tsl-materials.js';
import { StadiumCrowd, AWAY } from './game-day-crowd.js';
import { FieldPlay } from './game-day-field.js';
import { StadiumSound } from './game-day-stadium-sound.js';
import { stadiumGround } from './terrain.js';
import { GAMES, HALF, timeline, standing, won } from './game-day-games.js';

// Game Day: a football Saturday, played as a quest (class GameDay, made in main.js). The toolbar's Game Day list picks
// one of Michigan's real home games (game-day-games.js); the player wakes up at home, and the steps below take them to
// Zingerman's, the tailgate on Ferry Field, the marching band, the Big House (watched, not played: the score goes as
// it really went) and the bars of South U. What's drawn is plain for now: shapes standing in for the scenes to come.
//
// Rooms (home, the bars): a room is built when it's walked into, high over where its building stands (ROOM_UP), so
// nothing has to be cut out of the city; while the player is in one, `person.room` gives them its floor and walls
// (controllers.js getGroundHeight, resolveHorizontalCollision).
const ROOM_UP = 160;
const D2R = Math.PI / 180;
const MAIZE = 0xffcb05, BLUE = 0x00274c;
// what the announcer calls the visitors
const MASCOT = { wmu: 'Broncos', oklahoma: 'Sooners', utep: 'Miners', iowa: 'Hawkeyes', pennstate: 'Nittany Lions', indiana: 'Hoosiers', msu: 'Spartans', ucla: 'Bruins' };
const out = (x, z, deg, d = 3) => ({ x: x + Math.sin(deg * D2R) * d, z: z + Math.cos(deg * D2R) * d, h: deg * D2R });

const HOME = { x: 725, z: -520, h: Math.PI / 2 };
// (Ferry Field's grass, east of its parking lot, where the tailgaters' cars stand)
const TAILGATE = { x: 440, z: 1210 };
const DELI = out(264.4, -557.8, -127);
const REVELLI = { x: 312, z: 1136 };
const GATE_A = -0.95; // the gate's angle round the bowl: its north-east side
const ring = (a, r) => ({ x: STADIUM.cx + Math.cos(a) * r, z: STADIUM.cz + Math.sin(a) * r });
const GATE = ring(GATE_A, radiiAt(GATE_A)[1] + 6), GATE_IN = ring(GATE_A, radiiAt(GATE_A)[1] - 3.5);
const SEAT = (() => { const [a, b] = radiiAt(Math.PI); return ring(Math.PI, a + (b - CONCOURSE - a) * 0.45); })();
const ROOMS = {
  home: { name: 'Home', ...HOME, w: 10, d: 12, tall: 2.7, wall: 0xd9cfb8, floor: 0x8a6a48, trim: BLUE, frames: 0, tvs: 0 },
  deli: { name: 'Zingerman\'s Deli', ...DELI, w: 12, d: 14, tall: 3.6, wall: 0x8e3f2c, floor: 0x6b4a30, trim: 0x2d5a3d, frames: 0, tvs: 0 }
};
const BARS = {
  // (the Jug: wood booths and walls hung with Michigan's past; Charley's: one big floor of a sports bar, TVs on every
  // wall; Rick's: a dark basement down the stairs, its dance floor and DJ; the Garage Bar: an open-air yard under
  // string lights, its bar under a rolled-up garage door)
  jug: { name: 'The Brown Jug', ...out(1161.7, 525.6, -179), w: 12, d: 16, tall: 3.3, wall: 0x4a2e1c, floor: 0x3a2a1e, trim: 0xd9b45a, frames: 0, tvs: 0 },
  charleys: { name: 'Good Time Charley\'s', ...out(1119.3, 527.6, 134), w: 18, d: 16, tall: 3.6, wall: 0x24352b, floor: 0x5a422c, trim: 0xffcb05, frames: 0, tvs: 0 },
  ricks: { name: 'Rick\'s American Cafe', ...out(1147.6, 576.9, -89), w: 16, d: 16, tall: 2.6, wall: 0x16141b, floor: 0x1d1b22, trim: 0x7b2fd0, frames: 0, tvs: 0 },
  garage: { name: 'The Garage Bar', ...out(1127.7, 617.4, 91), w: 18, d: 15, tall: 5, wall: 0x7b4a3a, floor: 0x8a8680, trim: 0x5a5f66, frames: 0, tvs: 0, open: true }
};
const STAND = { hip: [0, 0.95, 0], shoulder: [0, 1.45, 0], hand: [0.27, 0.86, 0.08], foot: [0.13, 0.07, 0], standing: true };
const CHEER = { hip: [0, 0.95, 0], shoulder: [0, 1.45, -0.02], hand: [0.3, 1.92, 0.12], foot: [0.16, 0.07, 0], standing: true };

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

// Out of any of the boxes `solid` ([x0, x1, z0, z1] about ox, oz), by the shortest way, `m` clear of them
function pushOut(pos, solid, ox, oz, m) {
  for (const [x0, x1, z0, z1] of solid) {
    const lx = pos.x - ox, lz = pos.z - oz;
    if (lx <= x0 - m || lx >= x1 + m || lz <= z0 - m || lz >= z1 + m) continue;
    const push = [lx - x0 + m, x1 + m - lx, lz - z0 + m, z1 + m - lz], k = push.indexOf(Math.min(...push));
    if (k === 0) pos.x -= push[0]; else if (k === 1) pos.x += push[1]; else if (k === 2) pos.z -= push[2]; else pos.z += push[3];
  }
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
    this.crowd = new PersonCrowd(72, { farDistance: 22, castShadow: false });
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
  // (and no snow on the ground: a football Saturday's grounds are cleared, and what lies today, snow-cover.js's, is
  // given back after)
  dress() {
    this.season(this.game.date);
    this.selectTime(this.game.sky);
    const snow = cityUniforms.uSnow;
    if (this.snow == null) this.snow = snow.value;
    snow.value = 0;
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
    this.fill();
    log(`[game day] ${step}`);
  }

  // the Big House's crowd (game-day-crowd.js), there from the march to the gate until the player's gone from it, or
  // (left at the half for the bars) until the game's over: the stands stay full for the second half
  fill() {
    const s = this.s, there = ['gate', 'seat', 'watch'].includes(s?.step) || (s?.step === 'bars' && s.t < timeline(this.game).end);
    if (there && !this.fans) {
      const t = performance.now();
      this.fans = new StadiumCrowd({ seatAt: (x, z) => this.cm.getGroundHeight(x, z, 'person'), away: AWAY[this.s.id],
        // (the player's seat, and the rows up behind it where the camera looks over their shoulder: seatCam)
        keepClear: (x, z) => x > SEAT.x - 7 && x < SEAT.x + 0.7 && z > SEAT.z - 2.2 && z < SEAT.z + 2.2 });
      this.group.add(this.fans.mesh);
      this.players = new FieldPlay({ away: AWAY[this.s.id] });
      this.group.add(this.players.mesh);
      this.players.onPlay = (r) => this.callPlay(r);
      this.stadium = new StadiumSound(() => this.audio?.());
      this.makeBoards();
      log(`[game day] ${this.fans.count} fans in the Big House (${Math.round(performance.now() - t)} ms)`);
    } else if (!there && this.fans) this.empty();
  }
  empty() {
    if (!this.fans) return;
    this.fans.dispose(); this.fans = null;
    this.players.dispose(); this.players = null;
    this.stadium.dispose(); this.stadium = null;
    for (const b of this.boards.meshes) { b.removeFromParent(); b.geometry.dispose(); }
    this.boards.material.dispose(); this.boards.texture.dispose();
    this.boards = null;
  }

  // The video boards at each end (landmarks.js): the game's score on them, in front of their GO BLUE
  makeBoards() {
    const canvas = document.createElement('canvas');
    canvas.width = 1240; canvas.height = 400;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.MeshBasicNodeMaterial({ map: texture });
    const G = stadiumGround(), meshes = [];
    for (const s of [-1, 1]) {
      const bz = STADIUM.cz + s * (radiiAt(s < 0 ? -Math.PI / 2 : Math.PI / 2)[1] - 2);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(31, 10), material);
      m.position.set(STADIUM.cx, G + 23.5, bz - s * 1.12);
      if (s > 0) m.rotation.y = Math.PI;
      this.group.add(m);
      meshes.push(m);
    }
    this.boards = { canvas, texture, material, meshes, shown: '' };
    this.drawBoards(standing(this.game, this.s.t));
  }
  drawBoards(st) {
    const b = this.boards, g = this.game, s = this.s;
    const label = s.step !== 'watch' && s.step !== 'bars' ? `Kickoff ${g.at}` : s.t === HALF ? 'Halftime' : st.label;
    const key = `${st.us}|${st.them}|${label}|${st.last?.what ?? ''}`;
    if (!b || b.shown === key) return;
    b.shown = key;
    const c = b.canvas.getContext('2d');
    c.fillStyle = '#001a33'; c.fillRect(0, 0, 1240, 400);
    c.fillStyle = '#00274c'; c.fillRect(30, 30, 575, 250);
    c.fillStyle = '#2b2f36'; c.fillRect(635, 30, 575, 250);
    c.strokeStyle = '#ffcb05'; c.lineWidth = 8; c.strokeRect(30, 30, 575, 250);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = '800 64px "Helvetica Neue", Helvetica, Arial, sans-serif';
    c.fillStyle = '#ffcb05'; c.fillText('MICHIGAN', 317, 85, 540);
    c.fillStyle = '#ffffff'; c.fillText(g.name.toUpperCase(), 922, 85, 540);
    c.font = '900 150px "Helvetica Neue", Helvetica, Arial, sans-serif';
    c.fillStyle = '#ffcb05'; c.fillText(String(st.us), 317, 200);
    c.fillStyle = '#ffffff'; c.fillText(String(st.them), 922, 200);
    c.font = '700 54px "Helvetica Neue", Helvetica, Arial, sans-serif';
    c.fillStyle = '#ffffff'; c.fillText(label, 620, 325, 1180);
    if (st.last && (s.step === 'watch' || s.step === 'bars')) { c.font = '500 30px "Helvetica Neue", Helvetica, Arial, sans-serif'; c.fillStyle = '#c9d3df'; c.fillText(st.last.what, 620, 375, 1180); }
    b.texture.needsUpdate = true;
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
      deli: ['Zingerman\'s Deli', 'Pick up a sandwich on the way to the tailgate.'],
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
    this.fill();
    this.bug.classList.remove('show');
    this.beatEl.classList.remove('show');
    this.say();
    this.keep();
    this.season(null);
    if (this.snow != null) { cityUniforms.uSnow.value = this.snow; this.snow = null; }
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
    if (this.s?.step === 'home') this.go('deli');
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
    const at = ROOMS[id] ?? BARS[id];
    const back = { x: at.x, y: groundHeight(at.x, at.z), z: at.z };
    const y = back.y + ROOM_UP, hw = at.w / 2, hd = at.d / 2;
    const L = [], glass = [], solid = [], signs = [];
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
    const kit = { add, glass, signs, spots, people, at, hw, hd, tvs: [] };
    if (id === 'home') this.furnishHome(kit);
    else if (id === 'deli') this.furnishDeli(kit);
    else this.furnishBar(kit, id);
    const mesh = new THREE.Mesh(boxes(L), this.indoor);
    room.group = new THREE.Group();
    room.group.position.set(at.x, y, at.z);
    room.group.add(mesh);
    if (glass.length) room.group.add(new THREE.Mesh(boxes(glass), this.glass ??= new THREE.MeshBasicNodeMaterial({ vertexColors: true, fog: false, transparent: true, opacity: 0.28, depthWrite: false })));
    for (const [lines, w, h, x, yy, z, turn, look] of signs) {
      const m = this.sign(lines, w, h, look);
      m.position.set(x, yy, z);
      m.rotation.y = turn;
      room.group.add(m);
    }
    // the televisions with the game on (furnishBar's `tvs`: [x, y, z, turn])
    for (const [x, yy, z, turn] of kit.tvs) {
      const tv = new THREE.Mesh(this.tvGeo ??= new THREE.PlaneGeometry(1.9, 0.95), this.tvMaterial());
      tv.position.set(x, yy, z);
      tv.rotation.y = turn;
      tv.userData.shared = true;
      room.group.add(tv);
    }
    this.group.add(room.group);
    // `floor` the floor's height there (null away from it), `keep` holds whoever's in it between the walls
    p.room = {
      from: back,
      floor: (x, z) => (Math.abs(x - at.x) < hw + 1 && Math.abs(z - at.z) < hd + 1 ? y : null),
      keep: (pos) => {
        const m = 0.4;
        pos.x = Math.max(at.x - hw + m, Math.min(at.x + hw - m, pos.x));
        pos.z = Math.max(at.z - hd + m, Math.min(at.z + hd - m, pos.z));
        pushOut(pos, solid, at.x, at.z, m);
      }
    };
    this.npcs = people.map(([x, z, h, name, line, sitting, dance], i) => {
      const n = this.person3(at.x + x, at.z + z, h, name, line ?? '', i + 40, y);
      if (sitting) n.pose = this.npcSit();
      if (dance) n.dance = true;
      if (name && line) spots.push({ x: n.x, z: n.z, r: 1.9, words: `Talk to ${name}`, go: () => this.chat(n) });
      return n;
    });
    room.spots = [exit, ...spots];
    const start = id === 'home' ? { x: -1.6, z: -3.9, h: 0 } : { x: 0, z: hd - 1.6, h: Math.PI };
    this.put(at.x + start.x, at.z + start.z, start.h, y);
    this.roomCam ??= (dt, pos, look) => this.inside(dt, pos, look);
    this.cameraSystem.override = this.roomCam;
    this.mapSystem.waypoint = null;
    this.onChange?.();
  }

  // a sitting pose for those in chairs and on the couch
  npcSit() { return (this.sitting ??= { ...this.cm._sitPose({ hipY: 0.45 }) }); }

  // Home: a student house's bedroom at the back (the bed, a desk, a window on the morning), a doorway through to the
  // front room, where a roommate's on the couch with the pregame on and another's in the kitchen
  furnishHome({ add, signs, people, hw, hd }) {
    const tall = 2.7;
    // the wall between, its doorway at x 1.2 to 2.4
    add(6.2, tall, 0.14, -1.9, 0, -1, 0xcfc4ab, true);
    add(2.6, tall, 0.14, 3.7, 0, -1, 0xcfc4ab, true);
    add(1.2, 0.5, 0.14, 1.8, 2.2, -1, 0xcfc4ab);
    // the bed against the back wall: its frame, a blue blanket with a maize stripe, a pillow; the nightstand and lamp
    add(2.1, 0.42, 2.25, -3.6, 0, -4.75, 0x5a3f2a, true);
    add(2, 0.16, 2.15, -3.6, 0.42, -4.75, BLUE);
    add(2.02, 0.17, 0.22, -3.6, 0.42, -4.3, MAIZE);
    add(1.2, 0.14, 0.45, -3.6, 0.58, -5.55, 0xf1efe8);
    add(0.5, 0.55, 0.45, -2.1, 0, -5.55, 0x6b4a30, true); add(0.18, 0.35, 0.18, -2.1, 0.55, -5.55, 0xf7d27a);
    // the desk, its laptop and chair; a dresser; a rug
    add(1.6, 0.75, 0.7, 3.6, 0, -5.5, 0x7a5a3a, true); add(0.4, 0.03, 0.3, 3.5, 0.75, -5.45, 0x2a2d33); add(0.4, 0.28, 0.02, 3.5, 0.78, -5.6, 0x2a2d33);
    add(0.5, 0.45, 0.5, 3.6, 0, -4.7, 0x26282d); add(0.5, 0.5, 0.06, 3.6, 0.45, -4.47, 0x26282d);
    add(0.5, 1.05, 1.3, 4.7, 0, -2.6, 0x8a6a48, true);
    add(2.4, 0.015, 1.7, 0.2, 0, -3.3, 0x9aa3ad);
    // the window on the back wall, morning light through it
    add(1.7, 1.15, 0.04, 0.6, 1.05, -hd + 0.03, 0xcfe8ff); add(1.8, 0.07, 0.08, 0.6, 1.02, -hd + 0.06, 0xf4f4f0);
    signs.push([['GO BLUE'], 2.2, 0.62, -hw + 0.03, 1.75, -4.6, Math.PI / 2, { bg: '#00274c', fg: '#ffcb05', font: '900' }]);
    signs.push([['SENIOR', 'YEAR'], 0.7, 0.9, hw - 0.03, 1.6, -4.4, -Math.PI / 2, { bg: '#ffcb05', fg: '#00274c', font: '900' }]);
    // the front room: the couch and its table, the TV on its stand across from it
    add(0.95, 0.45, 2.5, -4.4, 0, 2.2, 0x4f5d73, true); add(0.25, 0.85, 2.5, -4.85, 0, 2.2, 0x46536a);
    for (const z of [1.1, 3.3]) add(0.95, 0.65, 0.22, -4.4, 0, z - (z < 2 ? 0.1 : -0.1), 0x46536a);
    add(1, 0.42, 0.62, -2.8, 0, 2.2, 0x6b4a30, true);
    for (const [x, z, c] of [[-2.95, 2.05, 0xc23b30], [-2.65, 2.35, 0x2b65b5], [-2.7, 1.95, 0xe8e2d2]]) add(0.07, 0.12, 0.07, x, 0.42, z, c);
    add(0.45, 0.5, 1.8, 4.72, 0, 2.2, 0x2c2a28, true);
    const g = this.game;
    signs.push([['GAME DAY', `Michigan vs. ${g.rank ? `No. ${g.rank} ` : ''}${g.name}`, `Kickoff ${g.at}`], 1.8, 1, hw - 0.08, 1.35, 2.2, -Math.PI / 2, { bg: '#0d2240', fg: '#ffffff', head: '#ffcb05' }]);
    add(0.05, 1.08, 1.88, hw - 0.04, 0.81, 2.2, 0x111215);
    // the kitchen by the door: its counter, the fridge
    add(2.6, 0.92, 0.62, 3.6, 0, hd - 0.33, 0xe9e3d6, true); add(2.6, 0.05, 0.66, 3.6, 0.92, hd - 0.33, 0x3b3b3e);
    add(0.8, 1.8, 0.7, -4.55, 0, hd - 0.4, 0xdedfe0, true);
    add(1.6, 0.015, 1.1, 0, 0, hd - 1, 0x7a3b2b);
    people.push([-4.35, 2.6, Math.PI / 2, 'Alex', `Morning! Kickoff's at ${g.at}. Grab a Reuben at Zingerman's on your way to Ferry Field. Sam has your ticket.`, true]);
    people.push([3.4, hd - 1.2, Math.PI, 'Jordan', 'I\'d make breakfast but we have one egg and it\'s from August. Go get a sandwich.']);
  }

  // Zingerman's Deli: brick walls hung with hand-lettered menus, the deli case of meats and cheeses down the back with
  // the sandwich makers behind it, shelves of jars and oils, bread on the rack, and a line
  furnishDeli({ add, glass, signs, spots, people, at, hw, hd }) {
    // the counter and its glass case, meats, cheeses and salads in it
    add(9, 1, 0.8, 0, 0, -hd + 2.2, 0x5b3b24, true);
    add(9.1, 0.05, 0.9, 0, 1, -hd + 2.2, 0x9b8b74);
    glass.push([8.8, 0.45, 0.7, 0, 1.05, -hd + 2.2, 0xdff3f8]);
    for (let i = 0; i < 14; i++) add(0.5, 0.12, 0.4, -4 + i * 0.62, 1.05, -hd + 2.2, [0xb4475a, 0xd9a6a0, 0xf2d27a, 0xe6c27a, 0x8f5a3c, 0xcbb98f, 0x9bb35a][i % 7]);
    // the slicers and the back counter
    add(9, 0.95, 0.6, 0, 0, -hd + 0.45, 0x7d756b, true);
    for (const x of [-3, 0.5, 3.4]) add(0.4, 0.35, 0.35, x, 0.95, -hd + 0.45, 0xbfc3c7);
    // the hand-lettered boards over it
    const g = this.game, chalk = { bg: '#20262a', fg: '#f4f1e8', head: '#f2c94c', script: true };
    signs.push([['Sandwiches', 'Reuben · corned beef, Swiss, kraut', 'Roast turkey · Swiss, coleslaw', 'Veggie · roasted veg, goat cheese'], 3.2, 1.3, -3.6, 2.6, -hd + 0.03, 0, chalk]);
    signs.push([['Today', 'Go Blue!', `Beat ${g.name}!`], 2, 1.3, 0, 2.6, -hd + 0.03, 0, chalk]);
    signs.push([['Breads', 'Rye · Challah', 'Sourdough · Pumpernickel'], 2.6, 1.3, 3.4, 2.6, -hd + 0.03, 0, chalk]);
    signs.push([['Order here'], 1.4, 0.4, -2.6, 2.05, -hd + 2.65, 0, { bg: '#2d5a3d', fg: '#ffffff' }]);
    // the shelves down the left wall, their jars, bottles and tins
    for (let k = 0; k < 4; k++) {
      add(0.42, 0.04, 5.6, -hw + 0.24, 0.45 + k * 0.5, -0.5, 0x6e4b30);
      for (let i = 0; i < 16; i++) add(0.16, 0.2 + ((i + k) % 3) * 0.06, 0.16, -hw + 0.24, 0.49 + k * 0.5, -3 + i * 0.33, [0x6b8e23, 0xc2a83e, 0x8a1f2a, 0xd9c7a0, 0x3f5e7a, 0xb86b2c][(i * 5 + k) % 6]);
    }
    add(0.45, 2.1, 0.06, -hw + 0.24, 0, -3.3, 0x5a3c26, true); add(0.45, 0.06, 5.6, -hw + 0.24, 0, -0.5, 0x5a3c26, true);
    // the bread rack and its loaves on the right; a drinks cooler; a table of baskets
    add(0.5, 2, 2.6, hw - 0.3, 0, -1.5, 0x6e4b30, true);
    for (let k = 0; k < 3; k++) for (let i = 0; i < 5; i++) add(0.32, 0.18, 0.4, hw - 0.3, 0.4 + k * 0.6, -2.5 + i * 0.5, [0xc58a4a, 0x8a5a32, 0xe0b77a][(i + k) % 3]);
    add(0.7, 1.9, 1.4, hw - 0.4, 0, 1.6, 0xd6dcdf, true); glass.push([0.05, 1.5, 1.2, hw - 0.77, 0.25, 1.6, 0xb8e2ff]);
    add(1.6, 0.8, 1, -1.2, 0, 1.6, 0x7a5a3a, true);
    for (const [x, z] of [[-1.6, 1.4], [-0.9, 1.8], [-1.3, 1.9]]) add(0.4, 0.22, 0.3, x, 0.8, z, 0xb88a4a);
    // two small tables up by the door
    for (const x of [-3.6, 3.4]) { add(0.8, 0.75, 0.8, x, 0, hd - 2, 0x3b2a1e, true); add(0.4, 0.45, 0.4, x - 0.7, 0, hd - 2, 0x2d5a3d); add(0.4, 0.45, 0.4, x + 0.7, 0, hd - 2, 0x2d5a3d); }
    spots.push({ x: at.x - 1.5, z: at.z - hd + 3.3, r: 2, words: 'Order a sandwich', go: () => this.sandwich() });
    // behind the counter, and the line
    people.push([-3, -hd + 1.3, 0, 'Ruth', 'Next! What can I get started for you?'], [0.8, -hd + 1.3, 0, ''], [3.6, -hd + 1.3, 0.3, '']);
    const line = ['First time? Get the Reuben. Trust me.', 'Pickles are free. Take two.', 'I drove in from Detroit for this sandwich. And the game, I guess.', ''];
    line.forEach((l, i) => people.push([1.6 + (i % 2) * 0.25, -hd + 3.4 + i * 1.05, Math.PI, ['Ben', 'Lena', 'Dan', ''][i], l]));
    people.push([4.1, hd - 2, -Math.PI / 2, '', '', true], [-4.3, hd - 2, Math.PI / 2, '', '', true]);
  }

  // The bars of South U, each as it is (BARS)
  furnishBar(kit, id) {
    const { add, signs, spots, people, tvs, at, hw, hd } = kit;
    const bar = (x, z, h = 0) => { spots.push({ x: at.x + x, z: at.z + z, r: 2.4, words: 'Order at the bar', go: () => this.order() }); people.push([x, z, h, 'Bartender']); };
    const stools = (x0, x1, z, c = 0x22242a) => { for (let x = x0; x <= x1 + 0.01; x += 0.9) { add(0.36, 0.7, 0.36, x, 0, z, c); add(0.42, 0.06, 0.42, x, 0.7, z, 0x7a2a2a); } };
    const crowd = (n, x0, x1, z0, z1, face, seed = 1, dance = false) => {
      for (let i = 0; i < n; i++) {
        const u = ((i * 0.618 + seed * 0.37) % 1), v = ((i * 0.381 + seed * 0.73) % 1);
        people.push([x0 + (x1 - x0) * u, z0 + (z1 - z0) * v, face + (v - 0.5) * 1.2, '', '', false, dance]);
      }
    };
    const P = Math.PI, HP = Math.PI / 2;
    if (id === 'jug') {
      // the bar down the right wall, its back shelf and bottles, stools
      add(0.75, 1.05, 9, hw - 1.7, 0, -1.5, 0x4a2f1c, true); add(0.9, 0.06, 9.1, hw - 1.7, 1.05, -1.5, 0x7a4c2a);
      add(0.4, 1.9, 9, hw - 0.2, 0, -1.5, 0x3a2416, true);
      for (let i = 0; i < 26; i++) add(0.1, 0.3, 0.1, hw - 0.2, 1.95 + (i % 2) * 0.01, -5.6 + i * 0.33, [0x9c4a1a, 0x2f6f3a, 0xc9a94a, 0x8a1f2a, 0xe6dcc4][i % 5]);
      for (let z = -5.5; z <= 2.5; z += 0.95) { add(0.36, 0.7, 0.36, hw - 2.6, 0, z, 0x2a1c12); add(0.42, 0.06, 0.42, hw - 2.6, 0.7, z, 0x6a2a1e); }
      bar(hw - 1.1, -1.5, -HP);
      tvs.push([hw - 0.06, 2.55, -4.2, -HP], [hw - 0.06, 2.55, 1.2, -HP], [0, 2.4, -hd + 0.06, 0]);
      // the booths down the left wall: high-backed benches, a table between, a pizza on most
      for (let k = 0; k < 6; k++) {
        const z = -hd + 1.6 + k * 2.3;
        for (const dz of [-0.8, 0.8]) { add(1.7, 0.45, 0.5, -hw + 0.95, 0, z + dz, 0x5a3a24, true); add(1.7, 1.25, 0.12, -hw + 0.95, 0, z + dz + Math.sign(dz) * 0.3, 0x3f2716); }
        add(1.5, 0.75, 0.8, -hw + 0.95, 0, z, 0x6e4a2c, true);
        if (k % 3 !== 2) add(0.42, 0.03, 0.42, -hw + 0.95, 0.75, z, 0xd8a24a);
        people.push([-hw + 0.75, z - 0.75, 0, '', '', true], [-hw + 1.25, z + 0.75, P, '', '', true]);
      }
      // the tables in the middle
      for (const [x, z] of [[-0.8, -3.5], [-0.8, 0.5], [1.2, 4]]) {
        add(0.9, 0.75, 0.9, x, 0, z, 0x6e4a2c, true);
        for (const [dx, dz, h] of [[-0.75, 0, HP], [0.75, 0, -HP]]) { add(0.42, 0.45, 0.42, x + dx, 0, z + dz, 0x3a2416); people.push([x + dx, z + dz, h, '', '', true]); }
      }
      // and Michigan's past, all over its walls: team photos, framed jerseys, pennants, old programs
      const R = (k) => ((Math.sin(k * 91.7) * 43758.5) % 1 + 1) % 1;
      for (let k = 0; k < 70; k++) {
        const wall = k % 3, w = 0.35 + R(k) * 0.4, h = 0.3 + R(k + 7) * 0.35, y = 1.55 + R(k + 3) * (at.tall - 2.1 - h);
        const pic = [0xd8cfb4, 0xb9ad8e, 0x8f8778, 0x2a2f3a, 0xc9bfa5][k % 5];
        if (wall === 0) { const z = -hd + 0.6 + R(k + 11) * (at.d - 1.6); add(0.04, h + 0.08, w + 0.08, -hw + 0.03, y - 0.04, z, 0x1d140c); add(0.05, h, w, -hw + 0.04, y, z, pic); }
        else if (wall === 1) { const x = -hw + 0.6 + R(k + 13) * (at.w - 1.2); add(w + 0.08, h + 0.08, 0.04, x, y - 0.04, -hd + 0.03, 0x1d140c); add(w, h, 0.05, x, y, -hd + 0.04, pic); }
        else { const z = hd - 0.8 - R(k + 17) * 3.5; add(0.04, h + 0.08, w + 0.08, hw - 0.03, y - 0.04, z, 0x1d140c); add(0.05, h, w, hw - 0.04, y, z, pic); }
      }
      for (const [num, z] of [['98', -5.5], ['21', -1.2], ['2', 3.2]]) signs.push([[num], 0.55, 0.62, -hw + 0.07, 2.55, z, HP, { bg: '#00274c', fg: '#ffcb05', font: '900' }]);
      for (let k = 0; k < 5; k++) add(0.03, 0.32, 0.9, -hw + 0.05, at.tall - 0.45, -hd + 2 + k * 2.6, k % 2 ? MAIZE : BLUE);
      signs.push([['THE BROWN JUG'], 3.4, 0.6, 1.8, at.tall - 0.45, -hd + 0.06, 0, { bg: '#3a2416', fg: '#d9b45a', font: '800' }]);
      people.push([hw - 2.6, -3.6, HP, 'Walt', 'I\'ve been coming to the Jug since 1979. See the photo over the third booth? That\'s my class in the student section.', true]);
      people.push([0.4, 2, -2.2, 'Kim', 'Best pizza on South U. Don\'t tell Pizza House I said that.']);
      crowd(6, -1.5, 2.2, -6, 6.5, P, 3);
    } else if (id === 'charleys') {
      // the long bar across the back, its shelves, stools; TVs over it and down both walls
      add(11, 1.05, 0.8, 0, 0, -hd + 2.2, 0x3b2a1e, true); add(11.2, 0.06, 0.95, 0, 1.05, -hd + 2.2, 0x6b4a30);
      add(11, 2, 0.45, 0, 0, -hd + 0.3, 0x2b1f16, true);
      for (let i = 0; i < 30; i++) add(0.1, 0.3, 0.1, -5.2 + i * 0.36, 2.02, -hd + 0.3, [0x9c4a1a, 0x2f6f3a, 0xc9a94a, 0x8a1f2a, 0xe6dcc4][i % 5]);
      stools(-5, 5, -hd + 3);
      bar(0, -hd + 1.3);
      for (const x of [-4.5, -1.5, 1.5, 4.5]) tvs.push([x, 2.65, -hd + 0.06, 0]);
      for (const z of [-3.5, 0.5, 4.5]) { tvs.push([-hw + 0.06, 2.4, z, HP]); tvs.push([hw - 0.06, 2.4, z, -HP]); }
      // high-tops in rows, their stools, everyone watching
      for (const x of [-5.5, -2, 1.5, 5]) for (const z of [-1.5, 2, 5.2]) {
        add(0.7, 1.05, 0.7, x, 0, z, 0x2a2d33, true); add(0.85, 0.05, 0.85, x, 1.05, z, 0x6b4a30);
        people.push([x - 0.7, z + 0.3, -0.4, '', ''], [x + 0.7, z + 0.2, 0.4, '', '']);
      }
      // booths down the right wall, the beer signs' glow, the banners
      for (let k = 0; k < 4; k++) { const z = -3 + k * 2.4; add(1.6, 0.75, 0.8, hw - 1, 0, z, 0x6b4a30, true); add(1.8, 1.1, 0.2, hw - 1, 0, z - 0.75, 0x7a1f24, true); add(1.8, 1.1, 0.2, hw - 1, 0, z + 0.75, 0x7a1f24, true); }
      signs.push([['COLD BEER'], 1.8, 0.45, -hw + 0.07, 1.6, -5.6, HP, { bg: '#111', fg: '#ff4f6a', font: '800' }]);
      signs.push([['OPEN'], 1, 0.4, hw - 0.07, 1.6, 6.4, -HP, { bg: '#111', fg: '#4fd2ff', font: '800' }]);
      signs.push([['GO BLUE'], 3, 0.7, -5, at.tall - 0.5, hd - 0.07, P, { bg: '#00274c', fg: '#ffcb05', font: '900' }]);
      signs.push([['GOOD TIME CHARLEY\'S'], 4.4, 0.55, 0, at.tall - 0.32, -hd + 0.06, 0, { bg: '#24352b', fg: '#ffcb05', font: '800' }]);
      people.push([-3, -hd + 3.6, P, 'Nick', 'Twelve TVs and every one of them on Michigan. That\'s why we come here.']);
      people.push([2.5, 0.2, -2.6, 'Tess', 'Nachos are on the way. Pull up a stool!']);
      crowd(8, -4, 4, -4, 6, P, 5);
    } else if (id === 'ricks') {
      // a basement: low and dark, pipes along the ceiling, the stairs down from the street by the door
      for (const x of [-4, 0.5, 5]) add(0.18, 0.18, at.d, x, at.tall - 0.25, 0, 0x2e2c33);
      for (let k = 0; k < 8; k++) add(1.4, 0.2, 0.32, 4.8, 0.25 * k, hd - 0.2 - k * 0.32, 0x2a2730, true);
      add(0.08, at.tall, 2.7, 4.05, 0, hd - 1.3, 0x221f28, true);
      // the bar down the left wall, lit purple from under its rail
      add(0.8, 1.05, 10, -hw + 1.6, 0, -1.5, 0x221e28, true); add(0.95, 0.06, 10.1, -hw + 1.6, 1.05, -1.5, 0x3a3444);
      add(0.04, 0.05, 10, -hw + 2.03, 0.95, -1.5, 0xb04dff);
      add(0.4, 1.9, 10, -hw + 0.2, 0, -1.5, 0x1a1720, true);
      for (let i = 0; i < 26; i++) add(0.1, 0.3, 0.1, -hw + 0.2, 1.95, -6.2 + i * 0.37, [0x4fd2ff, 0xb04dff, 0xff4fb0, 0xffcb05][i % 4]);
      bar(-hw + 1, -1.5, HP);
      tvs.push([-hw + 0.06, 1.95, 3.6, HP], [hw - 0.06, 1.95, -4, -HP]);
      // the dance floor, its squares lit in turn (bright, all colours), the lights over it and the DJ at the back
      const T = [0xb04dff, 0x4fd2ff, 0xff4fb0, 0xffcb05, 0x2bd96b];
      for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) add(1.15, 0.03, 1.15, 0.8 + (i - 2.5) * 1.2, 0, -1 + (j - 2.5) * 1.2, T[(i * 3 + j * 2) % 5]);
      for (let i = 0; i < 6; i++) add(0.3, 0.12, 0.3, 0.8 + (i - 2.5) * 1.3, at.tall - 0.4, -1 + (i % 2 ? 1.5 : -1.5), T[i % 5]);
      add(0.45, 0.45, 0.45, 0.8, at.tall - 0.7, -1, 0xd8dde3);
      add(3, 1.1, 1, 0.8, 0, -hd + 1.2, 0x111014, true); add(3.1, 0.05, 1.05, 0.8, 1.1, -hd + 1.2, 0xb04dff);
      signs.push([['RICK\'S'], 2.4, 0.7, 0.8, 1.95, -hd + 0.07, 0, { bg: '#0b0a0e', fg: '#ff4fb0', font: '900' }]);
      people.push([0.8, -hd + 0.6, 0, 'DJ', 'This one goes out to everybody who stayed for the fourth quarter!']);
      people.push([-hw + 2.7, 1.5, -HP, 'Jake', 'Rick\'s on a game day. You\'ll lose your friends, find new ones, and lose them too.']);
      crowd(26, -2.2, 3.8, -4.4, 2.4, 0, 7, true);
      crowd(6, -hw + 2.6, -hw + 3.4, -5.5, 3, -HP, 2);
    } else {
      // the yard, open to the sky between the buildings' brick walls; the garage door rolled up on the bar at the back
      add(10, 0.6, 0.7, 0, at.tall - 1.2, -hd + 0.55, 0x9aa0a6); for (let k = 0; k < 4; k++) add(10, 0.05, 0.72, 0, at.tall - 1.25 - k * 0.14, -hd + 0.55, 0x7d838a);
      add(0.4, at.tall, 0.6, -5.2, 0, -hd + 0.4, 0x5a5f66, true); add(0.4, at.tall, 0.6, 5.2, 0, -hd + 0.4, 0x5a5f66, true);
      add(9.6, 1.05, 0.8, 0, 0, -hd + 1.6, 0x3b2a1e, true); add(9.8, 0.06, 0.95, 0, 1.05, -hd + 1.6, 0x6b4a30);
      for (let i = 0; i < 24; i++) add(0.1, 0.3, 0.1, -4.4 + i * 0.38, 1.6, -hd + 0.15, [0x9c4a1a, 0x2f6f3a, 0xc9a94a, 0x8a1f2a][i % 4]);
      bar(0, -hd + 0.8);
      add(9.6, 0.05, 0.32, 0, 1.55, -hd + 0.15, 0x6b4a30);
      signs.push([['THE GARAGE BAR'], 4.2, 0.6, 0, at.tall - 0.4, -hd + 0.9, 0, { bg: '#2a2d33', fg: '#f2a34a', font: '800' }]);
      tvs.push([-hw + 0.08, 2.6, -2, HP], [hw - 0.08, 2.6, -2, -HP], [-hw + 0.08, 2.6, 3, HP]);
      // string lights across the yard, warm bulbs on their wires
      for (let k = 0; k < 5; k++) {
        const z = -hd + 3 + k * 2.4;
        add(at.w - 0.4, 0.02, 0.02, 0, 3.6 - (k % 2) * 0.15, z, 0x222222);
        for (let x = -hw + 0.8; x < hw - 0.6; x += 0.7) add(0.09, 0.12, 0.09, x, 3.45 - Math.sin(((x + hw) / at.w) * Math.PI) * 0.35, z, 0xffe7a6);
      }
      // picnic tables and their benches, patio heaters, planters, a cornhole set by the side wall
      for (const [x, z] of [[-5, -1.5], [-5, 2.5], [0, 1], [0, 4.8], [5, -1.5], [5, 2.5]]) {
        add(1, 0.75, 2.2, x, 0, z, 0x8a6a48, true);
        for (const dx of [-0.85, 0.85]) add(0.32, 0.45, 2.2, x + dx, 0, z, 0x7a5a3a);
        people.push([x - 0.85, z - 0.5, HP, '', '', true], [x + 0.85, z + 0.4, -HP, '', '', true]);
      }
      for (const [x, z] of [[-2.6, -3.6], [2.6, 6]]) { add(0.12, 2.3, 0.12, x, 0, z, 0x8a9096, true); add(0.6, 0.35, 0.6, x, 2.3, z, 0x8a9096); }
      for (const z of [-4, 6]) { add(0.8, 0.6, 0.8, hw - 0.6, 0, z, 0x5a4636, true); add(0.7, 0.6, 0.7, hw - 0.6, 0.6, z, 0x3f7a3a); }
      add(0.62, 0.15, 1.2, hw - 1.2, 0, 1, BLUE); add(0.62, 0.15, 1.2, hw - 1.2, 0, 4, MAIZE);
      people.push([2, -3.2, -2.4, 'Maddie', 'Best patio on South U. When the sun\'s out on a game day, there\'s nowhere better.']);
      people.push([-2.5, 4, 1, 'Luis', 'I watched the whole second half from right here. Didn\'t move once.']);
      crowd(10, -3, 3.5, -4.8, 6, P, 11);
    }
  }

  // A sign: lines of words on a board (`look`: its colours, font weight, `script` for chalk), as a plane facing +z
  sign(lines, w, h, look = {}) {
    const px = Math.min(1024, Math.round(220 * Math.max(w, h))), cw = Math.round(px * Math.min(1, w / h)), ch = Math.round(px * Math.min(1, h / w));
    const canvas = document.createElement('canvas');
    canvas.width = cw; canvas.height = ch;
    const c = canvas.getContext('2d');
    c.fillStyle = look.bg ?? '#00274c'; c.fillRect(0, 0, cw, ch);
    const n = lines.length, family = look.script ? '"Chalkboard SE", "Marker Felt", "Comic Sans MS", cursive' : 'system-ui, sans-serif';
    const big = Math.min(ch / (n + 0.6) * (n > 1 ? 1.1 : 0.8), cw / (Math.max(...lines.map((l) => l.length)) * 0.62));
    c.textAlign = 'center'; c.textBaseline = 'middle';
    lines.forEach((l, i) => {
      const size = i === 0 && n > 1 ? big : big * (n > 1 ? 0.78 : 1);
      c.font = `${look.font ?? (look.script ? '600' : '800')} ${Math.round(size)}px ${family}`;
      c.fillStyle = i === 0 && look.head ? look.head : look.fg ?? '#fff';
      c.fillText(l, cw / 2, ch * (i + 0.5 + 0.3) / (n + 0.6), cw * 0.94);
    });
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicNodeMaterial({ map: texture, fog: false }));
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
    this.barSound?.dispose(); this.barSound = null;
    r.group.removeFromParent();
    // (all but what every room shares: the TVs, the glass's material)
    r.group.traverse((o) => {
      if (!o.isMesh || o.userData.shared) return;
      o.geometry.dispose();
      if (o.material !== this.indoor && o.material !== this.glass) { o.material.map?.dispose(); o.material.dispose(); }
    });
    this.npcs = [];
    if (this.cameraSystem.override === this.roomCam) { this.cameraSystem.override = null; this.cameraSystem.followEntity = null; }
    if (!moved) this.teleport(r.at.x, r.at.z, r.at.h);
    if (this.s) this.makeScene();
  }

  walkOut() {
    const home = this.room.id === 'home';
    this.leaveRoom();
    if (!this.s) return;
    if (home) { this.go('deli'); this.notice('Follow the GPS to Zingerman\'s', 3); }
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
    if (this.band) this.audio?.()?.silence(this.bandSound);
    this.bandRec = undefined;
    this.band = null;
    this.person.questSolids = null;
    if (this.set) { this.set.mesh.removeFromParent(); this.set.mesh.geometry.dispose(); if (this.set.bag) this.set.bag.removeFromParent(); this.set = null; }
  }

  makeScene() {
    if (this.room) return;
    const step = this.s.step;
    if (step === 'tailgate' && this.set?.name === 'tailgate') return;
    if (step === 'deli' && this.npcs.length) return;
    if ((step === 'band' || step === 'gate') && this.band) return;
    this.clearScene();
    if (step === 'tailgate') this.makeTailgate();
    if (step === 'deli') this.makeDeliLine();
    if (step === 'band' || step === 'gate') this.makeBand();
  }

  // Ferry Field on a Saturday: rows of canopies on the grass, each with its table, chairs, cooler and flag; the
  // tailgaters' cars backed in along the parking lot's edge, hatches up; and in the middle, our tents, the grill and
  // the two cornhole boards 8 m apart
  makeTailgate() {
    const { x: X, z: Z } = TAILGATE, L = [], solid = [], y0 = groundHeight(X, Z);
    const g = (x, z) => groundHeight(X + x, Z + z) - y0;
    const add = (w, h, d, x, y, z, c, block) => { L.push([w, h, d, x, g(x, z) + y, z, c]); if (block) solid.push([x - w / 2, x + w / 2, z - d / 2, z + d / 2]); };
    const CANOPY = [MAIZE, BLUE, 0xf2f2f2, BLUE, MAIZE, 0x8a8f96];
    const people = [];
    const tent = (x, z, i, big) => {
      const c = CANOPY[i % CANOPY.length], s = big ? 1.9 : 1.6;
      for (const px of [-s, s]) for (const pz of [-s, s]) add(0.06, 2.45, 0.06, x + px, 0, z + pz, 0xd8dadc);
      for (let k = 0; k < 4; k++) add(2 * s + 0.3 - k * 0.85, 0.2, 2 * s + 0.3 - k * 0.85, x, 2.4 + k * 0.2, z, c);
      add(2 * s + 0.3, 0.28, 0.03, x, 2.14, z + s + 0.15, c); add(2 * s + 0.3, 0.28, 0.03, x, 2.14, z - s - 0.15, c);
      if (big) return;
      // a folding table and what's on it; a cooler; two chairs
      add(1.8, 0.05, 0.75, x, 0.72, z - 0.7, 0xe9e6dd, true); for (const dx of [-0.8, 0.8]) add(0.05, 0.72, 0.6, x + dx, 0, z - 0.7, 0x888888);
      for (let k = 0; k < 4; k++) add(0.28, 0.08 + (k % 2) * 0.1, 0.22, x - 0.6 + k * 0.4, 0.77, z - 0.7, [0xc23b30, 0xe0b04a, 0x6b8e23, 0xf2efe6][(i + k) % 4]);
      add(0.6, 0.4, 0.4, x + 1.1, 0, z + 0.9, i % 3 ? 0xc23b30 : 0x2b65b5, true);
      for (const dx of [-0.7, 0.4]) { add(0.5, 0.42, 0.5, x + dx, 0, z + 0.9, i % 2 ? BLUE : 0x2a2d33); add(0.5, 0.45, 0.05, x + dx, 0.42, z + 1.15, i % 2 ? BLUE : 0x2a2d33); }
      // a flag on a pole at a corner, maize or blue
      if (i % 2 === 0) { add(0.05, 4.2, 0.05, x - s - 0.3, 0, z + s, 0x9aa0a6); add(0.03, 0.75, 1.15, x - s - 0.3, 3.3, z + s + 0.6, i % 4 ? MAIZE : BLUE); }
      // who's there: one in a chair, one or two standing about
      people.push([x - 0.7, z + 0.9, Math.PI, '', '', true]);
      people.push([x + 0.3 + (i % 3) * 0.4, z + 2.3, 2.6 + i, '', '']);
      if (i % 3 === 1) people.push([x - 1.5, z + 2.1, 0.5 + i, '', '']);
    };
    // the rows on the grass, clear of the middle
    let i = 0;
    for (const z of [-14, 16]) for (let x = -40; x <= 48; x += 9.5) tent(x, z, i++);
    tent(-6, 7, 1, false); tent(5, 5.6, 3, true);
    // the cars in the lot, backed up to the grass with their hatches up; a canopy off every other one
    const CARS = [0x8a1f2a, 0xdfe2e6, 0x1f2a44, 0x2f3236, 0x6a7f95, 0xb9a27c, 0x24452f, 0xf0f0f0];
    for (let k = 0; k < 9; k++) {
      const z = -17 + k * 4.3, x = -67, c = CARS[k % CARS.length];
      add(4.4, 0.72, 1.8, x - 0.6, 0.3, z, c, true);
      add(2.4, 0.62, 1.62, x - 0.9, 1.02, z, c);
      add(0.04, 0.5, 1.5, x - 2.12, 1.05, z, 0x9fb7c8); add(0.04, 0.45, 1.5, x + 0.33, 1.05, z, 0x9fb7c8);
      for (const dx of [-1.9, 0.7]) for (const dz of [-0.85, 0.85]) add(0.66, 0.62, 0.24, x - 0.6 + dx, 0, z + dz, 0x15161a);
      // the hatch, up over where they stand
      add(1, 0.05, 1.6, x + 1.95, 1.75, z, c);
      if (k % 2 === 0) tent(x + 4.5, z, k + 2);
      else people.push([x + 2.5, z + 0.4, -Math.PI / 2, '', '']);
    }
    // the grill, its cooler, and the boards
    add(1.1, 0.35, 0.6, 4, 0.75, 4.5, 0x22252a, true); for (const s of [-0.45, 0.45]) add(0.07, 0.75, 0.5, 4 + s, 0, 4.5, 0x22252a);
    add(0.6, 0.06, 0.5, 4, 1.1, 4.5, 0x555b60);
    add(0.8, 0.5, 0.5, -4, 0, 5, 0xd23b2f, true);
    for (const x of [-4, 4]) {
      add(1.2, 0.08, 0.62, x, 0.12, 0, x < 0 ? BLUE : MAIZE); add(0.04, 0.16, 0.62, x - (x < 0 ? 0.6 : -0.6), 0, 0, 0x6b4a30); add(0.04, 0.28, 0.62, x + (x < 0 ? 0.6 : -0.6), 0, 0, 0x6b4a30);
      add(0.16, 0.02, 0.16, x + (x < 0 ? 0.3 : -0.3), 0.21, 0, 0x111111);
    }
    // a speaker on our table
    add(0.35, 0.5, 0.3, -6.6, 0.77, 6.3, 0x1a1b1e);
    const mesh = new THREE.Mesh(boxes(L), this.outdoor);
    mesh.position.set(X, y0, Z);
    mesh.castShadow = mesh.receiveShadow = true;
    this.group.add(mesh);
    const bag = new THREE.Mesh(this.bagGeo ??= new THREE.BoxGeometry(0.16, 0.06, 0.16), new THREE.MeshBasicNodeMaterial({ color: 0xc9362c }));
    bag.visible = false;
    this.group.add(bag);
    this.set = { name: 'tailgate', mesh, bag };
    this.person.questSolids = (pos) => { if (Math.abs(pos.x - X) < 90 && Math.abs(pos.z - Z) < 40) pushOut(pos, solid, X, Z, 0.35); };
    const P = [
      [5.2, 5.6, Math.PI, 'Dave', 'Dogs are hot! Best on Ferry Field. Grab one off the grill.'],
      [-12, 4.5, 1, 'Maya', 'I\'ve been out here since six. My voice is already gone. Go Blue!'],
      [-11, 5.6, 2.6, 'Chris', 'My grandpa has had the same seats since 1969. Row 62, bench, no back.'],
      [12, -5, 2, 'Priya', 'You\'re a senior, right? Soak it in. It goes by fast.'],
      [13, -6, -1.4, 'Tom', 'The band marches from Revelli Hall before kickoff. It\'s right across Hoover. Don\'t miss it.'],
      [20, 5.5, -2, 'Jess', 'South U is going to be a zoo after this. Get to Rick\'s before the line does.'],
      [-19, -5, 0.6, 'Marcus', 'If you\'ve had a drink, don\'t drive. AAPD is everywhere today.'],
      [-62, 2.6, -1.2, 'Kevin', 'Been parking in this lot for thirty years. Same spot, same chili.'],
      [-3, -5.5, 0, 'Sam', ''],
      [2, -2.2, -0.6, '', ''], [0.5, 2.4, Math.PI, '', ''], [-7.2, 6, 1.2, '', ''], [7.5, 8.6, -2.4, '', '']
    ];
    this.npcs = [...P, ...people].slice(0, 70).map(([x, z, h, name, line, sitting], i) => {
      const n = this.person3(X + x, Z + z, h, name, line, i + 1);
      if (sitting) n.pose = this.npcSit();
      return n;
    });
  }

  // the line out of Zingerman's door, along the front of the building
  makeDeliLine() {
    const { x, z, h } = DELI, tx = Math.cos(h), tz = -Math.sin(h), nx = Math.sin(h), nz = Math.cos(h);
    const L = [['Abby', 'This line moves fast, I promise. It\'s worth it.'], ['', ''], ['Raj', 'Pregame Reuben. It\'s tradition.'], ['', ''], ['', '']];
    this.npcs = L.map(([name, line], i) => {
      const d = 2.2 + i * 1.05, off = 0.6 + (i % 2) * 0.2;
      return this.person3(x + tx * d - nx * (2.4 - off), z + tz * d - nz * (2.4 - off), h - Math.PI / 2, name, line, 60 + i);
    });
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
    if (b.going) b.at = Math.min(b.len, b.at + 2.8 * dt);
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
    // and heard: a pass of its march at a time, from its middle ranks (game-day-band.js)
    const mid = this.npcs[13], src = (this.bandSound ??= { x: 0, y: 0, z: 0 });
    src.x = mid.x; src.y = mid.y + 1.6; src.z = mid.z;
    const audio = this.audio?.(), ctx = audio?.context;
    if (!ctx || ctx.state !== 'running') return;
    // (and not once the player's at the stadium: quiet from 45 m off the gate, and inside)
    const me = this.person.position;
    if (Math.hypot(me.x - GATE.x, me.z - GATE.z) < 45 || carSurface(me.x, me.z) !== null) { if (!b.quiet) { audio.silence(src); b.quiet = true; } return; }
    // (the next pass as this one's last notes ring: what the pool still holds, as a teleport can drop it)
    // (and The Victors as soon as its recording's in, in place of the march: game-day-band.js)
    if (this.bandRec === false && audio.bandRecorded) audio.silence(src);
    else if ((this.bandTry = Math.max(0, (this.bandTry ?? 0) - dt)) > 0 || ctx.currentTime < audio.soundingUntil(src) - 0.27) return;
    if (audio.band(src)) this.bandRec = audio.bandRecorded; else this.bandTry = 0.5;
  }

  drawPeople(dt) {
    const c = this.crowd, cam = this.cameraSystem.camera.position;
    c.begin();
    let shown = 0;
    // a bar's crowd celebrating: a win at the end, a Michigan score as it comes (cheerT)
    const cheering = !!(this.room && BARS[this.room.id] && this.s && ((this.s.t >= timeline(this.game).end && won(this.game)) || this.cheerT > 0));
    for (const p of this.npcs) {
      const d = Math.hypot(cam.x - p.x, cam.z - p.z);
      if (d > 140) continue;
      if (cheering && p.name !== 'Bartender') {
        this.root.position.set(p.x, p.y + Math.abs(Math.sin(this.clock * 6 + p.seed)) * 0.22, p.z);
        this.root.rotation.set(0, p.h, 0);
        p.rig.perch(this.root, CHEER);
      } else if (p.dance) {
        // (Rick's dance floor: bouncing, arms up on the beat, turning)
        const k = this.clock * 4.2 + p.seed * 1.7;
        this.root.position.set(p.x, p.y + Math.abs(Math.sin(k)) * 0.1, p.z);
        this.root.rotation.set(0, p.h + Math.sin(this.clock * 0.6 + p.seed) * 0.8, 0);
        p.rig.perch(this.root, Math.sin(k * 0.5) > 0.2 ? CHEER : STAND);
      } else if (p.pose) {
        this.root.position.set(p.x, p.y, p.z);
        this.root.rotation.set(0, p.h, 0);
        p.rig.perch(this.root, p.pose);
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
    } else if (s.step === 'deli') {
      L.push({ ...DELI, r: 4.5, words: 'Go into Zingerman\'s', go: () => this.enterRoom('deli') });
      for (const p of this.npcs) if (p.name) L.push({ x: p.x, z: p.z, r: 1.6, words: `Talk to ${p.name}`, go: () => this.chat(p) });
    }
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
      this.open('Sam', `There you are! Here's your ticket for ${this.game.name}. The band's warming up at Revelli. I'll see you inside.`, [['Thanks, Sam', () => { s.did.ticket = true; this.go('band'); this.notice('Now find the marching band at Revelli Hall', 3); }]]);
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
    const done = (what) => { this.s.did.sandwich = what; this.go('tailgate'); this.notice('Sandwich in hand. On to the tailgate on Ferry Field!', 3); };
    this.open('Ruth', 'Welcome to Zingerman\'s! Big game today. What can I make you?', [['Corned beef Reuben', () => done('reuben')], ['Turkey sandwich', () => done('turkey')], ['Veggie sandwich', () => done('veggie')]]);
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
      // back up the stands from the player, a little to one side, so they're in the view's lower middle, the field past
      const p = this.person.position, dx = p.x - STADIUM.cx, dz = p.z - STADIUM.cz, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
      pos.set(p.x + ux * 5.6 - uz * 1.1, p.y + 3.4, p.z + uz * 5.6 + ux * 1.1);
      look.set(p.x - ux * 22, p.y - 4, p.z - uz * 22);
      return 3;
    };
    this.cameraSystem.override = this.seatCam;
    this.beatIn = 5;
    this.go('watch');
    // the announcer's welcome
    const g = this.game;
    setTimeout(() => { if (this.s?.step === 'watch') this.stadium?.say(`Welcome to Michigan Stadium, the Big House! Today, the Michigan Wolverines take on ${g.rank ? `the number ${g.rank} ranked ` : 'the '}${g.name} ${MASCOT[g.id] ?? ''}. Kickoff is moments away. Let's hear it, Michigan fans!`, true); }, 2500);
    this.mapSystem.waypoint = null;
    this.notice(`Kickoff! Michigan vs. ${this.game.rank ? `No. ${this.game.rank} ` : ''}${this.game.name}`, 3);
  }

  enterBar(id) {
    this.enterRoom(id);
    // the bar heard: its crowd (and Rick's beat), roaring with the bar at a Michigan score
    this.barSound = new StadiumSound(() => this.audio?.(), { volume: id === 'garage' ? 0.45 : 0.6, club: id === 'ricks' });
    if (!this.s.bars.includes(id)) this.s.bars.push(id);
    this.keep();
    if (this.s.t >= timeline(this.game).end) {
      this.notice(won(this.game) ? 'The whole bar is celebrating!' : 'It\'s quiet in here.', 3);
      if (won(this.game)) { this.cheerT = 8; this.confetti(); }
    }
  }

  // maize and blue confetti over a bar's crowd at a win, falling for a while (made in the room: gone with it)
  confetti() {
    const r = this.room;
    if (!r || r.confetti) return;
    const n = 260, mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.07, 0.05), new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, fog: false }), n);
    const c = new THREE.Color(), bits = [];
    for (let i = 0; i < n; i++) {
      mesh.setColorAt(i, c.set(i % 3 ? MAIZE : i % 2 ? BLUE : 0xffffff));
      bits.push({ x: (Math.random() - 0.5) * (r.at.w - 1), y: Math.random() * r.at.tall, z: (Math.random() - 0.5) * (r.at.d - 1), v: 0.5 + Math.random() * 0.6, s: Math.random() * 6 });
    }
    mesh.frustumCulled = false;
    r.group.add(mesh);
    r.confetti = { mesh, bits, t: 0, m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), p: new THREE.Vector3(), one: new THREE.Vector3(1, 1, 1) };
  }
  confettiFrame(dt) {
    const k = this.room?.confetti;
    if (!k) return;
    k.t += dt;
    const top = Math.min(3.2, this.room.at.tall - 0.1), stop = k.t > 14;
    k.bits.forEach((b, i) => {
      b.y -= b.v * dt; b.s += dt * 3;
      if (b.y < 0.02) b.y = stop ? 0.02 : top;
      k.e.set(b.s, b.s * 0.7, 0);
      k.mesh.setMatrixAt(i, k.m.compose(k.p.set(b.x + Math.sin(b.s) * 0.1, b.y, b.z), k.q.setFromEuler(k.e), k.one));
    });
    k.mesh.instanceMatrix.needsUpdate = true;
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
    if (s.step === 'done') return;
    s.step = 'done';
    this.say(); this.keep();
    const spirit = s.beats ? Math.round(100 * s.hits / s.beats) : 0;
    this.open(won(this.game) ? 'Hail to the Victors!' : 'There\'s always next week',
      `Michigan ${st.us}, ${this.game.name} ${st.them}. Cornhole: ${s.corn} points. ${s.beats ? `Spirit: ${spirit}%. ` : ''}Bars: ${s.bars.length} of 4.`, [['What a day', () => this.quit()]]);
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
    // the final whistle, and 10 seconds later the day's done (finish), wherever it was watched
    if ((watching || inBar) && s.t >= end) {
      if (s.over == null) { s.over = 0; if (watching) this.finalWhistle(); }
      s.over += dt;
      if (s.over >= 10 && !this.talk) { this.finish(); return; }
    }
    const st = standing(g, s.t);
    this.drawTv(st);
    this.drawBoards(st);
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
      if (us) this.cheerT = 4;
      if (watching) this.callScore(st, points - this.points, us);
    }
    this.points = points;
    if (st.over && inBar && !this.over) { this.over = true; this.say(); if (won(g)) { this.cheerT = 10; this.confetti(); } else this.barSound?.groan(4); this.notice(won(g) ? 'MICHIGAN WINS! The bar erupts!' : 'That\'s the game.', 4); }
    if (!st.over) this.over = false;
    if (watching && !this.talk && s.t < end) this.beatFrame(dt, press);
    if ((this.keepIn = (this.keepIn ?? 10) - dt) < 0) { this.keepIn = 10; this.keep(); }
  }

  beatFrame(dt, press) {
    const s = this.s, p = this.person;
    if (!this.beat) {
      if ((this.beatIn -= dt) > 0) return;
      // the wave once a quarter or so, else three Hails
      this.beatN = (this.beatN ?? 0) + 1;
      this.beat = this.beatN % 4 === 0 ? { words: 'HERE COMES THE WAVE', dur: 2.6, left: 1, t: 0 } : { words: 'HAIL!', dur: 1.1, left: 3, t: 0 };
      // the stands with it: the wave on its way round to the player, or the Hails
      if (this.beat.left === 1) this.fans?.startWave(Math.atan2(p.position.z - STADIUM.cz, p.position.x - STADIUM.cx));
      else { this.cheerT = Math.max(this.cheerT ?? 0, 3.4); this.stadium?.hails(this.beat.dur * 0.85, this.beat.dur * 1.05); }
      if (this.beat.left === 1) this.stadium?.cheer(5);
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
    this.stadium?.say(`That's the end of the first half. At the half: Michigan ${st.us}, ${this.game.name} ${st.them}.`, true);
  }
  finalWhistle() {
    this.beat = null; this.beatEl.classList.remove('show');
    const st = standing(this.game, 1e9);
    this.person.quest = { pose: won(this.game) ? CHEER : this.sitPose ?? STAND };
    if (won(this.game)) this.cheerT = 12;
    this.notice(`${won(this.game) ? 'MICHIGAN WINS!' : 'Final.'} Michigan ${st.us}, ${this.game.name} ${st.them}`, 5);
    if (won(this.game)) this.stadium?.cheer(12); else this.stadium?.groan(4);
    this.stadium?.say(won(this.game) ? `That's the ball game! Your final score: Michigan ${st.us}, ${this.game.name} ${st.them}. The Wolverines win! Hail to the victors!`
      : `That's the ball game. Your final score: ${this.game.name} ${st.them}, Michigan ${st.us}. Thank you for coming to the Big House. Drive safely.`, true);
  }

  // the announcer on a play run on the field (game-day-field.js: made up, as the real game's are only its scores),
  // and the crowd with it
  callPlay(r) {
    if (this.s?.step !== 'watch' || this.talk) return;
    const g = this.game, team = r.mich ? 'Michigan' : g.name, n = Math.abs(r.gain), yd = n === 1 ? 'yard' : 'yards';
    const what = r.pass && r.gain === 0 ? `${team}'s pass falls incomplete.`
      : `${team} ${r.pass ? 'completes the pass' : 'runs it'} ${r.gain > 0 ? `for ${n} ${yd}` : r.gain === 0 ? 'for no gain' : `for a loss of ${n}`}.`;
    const ORD = ['', 'First', 'Second', 'Third', 'Fourth'];
    const then = r.punt ? `${team} will punt.` : r.first ? `That's a Michigan first down!`.replace('Michigan', team) : `${ORD[r.down]} down and ${r.toGo}.`;
    this.stadium?.say(`${what} ${then}`);
    if (r.mich && (r.first || r.gain >= 10)) this.stadium?.cheer(2.5);
    else if (!r.mich && r.first) this.stadium?.groan(2);
    else if (!r.mich && r.punt) this.stadium?.cheer(2.5);
  }

  // the announcer on a real score (game-day-games.js), and the crowd
  callScore(st, points, us) {
    const g = this.game, kind = points >= 6 ? 'Touchdown' : points === 3 ? 'Field goal' : points === 2 ? 'Safety' : 'And the extra point is good';
    this.stadium?.say(`${kind}, ${us ? 'Michigan' : g.name}! ${st.last.what}. The score: Michigan ${st.us}, ${g.name} ${st.them}.`, true);
    if (us) this.stadium?.cheer(7); else this.stadium?.groan(4);
    this.players?.scored(us);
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
    // (snow that came in from today's weather after the quest dressed the day: off a fall Saturday too)
    if (this.snow != null && cityUniforms.uSnow.value > 0) { this.snow = cityUniforms.uSnow.value; cityUniforms.uSnow.value = 0; }
    // the band's march made ahead, a little at a time, once there's sound
    const audio = this.audio?.();
    if (audio?.context && this.warmed !== audio.context) { this.warmed = audio.context; audio.warmBand(); }
    // off somewhere else from a room (a teleport, the car): out of it
    const r = this.room;
    if (r && (cm.activeMode !== 'person' || p.room?.floor(p.position.x, p.position.z) == null)) {
      this.leaveRoom(true);
      if (s.step === 'home') this.go('deli'); else if (s.step === 'done') { this.quit(); return; } else this.go(s.step);
    }
    // driving after a drink (s.drinks): a warning at the wheel, and once they're under way the police are after them
    // (traffic.js and wanted.js, 'owi': stars, a pursuit, and the citation if they pull over). Out of the car, it's
    // a new drive
    if (s.drinks > 0 && cm.activeMode === 'car') {
      if (!this.warned) { this.warned = true; this.notice('You\'ve been drinking. Drive now and the police will come after you.', 4); }
      this.drove = Math.abs(cm.entities.car.speed || 0) > 3 ? (this.drove ?? 0) + dt : this.drove ?? 0;
      if (this.drove > 2.5 && !this.reported) {
        this.reported = true;
        this.offence?.('owi', `${s.drinks} drink${s.drinks === 1 ? '' : 's'} at Game Day`);
        this.notice('AAPD spotted you driving after drinking. Pull over!', 4);
        log(`[game day] driving after ${s.drinks} drink${s.drinks === 1 ? '' : 's'}: the police are after the player`);
      }
    } else if (cm.activeMode === 'person') { this.warned = this.reported = false; this.drove = 0; }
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
    this.cheerT = Math.max(0, (this.cheerT ?? 0) - dt);
    this.confettiFrame(dt);
    if (this.barSound) { if (this.cheerT > 0) this.barSound.cheer(1); this.barSound.update(dt, 'seat', false); }
    if (this.fans && s.step === 'bars') this.fill();
    if (this.fans) {
      this.fans.update(dt, elapsed, this.cheerT > 0 ? 1 : 0.06);
      // football on the field while the clock runs (not before kickoff, at halftime or after the final whistle)
      const end = timeline(this.game).end;
      this.players.update(dt, elapsed, (s.step === 'watch' || s.step === 'bars') && !this.talk && s.t > 0 && s.t < end);
      // the crowd heard from the stands, or muffled from outside the walls; louder on defense
      const inBowl = carSurface(p.position.x, p.position.z) !== null;
      this.stadium.update(dt, inBowl ? 'seat' : s.step === 'gate' ? 'near' : null, s.step === 'watch' && !this.players.mich && s.t < end);
    }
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
    this.empty();
    this.group.removeFromParent();
    document.body.classList.remove('game-day-talking');
    for (const e of [this.card, this.bug, this.beatEl, this.talkEl]) e.remove();
  }
}

hot(import.meta).accept();
