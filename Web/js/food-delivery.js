// Session-only delivery rounds. Dependencies are supplied by main.js so the rules can run without the renderer.
export const DELIVERY_RULES = Object.freeze({ seconds: 180, pickupRadius: 15, dropOffRadius: 12,
  minDistance: 250, maxDistance: 900, restaurantRadius: 600 });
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
    result.push({ name, x: p.x, z: p.z });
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

export class FoodDelivery {
  constructor({ restaurants, loadAddresses, position, canInteract, map, notice = () => {}, onChange = () => {}, random = Math.random }) {
    Object.assign(this, { restaurants, loadAddresses, position, canInteract, map, notice, onChange, random });
    this.state = 'idle'; this.round = 0; this.delivered = 0; this.total = 0; this.remaining = 0;
    this.loading = false; this._generation = 0; this._ownsRoute = false; this._order = null;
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
      this.round = 1; this.total = 0;
      this._takeRoute();
      this._beginRound();
      return true;
    } catch (error) {
      if (generation === this._generation) this.notice(`Cannot start deliveries: ${error.message}`, 5);
      return false;
    } finally {
      if (generation === this._generation) { this.loading = false; this.onChange(); }
    }
  }

  startRound() {
    if (this.state !== 'round-clear' && this.state !== 'timeout') return false;
    if (this.state === 'round-clear') this.round++;
    // A timeout already restored the route; retry takes ownership again.
    if (!this._ownsRoute) this._takeRoute();
    this._beginRound();
    return true;
  }

  _takeRoute() {
    this._previousWaypoint = this.map.waypoint ? { ...this.map.waypoint } : null;
    this._ownsRoute = true;
  }

  _restoreRoute() {
    if (!this._ownsRoute) return;
    this.map.waypoint = this._previousWaypoint;
    this._ownsRoute = false;
  }

  _beginRound() {
    this.required = this.round + 1; this.delivered = 0; this.remaining = DELIVERY_RULES.seconds;
    this._used = new Set(); this._lastRestaurant = null; this.state = 'active';
    this._nextOrder(this.position());
    this.notice(`Round ${this.round}: deliver ${this.required} orders in 3 minutes.`, 4);
    this.onChange();
  }

  _pick(list) { return list[Math.floor(this.random() * list.length)]; }

  _nextOrder(origin) {
    const sorted = this.restaurants.slice().sort((a, b) => distance(a, origin) - distance(b, origin));
    let nearby = sorted.filter((p) => distance(p, origin) <= DELIVERY_RULES.restaurantRadius);
    if (!nearby.length) nearby = sorted.slice(0, 3);
    const alternatives = nearby.filter((p) => p !== this._lastRestaurant);
    const restaurant = this._pick(alternatives.length ? alternatives : nearby);
    const available = this._addresses.filter((p) => !this._used.has(p.name));
    if (!available.length) {
      this.state = 'timeout'; this._order = null; this._restoreRoute();
      this.notice('No unused addresses remain. End the shift or retry this round.', 5);
      return;
    }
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
    this._order = { restaurant, address, stage: 'to-pickup' };
    this.map.waypoint = { ...restaurant };
  }

  interactionLabel() {
    if (this.state !== 'active' || !this._order || !this.canInteract()) return '';
    const pickup = this._order.stage === 'to-pickup', target = pickup ? this._order.restaurant : this._order.address;
    if (distance(this.position(), target) > (pickup ? DELIVERY_RULES.pickupRadius : DELIVERY_RULES.dropOffRadius)) return '';
    return pickup ? 'Pick up food' : 'Drop off food';
  }

  interact() {
    if (!this.interactionLabel()) return false;
    if (this._order.stage === 'to-pickup') {
      this._order.stage = 'to-drop-off';
      this.map.waypoint = { ...this._order.address };
      this.notice('Food picked up. Follow the GPS to the delivery address.', 3);
    } else {
      const origin = this._order.address;
      this.delivered++; this.total++; this._order = null;
      if (this.delivered === this.required) {
        this.state = 'round-clear'; this.map.waypoint = null;
        this.notice(`Round ${this.round} clear! ${this.total} deliveries this shift.`, 4);
      } else {
        this._nextOrder(origin);
        this.notice(`Delivered! ${this.delivered} of ${this.required} orders complete.`, 3);
      }
    }
    this.onChange();
    return true;
  }

  update(dt) {
    if (this.state !== 'active') return;
    this.remaining = Math.max(0, this.remaining - (Number.isFinite(dt) ? Math.max(0, dt) : 0));
    if (this.remaining === 0) {
      this.state = 'timeout'; this._order = null; this._restoreRoute();
      this.notice(`Time's up: ${this.delivered}/${this.required} delivered · ${this.total} this shift.`, 5);
      this.onChange();
    }
  }

  endShift() {
    ++this._generation; this.loading = false; this._restoreRoute();
    this.state = 'idle'; this._order = null; this.onChange();
  }

  status() {
    const carrying = this.state === 'active' && this._order?.stage === 'to-drop-off';
    const stop = this._order && (carrying ? this._order.address : this._order.restaurant);
    return Object.freeze({ state: this.state, loading: this.loading, round: this.round, required: this.required || 2,
      delivered: this.delivered, total: this.total, remaining: this.remaining, carrying: !!carrying,
      stage: this._order?.stage || null, stop: stop ? Object.freeze({ ...stop }) : null,
      distance: stop ? distance(this.position(), stop) : null });
  }
}

export function deliveryHud(activity, root) {
  if (!root) return { update() {}, dispose() {} };
  const find = (name) => root.querySelector(`[data-delivery="${name}"]`);
  const action = find('action'), end = find('end'), details = find('details');
  const start = () => activity.state === 'idle' ? void activity.startShift() : activity.startRound();
  const stop = () => activity.endShift();
  action.addEventListener('click', start); end.addEventListener('click', stop);
  let previous = '';
  function update() {
    const s = activity.status(), seconds = Math.ceil(s.remaining);
    const values = { round: `Round ${s.round} · ${s.delivered}/${s.required} delivered`,
      timer: `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`,
      stage: s.state === 'round-clear' ? 'Round clear!' : s.state === 'timeout' ? "Time's up" : s.carrying ? '🛍 Carrying food · Drop off' : 'Pick up food',
      stop: s.stop?.name || `${s.total} deliveries this shift`,
      distance: s.stop ? `${Math.round(s.distance)} m away · Get out and walk to interact` : 'Ready for another round?',
      total: `${s.total} deliveries this shift` };
    const key = JSON.stringify([s.state, s.loading, values]);
    if (key === previous) return;
    previous = key;
    for (const [name, value] of Object.entries(values)) find(name).textContent = value;
    details.hidden = s.state === 'idle'; end.hidden = s.state === 'idle' && !s.loading;
    find('timer').hidden = s.state === 'idle';
    action.hidden = s.state === 'active'; action.disabled = s.loading;
    action.textContent = s.loading ? 'Loading addresses…' : s.state === 'round-clear' ? 'Next round'
      : s.state === 'timeout' ? 'Retry round' : 'Start shift';
    find('timer').classList.toggle('delivery-urgent', s.state === 'active' && seconds <= 30);
  }
  update();
  return { update, dispose() { action.removeEventListener('click', start); end.removeEventListener('click', stop); } };
}
