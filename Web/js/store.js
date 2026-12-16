const TOPS = [
  ['maize-hoodie', 'Maize Hoodie', 'Hoodies', 'Classic pullover', 80, 0xffcb05],
  ['midnight-hoodie', 'Midnight Hoodie', 'Hoodies', 'Fleece pullover', 105, 0x203658],
  ['pine-hoodie', 'Pine Hoodie', 'Hoodies', 'Heavyweight pullover', 125, 0x355d43],
  ['brick-hoodie', 'Brick Hoodie', 'Hoodies', 'Heritage fleece', 145, 0xa14943],
  ['chalk-shirt', 'Chalk Shirt', 'Shirts', 'Long-sleeve crew', 35, 0xece7d8],
  ['lake-shirt', 'Lake Shirt', 'Shirts', 'Long-sleeve crew', 45, 0x4b8daf],
  ['plum-shirt', 'Plum Shirt', 'Shirts', 'Ribbed crew', 58, 0x77496f],
  ['clay-shirt', 'Clay Shirt', 'Shirts', 'Heavyweight crew', 70, 0xc87850]
];
const SHOES = [
  ['campus-sneakers', 'Campus Sneakers', 'Shoes', 'Canvas sneakers', 95, 0xf1eee3],
  ['ink-sneakers', 'Ink Sneakers', 'Shoes', 'Low-top sneakers', 70, 0x263246],
  ['terracotta-sneakers', 'Terracotta Sneakers', 'Shoes', 'Suede-look sneakers', 110, 0x9d4e37],
  ['sage-sneakers', 'Sage Sneakers', 'Shoes', 'Trail colorway', 125, 0x637757]
];
const PANTS = [
  ['campus-chinos', 'Campus Chinos', 'Pants', 'Khaki trousers', 110, 0xb49b72],
  ['indigo-jeans', 'Indigo Jeans', 'Pants', 'Dark denim', 80, 0x34496b],
  ['charcoal-pants', 'Charcoal Pants', 'Pants', 'Charcoal trousers', 90, 0x383c44],
  ['olive-pants', 'Olive Pants', 'Pants', 'Olive twill', 130, 0x616c3e]
];

export const STORE_TOP_COLORS = [0, ...TOPS.map((entry) => entry[5])];
export const STORE_SHOE_COLORS = [0, ...SHOES.map((entry) => entry[5])];
export const STORE_PANT_COLORS = [0, ...PANTS.map((entry) => entry[5])];

function apparel(items, slot) {
  return items.map(([id, name, category, type, price, color], index) => ({
    id, name, category, type, price, color, slot, style: index + 1
  }));
}

const BIKES = [
  ['campus-bike', 'Campus Bike', 'Standard bike', 140, 0x237867],
  ['crimson-bike', 'Crimson Bike', 'Classic road bike', 110, 0xaa343e],
  ['commuter-bike', 'Commuter Bike', 'Rear cargo rack', 175, 0xd0932e, 'rack'],
  ['commuter-ebike', 'Commuter E-Bike', 'Electric assist and battery', 240, 0x679bab, 'assist']
];
const CARS = [
  ['compact-hatchback', 'Compact Hatchback', 'Compact car', 320, 'coupe', 0x3567ac],
  ['city-sedan', 'City Sedan', 'Four-door sedan', 180, 'sedan', 0x697b82],
  ['campus-wagon', 'Campus Wagon', 'Sport wagon', 215, 'wagon', 0x95534e],
  ['silver-roadster', 'Silver Roadster', 'Two-seat convertible', 290, 'roadster', 0xc0c9d4]
];

const CATALOG = [
  ...apparel(TOPS, 'selectedMerchId'),
  ...apparel(SHOES, 'selectedShoesId'),
  ...apparel(PANTS, 'selectedPantsId'),
  ...BIKES.map(([id, name, type, price, color, equipment]) => ({
    id, name, type, price, color, equipment, category: 'Bikes', slot: 'selectedBikeId', mode: 'cyclist'
  })),
  ...CARS.map(([id, name, type, price, kind, hex]) => ({
    id, name, type, price, category: 'Cars', slot: 'selectedCarId', mode: 'car', look: { kind, hex, style: 0, nos: false }
  }))
].map((item) => ({
  ...item,
  image: `data/store/${item.id}.png`,
  imageAlt: `${item.name} game model`
}));

export function catalogForRewards(rewards) {
  const budget = rewards.reduce((sum, reward) => sum + reward, 0);
  const hoodiePrice = CATALOG[0].price;
  return CATALOG.filter((item) => item.price + (item.mode === 'car' ? hoodiePrice : 0) <= budget);
}

export function itemState(wallet, item) {
  const owned = wallet.ownedItemIds.includes(item.id);
  return {
    owned,
    selected: owned && wallet[item.slot] === item.id,
    shortfall: owned ? 0 : Math.max(0, item.price - wallet.coins)
  };
}

export function transactStoreItem(wallet, item) {
  const { owned, selected, shortfall } = itemState(wallet, item);
  if (shortfall) return null;
  if (owned) {
    return {
      action: selected ? 'unequip' : item.mode ? 'select' : 'equip',
      state: { ...wallet, [item.slot]: selected ? null : item.id }
    };
  }
  return {
    action: 'buy',
    state: {
      ...wallet,
      coins: wallet.coins - item.price,
      ownedItemIds: [...wallet.ownedItemIds, item.id]
    }
  };
}

export function selectedStoreItem(wallet, catalog, mode) {
  return catalog.find((item) => item.mode === mode && itemState(wallet, item).selected);
}

export function selectedStoreOutfit(wallet, catalog) {
  const styleFor = (slot) => catalog.find((item) => item.slot === slot && itemState(wallet, item).selected)?.style ?? 0;
  return { top: styleFor('selectedMerchId'), shoes: styleFor('selectedShoesId'), pants: styleFor('selectedPantsId') };
}

export function matchesStoreCar(look, item) {
  return Boolean(item?.look && look?.kind === item.look.kind && look.hex === item.look.hex);
}
