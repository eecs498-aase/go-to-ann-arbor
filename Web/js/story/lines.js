// Branch Line's stories, as data (design/branch-line.md). Places are real addresses, found in the game's own
// address data (data/address-search.json.gz), never typed-in coordinates.
//
// The smallest slice: the cellist's first stop. The rest of his rides come next.

export const CELLIST = {
  id: 'cellist',
  name: 'The cellist',
  rides: [
    {
      id: 'pickup',
      title: 'Pickup',
      steps: [
        {
          type: 'goto',
          at: '1100 Baits Dr', // Earl V. Moore Building, U-M's music school on North Campus
          radius: 45,
          mode: 'car',
          objective: 'Drive to the Earl V. Moore Building on North Campus',
          wrongMode: 'The cellist needs a car: his cello won\'t fit on a bike',
        },
        {
          type: 'talk',
          lines: [
            'Cellist: You made it! Show at Hill Auditorium tonight.',
            'Cellist: Careful with the cello. It\'s older than both of us.',
          ],
        },
      ],
    },
  ],
};
