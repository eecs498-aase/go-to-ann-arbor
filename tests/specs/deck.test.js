// The decks (tarot-deck.js): all 78 tarot cards, the oracle, the Lotería, and everything they point at exists
import { suite, test, assert, eq } from '/tests/harness.js';
import { TAROT, WOLVERINE, ORACLE, FAE, LOTERIA, CELTIC, MAJOR_STOPS, TAROT_BY_ID, ORACLE_BY_ID, LOTERIA_BY_ID, SPREADS, SPREAD_BY_ID, GUIDANCE_DECKS, GUIDANCE_BY_ID } from '/js/tarot-deck.js';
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
  test('the Tree Town Oracle: 13 cards with a message, a place and a closing line, plus The Fae', () => {
    eq(ORACLE.length, 13);
    for (const o of ORACLE) assert(o.message && o.closing && o.place && o.where && o.name, o.id);
    eq(new Set(ORACLE.map((o) => o.id)).size, 13);
    assert(FAE.secret && FAE.message, 'The Fae');
    eq(ORACLE_BY_ID.get('fae'), FAE);
  });
  test('La Lotería de la abuela: 16 numbered cards with a verse, its gloss and a reading', () => {
    eq(LOTERIA.length, 16);
    for (const l of LOTERIA) {
      assert(Number.isInteger(l.n) && l.n >= 1 && l.n <= 54, `${l.name} number`);
      assert(l.verse && l.gloss && l.reading, l.name);
      eq(l.id, `L${l.n}`);
    }
    eq(LOTERIA_BY_ID.get('L27').name, 'El Corazón');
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
  test('four guidance decks: the Kitchen Witch (12 herbs), the Cat Oracle (12), the Moon Oracle (8 phases), the Lotería (16)', () => {
    eq(GUIDANCE_DECKS.map((d) => [d.id, d.cards.length]), [['kitchen', 12], ['cats', 12], ['moon', 8], ['loteria', 16]]);
    const ids = GUIDANCE_DECKS.flatMap((d) => d.cards.map((c) => c.id));
    eq(new Set(ids).size, ids.length, 'unique ids');
    for (const id of ids) { const c = GUIDANCE_BY_ID.get(id); assert(c.name && (c.message || c.reading) && c.motif && c.deckName, id); }
  });
  test('the Cat Oracle knows Maui, Ada (after Ada Lovelace) and Nova; the Kitchen Witch keeps cempasúchil', () => {
    const cats = GUIDANCE_DECKS.find((d) => d.id === 'cats').cards.map((c) => c.message).join(' ');
    for (const w of ['Maui', 'Ada Lovelace', 'Nova']) assert(cats.includes(w), w);
    assert(GUIDANCE_DECKS.find((d) => d.id === 'kitchen').cards.some((c) => c.name === 'Cempasúchil'));
  });
});

