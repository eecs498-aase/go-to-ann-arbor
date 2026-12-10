// Outdoor meeting points in the city's metre-based x/z frame. Each zone reaches the adjacent lane or lot.
export const DELIVERY_PICKUP = Object.freeze({
  id: 'joes-pizza', name: "Joe's Pizza", x: 1049, z: 510, radius: 12,
  directions: "Look for Joe’s curbside pickup sign on South University at East University."
});

export const DELIVERY_DESTINATIONS = Object.freeze([
  Object.freeze({
    id: 'downtown-library', name: 'Downtown Library', x: 219, z: 194, radius: 12,
    order: 'A book club ordered a large cheese pizza.',
    directions: 'Take State to East William Street. Meet the readers just east of Fifth Avenue.'
  }),
  Object.freeze({
    id: 'michigan-union', name: 'Michigan Union', x: 626, z: 462, radius: 12,
    order: 'Two pepperoni pizzas for a campus club meeting.',
    directions: 'Stop on South State Street outside the Union, north of South University.'
  }),
  Object.freeze({
    id: 'rackham', name: 'Rackham Building', x: 839, z: -86, radius: 12,
    order: 'A study group is sharing a veggie pizza.',
    directions: 'Meet the group on East Washington Street by Rackham’s south entrance.'
  }),
  Object.freeze({
    id: 'michigan-stadium', name: 'Michigan Stadium', x: -149, z: 1450, radius: 12,
    order: 'The tailgate crew ordered three game-day pizzas.',
    directions: 'Use the South Main Street side of the stadium, across from Potter Avenue.'
  }),
  Object.freeze({
    id: 'gallup-park', name: 'Gallup Park', x: 3855, z: 291, radius: 12,
    order: 'A picnic group is waiting for a margherita pizza.',
    directions: 'Take Geddes east and cross the river at Huron Parkway. Meet in the lot off Fuller Road west of the canoe livery.'
  })
]);
