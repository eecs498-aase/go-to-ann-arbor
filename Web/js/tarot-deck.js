// js/tarot-deck.js — the Witch of the Diag's decks (witch.js).
//
// 1. The Rider–Waite–Smith tarot, all 78: 22 Major Arcana and 56 Minor (Wands, Cups, Swords, Pentacles, Ace to Ten,
//    Page, Knight, Queen, King). Upright and reversed meanings after A. E. Waite's Pictorial Key to the Tarot (1910,
//    public domain), one line each. A Major with `place` is a key in TELEPORT_LOCATIONS: drawn as the Future card, it's
//    a second stop.
// 2. The Tree Town Oracle, her own 13 cards: each a message, a place to go and the line she says when you get there,
//    plus a secret one (The Fae) behind a door half a foot high.
// 3. XXII The Wolverine, in no deck at all.
// 5. The spreads she lays (chosen before she shuffles), and the guidance decks: one more card for advice from the
//    Kitchen Witch Oracle (herbs), the Cat Oracle (Maui, Ada, Nova and what cats know), the Moon Oracle, or the Lotería.
// 4. La Lotería de la abuela: her grandmother's Lotería cards, which sometimes slip out of the tarot deck on their own,
//    each with its number, the caller's verse (the gritón's traditional call) and what she reads in it.

const MAJORS = [
  ['The Fool', 'Folly, a leap into the unknown, a beginning', 'Negligence, hesitation, a careless step', 'graffiti', 'rose'],
  ['The Magician', 'Skill, will, the power to make it so', 'Trickery, wasted talent, unease', 'umma', 'infinity'],
  ['The High Priestess', 'Secrets, mystery, what is hidden, wisdom', 'Surface knowledge, passion over wisdom', 'library', 'pillars'],
  ['The Empress', 'Fruitfulness, abundance, action', 'Indecision, scattered effort, a fallow field', null, 'venus'],
  ['The Emperor', 'Stability, power, protection, reason', 'Rigidity, obstruction, a tantrum on a throne', null, 'ankh'],
  ['The Hierophant', 'Tradition, counsel, belonging', 'Breaking the rules, unconventional paths', null, 'keys'],
  ['The Lovers', 'Love, harmony, a choice of the heart', 'A choice gone wrong, imbalance, foolish plans', 'theater', 'heart'],
  ['The Chariot', 'Triumph, control, the road ahead', 'Defeat, a runaway ride, lost control', 'airport', 'wings'],
  ['Strength', 'Courage, gentleness, power over fear', 'Self-doubt, weakness, force misused', 'yost', 'paw'],
  ['The Hermit', 'Prudence, solitude, a lantern in the dark', 'Isolation, withdrawal, too much caution', 'arb', 'lantern'],
  ['Wheel of Fortune', 'Destiny, fortune, a turning point', 'Bad luck, a wheel resisted', 'nickels', 'wheel'],
  ['Justice', 'Fairness, truth, cause and effect', 'Bias, imbalance, a debt unpaid', null, 'scales'],
  ['The Hanged Man', 'Surrender, a new view, wisdom in waiting', 'Stalling, a sacrifice in vain', null, 'halo'],
  ['Death', 'An ending, transformation, the way cleared', 'Inertia, fear of change, a slow decay', null, 'skull'],
  ['Temperance', 'Moderation, patience, the middle way', 'Excess, discord, impatience', 'market', 'pour'],
  ['The Devil', 'Bondage, temptation, chains you chose', 'Release, breaking free, the chain slips', null, 'devil'],
  ['The Tower', 'Sudden upheaval, ruin, revelation', 'Disaster averted, fear of the fall', 'burton', 'tower'],
  ['The Star', 'Hope, renewal, bright prospects', 'Despair, doubt, a star behind clouds', 'hill', 'star'],
  ['The Moon', 'Illusion, intuition, dreams, hidden things', 'Confusion lifting, deception revealed', 'cascades', 'moon'],
  ['The Sun', 'Joy, success, a happy home', 'Joy dimmed, a cloudy day, delays', 'stadium', 'sun'],
  ['Judgement', 'Renewal, a calling, the rising', 'Doubt, self-judgement, a missed call', null, 'trumpet'],
  ['The World', 'Completion, travel, the reward', 'Stagnation, an unfinished thing', 'amtrak', 'wreath']
];
const NUMERALS = ['0', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI',
  'XVII', 'XVIII', 'XIX', 'XX', 'XXI', 'XXII'];

// what she says at a Major's own place, the reading's second stop
const MAJOR_STOPS = {
  graffiti: 'The Fool’s alley: every wall a first step. Paint yours.',
  umma: 'The Magician’s house is full of things somebody willed into being. So are you.',
  library: 'The High Priestess keeps her secrets in the stacks. Ask the librarian nicely.',
  theater: 'The Lovers’ marquee is lit. Whoever you thought of just now — that’s the one.',
  airport: 'The Chariot’s runway. Wherever you’re going, you’re already on your way.',
  yost: 'Strength on ice: the gentlest hands hold the hardest things.',
  arb: 'The Hermit’s woods. Turn off the lantern a minute and listen.',
  nickels: 'The Wheel turns slowly down Nickels Arcade. Your turn is next.',
  market: 'Temperance at the market: a little of this, a little of that. Balance.',
  burton: 'The Tower still stands. Whatever fell, you didn’t.',
  hill: 'The Star’s concert hall. Hope sounds better with good acoustics.',
  cascades: 'The Moon’s water: nothing here is as deep as it looks. Or is it.',
  stadium: 'The Sun over the Big House. One hundred thousand people agree: you won.',
  amtrak: 'The World’s station. Every journey ends at one, and starts at one.'
};

const SUITS = [
  ['Wands', 'wand', 'fire'],
  ['Cups', 'cup', 'water'],
  ['Swords', 'sword', 'air'],
  ['Pentacles', 'pentacle', 'earth']
];
const RANKS = ['Ace', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Page', 'Knight', 'Queen', 'King'];
const MINOR_MEANINGS = {
  Wands: [
    ['Creation, a spark, a beginning', 'Delay, a false start, clouded aims'],
    ['Plans, dominion, the world in hand', 'Surprise, fear of the unknown'],
    ['Enterprise, expansion, ships coming in', 'Obstacles, delays, the end of a trouble'],
    ['Celebration, harmony, home', 'Prosperity still, though quieter'],
    ['Strife, competition, a scuffle', 'Trickery, contradiction, the fight avoided'],
    ['Victory, good news, a hero’s return', 'Apprehension, pride before a fall'],
    ['Valour, standing your ground', 'Perplexity, embarrassment, overwhelm'],
    ['Swiftness, messages, things in motion', 'Delays, jealousy, frustration'],
    ['Strength in reserve, resilience', 'Obstacles, adversity, exhaustion'],
    ['Oppression, a heavy load, too much', 'Burdens shed, letting go'],
    ['A messenger, enthusiasm, good news', 'Bad news, indecision, gossip'],
    ['Departure, a journey, action', 'Rupture, haste, interrupted plans'],
    ['Warmth, confidence, a country home', 'Demanding, jealous, short-tempered'],
    ['Honesty, leadership, vision', 'Severity, impulsiveness, impossible standards']
  ],
  Cups: [
    ['Love, joy, an overflowing heart', 'A false heart, instability, loss'],
    ['Union, friendship, a meeting of hearts', 'A broken bond, imbalance, passion gone'],
    ['Celebration, abundance, friends', 'Excess, gossip, too much of a good thing'],
    ['Weariness, apathy, an offer ignored', 'New possibilities, waking up'],
    ['Loss, regret, crying over spilt cups', 'Hope, return, old friends'],
    ['Nostalgia, childhood, the past', 'Living in the past, what’s to come'],
    ['Fantasy, too many choices, castles in the air', 'Clarity, a firm choice, will'],
    ['Walking away, a search for more', 'Joy, feasting, drifting'],
    ['The wish card: contentment, satisfaction', 'Smugness, mistakes, imperfection'],
    ['Lasting happiness, home, family', 'A broken home, disharmony'],
    ['A message, a dreamy youth, intuition', 'Deception, distraction, moodiness'],
    ['An invitation, romance, an offer', 'Trickery, moodiness, fraud'],
    ['Compassion, vision, a loving heart', 'Dishonesty, insecurity, smothering'],
    ['Calm, kindness, generosity', 'Manipulation, a double nature']
  ],
  Swords: [
    ['Triumph, clarity, a breakthrough', 'Confusion, brutality, a blade turned'],
    ['Stalemate, a truce, a hard choice', 'Release, indecision ends'],
    ['Heartbreak, sorrow, separation', 'Recovery, forgiveness, confusion'],
    ['Rest, retreat, recovery', 'Restlessness, renewed activity'],
    ['Defeat, dishonour, a hollow win', 'Reconciliation, old resentment, mourning'],
    ['Passage, a journey by water, moving on', 'Stuck, unfinished business'],
    ['Stealth, a plan, getting away with it', 'Good advice, confession, a thing returned'],
    ['Restriction, a trap, bonds of your own making', 'Release, a new view, freedom'],
    ['Anxiety, nightmares, despair', 'Doubt fading, light at dawn'],
    ['Ruin, the end, rock bottom', 'The worst is over, a slow advantage'],
    ['Vigilance, curiosity, a spy', 'Deception, the unforeseen, all talk'],
    ['A charge, ambition, haste', 'Recklessness, imprudence, extravagance'],
    ['Clear sight, independence, sorrow borne', 'Malice, bigotry, cold cruelty'],
    ['Judgement, authority, truth', 'Cruelty, manipulation, ill intent']
  ],
  Pentacles: [
    ['Prosperity, a gift, gold', 'Greed, a lost chance, wealth’s bad side'],
    ['Balance, juggling, gaiety', 'Forced gaiety, too much at once'],
    ['Craft, teamwork, mastery', 'Sloppy work, no teamwork'],
    ['Holding on, security, the miser', 'Setbacks, opposition, letting go'],
    ['Hardship, out in the cold', 'Recovery, a light in the window'],
    ['Generosity, gifts, sharing', 'Debt, envy, strings attached'],
    ['Patience, a harvest awaited', 'Impatience, worry about money'],
    ['Apprenticeship, diligence, skill', 'Perfectionism, misdirected work'],
    ['Luxury, self-reliance, a garden of your own', 'Bad faith, lost plans, overwork'],
    ['Wealth, family, legacy', 'Family trouble, fleeting wealth'],
    ['Study, ambition, good news about money', 'Laziness, bad news'],
    ['Steadiness, routine, reliability', 'Stagnation, boredom, idleness'],
    ['Nurturing, generosity, a warm home', 'Neglect, suspicion, smothering'],
    ['Success, wealth, a steady hand', 'Corruption, stubbornness, vice']
  ]
};

// id: 'M0'..'M21' for the Majors, 'Wands-1'..'Wands-14' for the Minors
const TAROT = [
  ...MAJORS.map(([name, up, rev, place, motif], i) => ({ id: `M${i}`, major: true, n: i, numeral: NUMERALS[i], name, up, rev, place, motif })),
  ...SUITS.flatMap(([suit, motif, element]) => RANKS.map((rank, r) => ({
    id: `${suit}-${r + 1}`, major: false, suit, element, rank: r + 1, motif,
    name: `${rank} of ${suit}`, up: MINOR_MEANINGS[suit][r][0], rev: MINOR_MEANINGS[suit][r][1]
  })))
];

// the card in no deck: she draws it once every Major is in the grimoire
const WOLVERINE = {
  id: 'M22', major: true, n: 22, numeral: 'XXII', name: 'The Wolverine', motif: 'claw', place: 'stadium',
  up: 'Ferocity, loyalty, a roar that carries. Go Blue.', rev: 'The same, but on a cold Saturday in November.'
};

// The Tree Town Oracle. `place` is a key in TELEPORT_LOCATIONS or witch.js's PLACES.
const ORACLE = [
  { id: 'rock', name: 'The Rock', motif: 'rock', place: 'rock', where: 'The Rock, Hill & Washtenaw',
    message: 'Painted over a thousand times and still a rock. You can always start again.',
    closing: 'Fresh paint, same rock. Start again — it’s allowed.' },
  { id: 'fairy', name: 'The Fairy Door', motif: 'door', place: 'mainst', where: 'Main Street, downtown',
    message: 'Look smaller. What you want has a door half a foot high.',
    closing: 'Knock three times. Somebody very small says thank you.' },
  { id: 'squirrel', name: 'The Black Squirrel', motif: 'acorn', place: 'union', where: 'The Michigan Union',
    message: 'The rare one is watching you. Be the rare one.',
    closing: 'A black tail flicks behind the Union. Noted.' },
  { id: 'bells', name: 'Burton’s Bells', motif: 'bell', place: 'burton', where: 'Burton Tower',
    message: 'Something is about to strike the hour. Be under it when it does.',
    closing: 'Fifty-five bells up there, and one of them rings for you.' },
  { id: 'huron', name: 'The Huron', motif: 'river', place: 'gallup', where: 'The Huron at Gallup Park',
    message: 'Let it carry you. The river already knows the way.',
    closing: 'The river says nothing, which is how a river says yes.' },
  { id: 'bighouse', name: 'The Big House', motif: 'stadium', place: 'stadium', where: 'Michigan Stadium',
    message: 'A hundred thousand voices. Find the one that is yours.',
    closing: 'The biggest house in the country, and you found the door.' },
  { id: 'blockm', name: 'The Block M', motif: 'blockm', place: 'crisler', where: 'Crisler Center',
    message: 'You know the legend. Step around what would trip you.',
    closing: 'Maize and blue, and you didn’t step on it. Probably.' },
  { id: 'peonies', name: 'The Arb Peonies', motif: 'peony', place: 'arb', where: 'Nichols Arboretum',
    message: 'What you planted long ago is about to bloom, all at once.',
    closing: 'A century of peonies, and this June is yours.' },
  { id: 'alley', name: 'Graffiti Alley', motif: 'spray', place: 'graffiti', where: 'Graffiti Alley',
    message: 'Write your name where it will be painted over. That’s the point.',
    closing: 'Every layer here was somebody’s. Now one is yours.' },
  { id: 'cascades', name: 'The Cascades', motif: 'cascade', place: 'cascades', where: 'Argo Cascades',
    message: 'Rough water ahead. Ride it, don’t fight it.',
    closing: 'Down the drops and still floating. Told you.' },
  { id: 'midnight', name: 'The Diag at Midnight', motif: 'midnight', place: 'hatcher', where: 'The Graduate Library steps',
    message: 'When the lamps are the only light, walk the walks and listen.',
    closing: 'The stacks are quiet. The answer was in the quiet.' },
  { id: 'kerrytown', name: 'Kerrytown Market', motif: 'basket', place: 'kerrytown', where: 'Kerrytown',
    message: 'Trade what you have too much of for what you lack.',
    closing: 'Bring a basket. The market always knows what you came for.' },
  { id: 'treetown', name: 'Tree Town', motif: 'tree', place: 'oldtree', where: 'the oldest tree in town',
    message: 'Your roots go deeper than you think. Grow slow, grow big.',
    closing: 'The oldest tree in town says: no rush.' },
  // and more of the town
  { id: 'gandy', name: 'The Gandy Dancer', motif: 'lantern', place: 'gandy', where: 'the Gandy Dancer, the old depot',
    message: 'Old stations make the best beginnings. Something you thought had left is still at the platform.',
    closing: 'The trains still pass the Gandy Dancer. One of them was yours.' },
  { id: 'league', name: 'The Michigan League', motif: 'heart', place: 'league', where: 'the Michigan League',
    message: 'Find your people. They’re already gathering.',
    closing: 'Every table at the League was built for company. Pull up a chair.' },
  { id: 'rackham', name: 'Rackham', motif: 'pillars', place: 'rackham', where: 'the Rackham Building',
    message: 'Study it one more time. The answer is in the footnotes.',
    closing: 'Rackham’s quiet is the kind that helps you think.' },
  { id: 'towerplaza', name: 'Tower Plaza', motif: 'tower', place: 'towerplaza', where: 'Tower Plaza',
    message: 'Look up. You’ve been staring at your feet.',
    closing: 'From the bottom of Tower Plaza everything looks taller. So do you.' },
  { id: 'skatepark', name: 'The Skatepark', motif: 'wheel', place: 'skatepark', where: 'the Ann Arbor Skatepark',
    message: 'Fall, laugh, try again. That’s the whole trick.',
    closing: 'Concrete bowls don’t judge. Neither should you.' },
  { id: 'bandshell', name: 'The Band Shell', motif: 'trumpet', place: 'bandshell', where: 'the West Park Band Shell',
    message: 'Somebody needs to hear your song. Play it.',
    closing: 'The Band Shell’s arches carry a voice further than you’d think.' },
  { id: 'diamond', name: 'The Ball Diamond', motif: 'star', place: 'westparkdiamond', where: 'West Park’s ball field',
    message: 'Swing anyway. You can’t hit what you don’t swing at.',
    closing: 'Every hit at West Park started as a swing.' },
  { id: 'briarwood', name: 'Briarwood', motif: 'basket', place: 'briarwood', where: 'Briarwood Mall',
    message: 'You don’t need it. But you might need the walk.',
    closing: 'Window shopping is dreaming with your feet. Dream bigger.' },
  { id: 'pioneer', name: 'Pioneer High', motif: 'star', place: 'pioneer', where: 'Pioneer High',
    message: 'The person you were at sixteen has advice for you. Listen.',
    closing: 'Every hallway remembers somebody nervous. You made it.' },
  { id: 'riverrats', name: 'The River Rats', motif: 'river', place: 'huron', where: 'Huron High',
    message: 'Go back to the basics you learned and forgot.',
    closing: 'River Rats know: the current always comes back around.' },
  { id: 'skyline', name: 'Skyline', motif: 'wings', place: 'skyline', where: 'Skyline High, at the edge of town',
    message: 'The view from the edge of town is wider. Step back.',
    closing: 'From out here, the whole town fits in one look.' },
  { id: 'arborhills', name: 'Arbor Hills', motif: 'basket', place: 'arborhills', where: 'Arbor Hills',
    message: 'Treat yourself to something small and well made.',
    closing: 'A small good thing, chosen with care, lasts.' },
  { id: 'buhr', name: 'Buhr Park', motif: 'wheel', place: 'buhr', where: 'Buhr Park',
    message: 'Skate in circles if you have to. You’re still moving.',
    closing: 'Round and round Buhr Park. Circles count.' },
  { id: 'countyfarm', name: 'County Farm', motif: 'peony', place: 'countyfarm', where: 'County Farm Park',
    message: 'Plant something you may never see grow tall. That’s the point.',
    closing: 'The community gardens grow the community first.' },
  { id: 'leslie', name: 'Leslie Park', motif: 'tree', place: 'leslie', where: 'Leslie Park',
    message: 'Take the long way, the one with the hills.',
    closing: 'Leslie’s hills are steeper than they look. So were you.' },
  { id: 'vets', name: 'Veterans Park', motif: 'wreath', place: 'vets', where: 'Veterans Memorial Park',
    message: 'Thank someone who gave something up for you. Out loud.',
    closing: 'Remembering is a kind of thanks.' },
  { id: 'hill', name: 'Hill Auditorium', motif: 'trumpet', place: 'hill', where: 'Hill Auditorium',
    message: 'Be the applause someone needs tonight.',
    closing: 'Hill’s seats have held thousands of hearts beating at once.' },
  { id: 'marquee', name: 'The Marquee', motif: 'star', place: 'theater', where: 'the Michigan Theater',
    message: 'Your story is worth a marquee. Start telling it.',
    closing: 'The marquee is lit. Your name fits.' },
  { id: 'arcade', name: 'The Arcade', motif: 'lantern', place: 'nickels', where: 'Nickels Arcade',
    message: 'Take the shortcut through the beautiful place.',
    closing: 'The long way round would have been less lovely.' },
  { id: 'library', name: 'The Library', motif: 'keys', place: 'library', where: 'the downtown library',
    message: 'The answer is in a book you haven’t opened. Ask someone to help you find it.',
    closing: 'Librarians are oracles with better filing.' },
  { id: 'platform', name: 'The Platform', motif: 'wheel', place: 'amtrak', where: 'the Amtrak station',
    message: 'A trip you keep putting off wants to happen.',
    closing: 'The Wolverine leaves on time. Do you?' },
  { id: 'runway', name: 'The Runway', motif: 'wings', place: 'airport', where: 'the airport',
    message: 'Lift off small. Little planes still fly.',
    closing: 'You don’t need a jumbo jet to leave the ground.' },
  { id: 'gallery', name: 'The Gallery', motif: 'pillars', place: 'umma', where: 'UMMA',
    message: 'Look slowly at one beautiful thing today.',
    closing: 'Art is just someone saying: look.' },
  { id: 'market', name: 'Saturday Market', motif: 'basket', place: 'market', where: 'the Farmers Market',
    message: 'Do what’s in season. Buy what’s in season.',
    closing: 'At the market, everything is right on time.' },
  { id: 'yost', name: 'Yost', motif: 'blockm', place: 'yost', where: 'Yost Ice Arena',
    message: 'Be loud for your team today.',
    closing: 'Yost is the loudest building in town. Your cheer counted.' }
];
// behind the tiny door on The Fairy Door's errand
const FAE = {
  id: 'fae', name: 'The Fae', motif: 'fae', secret: true, where: 'a door half a foot high',
  message: 'You looked small enough to find us. Small things carry big luck.',
  closing: 'The tiny door shuts. Somewhere, a tinier bell rings.'
};

// La Lotería de la abuela, SHPE edition: her grandmother's deck as her granddaughters, SHPEtinas, redrew it. The
// vintage look and numbering of the classic deck, without the cards built on racist caricatures: their numbers went to
// La Borracha (26) and La SHPEtina (38). Le Valiente carries no weapon, and every verse that mocked a body, poverty or a
// disability, or treated a woman as a prize, was written over: this deck welcomes everyone. El Borracho stays (he's family). Then the new cards, 55 on, for the engineers:
// El Código, El Puente, La Familia, El Birrete… and for everybody: love is love here.
// Each: its number, the caller's verse, its English sense, and her reading; `motif` the picture (card-art.js).
const LOTERIA = [
  { id: 'L2', n: 2, name: 'El Diablito', motif: 'diablito', verse: 'Pórtate bien, cuatito, si no te lleva el coloradito.',
    gloss: 'Behave, buddy, or the little red one takes you.', reading: 'Mischief is close. Enjoy it, but say your prayers after.' },
  { id: 'L6', n: 6, name: 'La Sirena', motif: 'sirena', verse: 'Con los cantos de sirena no te vayas a marear.',
    gloss: 'Don’t get dizzy on the mermaid’s songs.', reading: 'She knew who she was before anyone else did. Sing it, and let them get dizzy.' },
  { id: 'L7', n: 7, name: 'La Escalera', motif: 'escalera', verse: 'Súbeme paso a pasito, no quieras pegar brinquitos.',
    gloss: 'Climb me step by step, don’t go hopping.', reading: 'One rung at a time, corazón. The top isn’t going anywhere.' },
  { id: 'L8', n: 8, name: 'La Botella', motif: 'botella', verse: 'La herramienta del borracho.',
    gloss: 'The drunkard’s tool.', reading: 'Not every bottle holds trouble. Some hold a message. Some hold a spirit. Careful which.' },
  { id: 'L12', n: 12, name: 'Le Valiente', motif: 'valiente', verse: 'Valiente es quien se muestra tal como es.',
    gloss: 'Brave is whoever shows up just as they are.', reading: 'The old card carried a knife. This one carries itself. That’s braver.' },
  { id: 'L14', n: 14, name: 'La Muerte', motif: 'muerte', verse: 'La Muerte baila con todos, así que a bailar.',
    gloss: 'Death dances with everyone, so let’s dance.', reading: 'She’s not here for you. She’s here to dance. Let her lead.' },
  { id: 'L16', n: 16, name: 'La Bandera', motif: 'bandera', verse: 'Verde, blanco y colorado, la bandera del pasado y del mañana.',
    gloss: 'Green, white and red, the flag of yesterday and tomorrow.', reading: 'Carry where you’re from into every room. It fits.' },
  { id: 'L23', n: 23, name: 'La Luna', motif: 'luna', verse: 'El farol de los enamorados.',
    gloss: 'The lovers’ lantern.', reading: 'Somebody is looking at the same moon and thinking of you.' },
  { id: 'L25', n: 25, name: 'El Borracho', motif: 'borracho', verse: '¡Qué borracho tan necio, ya no lo puedo aguantar!',
    gloss: 'What a stubborn drunk, I can’t stand him anymore!', reading: 'Every family has one. Love him, and take his keys. Drink some water, corazón.' },
  { id: 'L26', n: 26, name: 'La Borracha', motif: 'borracha', verse: 'Ay, comadre, ¿otra ronda? Mañana hay laboratorio.',
    gloss: 'Ay, comadre, another round? There’s lab tomorrow.', reading: 'Celebrate. You earned it. Then set an alarm. Then set two.' },
  { id: 'L27', n: 27, name: 'El Corazón', motif: 'corazon', verse: 'No me extrañes, corazón, que regreso en el camión.',
    gloss: 'Don’t miss me, sweetheart, I’ll be back on the bus.', reading: 'Whoever you miss is closer than you think. Check the bus schedule.' },
  { id: 'L28', n: 28, name: 'La Sandía', motif: 'sandia', verse: 'Verde por fuera, roja por dentro, y dulce para todo el que llega.',
    gloss: 'Green outside, red inside, and sweet for everyone who comes.', reading: 'Sweetness is coming. Don’t eat it all at once.' },
  { id: 'L33', n: 33, name: 'La Araña', motif: 'arana', verse: 'Atarántamela a palos, no me la dejes llegar.',
    gloss: 'Swat it with a stick, don’t let it reach me.', reading: 'A web is being spun. Make sure it’s yours.' },
  { id: 'L35', n: 35, name: 'La Estrella', motif: 'estrella', verse: 'La guía de los marineros.',
    gloss: 'The sailors’ guide.', reading: 'You’re not lost. You’re just navigating.' },
  { id: 'L38', n: 38, name: 'La SHPEtina', motif: 'shpetina', verse: 'Con casco y con trenza, la ingeniería comienza.',
    gloss: 'With a hard hat and a braid, engineering begins.', reading: 'The room wasn’t built for you. Good thing you know how to build.' },
  { id: 'L39', n: 39, name: 'El Nopal', motif: 'nopal', verse: 'Al nopal lo van a ver nomás cuando tiene tunas.',
    gloss: 'They only visit the cactus when it has fruit.', reading: 'Bear your fruit anyway. The right ones stay through the thorns.' },
  { id: 'L41', n: 41, name: 'La Rosa', motif: 'rosa', verse: 'Con espinas y con flor, así se cuida el amor.',
    gloss: 'With thorns and with flowers: that’s how love is looked after.', reading: 'Somebody wants to bring you flowers. Let them.' },
  { id: 'L42', n: 42, name: 'La Calavera', motif: 'calavera', verse: 'Al pasar por el panteón me encontré un calaverón.',
    gloss: 'Passing the graveyard I met a big old skull.', reading: 'Your ancestors are nosy. They’re watching. Make them proud.' },
  { id: 'L43', n: 43, name: 'La Campana', motif: 'campana', verse: 'Tilín, tilín, suena la campana: se aprende hoy, no mañana.',
    gloss: 'Ding, ding, the bell: we learn today, not tomorrow.', reading: 'A bell is about to ring for you. Burton’s, maybe.' },
  { id: 'L46', n: 46, name: 'El Sol', motif: 'sol', verse: 'La cobija de todos, y nadie paga.',
    gloss: 'Everyone’s blanket, and nobody pays.', reading: 'Warmth costs nothing today. Go stand in it.' },
  { id: 'L47', n: 47, name: 'La Corona', motif: 'corona', verse: 'Corona para todes, que aquí todes reinan.',
    gloss: 'A crown for everyone: everyone reigns here.', reading: 'Walk like you’re wearing it. Nobody will argue.' },
  { id: 'L50', n: 50, name: 'El Pescado', motif: 'pescado', verse: 'Por la boca muere el pez: cuida lo que dices.',
    gloss: 'The fish is caught by its mouth: mind what you say.', reading: 'Keep a secret this week. Just one. You’ll know which.' },
  // the new ones: the SHPE edition
  { id: 'L55', n: 55, name: 'El Código', motif: 'codigo', verse: 'Si compila a la primera, desconfía de cualquiera.',
    gloss: 'If it compiles on the first try, trust no one.', reading: 'The bug is in the line you were sure about. Read it again, slowly.' },
  { id: 'L56', n: 56, name: 'La Familia', motif: 'familia', verse: 'Aquí nadie llega solo: en SHPE somos familia.',
    gloss: 'Nobody gets here alone: in SHPE we’re family.', reading: 'Ask for help this week. Somebody is waiting to be asked.' },
  { id: 'L57', n: 57, name: 'El Puente', motif: 'puente', verse: 'El puente se hace con muchas manos y se cruza con más.',
    gloss: 'A bridge is built with many hands and crossed by more.', reading: 'Build it so the next one crosses easier than you did.' },
  { id: 'L58', n: 58, name: 'El Café', motif: 'cafe', verse: 'Combustible de ingenieros, a las tres de la mañana.',
    gloss: 'Engineer fuel, at three in the morning.', reading: 'One more cup, then sleep. The problem set will still be wrong tomorrow, but you’ll see why.' },
  { id: 'L59', n: 59, name: 'El Circuito', motif: 'circuito', verse: 'Cierra el circuito y que se haga la luz.',
    gloss: 'Close the circuit and let there be light.', reading: 'Something half-finished just needs its last connection. Find the loose wire.' },
  { id: 'L60', n: 60, name: 'El Cohete', motif: 'cohete', verse: 'Pa’ arriba y pa’ adelante, hasta la luna y de regreso.',
    gloss: 'Upward and onward, to the moon and back.', reading: 'Launch window’s open. Countdown from ten, then go.' },
  { id: 'L61', n: 61, name: 'La Calculadora', motif: 'calculadora', verse: 'Saca la cuenta y no te asustes, que el examen es el lunes.',
    gloss: 'Do the math and don’t panic, the exam is Monday.', reading: 'The numbers add up better than you fear. Check your units.' },
  { id: 'L62', n: 62, name: 'La Mentora', motif: 'mentora', verse: 'La que abrió la puerta te la deja abierta.',
    gloss: 'She who opened the door leaves it open for you.', reading: 'Someone opened a door for you. Hold one for the next.' },
  { id: 'L63', n: 63, name: 'El Birrete', motif: 'birrete', verse: 'Primera generación, pero no la última.',
    gloss: 'First generation, but not the last.', reading: 'Your abuela is already telling the whole family. Walk across that stage.' },
  { id: 'L64', n: 64, name: 'La Beca', motif: 'beca', verse: 'Con beca o sin beca, la meta no se seca.',
    gloss: 'Scholarship or not, the goal doesn’t dry up.', reading: 'Apply. The worst they say is no, and the best is yes.' },
  { id: 'L65', n: 65, name: 'El Robot', motif: 'robot', verse: 'Hace lo que le dices, no lo que tú quieres.',
    gloss: 'It does what you tell it, not what you want.', reading: 'Say exactly what you mean this week. To people too.' },
  { id: 'L66', n: 66, name: 'El Currículum', motif: 'curriculum', verse: 'Una sola página y mil desvelos.',
    gloss: 'A single page and a thousand sleepless nights.', reading: 'The career fair is a party with handshakes. Bring your story, not just your GPA.' },
  { id: 'L67', n: 67, name: 'El Arcoíris', motif: 'arcoiris', verse: 'Todos los colores caben en el cielo.',
    gloss: 'Every color fits in the sky.', reading: 'Be every color you are. The sky has room, and so does this table.' },
  { id: 'L68', n: 68, name: 'Les Enamorades', motif: 'enamorades', verse: 'Ama a quien ames, que el amor es amor.',
    gloss: 'Love whoever you love: love is love.', reading: 'Love is coming the way it comes. Open the door all the way.' }
];

// the Celtic Cross's ten places, laid at full moon
const CELTIC = ['Present', 'Crossing', 'Foundation', 'Past', 'Crown', 'Near future', 'Self', 'Surroundings', 'Hopes & fears', 'Outcome'];

// The spreads: each position's name, in the order the cards are laid. The last is the one that looks ahead (its card
// is the reading's Future: a Major with a place there is a second stop, and the witch's music pick comes from it).
const SPREADS = [
  { id: 'one', name: 'One card', about: 'A card for today', positions: ['Today'] },
  { id: 'three', name: 'Past · Present · Future', about: 'Three cards, the classic', positions: ['Past', 'Present', 'Future'] },
  { id: 'five', name: 'The Five-Card Cross', about: 'What is, what was, what’s coming, what’s under it, what could be', positions: ['Present', 'Past', 'Future', 'Root', 'Potential'] },
  { id: 'horseshoe', name: 'The Horseshoe', about: 'Seven cards for a decision', positions: ['Past', 'Present', 'Hidden influences', 'Obstacles', 'Those around you', 'Advice', 'Outcome'] },
  { id: 'celtic', name: 'The Celtic Cross', about: 'Ten cards, the whole story', positions: CELTIC }
];

// The guidance decks. Each card: its name, a picture (card-art.js motif), and what it advises.
const kitchen = (id, name, motif, message) => ({ id: `K-${id}`, name, motif, message });
const cats = (id, name, motif, message) => ({ id: `C-${id}`, name, motif, message });
const moon = (id, name, motif, message) => ({ id: `N-${id}`, name, motif, message });
const num = (n, name, message) => ({ id: `U-${n}`, name, motif: `num:${n}`, message });
const PHASE_NAMES = ['New Moon', 'Waxing Crescent', 'First Quarter', 'Waxing Gibbous', 'Full Moon', 'Waning Gibbous', 'Last Quarter', 'Waning Crescent'];
const PHASE_WORDS = [
  'Begin quietly. Nobody needs to see the seed yet.',
  'Say what you want out loud, once. Then do one small thing toward it.',
  'Decide. Half a moon is enough light to choose by.',
  'Refine it. Almost-done is where the details matter.',
  'Let it be seen. Whatever you’ve been growing is ready.',
  'Share what you learned. Teach someone one thing.',
  'Let go of one thing that isn’t yours to carry.',
  'Rest. The dark before the new moon is for sleeping in.'
];
const GUIDANCE_DECKS = [
  { id: 'kitchen', name: 'The Kitchen Witch Oracle', about: 'Herbs, spices and what they’re good for. The Kerrytown witch’s deck', cards: [
    kitchen('rosemary', 'Rosemary', 'sprig', 'For remembering. Call the person you keep meaning to call.'),
    kitchen('sage', 'Sage', 'sprig', 'Clear the air. Open a window, literally and otherwise.'),
    kitchen('cempasuchil', 'Cempasúchil', 'flower', 'Marigolds light the way home for those who came before. Honor one of them today.'),
    kitchen('cinnamon', 'Cinnamon', 'sprig', 'Warmth draws good things in. Be the warm one in the room.'),
    kitchen('chamomile', 'Chamomile', 'flower', 'Rest isn’t earned. Take it.'),
    kitchen('lavender', 'Lavender', 'flower', 'Calm is a skill. Breathe in for four, out for six.'),
    kitchen('basil', 'Basil', 'sprig', 'Abundance grows where it’s used. Cook for someone.'),
    kitchen('mint', 'Mint', 'sprig', 'Something fresh is spreading through your life. Let it.'),
    kitchen('garlic', 'Garlic', 'root', 'Protect your peace. Not everyone gets a key.'),
    kitchen('bay', 'Bay Leaf', 'sprig', 'Write a wish on it. Burn it, or keep it in your wallet.'),
    kitchen('salt', 'Salt', 'jar', 'A line on the threshold: boundaries are a kind of care.'),
    kitchen('honey', 'Honey', 'jar', 'Sweeten your words today. You’ll get further.'),
    kitchen('thyme', 'Thyme', 'sprig', 'Courage, the small everyday kind. Say the hard sentence.'),
    kitchen('oregano', 'Oregano', 'sprig', 'Joy is allowed to be loud. Laugh at the whole joke.'),
    kitchen('cilantro', 'Cilantro', 'sprig', 'Some people won’t like you. That’s their taste, not your flaw.'),
    kitchen('epazote', 'Epazote', 'sprig', 'What’s hard to digest, let go of. Your stomach knows.'),
    kitchen('lemon', 'Lemon', 'citrus', 'Cut through it. Say the clear thing.'),
    kitchen('ginger', 'Ginger', 'root', 'Heat gets things moving. Start before you feel ready.'),
    kitchen('turmeric', 'Turmeric', 'jar', 'Golden and slow: healing stains everything it touches, in a good way.'),
    kitchen('clove', 'Clove', 'jar', 'Stop the gossip at your door. Don’t pass it on.'),
    kitchen('cardamom', 'Cardamom', 'pod', 'Warmth with a little mystery. Let someone in, a bit.'),
    kitchen('nutmeg', 'Nutmeg', 'jar', 'Luck likes a little grating. Rub two ideas together.'),
    kitchen('vanilla', 'Vanilla', 'pod', 'From Papantla to your kitchen: comfort travels far. Be someone’s comfort.'),
    kitchen('chile', 'Chile', 'pod', 'Passion has heat. Don’t water it down for anyone.'),
    kitchen('cacao', 'Cacao', 'pod', 'The food of the gods. Treat your own heart like something sacred.'),
    kitchen('maiz', 'Maíz', 'pod', 'Masa feeds families for generations. Feed something that will outlast you.'),
    kitchen('pepper', 'Black Pepper', 'jar', 'Banish one fear by doing the thing it’s afraid of.'),
    kitchen('anise', 'Star Anise', 'star', 'Dreams are messages. Write tonight’s down.'),
    kitchen('rose', 'Rose Petals', 'flower', 'Love yourself the way you’d love a friend: out loud.'),
    kitchen('eucalyptus', 'Eucalyptus', 'sprig', 'Breathe. Then breathe deeper than that.'),
    kitchen('dill', 'Dill', 'sprig', 'Pickle it: some things get better if you wait.'),
    kitchen('parsley', 'Parsley', 'sprig', 'Not just a garnish. Neither are you.'),
    kitchen('coffee', 'Coffee', 'jar', 'Wake up to it. You already know.'),
    kitchen('apple', 'Apple', 'fruit', 'Cut it across: there’s a star inside. Look at the ordinary sideways.'),
    kitchen('copal', 'Copal', 'smoke', 'Clear the room before you begin. Start fresh.'),
    kitchen('rice', 'Rice', 'jar', 'Abundance is a pot that’s always on. Share the extra.')
  ] },
  { id: 'cats', name: 'The Cat Oracle', about: 'Maui, Ada, Nova and what cats know. The Georgetown witch’s deck', cards: [
    cats('slowblink', 'The Slow Blink', 'cat', 'Trust offered slowly is trust that lasts. Blink back.'),
    cats('loaf', 'The Loaf', 'cat', 'Tuck your paws in. You don’t have to be doing anything right now.'),
    cats('sunbeam', 'The Sunbeam', 'sun', 'Move with the warmth. It moves; so can you.'),
    cats('zoomies', 'The 3 a.m. Zoomies', 'cat', 'Sudden energy is information. Run with it (quietly).'),
    cats('glass', 'The Knocked-Over Glass', 'cat', 'Test the boundary. Then find out what happens.'),
    cats('box', 'The Box', 'cat', 'Small and safe is allowed. Fit yourself somewhere cozy.'),
    cats('gift', 'The Gift at the Door', 'cat', 'Love comes in strange shapes. Say thank you anyway.'),
    cats('purr', 'The Purr', 'heart', 'Some healing happens just by staying close.'),
    cats('maui', 'Maui Waits', 'cat', 'Maui sits by the door for hours. What you’re waiting for is coming.'),
    cats('ada', 'Ada Counts', 'cat', 'Ada (named for Ada Lovelace) counts everything. Do the math before you leap.'),
    cats('nova', 'Nova at Midnight', 'moon', 'Nova sees in the dark. You can too. Trust your night vision.'),
    cats('toy', 'The Ignored Toy', 'cat', 'What you chased so hard might not be what you wanted. Let it lie.'),
    cats('tailup', 'The Tail Up', 'cat', 'Walk in like you belong. You do.'),
    cats('kneading', 'The Kneading', 'paw', 'Make your spot soft before you settle in. Comfort is work, and worth it.'),
    cats('hiss', 'The Hiss', 'cat', '“No” is a full sentence. Say it once, clearly.'),
    cats('headbump', 'The Head Bump', 'heart', 'Claim your people. Let them know they’re yours.'),
    cats('window', 'The Window Watch', 'cat', 'Watch before you pounce. The birds will still be there.'),
    cats('post', 'The Scratching Post', 'paw', 'Sharpen what you use. Practice the skill today.'),
    cats('belly', 'The Belly Trap', 'cat', 'Not every open door is an invitation. Read the room.'),
    cats('laptop', 'The Laptop Sit', 'cat', 'The screen can wait. Something warm and alive needs you.'),
    cats('chatter', 'The Chattering at Birds', 'cat', 'Wanting what you can’t reach is just energy. Aim it somewhere you can.'),
    cats('catnip', 'The Catnip', 'sprig', 'Be ridiculous for ten minutes. It’s good for you.'),
    cats('ninelives', 'Nine Lives', 'star', 'This isn’t your last chance. Take the next one.'),
    cats('fourfeet', 'The Landing', 'paw', 'You’ll land on your feet. You always have.'),
    cats('grooming', 'The Grooming', 'cat', 'Taking care of yourself is not vanity. It’s maintenance.'),
    cats('stare', 'The Stare at Nothing', 'cat', 'You sense something others don’t. Trust it.'),
    cats('water', 'The Water Glass', 'cat', 'Drink some water. Seriously. Then decide.'),
    cats('catnap', 'The Cat Nap', 'moon', 'Twenty minutes of sleep fixes more than an hour of worry.'),
    cats('mrrp', 'The Mrrp', 'cat', 'A small hello changes a whole day. Say one.'),
    cats('stretch', 'The Stretch', 'cat', 'Bend before you leap. Flexibility is strength.'),
    cats('breakfast', 'The Breakfast Demand', 'sun', 'Ask for what you need. Loudly, at sunrise if you must.'),
    cats('hide', 'The Hide', 'cat', 'Retreat is not defeat. Come out when you’re ready.'),
    cats('door', 'The Door Dilemma', 'door', 'In or out? Pick one and commit.'),
    cats('talk', 'The Siamese Talk', 'cat', 'Maui and Ada never stop talking. Speak up: you’re allowed to be heard.'),
    cats('luck', 'The Black Cat’s Luck', 'moon', 'In plenty of places a black cat is good luck. Nova says: it’s yours today.'),
    cats('beans', 'The Toe Beans', 'paw', 'Small joys are still joys. Notice three today.')
  ] },
  { id: 'moon', name: 'The Moon Oracle', about: 'The phases, the full moons by name, and the moon’s rarer turns', cards: [
    ...PHASE_NAMES.map((name, i) => moon(String(i), name, `phase${i}`, PHASE_WORDS[i])),
    moon('wolf', 'Wolf Moon', 'phase4', 'January’s moon. Find your pack and stay close through the cold.'),
    moon('snow', 'Snow Moon', 'phase4', 'February’s moon. Things are quiet under the snow, not gone.'),
    moon('worm', 'Worm Moon', 'phase4', 'March’s moon. The ground is softening. So are you.'),
    moon('pink', 'Pink Moon', 'flower', 'April’s moon. The first flowers are brave. Be first.'),
    moon('flower', 'Flower Moon', 'peony', 'May’s moon. Everything blooms at once, and so can you.'),
    moon('strawberry', 'Strawberry Moon', 'fruit', 'June’s moon. Sweetness is ripe now. Pick it.'),
    moon('buck', 'Buck Moon', 'phase4', 'July’s moon. New antlers grow fast. Growth can be sudden.'),
    moon('sturgeon', 'Sturgeon Moon', 'river', 'August’s moon. The old fish of the Great Lakes knows: patience is ancient.'),
    moon('harvest', 'Harvest Moon', 'basket', 'September’s moon. Gather what you grew. You earned it.'),
    moon('hunter', 'Hunter’s Moon', 'phase4', 'October’s moon. Focus on one thing and go get it.'),
    moon('beaver', 'Beaver Moon', 'river', 'November’s moon. Build your shelter before you need it.'),
    moon('cold', 'Cold Moon', 'phase4', 'December’s moon. The longest nights. Light a candle and keep going.'),
    moon('blue', 'Blue Moon', 'phase4', 'The second full moon in a month. Rare things happen. Let one happen to you.'),
    moon('blood', 'Blood Moon', 'phase4', 'An eclipse turns the moon red. Something ordinary is about to look different.'),
    moon('super', 'Supermoon', 'phase4', 'The moon at its closest. What you want is nearer than it looks.'),
    moon('micro', 'Micromoon', 'phase2', 'The moon at its farthest. Distance makes things look small. They aren’t.'),
    moon('eclipse', 'Solar Eclipse', 'sun', 'The moon covers the sun for a moment. A brief dark is not a forever dark.'),
    moon('earthshine', 'Earthshine', 'phase1', 'The dark part of the moon glows with light from Earth. You shine on others more than you know.'),
    moon('halo', 'The Moon Halo', 'wheel', 'A ring around the moon means weather’s coming. Prepare, then relax.'),
    moon('daytime', 'The Daytime Moon', 'phase3', 'The moon is up in the daylight too. Your magic doesn’t clock out.'),
    moon('moonrise', 'Moonrise', 'phase4', 'Big and gold on the horizon. Start things when they look biggest.'),
    moon('tide', 'The Tide', 'river', 'The moon moves oceans. Small, steady pulls move big things.')
  ] },
  { id: 'numerology', name: 'The Numerology Deck', about: 'Numbers and what they ask of you, with a few of Ann Arbor’s own', cards: [
    num('0', 'Zero', 'The empty circle holds everything. Start from nothing; that’s allowed.'),
    num('1', 'One', 'Begin. Be the first to try.'),
    num('2', 'Two', 'Partner up. Two can carry what one can’t.'),
    num('3', 'Three', 'Create something and share it. Say it, sing it, make it.'),
    num('4', 'Four', 'Build the foundation. Boring work now, solid house later.'),
    num('5', 'Five', 'Change is coming. Lean into the turn.'),
    num('6', 'Six', 'Care for someone. Home is what you make it.'),
    num('7', 'Seven', 'Go inward. Study, think, ask the deep question.'),
    num('8', 'Eight', 'Your power is real. Use it well.'),
    num('9', 'Nine', 'Finish it. Close the circle so the next can begin.'),
    num('11', 'Eleven', 'A master number: your intuition is loud today. Listen.'),
    num('22', 'Twenty-Two', 'A master number: the master builder. Dream big, then draw the plans.'),
    num('33', 'Thirty-Three', 'A master number: the teacher. What you know, pass on.'),
    num('000', 'Triple Zero', 'A fresh start, all the way down. Clear the slate.'),
    num('111', 'Triple One', 'Your thoughts are planting seeds. Plant good ones.'),
    num('222', 'Triple Two', 'Balance. Things are lining up; trust the timing.'),
    num('333', 'Triple Three', 'You’re supported, more than you know. Ask.'),
    num('444', 'Triple Four', 'Protection. You’re on solid ground.'),
    num('555', 'Triple Five', 'Big change. Let the old thing go.'),
    num('777', 'Triple Seven', 'Luck and learning go together. Keep studying.'),
    num('888', 'Triple Eight', 'Abundance is circling back to you. Be ready to receive.'),
    num('999', 'Triple Nine', 'An ending makes room. Say goodbye kindly.'),
    num('1111', 'Eleven Eleven', 'Make a wish. Then make a plan.'),
    num('1212', 'Twelve Twelve', 'Step up a level. You’ve outgrown the old routine.'),
    num('1234', 'One Two Three Four', 'One step, then the next. That’s how it’s done.'),
    num('12', 'Twelve', 'A full cycle: twelve months, twelve hours. You’re completing one.'),
    num('21', 'Twenty-One', 'Old enough to decide. Decide.'),
    num('100', 'One Hundred', 'Keep it a hundred: be real with yourself today.'),
    num('365', 'Three Sixty-Five', 'Every day counts, including this ordinary one.'),
    num('2026', 'Twenty Twenty-Six', 'This year adds up to one (2 + 0 + 2 + 6 = 10, 1 + 0 = 1): a year of beginnings.'),
    num('734', 'Seven Three Four', 'Ann Arbor’s area code. Call home.'),
    num('1817', 'Eighteen Seventeen', 'The year the University of Michigan was founded, in Detroit. Great things move. So can you.'),
    num('1824', 'Eighteen Twenty-Four', 'The year Ann Arbor was founded. Something you start now could outlast you.'),
    num('1898', 'Eighteen Ninety-Eight', 'The year “The Victors” was written. Write your own anthem.'),
    num('48104', 'Four Eight One Oh Four', 'An Ann Arbor zip code. Wherever you are is a real place. Live there.'),
    num('107601', 'One Hundred Seven Thousand', 'The Big House holds 107,601. You are never as alone as you feel.')
  ] },
  { id: 'loteria', name: 'La Lotería de la abuela', about: 'Her grandmother’s deck, SHPE edition: the classics, La SHPEtina, El Código, La Borracha', cards: LOTERIA }
];
// numerology's number of a day: the digits of its date added up, again and again, to one digit (11, 22 and 33, the
// master numbers, are kept as they are)
function dayNumber(date = new Date()) {
  let n = `${date.getMonth() + 1}${date.getDate()}${date.getFullYear()}`.split('').reduce((a, d) => a + Number(d), 0);
  while (n > 9 && n !== 11 && n !== 22 && n !== 33) n = String(n).split('').reduce((a, d) => a + Number(d), 0);
  return n;
}
for (const d of GUIDANCE_DECKS) for (const c of d.cards) c.deck ??= d.id;
const GUIDANCE_BY_ID = new Map(GUIDANCE_DECKS.flatMap((d) => d.cards.map((c) => [c.id, { ...c, deck: d.id, deckName: d.name }])));
const SPREAD_BY_ID = new Map(SPREADS.map((s) => [s.id, s]));

const TAROT_BY_ID = new Map([...TAROT, WOLVERINE].map((c) => [c.id, c]));
const ORACLE_BY_ID = new Map([...ORACLE, FAE].map((c) => [c.id, c]));
const LOTERIA_BY_ID = new Map(LOTERIA.map((c) => [c.id, c]));

export { TAROT, WOLVERINE, ORACLE, FAE, LOTERIA, CELTIC, MAJOR_STOPS, TAROT_BY_ID, ORACLE_BY_ID, LOTERIA_BY_ID, SPREADS, SPREAD_BY_ID, GUIDANCE_DECKS, GUIDANCE_BY_ID, dayNumber };
