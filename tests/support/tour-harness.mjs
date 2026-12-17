// A TourPlay on a fake page, with what main.js gives it faked too: player one (cm.getActiveEntity().position), the city
// map (whose waypoint is the GPS route), notice() and chime() that write down what they're asked, the Tours popover
// and the HUD. Import env.mjs before this.
import { installDom, fakePopover } from './fake-dom.mjs';
import * as lamp from './lamp-game-stub.mjs';

const { TourPlay } = await import('../../Web/js/tour-play.js');
const FAR = { x: 6000, z: 6000 }; // nowhere near any stop

export function makeTour({ at = FAR, menu = fakePopover(), saved = {} } = {}) {
  installDom();
  lamp.reset();
  for (const [name, value] of Object.entries(saved)) lamp.save(name, value);
  lamp.saves.clear();
  const player = { position: { x: at.x, y: 0, z: at.z } };
  const cm = { getActiveEntity: () => player };
  const map = { waypoint: null };
  const notices = [], chimes = [];
  const hud = document.createElement('div');
  document.body.appendChild(hud);
  const tour = new TourPlay({
    cm, map, menu, hud,
    notice: (text, secs) => notices.push({ text, secs }),
    chime: (p) => chimes.push({ x: p.x, z: p.z }),
  });

  const h = {
    tour, map, menu, hud, player, notices, chimes, lamp, cm,
    get pos() { return player.position; },
    // a stop of a tour as TourPlay found it: { id, name, fact, tx, tz (viewpoint), px, pz (landmark) }
    stopOf(tourId, i) { return tour.tour(tourId).stops[i]; },
    moveTo(x, z) { player.position.x = x; player.position.z = z; },
    // the player stands still for `secs`, a frame every dt
    wait(secs, dt = 0.1) {
      for (let t = 0; t < secs - 1e-9; t += dt) tour.update(dt);
    },
    // walk straight towards (x, z) at `speed` m/s, a frame every dt, until there or `until()` says so
    walkTo(x, z, { speed = 8, dt = 0.1, until } = {}) {
      for (let i = 0; i < 100000; i++) {
        const dx = x - player.position.x, dz = z - player.position.z, d = Math.hypot(dx, dz);
        if (d < 1e-6 || until?.()) return;
        const step = Math.min(d, speed * dt);
        player.position.x += (dx / d) * step;
        player.position.z += (dz / d) * step;
        tour.update(dt);
      }
      throw new Error('walkTo: never got there');
    },
    // follow the GPS route (the map's waypoint) as a player would, until the tour ends; the seconds it took
    followRoute({ speed = 8, dt = 0.1, maxSecs = 7200 } = {}) {
      let secs = 0;
      while (tour.active) {
        if (secs > maxSecs) throw new Error('followRoute: the tour never ended');
        const w = map.waypoint;
        if (w) {
          const dx = w.x - player.position.x, dz = w.z - player.position.z, d = Math.hypot(dx, dz);
          const step = Math.min(d, speed * dt);
          if (d > 0) { player.position.x += (dx / d) * step; player.position.z += (dz / d) * step; }
        }
        tour.update(dt);
        secs += dt;
      }
      return secs;
    },
    menuRows() { return menu.querySelectorAll('button'); },
    menuRow(tourId) { return menu.querySelector(`button[data-tour="${tourId}"]`); },
    quitRow() { return menu.querySelector('button[data-tour-quit]'); },
    panelShown() { return tour.panel.classList.contains('show'); },
    cardShown() { return tour.card.classList.contains('show'); },
    savedTour() { return lamp.load('tour'); },
    records() { return lamp.load('tourRecords'); },
  };
  return h;
}

// a point `metres` from the viewpoint of `stop`, on the side away from its landmark (so the landmark is no nearer)
export function besideViewpoint(stop, metres) {
  let dx = stop.tx - stop.px, dz = stop.tz - stop.pz;
  const d = Math.hypot(dx, dz);
  if (d < 1e-6) { dx = 1; dz = 0; } else { dx /= d; dz /= d; }
  return { x: stop.tx + dx * metres, z: stop.tz + dz * metres };
}
