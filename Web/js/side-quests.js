// Errands around town and what you carry, in the city (made in main.js, like golf and fishing). The rules are
// side-quests-core.js's; this draws them in the world and passes on what's done: a maize beacon where an errand is given,
// the things to collect floating and turning where they lie, and a blue beam over where the followed row wants you next
// (game-panel.js target). J at a beacon takes its errand, and \\ uses what's in the bag. The panel and the card they're
// shown in are game-panel.js's, with everything else there is to do.
// Kept with Lamp's save() as 'sideQuests'.
import * as THREE from 'three/webgpu';
import { hot, save, load } from '../lamp-game.js';
import { TELEPORT_LOCATIONS } from './city-config.js';
import { QuestBook, ITEMS } from './side-quests-core.js';
import { report } from './game-events.js';

// The places the quests name: each a few metres on from its teleport arrival (city-config.js), which stands on open,
// reachable ground facing the place, so a beacon or a thing to pick up is in view on arriving, not underfoot
const PLACE_NAMES = {
  library: 'District Library', diag: 'The Diag', hill: 'Hill Auditorium', nickels: 'Nickels Arcade',
  kerrytown: 'Kerrytown', market: 'Farmers Market', union: 'Michigan Union', burton: 'Burton Tower',
  stadium: 'The Big House', amtrak: 'Amtrak Station', cascades: 'Argo Cascades', arb: 'The Arb', gallup: 'Gallup Park'
};
export function questPlaces() {
  const out = {};
  for (const [id, name] of Object.entries(PLACE_NAMES)) {
    const t = TELEPORT_LOCATIONS[id];
    if (t) out[id] = { x: t.x + Math.sin(t.heading || 0) * AHEAD, z: t.z + Math.cos(t.heading || 0) * AHEAD, name };
  }
  return out;
}

const AHEAD = 6;
const MAIZE = 0xffcb05, BLUE = 0x4aa8ff;
const ITEM_COLORS = { book: 0xb03a2e, crate: 0x9a6a3a };
const SAVE_KEY = 'sideQuests';

export class SideQuests {
  // scene; cm: the controller manager (its active entity, and `walkBoost` for coffee); camera: the view, whose beams
  // fade as it's in them; groundHeight(x, z); notice(text, secs); chime(pos): a sound for an errand done; blocked(e):
  // the keys aren't ours (typing, the full map); pay(n, why): a reward into the wallet, answering what it came to
  constructor({ scene, cm, camera = null, groundHeight, notice, chime = () => {}, blocked = () => false, pay = (n) => n }) {
    this.scene = scene;
    this.cm = cm;
    this.camera = camera;
    this.groundHeight = groundHeight;
    this.notice = notice;
    this.chime = chime;
    this.blocked = blocked;
    this.pay = pay;
    // where the card's followed row wants the player (game-panel.js target), for the beam there; and the panel told of a
    // change (main.js sets both once the panel's made)
    this.target = () => null;
    this.onChange = () => {};
    this.places = questPlaces();
    // (a save that can't be read at all starts the quests over rather than stopping the city)
    try { this.book = QuestBook.fromJSON(this.places, load(SAVE_KEY)); } catch { this.book = new QuestBook(this.places); }
    this.group = new THREE.Group();
    this.group.name = 'side-quests';
    scene.add(this.group);
    this.markers = new Map(); // key → { obj, x, z, spin }
    this.drawnAt = 0;
    this.groundIn = 0;
    this.notices = []; // [text, secs]: shown one after another, so two at once aren't lost
    this.noticeIn = 0;
    this.boostLeft = 0;
    this.selected = null; // the item U uses, last picked in the bag
    this.offers = [];
    this.pos = { x: 0, z: 0 };
    this.makeLooks();
    this.syncMarkers();
    this.listening = new AbortController();
    window.addEventListener('keydown', (e) => this.onKey(e), { signal: this.listening.signal });
  }

  // gone with this copy of the code (main.js dispose, on a live change): its things out of the scene, its keys let go,
  // and the walk back to its own pace
  dispose() {
    this.listening.abort();
    this.group.removeFromParent();
    for (const g of Object.values(this.geo)) g.dispose();
    for (const m of Object.values(this.mat)) m.dispose();
    this.cm.walkBoost = 1;
  }

  makeLooks() {
    const beam = (color, opacity) => new THREE.MeshBasicNodeMaterial({ color, transparent: true, opacity, depthWrite: false, fog: false });
    const solid = (color) => new THREE.MeshBasicNodeMaterial({ color });
    this.mat = {
      giverBeam: beam(MAIZE, 0.28), giver: solid(MAIZE),
      targetBeam: beam(BLUE, 0.3), pickupBeam: beam(BLUE, 0.22),
      book: solid(ITEM_COLORS.book), crate: solid(ITEM_COLORS.crate)
    };
    this.geo = {
      beam: new THREE.CylinderGeometry(0.7, 0.7, 60, 12, 1, true).translate(0, 30, 0),
      thinBeam: new THREE.CylinderGeometry(0.25, 0.25, 14, 8, 1, true).translate(0, 7, 0),
      gem: new THREE.OctahedronGeometry(0.9),
      book: new THREE.BoxGeometry(0.55, 0.18, 0.75),
      crate: new THREE.BoxGeometry(0.9, 0.6, 0.6)
    };
  }

  // the markers drawn for the book as it stands: made for what's new, dropped for what's gone
  syncMarkers() {
    const want = new Map();
    for (const g of this.book.giversShown()) want.set(`giver:${g.id}`, { kind: 'giver', x: g.x, z: g.z });
    for (const p of this.book.pickupsShown()) want.set(`pickup:${p.id}`, { kind: 'pickup', item: p.item, x: p.x, z: p.z });
    const t = this.target();
    // (a pickup has its own beam: the target's only for a place)
    if (t && !this.book.pickupsShown().some((p) => p.x === t.x && p.z === t.z)) want.set(`target:${Math.round(t.x)},${Math.round(t.z)}`, { kind: 'target', x: t.x, z: t.z });
    for (const [key, m] of this.markers) {
      if (want.has(key)) continue;
      this.group.remove(m.obj);
      this.markers.delete(key);
    }
    for (const [key, w] of want) {
      if (this.markers.has(key)) continue;
      const obj = new THREE.Group(), y = this.groundHeight(w.x, w.z);
      let spin = null, beam = null;
      if (w.kind === 'giver') {
        obj.add(beam = new THREE.Mesh(this.geo.beam, this.mat.giverBeam));
        spin = new THREE.Mesh(this.geo.gem, this.mat.giver);
        spin.position.y = 3.2;
        obj.add(spin);
      } else if (w.kind === 'pickup') {
        obj.add(beam = new THREE.Mesh(this.geo.thinBeam, this.mat.pickupBeam));
        spin = new THREE.Mesh(this.geo[w.item] || this.geo.crate, this.mat[w.item] || this.mat.crate);
        spin.position.y = 1.2;
        obj.add(spin);
      } else obj.add(beam = new THREE.Mesh(this.geo.beam, this.mat.targetBeam));
      obj.position.set(w.x, y, w.z);
      this.group.add(obj);
      this.markers.set(key, { obj, x: w.x, z: w.z, spin, beam });
    }
  }

  // each frame: the markers turn, queued notices come up, and the rules run for where the player is
  update(dt, now) {
    const ent = this.cm.getActiveEntity();
    if (!ent) return;
    const p = ent.position, t = now / 1000;
    for (const m of this.markers.values()) if (m.spin) { m.spin.rotation.y = t * 1.6; m.spin.position.y = (m.spin.geometry === this.geo.gem ? 3.2 : 1.2) + Math.sin(t * 2.2) * 0.18; }
    // (a beam with the camera all but inside it is a sheet of colour across half the view: gone until the camera's
    // a few metres off. The Diag has a giver among the witch, the shrine and the block M: student-features)
    const cam = this.camera?.position;
    for (const m of this.markers.values()) if (m.beam) m.beam.visible = m.spin ? (m.spin.visible = !cam || Math.hypot(cam.x - m.x, cam.z - m.z) > 6) : !cam || Math.hypot(cam.x - m.x, cam.z - m.z) > 6;
    if (this.boostLeft > 0 && (this.boostLeft -= dt) <= 0) { this.cm.walkBoost = 1; this.say('The coffee wore off', 1.6); }
    // the ground streams in after the markers are made: set them on it again now and then
    if ((this.groundIn -= dt) <= 0) {
      this.groundIn = 2;
      for (const m of this.markers.values()) m.obj.position.y = this.groundHeight(m.x, m.z);
    }
    if (this.noticeIn > 0) this.noticeIn -= dt;
    if (this.notices.length && this.noticeIn <= 0) {
      const [text, secs] = this.notices.shift();
      this.notice(text, secs);
      this.noticeIn = secs;
    }
    // the rules each frame (a car at speed can't pass over a pickup between looks), with no change most frames
    this.pos.x = p.x; this.pos.z = p.z;
    // (flying over something isn't reaching it)
    const canPick = p.y - this.groundHeight(p.x, p.z) < 6;
    this.handle(this.book.update(this.pos, canPick));
    // the offers and the markers four times a second, by the clock
    const clock = performance.now();
    if (clock - this.drawnAt < 250) return;
    this.drawnAt = clock;
    this.offers = this.book.offersAt(this.pos);
    // (the beam goes to whichever place is nearest now, as the card's arrow does)
    this.syncMarkers();
  }

  // what happened, told: a notice each, saved, and the markers and panels drawn again
  handle(events) {
    if (!events.length) return;
    const say = (text, secs) => this.say(text, secs);
    for (const e of events) {
      const it = ITEMS[e.item];
      if (e.type === 'accepted') say(`Taken: ${e.quest.title}`, 2.4);
      else if (e.type === 'locked') say(e.why, 2);
      else if (e.type === 'picked') say(`${it.icon} Picked up ${it.name}${e.left ? ` · ${e.left} to go` : ''}`, 2);
      else if (e.type === 'delivered') say(`Delivered to ${e.place}`, 2);
      else if (e.type === 'marked') say(`${e.place} visited${e.left ? ` · ${e.left} to go` : ''}`, 2);
      else if (e.type === 'photo') say(e.place ? `📷 Photo of ${e.place}${e.left ? ` · ${e.left} to go` : ''}` : 'Nothing here for the Photo Tour', 2);
      else if (e.type === 'step') say(e.text, 2.6);
      else if (e.type === 'boost') {
        // (a second cup adds its time to what's left of the first)
        this.cm.walkBoost = 1.5;
        this.boostLeft = Math.max(0, this.boostLeft) + e.secs;
        say(`☕ Quicker feet for ${Math.round(this.boostLeft)} s`, 2);
      }
      else if (e.type === 'completed') {
        const got = Object.entries(e.reward.items || {}).map(([k, n]) => `${ITEMS[k].icon} ${ITEMS[k].name}${n > 1 ? ` ×${n}` : ''}`);
        const cash = e.reward.cash ? this.pay(e.reward.cash, e.quest.title) : 0;
        say(`${e.quest.title}: done${cash ? ` · +$${cash}` : ''}${got.length ? ` · ${got.join(', ')}` : ''}`, 4);
        this.chime(this.cm.getActiveEntity()?.position);
        report('errands', { quest: e.quest.id });
      }
    }
    save(SAVE_KEY, this.book);
    // (a quest just taken is no longer on offer here)
    this.offers = this.book.offersAt(this.here());
    this.syncMarkers();
    this.onChange();
  }

  // a notice now, or after the ones before it have had their time
  say(text, secs) {
    if (this.noticeIn > 0 || this.notices.length) this.notices.push([text, secs]);
    else { this.notice(text, secs); this.noticeIn = secs; }
  }

  // where the player is right now (a key can come before the next frame's look)
  here() {
    const p = this.cm.getActiveEntity()?.position;
    if (p) { this.pos.x = p.x; this.pos.z = p.z; }
    return this.pos;
  }

  accept(id) { this.handle(this.book.accept(id, this.here())); }

  // something found outside the quests (the Diag postcard), into the bag: once
  give(item) {
    if (!ITEMS[item] || this.book.has(item)) return;
    this.book.add(item, 1);
    save(SAVE_KEY, this.book);
    this.onChange();
  }

  // \\: the item picked in the bag, or else the camera while a Photo Tour wants photos, or else a coffee
  useItem(item = this.usable()) {
    if (!item) { this.say('Nothing in your bag to use', 1.6); return; }
    // (coffee quickens the walk: not drunk at the wheel, where it would do nothing)
    if (ITEMS[item].use === 'drink' && this.cm.activeMode !== 'person') { this.say('Get out to drink your coffee', 1.8); return; }
    this.handle(this.book.use(item, this.here()));
  }
  usable() {
    const has = (k) => this.book.has(k) && ITEMS[k].use;
    if (this.selected && has(this.selected)) return this.selected;
    const photo = this.book.active.some((a) => this.book.quest(a.id).steps[a.step].kind === 'photo');
    if (photo && has('camera')) return 'camera';
    return ['coffee', 'camera'].find(has) || null;
  }

  // J where somebody's asking takes the first errand they have (true when it did: main.js's J opens the list otherwise)
  takeOffer() {
    this.offers = this.book.offersAt(this.here());
    const offer = this.offers.find((o) => !o.locked);
    if (offer) this.accept(offer.quest.id);
    return !!offer;
  }
  onKey(e) {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || this.blocked(e)) return;
    if (e.code === 'Backslash') this.useItem();
  }

  // the errands under way, as rows for the card and the list (game-panel.js)
  rows() {
    const b = this.book;
    return b.active.map((a) => {
      const q = b.quest(a.id);
      return { id: `sq:${a.id}`, errand: a.id, kicker: `Errand, ${b.progress(a)}`, title: q.title, step: q.steps[a.step].text };
    });
  }
  track(id) { this.book.tracked = id; save(SAVE_KEY, this.book); }
  // a new game: nothing taken, nothing carried
  reset() { this.book = new QuestBook(this.places); this.selected = null; this.boostLeft = 0; this.cm.walkBoost = 1; save(SAVE_KEY, this.book); this.syncMarkers(); this.onChange(); }
}

hot(import.meta).accept();
