// The AH-64D Apache Longbow (design.md): its hardpoints, the stores they carry and the preset loadouts. The weapons
// (apache-weapons.js, apache-missiles.js, apache-flares.js) read their launch points and specs from here.
//
// Positions are in the helicopter's tilt pivot's frame (controllers.js createHelicopterEntity): +z the nose, +x the
// LEFT side (port, as the H145's navigation lights have it), y up, in metres. Angles are in radians.

const DEG = Math.PI / 180;

// The M230 chain gun in its chin turret (design.md 4.2, 4.4; figures from public sources, to be checked). The turret
// follows the line of sight within its limits; `az` is + to the left, `el` + up, both from the nose.
const GUN = {
  pos: [0, 0.62, 4.4], // the chin turret's barrel (apache-model.js GUN_PIVOT, turned to the aim)
  rounds: 1200, // 30x113 mm
  rate: 625 / 60, // rounds a second
  muzzle: 805, // m/s
  drag: 0.12, // 1/s: the speed a round loses to the air, as a fraction a second
  spread: 0.004, // rad: one standard deviation of where rounds go (the M230 is an area weapon)
  az: [-110 * DEG, 110 * DEG],
  el: [-60 * DEG, 11 * DEG],
  bursts: [10, 20, 50, 100],
  life: 6 // s before a round that hit nothing is gone (it self-destructs)
};

// The Hydra 70 (M151 HE warhead) out of an M261 pod: a short motor burn then ballistic flight (design.md 4.2)
const HYDRA = {
  launch: 45, // m/s off the rail
  burn: 1.05, // s of motor
  thrust: 620, // m/s² while it burns: about 700 m/s at burnout
  drag: 0.05,
  spread: 0.008,
  // the azimuth either side of the nose the fire control will take (the pilot lines up the steering cursor), and the
  // elevation the pylons and the aircraft's attitude can give (wider than the real pylons' +4/-15°: the game's flight
  // model doesn't let the nose be pushed down at will)
  az: 12 * DEG,
  el: [-35 * DEG, 10 * DEG],
  salvos: [1, 2, 4, 8],
  ripple: 0.09, // s between rockets in a salvo
  life: 16
};

// Guided missile specs (design-p2-p3-p4-fusion-zh.md 2.3): 3-phase propulsion, drag + induced turn drag, dynamic-pressure
// G-limit, stall speed, seeker limits, memory coast window, and blast size.
const MISSILES = {
  hellfireK: {
    name: 'HF-K', launch: 35, arm: 0.22, burn: 3.0, thrust: 150,
    drag: 0.00018, turnDrag: 0.0018, maxG: 14, vRef: 240, vStall: 95, life: 32,
    minRange: 280, maxRange: 8000, fov: 35 * DEG, loblAz: 24 * DEG, loalAz: 45 * DEG,
    memory: 1.5, navN: 3.5, prox: 0, blast: 'large', loft: true
  },
  hellfireL: {
    name: 'HF-L', launch: 35, arm: 0.22, burn: 3.0, thrust: 150,
    drag: 0.00018, turnDrag: 0.0018, maxG: 14, vRef: 240, vStall: 95, life: 32,
    minRange: 280, maxRange: 8000, fov: 30 * DEG, activeRange: 2000, activeCone: 25 * DEG,
    loblAz: 24 * DEG, loalAz: 45 * DEG, memory: 1.2, navN: 3.5, prox: 0, blast: 'large', loft: true
  },
  jagm: {
    name: 'JAGM', launch: 35, arm: 0.22, burn: 3.2, thrust: 155,
    drag: 0.00017, turnDrag: 0.0016, maxG: 16, vRef: 240, vStall: 95, life: 34,
    minRange: 280, maxRange: 8000, fov: 35 * DEG, activeRange: 2200, activeCone: 26 * DEG,
    loblAz: 24 * DEG, loalAz: 45 * DEG, memory: 1.5, navN: 3.6, prox: 0, blast: 'large', loft: true
  },
  spike: {
    name: 'SPIKE', launch: 30, arm: 0.25, burn: 55.0, cruiseSpeed: 165, thrust: 120,
    drag: 0.00012, turnDrag: 0.0005, maxG: 6, vRef: 120, vStall: 70, life: 60,
    minRange: 250, maxRange: 9500, fov: 42 * DEG, loalAz: 75 * DEG,
    memory: 1.5, navN: 3.2, prox: 0, blast: 'large'
  },
  stinger: {
    name: 'ATA', launch: 40, arm: 0.18, burn: 2.6, thrust: 270,
    drag: 0.00022, turnDrag: 0.0022, maxG: 20, vRef: 340, vStall: 135, life: 18,
    minRange: 200, maxRange: 6500, seekerCone: 12 * DEG, slaveCone: 36 * DEG,
    gimbal: 40 * DEG, maxTrackRate: 25 * DEG, ifov: 6 * DEG, lockTime: 0.6,
    memory: 0.6, navN: 4.0, prox: 6.0, blast: 'air',
    decoyRatio: 1.35, decoyChargeTime: 0.25
  }
};

// Submode lists cycled with [ and ] (design-p2-p3-p4-fusion-zh.md 3.2, 6)
const HELLFIRE_MODES = [
  { id: 'L-LOFT', variant: 'L', loft: true },
  { id: 'L-DIR', variant: 'L', loft: false },
  { id: 'K-LOFT', variant: 'K', loft: true },
  { id: 'K-DIR', variant: 'K', loft: false }
];
const JAGM_MODES = [
  { id: 'DUAL', mode: 'dual', loft: true },
  { id: 'MMW', mode: 'mmw', loft: true },
  { id: 'SAL', mode: 'sal', loft: true }
];
const SPIKE_MODES = [
  { id: 'CAM', autoCam: true },
  { id: 'AUTO', autoCam: false }
];
const STINGER_MODES = [
  { id: 'SLAVE', slave: true },
  { id: 'BORE', slave: false }
];

// M130 flare dispensers on the tail boom (apache-model.js L148: [±0.27, 2.0, -5.1])
const FLARES = {
  count: 30,
  salvo: 2,
  interval: 0.12,
  holdInterval: 0.45,
  dispensers: [[0.27, 2.0, -5.1], [-0.27, 2.0, -5.1]],
  ejectSide: 12,
  ejectDown: -4,
  ejectBack: -6,
  drag: 0.85,
  burn: 4.2,
  peakIR: 3.2
};

// ASE (RWR/MAW) & police helicopter conditional retaliation / defensive flares (design-p2-p3-p4-fusion-zh.md 2.4, 2.5)
const ASE = {
  rwrLockTime: 2.5,
  retaliateDuration: 30,
  minRange: 250,
  maxRange: 2500,
  fireCooldown: 13,
  policeFlareRange: 900,
  policeFlareCooldown: 12
};

// The Longbow's fire-control radar (design.md 5.1, P2): where its radome sits on top of the mast, the sector the
// ground mode scans, how far it sees and how long a scan takes
const RADOME = [0, 4.45, 0]; // (apache-model.js: the radome on the mast)
const FCR = {
  gtmSector: 90 * DEG, // the ground mode's sector, centred on the nose
  gtmScan: 2.4, // s for one sweep across it
  atmScan: 3.6, // s for the air mode's turn all the way round
  reach: 8000, // m
  stillReach: 3000, // m: stationary vehicles (parked cars) are only picked out this near
  moving: 1.2, // m/s: faster than this a ground target is "moving"
  candidates: 96, // the most targets weighed in one scan, nearest first (32 on the low tiers)
  shown: 16, // the priority list's length
  drop: 2 // scans a track lasts without being seen again
};

// What each store is: the weapon it holds, how many, and (for P3 on) what each missile is
const STORES = {
  M230: { weapon: 'gun', count: GUN.rounds, name: 'M230 30 mm' },
  M261: { weapon: 'hydra', count: 19, name: 'M261 19-tube Hydra 70 pod' },
  M299: { weapon: 'hellfire', count: 4, sub: { L: 2, K: 2 }, name: 'M299 Hellfire launcher' },
  M299J: { weapon: 'jagm', count: 4, name: 'M299 with AGM-179 JAGM' },
  SPIKE: { weapon: 'spike', count: 4, name: 'Spike NLOS launcher' },
  ATAS: { weapon: 'stinger', count: 2, name: 'ATAS twin Stinger launcher' }
};

// Two pylons on each stub wing (inboard and outboard) and a rail at each wingtip (design.md 4.1). `side` +1 is the
// left wing. `pos`: the middle of the store hung there, under the Apache's pylons (apache-model.js, P5)
const HARDPOINTS = [
  { id: 'L_IN', side: 1, pos: [1.3, 1.05, 0.55], stores: ['M261', 'M299', 'M299J'] },
  { id: 'L_OUT', side: 1, pos: [2.0, 1.05, 0.55], stores: ['M261', 'M299', 'M299J', 'SPIKE'] },
  { id: 'L_TIP', side: 1, pos: [2.74, 1.6, 0.6], stores: ['ATAS'] },
  { id: 'R_IN', side: -1, pos: [-1.3, 1.05, 0.55], stores: ['M261', 'M299', 'M299J'] },
  { id: 'R_OUT', side: -1, pos: [-2.0, 1.05, 0.55], stores: ['M261', 'M299', 'M299J', 'SPIKE'] },
  { id: 'R_TIP', side: -1, pos: [-2.74, 1.6, 0.6], stores: ['ATAS'] }
];

// The preset loadouts (design.md 4.3): the store on each hardpoint
const LOADOUTS = {
  heavy: { name: 'Heavy anti-armour', L_IN: 'M299', R_IN: 'M299', L_OUT: 'M299', R_OUT: 'M299', L_TIP: 'ATAS', R_TIP: 'ATAS' },
  escort: { name: 'Escort', L_IN: 'M261', R_IN: 'M261', L_OUT: 'M299', R_OUT: 'M299', L_TIP: 'ATAS', R_TIP: 'ATAS' },
  jagm: { name: 'JAGM', L_IN: 'M261', R_IN: 'M261', L_OUT: 'M299J', R_OUT: 'M299J', L_TIP: 'ATAS', R_TIP: 'ATAS' },
  standoff: { name: 'Stand-off', L_IN: 'M299', R_IN: 'M299', L_OUT: 'SPIKE', R_OUT: 'SPIKE', L_TIP: 'ATAS', R_TIP: 'ATAS' }
};
const DEFAULT_LOADOUT = 'escort';

// The order Tab steps through the weapons (design.md 7), all built through P3+P4
const WEAPON_ORDER = ['gun', 'hydra', 'hellfire', 'jagm', 'spike', 'stinger'];
const WEAPON_READY = new Set(['gun', 'hydra', 'hellfire', 'jagm', 'spike', 'stinger']);
const WEAPON_NAMES = { gun: 'GUN', hydra: 'RKT', hellfire: 'MSL', jagm: 'JAGM', spike: 'SPIKE', stinger: 'ATA' };

// A loadout's stations, each with its store, rounds left and full count: { id, side, pos, store, weapon, left, full, sub }
function armLoadout(name = DEFAULT_LOADOUT) {
  const L = LOADOUTS[name] || LOADOUTS[DEFAULT_LOADOUT];
  const stations = [{ id: 'GUN', side: 0, pos: GUN.pos, store: 'M230', weapon: 'gun', left: GUN.rounds, full: GUN.rounds }];
  for (const hp of HARDPOINTS) {
    const store = L[hp.id];
    if (!store || !hp.stores.includes(store)) continue;
    const spec = STORES[store];
    const n = spec.count;
    stations.push({
      id: hp.id, side: hp.side, pos: hp.pos, store, weapon: spec.weapon, left: n, full: n,
      sub: spec.sub ? { ...spec.sub } : null
    });
  }
  return { name: L.name, key: LOADOUTS[name] ? name : DEFAULT_LOADOUT, stations };
}

export {
  GUN, HYDRA, MISSILES, FLARES, ASE,
  HELLFIRE_MODES, JAGM_MODES, SPIKE_MODES, STINGER_MODES,
  RADOME, FCR, STORES, HARDPOINTS, LOADOUTS, DEFAULT_LOADOUT,
  WEAPON_ORDER, WEAPON_READY, WEAPON_NAMES, armLoadout
};
