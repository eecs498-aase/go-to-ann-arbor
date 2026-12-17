import * as THREE from 'three/webgpu';
import { PersonCrowd, PersonRig } from './pedestrians.js';
import { STADIUM } from './stadium-shape.js';
import { TELEPORT_LOCATIONS } from './city-config.js';

const TEAMS = ['Maize', 'Blue'];
const COLORS = ['#ffcb05', '#46a5ff'];
const MARK = '#ff8199';
const MARKET = { x: 206, z: -500, name: 'Farmers Market', id: 'market', rally: [0, 5],
  enemies: [[-3, -5], [3, -6]], allies: [[-2, 0], [2, 0]] };
const CHECK_IN = [{ x: MARKET.x - 3, z: MARKET.z }, { x: MARKET.x + 3, z: MARKET.z }];
const SITES = [
  { id: 'alley', name: 'Graffiti Alley', x: 487.4, z: 17, rally: [0, 3],
    enemies: [[-0.6, -5], [1, -8], [-1.3, -11]], allies: [[1.6, -2]] },
  { id: 'diag', name: 'The Diag', x: 839.5, z: 287.5, rally: [0, -4], objective: [0, 18],
    enemies: [[-6, 8], [2, 12], [7, 11]], allies: [[-1.6, 18], [1.4, 18]] },
  { id: 'gallup', name: 'Gallup Park', x: 3987, z: 272, rally: [0, 9], objective: [0, 0],
    enemies: [[-9, -6], [9, -9]], allies: [[5, 4]],
    cover: [[-4, 1, 2.2, 0.85], [4, -3, 2, 0.85]] }
];
const FINALE = { id: 'finale', name: 'The Big House', x: STADIUM.cx, z: STADIUM.cz + 10,
  entry: TELEPORT_LOCATIONS.stadium, rally: [0, 13],
  enemies: [[-9, -17], [0, -21], [10, -17], [3, -13]],
  cover: [[-5, -5, 3, 1], [6, -3, 2.6, 1], [-4, -13, 2.3, 1], [6, -14, 2.8, 1]] };
const HOLD_SECONDS = 30;
const MAX_ACTORS = 12;
const near = (at, to, radius) => (at.x - to.x) ** 2 + (at.z - to.z) ** 2 <= radius ** 2;
const point = (at, [dx, dz]) => ({ x: at.x + dx, z: at.z + dz });

function initialState(saved) {
  if (saved?.version !== 1) return { version: 1, team: null, wins: [], won: false, reward: false };
  const team = saved.team === 0 || saved.team === 1 ? saved.team : null;
  const wins = team == null ? [] : SITES.filter((site) => Array.isArray(saved.wins) && saved.wins.includes(site.id)).map((site) => site.id);
  const won = wins.length >= 2 && saved.won === true;
  return { version: 1, team, wins, won, reward: won || saved.reward === true };
}

function createHud() {
  const root = document.createElement('section');
  root.className = 'paintball-quest-hud';
  root.setAttribute('aria-label', 'Paint the Town quest');
  const title = document.createElement('strong');
  title.textContent = 'Paint the Town';
  const objective = document.createElement('span');
  objective.setAttribute('aria-live', 'polite');
  const prompt = document.createElement('span');
  prompt.className = 'paintball-quest-prompt';
  root.append(title, objective, prompt);
  root.hidden = true;
  document.body.append(root);
  return { root, objective, prompt };
}

export class PaintballQuest {
  constructor({ scene, play, ground, clear, addColliders, removeColliders, notice, save, saved }) {
    Object.assign(this, { play, ground, clear, addColliders, removeColliders, notice, save });
    this.state = initialState(saved);
    this.round = null;
    this.pins = [];
    this.markers = [];
    this.group = new THREE.Group();
    this.group.name = 'Paint the Town';
    scene.add(this.group);
    this.markerGeometry = new THREE.OctahedronGeometry(0.38);
    this.teamMarkers = new THREE.InstancedMesh(this.markerGeometry, new THREE.MeshBasicMaterial(), MAX_ACTORS);
    this.teamMarkers.count = 0;
    this.teamMarkers.frustumCulled = false;
    this.teamMarkers.setColorAt(MAX_ACTORS - 1, new THREE.Color(COLORS[0]));
    this.teamColors = COLORS.map((color) => new THREE.Color(color));
    this.teamMarkerPose = new THREE.Object3D();
    this.teamMarkerPose.scale.setScalar(0.37);
    this.ringGeometry = new THREE.RingGeometry(0.91, 1, 40).rotateX(-Math.PI * 0.5);
    this.coverGeometry = new THREE.BoxGeometry(1, 1, 1);
    this.coverMaterial = new THREE.MeshStandardMaterial({ color: 0xd04864, roughness: 0.82 });
    this.crowd = new PersonCrowd(MAX_ACTORS, { castShadow: false, farDistance: 33 });
    this.group.add(this.teamMarkers, ...this.crowd.meshes);
    this.organizer = new PersonRig({ seed: 41.7, scale: 1.02, female: true });
    this.hud = createHud();
    this.refresh();
  }

  isActive() { return this.state.team != null && !this.state.won; }

  refresh() {
    this.play.eventActive = this.isActive();
    this.play.finishUnlocked = this.state.reward;
    const sites = this.isActive()
      ? [...SITES.filter((site) => !this.state.wins.includes(site.id)), ...(this.state.wins.length >= 2 ? [FINALE] : [])]
      : [MARKET];
    this.pins = sites.map(({ id, name, x, z, entry }) => ({
      id, name: id === 'market' ? 'Paint the Town check-in' : name, x: entry?.x ?? x, z: entry?.z ?? z
    }));
  }

  snapshot() {
    return { ...this.state, wins: this.state.wins.slice() };
  }

  persist() {
    this.refresh();
    this.save(this.snapshot());
  }

  restore(state) {
    this.closeRound();
    this.state = initialState(state);
    this.refresh();
  }

  reset() {
    this.restore({ version: 1, reward: this.state.reward });
    this.persist();
  }

  action(s) {
    if (!s || !this.play.available(s)) return null;
    const at = s.person.position;
    if (!this.isActive()) {
      const team = CHECK_IN.findIndex((side) => near(at, side, 2.7));
      return team < 0 ? null : { team, label: (this.state.won ? 'Replay as ' : 'Join ') + TEAMS[team] };
    }
    if (this.round) {
      const { site, safe } = this.round;
      if (site.id === 'diag' && safe && near(at, point(site, site.objective), 3.5)) return { regroup: true, label: 'Rally teammates' };
      if (site === FINALE && near(at, FINALE.entry, 9)) return { enterFinale: true, label: 'Enter Big House finale' };
      return null;
    }
    const site = this.pins.find((pin) => near(at, pin, pin.id === 'finale' ? 9 : 5)
      || (pin.id === 'finale' && near(at, FINALE, 7)));
    if (!site) return null;
    const label = { alley: 'Start Alley skirmish', diag: 'Rescue teammates', gallup: 'Start beacon hold', finale: 'Start Big House finale' };
    return { site: site.id, label: label[site.id] };
  }

  interact(s) {
    const action = this.action(s);
    if (!action) return false;
    if (action.team != null) {
      this.state = { ...this.state, team: action.team, wins: [], won: false };
      this.persist();
      this.begin(MARKET);
      this.notice('Paint the Town · ' + TEAMS[action.team] + ' team. Check the map for objectives.', 5);
    } else if (action.regroup) {
      this.complete();
    } else if (action.enterFinale) {
      this.placeAtRally(s, this.round);
    } else {
      const site = action.site === 'finale' ? FINALE : SITES.find((site) => site.id === action.site);
      this.begin(site);
      if (site === FINALE) {
        for (const player of this.play.players) {
          if (this.play.available(player) && near(player.person.position, site.entry, 13)) this.placeAtRally(player, this.round);
        }
        this.enrollPlayers();
      }
      this.notice(this.description(), 4);
    }
    return true;
  }

  spawn(round, offsets, team, { pinned = false, advance = false } = {}) {
    for (const offset of offsets) {
      const at = this.spawnPoint(round.site, offset);
      const index = round.actors.length;
      const rig = new PersonRig({ seed: 103 + index * 4.19 + team, scale: 0.94 + (index % 3) * 0.05, female: index % 3 === 1 });
      const yaw = Math.atan2(round.site.x - at.x, round.site.z - at.z);
      const actor = { ...at, index, team, rig, yaw, pinned, advance, placed: true, carriesPaintball: true,
        eventActor: true, paintballVisible: true, delay: 0.9 + index % 3 * 0.65 };
      rig.combatPose = pinned ? { guard: true } : { marker: true, raised: false };
      rig.reset(at.x, at.z, yaw, this.ground);
      round.actors.push(actor);
      if (this.play.round === round) this.play.addRoundActor(actor);
    }
  }

  spawnPoint(site, offset) {
    const at = point(site, offset);
    for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1.5], [0, -1.5], [2.4, 0], [-2.4, 0], [0, 3], [0, -3]]) {
      const x = at.x + dx, z = at.z + dz;
      if (this.clear(x, z)) return { x, z };
    }
    return at;
  }

  begin(site) {
    this.closeRound();
    const round = { site, actors: [], cover: [], players: new Set(), age: 0, held: 0, wave: 0, safe: false, paused: false,
      playerTeam: (s) => this.play.available(s) && near(s.person.position, site, site.id === 'market' ? 24 : 47) ? this.state.team : null,
      taggedOut: (s) => this.returnToRally(s, round) };
    this.round = round;
    const team = this.state.team;
    this.spawn(round, site.enemies, 1 - team, { advance: site.id === 'gallup' });
    const allies = site.id === 'finale'
      ? this.state.wins.flatMap((id, i) => id === 'diag' ? [[-4, 3], [0, 6]] : [[i % 2 ? 8 : -8, i * 3 + 1]])
      : site.allies;
    this.spawn(round, allies, team, { pinned: site.id === 'diag' });
    for (const [dx, dz, width, depth] of site.cover ?? []) {
      const { x, z } = point(site, [dx, dz]), y = this.ground(null, x, z);
      if (!this.clear(x, z)) continue;
      const height = 1.08;
      const mesh = new THREE.Mesh(this.coverGeometry, this.coverMaterial);
      mesh.scale.set(width, height, depth);
      mesh.position.set(x, y + height * 0.5, z);
      this.group.add(mesh);
      const box = { minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2,
        minY: y - 0.06, maxY: y + height, solid: true, eventCover: true };
      round.cover.push({ mesh, box });
    }
    this.addColliders(round.cover.map(({ box }) => box));
    this.play.startRound(round);
    this.enrollPlayers();
  }

  enrollPlayers() {
    const round = this.round;
    for (const s of this.play.players) {
      if (round.playerTeam(s) == null || round.players.has(s)) continue;
      round.players.add(s);
      s.tags = 0;
      s.taggedUntil = 0;
      this.play.equipForEvent(s, this.state.team);
    }
  }

  returnToRally(s, round) {
    this.placeAtRally(s, round);
    s.feedback = 'Tagged out · back at the rally point';
    s.feedbackUntil = this.play.clock + 3.5;
  }

  placeAtRally(s, round) {
    const stadiumField = round.site === FINALE;
    const [dx, dz] = round.site.rally;
    const at = this.spawnPoint(round.site, [dx + (stadiumField && s.cm.padIndex === 1 ? 2 : 0), dz]);
    const yaw = Math.atan2(round.site.x - at.x, round.site.z - at.z);
    s.cm.teleportActiveTo(at.x, at.z, yaw, this.ground(null, at.x, at.z), { stadiumField });
    s.camera.resetForTeleport();
  }

  complete() {
    const { site } = this.round;
    this.closeRound();
    if (site === FINALE) {
      this.state.won = this.state.reward = true;
      this.notice('Paint the Town won · Champion marker finish unlocked', 5);
    } else {
      this.state.wins.push(site.id);
      this.notice(this.state.wins.length === 2
        ? site.name + ' won · The rival captain is calling you to the Big House'
        : site.name + ' won', 4);
    }
    this.persist();
  }

  closeRound() {
    if (!this.round) return;
    this.play.endRound();
    this.removeColliders(this.round.cover.map(({ box }) => box));
    for (const { mesh } of this.round.cover) mesh.removeFromParent();
    for (const s of this.round.players) {
      s.tags = 0;
      s.taggedUntil = 0;
      s.joinedUntil = 0;
    }
    this.round = null;
  }

  foes() {
    return this.round.actors.filter((actor) => actor.team !== this.state.team && !this.play.bots.get(actor)?.outUntil);
  }

  holdBeacon(dt, foes) {
    const round = this.round, beacon = point(round.site, round.site.objective);
    const onBeacon = this.play.players.some((s) => round.playerTeam(s) != null && s.taggedUntil <= this.play.clock
      && near(s.person.position, beacon, 5));
    const contested = foes.some((actor) => near(actor, beacon, 5));
    round.contested = contested;
    round.onBeacon = onBeacon;
    if (!onBeacon || contested) return;
    round.held += dt;
    if (round.held >= HOLD_SECONDS) {
      this.complete();
    } else if (round.wave < 2 && round.held >= (round.wave + 1) * 10) {
      const from = round.wave++ === 0 ? [[-10, -4], [-8, 7]] : [[11, -5], [12, 4]];
      this.spawn(round, from, 1 - this.state.team, { advance: true });
    }
  }

  moveActor(actor, dt) {
    const { site } = this.round;
    if (!actor.advance || this.play.bots.get(actor)?.outUntil) return;
    const goal = point(site, site.objective);
    const distance = Math.hypot(goal.x - actor.x, goal.z - actor.z);
    if (distance <= 3) return;
    const yaw = Math.atan2(goal.x - actor.x, goal.z - actor.z);
    const step = Math.min(distance - 3, dt * 1.75);
    for (const turn of [0, 0.9, -0.9]) {
      const x = actor.x + Math.sin(yaw + turn) * step, z = actor.z + Math.cos(yaw + turn) * step;
      if (!this.clear(x, z) || this.round.cover.some(({ box }) =>
        x >= box.minX - 0.38 && x <= box.maxX + 0.38 && z >= box.minZ - 0.38 && z <= box.maxZ + 0.38)) continue;
      actor.x = x;
      actor.z = z;
      actor.yaw = yaw;
      break;
    }
  }

  description() {
    if (!this.round) return this.state.wins.length >= 2
      ? 'Big House finale ready · Clear the last site for more allies'
      : 'Win two of the three marked sites · ' + this.state.wins.length + '/2';
    const { site, safe, held, contested, onBeacon } = this.round;
    if (site.id === 'market') return 'Opening skirmish · Check the map for objectives';
    if (site.id === 'diag') return safe ? 'The Diag · Rally your two teammates at the marker'
      : 'The Diag · Tag out ' + this.foes().length + ' opponents to free your teammates';
    if (site.id === 'gallup') return 'Gallup Park · ' + (contested ? 'Beacon contested' : onBeacon ? 'Holding beacon' : 'Move to the beacon')
      + ' · ' + Math.floor(held) + '/' + HOLD_SECONDS + ' s';
    return site.name + ' · Tag out ' + this.foes().length + ' opponents';
  }

  drawMarker(i, at, color, radius, clock) {
    let marker = this.markers[i];
    if (!marker) {
      const diamond = new THREE.Mesh(this.markerGeometry, new THREE.MeshBasicMaterial());
      const ring = new THREE.Mesh(this.ringGeometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
      this.group.add(diamond, ring);
      marker = this.markers[i] = { diamond, ring };
    }
    const y = this.ground(null, at.x, at.z);
    marker.diamond.visible = marker.ring.visible = true;
    marker.diamond.material.color.set(color);
    marker.ring.material.color.set(color);
    marker.diamond.position.set(at.x, y + 1.7 + Math.sin(clock * 2.7 + i) * 0.13, at.z);
    marker.diamond.rotation.y = clock;
    marker.ring.position.set(at.x, y + 0.045, at.z);
    marker.ring.scale.set(radius, 1, radius);
  }

  update(dt, mapOpen = false) {
    const round = this.round;
    if (round) round.paused = mapOpen;
    const players = this.play.players.filter((s) => s.enabled);
    const nearby = (at, r) => players.some((s) => near(s.cm.getActiveEntity().position, at, r));
    if (round && !mapOpen) {
      this.enrollPlayers();
      round.age += dt;
      if (!nearby(round.site, round.site.id === 'market' ? 34 : 66)) {
        this.closeRound();
        if (round.site !== MARKET) this.notice('Round reset · Return to ' + round.site.name + ' to try again', 4);
      } else {
        for (const actor of round.actors) this.moveActor(actor, dt);
        const foes = this.foes();
        if (round.site === MARKET) {
          if (round.age >= 24 || foes.length === 0) this.closeRound();
        } else if (round.site.id === 'gallup') {
          this.holdBeacon(dt, foes);
        } else if (foes.length === 0) {
          if (round.site.id === 'diag') {
            if (!round.safe) this.notice('The Diag is clear · Rally at the marker', 4);
            round.safe = true;
            for (const actor of round.actors) actor.pinned = false;
          } else this.complete();
        }
      }
    }

    this.crowd.begin();
    let count = 0, teamMarkers = 0;
    if (!this.isActive() && nearby(MARKET, 75)) {
      for (const [team, at] of CHECK_IN.entries()) this.drawMarker(count++, at, COLORS[team], 1.25, this.play.clock);
      this.organizer.update(dt, MARKET.x, MARKET.z, 0, this.ground);
      this.crowd.add(this.organizer);
    }
    if (this.round) {
      const { site, safe, actors } = this.round;
      if (site.id === 'gallup' || (site.id === 'diag' && safe)) {
        this.drawMarker(count++, point(site, site.objective), MARK, site.id === 'gallup' ? 5 : 1.5, this.play.clock);
      }
      for (const actor of actors) {
        const pose = actor.paintballPose;
        actor.rig.combatPose = pose ?? (actor.pinned ? { guard: true } : { marker: true, raised: false });
        actor.rig.update(dt, actor.x, actor.z, pose?.yaw ?? actor.yaw, this.ground);
        this.crowd.add(actor.rig);
        if (pose?.out) continue;
        const marker = this.teamMarkerPose;
        marker.position.set(actor.rig.x, actor.rig.standY + 1.06 * actor.rig.s, actor.rig.z);
        marker.updateMatrix();
        this.teamMarkers.setMatrixAt(teamMarkers, marker.matrix);
        this.teamMarkers.setColorAt(teamMarkers++, this.teamColors[actor.team]);
      }
    } else if (this.isActive()) {
      for (const pin of this.pins) if (nearby(pin, 80)) this.drawMarker(count++, pin, MARK, 1.6, this.play.clock);
    }
    this.crowd.end();
    this.teamMarkers.count = teamMarkers;
    if (teamMarkers) {
      this.teamMarkers.instanceMatrix.needsUpdate = true;
      this.teamMarkers.instanceColor.needsUpdate = true;
    }
    for (let i = count; i < this.markers.length; i++) this.markers[i].diamond.visible = this.markers[i].ring.visible = false;

    const actions = players.map((s, i) => {
      const action = this.action(s);
      return action ? (i ? 'P2 · X ' : '') + action.label : '';
    });
    const show = !mapOpen && (this.isActive() || nearby(MARKET, 65));
    this.hud.root.hidden = !show;
    if (show) {
      const objective = this.isActive() ? this.description() : this.state.won
        ? 'Champion finish unlocked · You can play again' : 'Pick a team at the Farmers Market';
      if (this.hud.objective.textContent !== objective) this.hud.objective.textContent = objective;
      const prompt = actions[1];
      this.hud.prompt.hidden = !prompt;
      if (prompt && this.hud.prompt.textContent !== prompt) this.hud.prompt.textContent = prompt;
      this.hud.root.style.setProperty('--paintball-quest-color', COLORS[this.state.team] ?? MARK);
    }
  }

  dispose() {
    this.closeRound();
    this.hud.root.remove();
    this.group.removeFromParent();
    for (const { ring, diamond } of this.markers) {
      ring.material.dispose();
      diamond.material.dispose();
    }
    this.markerGeometry.dispose();
    this.teamMarkers.material.dispose();
    this.teamMarkers.dispose();
    this.ringGeometry.dispose();
    this.coverGeometry.dispose();
    this.coverMaterial.dispose();
    for (const mesh of this.crowd.meshes) mesh.material.dispose();
  }
}
