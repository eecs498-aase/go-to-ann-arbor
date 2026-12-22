// The one panel for everything that's yours, and the one card for what's on now.
//
// The panel (index.html #game-panel) has four pages: To do (J), the bucket list with what's under way at its top; Bag
// (I), what you carry (side-quests.js's book); Garage, the cars and what's fitted to them (store.js); and Style (U), who
// you play, your clothes and your pet. They were six menus, from as many features, before.
//
// The card, in the left column under the place's name, follows one thing at a time: what it is, what to do now and which
// way. With nothing under way it says what to do next, so there is always one next thing. And everything done in the
// game is told the same way, by a stamp at the top (`tell`).
//
// The rules are bucket-list.js's and side-quests-core.js's; this draws them and passes on what's pressed.
import { THINGS, THING, KINDS, fortuneWords } from './bucket-list.js';
import { ITEMS } from './side-quests-core.js';
import { celebrate } from './celebrate.js';

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const usd = (n) => `$${Math.round(n).toLocaleString('en-US')}`;
const distText = (m) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`);
const PAGES = ['todo', 'bag', 'garage', 'style'];
const STAMP_SECS = 4.2, NOTE_SECS = 2.6;

export class GamePanel {
  // bucket: the BucketList; quests: the SideQuests (its book, offers and items); rows(): what the features have under way
  // (things-to-do.js); start(id): does an entry of the list, now; where(id): { x, z } or null; route(to): the
  // GPS to { x, z, name }; here(): { x, z, heading } of the player, the heading the view's; cash(): the wallet; night():
  // whether it's night in town; town(): what else pays more now, [{ why, times }]; chime(): the sound of a stamp;
  // notice(text, secs)
  // pullCards(): a reading from the pocket deck
  constructor({ bucket, quests, rows, start, where, route, here, cash, night, town, chime, notice, pullCards }) {
    Object.assign(this, { bucket, quests, externals: rows, start, where, route, here, cash, night, town, chime, notice, pullCards });
    this.el = document.getElementById('game-panel');
    this.pages = Object.fromEntries(PAGES.map((p) => [p, this.el.querySelector(`[data-page="${p}"]`)]));
    this.page = null;
    this.kind = 'all'; // the part of the list shown
    this.trackedRow = null; // the row the card follows, by id
    this.current = null; // that row, as last drawn
    this.drawnAt = 0;
    this.toldQueue = [];
    this.toldUntil = 0;
    this.selected = null; // what's picked in the bag
    this.html = {};
    this.listening = new AbortController();
    const on = { signal: this.listening.signal };
    this.makeCard();
    this.el.addEventListener('click', (e) => this.press(e), on);
    // (clicks and the wheel on the panel stay on it, not the camera under it)
    for (const ev of ['pointerdown', 'wheel']) this.el.addEventListener(ev, (e) => e.stopPropagation(), on);
    this.drawCard();
  }

  dispose() {
    this.listening.abort();
    this.close();
    this.elHud.remove();
    this.elTold?.remove();
    this.party?.end();
  }

  // --- the panel ----------------------------------------------------------------------------------------------------
  get open() { return !this.el.hidden; }
  show(page) {
    if (!PAGES.includes(page)) return;
    // (the toolbar's own lists close as it opens: one thing up at a time)
    for (const p of document.querySelectorAll('.popover[popover]')) if (p.matches(':popover-open')) p.hidePopover();
    this.page = page;
    this.el.hidden = false;
    for (const p of PAGES) this.pages[p].hidden = p !== page;
    for (const b of this.el.querySelectorAll('.sq-tab')) {
      const mine = b.dataset.tab === page;
      b.classList.toggle('on', mine);
      b.setAttribute('aria-selected', String(mine));
    }
    this.draw();
    this.onPage?.(page);
  }
  // the list with only these on it (a pin on the map), till another part of it is picked
  showThese(ids) { this.kind = ids; this.show('todo'); this.pages.todo.scrollTop = 0; }
  close() { if (this.el.hidden) return; if (Array.isArray(this.kind)) this.kind = 'all'; this.el.hidden = true; this.page = null; this.onPage?.(null); }
  toggle(page) { if (this.open && this.page === page) this.close(); else this.show(page); }

  draw() {
    const cash = this.el.querySelector('.gp-cash');
    const money = usd(this.cash());
    if (cash.textContent !== money) cash.textContent = money;
    if (this.page === 'todo') this.drawTodo();
    else if (this.page === 'bag') this.drawBag();
  }
  put(page, html) { if (this.html[page] !== html) { this.html[page] = html; this.pages[page].innerHTML = html; } }

  press(e) {
    const tab = e.target.closest('.sq-tab');
    if (tab) { this.show(tab.dataset.tab); return; }
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const { act, id } = b.dataset;
    if (act === 'close') this.close();
    else if (act === 'cards') { this.close(); this.pullCards(); }
    else if (act === 'kind') { this.kind = id; this.drawTodo(); }
    else if (act === 'go') { this.close(); this.start(id); }
    else if (act === 'route') this.routeTo(id);
    else if (act === 'accept') { this.quests.accept(id); this.drawTodo(); }
    else if (act === 'trackrow') { this.trackRow(id); this.drawTodo(); }
    else if (act === 'stop') { this.rows().find((r) => r.id === id)?.stop?.(); this.drawTodo(); }
    else if (act === 'errand') this.routeErrand(id);
    else if (act === 'use') { this.selected = id; this.quests.useItem(id); this.drawBag(); }
    else if (act === 'select') { this.selected = id; this.quests.selected = id; this.drawBag(); }
  }
  // the GPS to one of the list's places, and the card on it
  routeTo(id, why = null) {
    const at = this.where(id), t = THING.get(id);
    if (!at) return;
    if (why) this.note(why, t.name);
    this.route({ x: at.x, z: at.z, name: t.name });
    this.wanted = id;
    this.trackedRow = `next:${id}`;
    this.close();
    this.drawCard();
  }
  routeErrand(giver) {
    const at = this.quests.places[giver];
    if (!at) return;
    this.route(at);
    this.close();
    this.notice(`Route set to the ${at.name}: look for the maize beacon`, 2.5);
  }

  // The bucket list: the year and how far to the next, what's paying more, what's on, what's next, and all of it
  drawTodo() {
    const b = this.bucket, next = b.nextYear, from = this.here();
    if (Array.isArray(this.kind)) {
      this.put('todo', `<div class="sq-section">Right there</div>${this.kind.map((id) => this.thingRow(THING.get(id), from)).join('')}` +
        '<button type="button" class="sq-btn gp-all" data-act="kind" data-id="all">The whole list</button>');
      return;
    }
    const share = next ? (b.stamps - b.year.at) / (next.at - b.year.at) : 1;
    let html = `<div class="gp-year"><div class="gp-year-line"><strong>${esc(b.year.name)}</strong><span>${b.stamps} of ${b.total} done</span></div>` +
      `<div class="gp-bar"><i style="width:${Math.round(share * 100)}%"></i></div>` +
      `<div class="sq-step">${next ? `${next.at - b.stamps} more to ${esc(next.name)}: everything pays ${Math.round(next.bonus * 100)}% more` : 'You have done all of it. Go Blue.'}</div>`;
    const luck = b.luck(), town = this.town();
    if (luck) html += `<div class="gp-luck">${esc(fortuneWords(luck))} for ${Math.max(1, Math.ceil((luck.until - b.now()) / 60e3))} more min</div>`;
    for (const t of town) html += `<div class="gp-luck">${esc(t.why)}: work pays ${t.times}×</div>`;
    html += '</div>';

    const offers = this.quests.offers;
    if (offers.length) {
      html += '<div class="sq-section">Here</div>';
      for (const { quest: q, locked } of offers) {
        html += `<div class="sq-row"><div><div class="sq-title">${esc(q.title)}</div><div class="sq-step">${esc(q.intro)}</div>` +
          `<div class="sq-reward">${this.rewardText(q.reward)}</div></div>` +
          (locked ? `<span class="sq-locked">${esc(locked)}</span>` : `<button class="sq-btn sq-primary" data-act="accept" data-id="${q.id}">Accept</button>`) + '</div>';
      }
    }
    const rows = this.rows();
    if (rows.length) {
      html += '<div class="sq-section">On now</div>';
      for (const r of rows) {
        const mine = this.current?.id === r.id;
        html += `<div class="sq-row${mine ? ' on' : ''}"><div><div class="sq-title">${esc(r.title)} <span class="sq-count">${esc(r.kicker)}</span></div>` +
          `${r.step ? `<div class="sq-step">${esc(r.step)}</div>` : ''}</div>` +
          (mine ? '' : `<button class="sq-btn" data-act="trackrow" data-id="${esc(r.id)}">Follow</button>`) +
          (r.stop ? `<button class="sq-btn" data-act="stop" data-id="${esc(r.id)}">Stop</button>` : '') + '</div>';
      }
    }
    html += '<div class="sq-section">Next up</div>';
    const nexts = b.next({ from, where: this.where, night: this.night(), howMany: 3 });
    for (const t of nexts) html += this.thingRow(t, from, true);
    if (!nexts.length) html += '<div class="sq-empty">Nothing left to stamp. Everything still pays, though.</div>';

    // the whole list, a part at a time
    const chip = (id, name, done, total, color) => `<button type="button" class="gp-chip${this.kind === id ? ' on' : ''}" data-act="kind" data-id="${id}"${color ? ` style="--kind:${color}"` : ''}>` +
      `${esc(name)} <span>${done}/${total}</span></button>`;
    html += `<div class="gp-chips">${chip('all', 'All', b.stamps, b.total)}${Object.entries(KINDS).map(([k, v]) => { const c = b.countOf(k); return chip(k, v.name, c.done, c.total, v.color); }).join('')}</div>`;
    const list = THINGS.filter((t) => this.kind === 'all' || t.kind === this.kind);
    for (const t of [...list.filter((o) => !b.has(o.id)), ...list.filter((o) => b.has(o.id))]) html += this.thingRow(t, from);
    // the errands to take, by the beacon each is given at (side-quests.js)
    if (this.kind === 'all' || this.kind === 'work') html += this.errandRows();
    this.put('todo', html);
  }

  // one of the list: its stamp, what it is and how, what it pays now, how far, whose it is, and the ways to it
  thingRow(t, from, next = false) {
    const b = this.bucket, done = b.has(t.id), at = this.where(t.id);
    const base = done ? t.again || 0 : t.cash;
    const pays = base ? usd(b.worth(base, t.kind).cash) : '';
    const need = t.count || 1, part = !done && need > 1 ? `${b.part[t.id] || 0}/${need}` : '';
    const bits = [pays && (done ? `${pays} again` : pays), part, at && from ? `${distText(Math.hypot(at.x - from.x, at.z - from.z))} ${this.compass(at, from)}` : '',
      t.night ? 'at night' : '', t.by.length ? `by ${t.by.join(' and ')}` : ''].filter(Boolean);
    return `<div class="sq-row gp-thing${done ? ' done' : ''}${next ? ' next' : ''}" style="--kind:${KINDS[t.kind].color}"><span class="gp-stamp" aria-label="${done ? 'Done' : 'Not done'}">${done ? '✓' : ''}</span>` +
      `<div><div class="sq-title">${esc(t.name)}</div><div class="sq-step">${esc(t.how)}</div><div class="gp-bits">${bits.map((s) => `<span>${esc(s)}</span>`).join('')}</div></div>` +
      (at ? `<button class="sq-btn" data-act="route" data-id="${t.id}" title="Show the way there">Route</button>` : '') +
      `<button class="sq-btn sq-primary" data-act="go" data-id="${t.id}" title="Go straight to it">Go</button></div>`;
  }
  errandRows() {
    const q = this.quests, b = q.book, here = new Set(q.offers.map((o) => o.quest.id));
    const left = [...b.quests.values()].filter((o) => !b.isActive(o.id) && !b.isDone(o.id) && !here.has(o.id) && q.places[o.giver]);
    if (!left.length) return '';
    return '<div class="sq-section">Errands to take</div>' + left.map((o) => `<div class="sq-row"><div><div class="sq-title">${esc(o.title)}</div>` +
      `<div class="sq-step">At the ${esc(q.places[o.giver].name)}'s maize beacon</div><div class="sq-reward">${this.rewardText(o.reward)}</div></div>` +
      `<button class="sq-btn" data-act="errand" data-id="${o.giver}">Route</button></div>`).join('');
  }

  drawBag() {
    const q = this.quests, entries = Object.entries(q.book.inventory), pick = q.usable();
    let html = '';
    if (!entries.length) html = '<div class="sq-empty">Nothing picked up yet. Errands give you things to carry, and rewards to keep.</div>';
    for (const [k, n] of entries) {
      const it = ITEMS[k];
      html += `<div class="sq-row${it.use ? ' usable' : ''}${k === pick ? ' on' : ''}"${it.use ? ` data-act="select" data-id="${k}"` : ''}>` +
        `<span class="sq-icon">${it.icon}</span><div><div class="sq-title">${esc(it.name)} <span class="sq-count">×${n}</span></div>` +
        `<div class="sq-step">${esc(it.about)}</div></div>` +
        (it.use ? `<button class="sq-btn sq-primary" data-act="use" data-id="${k}">${k === pick ? '<kbd>\\</kbd> ' : ''}${it.use === 'drink' ? 'Drink' : 'Use'}</button>` : '') + '</div>';
    }
    // (the pocket deck the witches gave you: cards anywhere in town, witch.js)
    html += '<div class="sq-row"><span class="sq-icon">🔮</span><div><div class="sq-title">Pocket tarot deck</div><div class="sq-step">Pull cards anywhere. The last one is your luck for a while</div></div>' +
      '<button class="sq-btn sq-primary" data-act="cards">Pull</button></div>';
    this.put('bag', html);
  }
  rewardText(r) {
    const items = Object.entries(r.items || {}).map(([k, n]) => `${ITEMS[k].icon} ${esc(ITEMS[k].name)}${n > 1 ? ` ×${n}` : ''}`);
    return [...(r.cash ? [usd(this.bucket.worth(r.cash, 'work').cash)] : []), ...items].join(', ');
  }

  // --- the card: what's on now --------------------------------------------------------------------------------------
  makeCard() {
    this.elHud = document.createElement('div');
    this.elHud.className = 'hud sq-hud';
    this.elCard = document.createElement('div');
    this.elCard.className = 'panel sq-tracker';
    this.elHud.appendChild(this.elCard);
    // (the first card of the left column, under the place's name: the middle of the screen is for what's being played)
    document.getElementById('hud-location')?.after(this.elHud);
    const on = { signal: this.listening.signal };
    this.elCard.addEventListener('pointerdown', (e) => e.stopPropagation(), on);
    this.elCard.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const { act, id } = b.dataset;
      if (act === 'accept') this.quests.accept(id);
      else if (act === 'trackrow') this.trackRow(id);
      else if (act === 'todo') this.toggle('todo');
    }, on);
  }

  // everything under way: the errands (side-quests.js), then the features' own
  rows() {
    const out = this.quests.rows();
    try { out.push(...(this.externals() || [])); } catch { /* (a feature not made yet, early in the start) */ }
    return out;
  }
  // with nothing under way, or when it was asked the way to: the next thing on the list, as a row to follow
  nextRow() {
    const t = (this.wanted && !this.bucket.has(this.wanted) && THING.get(this.wanted)) || this.bucket.next({ from: this.here(), where: this.where, night: this.night(), howMany: 1 })[0];
    if (!t) return null;
    const at = this.where(t.id);
    return { id: `next:${t.id}`, kicker: 'Next up', title: t.name, step: t.how, where: at ? { x: at.x, z: at.z, label: at.label || t.name } : null, thing: t.id };
  }
  // the row followed: the one picked, else the errand last taken, else the first
  followed(rows) {
    // (something just started is what's being done now, whatever the card was on)
    const fresh = this.knownRows && rows.filter((r) => !r.quiet && !this.knownRows.has(r.id)).at(-1);
    this.knownRows = new Set(rows.map((r) => r.id));
    if (fresh) { this.trackedRow = fresh.id; this.wanted = null; }
    const picked = rows.find((r) => r.id === this.trackedRow), loud = rows.filter((r) => !r.quiet);
    if (picked) return picked;
    const next = this.trackedRow?.startsWith('next:') || !loud.length ? this.nextRow() : null;
    if (next) return next;
    return loud.find((r) => r.errand && r.errand === this.quests.book.tracked) || loud[0] || rows[0] || null;
  }
  // where the followed row wants the player: { x, z, label, dist } or null (side-quests.js draws its beam there)
  target() {
    const r = this.current;
    if (!r) return null;
    if (r.errand) return this.quests.book.target(this.quests.here());
    const from = this.here();
    return r.where ? { x: r.where.x, z: r.where.z, label: r.where.label || r.title, dist: Math.hypot(r.where.x - from.x, r.where.z - from.z) } : null;
  }
  trackRow(id) {
    const r = this.rows().find((o) => o.id === id);
    if (!r) return;
    this.trackedRow = id;
    if (r.errand) this.quests.track(r.errand);
    this.current = r;
    const t = this.target();
    if (t) this.route({ x: t.x, z: t.z, name: t.label });
    this.quests.syncMarkers();
    this.drawCard();
  }

  drawCard() {
    const offer = this.quests.offers.find((o) => !o.locked);
    const rows = this.rows();
    const mine = this.current = this.followed(rows);
    const t = this.target();
    let html = '';
    if (offer) {
      html = `<div class="sq-kicker">Somebody needs a hand</div><div class="sq-title">${esc(offer.quest.title)}</div>` +
        `<button class="sq-btn sq-primary" data-act="accept" data-id="${offer.quest.id}"><kbd>J</kbd> Help out</button>`;
    }
    if (mine) {
      const others = rows.filter((r) => r !== mine).length;
      html += `<div class="sq-arow on"><span class="sq-kicker">${esc(mine.kicker)}</span><span class="sq-title">${esc(mine.title)}</span>` +
        (mine.step ? `<span class="sq-step">${esc(mine.step)}</span>` : '') +
        (t ? '<span class="sq-where"><span class="sq-arrow">↑</span><span class="sq-where-text"></span></span>' : '') + '</div>' +
        `<button type="button" class="sq-more" data-act="todo"><span>${esc(this.bucket.year.name)}, ${this.bucket.stamps} of ${this.bucket.total}</span><span>${others ? `${others} more on ` : 'To do '}<kbd>J</kbd></span></button>`;
    }
    const use = this.quests.usable();
    if (use && html) html += `<div class="sq-buttons"><span class="sq-use"><kbd>\\</kbd> ${ITEMS[use].icon} ${esc(ITEMS[use].name)}</span></div>`;
    // (`own`: it has that corner of the screen for a board of its own, as the Night Run's order of the field)
    this.elHud.hidden = !html || !!mine?.own;
    // (built again only when what it says changes: a button pressed as it's redrawn would be lost. The distance and the
    // arrow are set in place, so the arrow turns smoothly)
    if (html !== this.cardHtml) {
      this.cardHtml = html;
      this.elCard.innerHTML = html;
      this.elArrow = this.elCard.querySelector('.sq-arrow');
      this.elWhere = this.elCard.querySelector('.sq-where-text');
      this.whereText = this.arrowTurn = null;
    }
    if (!t || !this.elWhere) return;
    const from = this.here(), text = `${t.label} · ${distText(t.dist)} ${this.compass(t, from)}`;
    if (text !== this.whereText) { this.whereText = text; this.elWhere.textContent = text; }
    // (which way it is from the way the view faces; the shortest way round from the last turn, not the long way past 180°)
    const rel = Math.atan2(t.x - from.x, t.z - from.z) - from.heading;
    const deg = Math.round(-Math.atan2(Math.sin(rel), Math.cos(rel)) * 180 / Math.PI), last = this.arrowTurn ?? deg;
    const turn = last + ((((deg - last) % 360) + 540) % 360 - 180);
    if (turn !== this.arrowTurn) { this.arrowTurn = turn; this.elArrow.style.transform = `rotate(${turn}deg)`; }
  }
  // (north is -z, east +x)
  compass(t, from) { return COMPASS[((Math.round(Math.atan2(t.x - from.x, -(t.z - from.z)) / (Math.PI / 4)) % 8) + 8) % 8]; }

  // --- something done -----------------------------------------------------------------------------------------------
  // what came of a report (bucket-list.js finish): the stamp, or the pay for doing it again, one after another
  tell(r, { quiet = false } = {}) {
    if (!r) return;
    if (r.first) { this.wanted = null; if (this.trackedRow === `next:${r.thing.id}`) this.trackedRow = null; }
    // (a counted one on its way is said small; one that pays its own way and is done already says nothing here)
    if (r.first || r.cash || r.part < r.count) this.toldQueue.push({ r, quiet, stamps: this.bucket.stamps });
    if (r.year) this.toldQueue.push({ year: r.year });
    if (this.open) this.draw();
  }
  // something else worth a line there: a card's luck, one thing making way for another
  note(title, line = '', secs = 3) { this.toldQueue.push({ title, line, secs }); }
  stepTold() {
    // (by the clock, not the game's own time, which runs slow when the frames do: it's there to be read)
    const now = performance.now();
    if (now < this.toldUntil) return;
    if (this.toldUntil) { this.toldUntil = 0; this.elTold?.classList.remove('show'); }
    if (this.party) return;
    const next = this.toldQueue.shift();
    if (!next) return;
    if (next.year) {
      const more = document.createElement('div');
      more.className = 'sq-step';
      more.textContent = `Everything pays ${Math.round(next.year.bonus * 100)}% more now`;
      this.party = celebrate({ title: next.year.name, name: `${this.bucket.stamps} things done in Ann Arbor`, more: [more], then: () => { this.party = null; } });
      this.chime();
      return;
    }
    if (!this.elTold) {
      this.elTold = document.createElement('div');
      this.elTold.className = 'panel gp-told';
      this.elTold.setAttribute('role', 'status');
      document.body.appendChild(this.elTold);
    }
    if (next.title) {
      this.elTold.classList.remove('first');
      this.elTold.innerHTML = `<div><div class="sq-title">${esc(next.title)}</div>${next.line ? `<div class="sq-step">${esc(next.line)}</div>` : ''}</div>`;
      this.elTold.classList.add('show');
      this.toldUntil = now + next.secs * 1000;
      return;
    }
    const { r, quiet, stamps } = next, t = r.thing;
    this.elTold.style.setProperty('--kind', KINDS[t.kind].color);
    this.elTold.classList.toggle('first', r.first);
    const line = r.first ? `${stamps} of ${this.bucket.total} on the bucket list` : r.part < r.count ? `${r.part} of ${r.count}` : 'Again';
    this.elTold.innerHTML = `<span class="gp-stamp">${r.first ? '✓' : r.part < r.count ? r.part : '↻'}</span><div><div class="sq-title">${esc(t.name)}</div>` +
      `<div class="sq-step">${esc([line, ...r.why].join(', '))}</div></div>${r.cash ? `<strong>+${usd(r.cash)}</strong>` : ''}`;
    // (from the start of its animation, also when one follows on another)
    this.elTold.classList.remove('show');
    void this.elTold.offsetWidth;
    this.elTold.classList.add('show');
    this.toldUntil = now + (r.first ? STAMP_SECS : NOTE_SECS) * 1000;
    if (r.first && !quiet) this.chime();
  }

  // each frame
  update() {
    this.stepTold();
    const clock = performance.now();
    if (clock - this.drawnAt < 250) return;
    this.drawnAt = clock;
    // (the HUD hidden for a clean view: the panel goes with it, as the toolbar's lists do)
    if (this.open && document.body.classList.contains('hud-minimized')) this.close();
    this.drawCard();
    // (the open list is drawn again now and then, for the distances, the luck's minutes and what's on; not while the
    // pointer's on it, or a button would move from under it)
    if (this.open && !this.el.matches(':hover') && clock - (this.listAt || 0) > 1500) { this.listAt = clock; this.draw(); }
  }
}
