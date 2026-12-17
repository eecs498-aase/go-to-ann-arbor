// TourPlay (tour-play.js), played frame by frame on a fake page with a fake player, map, notice and chime
// (support/tour-harness.mjs). Most tests play the Huron River tour: Argo Cascades, Nichols Arboretum, Gallup Park.
import '../support/env.mjs';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { FakeElement } from '../support/fake-dom.mjs';

const { makeTour, besideViewpoint } = await import('../support/tour-harness.mjs');
const { ARRIVE, HOLD, START_HOLD, CARD_SECS, JUMP, KEEP_EVERY, PANEL_EVERY } = await import('../../Web/js/tour-play.js');
const { TOURS } = await import('../../Web/js/tour-data.js');

const text = (el) => el.textContent;
const sub = (row) => text(row.querySelector('.pop-sub'));
const name = (row) => text(row.querySelector('.pop-name'));
const cardLines = (h) => h.tour.card.children.map(text);
const routeTo = (stop) => ({ x: stop.tx, z: stop.tz, name: stop.name });
const near = (a, b, within = 1e-6) => Math.abs(a - b) <= within;

// a Huron River tour started with the player standing at its first stop (the first frame is never a jump)
function startedAtFirstStop(opts) {
  const h = makeTour(opts);
  h.tour.start('river');
  const s = h.stopOf('river', 0);
  h.moveTo(s.tx, s.tz);
  return h;
}

describe('TourPlay: the Tours menu', () => {
  test('fills the menu with its title and one row per tour', () => {
    const h = makeTour();
    assert.equal(h.menu.children[0].className, 'pop-title');
    assert.equal(text(h.menu.children[0]), 'Landmark tours');
    assert.deepEqual(h.menuRows().map((b) => b.dataset.tour), TOURS.map((t) => t.id));
  });

  test("a row gives the tour's name, stops, straight-line miles and travel hint", () => {
    const h = makeTour();
    const row = h.menuRow('river');
    assert.equal(name(row), 'Huron River');
    assert.equal(sub(row), `3 stops · ${(h.tour.tour('river').len / 1609.344).toFixed(1)} mi · By bike`);
    assert.match(sub(row), /^3 stops · \d+\.\d mi · By bike$/);
  });

  test('the row of the tour being played is marked and says which stop is next', () => {
    const h = makeTour();
    h.tour.start('river');
    assert.ok(h.menuRow('river').classList.contains('active'));
    assert.equal(sub(h.menuRow('river')), 'In progress · stop 1 of 3');
    assert.ok(!h.menuRow('campus').classList.contains('active'));
  });

  test('shows a Quit tour row only while a tour is played', () => {
    const h = makeTour();
    assert.equal(h.quitRow(), null);
    h.tour.start('river');
    assert.equal(name(h.quitRow()), 'Quit tour');
    assert.ok(h.menu.children.some((c) => c.className === 'pop-title' && text(c) === 'This tour'));
    h.tour.quit();
    assert.equal(h.quitRow(), null);
  });

  test("a finished tour's row has a check mark and its best time", () => {
    const h = makeTour({ saved: { tourRecords: { river: { done: 1, best: 872 } } } });
    assert.equal(name(h.menuRow('river')), 'Huron River ✓');
    assert.match(sub(h.menuRow('river')), / · best 14:32$/);
    assert.equal(name(h.menuRow('campus')), 'Central Campus');
  });

  test('a tour finished only with jumps has a check mark and no best time', () => {
    const h = makeTour({ saved: { tourRecords: { river: { done: 2, best: null } } } });
    assert.equal(name(h.menuRow('river')), 'Huron River ✓');
    assert.doesNotMatch(sub(h.menuRow('river')), /best/);
  });

  test("clicking a row starts its tour and closes the popover", () => {
    const h = makeTour();
    h.menuRow('river').click();
    assert.equal(h.tour.on.id, 'river');
    assert.equal(h.menu.popoverOpen, false);
  });

  test("clicking a row's name (inside the button) starts it too", () => {
    const h = makeTour();
    h.menuRow('downtown').querySelector('.pop-name').click();
    assert.equal(h.tour.on.id, 'downtown');
  });

  test('clicking the row of the tour being played does not start it again', () => {
    const h = makeTour();
    h.tour.start('river');
    h.wait(1);
    h.menuRow('river').click();
    assert.ok(near(h.tour.on.t, 1, 1e-9));
    assert.equal(h.notices.length, 1);
  });

  test('clicking Quit tour ends the tour, says so and records nothing', () => {
    const h = makeTour();
    h.tour.start('river');
    h.quitRow().click();
    assert.equal(h.tour.active, false);
    assert.deepEqual(h.notices.at(-1), { text: 'Huron River tour ended', secs: 2 });
    assert.equal(h.records(), null);
    assert.equal(h.savedTour(), null);
  });

  test("clicking the menu's title does nothing and leaves the popover open", () => {
    const h = makeTour();
    h.menu.children[0].click();
    assert.equal(h.tour.active, false);
    assert.equal(h.menu.popoverOpen, true);
  });

  test('works in a browser without popovers (no hidePopover)', () => {
    const h = makeTour({ menu: new FakeElement('div') });
    assert.doesNotThrow(() => h.menuRow('river').click());
    assert.equal(h.tour.on.id, 'river');
  });
});

describe('TourPlay: starting a tour', () => {
  test('before any tour, the panel and the card are on the page but hidden', () => {
    const h = makeTour();
    assert.ok(h.hud.contains(h.tour.panel));
    assert.ok(document.body.contains(h.tour.card));
    assert.equal(h.panelShown(), false);
    assert.equal(h.cardShown(), false);
    assert.equal(h.tour.active, false);
  });

  test("sets the GPS route to the first stop's viewpoint, with its name", () => {
    const h = makeTour();
    h.tour.start('river');
    assert.deepEqual(h.map.waypoint, routeTo(h.stopOf('river', 0)));
    assert.equal(h.map.waypoint.name, 'Argo Cascades');
  });

  test('says so in a notice', () => {
    const h = makeTour();
    h.tour.start('river');
    assert.deepEqual(h.notices, [{ text: 'Huron River tour · 3 stops · follow the route', secs: 3 }]);
  });

  test("shows the panel with the tour, the stop's number and its name", () => {
    const h = makeTour();
    h.tour.start('river');
    assert.equal(h.panelShown(), true);
    assert.equal(text(h.tour.panelHead), 'Huron River tour · 1 of 3');
    assert.equal(text(h.tour.panelNext), 'Argo Cascades');
  });

  test('saves the tour in progress', () => {
    const h = makeTour();
    h.tour.start('river');
    assert.deepEqual(h.savedTour(), { id: 'river', stop: 0, t: 0, jumped: false });
  });

  test('does nothing for a tour that does not exist', () => {
    const h = makeTour();
    h.tour.start('nope');
    assert.equal(h.tour.active, false);
    assert.equal(h.map.waypoint, null);
    assert.equal(h.notices.length, 0);
  });

  test('starting another tour ends the first, unrecorded, and routes to the new first stop', () => {
    const h = makeTour();
    h.tour.start('river');
    h.tour.start('campus');
    assert.equal(h.tour.on.id, 'campus');
    assert.equal(h.tour.on.stop, 0);
    assert.deepEqual(h.map.waypoint, routeTo(h.stopOf('campus', 0)));
    assert.equal(h.records(), null);
  });
});

describe('TourPlay: arriving at a stop', () => {
  test('nothing happens without a tour, even at a stop', () => {
    const h = makeTour();
    const s = h.stopOf('river', 0);
    h.moveTo(s.tx, s.tz);
    h.wait(5);
    assert.equal(h.map.waypoint, null);
    assert.equal(h.chimes.length, 0);
  });

  test('no time passes while there is no player to follow', () => {
    const h = makeTour();
    h.tour.start('river');
    h.cm.getActiveEntity = () => null;
    h.wait(5);
    assert.equal(h.tour.on.t, 0);
  });

  test("counts within ARRIVE metres of the stop's viewpoint", () => {
    const h = makeTour();
    h.tour.start('river');
    const p = besideViewpoint(h.stopOf('river', 0), ARRIVE - 1);
    h.moveTo(p.x, p.z);
    h.wait(START_HOLD + 0.2);
    assert.equal(h.tour.on.stop, 1);
    assert.equal(h.chimes.length, 1);
  });

  test('does not count a metre further out than ARRIVE', () => {
    const h = makeTour();
    h.tour.start('river');
    const p = besideViewpoint(h.stopOf('river', 0), ARRIVE + 1);
    h.moveTo(p.x, p.z);
    h.wait(10);
    assert.equal(h.tour.on.stop, 0);
    assert.equal(h.chimes.length, 0);
  });

  test("counts within ARRIVE metres of the landmark itself, away from the viewpoint", () => {
    const h = makeTour();
    h.tour.restore({ id: 'river', stop: 1, t: 0, jumped: false }); // Nichols Arboretum: viewpoint ~217 m from it
    const s = h.stopOf('river', 1);
    assert.ok(Math.hypot(s.tx - s.px, s.tz - s.pz) > ARRIVE * 2);
    h.moveTo(s.px, s.pz);
    h.wait(START_HOLD + 0.2);
    assert.equal(h.tour.on.stop, 2);
  });

  test('not for START_HOLD seconds after a start, even standing at the stop', () => {
    const h = startedAtFirstStop();
    h.wait(START_HOLD - 0.2);
    assert.equal(h.tour.on.stop, 0);
    h.wait(0.4);
    assert.equal(h.tour.on.stop, 1);
  });

  test("chimes at the player's position", () => {
    const h = startedAtFirstStop();
    h.wait(START_HOLD + 0.2);
    assert.deepEqual(h.chimes, [{ x: h.pos.x, z: h.pos.z }]);
  });

  test("shows the stop's card: its place in the tour, its name and its fact", () => {
    const h = startedAtFirstStop();
    h.wait(START_HOLD + 0.2);
    assert.equal(h.cardShown(), true);
    assert.deepEqual(cardLines(h), ['Huron River · stop 1 of 3', 'Argo Cascades', h.stopOf('river', 0).fact]);
  });

  test('moves the route, the panel and the menu on to the next stop', () => {
    const h = startedAtFirstStop();
    h.wait(START_HOLD + 0.2);
    assert.deepEqual(h.map.waypoint, routeTo(h.stopOf('river', 1)));
    assert.equal(text(h.tour.panelHead), 'Huron River tour · 2 of 3');
    assert.match(text(h.tour.panelNext), /^Nichols Arboretum/);
    assert.equal(sub(h.menuRow('river')), 'In progress · stop 2 of 3');
  });

  test('saves the next stop', () => {
    const h = startedAtFirstStop();
    h.wait(START_HOLD + 0.2);
    assert.equal(h.savedTour().stop, 1);
  });

  test('holds the next stop for HOLD seconds, so two close stops each get their card', () => {
    // the Michigan League and Burton Tower (campus stops 4 and 5): 34 m apart; between them is within ARRIVE of both
    const h = makeTour();
    h.tour.restore({ id: 'campus', stop: 3, t: 0, jumped: false });
    const a = h.stopOf('campus', 3), b = h.stopOf('campus', 4);
    h.moveTo((a.tx + b.tx) / 2, (a.tz + b.tz) / 2);
    h.wait(START_HOLD + 0.1);
    assert.equal(h.tour.on.stop, 4);
    assert.equal(cardLines(h)[1], 'Michigan League');
    h.wait(HOLD - 0.3);
    assert.equal(h.tour.on.stop, 4, 'Burton Tower counted before HOLD was up');
    h.wait(0.5);
    assert.equal(h.tour.on.stop, 5);
    assert.equal(cardLines(h)[1], 'Burton Memorial Tower');
    assert.equal(h.chimes.length, 2);
  });

  test('the card goes away after CARD_SECS', () => {
    const h = startedAtFirstStop();
    h.wait(START_HOLD + 0.2);
    h.wait(CARD_SECS - 0.5);
    assert.equal(h.cardShown(), true);
    h.wait(1);
    assert.equal(h.cardShown(), false);
  });

  test('a click puts the card away', () => {
    const h = startedAtFirstStop();
    h.wait(START_HOLD + 0.2);
    h.tour.card.click();
    assert.equal(h.cardShown(), false);
  });

  test('the panel gives the distance in feet when near', () => {
    const h = makeTour();
    h.tour.start('river');
    const p = besideViewpoint(h.stopOf('river', 0), 100);
    h.moveTo(p.x, p.z);
    h.wait(PANEL_EVERY + 0.1);
    assert.equal(text(h.tour.panelNext), 'Argo Cascades · 330 ft');
  });

  test('the panel gives the distance in miles when far', () => {
    const h = makeTour();
    h.tour.start('river');
    h.wait(PANEL_EVERY + 0.1);
    assert.match(text(h.tour.panelNext), /^Argo Cascades · \d+\.\d mi$/);
  });
});

describe('TourPlay: jumps across town', () => {
  test('a move of more than JUMP metres in one frame marks the run, and logs it once', () => {
    const h = makeTour();
    h.tour.start('river');
    h.wait(0.1);
    h.moveTo(h.pos.x + JUMP + 1, h.pos.z);
    h.wait(0.1);
    assert.equal(h.tour.on.jumped, true);
    h.moveTo(h.pos.x + 1000, h.pos.z);
    h.wait(0.1);
    assert.equal(h.lamp.logs.filter((l) => l.includes('[tour] a jump of')).length, 1);
  });

  test('a move of less than JUMP metres in one frame is travel, not a jump', () => {
    const h = makeTour();
    h.tour.start('river');
    h.wait(0.1);
    h.moveTo(h.pos.x + JUMP - 1, h.pos.z);
    h.wait(0.1);
    assert.equal(h.tour.on.jumped, false);
  });

  test("the first frame after a start is never a jump, wherever the player is", () => {
    const h = makeTour();
    h.tour.start('river');
    h.moveTo(0, 0); // ~8.5 km from where the player was
    h.wait(0.1);
    assert.equal(h.tour.on.jumped, false);
  });

  test("a jump sets the tour's route again (a teleport drops the map's)", () => {
    const h = makeTour();
    h.tour.start('river');
    h.wait(0.1);
    h.map.waypoint = null;
    h.moveTo(h.pos.x - 500, h.pos.z);
    h.wait(0.1);
    assert.deepEqual(h.map.waypoint, routeTo(h.stopOf('river', 0)));
  });
});

describe('TourPlay: finishing a tour', () => {
  test('following the GPS route stop to stop finishes the tour, with a chime at each stop', () => {
    const h = makeTour();
    h.tour.start('river');
    h.followRoute();
    assert.equal(h.tour.active, false);
    assert.equal(h.chimes.length, 3);
  });

  test('says the stops and the time in a notice, as the best time', () => {
    const h = makeTour();
    h.tour.start('river');
    h.followRoute();
    assert.match(h.notices.at(-1).text, /^Huron River complete · 3 stops · \d+:\d\d · best time$/);
    assert.equal(h.notices.at(-1).secs, 5);
  });

  test('records the finish and the time as the best', () => {
    const h = makeTour();
    h.tour.start('river');
    const secs = h.followRoute();
    const r = h.records().river;
    assert.equal(r.done, 1);
    assert.ok(near(r.best, secs, 0.01), `best ${r.best} vs ${secs}`);
    assert.ok(h.lamp.logs.some((l) => l.startsWith('[tour] finished Huron River in') && l.endsWith('(best time)')));
  });

  test('clears the route, hides the panel and forgets the saved tour', () => {
    const h = makeTour();
    h.tour.start('river');
    h.followRoute();
    assert.equal(h.map.waypoint, null);
    assert.equal(h.panelShown(), false);
    assert.equal(h.savedTour(), null);
    assert.equal(h.tour.snapshot(), null);
  });

  test("the last stop's card still shows, and goes after CARD_SECS", () => {
    const h = makeTour();
    h.tour.start('river');
    h.followRoute();
    assert.equal(h.cardShown(), true);
    assert.equal(cardLines(h)[0], 'Huron River · stop 3 of 3');
    h.wait(CARD_SECS + 0.1);
    assert.equal(h.cardShown(), false);
  });

  test('the menu then shows a check mark and the best time', () => {
    const h = makeTour();
    h.tour.start('river');
    h.followRoute();
    assert.equal(name(h.menuRow('river')), 'Huron River ✓');
    assert.match(sub(h.menuRow('river')), / · best \d+:\d\d$/);
    assert.equal(h.quitRow(), null);
  });

  test('a run with a jump finishes without a best time', () => {
    const h = makeTour();
    h.tour.start('river');
    h.wait(0.1);
    const s = h.stopOf('river', 0);
    h.moveTo(s.tx, s.tz); // a teleport to the first stop
    h.followRoute();
    assert.deepEqual(h.records().river, { done: 1, best: null });
    assert.match(h.notices.at(-1).text, / · no best time after a teleport$/);
  });

  test('a slower run keeps the earlier best time, and counts the finish', () => {
    const h = makeTour({ saved: { tourRecords: { river: { done: 1, best: 1 } } } });
    h.tour.start('river');
    h.followRoute();
    assert.deepEqual(h.records().river, { done: 2, best: 1 });
    assert.doesNotMatch(h.notices.at(-1).text, /best time/);
  });

  test('a faster run replaces the best time', () => {
    const h = makeTour({ saved: { tourRecords: { river: { done: 4, best: 99999 } } } });
    h.tour.start('river');
    const secs = h.followRoute();
    assert.equal(h.records().river.done, 5);
    assert.ok(near(h.records().river.best, secs, 0.01));
    assert.match(h.notices.at(-1).text, / · best time$/);
  });

  test("keeps the other tours' records", () => {
    const h = makeTour({ saved: { tourRecords: { campus: { done: 3, best: 600 } } } });
    h.tour.start('river');
    h.followRoute();
    assert.deepEqual(h.records().campus, { done: 3, best: 600 });
  });

  for (const t of TOURS) {
    test(`the ${t.name} tour can be followed along its route to the finish, every stop in order`, () => {
      const h = makeTour();
      h.tour.start(t.id);
      h.followRoute({ speed: 12 });
      const names = h.tour.tour(t.id).stops.map((s) => s.name);
      const reached = h.lamp.logs.filter((l) => l.startsWith(`[tour] ${t.name}: reached`)).map((l) => /reached (.+) \(stop/.exec(l)[1]);
      assert.deepEqual(reached, names);
      assert.equal(h.chimes.length, t.stops.length);
      assert.ok(h.records()[t.id].best > 0);
    });
  }
});

describe('TourPlay: quitting', () => {
  test('quit() ends the tour, clears its route and says the words it is given', () => {
    const h = makeTour();
    h.tour.start('river');
    h.tour.quit('Bye');
    assert.equal(h.tour.active, false);
    assert.equal(h.map.waypoint, null);
    assert.equal(h.panelShown(), false);
    assert.deepEqual(h.notices.at(-1), { text: 'Bye', secs: 2 });
  });

  test('quit() records nothing and forgets the saved tour', () => {
    const h = makeTour();
    h.tour.start('river');
    h.wait(3);
    h.tour.quit();
    assert.equal(h.records(), null);
    assert.equal(h.savedTour(), null);
  });

  test('quit() without words says nothing', () => {
    const h = makeTour();
    h.tour.start('river');
    h.tour.quit();
    assert.equal(h.notices.length, 1); // the start's
  });

  test('quit() with no tour does nothing', () => {
    const h = makeTour();
    h.tour.quit('Bye');
    assert.equal(h.notices.length, 0);
    assert.equal(h.lamp.saves.get('tour'), undefined);
  });
});

describe("TourPlay: the player's own route", () => {
  test('a route the player sets is left alone while they travel', () => {
    const h = makeTour();
    h.tour.start('river');
    const mine = { x: 1, z: 2, name: 'Home' };
    h.map.waypoint = mine;
    h.walkTo(h.pos.x - 200, h.pos.z);
    assert.equal(h.map.waypoint, mine);
  });

  test("quitting leaves a route the player set", () => {
    const h = makeTour();
    h.tour.start('river');
    const mine = { x: 1, z: 2, name: 'Home' };
    h.map.waypoint = mine;
    h.tour.quit();
    assert.equal(h.map.waypoint, mine);
  });

  test("clicking the panel brings back the tour's route after the player cleared it", () => {
    const h = makeTour();
    h.tour.start('river');
    h.map.waypoint = null;
    h.tour.panel.click();
    assert.deepEqual(h.map.waypoint, routeTo(h.stopOf('river', 0)));
  });

  test("clicking the panel puts the tour's route back in place of the player's own", () => {
    const h = makeTour();
    h.tour.start('river');
    h.map.waypoint = { x: 1, z: 2, name: 'Home' };
    h.tour.panel.click();
    assert.deepEqual(h.map.waypoint, routeTo(h.stopOf('river', 0)));
  });

  test('clicking the panel with no tour does nothing', () => {
    const h = makeTour();
    h.tour.panel.click();
    assert.equal(h.map.waypoint, null);
  });
});

describe('TourPlay: saving and resuming', () => {
  test('snapshot() is null with no tour, and the tour, next stop, time and jump while one is played', () => {
    const h = startedAtFirstStop();
    assert.deepEqual(makeTour().tour.snapshot(), null);
    h.wait(START_HOLD + 0.2);
    const s = h.tour.snapshot();
    assert.deepEqual(Object.keys(s).sort(), ['id', 'jumped', 'stop', 't']);
    assert.equal(s.id, 'river');
    assert.equal(s.stop, 1);
    assert.equal(s.jumped, false);
    assert.ok(near(s.t, START_HOLD + 0.2, 0.11));
  });

  test('saves the tour in progress every KEEP_EVERY seconds', () => {
    const h = makeTour();
    h.tour.start('river');
    assert.equal(h.lamp.saves.get('tour'), 1);
    h.wait(KEEP_EVERY + 0.5);
    assert.equal(h.lamp.saves.get('tour'), 2);
    const t = h.savedTour().t;
    assert.ok(t >= KEEP_EVERY - 1e-6 && t <= KEEP_EVERY + 0.5, `saved at ${t} s`);
  });

  test('restore() takes up a snapshot: its stop, its route, its time and the panel', () => {
    const h = makeTour();
    h.tour.restore({ id: 'river', stop: 1, t: 42, jumped: false });
    assert.equal(h.tour.active, true);
    assert.equal(h.tour.on.stop, 1);
    assert.equal(h.tour.on.t, 42);
    assert.deepEqual(h.map.waypoint, routeTo(h.stopOf('river', 1)));
    assert.equal(text(h.tour.panelHead), 'Huron River tour · 2 of 3');
    assert.ok(h.lamp.logs.includes('[tour] resumed Huron River at stop 2 of 3'));
  });

  test('restore() holds arrivals for START_HOLD seconds', () => {
    const h = makeTour();
    h.tour.restore({ id: 'river', stop: 0, t: 5, jumped: false });
    const s = h.stopOf('river', 0);
    h.moveTo(s.tx, s.tz);
    h.wait(START_HOLD - 0.2);
    assert.equal(h.tour.on.stop, 0);
    h.wait(0.4);
    assert.equal(h.tour.on.stop, 1);
  });

  test('restore() keeps the jump only when it is exactly true', () => {
    const a = makeTour();
    a.tour.restore({ id: 'river', stop: 0, t: 0, jumped: true });
    assert.equal(a.tour.on.jumped, true);
    const b = makeTour();
    b.tour.restore({ id: 'river', stop: 0, t: 0, jumped: 'yes' });
    assert.equal(b.tour.on.jumped, false);
  });

  const unfit = {
    'null': null,
    'undefined': undefined,
    'an empty object': {},
    'an unknown tour': { id: 'nope', stop: 0, t: 0 },
    'a negative stop': { id: 'river', stop: -1, t: 0 },
    'a stop past the last': { id: 'river', stop: 3, t: 0 },
    'a fractional stop': { id: 'river', stop: 1.5, t: 0 },
    'a stop given as text': { id: 'river', stop: '1', t: 0 },
    'a time that is NaN': { id: 'river', stop: 0, t: NaN },
    'an infinite time': { id: 'river', stop: 0, t: Infinity },
    'a time given as text': { id: 'river', stop: 0, t: '5' },
  };
  for (const [what, snap] of Object.entries(unfit)) {
    test(`restore() ignores a snapshot with ${what}`, () => {
      const h = makeTour();
      h.tour.restore(snap);
      assert.equal(h.tour.active, false);
      assert.equal(h.map.waypoint, null);
    });
  }

  test('resume() takes up the tour saved when the app was last closed', () => {
    const h = makeTour({ saved: { tour: { id: 'river', stop: 2, t: 100, jumped: true } } });
    h.tour.resume();
    assert.deepEqual(h.tour.snapshot(), { id: 'river', stop: 2, t: 100, jumped: true });
  });

  test('resume() does nothing when no tour was saved, or the saved one ended', () => {
    const a = makeTour();
    a.tour.resume();
    assert.equal(a.tour.active, false);
    const b = makeTour({ saved: { tour: null } });
    b.tour.resume();
    assert.equal(b.tour.active, false);
  });

  test('resume() does not replace a tour already being played', () => {
    const h = makeTour();
    h.tour.start('campus');
    h.lamp.save('tour', { id: 'river', stop: 2, t: 100, jumped: false }); // (the start saved campus over it)
    h.tour.resume();
    assert.equal(h.tour.on.id, 'campus');
    assert.equal(h.tour.on.stop, 0);
  });

  test('a snapshot carried across a change of code restores the same run in a new TourPlay', () => {
    const a = makeTour();
    a.tour.restore({ id: 'river', stop: 1, t: 30, jumped: true });
    a.wait(2);
    const snap = a.tour.snapshot();
    a.tour.dispose();
    const b = makeTour();
    b.tour.restore(snap);
    assert.deepEqual(b.tour.snapshot(), snap);
  });
});

describe('TourPlay: dispose()', () => {
  test('takes the panel and the card off the page', () => {
    const h = makeTour();
    h.tour.dispose();
    assert.equal(h.hud.contains(h.tour.panel), false);
    assert.equal(document.body.contains(h.tour.card), false);
  });

  test('ends the tour and stops listening to the menu, the panel and the card', () => {
    const h = makeTour();
    h.tour.start('river');
    h.tour.dispose();
    assert.equal(h.tour.active, false);
    h.menuRow('campus').click();
    assert.equal(h.tour.active, false);
    h.map.waypoint = null;
    h.tour.panel.click();
    assert.equal(h.map.waypoint, null);
  });

  test("leaves the menu's rows for the next TourPlay to fill", () => {
    const h = makeTour();
    h.tour.dispose();
    assert.equal(h.menuRows().length, TOURS.length);
  });
});
