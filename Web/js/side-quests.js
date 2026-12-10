// Side quests and the inventory, in the city (made in main.js, like golf and fishing). The rules are
// side-quests-core.js's; this draws them: a maize beacon where a quest is given, the things to collect floating and
// turning where they lie, a blue beam over where the tracked quest wants you next, a tracker under the toolbar
// (the quest, its step, and how far and which way), the journal (J) and the bag (I), and U to use an item.
// Kept with Lamp's save() as 'sideQuests'.
import * as THREE from 'three/webgpu';
import { save, load } from '../lamp-game.js';
import { TELEPORT_LOCATIONS } from './city-config.js';
import { QuestBook, ITEMS } from './side-quests-core.js';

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
const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class SideQuests {
  // scene; cm: the controller manager (its active entity, and `walkBoost` for coffee); groundHeight(x, z);
  // notice(text, secs); chime(pos): a sound for a quest done; blocked(e): the keys aren't ours (typing, the full map)
  constructor({ scene, cm, groundHeight, notice, chime = () => {}, blocked = () => false }) {
    this.scene = scene;
    this.cm = cm;
    this.groundHeight = groundHeight;
    this.notice = notice;
    this.chime = chime;
    this.blocked = blocked;
    this.places = questPlaces();
    this.book = QuestBook.fromJSON(this.places, load(SAVE_KEY));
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
    this.makeHud();
    this.syncMarkers();
    window.addEventListener('keydown', (e) => this.onKey(e));
  }

  makeLooks() {
    const beam = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, fog: false });
    this.mat = {
      giverBeam: beam(MAIZE, 0.28), giver: new THREE.MeshBasicMaterial({ color: MAIZE }),
      targetBeam: beam(BLUE, 0.3), pickupBeam: beam(BLUE, 0.22),
      book: new THREE.MeshBasicMaterial({ color: ITEM_COLORS.book }), crate: new THREE.MeshBasicMaterial({ color: ITEM_COLORS.crate })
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
    const t = this.book.target(this.pos);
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
      let spin = null;
      if (w.kind === 'giver') {
        obj.add(new THREE.Mesh(this.geo.beam, this.mat.giverBeam));
        spin = new THREE.Mesh(this.geo.gem, this.mat.giver);
        spin.position.y = 3.2;
        obj.add(spin);
      } else if (w.kind === 'pickup') {
        obj.add(new THREE.Mesh(this.geo.thinBeam, this.mat.pickupBeam));
        spin = new THREE.Mesh(this.geo[w.item] || this.geo.crate, this.mat[w.item] || this.mat.crate);
        spin.position.y = 1.2;
        obj.add(spin);
      } else obj.add(new THREE.Mesh(this.geo.beam, this.mat.targetBeam));
      obj.position.set(w.x, y, w.z);
      this.group.add(obj);
      this.markers.set(key, { obj, x: w.x, z: w.z, spin });
    }
  }

  // each frame: the markers turn, queued notices come up, and the rules run for where the player is
  update(dt, now) {
    const ent = this.cm.getActiveEntity();
    if (!ent) return;
    const p = ent.position, t = now / 1000;
    for (const m of this.markers.values()) if (m.spin) { m.spin.rotation.y = t * 1.6; m.spin.position.y = (m.spin.geometry === this.geo.gem ? 3.2 : 1.2) + Math.sin(t * 2.2) * 0.18; }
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
    // the offers and the tracker four times a second, by the clock
    const clock = performance.now();
    if (clock - this.drawnAt < 250) return;
    this.drawnAt = clock;
    this.offers = this.book.offersAt(this.pos);
    this.heading = ent.heading;
    this.drawTracker();
    if (this.journalOpen) this.drawJournal();
  }

  // what happened, told: a notice each, saved, and the markers and panels drawn again
  handle(events) {
    if (!events.length) return;
    const say = (text, secs) => this.say(text, secs);
    for (const e of events) {
      const it = ITEMS[e.item];
      if (e.type === 'accepted') say(`Quest accepted: ${e.quest.title}`, 2.4);
      else if (e.type === 'locked') say(e.why, 2);
      else if (e.type === 'picked') say(`${it.icon} Picked up ${it.name}${e.left ? ` · ${e.left} to go` : ''}`, 2);
      else if (e.type === 'delivered') say(`Delivered to ${e.place}`, 2);
      else if (e.type === 'marked') say(`${e.place} visited${e.left ? ` · ${e.left} to go` : ''}`, 2);
      else if (e.type === 'photo') say(e.place ? `📷 Photo of ${e.place}${e.left ? ` · ${e.left} to go` : ''}` : 'Nothing here for the Photo Tour', 2);
      else if (e.type === 'step') say(e.text, 2.6);
      else if (e.type === 'boost') { this.cm.walkBoost = 1.5; this.boostLeft = e.secs; say(`☕ Quicker feet for ${e.secs} s`, 2); }
      else if (e.type === 'completed') {
        const got = Object.entries(e.reward.items || {}).map(([k, n]) => `${ITEMS[k].icon} ${ITEMS[k].name}${n > 1 ? ` ×${n}` : ''}`);
        say(`Quest complete: ${e.quest.title} · +${e.reward.points || 0} pts${got.length ? ` · ${got.join(', ')}` : ''}`, 4);
        this.chime(this.cm.getActiveEntity()?.position);
      }
    }
    save(SAVE_KEY, this.book);
    this.syncMarkers();
    this.drawTracker();
    if (this.journalOpen) this.drawJournal();
    if (this.bagOpen) this.drawBag();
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

  // U: the item picked in the bag, or else the camera while a Photo Tour wants photos, or else a coffee
  useItem(item = this.usable()) {
    if (!item) { this.say('Nothing in your bag to use', 1.6); return; }
    this.handle(this.book.use(item, this.here()));
  }
  usable() {
    const has = (k) => this.book.has(k) && ITEMS[k].use;
    if (this.selected && has(this.selected)) return this.selected;
    const photo = this.book.active.some((a) => this.book.quest(a.id).steps[a.step].kind === 'photo');
    if (photo && has('camera')) return 'camera';
    return ['coffee', 'camera'].find(has) || null;
  }

  onKey(e) {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || this.blocked(e)) return;
    if (e.code === 'KeyJ') {
      // at a giver, J takes the first quest it can give; elsewhere it opens and closes the journal
      this.offers = this.book.offersAt(this.here());
      const offer = this.offers.find((o) => !o.locked);
      if (offer && !this.journalOpen) { this.accept(offer.quest.id); this.openJournal(); } else this.toggleJournal();
    } else if (e.code === 'KeyI') this.toggleBag();
    else if (e.code === 'KeyU') this.useItem();
    else if (e.code === 'Escape' && (this.journalOpen || this.bagOpen)) { this.closePanels(); }
  }

  // The page: the tracker under the toolbar, and the journal and bag panels
  makeHud() {
    this.elHud = document.createElement('div');
    this.elHud.className = 'hud sq-hud';
    this.elTracker = document.createElement('div');
    this.elTracker.className = 'panel sq-tracker';
    this.elHud.appendChild(this.elTracker);
    document.body.appendChild(this.elHud);
    this.elTracker.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      if (b.dataset.act === 'journal') this.toggleJournal();
      else if (b.dataset.act === 'bag') this.toggleBag();
      else if (b.dataset.act === 'accept') { this.accept(b.dataset.id); this.openJournal(); }
    });
    this.elPanel = document.createElement('div');
    this.elPanel.className = 'panel sq-panel';
    this.elPanel.hidden = true;
    document.body.appendChild(this.elPanel);
    this.elPanel.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const { act, id } = b.dataset;
      if (act === 'close') this.closePanels();
      else if (act === 'accept') this.accept(id);
      else if (act === 'track') { this.book.tracked = id; save(SAVE_KEY, this.book); this.syncMarkers(); this.drawTracker(); this.drawJournal(); }
      else if (act === 'use') { this.selected = id; this.useItem(id); }
      else if (act === 'select') { this.selected = id; this.drawBag(); }
      else if (act === 'bag') this.openBag();
      else if (act === 'journal') this.openJournal();
    });
    // (clicks and the wheel on the panels stay on them, not the camera under them)
    for (const ev of ['pointerdown', 'wheel']) this.elPanel.addEventListener(ev, (e) => e.stopPropagation());
    this.elTracker.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.drawTracker();
  }

  drawTracker() {
    const offer = this.offers[0];
    const t = this.book.target(this.pos);
    const a = this.book.active.find((o) => o.id === this.book.tracked) || this.book.active[0];
    let body = '';
    if (offer) {
      body = `<div class="sq-kicker">New quest</div><div class="sq-title">${esc(offer.quest.title)}</div>` +
        (offer.locked ? `<div class="sq-step sq-locked">${esc(offer.locked)}</div>`
          : `<button class="sq-btn sq-primary" data-act="accept" data-id="${offer.quest.id}"><kbd>J</kbd> Accept</button>`);
    } else if (a) {
      const q = this.book.quest(a.id), s = q.steps[a.step];
      body = `<div class="sq-kicker">Quest · ${esc(this.book.progress(a))}</div><div class="sq-title">${esc(q.title)}</div><div class="sq-step">${esc(s.text)}</div>`;
      if (t) body += `<div class="sq-where"><span class="sq-arrow" style="transform:rotate(${this.arrowDeg(t)}deg)">↑</span>${esc(t.label)} · ${this.distText(t.dist)} ${this.compass(t)}</div>`;
    }
    const item = this.usable();
    const foot = `<div class="sq-buttons"><button class="sq-btn" data-act="journal"><kbd>J</kbd> Quests</button><button class="sq-btn" data-act="bag"><kbd>I</kbd> Bag</button>` +
      `${item ? `<span class="sq-use"><kbd>U</kbd> ${ITEMS[item].icon}</span>` : ''}<span class="sq-points">${this.book.points} pts</span></div>`;
    const html = body + foot;
    if (html !== this.trackerHtml) { this.trackerHtml = html; this.elTracker.innerHTML = html; }
  }
  // which way the target is from the way the player faces (heading 0 faces +z; the left key turns it up), for the arrow
  arrowDeg(t) {
    if (!Number.isFinite(this.heading)) return Math.round(Math.atan2(t.x - this.pos.x, -(t.z - this.pos.z)) * 180 / Math.PI);
    const rel = Math.atan2(t.x - this.pos.x, t.z - this.pos.z) - this.heading;
    return Math.round(-Math.atan2(Math.sin(rel), Math.cos(rel)) * 180 / Math.PI);
  }
  compass(t) {
    // (north is -z, east +x)
    const a = Math.atan2(t.x - this.pos.x, -(t.z - this.pos.z));
    return COMPASS[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
  }
  distText(m) { return m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`; }

  get journalOpen() { return !this.elPanel.hidden && this.panel === 'journal'; }
  get bagOpen() { return !this.elPanel.hidden && this.panel === 'bag'; }
  openJournal() { this.panel = 'journal'; this.elPanel.hidden = false; this.drawJournal(); }
  openBag() { this.panel = 'bag'; this.elPanel.hidden = false; this.drawBag(); }
  toggleJournal() { if (this.journalOpen) this.closePanels(); else this.openJournal(); }
  toggleBag() { if (this.bagOpen) this.closePanels(); else this.openBag(); }
  closePanels() { this.elPanel.hidden = true; this.panel = null; }

  head(title, other) {
    return `<div class="sq-head"><div class="sq-tabs"><button class="sq-tab${title === 'journal' ? ' on' : ''}" data-act="journal"><kbd>J</kbd> Quests</button>` +
      `<button class="sq-tab${title === 'bag' ? ' on' : ''}" data-act="bag"><kbd>I</kbd> Bag</button></div>` +
      `<span class="sq-points">${this.book.points} pts</span><button class="sq-close" data-act="close" aria-label="Close">×</button></div>${other}`;
  }

  drawJournal() {
    const b = this.book;
    let html = '';
    if (this.offers.length) {
      html += '<div class="sq-section">Here</div>';
      for (const { quest: q, locked } of this.offers) {
        html += `<div class="sq-row"><div><div class="sq-title">${esc(q.title)}</div><div class="sq-step">${esc(q.intro)}</div>` +
          `<div class="sq-reward">Reward: ${this.rewardText(q.reward)}</div></div>` +
          (locked ? `<span class="sq-locked">${esc(locked)}</span>` : `<button class="sq-btn sq-primary" data-act="accept" data-id="${q.id}">Accept</button>`) + '</div>';
      }
    }
    html += '<div class="sq-section">Active</div>';
    if (!b.active.length) html += '<div class="sq-empty">No quests yet. Look for a maize beacon: at the District Library, Kerrytown, the Michigan Union and the Amtrak Station.</div>';
    for (const a of b.active) {
      const q = b.quest(a.id), s = q.steps[a.step], on = a.id === (b.tracked || b.active[0]?.id);
      html += `<div class="sq-row${on ? ' on' : ''}"><div><div class="sq-title">${esc(q.title)} <span class="sq-count">${esc(b.progress(a))}</span></div>` +
        `<div class="sq-step">${esc(s.text)}</div><div class="sq-reward">Reward: ${this.rewardText(q.reward)}</div></div>` +
        (on ? '<span class="sq-tracking">Tracking</span>' : `<button class="sq-btn" data-act="track" data-id="${a.id}">Track</button>`) + '</div>';
    }
    if (b.completed.length) {
      html += '<div class="sq-section">Completed</div>';
      for (const id of b.completed) html += `<div class="sq-row done"><div class="sq-title">✓ ${esc(b.quest(id).title)}</div></div>`;
    }
    this.setPanel(this.head('journal', `<div class="sq-list">${html}</div>`));
  }

  drawBag() {
    const entries = Object.entries(this.book.inventory);
    const pick = this.usable();
    let html = '';
    if (!entries.length) html = '<div class="sq-empty">Your bag is empty. Quests give you things to collect, and rewards to keep.</div>';
    for (const [k, n] of entries) {
      const it = ITEMS[k];
      html += `<div class="sq-row${it.use ? ' usable' : ''}${k === pick ? ' on' : ''}"${it.use ? ` data-act="select" data-id="${k}"` : ''}>` +
        `<span class="sq-icon">${it.icon}</span><div><div class="sq-title">${esc(it.name)} <span class="sq-count">×${n}</span></div>` +
        `<div class="sq-step">${esc(it.about)}</div></div>` +
        (it.use ? `<button class="sq-btn sq-primary" data-act="use" data-id="${k}">${k === pick ? '<kbd>U</kbd> ' : ''}${it.use === 'drink' ? 'Drink' : 'Use'}</button>` : '') + '</div>';
    }
    this.setPanel(this.head('bag', `<div class="sq-list">${html}</div>`));
  }

  setPanel(html) { if (html !== this.panelHtml || this.elPanel.dataset.panel !== this.panel) { this.panelHtml = html; this.elPanel.dataset.panel = this.panel; this.elPanel.innerHTML = html; } }

  rewardText(r) {
    const items = Object.entries(r.items || {}).map(([k, n]) => `${ITEMS[k].icon} ${esc(ITEMS[k].name)}${n > 1 ? ` ×${n}` : ''}`);
    return [`${r.points || 0} pts`, ...items].join(' · ');
  }
}

