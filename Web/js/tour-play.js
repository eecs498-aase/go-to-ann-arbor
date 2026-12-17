// Landmark tours (tour-data.js): pick one from the Tours menu in the toolbar and the GPS route (city-map.js's
// waypoint) leads to its first stop. Coming within ARRIVE metres of a stop's viewpoint, or of the landmark itself,
// chimes, shows a card with the stop's fact for CARD_SECS, and moves the route on to the next stop; the place label
// already offers "T to view" for a flyover there (main.js renderLocation), so the tour adds no camera of its own. The
// last stop ends the tour with its time, and the best time per tour is kept (`tourRecords`).
//
// Any way of getting around counts. A jump across town (a teleport, a click on the full map, keys 1-5 taking the player
// to a mode's start) is seen as a move of over JUMP metres in one frame: the route to the stop is set again, and the
// run still finishes but sets no best time. A route the player clears or sets themselves is left alone; a click on the
// tour's panel under the place sign brings the tour's back.
//
// The tour in progress is saved (`tour`) on start, at each stop, every KEEP_EVERY seconds and when it ends, so closing
// the app keeps it (`resume`, main.js); a change of code while it's played carries it in main.js's snapshot instead.
// No meshes: a panel, a card and the menu's rows in the page, and two distance checks a frame.
import { log, save, load } from '../lamp-game.js';
import { LANDMARKS, TELEPORT_LOCATIONS } from './city-config.js';
import { TOURS } from './tour-data.js';

const ARRIVE = 30; // m from a stop's viewpoint or its landmark that count as reaching it (the map drops its route at 25)
const HOLD = 4; // s after an arrival before the next stop can count (the League and Burton Tower are 34 m apart)
const START_HOLD = 1.5; // s after a start or a resume, so its notice shows before a stop already reached
const CARD_SECS = 8;
const JUMP = 120; // m in one frame: a teleport, not travel
const KEEP_EVERY = 10;
const PANEL_EVERY = 0.25;

const FT = 3.28084, MILE = 1609.344;
// a distance as the HUD gives them: feet to the nearest 10 below 1,000 ft, then miles
function distance(m) {
  const ft = Math.max(10, Math.round((m * FT) / 10) * 10);
  return ft < 1000 ? `${ft} ft` : `${(m / MILE).toFixed(1)} mi`;
}
// 14:32, or 1:02:09 past an hour
function clock(secs) {
  const s = Math.max(0, Math.round(secs)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}
function div(cls, text = '') {
  const d = document.createElement('div');
  d.className = cls;
  d.textContent = text;
  return d;
}

// Each tour's stops found in city-config.js: the route's end (the viewpoint, tx/tz), the landmark's own place (px/pz)
// and its name; and the tour's straight-line length, for the menu
function resolveTour(tour) {
  const stops = [];
  for (const s of tour.stops) {
    const view = TELEPORT_LOCATIONS[s.id];
    const mark = LANDMARKS.find((l) => l.id === s.id && !l.art);
    const name = s.name || mark?.name;
    if (!view || !name) { log(`[tour] ${tour.id}: no place "${s.id}" in city-config.js, left out`); continue; }
    stops.push({ id: s.id, name, fact: s.fact, tx: view.x, tz: view.z, px: mark ? mark.x : view.x, pz: mark ? mark.z : view.z });
  }
  let len = 0;
  for (let i = 1; i < stops.length; i++) len += Math.hypot(stops[i].tx - stops[i - 1].tx, stops[i].tz - stops[i - 1].tz);
  return { id: tour.id, name: tour.name, travel: tour.travel, stops, len };
}

export class TourPlay {
  // `cm`: player one's controllers (where they are); `map`: the city map, whose waypoint is the GPS route;
  // `notice(text, secs)` and `chime(at)` from main.js; `menu`: the Tours popover (index.html), filled here;
  // `hud`: where the panel goes (the top left, under the place sign)
  constructor({ cm, map, notice, chime, menu, hud }) {
    this.cm = cm;
    this.map = map;
    this.notice = notice;
    this.chime = chime;
    this.menu = menu;
    this.list = TOURS.map(resolveTour).filter((t) => t.stops.length);
    this.on = null; // the tour being played: { id, stop, t, jumped, hold }
    this.route = null; // the waypoint this tour set (the map's own is left alone when it isn't this)
    this.last = null; // where the player was last frame, to see a jump
    this.keepIn = KEEP_EVERY;
    this.panelIn = 0;
    this.cardIn = 0;
    this.listening = new AbortController();
    const signal = this.listening.signal;

    // the panel: which tour, which stop, how far; a click brings the route back
    const panel = this.panel = div('tour-panel');
    panel.setAttribute('role', 'button');
    panel.title = 'Show the route to the next stop';
    this.panelHead = div('tour-panel-head');
    this.panelNext = div('tour-panel-next');
    panel.append(this.panelHead, this.panelNext);
    panel.addEventListener('click', () => { if (this.on) this.setRoute(); }, { signal });
    (hud || document.body).appendChild(panel);

    // the card at each stop: its place in the tour, its name and its fact; a click puts it away
    const card = this.card = div('tour-card');
    card.setAttribute('aria-live', 'polite');
    card.addEventListener('click', () => this.hideCard(), { signal });
    document.body.appendChild(card);

    // the menu's rows are this tour list's: one listener for them all
    menu?.addEventListener('click', (e) => {
      const b = e.target instanceof Element ? e.target.closest('button') : null;
      if (!b) return;
      if (b.dataset.tourQuit !== undefined) this.quit(`${this.tour()?.name ?? 'The'} tour ended`);
      else if (b.dataset.tour && b.dataset.tour !== this.on?.id) this.start(b.dataset.tour);
      // (a browser without popovers has no :popover-open to ask about)
      if (typeof menu.hidePopover === 'function' && menu.matches(':popover-open')) menu.hidePopover();
    }, { signal });
    this.buildMenu();
  }

  get active() { return !!this.on; }
  tour(id = this.on?.id) { return this.list.find((t) => t.id === id) || null; }
  stop() { return this.on ? this.tour().stops[this.on.stop] : null; }

  start(id) {
    const t = this.tour(id);
    if (!t) return;
    if (this.on) this.quit();
    this.on = { id, stop: 0, t: 0, jumped: false, hold: START_HOLD };
    this.last = null;
    this.setRoute();
    this.hideCard();
    this.notice(`${t.name} tour · ${t.stops.length} stops · follow the route`, 3);
    log(`[tour] started ${t.name} (${t.stops.length} stops, ${Math.round(t.len)} m straight-line)`);
    this.keep();
    this.refresh();
  }

  // ended before its last stop (the menu's Quit, Reset game, another tour): nothing recorded
  quit(words) {
    if (!this.on) return;
    log(`[tour] quit ${this.tour()?.name} at stop ${this.on.stop + 1}`);
    this.on = null;
    this.clearRoute();
    this.keep();
    this.refresh();
    if (words) this.notice(words, 2);
  }

  update(dt) {
    if (this.cardIn > 0 && (this.cardIn -= dt) <= 0) this.hideCard();
    const o = this.on;
    if (!o) return;
    const at = this.cm.getActiveEntity?.()?.position;
    if (!at) return;
    o.t += dt;
    if (o.hold > 0) o.hold -= dt;
    // a jump across town: the route again (a teleport drops the map's), and no best time for this run
    if (this.last && Math.hypot(at.x - this.last.x, at.z - this.last.z) > JUMP) {
      if (!o.jumped) log(`[tour] a jump of ${Math.round(Math.hypot(at.x - this.last.x, at.z - this.last.z))} m: no best time this run`);
      o.jumped = true;
      this.setRoute();
    }
    this.last = { x: at.x, z: at.z };
    const s = this.stop();
    const d = Math.min(Math.hypot(at.x - s.tx, at.z - s.tz), Math.hypot(at.x - s.px, at.z - s.pz));
    if (o.hold <= 0 && d < ARRIVE) { this.arrive(at); return; }
    if ((this.panelIn -= dt) <= 0) { this.panelIn = PANEL_EVERY; this.drawPanel(d); }
    if ((this.keepIn -= dt) <= 0) this.keep();
  }

  arrive(at) {
    const o = this.on, t = this.tour(), s = this.stop();
    this.chime?.(at);
    this.showCard(t, o.stop, s);
    log(`[tour] ${t.name}: reached ${s.name} (stop ${o.stop + 1} of ${t.stops.length}) at ${clock(o.t)}`);
    o.stop++;
    if (o.stop >= t.stops.length) { this.finish(); return; }
    o.hold = HOLD;
    this.setRoute();
    this.keep();
    this.refresh();
  }

  finish() {
    const o = this.on, t = this.tour();
    const records = load('tourRecords') || {};
    const r = records[t.id] || { done: 0, best: null };
    r.done = (r.done || 0) + 1;
    const best = !o.jumped && (r.best == null || o.t < r.best);
    if (best) r.best = o.t;
    records[t.id] = r;
    save('tourRecords', records);
    log(`[tour] finished ${t.name} in ${clock(o.t)}${o.jumped ? ' (with a jump)' : best ? ' (best time)' : ''}`);
    this.on = null;
    this.clearRoute();
    this.keep();
    this.refresh();
    // (after the last stop's card has had a moment)
    this.notice(`${t.name} complete · ${t.stops.length} stops · ${clock(o.t)}${best ? ' · best time' : o.jumped ? ' · no best time after a teleport' : ''}`, 5);
  }

  setRoute() {
    const s = this.stop();
    if (!s) return;
    this.route = { x: s.tx, z: s.tz, name: s.name };
    this.map.waypoint = this.route;
  }
  clearRoute() {
    if (this.route && this.map.waypoint === this.route) this.map.waypoint = null;
    this.route = null;
  }

  // the panel's words, and the menu's rows, for what's being played now
  refresh() {
    this.panel.classList.toggle('show', !!this.on);
    this.panelIn = 0;
    if (this.on) {
      const t = this.tour();
      this.panelHead.textContent = `${t.name} tour · ${this.on.stop + 1} of ${t.stops.length}`;
      this.drawPanel(null);
    }
    this.buildMenu();
  }
  drawPanel(d) {
    const s = this.stop();
    if (!s) return;
    const text = d == null ? s.name : `${s.name} · ${distance(d)}`;
    if (this.panelNext.textContent !== text) this.panelNext.textContent = text;
  }

  buildMenu() {
    const m = this.menu;
    if (!m) return;
    const records = load('tourRecords') || {};
    const rows = [div('pop-title', 'Landmark tours')];
    for (const t of this.list) {
      const r = records[t.id], playing = this.on?.id === t.id;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pop-item tp-btn' + (playing ? ' active' : '');
      b.dataset.tour = t.id;
      const name = document.createElement('span');
      name.className = 'pop-name';
      name.textContent = t.name + (r?.done ? ' ✓' : '');
      const sub = document.createElement('span');
      sub.className = 'pop-sub';
      sub.textContent = playing ? `In progress · stop ${this.on.stop + 1} of ${t.stops.length}`
        : `${t.stops.length} stops · ${(t.len / MILE).toFixed(1)} mi · ${t.travel}${r?.best != null ? ` · best ${clock(r.best)}` : ''}`;
      b.append(name, sub);
      rows.push(b);
    }
    if (this.on) {
      const q = document.createElement('button');
      q.type = 'button';
      q.className = 'pop-item tp-btn';
      q.dataset.tourQuit = '';
      const name = document.createElement('span');
      name.className = 'pop-name';
      name.textContent = 'Quit tour';
      const sub = document.createElement('span');
      sub.className = 'pop-sub';
      sub.textContent = 'Ends it here; nothing is recorded';
      q.append(name, sub);
      rows.push(div('pop-title', 'This tour'), q);
    }
    m.replaceChildren(...rows);
  }

  showCard(t, i, s) {
    this.card.replaceChildren(
      div('tour-card-kicker', `${t.name} · stop ${i + 1} of ${t.stops.length}`),
      div('tour-card-title', s.name),
      div('tour-card-fact', s.fact)
    );
    this.card.classList.add('show');
    this.cardIn = CARD_SECS;
  }
  hideCard() {
    this.card.classList.remove('show');
    this.cardIn = 0;
  }

  // the tour in progress, kept for the next time the app opens (cleared when it ends)
  keep() {
    this.keepIn = KEEP_EVERY;
    save('tour', this.snapshot());
  }
  snapshot() {
    const o = this.on;
    return o ? { id: o.id, stop: o.stop, t: o.t, jumped: o.jumped } : null;
  }
  restore(s) {
    const t = s && this.tour(s.id);
    if (!t || !Number.isInteger(s.stop) || s.stop < 0 || s.stop >= t.stops.length || !Number.isFinite(s.t)) return;
    this.on = { id: t.id, stop: s.stop, t: s.t, jumped: s.jumped === true, hold: START_HOLD };
    this.last = null;
    this.setRoute();
    log(`[tour] resumed ${t.name} at stop ${s.stop + 1} of ${t.stops.length}`);
    this.refresh();
  }
  // the tour saved when the app was last closed
  resume() {
    if (!this.on) this.restore(load('tour'));
  }

  // this run's page parts and listeners go with it (a change of code makes a new one, which takes the tour up from
  // the snapshot); the menu's rows stay until the new one fills them
  dispose() {
    this.listening.abort();
    this.panel.remove();
    this.card.remove();
    this.on = null;
  }
}

// for the unit tests (tests/tour/): the formatting, the stops' lookup and the rules' numbers
export { distance, clock, resolveTour, ARRIVE, HOLD, START_HOLD, CARD_SECS, JUMP, KEEP_EVERY, PANEL_EVERY };
