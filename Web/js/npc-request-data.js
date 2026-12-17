// The three fixed item requesters. Their anchors are existing, reachable pickup areas; npc-item-requests.js resolves
// each character to a nearby clear patch of outdoor ground at startup.
const NPC_REQUESTS = [
  {
    id: 'maya-campus-flyer', name: 'Maya', itemType: 'flyer', anchorPickup: 'campus-flyer-01',
    heading: 0.45, color: 0x275f9c, accent: 0xf0c94f,
    request: 'I’m helping people find the campus event. Could I have a Campus event flyer?',
    thanks: 'Thank you! This will help people find the event.'
  },
  {
    id: 'jordan-market-apple', name: 'Jordan', itemType: 'produce', anchorPickup: 'market-apple-01',
    heading: -0.65, color: 0x54844d, accent: 0xd5b987,
    request: 'I’m meeting a friend here. Could you spare a Red apple?',
    thanks: 'Thank you! My friend will appreciate this.'
  },
  {
    id: 'alex-trail-brochure', name: 'Alex', itemType: 'brochure', anchorPickup: 'gallup-brochure-01',
    heading: 2.2, color: 0xb86137, accent: 0xeee2bd,
    request: 'I’m looking for a guide to the river paths. Could I have a Trail brochure?',
    thanks: 'Thank you! Now I can find the right path.'
  }
];

export { NPC_REQUESTS };
