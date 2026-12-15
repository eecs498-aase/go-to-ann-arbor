import { DIAG_M } from './diag-m.js';
import { errands } from './quest-errands.js';

export const quests = [
  {
    id: 'diag-welcome',
    title: 'The Diag Welcome',
    description: 'Maya has a quick introduction to the Diag. Find the bronze M in the paving, then tell her what you saw.',
    giver: { id: 'maya', name: 'Maya', x: 844, z: 229, heading: 0, look: { seed: 32, female: true, hair: 0.68 } },
    available: 'Talk to Maya at the Diag',
    steps: [{
      id: 'inspect-bronze-m', name: 'the bronze M', ...DIAG_M,
      next: 'Inspect the bronze M', done: 'Inspected the bronze M',
      hint: 'Follow the brick paths toward Hatcher Library. Look for a round dark stone inlay where the paths meet.',
    }],
    reward: { id: 'campus-postcard', name: 'Campus postcard' },
    offer: 'First time on the Diag? Find the bronze M in the round stone inlay where the paths meet. Take a look and come tell me what you found.',
    turnIn: 'You found it! Students say stepping on the M before your first blue book exam brings bad luck. Here’s a postcard to remember the Diag.',
    thanks: 'Good to see you again! The Diag is a great place to watch campus go by.',
  },
  {
    id: 'alley-look',
    title: 'A New Look for the Alley',
    description: 'Jules wants a fresh pair of eyes on the painted walls in Graffiti Alley. Look at both panels and pick one for a sticker.',
    giver: { id: 'jules', name: 'Jules', x: 488.6, z: 17.5, heading: 0, look: { seed: 87, girth: 0.94, hair: 0.34 } },
    available: 'Talk to Jules at the Liberty Street entrance',
    steps: [
      {
        id: 'west-panel', name: 'the west panel', x: 485, z: 12.5, height: 1.65,
        next: 'Inspect the west panel near the entrance', done: 'Inspected the west panel',
        hint: 'Facing into the alley from Liberty, look on your left a few steps past the entrance.',
      },
      {
        id: 'east-panel', name: 'the east panel', x: 489.5, z: 7.8, height: 1.65,
        next: 'Inspect the east panel farther down the alley', done: 'Inspected the east panel',
        hint: 'Keep walking toward the dark doorway. The second panel is on the right-hand wall before you get there.',
      },
    ],
    offer: 'I’m making stickers inspired by the alley. Can you check the two painted walls and tell me which one you’d put on a notebook?',
    turnIn: 'Which would you take home, the layered west wall or the east wall by the theater?',
    choices: [
      { id: 'west', label: 'The west panel', reward: { id: 'west-wall-sticker', name: 'West Wall sticker' } },
      { id: 'east', label: 'The east panel', reward: { id: 'east-wall-sticker', name: 'East Wall sticker' } },
    ],
    thanks: 'Keep an eye out the next time you walk through. Even on the same wall, something different always catches your eye.',
  },
  {
    id: 'duck-duck-huron',
    title: 'Duck, Duck, Huron',
    footpath: true,
    description: 'Robin has two favorite places to watch the Huron at Gallup Park. Walk to both lookouts and report back by the livery.',
    giver: { id: 'robin', name: 'Robin', x: 3994, z: 318.2, heading: -Math.PI / 2, look: { seed: 146, scale: 1.04, girth: 1.08 } },
    available: 'Talk to Robin by the Gallup Park livery',
    steps: [
      {
        id: 'livery-lookout', name: 'the canoe overlook', x: 3964.7, z: 302.4, action: 'Look around',
        next: 'Visit the canoe overlook west of the livery', done: 'Visited the canoe overlook',
        hint: 'Follow the shore path west past the livery. Stop where the short path toward the canoe docks meets the bank.',
      },
      {
        id: 'bend-lookout', name: 'the river bend', x: 4037.9, z: 321.5, action: 'Look around',
        next: 'Visit the path bend east of the livery', done: 'Visited the river bend',
        hint: 'Go back past Robin and follow the water around the end of the boathouse. Rejoin the paved path east and stop where it splits, before the parkway.',
      },
    ],
    reward: { id: 'duck-postcard', name: 'Duck postcard' },
    offer: 'Got time for a short walk? Try the canoe overlook and the bend in the path. Some days there are ducks. Some days the water is the whole show.',
    turnIn: 'Two views of the same river. I always notice the boats at the first spot and the water at the bend. This duck postcard is yours either way.',
    thanks: 'If you come back later, try the same walk again. The river looks different every time the light changes.',
  },
  ...errands,
];

export const locals = [
  {
    id: 'ren', name: 'Ren', x: 486.8, z: 3.8, heading: 0,
    look: { seed: 209, scale: 0.95, female: true, hair: 0.45 },
    greeting: 'You made it to the far end! I like to stand here and look back toward Liberty. It feels like a different alley from this side.',
    topic: 'What should I look for?',
    reply: 'Look low as well as high. There’s paint on the pavement, and even the trash can got in on it.',
  },
  {
    id: 'avery', name: 'Avery', x: 4008.5, z: 303.7, heading: Math.PI,
    look: { seed: 57, scale: 1.05, female: true, hair: 0.22 },
    greeting: 'I’m taking the long way around the park today. The path by the water is my favorite bit.',
    topic: 'Where does this path go?',
    reply: 'Head west for the canoe livery. East takes you past a bend toward Huron Parkway. There’s a good view either way.',
  },
];
