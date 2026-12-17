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
    closing: 'The oldest tree in town says: no rush.' }
];
// behind the tiny door on The Fairy Door's errand
const FAE = {
  id: 'fae', name: 'The Fae', motif: 'fae', secret: true, where: 'a door half a foot high',
  message: 'You looked small enough to find us. Small things carry big luck.',
  closing: 'The tiny door shuts. Somewhere, a tinier bell rings.'
};

// La Lotería de la abuela. Each: its number in the deck, the caller's verse, its English sense, and her reading.
// `colors`: [ink, fill, accent] for the card's picture (card-art.js).
const LOTERIA = [
  { id: 'L2', n: 2, name: 'El Diablito', motif: 'diablito', verse: 'Pórtate bien, cuatito, si no te lleva el coloradito.',
    gloss: 'Behave, buddy, or the little red one takes you.', reading: 'Mischief is close. Enjoy it, but say your prayers after.' },
  { id: 'L7', n: 7, name: 'La Escalera', motif: 'escalera', verse: 'Súbeme paso a pasito, no quieras pegar brinquitos.',
    gloss: 'Climb me step by step, don’t go hopping.', reading: 'One rung at a time, corazón. The top isn’t going anywhere.' },
  { id: 'L8', n: 8, name: 'La Botella', motif: 'botella', verse: 'La herramienta del borracho.',
    gloss: 'The drunkard’s tool.', reading: 'Not every bottle holds trouble. Some hold a message. Some hold a spirit. Careful which.' },
  { id: 'L14', n: 14, name: 'La Muerte', motif: 'muerte', verse: 'La muerte, tilica y flaca.',
    gloss: 'Death, skinny and scrawny.', reading: 'She’s not here for you. She’s here to dance. Let her lead.' },
  { id: 'L23', n: 23, name: 'La Luna', motif: 'luna', verse: 'El farol de los enamorados.',
    gloss: 'The lovers’ lantern.', reading: 'Somebody is looking at the same moon and thinking of you.' },
  { id: 'L27', n: 27, name: 'El Corazón', motif: 'corazon', verse: 'No me extrañes, corazón, que regreso en el camión.',
    gloss: 'Don’t miss me, sweetheart, I’ll be back on the bus.', reading: 'Whoever you miss is closer than you think. Check the bus schedule.' },
  { id: 'L28', n: 28, name: 'La Sandía', motif: 'sandia', verse: 'La barriga que Juan tenía era empacho de sandía.',
    gloss: 'That belly Juan had was too much watermelon.', reading: 'Sweetness is coming. Don’t eat it all at once.' },
  { id: 'L33', n: 33, name: 'La Araña', motif: 'arana', verse: 'Atarántamela a palos, no me la dejes llegar.',
    gloss: 'Swat it with a stick, don’t let it reach me.', reading: 'A web is being spun. Make sure it’s yours.' },
  { id: 'L35', n: 35, name: 'La Estrella', motif: 'estrella', verse: 'La guía de los marineros.',
    gloss: 'The sailors’ guide.', reading: 'You’re not lost. You’re just navigating.' },
  { id: 'L39', n: 39, name: 'El Nopal', motif: 'nopal', verse: 'Al nopal lo van a ver nomás cuando tiene tunas.',
    gloss: 'They only visit the cactus when it has fruit.', reading: 'Bear your fruit anyway. The right ones stay through the thorns.' },
  { id: 'L41', n: 41, name: 'La Rosa', motif: 'rosa', verse: 'Rosita, Rosaura, ven que te quiero ahora.',
    gloss: 'Rosita, Rosaura, come, I want you now.', reading: 'Somebody wants to bring you flowers. Let them.' },
  { id: 'L42', n: 42, name: 'La Calavera', motif: 'calavera', verse: 'Al pasar por el panteón me encontré un calaverón.',
    gloss: 'Passing the graveyard I met a big old skull.', reading: 'Your ancestors are nosy. They’re watching. Make them proud.' },
  { id: 'L43', n: 43, name: 'La Campana', motif: 'campana', verse: 'Tú con la campana y yo con tu hermana.',
    gloss: 'You with the bell, and me with your sister.', reading: 'A bell is about to ring for you. Burton’s, maybe.' },
  { id: 'L46', n: 46, name: 'El Sol', motif: 'sol', verse: 'La cobija de los pobres.',
    gloss: 'The blanket of the poor.', reading: 'Warmth costs nothing today. Go stand in it.' },
  { id: 'L47', n: 47, name: 'La Corona', motif: 'corona', verse: 'El sombrero de los reyes.',
    gloss: 'The hat of kings.', reading: 'Walk like you’re wearing it. Nobody will argue.' },
  { id: 'L50', n: 50, name: 'El Pescado', motif: 'pescado', verse: 'El que por la boca muere, aunque mudo fuera.',
    gloss: 'The one who dies by its mouth, even if it were mute.', reading: 'Keep a secret this week. Just one. You’ll know which.' }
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
  { id: 'kitchen', name: 'The Kitchen Witch Oracle', about: 'Herbs and what they’re good for. The Kerrytown witch’s deck', cards: [
    kitchen('rosemary', 'Rosemary', 'sprig', 'For remembering. Call the person you keep meaning to call.'),
    kitchen('sage', 'Sage', 'sprig', 'Clear the air. Open a window, literally and otherwise.'),
    kitchen('cempasuchil', 'Cempasúchil', 'flower', 'Marigolds light the way home for those who came before. Honor one of them today.'),
    kitchen('cinnamon', 'Cinnamon', 'sprig', 'Warmth draws good things in. Be the warm one in the room.'),
    kitchen('chamomile', 'Chamomile', 'flower', 'Rest isn’t earned. Take it.'),
    kitchen('lavender', 'Lavender', 'flower', 'Calm is a skill. Breathe in for four, out for six.'),
    kitchen('basil', 'Basil', 'sprig', 'Abundance grows where it’s used. Cook for someone.'),
    kitchen('mint', 'Mint', 'sprig', 'Something fresh is spreading through your life. Let it.'),
    kitchen('garlic', 'Garlic', 'jar', 'Protect your peace. Not everyone gets a key.'),
    kitchen('bay', 'Bay Leaf', 'sprig', 'Write a wish on it. Burn it, or keep it in your wallet.'),
    kitchen('salt', 'Salt', 'jar', 'A line on the threshold: boundaries are a kind of care.'),
    kitchen('honey', 'Honey', 'jar', 'Sweeten your words today. You’ll get further.')
  ] },
  { id: 'cats', name: 'The Cat Oracle', about: 'Maui, Ada, Nova and what cats know. The Georgetown witch’s deck', cards: [
    cats('slowblink', 'The Slow Blink', 'cat', 'Trust offered slowly is trust that lasts. Blink back.'),
    cats('loaf', 'The Loaf', 'cat', 'Tuck your paws in. You don’t have to be doing anything right now.'),
    cats('sunbeam', 'The Sunbeam', 'sun', 'Move with the warmth. It moves; so can you.'),
    cats('zoomies', 'The 3 a.m. Zoomies', 'cat', 'Sudden energy is information. Run with it (quietly).'),
    cats('glass', 'The Knocked-Over Glass', 'cat', 'Test the boundary. Then find out what happens.'),
    cats('box', 'The Box', 'cat', 'Small and safe is allowed. Fit yourself somewhere cozy.'),
    cats('gift', 'The Gift at the Door', 'cat', 'Love comes in strange shapes. Say thank you anyway.'),
    cats('purr', 'The Purr', 'cat', 'Some healing happens just by staying close.'),
    cats('maui', 'Maui Waits', 'cat', 'Maui sits by the door for hours. What you’re waiting for is coming.'),
    cats('ada', 'Ada Counts', 'cat', 'Ada (named for Ada Lovelace) counts everything. Do the math before you leap.'),
    cats('nova', 'Nova at Midnight', 'cat', 'Nova sees in the dark. You can too. Trust your night vision.'),
    cats('toy', 'The Ignored Toy', 'cat', 'What you chased so hard might not be what you wanted. Let it lie.')
  ] },
  { id: 'moon', name: 'The Moon Oracle', about: 'Eight phases, eight kinds of advice', cards: PHASE_NAMES.map((name, i) => ({ id: `N-${i}`, name, motif: `phase${i}`, message: PHASE_WORDS[i] })) },
  { id: 'loteria', name: 'La Lotería de la abuela', about: 'Her grandmother’s cards, drawn on purpose this time', cards: LOTERIA }
];
for (const d of GUIDANCE_DECKS) for (const c of d.cards) c.deck ??= d.id;
const GUIDANCE_BY_ID = new Map(GUIDANCE_DECKS.flatMap((d) => d.cards.map((c) => [c.id, { ...c, deck: d.id, deckName: d.name }])));
const SPREAD_BY_ID = new Map(SPREADS.map((s) => [s.id, s]));

const TAROT_BY_ID = new Map([...TAROT, WOLVERINE].map((c) => [c.id, c]));
const ORACLE_BY_ID = new Map([...ORACLE, FAE].map((c) => [c.id, c]));
const LOTERIA_BY_ID = new Map(LOTERIA.map((c) => [c.id, c]));

export { TAROT, WOLVERINE, ORACLE, FAE, LOTERIA, CELTIC, MAJOR_STOPS, TAROT_BY_ID, ORACLE_BY_ID, LOTERIA_BY_ID, SPREADS, SPREAD_BY_ID, GUIDANCE_DECKS, GUIDANCE_BY_ID };
