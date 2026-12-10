const PLAYER_HP = 100;
const BLOCK_DAMAGE = 12;
const ESCAPE_TIME = 30;
const MAX_OPPONENTS = 2;
const REGEN_IN_FIGHT = 2;
const REGEN_OUTSIDE = 10;
const NPC_KNOCKOUT = 5;
const PLAYER_KNOCKOUT = 2.3;

const moves = {
  punch: { damage: 16, reach: 1.65, windup: 0.13, duration: 0.43 },
  kick: { damage: 22, reach: 2.05, windup: 0.24, duration: 0.68 }
};
const ratings = ['MISSED!', 'WEAK', 'SOLID', 'HEAVY', 'BOOOOM'];
const personalities = [
  { hp: 60, power: 0.64, skill: 0.12, chase: 0, speed: 3.2 },
  { hp: 75, power: 0.76, skill: 0.24, chase: 12, speed: 3.7 },
  { hp: 90, power: 0.86, skill: 0.43, chase: 6, speed: 4.2 },
  { hp: 105, power: 1.04, skill: 0.65, chase: 18, speed: 4.6 },
  { hp: 120, power: 1.22, skill: 0.85, chase: 28, speed: 5.2 }
];

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const forward = (heading, x, z) => Math.sin(heading) * x + Math.cos(heading) * z;
const angleTo = (x, z) => Math.atan2(x, z);

function attackPose(attack, blocking) {
  if (!attack) return blocking ? { block: true } : null;
  const { kind, time } = attack;
  const { windup, duration } = moves[kind];
  const phase = time < windup ? time / windup : 1 - (time - windup) / (duration - windup);
  return { kind, amount: Math.max(0.12, Math.sin(clamp(phase, 0, 1) * Math.PI / 2)) };
}

function contact(a, b, move) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const distance = Math.max(0.001, Math.hypot(dx, dz));
  const alignment = distance < 0.12 ? 1 : forward(a.heading, dx, dz) / distance;
  if (distance > move.reach || alignment < 0.48 || Math.abs(a.y - b.y) > 1.25) return null;
  const x = distance < 0.12 ? Math.sin(a.heading) : dx / distance;
  const z = distance < 0.12 ? Math.cos(a.heading) : dz / distance;
  const approach = Math.max(0, (a.vx || 0) * x + (a.vz || 0) * z);
  const momentum = clamp((approach - 2.4) / 5.6, 0, 1) * 0.64 + (a.jumping ? 0.46 : 0);
  const clean = clamp((alignment - 0.48) / 0.52, 0, 1) * 0.66
    + clamp((move.reach - distance) / 0.8, 0, 1) * 0.34;
  const power = 0.4 + clean * 0.6 + momentum;
  const guarded = b.blocking && forward(b.heading, -x, -z) > 0.45;
  const raw = move.damage * power * (a.power ?? 1);
  return { x, z, damage: Math.max(0, raw - (guarded ? BLOCK_DAMAGE : 0)),
    push: (0.6 + power * 1.8) * (guarded ? 0.43 : 1),
    rating: guarded ? 1 : power >= 1.6 ? 4 : power >= 1.18 ? 3 : power >= 0.78 ? 2 : 1 };
}

export function createCombat({ player, canFight, canBeHit, traffic, onHit, onRating, onPlayerDown, onRespawn, onHud, random = Math.random }) {
  const opponents = new Set();
  const down = new Set();
  const returning = new Set();
  const pending = new Set();
  const person = player();
  let time = 0, lastExchange = 0, hp = PLAYER_HP, knockoutUntil = 0;
  let attack = null, blocking = false;

  const stateFor = (npc) => {
    if (!npc.fighter) {
      const seed = Math.sin(npc.rig.seed * 41.719 + 9.24) * 43758.54;
      const type = personalities[Math.floor((seed - Math.floor(seed)) * personalities.length)];
      npc.fighter = { type, hp: type.hp, last: time };
    }
    const fighter = npc.fighter;
    fighter.hp = Math.min(fighter.type.hp, fighter.hp + Math.max(0, time - fighter.last) * REGEN_OUTSIDE);
    return fighter;
  };

  function engage(npc) {
    if (opponents.has(npc)) return true;
    if (opponents.size + pending.size >= MAX_OPPONENTS || down.has(npc) || npc.ragdoll) return false;
    stateFor(npc);
    npc.combat = { heading: npc.rig.yaw, y: traffic.combatGround(npc, npc.x, npc.z), attack: null,
      blockUntil: 0, next: time + 0.45 + random() * 0.55, farSince: null, vx: 0, vz: 0, pushX: 0, pushZ: 0 };
    if (!returning.delete(npc)) traffic.beginCombatPed(npc);
    if (!opponents.size) lastExchange = time;
    opponents.add(npc);
    return true;
  }

  function release(npc) {
    npc.fighter.last = time;
    npc.rig.combatPose = null;
    if (npc.combatVehicle) {
      npc.combat.attack = null;
      npc.combat.returnUntil = time + 18;
      returning.add(npc);
    } else traffic.endCombatPed(npc);
  }

  function cancelFight() {
    for (const npc of opponents) release(npc);
    opponents.clear();
    for (const vehicle of pending) traffic.releaseCombatVehicle(vehicle);
    pending.clear();
  }

  function playerPosition() {
    const { x, y, z } = person.position;
    return { x, y, z, heading: person.heading, jumping: person.jumping,
      vx: Math.sin(person.heading) * person.speed, vz: Math.cos(person.heading) * person.speed,
      blocking: blocking && !attack };
  }

  function findPed(a, reach, strike) {
    let nearest = null, best = reach + (strike ? 0.35 : 1);
    for (const npc of traffic.combatPeds()) {
      if (!npc.placed || npc.ragdoll || down.has(npc) || (!strike && opponents.has(npc))
        || (!opponents.has(npc) && opponents.size + pending.size >= MAX_OPPONENTS)) continue;
      const dx = npc.x - a.x, dz = npc.z - a.z;
      const distance = Math.hypot(dx, dz);
      if (distance > reach) continue;
      const facing = distance < 0.12 ? 1 : forward(a.heading, dx, dz) / distance;
      if (facing < (strike ? 0.48 : -0.1)) continue;
      const score = distance + (1 - facing) * (strike ? 0.35 : 0.8);
      if (score >= best) continue;
      const y = npc.combat?.y ?? traffic.combatGround(npc, npc.x, npc.z);
      if (Math.abs(y - a.y) > 1.25 || !traffic.combatLine(a.x, a.z, npc.x, npc.z, y)) continue;
      nearest = { npc, y, distance };
      best = score;
    }
    return nearest;
  }

  function instigate() {
    if (knockoutUntil || !canFight() || opponents.size + pending.size >= MAX_OPPONENTS) return;
    const a = playerPosition();
    const vehicle = traffic.nearCombatVehicle(a);
    const ped = findPed(a, 3.1, false);
    if (ped && (!vehicle || ped.distance <= vehicle.distance + 0.35)) engage(ped.npc);
    else if (vehicle && traffic.challengeCombatVehicle(vehicle.vehicle)) {
      if (!opponents.size && !pending.size) lastExchange = time;
      pending.add(vehicle.vehicle);
    }
  }

  function throwAttack(kind) {
    if (knockoutUntil || !canFight() || attack || blocking) return;
    if (opponents.size || pending.size) lastExchange = time;
    attack = { kind, time: 0, landed: false };
  }

  function hitPed(a, move) {
    const found = findPed(a, move.reach, true);
    if (!found) { onRating(ratings[0], 0); return; }
    const { npc, y } = found;
    const pose = npc.combat;
    const hit = contact(a, { x: npc.x, y, z: npc.z, heading: pose?.heading ?? npc.rig.yaw,
      blocking: pose?.blockUntil > time }, move);
    if (!hit || !engage(npc)) { onRating(ratings[0], 0); return; }
    const state = npc.combat;
    lastExchange = time;
    npc.fighter.hp = Math.max(0, npc.fighter.hp - hit.damage);
    npc.rig.combatPose = null;
    state.attack = null;
    state.pushX = hit.x * hit.push * 1.6;
    state.pushZ = hit.z * hit.push * 1.6;
    state.next = Math.max(state.next, time + 0.24 + hit.push * 0.1);
    state.blockUntil = 0;
    onRating(ratings[hit.rating], hit.rating);
    onHit?.(npc.x, y, npc.z, hit.damage);
    if (npc.fighter.hp > 0) return;
    opponents.delete(npc);
    down.add(npc);
    state.downUntil = time + NPC_KNOCKOUT;
    state.getUp = null;
    traffic.knockOutCombatPed(npc, state.pushX, hit.push * 0.42, state.pushZ);
  }

  function moveNpc(npc, dx, dz, dt, steer = true) {
    const s = npc.combat;
    const oldX = npc.x, oldZ = npc.z;
    const x = oldX + dx, z = oldZ + dz;
    if (traffic.combatStep(npc, x, z)) { npc.x = x; npc.z = z; }
    else if (steer && traffic.combatStep(npc, x, npc.z)) npc.x = x;
    else if (steer && traffic.combatStep(npc, npc.x, z)) npc.z = z;
    s.vx = dt > 0 ? (npc.x - oldX) / dt : 0;
    s.vz = dt > 0 ? (npc.z - oldZ) / dt : 0;
  }

  function npcStrike(npc, a, move) {
    const s = npc.combat;
    if (!canBeHit() || !traffic.combatLine(npc.x, npc.z, a.x, a.z, s.y)) return;
    const hit = contact({ x: npc.x, y: s.y, z: npc.z, heading: s.heading,
      vx: s.vx, vz: s.vz, power: npc.fighter.type.power }, a, move);
    if (!hit) return;
    lastExchange = time;
    hp = Math.max(0, hp - hit.damage);
    person.combatPushX = hit.x * hit.push * 1.6;
    person.combatPushZ = hit.z * hit.push * 1.6;
    onHit?.(a.x, a.y, a.z, hit.damage);
    if (hp > 0) return;
    attack = null;
    blocking = false;
    knockoutUntil = time + PLAYER_KNOCKOUT;
    cancelFight();
    onPlayerDown(person.combatPushX, 1.1, person.combatPushZ);
  }

  function stepOpponent(npc, a, dt) {
    const s = npc.combat, { type } = npc.fighter;
    const dx = a.x - npc.x, dz = a.z - npc.z;
    const distance = Math.max(0.001, Math.hypot(dx, dz));
    const away = distance > 6 || !canBeHit();
    if (away) s.farSince ??= time;
    else s.farSince = null;
    const scared = !type.chase || (type.skill < 0.3 && npc.fighter.hp < type.hp * 0.28);
    const pursuing = !away || (type.chase && time - s.farSince < type.chase && distance < 42);
    s.vx = s.vz = 0;
    if (Math.hypot(s.pushX, s.pushZ) > 0.08) {
      moveNpc(npc, s.pushX * dt, s.pushZ * dt, dt);
      const drag = Math.exp(-dt * 6);
      s.pushX *= drag;
      s.pushZ *= drag;
    } else if (!s.attack && (scared || (pursuing && distance > 1.43))) {
      const step = Math.min((scared ? type.speed * 1.12 : type.speed) * dt, scared ? Infinity : distance - 1.37);
      if (!scared || distance < 22) moveNpc(npc, dx / distance * step * (scared ? -1 : 1), dz / distance * step * (scared ? -1 : 1), dt);
    }
    s.y = traffic.combatGround(npc, npc.x, npc.z);
    s.heading = angleTo(dx, dz) + (scared ? Math.PI : 0);
    if (!scared && !s.attack && distance <= 2.02 && canBeHit() && time >= s.next && time >= s.blockUntil) {
      if (random() < type.skill * 0.4) {
        s.blockUntil = time + 0.34 + type.skill * 0.28;
        s.next = s.blockUntil + 0.12;
      } else {
        s.attack = { kind: distance > 1.58 || random() < type.skill * 0.45 ? 'kick' : 'punch', time: 0, landed: false };
        s.next = time + 1.55 - type.skill * 0.72 + random() * 0.4;
      }
    }
    if (s.attack) {
      const current = s.attack, move = moves[current.kind];
      current.time += dt;
      if (!current.landed && current.time >= move.windup) {
        current.landed = true;
        npcStrike(npc, a, move);
        if (knockoutUntil) return;
      }
      if (current.time >= move.duration) s.attack = null;
    }
    npc.rig.combatPose = attackPose(s.attack, time < s.blockUntil);
  }

  function stepRetired(dt) {
    for (const npc of down) {
      const s = npc.combat;
      if (time < s.downUntil) continue;
      if (s.getUp == null) s.getUp = 0;
      else s.getUp += dt;
      if (s.getUp < 0.75) continue;
      down.delete(npc);
      npc.fighter.hp = npc.fighter.type.hp;
      release(npc);
    }
    for (const npc of returning) {
      const door = traffic.combatVehicleDoor(npc.combatVehicle);
      const distance = door && Math.hypot(door.x - npc.x, door.z - npc.z);
      if (!door || distance < 0.45 || time >= npc.combat.returnUntil) {
        returning.delete(npc);
        traffic.releaseCombatVehicle(npc.combatVehicle);
        continue;
      }
      const dx = door.x - npc.x, dz = door.z - npc.z;
      const step = Math.min(distance, dt * 2.8);
      moveNpc(npc, dx / distance * step, dz / distance * step, dt);
      npc.combat.heading = angleTo(dx, dz);
      npc.combat.y = traffic.combatGround(npc, npc.x, npc.z);
    }
  }

  function update(dt) {
    time += dt;
    stepRetired(dt);
    if (knockoutUntil && time >= knockoutUntil) {
      knockoutUntil = 0;
      hp = PLAYER_HP;
      person.combatPushX = person.combatPushZ = 0;
      onRespawn();
    }
    if (!knockoutUntil) {
      for (const vehicle of pending) {
        const npc = traffic.combatVehicleOccupant(vehicle);
        if (npc === undefined) continue;
        pending.delete(vehicle);
        if (!npc || !engage(npc)) traffic.releaseCombatVehicle(vehicle);
      }
      if (opponents.size + pending.size && time - lastExchange >= ESCAPE_TIME) cancelFight();
      hp = Math.min(PLAYER_HP, hp + dt * (opponents.size ? REGEN_IN_FIGHT : REGEN_OUTSIDE));
      if (!canFight()) { blocking = false; attack = null; }
      const a = playerPosition();
      if (attack) {
        const move = moves[attack.kind];
        attack.time += dt;
        if (!attack.landed && attack.time >= move.windup) {
          attack.landed = true;
          hitPed(a, move);
        }
        if (attack.time >= move.duration) attack = null;
      }
      for (const npc of opponents) {
        npc.fighter.hp = Math.min(npc.fighter.type.hp, npc.fighter.hp + dt * REGEN_IN_FIGHT);
        stepOpponent(npc, a, dt);
        if (knockoutUntil) break;
      }
    }
    person.rig.combatPose = attackPose(attack, blocking);
    person.combatBlocking = blocking && !attack;
    onHud({ hp, max: PLAYER_HP, opponents, pending: pending.size, knockout: !!knockoutUntil });
  }

  function reset() {
    cancelFight();
    for (const npc of down) {
      npc.fighter.hp = npc.fighter.type.hp;
      release(npc);
    }
    down.clear();
    for (const npc of returning) traffic.releaseCombatVehicle(npc.combatVehicle);
    returning.clear();
    hp = PLAYER_HP;
    knockoutUntil = 0;
    attack = null;
    blocking = false;
    person.rig.combatPose = null;
    person.combatBlocking = false;
    person.combatPushX = person.combatPushZ = 0;
  }

  return { update, reset, instigate, throwAttack,
    block(on) { blocking = on && !knockoutUntil && canFight(); },
    get knockedOut() { return !!knockoutUntil; } };
}
