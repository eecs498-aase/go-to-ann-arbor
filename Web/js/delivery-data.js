// Outdoor interaction points in the city's metre-based x/z frame.
// Joe's sign is at (1049.5, 499.1), facing south; pickup is on the sidewalk ahead of it.
export const DELIVERY_PICKUP = Object.freeze({ id: 'joes-pizza', name: "Joe's Pizza", x: 1050, z: 506, radius: 12 });
// Fifth Avenue approach to the library, outside its footprint (west edge x=216).
export const DELIVERY_DESTINATIONS = Object.freeze([
  Object.freeze({ id: 'downtown-library', name: 'Downtown Library', x: 195, z: 190, radius: 12 })
]);
