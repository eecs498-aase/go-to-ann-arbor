import { DIAG_M } from './diag-m.js';

export const diagWelcome = {
  id: 'diag-welcome',
  title: 'The Diag Welcome',
  description: 'Maya has a quick introduction to the Diag. Find the bronze M in the paving, then tell her what you saw.',
  giver: { id: 'maya', name: 'Maya', x: 844, z: 229, heading: 0 },
  step: { id: 'inspect-bronze-m', name: 'the bronze M', ...DIAG_M },
  reward: { id: 'campus-postcard', name: 'Campus postcard' },
  offer: 'First time on the Diag? Find the bronze M in the round stone inlay where the paths meet. Take a look and come tell me what you found.',
  reminder: 'Have you found the bronze M yet? It’s set into the paving where the paths meet.',
  hint: 'Follow the brick paths toward Hatcher Library. Look for a round dark stone inlay where the paths meet.',
  inspected: 'You found the bronze M. Return to Maya.',
  turnIn: 'You found it! Students say stepping on the M before your first blue book exam brings bad luck. Here’s a postcard to remember the Diag.',
  thanks: 'Good to see you again! The Diag is a great place to watch campus go by.',
};
