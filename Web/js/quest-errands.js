// Checkpoints sit on existing streets, trail centerlines, or open water.
function checkpoint(mode, id, x, z, name, next, hint) {
  return { id, x, z, name, next, hint, mode, radius: mode === 'car' ? 14 : mode === 'kayak' ? 8 : 7,
    done: `Passed ${name}` };
}

function stop(id, x, z, name, next, hint) {
  return { id, x, z, name, next, hint, done: `Visited ${name}` };
}

function errand({ id, title, location, giver, description, offer, steps, reward, turnIn, thanks, footpath }) {
  return { id, title, giver, description, offer: offer || description, steps,
    reward: { id: `${id}-souvenir`, name: reward }, turnIn, thanks, footpath,
    available: `Talk to ${giver.name} ${location}` };
}

export const errands = [
  errand({
    id: 'ice-cream-relay', title: 'Ice Cream Relay', location: 'on Main Street',
    giver: { id: 'margo', name: 'Margo', x: -32.5, z: 133, heading: 1.57, look: { seed: 311, female: true, hair: .55 } },
    description: 'Margo has a cooler full of imaginary ice cream and a real route to test. Take a car past two downtown stops, then tell her how it went.',
    offer: 'Can you test my ice cream delivery route? Drive past Main and William, then up to Liberty by the theater. The cooler can handle a red light.',
    steps: [
      checkpoint('car', 'main-william', -26, 208, 'the William Street block', 'Drive past the first stop on Main', 'Get into a car and follow Main south toward William. Pass the pin while moving.'),
      checkpoint('car', 'liberty-theater', 470, 28, 'the theater block', 'Drive past the theater on Liberty', 'Take city streets over to East Liberty and pass the pin near the theater.'),
    ],
    reward: 'Ice Cream Route sticker',
    turnIn: 'Two stops, zero imaginary spills. That cooler is ready for the real thing.',
    thanks: 'The mint chip is still winning the office poll.',
  }),
  errand({
    id: 'game-day-dry-run', title: 'Game Day Dry Run', location: 'west of Michigan Stadium',
    giver: { id: 'imani', name: 'Imani', x: -172, z: 1451, heading: 1.57, look: { seed: 334, hair: .25 } },
    description: 'Help Imani test the first two directions on a game-day arrival card. Drive the approach before the imaginary crowd shows up.',
    steps: [
      checkpoint('car', 'main-approach', -158, 1392, 'the stadium approach', 'Drive along Main by the stadium', 'Take a car onto South Main and pass the pin just north of the stadium.'),
      checkpoint('car', 'main-north', -145, 1098, 'the northbound Main stretch', 'Drive north along Main to the second pin', 'Stay on Main. The second checkpoint is farther north along the same road.'),
    ],
    reward: 'Game Day postcard',
    turnIn: 'Now those directions fit on one card. See you at kickoff.',
    thanks: 'I always tell people to leave a little extra time for the walk.',
  }),
  errand({
    id: 'depot-post-run', title: 'Depot Post Run', location: 'by the Amtrak station',
    giver: { id: 'elias', name: 'Elias', x: 419, z: -880, heading: 3.14, look: { seed: 355, scale: 1.06 } },
    description: 'Elias is sketching a local postcard route. Drive past the old depot, then follow Depot Street west to the second checkpoint.',
    steps: [
      checkpoint('car', 'depot-east', 496, -848, 'the old depot', 'Drive past the old depot on Depot Street', 'Use a car and take Depot Street east toward the stone depot.'),
      checkpoint('car', 'depot-west', 281, -952, 'west Depot Street', 'Drive west to the second Depot Street checkpoint', 'Turn around where it’s safe and follow Depot Street back past the station.'),
    ],
    reward: 'Depot postcard',
    turnIn: 'That’s the route. A stone depot, a train platform, and just enough road for a postcard story.',
    thanks: 'The best train stories always start before the train gets here.',
  }),
  errand({
    id: 'bell-and-back', title: 'Bell and Back', location: 'on the Gallup trail',
    giver: { id: 'fern', name: 'Fern', x: 3901, z: 510, heading: -1, look: { seed: 376, female: true, hair: .5 } },
    description: 'Fern is making a beginner-friendly bike loop card. Ride two bends on the paved Border to Border Trail and tell her which felt smoother.',
    steps: [
      checkpoint('cyclist', 'first-bend', 3925.46, 527.73, 'the first Gallup bend', 'Cycle east through the first bend', 'Use a bicycle on the paved Border to Border Trail. Follow the river east from Fern’s spot.'),
      checkpoint('cyclist', 'second-bend', 3998.83, 562.69, 'the second Gallup bend', 'Stay on the trail to the second bend', 'Stay on the paved trail beside the river. When both pins are clear, head back to Fern and dismount.'),
    ],
    footpath: true, reward: 'River Rider sticker',
    turnIn: 'That’s a good first ride. Short, shady, and two bends to practice looking ahead.',
    thanks: 'A little bell and a little room make the trail friendlier.',
  }),
  errand({
    id: 'argo-tailwind', title: 'Argo Tailwind', location: 'beside Argo Pond',
    giver: { id: 'niko', name: 'Niko', x: 359.3, z: -1857.3, heading: .2, look: { seed: 397, scale: .97 } },
    description: 'Niko wants a second opinion on two spots to pause along Argo Pond. Ride toward the cascades and pass both lookouts at an easy pace.',
    steps: [
      checkpoint('cyclist', 'pond-curve', 319.81, -1828.91, 'the pond curve', 'Cycle toward the cascades to the pond curve', 'The Argo trail arrival puts you on a bike nearby. Follow the paved trail southeast toward the cascades.'),
      checkpoint('cyclist', 'pond-lookout', 267.31, -1762.31, 'the pond lookout', 'Cycle to the pond lookout on the same trail', 'Follow the trail around the next two bends, then turn back when the tracker asks you to return.'),
    ],
    footpath: true, reward: 'Argo Pond postcard',
    turnIn: 'Two good places to slow down without stopping in the middle of the trail. That’s exactly what I needed.',
    thanks: 'Try the pond on a quiet morning sometime.',
  }),
  errand({
    id: 'cascades-bike-post', title: 'Cascades Bike Post', location: 'by the Argo Cascades',
    giver: { id: 'bea', name: 'Bea', x: 381, z: -1212, heading: Math.PI, look: { seed: 418, female: true, hair: .31 } },
    description: 'Bea is laying out a tiny bike tour along the cascades. Check two trail markers while riding; the water is just there for the view.',
    steps: [
      checkpoint('cyclist', 'cascades-view', 432.28, -1204.53, 'the cascades view', 'Cycle east past the cascades view', 'Stay on the paved trail beside the cascades, starting near Bea.'),
      checkpoint('cyclist', 'cascades-turn', 505.67, -1174.72, 'the lower trail bend', 'Ride to the lower trail bend', 'Keep following the trail east. You can turn back once the second pin clears.'),
    ],
    footpath: true, reward: 'Cascades Cycle sticker',
    turnIn: 'That’s a ride I’d put on a welcome card. You get a good look at the rapids both ways.',
    thanks: 'There’s always someone waving from the trail down here.',
  }),
  errand({
    id: 'paddle-postcard', title: 'Paddle Postcard', location: 'by the Gallup livery',
    giver: { id: 'sol', name: 'Sol', x: 3998, z: 319, heading: -1, look: { seed: 439, girth: 1.11 } },
    description: 'Try two views from the water in a kayak or pedal boat, then return to the Gallup livery and tell Sol which would make a good postcard.',
    offer: 'Borrow a kayak or pedal boat from the racks or docks. Paddle out to the two map pins, then come back to the same shore and get out.',
    steps: [
      checkpoint('kayak', 'boardwalk-view', 3935, 326, 'the boardwalk view', 'Paddle to the water pin off the canoe docks', 'Launch from the livery and paddle west from the dock ends. The pin is out in open water.'),
      checkpoint('kayak', 'pond-view', 3949, 353, 'the open pond view', 'Paddle south to the open pond pin', 'Stay in the pond and paddle toward the second pin. After it clears, return to the livery shore before getting out.'),
    ],
    footpath: true, reward: 'Paddle postcard',
    turnIn: 'The docks make a nice picture, but the open pond wins me over every time.',
    thanks: 'There’s a good view right from the bank, too.',
  }),
  errand({
    id: 'campus-clock-club', title: 'Campus Clock Club', location: 'on Ingalls Mall',
    giver: { id: 'leena', name: 'Leena', x: 831, z: 78, heading: 0, look: { seed: 460, female: true, hair: .71 } },
    description: 'A two-stop walking tour for people who spend most of campus looking down at their maps. Find a view of Burton Tower and the front of Hill Auditorium.',
    steps: [
      stop('clock-view', 849, 29, 'the tower viewpoint', 'Inspect the Burton Tower viewpoint', 'Walk up Ingalls Mall and look toward the clock tower from the open plaza.'),
      stop('hill-front', 745, 19, 'the Hill Auditorium viewpoint', 'Inspect the Hill Auditorium viewpoint', 'Head west and look for the auditorium’s columns from the plaza.'),
    ],
    reward: 'Campus Clock sticker',
    turnIn: 'The clock and the columns make a solid pair. Now you know where to look up.',
    thanks: 'The same walk still looks different after sunset.',
  }),
  errand({
    id: 'market-color-card', title: 'Market Color Card', location: 'near Kerrytown Market',
    giver: { id: 'tilly', name: 'Tilly', x: 207, z: -518, heading: -1.57, look: { seed: 481, female: true, hair: .42 } },
    description: 'Tilly is making a Kerrytown color card. Take a short walk to compare the covered market and the brick streetscape.',
    steps: [
      stop('market-sheds', 205, -500, 'the market shed view', 'Inspect the covered market view', 'Walk along the market frontage toward the open sheds. The colors are there even between market days.'),
      stop('brick-view', 209, -586, 'the brick storefront view', 'Inspect the brick storefront view', 'Walk north toward the Kerrytown storefronts and use the second map pin.'),
    ],
    reward: 'Kerrytown Color postcard',
    turnIn: 'Brick red and market green. That feels like a little piece of Kerrytown.',
    thanks: 'I’m working on a winter color card next.',
  }),
  errand({
    id: 'west-park-warmup', title: 'West Park Warmup', location: 'by the West Park ball field',
    giver: { id: 'cal', name: 'Cal', x: -530, z: -492, heading: -1, look: { seed: 502, scale: 1.03 } },
    description: 'Help Cal mark a warmup walk for the park league. Visit the backstop viewpoint and a spot down the side of the field.',
    steps: [
      stop('backstop', -536, -488, 'the backstop view', 'Inspect the view from behind home plate', 'Stay on the park side of the fence near the West Park ball field arrival.'),
      stop('field-side', -551, -482, 'the field-side view', 'Inspect the view beside the ball field', 'Follow the outside of the field toward the second map pin.'),
    ],
    footpath: true, reward: 'West Park pennant sticker',
    turnIn: 'A warmup anyone can finish before the first pitch. I’ll put it on the team card.',
    thanks: 'The best seats are wherever you can see the whole field.',
  }),
];
