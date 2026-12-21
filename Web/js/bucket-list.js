// The Ann Arbor bucket list: everything there is to do in the game, once, in one list, and what doing it is worth. It's
// what makes the students' features one game: whichever of them you play, it pays into the one wallet (money.js) and
// stamps the one list, and the stamps take you from Freshman to Legend, each year paying more than the last.
//
// The rules only, with no page and no three.js in them, so Node can test them (tests/bucket-list.test.mjs). The panel is
// game-panel.js's; what starts each thing, and where it is, main.js's.
//
// An entry:
//   id     what a feature reports when it's done (game-events.js report)
//   name   what you do, as a thing to have done
//   how    how it's done, a line
//   kind   which part of the list it's in (KINDS), and which tarot suit is lucky for it (fortuneOf)
//   by     the GitHub names of the students whose feature it is
//   at     where it is: a Teleport place's id (city-config.js), for the map, the distance and the route
//   cash   what the first time pays
//   again  what each time after pays (0 for the ones that pay their own way, as a delivery does)
//   count  how many times it has to be done for the stamp (once, unless said)
//   night  it only happens at night

export const KINDS = {
  explore: { name: 'Explore', color: '#4cd18a' },
  race: { name: 'Races', color: '#ff9d3a' },
  work: { name: 'Work', color: '#ffcb05' },
  play: { name: 'Games', color: '#5cb8ff' },
  trouble: { name: 'Trouble', color: '#ff6b6b' }
};

export const THINGS = [
  // --- explore
  { id: 'diag', kind: 'explore', name: 'Find the Diag', how: 'Pick up the postcard by the guide, on foot', by: ['siddikumich'], at: 'diag', cash: 25 },
  { id: 'tarot', kind: 'explore', name: 'Have your cards read', how: 'Sit with one of the three witches: her card brings luck', by: ['torallify'], at: 'witch-diag', cash: 25, again: 0 },
  { id: 'tour', kind: 'explore', name: 'Walk the campus tour', how: 'Eight stops on foot, with the story behind each', by: ['JhongLi91'], at: 'union', cash: 80, again: 20 },
  { id: 'cluehunt', kind: 'explore', name: 'Solve the Clue Hunt', how: 'Three landmarks, with a clue to work out at each', by: ['QINGPENGLAM'], at: 'burton', cash: 75, again: 25 },
  { id: 'itemhunt', kind: 'explore', name: 'Finish an Item Hunt', how: 'Five crystals somewhere in town, against the clock', by: ['Blanku-cloud'], cash: 90, again: 40 },
  { id: 'murals', kind: 'explore', name: 'Mural Detective', how: 'Find the murals and answer their questions', by: ['andrewle10'], cash: 75, again: 20 },
  { id: 'postcard', kind: 'explore', name: 'Match the Graffiti Alley postcard', how: 'Stand where the photo was taken and take it again', by: ['QINGPENGLAM'], at: 'graffiti', cash: 50, again: 0 },
  { id: 'blockm', kind: 'explore', name: 'Break the Curse of the Block M', how: 'Step on the M, if you dare, then solve three riddles', by: ['ShuangmingYou'], at: 'diag', cash: 80, again: 0 },
  { id: 'carillon', kind: 'explore', name: 'Echo the Carillon', how: 'Burton Tower plays a tune: play it back', by: ['hashirm1'], at: 'burton', cash: 50, again: 15 },
  { id: 'boober', kind: 'explore', name: 'Ride the Boober', how: 'Hail the downtown pedal cab from the curb and pick a stop', by: ['manishikab'], at: 'mainst', cash: 30, again: 0 },
  { id: 'talk', kind: 'explore', name: 'Hear out three strangers', how: 'People on the street have things to say: stand by them', by: ['yangtom0516'], at: 'mainst', cash: 30, again: 0, count: 3 },
  { id: 'squirrel', kind: 'explore', name: 'Bury an acorn', how: 'Be a Diag squirrel and put one away for winter', by: ['Shiwenree'], at: 'diag', cash: 35, again: 0 },
  { id: 'eagle', kind: 'explore', name: 'Ride a thermal as a bald eagle', how: 'Circle in a teal ring on the map until it lifts you', by: ['aaljoudi'], at: 'arb', cash: 50, again: 0 },
  { id: 'ufo', kind: 'explore', name: 'Get taken by the UFO', how: 'Stand still outside at night, or press the period key', by: ['ayanumich'], cash: 60, again: 0, night: true },
  { id: 'gear', kind: 'explore', name: 'Wear maize and blue', how: 'Buy a shirt or a hat, or get gear at the M Den', by: ['MollyRich1', 'aaljoudi'], cash: 20, again: 0 },
  { id: 'pet', kind: 'explore', name: 'Adopt a pet', how: 'A dog, a cat or a ferret: each has its own way to help', by: ['pereddysruthi21'], cash: 20, again: 0 },
  { id: 'powers', kind: 'explore', name: 'Try on some powers', how: 'Play as the angel, the devil or the frog', by: ['XuiZhen'], cash: 20, again: 0 },
  // --- races
  { id: 'streetrace', kind: 'race', name: 'Finish a street race', how: 'Through live traffic to a landmark, or to your map pin', by: ['vivek-nayyar'], cash: 75, again: 40 },
  { id: 'nightrun', kind: 'race', name: 'Finish the Kerrytown Night Run', how: 'Five rivals and 2.1 km, from the Market to the rails', by: ['snkris1'], at: 'kerrytown', cash: 120, again: 50 },
  { id: 'monaco', kind: 'race', name: 'Lap the Circuit de Monaco', how: 'The real lap, laid out past the countryside', by: ['vivek-nayyar'], cash: 90, again: 40 },
  { id: 'northrace', kind: 'race', name: 'Win the North Campus race', how: 'Pierpont Commons to the Union, ahead of the clock', by: ['aroraarnav'], cash: 100, again: 40 },
  // --- work
  { id: 'backpack', kind: 'work', name: 'Return the lost backpack', how: 'A student on the Diag left it by Burton Tower', by: ['wenqiw777'], at: 'diag', cash: 40, again: 0 },
  { id: 'coffee', kind: 'work', name: 'Get coffee at Comet Coffee', how: 'Order at the door in Nickels Arcade and wait for it', by: ['aroraarnav'], at: 'nickels', cash: 25, again: 5 },
  { id: 'eats', kind: 'work', name: 'Deliver an A2 Eats order', how: 'Take an order on your phone, pick it up and drop it off', by: ['xuz24'], cash: 30, again: 0 },
  { id: 'rides', kind: 'work', name: 'Drive for A2 Rides', how: 'Take a rider where they are going, and keep them happy', by: ['DrewDame'], cash: 30, again: 0 },
  { id: 'shift', kind: 'work', name: 'Work a full shift', how: 'Walk up to any shop front and press E to apply', by: ['vypexe'], at: 'mainst', cash: 30, again: 0 },
  { id: 'errands', kind: 'work', name: 'Run three errands', how: 'Maize beacons around town, each somebody asking a favor', by: ['henrz05', 'khanaw001'], at: 'library', cash: 100, again: 0, count: 3 },
  { id: 'firecall', kind: 'work', name: 'Answer a fire call', how: 'Take the fire truck to a burning car and put it out', by: ['mbrizzio', 'VamanR06'], cash: 80, again: 60 },
  // --- games
  { id: 'fight', kind: 'play', name: 'Win a bout at Fight Night', how: 'The ring at midfield in the Big House, at night', by: ['Kayshiab'], at: 'stadium', cash: 100, again: 40, night: true },
  { id: 'creatures', kind: 'play', name: 'Chase off five night creatures', how: 'Raccoons, coyotes and a bear against your paintball marker', by: ['partypancake8'], at: 'arb', cash: 80, again: 5, count: 5, night: true },
  { id: 'shrine', kind: 'play', name: 'Clear a wave at the Diag Shrine', how: 'Seven waves of guardians, a bat and a sword', by: ['shmarvin'], at: 'diag', cash: 70, again: 25 },
  { id: 'diagfight', kind: 'play', name: 'Break up a fight on the Diag', how: 'Punch and parry until they think better of it', by: ['aroraarnav'], at: 'diag', cash: 60, again: 20 },
  { id: 'paint', kind: 'play', name: 'Paint ten people', how: 'Tab draws your marker. The police do not find it funny', by: ['sammy-koch'], cash: 40, again: 0, count: 10 },
  { id: 'build', kind: 'play', name: 'Open a chest in Build Mode', how: 'Chests stand by benches all over town', by: ['aplong'], cash: 40, again: 0 },
  { id: 'hoops', kind: 'play', name: 'Make three shots in a row', how: 'Any basketball court in town: F on the court', by: ['wenbinbuilds'], cash: 50, again: 10 },
  { id: 'homer', kind: 'play', name: 'Hit a home run', how: 'Home plate at Ray Fisher Stadium', by: ['glenngriggs'], cash: 60, again: 15 },
  { id: 'fieldgoal', kind: 'play', name: 'Kick a field goal at the Big House', how: 'From outside the north wall, or the kick spot', by: ['glenngriggs'], at: 'stadium', cash: 40, again: 8 },
  { id: 'cricket', kind: 'play', name: 'Win at pickup cricket', how: 'Two overs and three wickets at Fuller Park', by: ['glenngriggs'], cash: 60, again: 20 },
  { id: 'golf', kind: 'play', name: 'Play a hole of golf', how: 'Any tee on the four courses in town', by: ['glauer1859'], at: 'golf-university-of-michigan-golf-course', cash: 40, again: 10 },
  { id: 'fish', kind: 'play', name: 'Land a fish from the Huron', how: 'The blue fish signs on the map', by: [], at: 'gallup', cash: 40, again: 12 },
  { id: 'darts', kind: 'play', name: 'Land on the Parachute Darts target', how: 'A jump over Pioneer High: steer for the middle', by: ['QINGPENGLAM'], at: 'pioneer', cash: 60, again: 15 },
  { id: 'rps', kind: 'play', name: 'Win at rock, paper, scissors', how: 'Stand right by somebody on the street and ask', by: ['jingminm'], at: 'mainst', cash: 25, again: 5 },
  { id: 'skill', kind: 'play', name: 'Earn a Campus Skill', how: 'Train at the IMSB, East Hall or Rick’s', by: ['esaba12'], cash: 50, again: 0 },
  { id: 'gameday', kind: 'play', name: 'Visit the three tailgates', how: 'Pioneer, the golf course and Burns Park on Game Day', by: ['AnirudhA776'], at: 'stadium', cash: 90, again: 0 },
  // --- trouble
  { id: 'bank', kind: 'trouble', name: 'Get away with a bank job', how: 'Hold E at the safe, then lose the police', by: ['halhoff'], cash: 0, again: 0 },
  { id: 'jets', kind: 'trouble', name: 'Outrun the police jets', how: 'Get wanted in the helicopter, and get away in it', by: ['NikhilRN18'], cash: 0, again: 0 },
  { id: 'wreck', kind: 'trouble', name: 'Total a car', how: 'Hit something hard enough and stand well back', by: ['VamanR06'], cash: 0, again: 0 }
];
export const THING = new Map(THINGS.map((t) => [t.id, t]));

// The five things a new player is led through, in order. Each teaches one part of the game with one student's feature:
// the way there on the map, a person to talk to, a job on foot, the store, and the car
export const ORIENTATION = ['diag', 'tarot', 'backpack', 'gear', 'streetrace'];

// The years: stamps to get there, and how much more everything pays
export const YEARS = [
  { name: 'Freshman', at: 0, bonus: 0 },
  { name: 'Sophomore', at: 5, bonus: 0.1 },
  { name: 'Junior', at: 12, bonus: 0.2 },
  { name: 'Senior', at: 22, bonus: 0.35 },
  { name: 'Graduate', at: 34, bonus: 0.5 },
  { name: 'Legend', at: THINGS.length, bonus: 1 }
];

// What a tarot card brings (witch.js): each suit is lucky for one part of the list, the Major Arcana for all of it.
const SUIT_LUCK = { Cups: 'explore', Wands: 'race', Pentacles: 'work', Swords: 'play' };
export const FORTUNE_MINUTES = 15;
export function fortuneOf(card, now, minutes = FORTUNE_MINUTES) {
  if (!card) return null;
  const kind = card.major ? 'all' : SUIT_LUCK[card.suit];
  if (!kind) return null;
  return { card: card.name, kind, times: card.major ? 1.5 : 2, until: now + minutes * 60e3 };
}
export function fortuneWords(f) {
  if (!f) return '';
  return f.kind === 'all' ? `${f.card}: everything pays ${f.times}×` : `${f.card}: ${KINDS[f.kind].name.toLowerCase()} pays ${f.times}×`.replace('races pays', 'races pay').replace('games pays', 'games pay').replace('explore pays', 'exploring pays');
}

const whole = (n) => (Number.isInteger(n) && n > 0 ? n : 0);

// The player's own: what's stamped, how far along the counted ones are, and the luck they're carrying. `pay(dollars,
// why)` is the wallet's; `extra(kind)` anything else that makes a kind of thing pay more just now, as [{ why, times }]
export class BucketList {
  constructor({ saved = null, pay = () => {}, keep = () => {}, now = () => Date.now(), extra = () => [] } = {}) {
    this.pay = pay;
    this.keep = keep;
    this.now = now;
    this.extra = extra;
    // (a save that isn't what it should be is read for what it's got, not trusted)
    const done = saved && typeof saved.done === 'object' && saved.done ? saved.done : {};
    const part = saved && typeof saved.part === 'object' && saved.part ? saved.part : {};
    this.done = Object.fromEntries(THINGS.filter((t) => whole(done[t.id])).map((t) => [t.id, whole(done[t.id])]));
    this.part = Object.fromEntries(THINGS.filter((t) => !this.done[t.id] && whole(part[t.id])).map((t) => [t.id, whole(part[t.id])]));
    const f = saved?.fortune;
    this.fortune = f && Number.isFinite(f.until) && Number.isFinite(f.times) && (f.kind === 'all' || KINDS[f.kind]) ? { ...f } : null;
    this.greeted = !!saved?.greeted;
  }

  toJSON() { return { v: 1, done: this.done, part: this.part, fortune: this.fortune, greeted: this.greeted }; }
  save() { this.keep(this.toJSON()); }
  reset() { this.done = {}; this.part = {}; this.fortune = null; this.greeted = false; this.save(); }

  has(id) { return !!this.done[id]; }
  get stamps() { return Object.keys(this.done).length; }
  get total() { return THINGS.length; }
  get yearIndex() { let i = 0; while (i + 1 < YEARS.length && this.stamps >= YEARS[i + 1].at) i++; return i; }
  get year() { return YEARS[this.yearIndex]; }
  get nextYear() { return YEARS[this.yearIndex + 1] || null; }
  countOf(kind) { const all = THINGS.filter((t) => t.kind === kind); return { done: all.filter((t) => this.has(t.id)).length, total: all.length }; }

  // the luck on now, or null once it has run out
  luck() {
    if (this.fortune && this.now() >= this.fortune.until) { this.fortune = null; this.save(); }
    return this.fortune;
  }
  setFortune(card, minutes) {
    const f = fortuneOf(card, this.now(), minutes);
    if (f) { this.fortune = f; this.save(); }
    return f;
  }

  // what `base` dollars of a kind of work comes to now, and why: the year's bonus, the card, and what's on in town
  worth(base, kind) {
    const why = [];
    let times = 1;
    if (!(base > 0)) return { cash: 0, times: 1, why };
    if (this.year.bonus) { times *= 1 + this.year.bonus; why.push(`${this.year.name} +${Math.round(this.year.bonus * 100)}%`); }
    const f = this.luck();
    if (f && (f.kind === 'all' || f.kind === kind)) { times *= f.times; why.push(`${f.card} ${f.times}×`); }
    for (const e of this.extra(kind) || []) { times *= e.times; why.push(`${e.why} ${e.times}×`); }
    return { cash: Math.round(base * times), times, why };
  }

  // money made at something: paid with everything that makes it more, and what it came to
  earn(base, kind, why) {
    const w = this.worth(base, kind);
    if (w.cash) this.pay(w.cash, why);
    return w;
  }

  // Something done (game-events.js report). Answers what came of it for the page to show, or null when it counts for
  // nothing: { thing, first, part, count, cash, why, year (when it brought a new one) }
  finish(id, { times = 1 } = {}) {
    const t = THING.get(id);
    if (!t) return null;
    const need = t.count || 1;
    if (!this.has(id)) {
      const part = (this.part[id] || 0) + Math.max(1, whole(times));
      if (part < need) {
        this.part[id] = part;
        this.save();
        return { thing: t, first: false, part, count: need, cash: 0, why: [] };
      }
      const was = this.yearIndex;
      // (paid at the year they were in when they did it: the new year's bonus starts with the next)
      const w = this.earn(t.cash, t.kind, t.name);
      delete this.part[id];
      this.done[id] = 1;
      this.save();
      return { thing: t, first: true, part: need, count: need, cash: w.cash, why: w.why, year: this.yearIndex > was ? this.year : null };
    }
    this.done[id]++;
    const w = this.earn((t.again || 0) * (need > 1 ? Math.max(1, whole(times)) : 1), t.kind, t.name);
    this.save();
    return { thing: t, first: false, part: need, count: need, cash: w.cash, why: w.why };
  }

  // Things done before there was a list, stamped but not paid again: { id: times }
  credit(done) {
    for (const [id, n] of Object.entries(done)) {
      const t = THING.get(id);
      if (!t || this.has(id) || !whole(n)) continue;
      if (n >= (t.count || 1)) { this.done[id] = 1; delete this.part[id]; } else this.part[id] = n;
    }
    this.save();
  }

  // What to do next, best first: the orientation in its order until it's done; then what's near, not yet done, of a kind
  // the player has done least of, that can be done at this hour. `where(id)` gives { x, z } or null, `from` the player
  next({ from = null, where = () => null, night = false, howMany = 3 } = {}) {
    const lead = ORIENTATION.filter((id) => !this.has(id)).map((id) => THING.get(id));
    if (lead.length) return lead.slice(0, howMany);
    const share = Object.fromEntries(Object.keys(KINDS).map((k) => { const c = this.countOf(k); return [k, c.done / c.total]; }));
    return THINGS.filter((t) => !this.has(t.id)).map((t) => {
      const at = where(t.id);
      const far = at && from ? Math.hypot(at.x - from.x, at.z - from.z) : 900; // (what can start anywhere is a short walk)
      // (a thing for the night waits for it, trouble is never suggested before there's a choice of it)
      const cost = far / 1000 + share[t.kind] * 2.5 + (t.night && !night ? 3 : 0) + (t.kind === 'trouble' ? 2 : 0) - (this.part[t.id] ? 1 : 0);
      return { t, cost };
    }).sort((a, b) => a.cost - b.cost).slice(0, howMany).map((o) => o.t);
  }
}
