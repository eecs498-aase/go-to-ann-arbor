import { shopFrontAt, SHOP } from './shop-types.js';

// Lamp: working, Sims style (DESIGN.md). At a named business's front with the gun away, E: where the player isn't
// hired yet, the "Help wanted" card for the job its kind gives (job-application.js), decided on their résumé
// (resume.js); where they are, a shift. Every TICK seconds within SHIFT_R of it pays (money.js), a full SHIFT a BONUS
// more and a line on the résumé. Walking off, drawing the gun or E again clocks out with what was earned. Turned
// down, they can't apply there again for REAPPLY seconds.

const SHIFT = 60, TICK = 5, SHIFT_R = 8, BONUS = 0.25, REAPPLY = 60;
// the job a shop's kind gives, what each TICK of it pays, and its tier (resume.js TIERS)
const JOBS = {
  [SHOP.cafe]: ['Barista', 9, 'entry'], [SHOP.restaurant]: ['Line cook', 10, 'skilled'], [SHOP.fast_food]: ['Fry cook', 8, 'entry'],
  [SHOP.bakery]: ['Baker', 9, 'skilled'], [SHOP.bar]: ['Bartender', 12, 'skilled'], [SHOP.books]: ['Bookseller', 8, 'entry'],
  [SHOP.grocery]: ['Cashier', 8, 'entry'], [SHOP.bank]: ['Teller', 14, 'trusted'], [SHOP.salon]: ['Stylist', 12, 'skilled'],
  [SHOP.medical]: ['Receptionist', 11, 'skilled'], [SHOP.dispensary]: ['Budtender', 11, 'skilled'], [SHOP.gallery]: ['Gallery guide', 10, 'skilled'],
  [SHOP.theatre]: ['Usher', 9, 'entry'], [SHOP.jewelry_gift]: ['Sales clerk', 10, 'entry'], [SHOP.apparel]: ['Sales clerk', 9, 'entry']
};
const DEFAULT_JOB = ['Clerk', 8, 'entry'];

function createJobs({ cm, traffic, gun, money, resume, application, notice }) {
  let shift = null, shop = null, checkAt = 0, hinted = -1;
  const turnedDown = new Map(); // sign -> when (s)
  const now = () => performance.now() / 1000;
  const onFoot = () => cm.activeMode === 'person' && !cm.entities.person.fallen;
  const jobAt = (s) => { const [title, rate, tier] = JOBS[s.type] || DEFAULT_JOB; return { ...s, title, rate, tier }; };

  function start(job) {
    shift = { ...job, t: 0, next: TICK, earned: 0 };
    notice(`Clocked in: ${job.title} at ${job.name}`, 2.5);
  }
  function end(why) {
    if (!shift) return;
    const s = shift;
    shift = null;
    if (why === 'quiet') return;
    if (why === 'done') {
      const bonus = Math.round(s.earned * BONUS);
      money.pay(bonus, `shift bonus at ${s.name}`);
      resume.workedShift(s.title);
      notice(`Shift done at ${s.name}: ${money.usd(s.earned + bonus)} (with a ${money.usd(bonus)} bonus)`, 3.5);
    } else notice(`Clocked out of ${s.name}: ${money.usd(s.earned)}`, 2.5);
  }

  function apply(job) {
    const last = turnedDown.get(job.sign);
    if (last != null && now() - last < REAPPLY) {
      notice(`${job.name} turned you down. Try again in ${Math.ceil(REAPPLY - (now() - last))} s`, 2.5);
      return;
    }
    application.open({
      job: { title: job.title, name: job.name, pay: `${money.usd(job.rate)} every ${TICK} s, bonus for a full shift`, needs: resume.tierText(job.tier) },
      lines: resume.lines(),
      decide: () => {
        const r = resume.review(job, traffic.wanted?.stars || 0);
        if (!r.hired) turnedDown.set(job.sign, now());
        return r;
      },
      onHired: () => resume.hire(job.sign, job.title, job.name),
      onStart: () => { if (onFoot() && !gun.out) start(job); }
    });
  }

  // E with the gun away: clock out, clock in where they're hired, or apply
  function toggle() {
    if (!onFoot() || gun.out || application.isOpen) return false;
    if (shift) { end('left'); return true; }
    if (!shop) return false;
    const job = jobAt(shop);
    if (resume.employerAt(job.sign)) start(job);
    else apply(job);
    return true;
  }

  function update(dt) {
    const p = cm.entities.person;
    if (!onFoot()) shop = null;
    else if (now() - checkAt > 0.25) { checkAt = now(); shop = shopFrontAt(p.position.x, p.position.z); }
    // (said once each time they come up to a shop with the gun away)
    if (shop && !gun.out && !shift && !application.isOpen && hinted !== shop.sign) {
      hinted = shop.sign;
      const j = jobAt(shop);
      notice(resume.employerAt(j.sign) ? `E: start your shift at ${j.name}` : `E: apply to be a ${j.title.toLowerCase()} at ${j.name}`, 2.5);
    }
    if (!shop) hinted = -1;
    if (!shift) return;
    if (!onFoot() || gun.out || Math.hypot(p.position.x - shift.x, p.position.z - shift.z) > SHIFT_R) { end('left'); return; }
    shift.t += dt;
    if (shift.t >= shift.next) {
      shift.next += TICK;
      shift.earned += shift.rate;
      money.pay(shift.rate, `${shift.title} at ${shift.name}`);
      notice(`${shift.title} at ${shift.name} · ${money.usd(shift.earned)} · ${Math.max(0, Math.ceil(SHIFT - shift.t))} s left`, 2);
    }
    if (shift.t >= SHIFT) end('done');
  }

  return { toggle, update, quit: () => { end('quiet'); application.close(); } };
}

export { createJobs };
