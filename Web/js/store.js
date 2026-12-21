// The store (after #8's Store, by aadihuria): what the wallet's cash (money.js) is for. The Garage's cars, what's fitted
// to them, and Style's outfits and hats each have a price; one bought is the player's for good (saved as 'storeOwned').
// Everything in the bucket list pays (bucket-list.js), so the cars are priced in things done: about six for the first,
// twenty for the last. The maize car, everyday clothes and no hat are free, and nobody is ever stuck for want of money.
import { save, load } from '../lamp-game.js';

export const PRICES = {
  car: { r8spyder: 500, gt3rs: 1000, aventador: 2000 },
  part: { nitrous: 250, armor: 300, hopper: 120 },
  outfit: { blockM: 60, sweatshirt: 90, jersey: 120 },
  hat: { cap: 35, beanie: 30 }
};
// what each part does (controllers.js `upgrades`: how long the bottle lasts, how hard a hit lands, balls in the hopper)
export const PARTS = { nitrous: { nitrous: 2 }, armor: { armor: 0.6 }, hopper: { hopper: 2 } };
// a car brought back or mended: the tow for a wreck, and a repair at a gas station by how hurt it is
export const TOW = 50, REPAIR = 60;
const SAVE_KEY = 'storeOwned';

export function createStore({ money, notice }) {
  const owned = new Set(Array.isArray(load(SAVE_KEY)) ? load(SAVE_KEY) : []);
  const key = (kind, id) => `${kind}:${id}`;
  const price = (kind, id) => PRICES[kind]?.[id] ?? 0;
  const has = (kind, id) => !price(kind, id) || owned.has(key(kind, id));
  return {
    price, has,
    // the parts bought, as one set of what they do
    get upgrades() { return Object.assign({}, ...Object.keys(PARTS).filter((id) => owned.has(key('part', id))).map((id) => PARTS[id])); },
    // the item `id` of `kind` ('car', 'part', 'outfit', 'hat'), bought if it isn't the player's yet: true once it is
    buy(kind, id, name) {
      if (has(kind, id)) return true;
      const cost = price(kind, id), cash = money()?.wallet ?? 0;
      if (cash < cost) {
        notice(`The ${name} costs $${cost}. You need $${cost - cash} more: everything on the list pays (J)`, 3.5);
        return false;
      }
      money().pay(-cost, `bought the ${name}`);
      owned.add(key(kind, id));
      save(SAVE_KEY, [...owned]);
      notice(`Bought: ${name}, $${cost}`, 2.5);
      return true;
    },
    // something done for the player for `cost`, or for what they have if that's less. Answers what it came to
    charge(cost, why) {
      const paid = Math.min(cost, money()?.wallet ?? 0);
      if (paid > 0) money().pay(-paid, why);
      return paid;
    },
    // each priced button's tag: its price until it's bought
    label(button, kind, id) {
      let tag = button.querySelector('.pop-price');
      if (!price(kind, id)) { tag?.remove(); return; }
      if (!tag) { tag = document.createElement('span'); tag.className = 'pop-price'; button.appendChild(tag); }
      const text = has(kind, id) ? 'Owned' : `$${price(kind, id).toLocaleString('en-US')}`;
      if (tag.textContent !== text) tag.textContent = text;
      tag.classList.toggle('owned', has(kind, id));
    },
    reset() { owned.clear(); save(SAVE_KEY, []); }
  };
}
