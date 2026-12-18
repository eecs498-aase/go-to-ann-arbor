// js/witch.js — three sisters who read tarot (SITES below). The youngest, the Witch of the Diag: a candlelit table by
// the block M, purple velvet, two decks, a jar of something, her black cat, and the Diag's cats on the grass round it.
// The middle one, the Witch of Kerrytown, the mayhem child, at the Farmers Market: green velvet, an orange cat, opinions
// about both her sisters, and she shuffles hard (one card in two comes reversed). And the eldest, the real deal, out at
// the Georgetown Country Club by the first tee, with three cats: Maui and Ada, Siamese (Ada after Ada Lovelace), and
// Nova, black. Sirens don't stop her and the block M's curse doesn't reach her table. All three read from the same
// decks into the same grimoire. Draw a cat's card (the Queen of Wands, The Moon, The High Priestess, or anything from
// the Cat Oracle) and the Diag's cats follow you, on every errand after, more with each cat card (the mob). And anywhere in town, K (or the top bar's cards button)
// pulls a reading from your own pocket deck. Before each reading you choose the spread (one card, three, the
// Five-Card Cross, the Horseshoe, the Celtic Cross) and, if you like, a guidance deck for one more card of advice
// (the Kitchen Witch, the Cat Oracle, the Moon Oracle, the Lotería); the choice is kept for next time. On foot within reach, F has your cards read: Past, Present and Future from the 78-card Rider–Waite–
// Smith deck (one in three reversed), and one card from her own Tree Town Oracle, which sends you across town. Get
// there and the reading comes true: every card goes into your grimoire (G). T and B peek at the top and the bottom of
// what's left of the deck.
//
// Easter eggs: step on the Diag's M and she says you'll fail your first blue book (draw with it fresh on your shoes and
// every card comes reversed); at full moon a ten-card Celtic Cross, at new moon an empty table ("gone gathering");
// The Tower rings Burton's bells; three wanted stars and she won't read; every Major collected and she draws XXII,
// The Wolverine; The Fairy Door's errand puts a tiny door on Main Street; Death drawn at midnight reads true and the
// candles gutter. And her abuela's Lotería cards get mixed in with the tarot: now and then one slips out, ¡Lotería!,
// and on Día de Muertos her table wears marigolds, pan de muerto and papel picado.
//
// For trying the eggs, the page's address takes ?witch= with any of full, new, midnight, muertos, loteria, wolverine.

import * as THREE from 'three/webgpu';
import { log, save, load } from '../lamp-game.js';
import { groundHeight } from './terrain.js';
import { LIFT } from './ground-lifts.js';
import { TELEPORT_LOCATIONS, LANDMARKS, isTypingInField } from './city-config.js';
import { moonAge } from './moon.js';
import { gameTime } from './game-clock.js';
import { BELL_TOWER } from './burton-bells.js';
import { TAROT, WOLVERINE, ORACLE, FAE, LOTERIA, CELTIC, MAJOR_STOPS, TAROT_BY_ID, ORACLE_BY_ID, LOTERIA_BY_ID, SPREADS, SPREAD_BY_ID, GUIDANCE_DECKS, GUIDANCE_BY_ID, dayNumber } from './tarot-deck.js';
import { drawTarot, drawOracle, drawLoteria, drawGuidance, cardBack, cardBackURL } from './card-art.js';

// her table, a few steps east of the block M, and the M itself (diag-m.js)
const TABLE = { x: 846.5, z: 296 };
const DIAG_M = { x: 839.5, z: 300.5, r: 1.5 };
const REACH = 4, ARRIVE = 30, LEAVE = 7;
// the tiny door on The Fairy Door's errand: on Main Street's west sidewalk, between William and Liberty
const FAIRY_DOOR = { x: -33.8, z: 118, yaw: Math.PI / 2 };
// (Main's centreline is near x -22.5 there and it's 16.5 m wide: the door stands a metre short of the shop fronts)

// places the oracle sends you that aren't Teleport's, and how near counts as there for the big ones
const EXTRA_PLACES = {
  rock: { x: 1638, z: 783, r: 25, name: 'The Rock' },
  hatcher: { x: 838, z: 372, r: 22, name: 'The Graduate Library' },
  theater: { x: 525, z: 22, r: 30, name: 'Michigan Theater' },
  mainst: { x: -19.2, z: 112, r: 35, name: 'Main Street' }
};
const RADIUS = { stadium: 170, airport: 150, arb: 150, yost: 60, crisler: 70, cascades: 60, gallup: 60, umma: 45, union: 45,
  library: 40, burton: 40, hill: 50, market: 50, kerrytown: 50, amtrak: 40, graffiti: 30, nickels: 30, gandy: 35, league: 40,
  rackham: 40, towerplaza: 30, skatepark: 45, bandshell: 40, westparkdiamond: 45, briarwood: 150, pioneer: 110, huron: 90,
  skyline: 120, arborhills: 80, buhr: 110, countyfarm: 130, leslie: 160, vets: 110 };

function placeAt(key) {
  if (EXTRA_PLACES[key]) return EXTRA_PLACES[key];
  if (key === 'oldtree') {
    const champs = LANDMARKS.filter((l) => l.id.startsWith('champion-'));
    const t = champs.find((l) => /oak/i.test(l.name)) || champs[0];
    if (t) return { x: t.x, z: t.z, r: 30, name: t.short || t.name };
    key = 'arb';
  }
  const lm = LANDMARKS.find((l) => l.id === key), tp = TELEPORT_LOCATIONS[key];
  const at = lm || tp || TABLE;
  return { x: at.x, z: at.z, r: RADIUS[key] ?? 40, name: lm?.short || lm?.name || key, view: tp ? { x: tp.x, z: tp.z } : null };
}
const distTo = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
function placeDistance(p, place) {
  const d = Math.max(0, distTo(p, place) - place.r * 0.5);
  return place.view ? Math.min(d, distTo(p, place.view)) : d;
}
function arrivedAt(p, place) { return distTo(p, place) < place.r || (place.view && distTo(p, place.view) < ARRIVE); }
const fmtDistance = (m) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.max(10, Math.round(m / 10) * 10)} m`);

// what she says: the youngest, on the Diag
const SHUFFLES = [
  'The cards are warm tonight… sit, sit.',
  'Ay, corazón. Let me shuffle. Don’t touch the cat. Any of the cats.',
  'Cut the deck with your left hand. The other left.',
  'The candles lean toward you. Good sign. Probably.',
  'My big sisters think I’m the baby. Every cat on the Diag disagrees.',
  'Shh. Let the cards breathe. Concha, off the deck.',
  'Three for you, one for the town. Ándale.'
];
// the middle sister's, at the Farmers Market: the mayhem child
const KERRYTOWN_SHUFFLES = [
  'Middle child. I shuffle hard. Half of these come out upside down. Sit.',
  'The little one reads on the Diag; the big one reads you before you sit down. Me? I read the chaos.',
  'Rosemary for remembering. Now let’s see what you forgot.',
  'Don’t tell my sisters you came to me first. Either of them.',
  'The market’s closing, but the cards never do. Let’s make a mess.'
];

// the eldest's, at the Georgetown Country Club, with her cats: the real deal
const GEORGETOWN_SHUFFLES = [
  'Maui, off the cards. Ada, you too. Nova… fine, you can stay.',
  'Ada’s named for Ada Lovelace. She counts the cards. I swear she does.',
  'Nova likes you. Nova doesn’t like anyone.',
  'I knew you were coming before you parked. Sit.',
  'I taught both my sisters. The little one still calls me about the Hanged Man.',
  'My sisters read the cards. I read you. The cards just agree with me.'
];
// your own deck, pulled anywhere (pullCards)
const POCKET_SHUFFLES = [
  'You shuffle the deck the witches gave you. It hums, a little.',
  'The cards are warm from your pocket.',
  'You cut the deck. Somewhere in town, three cats look up.'
];

// the cats: `fur`, Siamese `points` (mask, ears, paws, tail), eyes, where each sits by (or on) the table, and how big
const BLACK_CAT = { name: null, fur: 0x0b0a0e, eyes: [0.5, 2.2, 0.4], at: [0.78, 0, 0.25], yaw: -0.4 };
// the mob: the cats who follow you once you've drawn a cat's card, the Diag's own five first (they leave the grass by
// her table to come with you), then the rest of the town's. `points` here is any cat's darker (or lighter) mask and paws
const MOB_CATS = [
  { name: 'Concha', fur: 0xf1e4cf, points: 0xc77a3a, eyes: [1.6, 1.4, 0.3] }, // cream, ginger at the points
  { name: 'Humo', fur: 0x6d6f75, eyes: [1.8, 1.5, 0.3] }, // smoke grey
  { name: 'Tamal', fur: 0xc8742a, eyes: [0.5, 2.0, 0.4] }, // orange
  { name: 'Señor Bigotes', fur: 0x101014, points: 0xf2f2ee, eyes: [0.5, 2.0, 0.6] }, // a tuxedo: white mask and paws
  { name: 'Canela', fur: 0x8a4f2a, eyes: [1.9, 1.3, 0.2] }, // cinnamon
  { name: 'Churro', fur: 0xd99a4e, eyes: [0.6, 2.1, 0.4] },
  { name: 'Luna', fur: 0xf4f4f0, eyes: [0.4, 1.2, 2.6] },
  { name: 'Pepita', fur: 0xf4efe6, points: 0x2a2220, eyes: [1.8, 1.4, 0.3] },
  { name: 'Mole', fur: 0x3a2618, eyes: [1.9, 1.6, 0.3] },
  { name: 'Chispa', fur: 0x8d8a83, points: 0x4a4844, eyes: [0.5, 2.1, 0.4] },
  { name: 'Elote', fur: 0xe8cf86, eyes: [0.5, 1.9, 0.5] },
  { name: 'Brujita', fur: 0x0b0a0e, eyes: [0.4, 2.4, 0.5] },
  { name: 'Nube', fur: 0xdedde0, points: 0x6a6c74, eyes: [0.4, 1.2, 2.6] }
];
const MOB_MAX = MOB_CATS.length;
// the Diag's five, on the grass round her table until they go with you (`mob`: their place in MOB_CATS)
const DIAG_COLONY = [
  [-1.6, 1.3, 0.8], [1.9, 1.6, -0.9], [-2.4, -0.9, 2.2], [2.6, -0.4, -1.8], [-0.9, 2.6, 0.3]
].map(([x, z, yaw], i) => ({ ...MOB_CATS[i], at: [x, 0, z], yaw, mob: i, scale: 0.95 }));
// the cards that call the cats: the tarot's own (the Queen of Wands has a black cat at her feet in Pamela Colman
// Smith's 1909 drawing) and every card of the Cat Oracle (tarot-deck.js)
const CAT_CARDS = {
  'Wands-13': 'The Queen of Wands, and her black cat',
  M18: 'The Moon, who calls the cats out',
  M2: 'The High Priestess, who never walks alone'
};
const catCard = (id) => (id && (CAT_CARDS[id] || (id.startsWith('C-') && GUIDANCE_BY_ID.get(id)?.name))) || null;
const GEORGETOWN_CATS = [
  { name: 'Maui', sex: 'boy', breed: 'Siamese', fur: 0xe9dcc3, points: 0x3a2a1f, eyes: [0.45, 1.1, 2.6], at: [0.8, 0, 0.22], yaw: -0.45 },
  { name: 'Ada', sex: 'girl', breed: 'Siamese', after: 'Ada Lovelace', fur: 0xeee3cd, points: 0x40302a, eyes: [0.45, 1.1, 2.6], at: [-0.82, 0, 0.2], yaw: 0.5, scale: 0.92 },
  { name: 'Nova', sex: 'girl', breed: 'black cat', fur: 0x0b0a0e, eyes: [2.0, 1.6, 0.3], at: [0.4, 0.765, 0.32], yaw: -0.2, scale: 0.7 }
];

// Where the witches read, each table's look, what she says as she shuffles, and the oracle cards she won't lay (an
// errand to where you already stand). `table`: the table's middle; `facing`: the point she faces across it, the way
// Teleport brings you there (the Diag's south walk; the Farmers Market's arrival on Detroit St).
const SITES = [
  // `sister`: the youngest, the middle one, the eldest; `reversals`: how often a card comes upside down at her table
  { id: 'diag', name: 'The Witch of the Diag', sister: 'youngest', where: 'on the Diag', table: TABLE, facing: { x: 846, z: 284 },
    cloth: 0x3b0f57, clothTop: 0x4a1670, shawl: 0x6b1f5f, cats: [BLACK_CAT, ...DIAG_COLONY], shuffles: SHUFFLES, skip: [], reversals: 1 / 3 },
  { id: 'kerrytown', name: 'The Witch of Kerrytown', sister: 'middle', where: 'at Kerrytown', table: { x: 196.8, z: -496 }, facing: { x: 206, z: -500 },
    cloth: 0x123d2a, clothTop: 0x1c5a3c, shawl: 0x8a2c1a, cats: [{ ...BLACK_CAT, fur: 0xc8742a, eyes: [2.0, 1.6, 0.3] }], shuffles: KERRYTOWN_SHUFFLES, skip: ['kerrytown', 'market'], reversals: 1 / 2 },
  // seven metres off the Georgetown Country Club's first tee (golf-courses.js), facing where Teleport → its tee lands
  // the eldest: sirens don't stop her (`eldest`), and the block M's curse stops at her table
  { id: 'georgetown', name: 'The Witch of Georgetown', sister: 'eldest', eldest: true, where: 'at the Georgetown Country Club', table: { x: 1879.0, z: 3968.9 }, facing: { x: 1873.1, z: 3963.4 },
    cloth: 0x14204a, clothTop: 0x1d2d66, shawl: 0x2f8f83, cats: GEORGETOWN_CATS, shuffles: GEORGETOWN_SHUFFLES, skip: [], reversals: 1 / 3,
    greet: 'The eldest sister looks up before you’ve said a word. Maui and Ada, her two Siamese (Ada’s named for Ada Lovelace), and Nova, her black cat, look up too.' }
];
// a reading from your own deck, anywhere: no table, no witch
const POCKET = { id: 'pocket', name: 'Your pocket deck', where: 'from your pocket', shuffles: POCKET_SHUFFLES, skip: [], reversals: 1 / 3 };
const SITE_BY_ID = new Map([...SITES, POCKET].map((s) => [s.id, s]));
// Teleport → each witch: on foot in front of her table, facing her (index.html's buttons)
for (const site of SITES) {
  const dx = site.facing.x - site.table.x, dz = site.facing.z - site.table.z, d = Math.hypot(dx, dz) || 1;
  const x = site.table.x + (dx / d) * 2.6, z = site.table.z + (dz / d) * 2.6;
  TELEPORT_LOCATIONS[`witch-${site.id}`] = { x, z, heading: Math.atan2(site.table.x - x, site.table.z - z), lookUp: 0.5, foot: true };
}

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const shuffled = (list) => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// 'A', 'A and B', 'A, B and C'
const listNames = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

function urlEggs() {
  try { return new Set((new URLSearchParams(location.search).get('witch') || '').split(',').filter(Boolean)); } catch { return new Set(); }
}
// Día de Muertos, by Ann Arbor's calendar: 31 Oct to 2 Nov
function isMuertos(eggs) {
  if (eggs.has('muertos')) return true;
  const d = new Date(), m = d.getMonth() + 1, day = d.getDate();
  return (m === 10 && day === 31) || (m === 11 && day <= 2);
}

// one cat, sat up: `c.fur`, Siamese `c.points` (mask, ears, paws, tail) if any, glowing eyes, where and how big.
// Returns the cat (named for her) and her tail, for animate() to swish
function buildCat(c) {
  const mat = (color) => new THREE.MeshStandardNodeMaterial({ color, roughness: 0.85 });
  const add = (parent, geo, m, x = 0, y = 0, z = 0) => { const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); parent.add(mesh); return mesh; };
  const cat = new THREE.Group();
  cat.name = c.name || 'cat';
  cat.userData.cat = c;
  if (c.at) cat.position.set(...c.at);
  cat.rotation.y = c.yaw || 0;
  cat.scale.setScalar(c.scale || 1);
  const fur = mat(c.fur);
  const pts = c.points != null ? mat(c.points) : fur;
  add(cat, new THREE.SphereGeometry(0.1, 16, 12), fur, 0, 0.12, 0).scale.set(0.95, 1.25, 1.1);
  add(cat, new THREE.SphereGeometry(0.068, 16, 12), fur, 0, 0.29, 0.04);
  if (c.points != null) {
    add(cat, new THREE.SphereGeometry(0.046, 14, 10), pts, 0, 0.278, 0.075).scale.set(1, 0.85, 0.6); // the mask
    for (const side of [-1, 1]) add(cat, new THREE.SphereGeometry(0.022, 10, 8), pts, side * 0.04, 0.015, 0.08); // paws
  }
  const eyes = new THREE.MeshBasicNodeMaterial({ color: new THREE.Color(...c.eyes) });
  for (const side of [-1, 1]) {
    const ear = add(cat, new THREE.ConeGeometry(0.025, 0.06, 8), pts, side * 0.04, 0.36, 0.035);
    ear.rotation.z = -side * 0.25;
    add(cat, new THREE.SphereGeometry(0.011, 8, 6), eyes, side * 0.025, 0.3, 0.1);
  }
  const curve = new THREE.CatmullRomCurve3([[0, 0.04, -0.08], [0.02, 0.03, -0.2], [0.08, 0.12, -0.24], [0.1, 0.24, -0.2], [0.06, 0.3, -0.14]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const tail = add(cat, new THREE.TubeGeometry(curve, 16, 0.016, 6, false), pts);
  return { cat, tail };
}

class Witch {
  // `cm` the controller manager; `notice(text, secs)`; `audio` the audio system, or a function giving it (for her sounds
  // and the bells);
  // `wantedStars()`; `blocked()` true while the full map is open
  // `vibe()` the player's vibe (vibe.js), for her music suggestion
  constructor({ scene, cm, notice, audio, wantedStars, blocked, vibe }) {
    this.vibeOf = vibe || (() => null);
    this.scene = scene; this.cm = cm; this.notice = notice; this.audioOf = typeof audio === 'function' ? audio : () => audio;
    this.wantedStars = wantedStars || (() => 0);
    this.blocked = blocked || (() => false);
    this.eggs = urlEggs();
    const kept = load('witch');
    this.state = { tarot: [], oracle: [], loteria: [], guidance: [], quest: null, wolverine: false, readings: 0, history: [], choice: { spread: 'three', guidance: 'none' }, mob: 0,
      ...(kept && typeof kept === 'object' && !Array.isArray(kept) ? kept : {}) };
    // (a save she can't read, in part, is put right rather than trusted: lists stay lists, the errand an errand)
    for (const k of ['tarot', 'oracle', 'loteria', 'guidance', 'history']) if (!Array.isArray(this.state[k])) this.state[k] = [];
    this.state.history = this.state.history.filter((e) => e && Array.isArray(e.cards));
    const q = this.state.quest;
    if (q && (typeof q !== 'object' || !ORACLE_BY_ID.has(q.oracle) || !Array.isArray(q.cards))) this.state.quest = null;
    else if (q && !Array.isArray(q.peeks)) q.peeks = [];
    if (!Number.isFinite(this.state.readings)) this.state.readings = 0;
    this.state.mob = Number.isFinite(this.state.mob) ? Math.max(0, Math.min(MOB_MAX, Math.floor(this.state.mob))) : 0;
    if (!SPREAD_BY_ID.has(this.state.choice?.spread)) this.state.choice = { spread: 'three', guidance: this.state.choice?.guidance || 'none' };
    this.choosing = null; // the table she'll read at while you choose (openChooser)
    this.grimoireTab = 'cards';
    this.reading = null; // the reading on the table now (its deck, for the peeks)
    this.panelOpen = false; this.grimoireOpen = false;
    this.mStepAt = -Infinity; this.onM = false; this.mWarnedAt = -Infinity;
    this.gutter = 0; this.t = 0; this.tick = 0; this.moonCheck = 0;
    this.lastQuestText = '';
    this.placed = false;
    // a table for each witch (SITES), and the tiny door on Main St
    this.tables = SITES.map((site) => this.buildTable(site));
    this.pocket = { site: POCKET, pocket: true };
    for (const t of this.tables) scene.add(t.group);
    this.buildFairy();
    // the cats following you (the mob): built as they join
    this.mob = new THREE.Group();
    this.mob.name = 'cat mob';
    this.mobCats = [];
    scene.add(this.mob);
    this.syncMob();
    this.buildDom();
    this.onKey = (e) => this.key(e);
    window.addEventListener('keydown', this.onKey, true);
    this.checkMoon();
    this.drawQuest();
  }

  // ---------------------------------------------------------------------------------------------------------------
  // the table, the witch, the cat
  // ---------------------------------------------------------------------------------------------------------------
  // one witch's table, dressed as her site says: returns its parts, for update() to move
  buildTable(site) {
    const mat = (color, o = {}) => new THREE.MeshStandardNodeMaterial({ color, roughness: 0.8, ...o });
    const glow = (r, g, b, o = {}) => new THREE.MeshBasicNodeMaterial({ color: new THREE.Color(r, g, b), ...o });
    const add = (parent, geo, m, x = 0, y = 0, z = 0) => { const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); parent.add(mesh); return mesh; };
    const t = { site, group: new THREE.Group(), placed: false };
    const g = t.group;
    g.name = site.name;

    // the table: velvet to the ground, a gold fringe at the hem and gold trim round the top
    const velvet = mat(site.cloth, { roughness: 0.95, side: THREE.DoubleSide });
    const gold = mat(0xd4ab55, { metalness: 0.7, roughness: 0.35 });
    add(g, new THREE.CylinderGeometry(0.56, 0.7, 0.74, 32, 1, true), velvet, 0, 0.37, 0).castShadow = true;
    add(g, new THREE.CylinderGeometry(0.57, 0.57, 0.025, 32), mat(site.clothTop, { roughness: 0.9 }), 0, 0.75, 0);
    const hem = add(g, new THREE.TorusGeometry(0.7, 0.012, 6, 48), gold, 0, 0.02, 0); hem.rotation.x = Math.PI / 2;
    const trim = add(g, new THREE.TorusGeometry(0.57, 0.01, 6, 48), gold, 0, 0.76, 0); trim.rotation.x = Math.PI / 2;
    const top = 0.765;

    // the two decks: the tarot's purple and gold back, the oracle's gold
    const backTex = new THREE.CanvasTexture(cardBack());
    backTex.colorSpace = THREE.SRGBColorSpace;
    const backMat = mat(0xffffff, { map: backTex, roughness: 0.6 });
    const deckSide = mat(0xeee4cc, { roughness: 0.7 });
    const deck = (x, z, faceMat) => {
      const m = add(g, new THREE.BoxGeometry(0.07, 0.03, 0.115), [deckSide, deckSide, faceMat, deckSide, deckSide, deckSide], x, top + 0.015, z);
      m.rotation.y = (Math.random() - 0.5) * 0.3;
      return m;
    };
    deck(-0.12, -0.22, backMat);
    deck(0.12, -0.22, mat(0xc9a24a, { metalness: 0.5, roughness: 0.4 }));

    // the spread, face down until she reads: three cards, and the oracle's below them
    const cardGeo = new THREE.PlaneGeometry(0.07, 0.115);
    cardGeo.rotateX(-Math.PI / 2);
    t.spread = [-0.13, 0, 0.13].map((x) => { const c = add(g, cardGeo, backMat, x, top + 0.002, 0.1); c.visible = false; return c; });
    t.oracleCard = add(g, cardGeo, mat(0xc9a24a, { metalness: 0.5, roughness: 0.4 }), 0, top + 0.002, 0.3);
    t.oracleCard.visible = false;

    // three candles, black, purple and bone, their flames bright enough to bloom
    t.flames = [];
    for (const [x, z, h, color] of [[-0.38, -0.3, 0.14, 0x141016], [0.02, -0.42, 0.2, 0x5a2a7a], [0.4, -0.28, 0.11, 0xefe4cc]]) {
      add(g, new THREE.CylinderGeometry(0.02, 0.022, h, 12), mat(color, { roughness: 0.6 }), x, top + h / 2, z);
      const flame = add(g, new THREE.ConeGeometry(0.011, 0.045, 8), glow(5, 2.6, 0.7), x, top + h + 0.025, z);
      const halo = add(g, new THREE.SphereGeometry(0.05, 10, 8), glow(1, 0.55, 0.15, { transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }), x, top + h + 0.03, z);
      t.flames.push({ flame, halo, y: top + h + 0.025, seed: Math.random() * 10 });
    }

    // a jar of something (green, and it glows), corked
    add(g, new THREE.CylinderGeometry(0.06, 0.06, 0.16, 16), mat(0xcfe8dc, { transparent: true, opacity: 0.28, roughness: 0.05 }), 0.34, top + 0.08, -0.05);
    t.brew = add(g, new THREE.CylinderGeometry(0.052, 0.052, 0.09, 16), glow(0.35, 1.7, 0.6), 0.34, top + 0.05, -0.05);
    add(g, new THREE.CylinderGeometry(0.045, 0.04, 0.03, 12), mat(0x8a6a40), 0.34, top + 0.175, -0.05);

    // a crystal ball on a gold stand
    add(g, new THREE.CylinderGeometry(0.035, 0.05, 0.03, 16), gold, -0.34, top + 0.015, 0.0);
    t.ball = add(g, new THREE.SphereGeometry(0.075, 24, 16), mat(0xb48cff, { transparent: true, opacity: 0.6, roughness: 0.05, metalness: 0.1, emissive: 0x3a1a6a }), -0.34, top + 0.1, 0.0);

    // the new moon's note, folded on the empty table
    t.note = add(g, new THREE.BoxGeometry(0.12, 0.004, 0.08), mat(0xeadfc4, { roughness: 0.9 }), 0, top + 0.003, 0.05);
    t.note.rotation.y = 0.3;
    t.note.visible = false;

    // the witch, behind her table: a black robe, a rebozo round her shoulders, her hat, and eyes that catch the candles
    const her = t.her = new THREE.Group();
    her.position.set(0, 0, -0.88);
    g.add(her);
    const robe = new THREE.LatheGeometry([[0.36, 0], [0.31, 0.3], [0.23, 0.8], [0.17, 1.2], [0.11, 1.38], [0.0, 1.42]].map(([r, y]) => new THREE.Vector2(r, y)), 24);
    add(her, robe, mat(0x18101f, { roughness: 0.95 })).castShadow = true;
    add(her, new THREE.CylinderGeometry(0.13, 0.28, 0.26, 24, 1, true), mat(site.shawl, { roughness: 0.9, side: THREE.DoubleSide }), 0, 1.25, 0.01);
    // (the rebozo's stripes)
    for (const y of [1.17, 1.23]) { const s = add(her, new THREE.TorusGeometry(0.26 - (y - 1.17) * 0.9, 0.006, 4, 32), mat(0xe2a33a), 0, y, 0.01); s.rotation.x = Math.PI / 2; }
    const skin = mat(0x8f5e40, { roughness: 0.7 });
    t.head = new THREE.Group(); t.head.position.set(0, 1.52, 0); her.add(t.head);
    add(t.head, new THREE.SphereGeometry(0.105, 20, 14), skin);
    const hair = mat(0x120a0a, { roughness: 0.9 });
    add(t.head, new THREE.SphereGeometry(0.115, 20, 14), hair, 0, 0.015, -0.025).scale.set(1, 1.05, 0.95);
    add(her, new THREE.BoxGeometry(0.22, 0.36, 0.05), hair, 0, 1.36, -0.09);
    for (const side of [-1, 1]) add(t.head, new THREE.SphereGeometry(0.011, 8, 6), glow(1.4, 1.1, 0.35), side * 0.035, 0.005, 0.098);
    add(t.head, new THREE.CylinderGeometry(0.34, 0.34, 0.012, 36), mat(0x151017), 0, 0.09, 0);
    const cone = add(t.head, new THREE.ConeGeometry(0.15, 0.5, 24), mat(0x151017), 0, 0.34, -0.01);
    cone.rotation.set(-0.15, 0, 0.2);
    add(t.head, new THREE.CylinderGeometry(0.153, 0.153, 0.045, 24), mat(site.shawl), 0, 0.115, 0);
    // her arms, out to the table's edge
    for (const side of [-1, 1]) {
      const from = new THREE.Vector3(side * 0.2, 1.3, 0.02), to = new THREE.Vector3(side * 0.16, 0.83, 0.42);
      const len = from.distanceTo(to);
      const arm = add(her, new THREE.CylinderGeometry(0.045, 0.055, len, 10), mat(0x18101f, { roughness: 0.95 }));
      arm.position.copy(from).lerp(to, 0.5);
      arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
      add(her, new THREE.SphereGeometry(0.04, 12, 8), skin, to.x, to.y, to.z);
    }

    // the cats, sat by the table (or on it, or on the grass round it), their tails curled up behind them
    t.cats = []; t.tails = [];
    for (const c of site.cats) {
      const { cat, tail } = buildCat(c);
      g.add(cat);
      t.tails.push(tail);
      t.cats.push(cat);
    }

    // Día de Muertos: marigolds in a clay pot, pan de muerto, a sugar skull and a string of papel picado over the table
    const muertos = t.muertos = new THREE.Group();
    g.add(muertos);
    add(muertos, new THREE.CylinderGeometry(0.05, 0.035, 0.08, 12), mat(0xb5532a), -0.4, top + 0.04, 0.24);
    const marigold = mat(0xff8a00, { roughness: 0.7, emissive: 0x401800 });
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.02 + (i % 3) * 0.018; add(muertos, new THREE.SphereGeometry(0.024, 10, 8), marigold, -0.4 + Math.cos(a) * r, top + 0.11 + (i % 2) * 0.02, 0.24 + Math.sin(a) * r); }
    const pan = add(muertos, new THREE.SphereGeometry(0.06, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xc98b4b, { roughness: 0.8 }), 0.36, top, 0.24);
    pan.scale.y = 0.7;
    for (const r of [0, Math.PI / 2]) { const bone = add(muertos, new THREE.CapsuleGeometry(0.008, 0.08, 4, 6), mat(0xb5763a), 0.36, top + 0.04, 0.24); bone.rotation.set(Math.PI / 2, 0, r); }
    add(muertos, new THREE.SphereGeometry(0.035, 14, 10), mat(0xfbf6ee, { roughness: 0.6 }), 0.2, top + 0.035, 0.36);
    const pole = mat(0x6a4a2a);
    for (const side of [-1, 1]) add(muertos, new THREE.CylinderGeometry(0.015, 0.015, 2.3, 8), pole, side * 1.05, 1.15, -0.55);
    t.picado = [];
    const papers = [0xd6246e, 0xf28c28, 0x1aa6b7, 0x2a9d4b, 0xffd21f, 0x7b3fb5, 0xd6246e, 0xf28c28, 0x1aa6b7];
    papers.forEach((c, i) => {
      const x = -0.9 + (i / (papers.length - 1)) * 1.8;
      const sag = 0.12 * (1 - (x / 1.05) ** 2);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.2), new THREE.MeshStandardNodeMaterial({ color: c, roughness: 0.8, side: THREE.DoubleSide, transparent: true, opacity: 0.92 }));
      flag.geometry.translate(0, -0.1, 0);
      flag.position.set(x, 2.22 - sag, -0.55);
      muertos.add(flag);
      t.picado.push({ flag, seed: i * 1.7 });
    });
    muertos.visible = false;
    return t;
  }

  buildFairy() {
    const mat = (color, o = {}) => new THREE.MeshStandardNodeMaterial({ color, roughness: 0.8, ...o });
    const glow = (r, g, b, o = {}) => new THREE.MeshBasicNodeMaterial({ color: new THREE.Color(r, g, b), ...o });
    const add = (parent, geo, m, x = 0, y = 0, z = 0) => { const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); parent.add(mesh); return mesh; };
    const gold = mat(0xd4ab55, { metalness: 0.7, roughness: 0.35 });
    // the tiny door, on Main Street, while The Fairy Door's errand is on
    const fairy = this.fairy = new THREE.Group();
    add(fairy, new THREE.BoxGeometry(0.16, 0.24, 0.025), mat(0x6b3d1f, { roughness: 0.7 }), 0, 0.12, 0);
    const arch = add(fairy, new THREE.CylinderGeometry(0.08, 0.08, 0.025, 16, 1, false, 0, Math.PI), mat(0x6b3d1f, { roughness: 0.7 }), 0, 0.24, 0);
    arch.rotation.set(Math.PI / 2, 0, Math.PI / 2);
    add(fairy, new THREE.SphereGeometry(0.01, 8, 6), gold, 0.05, 0.12, 0.016);
    add(fairy, new THREE.BoxGeometry(0.22, 0.02, 0.06), mat(0x8a8580), 0, 0.01, 0.02);
    this.fairyGlow = add(fairy, new THREE.SphereGeometry(0.18, 12, 8), glow(1.2, 1.0, 0.5, { transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false }), 0, 0.15, 0.05);
    fairy.visible = false;
    this.scene.add(fairy);
  }

  // where everything stands: on the ground, which is only there once the city's terrain is
  place() {
    // (the game stops three.js working out where things are once the city's built (main.js: the scene's
    // matrixWorldAutoUpdate goes off), so what moves after that says so itself: updateMatrixWorld)
    for (const t of this.tables) {
      if (t.placed) continue;
      const { table, facing } = t.site;
      let gy = -Infinity;
      for (let a = 0; a < 6.28; a += 1.05) gy = Math.max(gy, groundHeight(table.x + Math.cos(a) * 0.8, table.z + Math.sin(a) * 0.8));
      if (!Number.isFinite(gy)) continue;
      t.group.position.set(table.x, gy + LIFT.lawn, table.z);
      t.group.rotation.y = Math.atan2(facing.x - table.x, facing.z - table.z);
      t.group.updateMatrixWorld(true);
      t.placed = true;
    }
    if (!this.fairyPlaced) {
      const fy = groundHeight(FAIRY_DOOR.x, FAIRY_DOOR.z);
      if (Number.isFinite(fy)) {
        this.fairy.position.set(FAIRY_DOOR.x, fy + LIFT.curb, FAIRY_DOOR.z);
        this.fairy.rotation.y = FAIRY_DOOR.yaw;
        this.fairy.updateMatrixWorld(true);
        this.fairyPlaced = true;
      }
    }
    this.placed = this.tables.every((t) => t.placed);
  }

  // the witch's table within reach of `p`, or null
  tableNear(p = this.cm.entities.person.position) {
    return this.tables.find((t) => t.placed && distTo(p, t.site.table) < REACH) || null;
  }

  // the cards on a table put away
  hideSpread(t) {
    if (!t || t.pocket) return;
    t.spread.forEach((m) => { m.visible = false; });
    t.oracleCard.visible = false;
  }

  // ---------------------------------------------------------------------------------------------------------------
  // the page: the reading's panel, the grimoire, the errand's line under the place name
  // ---------------------------------------------------------------------------------------------------------------
  buildDom() {
    document.querySelectorAll('.witch-panel, .witch-grimoire, .witch-quest, #btn-pocket').forEach((el) => el.remove());
    // the top bar's cards button: pull cards anywhere (K)
    const sound = document.getElementById('btn-sound');
    if (sound) {
      const b = this.pocketButton = document.createElement('button');
      b.id = 'btn-pocket'; b.type = 'button'; b.className = 'tool-btn icon-only';
      b.title = 'Pull cards, anywhere [K]'; b.setAttribute('aria-label', 'Pull cards');
      b.innerHTML = '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><rect x="4" y="5" width="10" height="15" rx="1.5" transform="rotate(-10 9 12.5)"/><rect x="10" y="4" width="10" height="15" rx="1.5" transform="rotate(8 15 11.5)"/><path d="M15 9.5l.8 1.7 1.8.2-1.3 1.2.4 1.8-1.7-.9-1.6.9.3-1.8-1.3-1.2 1.8-.2z" fill="currentColor" stroke="none"/></svg>';
      b.addEventListener('click', () => this.pullCards());
      sound.before(b);
    }
    document.documentElement.style.setProperty('--witch-back', `url(${cardBackURL()})`);
    this.panel = document.createElement('div');
    this.panel.className = 'witch-panel';
    this.panel.setAttribute('role', 'dialog');
    this.panel.setAttribute('aria-label', 'Your reading');
    this.panel.hidden = true;
    document.body.appendChild(this.panel);
    this.panel.addEventListener('click', (e) => {
      const pickBtn = e.target.closest('[data-spread], [data-guidance]');
      if (pickBtn) { pickBtn.dataset.spread ? this.choose('spread', pickBtn.dataset.spread) : this.choose('guidance', pickBtn.dataset.guidance); return; }
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'shuffle') { this.confirmChoice(); return; }
      if (act === 'cancel') { this.cancelChooser(); return; }
      if (act === 'top' || act === 'bottom') this.peek(act);
      else if (act === 'grimoire') this.openGrimoire('cards');
      else if (act === 'past') this.openGrimoire('past');
      else if (act === 'close') this.closePanel();
      else if (act === 'vibe') this.takeVibe();
    });

    this.grimoire = document.createElement('div');
    this.grimoire.className = 'witch-grimoire';
    this.grimoire.setAttribute('role', 'dialog');
    this.grimoire.setAttribute('aria-label', 'Grimoire');
    this.grimoire.hidden = true;
    document.body.appendChild(this.grimoire);
    this.grimoire.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-tab]')?.dataset.tab;
      if (tab) { this.grimoireTab = tab; this.renderGrimoire(); return; }
      if (e.target.closest('[data-act="close"]') || e.target === this.grimoire) this.closeGrimoire();
    });

    this.questEl = document.createElement('div');
    this.questEl.className = 'witch-quest';
    this.questEl.hidden = true;
    this.questEl.title = 'Your errand from the Witch of the Diag';
    const loc = document.getElementById('hud-location');
    if (loc) loc.after(this.questEl); else document.body.appendChild(this.questEl);
  }

  cardFigure(kind, card, { rev = false, label = '', meaning = '', i = 0, small = false } = {}) {
    const fig = document.createElement('figure');
    fig.className = `tcard${rev ? ' rev' : ''}${kind === 'loteria' || card.deck === 'loteria' ? ' lot' : ''}${small ? ' small' : ''}`;
    fig.style.setProperty('--i', i);
    const flip = document.createElement('div');
    flip.className = 'tcard-flip';
    const back = document.createElement('div');
    back.className = 'tcard-back';
    const face = document.createElement('div');
    face.className = 'tcard-face';
    face.append(kind === 'tarot' ? drawTarot(card) : kind === 'oracle' ? drawOracle(card) : kind === 'guidance' ? drawGuidance(card) : drawLoteria(card));
    flip.append(back, face);
    fig.append(flip);
    if (label || meaning) {
      const cap = document.createElement('figcaption');
      if (label) { const b = document.createElement('b'); b.textContent = label; cap.append(b); }
      const n = document.createElement('span'); n.className = 'tcard-name'; n.textContent = card.name + (rev ? ', reversed' : ''); cap.append(n);
      if (meaning) { const m = document.createElement('span'); m.className = 'tcard-meaning'; m.textContent = meaning; cap.append(m); }
      fig.append(cap);
    }
    return fig;
  }

  meaningOf(card, rev) {
    if (card.id === 'M13' && this.reading?.midnight) return 'Not an ending — a change.';
    return rev ? card.rev : card.up;
  }

  renderPanel() {
    const r = this.reading;
    if (!r) return;
    const p = this.panel;
    p.replaceChildren();
    const head = document.createElement('header');
    head.innerHTML = '<span class="witch-sigil" aria-hidden="true">☾ ✦ ☽</span><h2></h2>';
    head.querySelector('h2').textContent = r.table.site.name;
    const x = document.createElement('button');
    x.className = 'witch-x'; x.type = 'button'; x.dataset.act = 'close'; x.setAttribute('aria-label', 'Close'); x.textContent = '×';
    head.append(x);
    p.append(head);
    this.sayEl = document.createElement('p');
    this.sayEl.className = 'witch-say';
    this.sayEl.textContent = `“${r.said}”`;
    p.append(this.sayEl);

    const spread = document.createElement('div');
    const sp = SPREAD_BY_ID.get(r.spread) || SPREADS.find((x) => x.positions.length === r.cards.length);
    spread.className = `witch-spread${r.cards.length > 3 ? ' celtic' : ''}`;
    spread.style.setProperty('--cols', String(Math.min(r.cards.length, r.cards.length === 7 ? 4 : 5)));
    spread.dataset.spread = sp.id;
    const labels = sp.positions;
    r.cards.forEach((c, i) => {
      const card = TAROT_BY_ID.get(c.id);
      spread.append(this.cardFigure('tarot', card, { rev: c.rev, label: labels[i], meaning: this.meaningOf(card, c.rev), i, small: r.cards.length > 3 }));
    });
    const spName = document.createElement('p');
    spName.className = 'witch-spread-name';
    spName.textContent = sp.name;
    p.append(spName);
    p.append(spread);

    const oracle = ORACLE_BY_ID.get(r.oracle);
    const orow = document.createElement('div');
    orow.className = 'witch-oracle';
    orow.append(this.cardFigure('oracle', oracle, { i: r.cards.length }));
    const otext = document.createElement('div');
    otext.innerHTML = '<b class="witch-kicker">The oracle</b>';
    const oname = document.createElement('h3'); oname.textContent = oracle.name;
    const omsg = document.createElement('p'); omsg.textContent = oracle.message;
    const ogo = document.createElement('p'); ogo.className = 'witch-go'; ogo.textContent = `Go to ${oracle.where}.`;
    otext.append(oname, omsg, ogo);
    if (r.bonus) { const b = document.createElement('p'); b.className = 'witch-bonus'; b.textContent = `Then, for ${TAROT_BY_ID.get(r.bonus.card).name}: ${placeAt(r.bonus.place).name}.`; otext.append(b); }
    orow.append(otext);
    p.append(orow);

    if (r.loteria) {
      const lot = LOTERIA_BY_ID.get(r.loteria);
      const lrow = document.createElement('div');
      lrow.className = 'witch-loteria';
      lrow.append(this.cardFigure('loteria', lot, { i: r.cards.length + 1 }));
      const lt = document.createElement('div');
      lt.innerHTML = '<b class="witch-kicker lot">¡Lotería!</b>';
      const h = document.createElement('h3'); h.textContent = `${lot.n} · ${lot.name}`;
      const v = document.createElement('p'); v.className = 'witch-verse'; v.textContent = `“${lot.verse}”`;
      const gl = document.createElement('p'); gl.className = 'witch-gloss'; gl.textContent = lot.gloss;
      const rd = document.createElement('p'); rd.textContent = lot.reading;
      lt.append(h, v, gl, rd);
      lrow.append(lt);
      p.append(lrow);
    }

    if (r.guidance) {
      const g = GUIDANCE_BY_ID.get(r.guidance);
      const grow = document.createElement('div');
      grow.className = `witch-guidance${g.deck === 'loteria' ? ' lot' : ''}`;
      grow.append(this.cardFigure('guidance', g, { i: r.cards.length + 2 }));
      const gt = document.createElement('div');
      const kick = document.createElement('b'); kick.className = 'witch-kicker'; kick.textContent = `Guidance · ${g.deckName}`;
      const h = document.createElement('h3'); h.textContent = g.n ? `${g.n} · ${g.name}` : g.name;
      gt.append(kick, h);
      if (g.verse) { const v = document.createElement('p'); v.className = 'witch-verse'; v.textContent = `“${g.verse}”`; gt.append(v); }
      const m = document.createElement('p'); m.textContent = g.message || g.reading; gt.append(m);
      if (r.today != null) {
        const tc = GUIDANCE_BY_ID.get(`U-${r.today}`);
        const td = document.createElement('p'); td.className = 'witch-today';
        td.textContent = `Today adds up to ${r.today}${tc ? `: ${tc.message}` : '.'}`;
        gt.append(td);
      }
      grow.append(gt);
      p.append(grow);
    }

    if (r.vibe) {
      const vrow = document.createElement('div');
      vrow.className = 'witch-vibe';
      const t = document.createElement('p');
      t.innerHTML = '<b class="witch-kicker">Music for the road</b> ';
      t.append(`${r.vibe.why} → ${r.vibe.name}`);
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.act = 'vibe'; b.innerHTML = '<kbd>Y</kbd> Take it';
      vrow.append(t, b);
      p.append(vrow);
    }

    this.peekRow = document.createElement('div');
    this.peekRow.className = 'witch-peeks';
    p.append(this.peekRow);
    this.renderPeeks();

    const keys = document.createElement('div');
    keys.className = 'witch-keys';
    keys.innerHTML = '<button type="button" data-act="top"><kbd>T</kbd> Peek the top</button>'
      + '<button type="button" data-act="bottom"><kbd>B</kbd> Peek the bottom</button>'
      + '<button type="button" data-act="grimoire"><kbd>G</kbd> Grimoire</button>'
      + '<button type="button" data-act="past"><kbd>P</kbd> Past readings</button>'
      + '<button type="button" data-act="close"><kbd>F</kbd> Close</button>';
    p.append(keys);
    this.keysEl = keys;
    this.updatePeekButtons();
    // the cards turn over one by one
    clearTimeout(this.flipTimer);
    this.flipTimer = setTimeout(() => p.classList.add('dealt'), 40);
  }

  renderPeeks() {
    const r = this.reading;
    if (!r || !this.peekRow) return;
    this.peekRow.replaceChildren();
    for (const which of ['top', 'bottom']) {
      const c = r.peeks[which];
      if (!c) continue;
      const card = TAROT_BY_ID.get(c.id);
      const fig = this.cardFigure('tarot', card, { rev: c.rev, label: which === 'top' ? 'What’s coming' : 'The root of the matter', meaning: this.meaningOf(card, c.rev), small: true });
      fig.classList.add('peeked');
      this.peekRow.append(fig);
    }
  }

  updatePeekButtons() {
    if (!this.keysEl || !this.reading) return;
    for (const which of ['top', 'bottom']) this.keysEl.querySelector(`[data-act="${which}"]`).disabled = !!this.reading.peeks[which];
  }

  say(text) {
    if (this.reading) this.reading.said = text;
    if (this.sayEl && this.panelOpen) this.sayEl.textContent = `“${text}”`;
    else this.notice(text, 3.5);
  }

  // ---------------------------------------------------------------------------------------------------------------
  // a reading
  // ---------------------------------------------------------------------------------------------------------------
  near(p = this.cm.entities.person.position) { return !!this.tableNear(p); }

  // what F does here on foot ('' for nothing)
  words() {
    const cm = this.cm, p = cm.entities.person;
    if (cm.activeMode !== 'person' || p.sitting || p.onBus) return '';
    if (this.choosing) return 'Shuffle the cards';
    if (this.panelOpen) return 'Close the reading';
    const t = this.tableNear(p.position);
    if (!t) return '';
    if (this.newMoon) return 'Read the note';
    return this.reading?.table === t ? 'Look at your reading' : 'Have your cards read';
  }

  // K, or the top bar's cards button: a reading anywhere in town, from your pocket deck (by a witch's table, hers)
  pullCards() {
    if (this.dealing) return false;
    if (this.choosing) { this.confirmChoice(); return true; }
    if (this.grimoireOpen) this.closeGrimoire();
    if (this.panelOpen) { this.closePanel(); return true; }
    const t = this.cm.activeMode === 'person' ? this.tableNear() : null;
    if (t) return this.pressF();
    this.openChooser(this.pocket);
    return true;
  }

  // Before she shuffles: which spread, and which guidance deck (or none). Refused here, before any choosing, at new
  // moon (her table's empty) and with sirens.
  openChooser(t) {
    if (this.dealing) return;
    if (this.newMoon && !t.pocket) { this.notice('“Gone gathering. Back when there’s a moon.” — W.', 4.5); return; }
    if (this.sirensStop(t)) return;
    this.choosing = t;
    // at full moon the Celtic Cross is laid out ready (choose another if you like)
    this.chosen = { ...this.state.choice };
    if (this.fullMoon()) this.chosen.spread = 'celtic';
    this.panelOpen = false;
    this.panel.classList.remove('dealt');
    this.renderChooser();
    this.panel.hidden = false;
  }

  // three wanted stars and the cards won't come, except at the eldest's table: true when they stopped the reading
  sirensStop(t, quiet = false) {
    if (this.wantedStars() < 3) return false;
    if (!t.site.eldest) { this.notice('“The cards don’t like sirens. Come back when it’s quiet.”', 4); this.sound('hiss'); return true; }
    if (!quiet) this.notice('“Sirens? They can wait. I don’t.”', 3.5);
    return false;
  }

  renderChooser() {
    const t = this.choosing, p = this.panel;
    p.replaceChildren();
    const head = document.createElement('header');
    head.innerHTML = '<span class="witch-sigil" aria-hidden="true">☾ ✦ ☽</span><h2></h2>';
    head.querySelector('h2').textContent = t.site.name;
    const x = document.createElement('button');
    x.className = 'witch-x'; x.type = 'button'; x.dataset.act = 'cancel'; x.setAttribute('aria-label', 'Close'); x.textContent = '×';
    head.append(x);
    p.append(head);
    const say = document.createElement('p');
    say.className = 'witch-say';
    say.textContent = t.pocket ? '“Your deck, your call. How many cards?”' : this.fullMoon() ? '“The moon is full: the Celtic Cross is calling. But you choose.”' : '“Sit. What kind of reading today?”';
    p.append(say);
    const group = (title, items, key, current, describe) => {
      const box = document.createElement('fieldset');
      box.className = 'witch-choose';
      const legend = document.createElement('legend'); legend.textContent = title; box.append(legend);
      items.forEach((it, i) => {
        const b = document.createElement('button');
        b.type = 'button'; b.dataset[key] = it.id;
        b.setAttribute('aria-pressed', String(it.id === current));
        const name = document.createElement('span'); name.className = 'witch-choose-name'; name.textContent = it.name;
        const about = document.createElement('span'); about.className = 'witch-choose-about'; about.textContent = describe(it);
        if (key === 'spread') { const k = document.createElement('kbd'); k.textContent = String(i + 1); b.append(k); }
        b.append(name, about);
        box.append(b);
      });
      p.append(box);
    };
    group('Choose your spread', SPREADS, 'spread', this.chosen.spread, (sp) => `${sp.positions.length} card${sp.positions.length === 1 ? '' : 's'} · ${sp.about}`);
    group('Add a guidance deck', [{ id: 'none', name: 'No guidance deck', about: 'Just the tarot and the Tree Town Oracle’s errand' }, ...GUIDANCE_DECKS], 'guidance', this.chosen.guidance,
      (d) => (d.cards ? `${d.cards.length} cards · ${d.about}` : d.about));
    const keys = document.createElement('div');
    keys.className = 'witch-keys';
    keys.innerHTML = '<button type="button" data-act="shuffle" class="witch-go-btn"><kbd>F</kbd> Shuffle the cards</button>'
      + '<button type="button" data-act="cancel"><kbd>Esc</kbd> Not now</button>';
    p.append(keys);
  }

  choose(kind, id) {
    if (!this.choosing) return;
    if (kind === 'spread' && SPREAD_BY_ID.has(id)) this.chosen.spread = id;
    if (kind === 'guidance' && (id === 'none' || GUIDANCE_DECKS.some((d) => d.id === id))) this.chosen.guidance = id;
    this.renderChooser();
  }

  confirmChoice() {
    const t = this.choosing;
    if (!t) return;
    this.state.choice = { ...this.chosen };
    this.persist();
    this.cancelChooser();
    this.read(t, this.state.choice);
  }

  cancelChooser() {
    if (!this.choosing) return;
    this.choosing = null;
    if (!this.panelOpen) this.panel.hidden = true;
  }

  fullMoon() { return this.eggs.has('full') || (this.moonPhase > 0.47 && this.moonPhase < 0.53); }

  // F: a reading, or the reading put away. True when it was hers to handle.
  pressF() {
    if (this.choosing) { this.confirmChoice(); return true; }
    if (this.grimoireOpen) { this.closeGrimoire(); return true; }
    if (this.panelOpen) { this.closePanel(); return true; }
    const p = this.cm.entities.person;
    const t = this.cm.activeMode === 'person' ? this.tableNear(p.position) : null;
    if (!t) return false;
    // the cards still on this table: looked at again (walk off and come back for a new reading)
    if (this.reading?.table === t && !this.newMoon) { this.openPanel(); return true; }
    this.openChooser(t);
    return true;
  }

  read(t = this.tableNear() || this.tables[0], choice = null) {
    if (this.dealing) return;
    if (this.newMoon && !t.pocket) { this.notice('“Gone gathering. Back when there’s a moon.” — W.', 4.5); return; }
    if (this.sirensStop(t, true)) return;
    const again = this.state.quest && !this.state.quest.done;
    this.notice(again ? '“Another reading? The cards sigh… but fine.”' : `“${pick(t.site.shuffles)}”`, 2.2);
    this.sound('shuffle');
    this.dealing = true;
    this.dealTimer = setTimeout(() => { this.dealing = false; this.deal({ table: t, ...(choice || {}) }); }, 1300);
  }

  // `force.table`: the table she deals at (the one within reach, or the Diag's); `force.spread` and `force.guidance`,
  // as chosen (without them: three cards, the Celtic Cross at full moon, and no guidance deck). The rest is for the tests
  // (tests/specs/witch.test.js): `cards` ([id, reversed] each, as many as the spread takes), `oracle` and `loteria`
  // (an id, or null for none) laid as given rather than drawn
  deal(force = {}) {
    const t = force.table || this.tableNear() || this.tables[0], site = t.site;
    const eggs = this.eggs;
    const spread = SPREAD_BY_ID.get(force.spread)
      || (force.cards ? SPREADS.find((sp) => sp.positions.length === force.cards.length) : null)
      || SPREAD_BY_ID.get(this.fullMoon() ? 'celtic' : 'three');
    const full = this.fullMoon();
    const midnight = eggs.has('midnight') || (() => { const h = gameTime().sec / 3600; return h >= 23 || h < 1; })();
    const mOnShoes = performance.now() - this.mStepAt < 90e3;
    const mFresh = mOnShoes && !site.eldest; // (the block M's curse stops at the eldest's table)
    const forced = force.cards ? new Set(force.cards.map(([id]) => id)) : null;
    const deck = forced ? [...force.cards.map(([id]) => TAROT_BY_ID.get(id)), ...shuffled(TAROT.filter((c) => !forced.has(c.id)))] : shuffled(TAROT);
    const n = spread.positions.length;
    const cards = force.cards ? force.cards.map(([id, rev]) => ({ id, rev: !!rev }))
      : deck.slice(0, n).map((c) => ({ id: c.id, rev: mFresh || Math.random() < (site.reversals ?? 1 / 3) }));
    // the 79th card: every Major in the grimoire, and she draws one that isn't in any deck
    const majors = new Set(this.state.tarot.filter((id) => /^M\d+$/.test(id) && id !== 'M22'));
    let wolverine = false;
    if ((majors.size >= 22 && !this.state.wolverine) || eggs.has('wolverine')) { cards[n - 1] = { id: WOLVERINE.id, rev: false }; wolverine = true; }
    // the oracle: one not yet in the grimoire, more often than not (and never an errand to where you stand)
    const deckHere = ORACLE.filter((o) => !site.skip.includes(o.id));
    const fresh = deckHere.filter((o) => !this.state.oracle.includes(o.id));
    const oracle = force.oracle || (fresh.length && Math.random() < 0.75 ? pick(fresh) : pick(deckHere)).id;
    // the abuela's Lotería: a card slips out one reading in ten, one in three on Día de Muertos
    const muertos = isMuertos(eggs);
    const loteria = 'loteria' in force ? force.loteria
      : eggs.has('loteria') || Math.random() < (muertos ? 1 / 3 : 1 / 10) ? pick(LOTERIA).id : null;
    const future = TAROT_BY_ID.get(cards[n - 1].id);
    const bonus = future.major && future.place && TELEPORT_LOCATIONS[future.place] ? { card: future.id, place: future.place } : null;
    if (this.reading && this.reading.table !== t) this.hideSpread(this.reading.table);
    // one more card for guidance, from the deck chosen
    const gdeck = GUIDANCE_DECKS.find((d) => d.id === force.guidance);
    const guidance = force.guidanceCard || (gdeck ? pick(gdeck.cards).id : null);
    this.reading = { table: t, spread: spread.id, deck: deck.slice(n), cards, oracle, loteria, guidance, midnight, peeks: {}, bonus, said: '' };
    // the Numerology Deck also reads the day: its date added up to one number
    if (gdeck?.id === 'numerology') this.reading.today = dayNumber();
    // and something to listen to on the way, from the Future card (vibe.js)
    this.reading.vibe = this.vibeOf()?.suggest(future) || null;

    // what she says over it, the eggs first
    const lines = [];
    if (mFresh) lines.push('You’ve still got the M on your shoes. Everything comes upside down. Ay.');
    if (mOnShoes && site.eldest) lines.push('The little one’s M on your shoes? Not at my table.');
    if (full && spread.id === 'celtic') lines.push('The moon is full. Tonight you get the whole Celtic Cross.');
    if (wolverine) lines.push('XXII… this one isn’t in any deck. It found you.');
    const death = cards.some((c) => c.id === 'M13');
    if (death && midnight) lines.push('Midnight, and Death. Don’t flinch — not an ending, a change.');
    const tower = cards.some((c) => c.id === 'M16');
    if (tower) lines.push('The Tower. Listen… the tower heard.');
    if (loteria) lines.push(muertos ? '¡Lotería! My abuela’s deck — on Día de Muertos she visits, and she brings her cards.'
      : site.id === 'kerrytown' ? '¡Lotería! Our abuela’s deck. My sister thinks she has it. She has half.'
        : site.id === 'pocket' ? '¡Lotería! One of the abuela’s cards got in with yours. The witches will want to hear about that.'
        : '¡Lotería! Ay, that’s my abuela’s deck. It gets in with the others. It never slips out by accident.');
    // a cat's card: the cats come with you (the Diag's five first), on every errand from now on, more with each one
    const callers = [...cards.map((c) => c.id), guidance].map(catCard).filter(Boolean);
    const mobBefore = this.state.mob;
    if (callers.length) {
      this.state.mob = Math.min(MOB_MAX, mobBefore + (mobBefore ? 3 : 5));
      const joined = MOB_CATS.slice(mobBefore, this.state.mob).map((c) => c.name);
      this.reading.cats = { caller: callers[0], joined };
      lines.push(!joined.length ? `${callers[0]}. Every cat in Ann Arbor is already following you, corazón.`
        : !mobBefore ? `${callers[0]}… the Diag cats heard that. ${listNames(joined)} are coming with you, on every errand. Don’t argue with cats.`
          : `${callers[0]}. More cats: ${listNames(joined)}. Of course more cats.`);
      if (joined.length) log(`[witch] the cat mob: ${this.state.mob} following (${joined.join(', ')} joined)`);
    }
    if (!lines.length) lines.push(`${future.name} in your future. ${ORACLE_BY_ID.get(oracle).name} says go.`);
    this.reading.said = lines.join(' ');

    // the reading kept in the grimoire's Past readings (the newest first, the last 60): the one it replaces set aside
    const old = this.state.quest;
    if (old && !old.done) { const e = this.entryOf(old.at); if (e && e.outcome === 'open') e.outcome = 'aside'; }
    const at = Date.now();
    this.state.history = [{ at, site: site.id, spread: spread.id, guidance, cards: cards.map((c) => [c.id, c.rev ? 1 : 0]), oracle, loteria, peeks: [], full, midnight: death && midnight, outcome: 'open',
      ...(this.state.mob > mobBefore ? { cats: this.state.mob - mobBefore } : {}) },
      ...this.state.history].slice(0, 60);
    this.reading.at = at;
    this.state.quest = { at, oracle, place: ORACLE_BY_ID.get(oracle).place, cards: cards.map((c) => c.id), peeks: [], bonus, stage: 'oracle', done: false };
    this.state.readings = (this.state.readings || 0) + 1;
    if (wolverine) { this.state.wolverine = true; this.state.tarot = [...new Set([...this.state.tarot, WOLVERINE.id])]; }
    if (loteria) this.state.loteria = [...new Set([...this.state.loteria, loteria])];
    // (a guidance card is kept at once: advice doesn't wait on an errand; a Lotería one counts as the abuela's too)
    if (guidance) {
      this.state.guidance = [...new Set([...this.state.guidance, guidance])];
      if (GUIDANCE_BY_ID.get(guidance).deck === 'loteria') this.state.loteria = [...new Set([...this.state.loteria, guidance])];
    }
    this.persist();
    log(`[witch] reading ${this.state.readings} ${site.where}: ${cards.map((c) => `${TAROT_BY_ID.get(c.id).name}${c.rev ? ' (rev)' : ''}`).join(', ')}; oracle ${oracle}${loteria ? `; lotería ${loteria}` : ''}`);

    // on the table: the cards laid, the oracle's under them
    if (!t.pocket) { t.spread.forEach((m, i) => { m.visible = i < 3; }); t.oracleCard.visible = true; }
    if (death && midnight) { this.gutter = 6; this.gutterTable = t; }
    if (tower) this.ringTower();
    this.openPanel();
    this.sound(loteria ? 'loteria' : 'deal');
    if (this.state.mob > mobBefore) { this.syncMob(); this.sound('meow'); }
    this.drawQuest(true);
  }

  peek(which) {
    const r = this.reading;
    if (!r || r.peeks[which] || !r.deck.length) return;
    const c = which === 'top' ? r.deck[0] : r.deck[r.deck.length - 1];
    r.peeks[which] = { id: c.id, rev: Math.random() < 1 / 3 };
    this.entryOf(r.at)?.peeks.push([c.id, r.peeks[which].rev ? 1 : 0, which]);
    if (this.state.quest && !this.state.quest.done) { this.state.quest.peeks.push(c.id); this.persist(); }
    this.say(which === 'top' ? `The top of the deck: ${c.name}. That’s what’s coming.` : `The bottom card: ${c.name}. The root of the whole matter.`);
    this.sound('chime');
    this.renderPeeks();
    this.updatePeekButtons();
  }

  takeVibe() {
    const v = this.vibeOf();
    if (!v || !this.reading?.vibe) return;
    v.takeSuggestion();
    this.say(`${this.reading.vibe.name} for the road. Turn it up.`);
    this.panel.querySelector('.witch-vibe button')?.setAttribute('disabled', '');
  }

  openPanel() {
    if (!this.reading) return;
    this.panelOpen = true;
    this.panel.classList.remove('dealt');
    this.renderPanel();
    this.panel.hidden = false;
  }
  closePanel() {
    if (!this.panelOpen) return;
    this.panelOpen = false;
    this.panel.hidden = true;
    this.panel.classList.remove('dealt');
  }

  entryOf(at) { return at ? this.state.history.find((e) => e.at === at) : null; }

  openGrimoire(tab = null) {
    if (tab) this.grimoireTab = tab;
    this.grimoireOpen = true;
    this.renderGrimoire();
    this.grimoire.hidden = false;
    this.sound('chime');
  }
  closeGrimoire() { this.grimoireOpen = false; this.grimoire.hidden = true; }

  renderGrimoire() {
    const g = this.grimoire, st = this.state;
    g.replaceChildren();
    const book = document.createElement('div');
    book.className = 'witch-book';
    const have = new Set(st.tarot), haveO = new Set(st.oracle), haveL = new Set(st.loteria);
    const tarotN = TAROT.filter((c) => have.has(c.id)).length;
    const oracleN = ORACLE.filter((c) => haveO.has(c.id)).length;
    const head = document.createElement('header');
    head.innerHTML = '<span class="witch-sigil" aria-hidden="true">☾ ✦ ☽</span><h2>Grimoire</h2>';
    const count = document.createElement('p');
    count.className = 'witch-count';
    count.textContent = `${tarotN} / 78 · ${oracleN} / ${ORACLE.length} oracle${haveL.size ? ` · ${haveL.size} / ${LOTERIA.length} lotería` : ''}`;
    const x = document.createElement('button');
    x.className = 'witch-x'; x.type = 'button'; x.dataset.act = 'close'; x.setAttribute('aria-label', 'Close'); x.textContent = '×';
    head.append(count, x);
    book.append(head);
    if (st.mob) {
      const cats = document.createElement('p');
      cats.className = 'witch-mob';
      cats.textContent = `🐈‍⬛ Following you: ${listNames(MOB_CATS.slice(0, st.mob).map((c) => c.name))}`;
      book.append(cats);
    }
    // two tabs: the cards collected, and the readings had
    const tabs = document.createElement('div');
    tabs.className = 'witch-tabs';
    tabs.setAttribute('role', 'tablist');
    for (const [id, words] of [['cards', 'Cards'], ['past', `Past readings${st.history.length ? ` (${st.history.length})` : ''}`]]) {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.tab = id; b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(this.grimoireTab === id));
      b.textContent = words;
      tabs.append(b);
    }
    const hint = document.createElement('span');
    hint.className = 'witch-tab-key'; hint.innerHTML = '<kbd>P</kbd> switches';
    tabs.append(hint);
    book.append(tabs);
    if (this.grimoireTab === 'past') { this.renderPast(book); g.append(book); return; }
    const section = (title, cards, kind, got) => {
      const s = document.createElement('section');
      const h = document.createElement('h3'); h.textContent = title; s.append(h);
      const grid = document.createElement('div'); grid.className = 'witch-grid';
      for (const c of cards) {
        if (got(c)) { const fig = this.cardFigure(kind, c, { small: true }); fig.classList.add('known'); fig.dataset.card = c.id; fig.title = `${c.name} — ${c.up || c.message || c.reading}`; grid.append(fig); }
        else { const d = document.createElement('div'); d.className = `tcard small unknown${kind === 'loteria' ? ' lot' : ''}`; d.title = 'Not yet drawn'; grid.append(d); }
      }
      s.append(grid);
      book.append(s);
    };
    section('Major Arcana', [...TAROT.filter((c) => c.major), ...(st.wolverine ? [WOLVERINE] : [])], 'tarot', (c) => have.has(c.id));
    for (const suit of ['Wands', 'Cups', 'Swords', 'Pentacles']) section(suit, TAROT.filter((c) => c.suit === suit), 'tarot', (c) => have.has(c.id));
    section('The Tree Town Oracle', [...ORACLE, ...(haveO.has('fae') ? [FAE] : [])], 'oracle', (c) => haveO.has(c.id));
    if (haveL.size) section('La Lotería de la abuela', LOTERIA, 'loteria', (c) => haveL.has(c.id));
    const haveG = new Set(st.guidance);
    for (const d of GUIDANCE_DECKS) {
      if (d.id === 'loteria' || !d.cards.some((c) => haveG.has(c.id))) continue;
      section(`${d.name} (guidance)`, d.cards.map((c) => GUIDANCE_BY_ID.get(c.id)), 'guidance', (c) => haveG.has(c.id));
    }
    const foot = document.createElement('p');
    foot.className = 'witch-foot';
    foot.textContent = st.readings ? `${st.readings} reading${st.readings === 1 ? '' : 's'}. Cards join the grimoire when their reading comes true.` : 'Empty. Find a witch (the Diag, Kerrytown, the Georgetown Country Club), or press K to pull cards anywhere.';
    book.append(foot);
    g.append(book);
  }

  // Past readings: each one as it was laid, newest first, with what came of it
  renderPast(book) {
    const hist = this.state.history;
    if (!hist.length) {
      const p = document.createElement('p');
      p.className = 'witch-foot';
      p.textContent = 'No readings yet. Find a witch (on the Diag by the block M, at the Kerrytown Farmers Market, or by the Georgetown Country Club’s first tee) and press F, or press K to pull cards anywhere.';
      book.append(p);
      return;
    }
    const current = this.state.quest && !this.state.quest.done ? this.state.quest.at : null;
    const fmt = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    const list = document.createElement('ol');
    list.className = 'witch-past-list';
    for (const e of hist) {
      const li = document.createElement('li');
      li.className = 'witch-past';
      const top = document.createElement('div');
      top.className = 'witch-past-top';
      const when = document.createElement('time');
      when.dateTime = new Date(e.at).toISOString();
      when.textContent = fmt.format(e.at);
      const kind = document.createElement('span');
      kind.className = 'witch-past-kind';
      const esp = SPREAD_BY_ID.get(e.spread) || SPREADS.find((x) => x.positions.length === e.cards.length) || SPREADS[1];
      kind.textContent = esp.name + (e.full && esp.id === 'celtic' ? ' · full moon' : '');
      if (e.midnight) kind.textContent += ' · at midnight';
      const who = SITE_BY_ID.get(e.site);
      if (who) kind.textContent += ` · ${who.where}`;
      const status = document.createElement('span');
      const state = e.outcome === 'true' ? (e.bonus ? ['true', 'Came true ✦ and the bonus stop'] : ['true', 'Came true ✓'])
        : e.outcome === 'aside' ? ['aside', 'Set aside for a new reading'] : e.at === current ? ['open', 'Still waiting… go!'] : ['aside', 'Never finished'];
      status.className = `witch-past-status ${state[0]}`;
      status.textContent = state[1];
      top.append(when, kind, status);
      li.append(top);

      const row = document.createElement('div');
      row.className = `witch-past-cards${e.cards.length > 3 ? ' celtic' : ''}`;
      const labels = esp.positions;
      e.cards.forEach(([id, rev], i) => {
        const card = TAROT_BY_ID.get(id);
        if (!card) return;
        const fig = this.cardFigure('tarot', card, { rev: !!rev, small: true, label: e.cards.length > 3 ? '' : labels[i] });
        fig.title = `${labels[i]}: ${card.name}${rev ? ', reversed' : ''} — ${rev ? card.rev : card.up}`;
        row.append(fig);
      });
      li.append(row);

      const oracle = ORACLE_BY_ID.get(e.oracle);
      const lines = document.createElement('div');
      lines.className = 'witch-past-lines';
      if (oracle) { const o = document.createElement('p'); o.innerHTML = '<b>🜁 </b>'; o.append(`${oracle.name}: “${oracle.message}”`); lines.append(o); }
      if (e.peeks?.length) {
        const pk = document.createElement('p');
        pk.textContent = 'Peeked: ' + e.peeks.map(([id, rev, which]) => `${TAROT_BY_ID.get(id)?.name}${rev ? ' (reversed)' : ''} ${which === 'top' ? 'on top' : 'at the bottom'}`).join(', ');
        lines.append(pk);
      }
      if (e.guidance) {
        const g = GUIDANCE_BY_ID.get(e.guidance);
        if (g) { const gp = document.createElement('p'); gp.className = 'witch-past-guide'; gp.textContent = `Guidance (${g.deckName}): ${g.name}, “${g.message || g.reading}”`; lines.append(gp); }
      }
      if (e.loteria) {
        const lot = LOTERIA_BY_ID.get(e.loteria);
        if (lot) { const l = document.createElement('p'); l.className = 'witch-past-lot'; l.textContent = `¡Lotería! ${lot.n} · ${lot.name}: “${lot.verse}”`; lines.append(l); }
      }
      if (e.cats > 0) { const c = document.createElement('p'); c.className = 'witch-past-cats'; c.textContent = `🐈‍⬛ ${e.cats} cat${e.cats === 1 ? '' : 's'} started following you`; lines.append(c); }
      li.append(lines);
      list.append(li);
    }
    book.append(list);
  }

  // ---------------------------------------------------------------------------------------------------------------
  // the errand
  // ---------------------------------------------------------------------------------------------------------------
  questPlace() {
    const q = this.state.quest;
    if (!q || q.done) return null;
    return q.stage === 'bonus' ? placeAt(q.bonus.place) : placeAt(q.place);
  }

  drawQuest(force = false) {
    const q = this.state.quest, place = this.questPlace();
    if (!place) { this.questEl.hidden = true; this.lastQuestText = ''; return; }
    const p = this.cm.getActiveEntity?.()?.position || this.cm.entities.person.position;
    const d = placeDistance(p, place);
    const what = q.stage === 'bonus' ? `✶ ${place.name} · ${fmtDistance(d)} · ${TAROT_BY_ID.get(q.bonus.card).name}` : `🜁 ${ORACLE_BY_ID.get(q.oracle).name} · ${fmtDistance(d)}`;
    if (what === this.lastQuestText && !force) return;
    this.lastQuestText = what;
    this.questEl.textContent = what;
    this.questEl.hidden = false;
  }

  arrive() {
    const q = this.state.quest;
    if (q.stage === 'oracle') {
      const oracle = ORACLE_BY_ID.get(q.oracle);
      const before = new Set(this.state.tarot);
      this.state.tarot = [...new Set([...this.state.tarot, ...q.cards, ...q.peeks])];
      this.state.oracle = [...new Set([...this.state.oracle, q.oracle])];
      const fresh = this.state.tarot.filter((id) => !before.has(id)).length;
      this.notice(`“${oracle.closing}” — the reading came true${fresh ? `: ${fresh} new card${fresh === 1 ? '' : 's'} in your grimoire` : ''}.`, 6);
      this.sound('arrive');
      log(`[witch] arrived for ${oracle.name}; grimoire ${this.state.tarot.length} tarot, ${this.state.oracle.length} oracle`);
      const e = this.entryOf(q.at);
      if (e) e.outcome = 'true';
      if (q.bonus) q.stage = 'bonus';
      else q.done = true;
    } else {
      const e = this.entryOf(q.at);
      if (e) e.bonus = true;
      this.notice(`“${MAJOR_STOPS[q.bonus.place] || 'The reading is whole.'}” — ${TAROT_BY_ID.get(q.bonus.card).name}’s stop.`, 6);
      this.sound('arrive');
      q.done = true;
    }
    this.persist();
    this.drawQuest(true);
  }

  findFairy() {
    this.state.oracle = [...new Set([...this.state.oracle, 'fae'])];
    this.persist();
    this.fairy.visible = false;
    this.notice(`A secret card behind the tiny door — The Fae: “${FAE.message}”`, 6);
    this.sound('fae');
    log('[witch] found the fairy door: The Fae');
  }

  // ---------------------------------------------------------------------------------------------------------------
  // each frame
  // ---------------------------------------------------------------------------------------------------------------
  checkMoon() {
    this.moonPhase = this.eggs.has('full') ? 0.5 : this.eggs.has('new') ? 0 : moonAge();
    this.newMoon = this.moonPhase < 0.025 || this.moonPhase > 0.975;
    for (const t of this.tables) {
      t.her.visible = !this.newMoon;
      for (const c of t.cats) c.visible = !this.newMoon && !(c.userData.cat.mob < this.state.mob);
      t.note.visible = this.newMoon;
      t.muertos.visible = isMuertos(this.eggs) && !this.newMoon;
    }
  }

  update(dt) {
    this.t += dt;
    if (!this.placed) this.place();
    const cm = this.cm, foot = cm.entities.person.position;
    const p = cm.getActiveEntity?.()?.position || foot;
    if ((this.moonCheck -= dt) <= 0) { this.moonCheck = 60; this.checkMoon(); }
    if (this.gutter > 0) this.gutter -= dt;
    for (const t of this.tables) {
      const near = distTo(p, t.site.table) < 500;
      t.group.visible = near;
      if (near) this.animate(t, dt, foot);
      if (t.site.greet && cm.activeMode === 'person' && !this.newMoon) {
        const d = distTo(foot, t.site.table);
        if (d < 8 && !t.greeted) { t.greeted = true; this.notice(t.site.greet, 5); } else if (d > 40) t.greeted = false;
      }
    }

    // the block M: step on it and she calls out
    if (cm.activeMode === 'person') {
      const onM = distTo(foot, DIAG_M) < DIAG_M.r;
      if (onM && !this.onM) {
        this.mStepAt = performance.now();
        if (!this.newMoon && distTo(foot, TABLE) < 40 && performance.now() - this.mWarnedAt > 20e3) { // (the Diag's witch)
          this.mWarnedAt = performance.now();
          this.notice('“¡Ay, no! You stepped on the M. You’ll fail your first blue book.”', 4);
          log('[witch] the player stepped on the block M');
        }
      }
      this.onM = onM;
    }

    // walked off from the table: the reading put away
    if (this.choosing && !this.choosing.pocket && (cm.activeMode !== 'person' || distTo(foot, this.choosing.site.table) > LEAVE)) this.cancelChooser();
    // (a pocket reading has no table to walk away from: it stays until it's closed, or the next)
    const rt = this.reading?.table, at = rt?.site.table;
    if (this.panelOpen && !rt?.pocket && (cm.activeMode !== 'person' || !at || distTo(foot, at) > LEAVE)) this.closePanel();
    if (this.reading && !rt.pocket && !this.panelOpen && distTo(foot, at) > 30) { this.hideSpread(rt); this.reading = null; }

    // the errand: four times a second
    if ((this.tick -= dt) <= 0) {
      this.tick = 0.25;
      const q = this.state.quest, place = this.questPlace();
      if (place && arrivedAt(p, place)) this.arrive();
      this.drawQuest();
      // (the door stays out after the errand's done too: it stands inside Main St's arrival, so walking up to it
      // finishes the errand first)
      const fairyOn = q && q.oracle === 'fairy' && !this.state.oracle.includes('fae');
      this.fairy.visible = !!fairyOn;
      if (fairyOn && cm.activeMode === 'person' && distTo(foot, FAIRY_DOOR) < 1.6) this.findFairy();
    }
    if (this.fairy.visible) this.fairyGlow.material.opacity = 0.08 + Math.sin(this.t * 3) * 0.05;
    if (this.mobCats.length) this.follow(dt, p, cm.activeMode !== 'person');
  }

  // the mob: a cat for each one following (state.mob), built when it joins; the Diag's own leave her grass
  syncMob() {
    while (this.mobCats.length < this.state.mob) {
      const i = this.mobCats.length;
      const { cat, tail } = buildCat(MOB_CATS[i]);
      cat.visible = false; // (until follow() has put it by you)
      this.mob.add(cat);
      // each to her own spot round you: a ring, the golden angle apart, further out the more there are
      this.mobCats.push({ cat, tail, angle: i * 2.39996, r: 1.3 + (i % 4) * 0.55, seed: i * 1.7, placed: false });
    }
    const diag = this.tables[0];
    for (const c of diag.cats) if (c.userData.cat.mob < this.state.mob) c.visible = false;
  }

  // each frame: the cats trot to their spots round you (wider round a car), turn to face where they're going, and sit
  // when they're there. Left far behind (you drove off) they turn up beside you again, as cats do
  follow(dt, p, inCar) {
    const spread = inCar ? 2.4 : 1;
    for (const m of this.mobCats) {
      const tx = p.x + Math.sin(m.angle) * m.r * spread, tz = p.z + Math.cos(m.angle) * m.r * spread;
      const c = m.cat.position;
      let dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz);
      if (!m.placed || d > 40) {
        c.x = tx - Math.sin(m.angle) * 4; c.z = tz - Math.cos(m.angle) * 4; // a few steps out, so she trots in
        m.placed = true;
        dx = tx - c.x; dz = tz - c.z; d = Math.hypot(dx, dz);
      }
      const running = d > 0.25;
      if (running) {
        const step = Math.min(d, (inCar ? 14 : 4.5 + d * 0.8) * dt);
        c.x += (dx / d) * step; c.z += (dz / d) * step;
        m.cat.rotation.y = Math.atan2(dx, dz);
      } else {
        const want = Math.atan2(p.x - c.x, p.z - c.z); // sat, watching you
        m.cat.rotation.y += Math.atan2(Math.sin(want - m.cat.rotation.y), Math.cos(want - m.cat.rotation.y)) * Math.min(1, dt * 2);
      }
      const gy = groundHeight(c.x, c.z);
      c.y = (Number.isFinite(gy) ? gy + LIFT.lawn : p.y) + (running ? Math.abs(Math.sin(this.t * 14 + m.seed)) * 0.05 : 0);
      m.tail.rotation.y = Math.sin(this.t * (running ? 6 : 1.1) + m.seed) * 0.3;
      m.cat.visible = true;
    }
    this.mob.updateMatrixWorld(true);
  }

  // one table up close: candles flickering (guttering when Death comes at midnight), the brew, the ball, her head
  // following the player, the cat's tail, the papel picado
  animate(t, dt, foot) {
    const time = this.t;
    const low = this.gutter > 0 && t === this.gutterTable ? 0.25 + Math.abs(Math.sin(time * 23)) * 0.35 : 1;
    for (const f of t.flames) {
      const k = low * (0.85 + Math.sin(time * 9 + f.seed) * 0.08 + Math.sin(time * 23 + f.seed * 3) * 0.06);
      f.flame.scale.set(1, k, 1);
      f.flame.position.y = f.y + (k - 1) * 0.02;
      f.halo.scale.setScalar(0.6 + k * 0.5);
    }
    t.brew.scale.y = 1 + Math.sin(time * 1.3) * 0.08;
    t.ball.rotation.y = time * 0.4;
    t.her.rotation.z = Math.sin(time * 0.7) * 0.025;
    const local = t.group.worldToLocal(new THREE.Vector3(foot.x, t.group.position.y + 1.5, foot.z));
    const want = Math.max(-0.7, Math.min(0.7, Math.atan2(local.x, local.z + 0.88)));
    t.head.rotation.y += (want - t.head.rotation.y) * Math.min(1, dt * 3);
    t.tails.forEach((tail, i) => { tail.rotation.y = Math.sin(time * 1.1 + i * 1.7) * 0.25; });
    if (t.muertos.visible) for (const { flag, seed } of t.picado) flag.rotation.x = Math.sin(time * 2 + seed) * 0.25;
    // (the candles, her head and the cat's tail moved: see place())
    t.group.updateMatrixWorld(true);
  }

  get audio() { return this.audioOf(); }

  ringTower() {
    const a = this.audio, at = BELL_TOWER.at;
    if (!a?.enabled || !a.context || !at) return;
    // thirteen strokes: no clock strikes thirteen
    a.emit?.('bells', { id: 'burton', x: at.x, y: at.y, z: at.z, seed: 13 }, { quarter: 0, strikes: 13, seed: 13, priority: true });
    log('[witch] The Tower drawn: Burton Tower tolls thirteen');
  }

  // her sounds, made on the game's own Web Audio (through its mix, so muting mutes her)
  sound(kind) {
    const a = this.audio, ctx = a?.context, out = a?.mix;
    if (!a?.enabled || !ctx || !out) return;
    const now = ctx.currentTime;
    const tone = (freq, at, len, type = 'sine', vol = 0.12) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(0, now + at); g.gain.linearRampToValueAtTime(vol, now + at + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, now + at + len);
      o.connect(g).connect(out); o.start(now + at); o.stop(now + at + len + 0.05);
    };
    const riffle = (at, len, vol = 0.18) => {
      const n = Math.floor(ctx.sampleRate * len), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (Math.random() < 0.3 ? 1 : 0.2) * (1 - i / n);
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = buf; f.type = 'bandpass'; f.frequency.value = 3200; f.Q.value = 0.8; g.gain.value = vol;
      s.connect(f).connect(g).connect(out); s.start(now + at);
    };
    switch (kind) {
      case 'shuffle': for (let i = 0; i < 5; i++) riffle(i * 0.22, 0.16); break;
      case 'deal': [0, 0.35, 0.7].forEach((t, i) => { riffle(t, 0.05, 0.12); tone([659, 784, 988][i], t + 0.05, 1.4, 'sine', 0.06); }); break;
      case 'chime': tone(1318, 0, 1.2, 'sine', 0.06); tone(1976, 0.05, 0.9, 'sine', 0.03); break;
      case 'arrive': [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.12, 1.8, 'triangle', 0.06)); break;
      case 'hiss': riffle(0, 0.5, 0.1); break;
      // the cats, joining: a few meows, each a little sweep up and down
      case 'meow': [0, 0.28, 0.5].forEach((at, i) => {
        const o = ctx.createOscillator(), g = ctx.createGain(), f0 = 520 + i * 90;
        o.type = 'triangle';
        o.frequency.setValueAtTime(f0, now + at); o.frequency.linearRampToValueAtTime(f0 * 1.5, now + at + 0.12); o.frequency.linearRampToValueAtTime(f0 * 0.8, now + at + 0.34);
        g.gain.setValueAtTime(0, now + at); g.gain.linearRampToValueAtTime(0.05, now + at + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, now + at + 0.36);
        o.connect(g).connect(out); o.start(now + at); o.stop(now + at + 0.4);
      }); break;
      case 'fae': [1568, 2093, 2637, 3136].forEach((f, i) => tone(f, i * 0.07, 0.6, 'sine', 0.04)); break;
      // a little marimba run, for ¡Lotería!
      case 'loteria': [392, 494, 587, 784, 587, 784].forEach((f, i) => { tone(f, i * 0.11, 0.35, 'triangle', 0.09); tone(f * 4, i * 0.11, 0.08, 'sine', 0.02); }); break;
    }
  }

  // ---------------------------------------------------------------------------------------------------------------
  // keys: while her panel or the grimoire is up, T, B, G, F and Escape are hers
  // ---------------------------------------------------------------------------------------------------------------
  key(e) {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || isTypingInField(e) || this.blocked()) return;
    const take = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (this.choosing) {
      const n = /^Digit([1-9])$/.exec(e.code)?.[1];
      if (n && SPREADS[n - 1]) { take(); this.choose('spread', SPREADS[n - 1].id); }
      else if (e.code === 'KeyF' || e.code === 'Enter' || e.code === 'KeyK') { take(); this.confirmChoice(); }
      else if (e.code === 'Escape') { take(); this.cancelChooser(); }
      return;
    }
    if (this.grimoireOpen) {
      if (e.code === 'Escape' || e.code === 'KeyG' || e.code === 'KeyF') { take(); this.closeGrimoire(); }
      else if (e.code === 'KeyP') { take(); this.grimoireTab = this.grimoireTab === 'past' ? 'cards' : 'past'; this.renderGrimoire(); }
      return;
    }
    if (this.panelOpen) {
      if (e.code === 'KeyT') { take(); this.peek('top'); }
      else if (e.code === 'KeyB') { take(); this.peek('bottom'); }
      else if (e.code === 'KeyG') { take(); this.openGrimoire('cards'); }
      else if (e.code === 'KeyP') { take(); this.openGrimoire('past'); }
      else if (e.code === 'KeyY' && this.reading?.vibe) { take(); this.takeVibe(); }
      else if (e.code === 'Escape' || e.code === 'KeyF' || e.code === 'Enter' || e.code === 'KeyK') { take(); this.closePanel(); }
      return;
    }
    // K pulls cards anywhere, on foot or at the wheel
    if (e.code === 'KeyK') { take(); this.pullCards(); return; }
    // on foot, G opens the grimoire once there's something in it (in a car G is the tow's)
    const cm = this.cm, has = this.state.tarot.length || this.state.oracle.length || this.state.loteria.length;
    if (e.code === 'KeyG' && cm.activeMode === 'person' && (has || this.near())) { take(); this.openGrimoire(); }
  }

  persist() {
    const { tarot, oracle, loteria, guidance, quest, wolverine, readings, history, choice, mob } = this.state;
    save('witch', { tarot, oracle, loteria, guidance, quest, wolverine, readings, history, choice, mob });
  }

  dispose() {
    clearTimeout(this.dealTimer); clearTimeout(this.flipTimer);
    window.removeEventListener('keydown', this.onKey, true);
    for (const t of this.tables) { t.group.removeFromParent(); t.group.traverse((o) => { o.geometry?.dispose(); }); }
    this.fairy.removeFromParent();
    this.fairy.traverse((o) => { o.geometry?.dispose(); });
    this.mob.removeFromParent();
    this.mob.traverse((o) => { o.geometry?.dispose(); });
    this.panel.remove(); this.grimoire.remove(); this.questEl.remove(); this.pocketButton?.remove();
  }
}

export { Witch, TABLE as WITCH_TABLE, SITES as WITCH_SITES, POCKET as WITCH_POCKET, placeAt as witchPlaceAt, EXTRA_PLACES as WITCH_EXTRA_PLACES };
