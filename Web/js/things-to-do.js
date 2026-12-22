// Where each thing on the bucket list is and what starts it, what's under way now, and which of them can't be on at
// once: the one place that knows every feature by name, so they needn't know each other (bucket-list.js has the list,
// game-panel.js draws it, one-thing.js keeps it to one at a time).
//
// `g` is the game (main.js): the features themselves, some of them made after this is, so each is read as it's needed.
import { TELEPORT_LOCATIONS, LANDMARKS } from './city-config.js';
import { THING } from './bucket-list.js';

const nearestOf = (list, p) => {
  let best = null, d = Infinity;
  for (const o of list) { const e = (o.x - p.x) ** 2 + (o.z - p.z) ** 2; if (e < d) { d = e; best = o; } }
  return best;
};

export function createThingsToDo(g) {
  const here = () => g.cm.getActiveEntity().position;
  const spot = (at, label) => (at && Number.isFinite(at.x) ? { x: at.x, z: at.z, heading: at.heading, label } : null);
  const mission = (id) => g.missions?.quests.find((q) => q.id === id)?.target;
  const oneOf = (list, map) => spot(nearestOf(list.map(map), here()));

  // where the ones without a Teleport place of their own are: the nearest of theirs, as it stands now
  const places = {
    tarot: () => { const w = nearestOf(['witch-diag', 'witch-kerrytown', 'witch-georgetown'].map((k) => TELEPORT_LOCATIONS[k]).filter(Boolean), here()); return spot(w, 'A witch'); },
    boober: () => { const b = nearestOf(g.boobers(), here()); return spot(b, 'The Boober'); },
    errands: () => {
      const q = g.errands, left = [...q.book.quests.values()].filter((o) => !q.book.isActive(o.id) && !q.book.isDone(o.id) && q.places[o.giver]).map((o) => q.places[o.giver]);
      const n = nearestOf(left, here());
      return spot(n, n?.name);
    },
    backpack: () => spot(g.backpack.destination || g.backpackStudent, 'The student'),
    coffee: () => spot(mission('comet-coffee'), 'Comet Coffee'),
    northrace: () => spot(mission('north-campus-race'), 'The start line'),
    diagfight: () => spot(mission('diag-fight'), 'The Diag'),
    shrine: () => spot(g.shrineAt, 'The Diag Shrine'),
    hoops: () => { const c = oneOf(g.basketball.courts, (o) => ({ x: o.cx, z: o.cz })); return c && { ...c, label: 'The nearest court' }; },
    homer: () => spot(g.baseball.home, 'Home plate'),
    fieldgoal: () => spot(g.fieldGoal.from, 'The kicking spot'),
    cricket: () => spot(g.cricket.crease, 'The crease'),
    golf: () => { const l = oneOf(LANDMARKS.filter((o) => o.art === 'golf'), (o) => o); return l && { ...l, label: 'The nearest course' }; },
    fish: () => { const s = oneOf(g.fishing.spotsHere(), (o) => o); return s && { ...s, label: 'The nearest fishing spot' }; },
    skill: () => { const s = nearestOf(g.skillStops, here()); return spot(s, s?.name); },
    gameday: () => { const n = g.gameDay.progress.next; return spot(n, n?.name); },
    bank: () => { const b = oneOf(g.banks, (o) => o.entrance); return b && { ...b, label: 'The nearest bank' }; },
    firecall: () => g.fireCall.where
  };
  function where(id) {
    if (places[id]) { try { return places[id](); } catch { return null; } }
    const at = THING.get(id)?.at, t = at && TELEPORT_LOCATIONS[at];
    if (!t) return null;
    return spot(t, LANDMARKS.find((l) => l.id === at)?.short);
  }

  // on foot at a place, a few metres short of it and facing it
  function walkUp(at, short = 5) {
    if (!at || !g.foot()) return false;
    const h = at.heading;
    const x = h == null ? at.x + short : at.x, z = at.z;
    return !!g.teleport(x, z, h ?? Math.atan2(at.x - x, at.z - z));
  }
  const say = (text, secs = 4) => g.notice(text, secs);
  const walkTo = (id, words, short) => () => { if (walkUp(where(id), short) && words) say(words); };
  const dress = () => g.panel.show('style');

  // what Go does: starts it here if it can start here, or takes you to where it starts
  const starts = {
    diag: walkTo('diag', null),
    tarot: walkTo('tarot', 'F at her table has your cards read', 0),
    tour: () => { if (!g.tour.running) g.tour.toggle(); },
    cluehunt: () => g.startClueHunt(),
    itemhunt: () => document.getElementById('hunt-setup').showPopover(),
    murals: () => document.getElementById('mural-quest').showPopover(),
    postcard: () => g.postcard.open(),
    blockm: () => { const t = TELEPORT_LOCATIONS.diag; if (g.foot() && g.teleport(t.x, t.z, t.heading)) say('The bronze M is on the walk ahead. They say you fail your next exam if you step on it'); },
    carillon: () => g.playBells(),
    boober: walkTo('boober', 'F by the maize pedal cab hails it', 8),
    talk: walkTo('talk', 'Walk up to somebody and wait: they will speak up'),
    squirrel: () => g.beSquirrel(),
    eagle: () => g.travelBy('eagle'),
    ufo: () => { if (g.foot()) g.ufo.summon(); },
    gear: dress, pet: dress, powers: dress,
    streetrace: () => g.raceHere(),
    nightrun: () => document.getElementById('nightrun-pick').showPopover(),
    monaco: () => g.goToTrack(),
    northrace: () => { const at = where('northrace'); if (g.cm.activeMode !== 'car') g.travelBy('car'); g.missions.start('north-campus-race'); g.teleport(at.x + 12, at.z, Math.PI); },
    backpack: walkTo('backpack', null),
    coffee: () => { g.missions.start('comet-coffee'); walkUp(where('coffee'), 0); },
    eats: () => { g.phone(true); if (g.foodDelivery.state === 'idle') g.foodDelivery.startShift(); },
    rides: () => { if (g.cm.activeMode !== 'car') g.travelBy('car'); setTimeout(() => { if (!g.rideShare.online) g.rideShare.press(); }, 400); },
    shift: walkTo('shift', 'E at a shop front asks for a job there'),
    errands: walkTo('errands', 'J by the maize beacon takes the errand', 0),
    firecall: () => g.fireCall.start(),
    fight: () => g.toTheRing(),
    creatures: () => g.nightCreatures(true),
    shrine: walkTo('shrine', 'U at the shrine starts the trial', 6),
    diagfight: () => { g.missions.start('diag-fight'); walkUp(where('diagfight'), 14); },
    paint: () => { if (g.foot() && !g.paintball.drawn) g.paintball.draw(true); say('Hold Q to aim, click to fire. Tab puts it away'); },
    build: () => { if (g.foot() && !g.build.active) g.toggleBuild(); },
    hoops: () => { const c = where('hoops'); if (c) g.toCourt(c.x, c.z); say('F on the court starts a shootaround'); },
    homer: walkTo('homer', 'F at home plate starts the game', 2),
    fieldgoal: walkTo('fieldgoal', 'F here takes you to the kick', 2),
    cricket: walkTo('cricket', 'F at the crease starts the innings', 2),
    golf: () => { const l = nearestOf(LANDMARKS.filter((o) => o.art === 'golf'), here()); g.toGolf(l); },
    fish: () => { const s = where('fish'); if (s) g.toFishing(s.x, s.z); say('F here casts a line'); },
    darts: () => g.darts.start(),
    rps: walkTo('rps', 'Stand right by somebody and press Start Game over their head'),
    skill: () => g.campus.tree(),
    gameday: () => { document.body.classList.add('show-gameday'); walkUp(where('gameday')); },
    bank: walkTo('bank', 'E goes in. Hold E at the safe, and do not stand by the guard', 2),
    jets: () => { g.travelBy('helicopter'); say('They come at four stars. Stay clear of them in the air for a minute'); },
    wreck: () => { if (g.cm.activeMode !== 'car') g.travelBy('car'); say('About 55 mph into something solid does it. Get out when it catches fire'); }
  };
  function start(id) {
    const go = starts[id];
    // (nowhere to go to from inside a bank but out of its door)
    if (g.inBank?.()) { say('Leave the bank first: E at the door', 2.5); return; }
    if (go) go();
  }

  // Every quest-like thing under way, a row each for the card and the list (game-panel.js): what it is, what to do now,
  // and where, if knowing where doesn't give the puzzle away; and `stop`, when it can be dropped
  function rows() {
    const out = [];
    const m = g.missions?.active;
    if (m) {
      const d = g.missions.describe(m);
      out.push({ id: 'mission', kicker: d.type.label, title: m.name, step: g.missions.hintWords() || m.place,
        where: m.target ? { x: m.target.x, z: m.target.z, label: m.name } : null, stop: () => g.missions.stop() });
    }
    const gd = g.gameDay.progress;
    if (gd.visited > 0 && gd.visited < gd.total) {
      out.push({ id: 'gameday', kicker: `Game Day, ${gd.visited} of ${gd.total}`, title: 'Visit the three tailgates',
        step: `Next is the one at ${gd.next.name}`, where: { x: gd.next.x, z: gd.next.z, label: gd.next.name } });
    }
    const bm = g.blockM.progress;
    if (bm.state === 'active') {
      // (a riddle for a place: no arrow to it)
      out.push({ id: 'blockm', kicker: `Riddle ${bm.solved + 1} of ${bm.total}`, title: 'The Curse of the Block M', step: bm.riddle, where: null, stop: () => g.blockM.reset() });
    }
    const mu = g.murals.progress;
    if (mu.stamps > 0 && mu.stamps < mu.total) {
      out.push({ id: 'murals', kicker: `${mu.stamps} of ${mu.total} found`, title: 'Mural Detective', step: mu.clue, where: null, stop: () => g.murals.reset() });
    }
    const walk = g.clueHunt;
    if (walk.active) {
      const stop = walk.target;
      out.push({ id: 'cluehunt', kicker: `Clue ${walk.completed + 1} of ${walk.stops.length}`, title: 'Clue Hunt',
        step: walk.searching ? stop.clue : `${stop.instruction} on foot`,
        where: walk.searching ? null : { x: stop.x, z: stop.z, label: stop.name }, stop: () => g.stopClueHunt() });
    }
    if (g.tour?.running) {
      const stop = g.tour.stops[g.tour.next];
      out.push({ id: 'tour', kicker: `Stop ${g.tour.next + 1} of ${g.tour.stops.length}`, title: 'The campus tour',
        step: `Walk to ${stop.title}`, where: { x: stop.x, z: stop.z, label: stop.title }, stop: () => g.tour.stop() });
    }
    const oracle = g.witch.errand;
    if (oracle) {
      // (it waits: taken up from the list, it doesn't push what's being done off the card)
      out.push({ id: 'oracle', quiet: true, kicker: 'The oracle sends you', title: oracle.title, step: `Go to ${oracle.place} and the reading comes true`,
        where: { x: oracle.x, z: oracle.z, label: oracle.place }, stop: () => g.witch.dropErrand() });
    }
    const pack = g.backpack;
    if (pack.stage === 'searching' || pack.stage === 'carrying') {
      const to = pack.destination, looking = pack.stage === 'searching';
      out.push({ id: 'backpack', kicker: 'A favor', title: 'The lost backpack',
        step: looking ? 'Find the maize backpack by Burton Tower' : 'Bring it back to the student on the Diag',
        where: to ? { x: to.x, z: to.z, label: looking ? 'The backpack' : 'The student' } : null });
    }
    if (g.foodDelivery.state !== 'idle') {
      const s = g.foodDelivery.status();
      out.push({ id: 'eats', kicker: `A2 Eats, ${s.delivered} of ${s.quota}`, title: s.stop ? `${s.carrying ? 'Deliver to' : 'Pick up at'} ${s.stop.name}` : 'On shift',
        step: s.stop ? 'On foot, F at the door' : `${s.offers} offers waiting on your phone (P)`,
        where: Number.isFinite(s.stop?.x) ? { x: s.stop.x, z: s.stop.z, label: s.stop.name } : null, stop: () => g.foodDelivery.endShift() });
    }
    if (g.patrol.on) {
      out.push({ id: 'creatures', kicker: `${g.creatures.hearts} hearts left`, title: `${g.creatures.score} night creatures chased off`,
        step: g.creatures.over ? 'Round over: Restart to go again' : 'Tab draws your marker, Q aims, click fires',
        where: null, stop: () => g.nightCreatures(false) });
    }
    if (g.rideShare?.online) {
      const r = g.rideShare.ride, st = g.rideShare.state;
      out.push({ id: 'rides', kicker: 'A2 Rides', title: r ? `${r.name} to ${r.place}` : 'Waiting for a request',
        step: st === 'offer' ? 'U takes it' : st === 'pickup' ? `Pick up ${r.name} at the curb` : st === 'riding' ? `Drop ${r.name} at ${r.place}` : 'Drive around: requests come in',
        where: st === 'pickup' ? { x: r.from.x, z: r.from.z, label: r.name } : st === 'riding' ? { x: r.to.x, z: r.to.z, label: r.place } : null,
        stop: () => g.rideShare.goOffline('You went offline') });
    }
    if (g.fireCall.active) {
      out.push({ id: 'firecall', kicker: `Fire call, ${g.fireCall.left} s`, title: `Car fire on ${g.fireCall.street}`, step: 'Point the truck at it and hold Z', where: g.fireCall.where, stop: () => g.fireCall.stop() });
    }
    if (g.hunt?.active) out.push({ id: 'itemhunt', kicker: 'Item Hunt', title: 'Find the five crystals', step: 'The card says how far and how high', where: null, stop: () => g.hunt.stop() });
    const race = g.streetRace;
    if (race?.active) {
      const gate = race.route.gates[race.next];
      out.push({ id: 'race', kicker: `Checkpoint ${Math.min(race.next + 1, race.route.gates.length)} of ${race.route.gates.length}`, title: race.route.name, step: '',
        where: gate ? { x: gate.x, z: gate.z, label: 'The next ring' } : null, stop: () => race.stop('Race over') });
    }
    if (g.nightRun.active) out.push({ id: 'nightrun', kicker: 'Race', title: 'Kerrytown Night Run', step: 'Through the gates to the finish', where: null, own: true, stop: () => g.nightRun.quit('Night Run over') });
    // (a game with nothing to say of itself here still says it's what's on, and how to leave it)
    for (const s of sessions) if (s.game && s.active() && !out.some((r) => r.id === s.id)) out.push({ id: s.id, kicker: 'Playing', title: s.game, step: '', where: null, stop: s.stop });
    return out;
  }

  // The ones that have you to themselves (one-thing.js): starting one ends the one before. The errands, the tour's walk
  // and the riddles wait in the background instead, and have only one another's routes to share
  const sessions = [
    { id: 'eats', name: 'Your A2 Eats shift', active: () => g.foodDelivery.state !== 'idle', stop: () => { g.foodDelivery.endShift(); g.phone(false); } },
    { id: 'rides', name: 'A2 Rides', active: () => !!g.rideShare?.online, stop: () => g.rideShare.goOffline(null) },
    { id: 'firecall', name: 'The fire call', active: () => g.fireCall.active, stop: () => g.fireCall.stop() },
    { id: 'race', name: 'The street race', active: () => !!g.streetRace?.active, stop: () => g.streetRace.stop() },
    { id: 'nightrun', name: 'The Night Run', active: () => g.nightRun.active, stop: () => g.nightRun.quit() },
    { id: 'monaco', name: 'Monaco', game: 'Circuit de Monaco', active: () => g.racetrack.active, stop: () => g.leaveTrack('car') },
    { id: 'mission', name: 'What you were on', active: () => !!(g.missions?.racing || g.missions?.fighting), stop: () => g.missions.stop() },
    { id: 'hunt', name: 'The Item Hunt', active: () => !!g.hunt?.active, stop: () => g.hunt.stop() },
    { id: 'fight', name: 'The bout', game: 'Fight Night', active: () => g.fightNight.active, stop: () => g.fightNight.quit() },
    { id: 'creatures', name: 'The night patrol', active: () => g.patrol.on, stop: () => g.nightCreatures(false) },
    { id: 'shrine', name: 'The shrine trial', game: 'The Diag Shrine', active: () => g.shrineTrial.active, stop: () => g.shrineTrial.reset() },
    { id: 'build', name: 'Build Mode', game: 'Build Mode', active: () => g.build.active, stop: () => g.build.quit() },
    { id: 'darts', name: 'Parachute Darts', game: 'Parachute Darts', active: () => g.darts.playing, stop: () => g.darts.close() },
    { id: 'hoops', name: 'Your shootaround', game: 'Basketball', active: () => g.basketball.active, stop: () => g.basketball.quit() },
    { id: 'homer', name: 'The ball game', game: 'Baseball', active: () => g.baseball.active, stop: () => g.baseball.quit() },
    { id: 'fieldgoal', name: 'Kicking', game: 'Field goals', active: () => g.fieldGoal.active, stop: () => g.fieldGoal.quit() },
    { id: 'cricket', name: 'The cricket', game: 'Cricket', active: () => g.cricket.active, stop: () => g.cricket.quit() },
    { id: 'golf', name: 'Your round of golf', game: 'Golf', active: () => g.golf.active, stop: () => g.golf.quit() },
    { id: 'fishing', name: 'Fishing', game: 'Fishing', active: () => g.fishing.active, stop: () => g.fishing.quit() },
    { id: 'squirrel', name: 'Being a squirrel', game: 'A Diag squirrel', active: () => g.acorns.active, stop: () => g.acorns.quit() }
  ];
  // the two that walk you somewhere on the map's one route
  const walks = [
    { id: 'tour', name: 'The campus tour', active: () => !!g.tour?.running, stop: () => g.tour.stop() },
    { id: 'cluehunt', name: 'The Clue Hunt', active: () => g.clueHunt.active, stop: () => g.stopClueHunt() }
  ];
  return { where, start, rows, sessions, walks };
}
