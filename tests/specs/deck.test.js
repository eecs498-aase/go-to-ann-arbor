// The decks (tarot-deck.js): all 78 tarot cards, the oracle, the Lotería, and everything they point at exists
import { suite, test, assert, eq } from '/tests/harness.js';
import { TAROT, WOLVERINE, ORACLE, FAE, LOTERIA, CELTIC, MAJOR_STOPS, TAROT_BY_ID, ORACLE_BY_ID, LOTERIA_BY_ID, SPREADS, SPREAD_BY_ID, GUIDANCE_DECKS, GUIDANCE_BY_ID, dayNumber } from '/js/tarot-deck.js';
import { TELEPORT_LOCATIONS } from '/js/city-config.js';

suite('Decks (tarot-deck.js)', () => {
  test('the tarot has all 78 cards, each id once', () => {
    eq(TAROT.length, 78);
    eq(new Set(TAROT.map((c) => c.id)).size, 78, 'unique ids');
  });
  test('22 Major Arcana, 0 The Fool to XXI The World, in order', () => {
    const majors = TAROT.filter((c) => c.major);
    eq(majors.length, 22);
    majors.forEach((c, i) => { eq(c.n, i); eq(c.id, `M${i}`); });
    eq(majors[0].name, 'The Fool'); eq(majors[13].name, 'Death'); eq(majors[16].name, 'The Tower'); eq(majors[21].name, 'The World');
  });
  test('four suits of 14, Ace to King', () => {
    for (const suit of ['Wands', 'Cups', 'Swords', 'Pentacles']) {
      const cards = TAROT.filter((c) => c.suit === suit);
      eq(cards.length, 14, suit);
      eq(cards[0].name, `Ace of ${suit}`); eq(cards[13].name, `King of ${suit}`);
    }
  });
  test('every card has an upright and a reversed meaning, and a picture', () => {
    for (const c of [...TAROT, WOLVERINE]) {
      assert(c.up && c.up.length > 5, `${c.name} upright`);
      assert(c.rev && c.rev.length > 5, `${c.name} reversed`);
      assert(c.motif, `${c.name} motif`);
    }
  });
  test('every Major with a place is a Teleport place, with a line for its stop', () => {
    const placed = TAROT.filter((c) => c.place);
    eq(placed.length, 14, 'the design names 14');
    for (const c of placed) {
      assert(TELEPORT_LOCATIONS[c.place], `${c.name} → ${c.place} is not in TELEPORT_LOCATIONS`);
      assert(MAJOR_STOPS[c.place], `${c.name} has no stop line`);
    }
  });
  test('the Tree Town Oracle: 38 cards, each with a message, a place and a closing line, plus The Fae', () => {
    eq(ORACLE.length, 38);
    for (const o of ORACLE) assert(o.message && o.closing && o.place && o.where && o.name, o.id);
    eq(new Set(ORACLE.map((o) => o.id)).size, ORACLE.length);
    assert(FAE.secret && FAE.message, 'The Fae');
    eq(ORACLE_BY_ID.get('fae'), FAE);
  });
  test('La Lotería de la abuela, SHPE edition: 36 numbered cards with a verse, its gloss and a reading', () => {
    eq(LOTERIA.length, 36);
    for (const l of LOTERIA) {
      assert(Number.isInteger(l.n) && l.n >= 1, `${l.name} number`);
      assert(l.verse && l.gloss && l.reading && l.motif, l.name);
      eq(l.id, `L${l.n}`);
    }
    eq(new Set(LOTERIA.map((l) => l.n)).size, 36, 'no number twice');
    eq(new Set(LOTERIA.map((l) => l.motif)).size, 36, 'a picture each');
    eq(LOTERIA_BY_ID.get('L27').name, 'El Corazón');
  });
  test('the Lotería is exactly these 36 cards, nothing else slipped back in; 26 and 38 went to La Borracha and La SHPEtina', () => {
    eq(LOTERIA.map((l) => l.name), ['El Diablito', 'La Sirena', 'La Escalera', 'La Botella', 'Le Valiente', 'La Muerte', 'La Bandera', 'La Luna',
      'El Borracho', 'La Borracha', 'El Corazón', 'La Sandía', 'La Araña', 'La Estrella', 'La SHPEtina', 'El Nopal', 'La Rosa', 'La Calavera',
      'La Campana', 'El Sol', 'La Corona', 'El Pescado', 'El Código', 'La Familia', 'El Puente', 'El Café', 'El Circuito', 'El Cohete',
      'La Calculadora', 'La Mentora', 'El Birrete', 'La Beca', 'El Robot', 'El Currículum', 'El Arcoíris', 'Les Enamorades']);
    eq(LOTERIA_BY_ID.get('L26').name, 'La Borracha');
    eq(LOTERIA_BY_ID.get('L38').name, 'La SHPEtina');
    eq(LOTERIA_BY_ID.get('L12').name, 'Le Valiente');
    const all = LOTERIA.map((l) => `${l.verse} ${l.gloss} ${l.reading}`).join(' ');
    for (const old of ['empacho', 'yo con tu hermana', 'ven que te quiero ahora', 'sombrero de los reyes', 'pobres', 'mudo', 'tilica']) assert(!all.includes(old), `the old verse “${old}” is written over`);
  });
  test('the Lotería keeps El Borracho, and he has La Borracha now', () => {
    eq(LOTERIA_BY_ID.get('L25').name, 'El Borracho');
    eq(LOTERIA_BY_ID.get('L26').name, 'La Borracha');
  });
  test('the Lotería’s SHPE cards: La SHPEtina, El Código, La Familia, El Puente, El Birrete and the rest', () => {
    const names = new Set(LOTERIA.map((l) => l.name));
    for (const n of ['La SHPEtina', 'El Código', 'La Familia', 'El Puente', 'El Café', 'El Circuito', 'El Cohete', 'La Calculadora', 'La Mentora', 'El Birrete', 'La Beca', 'El Robot', 'El Currículum']) assert(names.has(n), n);
    assert(LOTERIA_BY_ID.get('L56').verse.includes('SHPE'), 'La Familia: in SHPE we’re family');
    assert(LOTERIA_BY_ID.get('L63').verse.includes('Primera generación'));
  });
  test('the Lotería is for everybody: love is love', () => {
    eq(LOTERIA_BY_ID.get('L68').name, 'Les Enamorades');
    assert(LOTERIA_BY_ID.get('L68').verse.includes('el amor es amor'));
    eq(LOTERIA_BY_ID.get('L67').name, 'El Arcoíris');
    assert(LOTERIA_BY_ID.get('L47').verse.includes('todes'), 'a crown for everyone');
  });
  test('the Wolverine is XXII and in no deck', () => {
    eq(WOLVERINE.numeral, 'XXII');
    assert(!TAROT.includes(WOLVERINE));
    eq(TAROT_BY_ID.get('M22'), WOLVERINE);
  });
  test('the Celtic Cross has ten places', () => { eq(CELTIC.length, 10); eq(CELTIC[9], 'Outcome'); });
  test('five spreads, from one card to ten, each position named', () => {
    eq(SPREADS.map((sp) => [sp.id, sp.positions.length]), [['one', 1], ['three', 3], ['five', 5], ['horseshoe', 7], ['celtic', 10]]);
    for (const sp of SPREADS) { assert(sp.name && sp.about); eq(new Set(sp.positions).size, sp.positions.length, `${sp.id} positions`); }
    eq(SPREAD_BY_ID.get('celtic').positions, CELTIC);
  });
  test('five guidance decks: the Kitchen Witch (36), the Cat Oracle (36), the Moon Oracle (30), the Numerology Deck (36), the Lotería (36)', () => {
    eq(GUIDANCE_DECKS.map((d) => [d.id, d.cards.length]), [['kitchen', 36], ['cats', 36], ['moon', 30], ['numerology', 36], ['loteria', 36]]);
    const ids = GUIDANCE_DECKS.flatMap((d) => d.cards.map((c) => c.id));
    eq(new Set(ids).size, ids.length, 'unique ids');
    for (const id of ids) { const c = GUIDANCE_BY_ID.get(id); assert(c.name && (c.message || c.reading) && c.motif && c.deckName, id); }
  });
  test('the Cat Oracle knows Maui, Ada (after Ada Lovelace) and Nova; the Kitchen Witch keeps cempasúchil', () => {
    const cats = GUIDANCE_DECKS.find((d) => d.id === 'cats').cards.map((c) => c.message).join(' ');
    for (const w of ['Maui', 'Ada Lovelace', 'Nova']) assert(cats.includes(w), w);
    assert(GUIDANCE_DECKS.find((d) => d.id === 'kitchen').cards.some((c) => c.name === 'Cempasúchil'));
  });
  test('the Moon Oracle: the eight phases, the twelve full moons by name, and the rarer moons', () => {
    const names = GUIDANCE_DECKS.find((d) => d.id === 'moon').cards.map((c) => c.name);
    for (const n of ['New Moon', 'Full Moon', 'Wolf Moon', 'Snow Moon', 'Worm Moon', 'Pink Moon', 'Flower Moon', 'Strawberry Moon', 'Buck Moon',
      'Sturgeon Moon', 'Harvest Moon', 'Hunter’s Moon', 'Beaver Moon', 'Cold Moon', 'Blue Moon', 'Blood Moon', 'Supermoon']) assert(names.includes(n), n);
  });
  test('the Numerology Deck: 0 to 9, the master numbers, repeating numbers and Ann Arbor’s own', () => {
    const ids = new Set(GUIDANCE_DECKS.find((d) => d.id === 'numerology').cards.map((c) => c.id.slice(2)));
    for (const n of ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '11', '22', '33', '111', '444', '1111', '734', '1817', '1824', '1898', '48104', '107601'])
      assert(ids.has(n), n);
    assert(GUIDANCE_BY_ID.get('U-107601').message.includes('107,601'), 'the Big House');
  });
  test('today’s number: the date’s digits added down to one, the master numbers kept', () => {
    eq(dayNumber(new Date(2026, 11, 17)), 3, '12/17/2026: 1+2+1+7+2+0+2+6 = 21, 2+1 = 3');
    eq(dayNumber(new Date(2007, 0, 1)), 11, '1/1/2007 adds to 11, a master number');
    eq(dayNumber(new Date(2026, 0, 1)), 3, '1/1/2026: 1+1+2+0+2+6 = 12, 1+2 = 3');
    for (let d = 0; d < 400; d++) { const n = dayNumber(new Date(2026, 0, 1 + d)); assert((n >= 1 && n <= 9) || [11, 22, 33].includes(n), String(n)); assert(GUIDANCE_BY_ID.get(`U-${n}`), `a card for ${n}`); }
  });
});

