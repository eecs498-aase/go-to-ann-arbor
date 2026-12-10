# Design: Currency

## Feature

Currency

## Inspiration

Inspired from Grand Theft Auto. 

## How it plays

Allows user to earn currency by 'robbing' people or go to store and can rob it. Add a simple gun interaction the user can use to do so. Other ways to earn money could be going to a location and working a job Sims style by time.

All of it is on foot (Walk mode).

- **Wallet**: a `$` amount above the minimap, kept between plays.
- **Gun**: `Q` draws or holsters it. Drawn, the right arm comes up with a pistol in the hand.
- **Shoot**: `E` with the gun out fires straight ahead. The first person in line (within 30 m) is knocked down and drops $10–40. A shot is always reported (one star); hitting someone is assault (three stars).
- **Rob a person**: gun out, face someone within 4 m for a second and they hand over $5–60, once each. Robbery: two stars.
- **Rob a store**: gun out, stand at a named shop's front for 2 seconds: $150–600. Armed robbery: three stars. The same shop can't be robbed again for 5 minutes.
- **Apply for a job**: gun holstered, at a named shop's front, `E` opens a "Help wanted" card: the job (from the kind of shop: barista at a cafe, line cook at a restaurant, teller at a bank...), its pay, what it asks for, and your résumé. **Apply** and they decide:
  - Your résumé: shifts worked (in total and in this job), current employers, and your record (robberies, armed robberies, assaults).
  - Entry jobs (cashier, clerk, barista...) take almost anyone; skilled jobs (line cook, bartender, stylist...) want a few shifts of experience; the bank teller wants experience and a clean record.
  - Experience helps, crimes hurt, armed robbery fails a bank's background check, and nobody hires you while the police are after you.
  - Turned down, the card says why and you can't apply there again for a minute.
- **Work a shift**: hired, `E` at that shop clocks in. Pay comes every 5 seconds while you stay within 8 m; a full 60 second shift pays a 25% bonus and counts on your résumé. Walking away clocks out with what was earned.
- **Busted**: when the police stop you and hand over the citation, half the wallet goes to the fine.

## How it fits the code

- Files in `Web/js/` it touches or adds:
  - `money.js` (new): the wallet only: balance, saving, HUD, bills flying into the hand with a "+$" pop, the fine.
  - `gun.js` (new): the pistol only: draw/holster, the aiming pose and recoil, firing, tracer and sound, knock-downs, people running from shots.
  - `rob-pedestrian.js` (new): hold-ups (they freeze with hands up, hand over cash, then run) and cash dropped by someone shot.
  - `rob-store.js` (new): holding up a shop.
  - `jobs.js` (new): the jobs each kind of shop offers, being hired, and shifts.
  - `resume.js` (new): the character's résumé (shifts worked, employers, record), kept between plays, and the hiring decision.
  - `job-application.js` (new): the "Help wanted" card: the job, your résumé, Apply, and the answer.
  - `pedestrians.js`: `PersonRig.aim` (arm out with the gun) and `handsUp` poses.
  - `pedestrian-system.js`, `traffic.js`: `holdUp`, `flee`, `scatter` for people.
  - `shop-types.js`: `shopFrontAt`, the named shop the player stands at.
  - `wanted.js`: new offences in `KINDS` (gunfire, assault, robbery, armed robbery).
  - `main.js`: makes them, runs them each frame, Q and E keys, the fine on a citation, Walk's controls guide.
  - `css/style.css`: the wallet's look.
- New data in `Web/data/` (and the source it comes from, for the credits): none. Shops come from the existing shop fronts (`shop-types.js` `shopBays()`, names from `GEO.signs`, OpenStreetMap, already credited).
- Existing systems it builds on (see `APP.md`):
  - The police and wanted stars (`traffic.js` `offence`, `wanted.js`): the chase already works on foot.
  - Pedestrians (`traffic.js` `peds`, `knockBy` for the knock-down ragdoll).
  - The player's rig (`pedestrians.js` `PersonRig.hold` raises the right arm, `handAt` finds the hand).
  - `showNotice` for messages, `save`/`load` for the wallet, `audioSystem` for the shot.
- Phones and the Xbox (`device-tier.js`): anything to turn down or skip? Nothing heavy: one small gun mesh and a short tracer. Keyboard only for now.

## Steps

1. Wallet: saved amount and HUD.
2. Gun: Q to draw, the arm up and the pistol in hand.
3. Shooting: E fires, tracer and sound, knock down the person in line, police stars.
4. Hold-ups: rob a person by aiming at them up close.
5. Stores: find the named shop front nearby, rob it with the gun out.
6. Jobs: clock in at a shop front, paid while you stay.
7. Busted: lose half on a citation.

## Done when

- The wallet shows and survives a reload.
- Q shows the gun in the player's hand; E fires with a flash and a sound.
- Shooting someone knocks them down, pays out, and brings the police.
- Aiming at someone up close robs them; standing at a shop with the gun out robs it.
- E at a shop with the gun away starts a shift that pays over time and stops when you leave.
- Getting cited takes half the wallet.

## Open questions

- Something to spend money on (buy a car, food, a better gun)?
- Gamepad and touch buttons for the gun and jobs.
