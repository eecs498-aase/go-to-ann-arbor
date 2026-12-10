// Session-only continuous delivery shifts. Dependencies are supplied by main.js so the rules can run without the renderer.
export const DELIVERY_RULES = Object.freeze({ seconds: 120, pickupRadius: 15, dropOffRadius: 12,
  minDistance: 250, maxDistance: 900, restaurantRadius: 600, initialOrders: 2, arrivalSeconds: 30, arrivalStep: 2, minArrivalSeconds: 8, historyLimit: 8 });
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const usable = (p) => Number.isFinite(p.x) && Number.isFinite(p.z);

export function deliveryRestaurants(signs, typeOf, placeOf, inTown) {
  const result = [], seen = new Set();
  const list = signs?.list || [];
  for (let i = 0; i < list.length / 7; i++) {
    if (!['restaurant', 'fast_food'].includes(typeOf(i))) continue;
    const name = signs.names[list[i * 7 + 5]]?.trim();
    const p = placeOf(i) || { x: list[i * 7], z: list[i * 7 + 1] };
    const key = `${name}|${p.x}|${p.z}`;
    if (!name || !usable(p) || !inTown(p.x, p.z) || seen.has(key)) continue;
    seen.add(key);
    result.push({ name, x: p.x, z: p.z, sign: i });
  }
  return result;
}

export async function loadDeliveryAddresses(asset, inTown) {
  const packed = await asset('data/address-search.json.gz');
  if (!packed) throw new Error('Address data could not be loaded.');
  const head = new Uint8Array(packed, 0, Math.min(2, packed.byteLength));
  const bytes = head[0] === 0x1f && head[1] === 0x8b
    ? await new Response(new Response(packed).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    : packed;
  const book = JSON.parse(new TextDecoder().decode(bytes)), result = [], seen = new Set();
  for (let i = 0; i < book.a.length; i += 4) {
    const [x, z, number, streetIndex] = book.a.slice(i, i + 4), street = book.streets[streetIndex];
    const name = `${number} ${street}`, key = `${x}|${z}`;
    if (!usable({ x, z }) || !Number.isFinite(number) || number <= 0 || !street || !inTown(x, z)
      || seen.has(name) || seen.has(key)) continue;
    seen.add(name); seen.add(key);
    result.push({ x, z, name });
  }
  return result;
}

const pending = (order) => order.stage === 'to-pickup' || order.stage === 'to-drop-off';
const targetOf = (order) => order.stage === 'to-pickup' ? order.restaurant : order.address;

export class FoodDelivery {
  constructor({ restaurants, loadAddresses, position, canInteract, map, notice = () => {}, onChange = () => {}, random = Math.random }) {
    Object.assign(this, { restaurants, loadAddresses, position, canInteract, map, notice, onChange, random });
    this.state = 'idle'; this.delivered = 0; this.failed = 0; this.total = 0;
    this.loading = false; this._generation = 0; this._ownsRoute = false; this._orders = []; this._selected = null;
    this._issued = 0; this._arrivalInterval = DELIVERY_RULES.arrivalSeconds; this._nextArrival = this._arrivalInterval;
  }

  async startShift() {
    if (this.state !== 'idle' || this.loading) return false;
    const generation = ++this._generation;
    this.loading = true; this.onChange();
    try {
      if (!this.restaurants.length) throw new Error('No delivery restaurants are available.');
      this._addresses ??= await this.loadAddresses();
      if (generation !== this._generation) return false;
      if (!this._addresses.length) throw new Error('No delivery addresses are available.');
      this.total = 0; this.delivered = 0; this.failed = 0; this._issued = 0; this._orders = [];
      this._used = new Set(); this._lastRestaurant = null;
      this._arrivalInterval = DELIVERY_RULES.arrivalSeconds; this._nextArrival = this._arrivalInterval;
      this._previousWaypoint = this.map.waypoint ? { ...this.map.waypoint } : null; this._ownsRoute = true;
      this.state = 'active';
      for (let i = 0; i < DELIVERY_RULES.initialOrders; i++) this._addOrder();
      this._nextStop();
      this.notice('Shift started. Each order has 2 minutes to pickup, then 2 minutes to deliver.', 5);
      return true;
    } catch (error) {
      if (generation === this._generation) {
        this._restoreRoute(); this.state = 'idle'; this._orders = []; this._selected = null;
        this.notice(`Cannot start deliveries: ${error.message}`, 5);
      }
      return false;
    } finally {
      if (generation === this._generation) { this.loading = false; this.onChange(); }
    }
  }

  _restoreRoute() {
    if (!this._ownsRoute) return;
    this.map.waypoint = this._previousWaypoint; this._ownsRoute = false;
  }

  _pick(list) { return list[Math.floor(this.random() * list.length)]; }

  _addOrder() {
    const origin = this.position();
    const sorted = this.restaurants.slice().sort((a, b) => distance(a, origin) - distance(b, origin));
    let nearby = sorted.filter((p) => distance(p, origin) <= DELIVERY_RULES.restaurantRadius);
    if (!nearby.length) nearby = sorted.slice(0, 3);
    const alternatives = nearby.filter((p) => p !== this._lastRestaurant);
    const restaurant = this._pick(alternatives.length ? alternatives : nearby);
    const occupied = new Set(this._orders.filter(pending).map((o) => o.address.name));
    let available = this._addresses.filter((p) => !this._used.has(p.name) && !occupied.has(p.name));
    if (!available.length) {
      // Recycle completed addresses only after exhausting the book; never duplicate a live destination.
      this._used.clear(); available = this._addresses.filter((p) => !occupied.has(p.name));
    }
    if (!available.length) return false;
    let candidates = available.filter((p) => {
      const d = distance(p, restaurant);
      return d >= DELIVERY_RULES.minDistance && d <= DELIVERY_RULES.maxDistance;
    });
    if (!candidates.length) candidates = available.filter((p) => {
      const d = distance(p, restaurant);
      return d >= 100 && d <= DELIVERY_RULES.maxDistance * 2;
    });
    const address = candidates.length ? this._pick(candidates)
      : available.reduce((a, b) => distance(a, restaurant) <= distance(b, restaurant) ? a : b);
    this._used.add(address.name); this._lastRestaurant = restaurant;
    this._orders.push({ id: ++this._issued, restaurant, address, stage: 'to-pickup', remaining: DELIVERY_RULES.seconds,
      expiredStage: null });
    return true;
  }

  _routeTo(order) {
    this._selected = order?.id ?? null;
    this.map.waypoint = order ? { ...targetOf(order) } : null;
  }

  selectOrder(id) {
    const order = this._orders.find((o) => o.id === id && pending(o));
    if (this.state !== 'active' || !order) return false;
    this._routeTo(order); this.onChange(); return true;
  }

  _nextStop() {
    const carried = this._orders.filter((o) => o.stage === 'to-drop-off').sort((a, b) => a.remaining - b.remaining);
    this._routeTo(carried[0] || this._orders.find(pending));
  }

  _interaction() {
    if (this.state !== 'active' || !this.canInteract()) return null;
    const position = this.position();
    const nearby = this._orders.filter((o) => pending(o) && o.remaining > 0
      && distance(position, targetOf(o)) <= (o.stage === 'to-pickup' ? DELIVERY_RULES.pickupRadius : DELIVERY_RULES.dropOffRadius));
    const order = nearby.find((o) => o.id === this._selected)
      || nearby.find((o) => o.stage === 'to-drop-off') || nearby[0];
    if (!order) return null;
    const orders = order.stage === 'to-pickup' ? nearby.filter((o) => o.stage === 'to-pickup'
      && o.restaurant.name === order.restaurant.name && distance(o.restaurant, order.restaurant) < 1) : [order];
    return { pickup: order.stage === 'to-pickup', orders };
  }

  interactionLabel() {
    const action = this._interaction();
    return !action ? '' : !action.pickup ? 'Drop off food'
      : action.orders.length > 1 ? `Pick up ${action.orders.length} orders` : 'Pick up food';
  }

  interact() {
    const action = this._interaction();
    if (!action) return false;
    if (action.pickup) {
      for (const order of action.orders) { order.stage = 'to-drop-off'; order.remaining = DELIVERY_RULES.seconds; }
      this.notice(`Picked up ${action.orders.length} ${action.orders.length === 1 ? 'order' : 'orders'}. Delivery timers start at 2:00.`, 3);
    } else {
      action.orders[0].stage = 'delivered'; this.delivered++; this.total++;
      this.notice(`Delivered! ${this.delivered} delivered · ${this.failed} failed this shift.`, 3);
    }
    this._trimHistory(); this._nextStop(); this.onChange(); return true;
  }

  _trimHistory() {
    const resolved = this._orders.filter((o) => !pending(o));
    const keep = new Set(resolved.slice(-DELIVERY_RULES.historyLimit).map((o) => o.id));
    this._orders = this._orders.filter((o) => pending(o) || keep.has(o.id));
  }

  _tickOrders(dt) {
    let expired = 0, selectedExpired = false;
    for (const order of this._orders) {
      if (!pending(order)) continue;
      order.remaining = Math.max(0, order.remaining - dt);
      if (!order.remaining) {
        order.expiredStage = order.stage; order.stage = 'expired'; this.failed++; expired++;
        selectedExpired ||= order.id === this._selected;
      }
    }
    if (selectedExpired) this._nextStop();
    if (expired) { this._trimHistory(); this.notice(`${expired} ${expired === 1 ? 'order expired' : 'orders expired'}. Keep delivering.`, 4); }
    return expired > 0;
  }

  update(dt) {
    if (this.state !== 'active' || !Number.isFinite(dt) || dt <= 0) return;
    let remaining = dt, changed = false;
    // Process arrivals in chronological order so a new order only loses time after it actually arrives.
    while (remaining > 0) {
      const step = Math.min(remaining, this._nextArrival);
      changed = this._tickOrders(step) || changed;
      remaining = Math.max(0, remaining - step); this._nextArrival -= step;
      if (this._nextArrival <= 0) {
        const added = this._addOrder(); changed = added || changed;
        this._arrivalInterval = Math.max(DELIVERY_RULES.minArrivalSeconds, this._arrivalInterval - DELIVERY_RULES.arrivalStep);
        this._nextArrival = this._arrivalInterval;
        if (added && this._selected === null) this._nextStop();
        if (added) this.notice(`New order #${this._issued}. Pick it up within 2 minutes.`, 3);
      }
    }
    if (changed) this.onChange();
  }

  endShift() {
    ++this._generation; this.loading = false; this._restoreRoute();
    this.state = 'idle'; this._orders = []; this._selected = null; this.onChange();
  }

  status() {
    const position = this.position();
    const orders = this._orders.map((o) => {
      const stop = o.expiredStage === 'to-pickup' ? o.restaurant : targetOf(o);
      return Object.freeze({ id: o.id, stage: o.stage, expiredStage: o.expiredStage, remaining: o.remaining, selected: o.id === this._selected,
        restaurant: o.restaurant.name, stop: Object.freeze({ ...stop }), distance: distance(position, stop) });
    });
    const selected = this.state === 'active' && orders.find((o) => o.selected);
    return Object.freeze({ state: this.state, loading: this.loading, delivered: this.delivered, failed: this.failed, total: this.total,
      issued: this._issued, nextArrival: this._nextArrival, arrivalInterval: this._arrivalInterval,
      active: this._orders.filter(pending).length, carried: this._orders.filter((o) => o.stage === 'to-drop-off').length,
      remaining: selected?.remaining ?? null, carrying: selected?.stage === 'to-drop-off',
      stage: selected?.stage || null, stop: selected?.stop || null, distance: selected?.distance ?? null,
      orders: Object.freeze(orders) });
  }
}

const clock = (remaining) => {
  const seconds = Math.ceil(remaining);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

export function deliveryHud(activity, root) {
  if (!root) return { update() {}, dispose() {} };
  const find = (name) => root.querySelector(`[data-delivery="${name}"]`);
  const action = find('action'), end = find('end'), details = find('details'), list = find('orders');
  const start = () => void activity.startShift();
  const stop = () => activity.endShift();
  const select = (event) => {
    const button = event.target.closest('[data-order-id]');
    if (button && list.contains(button)) activity.selectOrder(Number(button.dataset.orderId));
  };
  const listKeys = (event) => {
    if (['Space', 'Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.code)) event.stopPropagation();
  };
  action.addEventListener('click', start); end.addEventListener('click', stop); list.addEventListener('click', select);
  list.addEventListener('keydown', listKeys); list.addEventListener('keyup', listKeys);
  const rows = new Map();
  let previous = '';
  function update() {
    const s = activity.status();
    const values = { progress: `${s.active} active · ${s.delivered} delivered · ${s.failed} failed`,
      arrivals: `Next order in ${clock(s.nextArrival)} · Pace: every ${s.arrivalInterval}s`,
      carried: `🛍 ${s.carried} carried`,
      stage: s.stop ? s.carrying ? 'Drop off food' : 'Pick up food' : 'Waiting for new orders',
      stop: s.stop?.name || `${s.total} deliveries this shift`,
      distance: s.stop ? `${Math.round(s.distance)} m away · Walk to the stop to interact` : 'New orders will arrive automatically.',
      total: `${s.total} deliveries this shift` };
    const key = JSON.stringify([s.state, s.loading, values, s.orders.map((o) => [o.id, o.stage, Math.ceil(o.remaining), o.selected, o.stop.name])]);
    if (key === previous) return;
    previous = key;
    for (const [name, value] of Object.entries(values)) find(name).textContent = value;
    // Keep buttons in place while clocks tick, preserving keyboard focus and touch presses.
    for (const [id, row] of rows) if (!s.orders.some((o) => o.id === id)) { row.button.remove(); rows.delete(id); }
    for (const o of s.orders) {
      let row = rows.get(o.id);
      if (!row) {
        const button = document.createElement('button'), name = document.createElement('span'), timer = document.createElement('span');
        button.type = 'button'; button.className = 'delivery-order'; button.dataset.orderId = String(o.id);
        name.className = 'delivery-order-name'; timer.className = 'delivery-order-timer';
        button.append(name, timer); list.append(button); row = { button, name, timer }; rows.set(o.id, row);
      }
      row.name.textContent = `#${o.id} · ${o.stage === 'to-pickup' ? 'Pick up' : o.stage === 'to-drop-off' ? 'Deliver' : o.stage === 'expired' ? o.expiredStage === 'to-pickup' ? 'Pickup expired' : 'Delivery expired' : 'Delivered'} · ${o.stop.name}`;
      row.timer.textContent = pending(o) ? `${o.stage === 'to-pickup' ? 'Pickup' : 'Deliver'} ${clock(o.remaining)}`
        : o.stage === 'expired' ? '0:00' : '✓';
      row.button.disabled = s.state !== 'active' || !pending(o);
      row.button.setAttribute('aria-pressed', String(o.selected));
      row.timer.classList.toggle('delivery-urgent', pending(o) && o.remaining <= 30);
    }
    details.hidden = s.state === 'idle'; end.hidden = s.state === 'idle' && !s.loading;
    find('carried').hidden = s.state === 'idle';
    action.hidden = s.state === 'active'; action.disabled = s.loading;
    action.textContent = s.loading ? 'Loading addresses…' : 'Start shift';
  }
  update();
  return { update, dispose() {
    action.removeEventListener('click', start); end.removeEventListener('click', stop); list.removeEventListener('click', select);
    list.removeEventListener('keydown', listKeys); list.removeEventListener('keyup', listKeys);
  } };
}
