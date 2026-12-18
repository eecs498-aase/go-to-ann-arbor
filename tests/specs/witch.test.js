// The Witch of the Diag (witch.js): the reading, the errand, the grimoire, past readings and every easter egg
import * as THREE from 'three/webgpu';
import { suite, test, cleanup, assert, eq, near, wait, waitFor, stubRandom, key } from '/tests/harness.js';
import { makeWitch, fakeAudio, WITCH_TABLE } from '/tests/specs/helpers.js';
import { WITCH_SITES, WITCH_POCKET, witchPlaceAt, WITCH_EXTRA_PLACES } from '/js/witch.js';
import { LANDMARKS } from '/js/city-config.js';
import { GOLF_COURSES } from '/js/golf-courses.js';
import { TAROT, ORACLE, LOTERIA, SPREADS, GUIDANCE_DECKS, GUIDANCE_BY_ID, dayNumber } from '/js/tarot-deck.js';
import { TELEPORT_LOCATIONS } from '/js/city-config.js';
import { setBellTower } from '/js/burton-bells.js';

const DIAG_M = { x: 839.5, z: 300.5 };
const THE_ROCK = { x: 1638, z: 783 };
const THREE_MINORS = [['Cups-2', 0], ['Wands-5', 1], ['Swords-9', 0]];
const spreadCards = (w) => [...w.panel.querySelectorAll('.witch-spread .tcard')];

suite('Witch: her table', () => {
  test('stands on the Diag by the block M, drawn there though the game stops updating positions (the invisible-witch bug)', () => {
    const scene = new THREE.Scene();
    scene.matrixWorldAutoUpdate = false; // as main.js sets it once the city is built
    const { w } = makeWitch({ scene });
    assert(w.placed, 'placed on the ground');
    const p = new THREE.Vector3().setFromMatrixPosition(w.tables[0].group.matrixWorld);
    near(p.x, WITCH_TABLE.x, 0.01, 'drawn at the table, not the origin (x)');
    near(p.z, WITCH_TABLE.z, 0.01, 'z');
    assert(Math.hypot(WITCH_TABLE.x - DIAG_M.x, WITCH_TABLE.z - DIAG_M.z) < 12, 'a few steps from the M');
  });
  test('her candles and head move each frame (their positions updated too)', () => {
    const scene = new THREE.Scene(); scene.matrixWorldAutoUpdate = false;
    const { w } = makeWitch({ scene });
    const flame = w.tables[0].flames[0].flame;
    const before = flame.matrixWorld.elements.slice();
    w.update(0.37);
    assert(flame.matrixWorld.elements.some((v, i) => Math.abs(v - before[i]) > 1e-6), 'the flame flickered in its drawn matrix');
  });
  test('is hidden from far away and shown up close', () => {
    const { w, at } = makeWitch();
    at(WITCH_TABLE.x + 900, WITCH_TABLE.z); assert(!w.tables[0].group.visible, 'hidden 900 m off');
    at(WITCH_TABLE.x + 50, WITCH_TABLE.z); assert(w.tables[0].group.visible, 'shown 50 m off');
  });
  test('the F hint says what F does: only on foot, only within reach', () => {
    const { w, cm, at } = makeWitch();
    eq(w.words(), 'Have your cards read');
    at(WITCH_TABLE.x + 6, WITCH_TABLE.z); eq(w.words(), '', 'out of reach');
    at(WITCH_TABLE.x, WITCH_TABLE.z + 2); cm.activeMode = 'car'; eq(w.words(), '', 'in a car');
    cm.activeMode = 'person'; eq(w.pressF(), true, 'F near her is hers'); assert(w.choosing, 'she asks what kind of reading');
    eq(w.words(), 'Shuffle the cards');
  });
});

suite('Witch: a reading', () => {
  test('F, then F again: she shuffles (a line of her talk), then lays Past, Present, Future and an oracle card', async () => {
    const { w, notices } = makeWitch();
    eq(w.pressF(), true);
    assert(w.choosing && !w.dealing, 'first, the choice');
    key('KeyF');
    assert(notices.length === 1 && notices[0].startsWith('“'), 'she talks as she shuffles');
    assert(!w.panelOpen, 'not dealt yet');
    await waitFor(() => w.panelOpen, 2500, 'the cards to be laid');
    eq(spreadCards(w).length, 3);
    eq([...w.panel.querySelectorAll('.witch-spread figcaption b')].map((b) => b.textContent), ['Past', 'Present', 'Future']);
    assert(w.panel.querySelector('.witch-oracle h3').textContent.length > 0, 'an oracle card');
    eq(w.reading.cards.length, 3);
    eq(w.state.readings, 1);
  });
  test('the cards turn face up (the panel is marked dealt)', async () => {
    const { w } = makeWitch();
    w.deal({ cards: THREE_MINORS, oracle: 'rock', loteria: null });
    await waitFor(() => w.panel.classList.contains('dealt'), 1000, 'the flip');
  });
  test('about one card in three comes reversed, shown upside down with its reversed meaning', () => {
    stubRandom(0.2); // under 1/3: reversed
    const { w } = makeWitch();
    w.deal();
    assert(w.reading.cards.every((c) => c.rev), 'all reversed at 0.2');
    assert(spreadCards(w).every((f) => f.classList.contains('rev')), 'drawn reversed');
    const c0 = TAROT.find((t) => t.id === w.reading.cards[0].id);
    eq(w.panel.querySelector('.tcard-meaning').textContent, c0.rev);
  });
  test('upright cards read their upright meaning', () => {
    stubRandom(0.9);
    const { w } = makeWitch();
    w.deal();
    assert(w.reading.cards.every((c) => !c.rev));
    const c0 = TAROT.find((t) => t.id === w.reading.cards[0].id);
    eq(w.panel.querySelector('.tcard-meaning').textContent, c0.up);
  });
  test('no card twice in one spread', () => {
    const { w } = makeWitch();
    for (let i = 0; i < 20; i++) { w.deal(); eq(new Set(w.reading.cards.map((c) => c.id)).size, 3); }
  });
  test('the oracle prefers a card not yet in the grimoire', () => {
    stubRandom(0.5);
    const { w } = makeWitch();
    w.state.oracle = ORACLE.slice(0, -1).map((o) => o.id);
    w.deal();
    eq(w.reading.oracle, ORACLE.at(-1).id);
  });
  test('closing and coming back shows the same reading again; walking off puts it away', () => {
    const { w, at, home } = makeWitch();
    w.deal({ cards: THREE_MINORS, oracle: 'rock', loteria: null });
    w.closePanel();
    eq(w.words(), 'Look at your reading');
    w.pressF();
    assert(w.panelOpen); eq(w.reading.cards.map((c) => c.id), THREE_MINORS.map(([id]) => id));
    at(WITCH_TABLE.x + 10, WITCH_TABLE.z); assert(!w.panelOpen, 'closed 10 m off');
    at(WITCH_TABLE.x + 40, WITCH_TABLE.z); eq(w.reading, null, 'put away 40 m off');
    home(); eq(w.words(), 'Have your cards read');
  });
});

suite('Witch: peeks', () => {
  test('T turns the top of what is left of the deck, B the bottom; each once', () => {
    const { w } = makeWitch();
    w.deal({ cards: THREE_MINORS, oracle: 'rock', loteria: null });
    const top = w.reading.deck[0].id, bottom = w.reading.deck[w.reading.deck.length - 1].id;
    assert(!w.reading.deck.some((c) => THREE_MINORS.some(([id]) => id === c.id)), 'the spread is out of the deck');
    eq(key('KeyT').defaultPrevented, true, 'T is hers while the panel is up');
    eq(w.reading.peeks.top.id, top);
    key('KeyB');
    eq(w.reading.peeks.bottom.id, bottom);
    eq(w.panel.querySelectorAll('.witch-peeks .tcard').length, 2);
    key('KeyT');
    eq(w.state.quest.peeks, [top, bottom], 'peeked once each');
    assert(w.panel.querySelector('[data-act="top"]').disabled && w.panel.querySelector('[data-act="bottom"]').disabled, 'buttons spent');
  });
});

suite('Witch: the errand', () => {
  test('the quest line names the place and counts down the distance', () => {
    const { w, at } = makeWitch();
    w.deal({ cards: THREE_MINORS, oracle: 'rock', loteria: null });
    w.drawQuest(true);
    assert(!w.questEl.hidden);
    assert(/^🜁 The Rock · \d+ m$/.test(w.questEl.textContent), w.questEl.textContent);
    at(THE_ROCK.x - 3000, THE_ROCK.z);
    assert(/^🜁 The Rock · \d+\.\d km$/.test(w.questEl.textContent), w.questEl.textContent);
    const far = w.questEl.textContent;
    at(THE_ROCK.x - 1500, THE_ROCK.z);
    assert(w.questEl.textContent !== far, 'counts down as you go');
  });
  test('getting there: her closing line, and the spread and the peeks join the grimoire', () => {
    const { w, at, last } = makeWitch();
    w.deal({ cards: THREE_MINORS, oracle: 'rock', loteria: null });
    w.peek('top');
    const peeked = w.reading.peeks.top.id;
    assert(w.state.tarot.length === 0, 'not before the reading comes true');
    at(THE_ROCK.x + 5, THE_ROCK.z);
    assert(last().includes(ORACLE.find((o) => o.id === 'rock').closing), last());
    eq(new Set(w.state.tarot), new Set([...THREE_MINORS.map(([id]) => id), peeked]));
    eq(w.state.oracle, ['rock']);
    assert(w.state.quest.done && w.questEl.hidden, 'errand done, line gone');
  });
  test('by any way of getting around: arriving in a car counts too', () => {
    const { w, cm, person } = makeWitch();
    w.deal({ cards: THREE_MINORS, oracle: 'rock', loteria: null });
    const car = { position: new THREE.Vector3(THE_ROCK.x, 0, THE_ROCK.z) };
    cm.activeMode = 'car'; cm.getActiveEntity = () => car;
    w.update(0.3);
    assert(w.state.quest.done, 'arrived by car');
    cm.getActiveEntity = () => person;
  });
  test('a Future Major with a place is a second stop, with its own line', () => {
    const { w, at, last } = makeWitch();
    w.deal({ cards: [['Cups-2', 0], ['Wands-5', 0], ['M16', 0]], oracle: 'rock', loteria: null });
    eq(w.state.quest.bonus, { card: 'M16', place: 'burton' });
    at(THE_ROCK.x, THE_ROCK.z);
    eq(w.state.quest.stage, 'bonus');
    assert(w.questEl.textContent.startsWith('✶') && w.questEl.textContent.includes('The Tower'), w.questEl.textContent);
    const b = TELEPORT_LOCATIONS.burton;
    at(b.x, b.z);
    assert(w.state.quest.done, 'bonus stop done');
    assert(last().includes('The Tower still stands'), last());
    assert(w.state.history[0].bonus, 'the bonus is in the history');
  });
});

suite('Witch: easter eggs', () => {
  test('step on the M: she calls out the blue book, and every card comes reversed', () => {
    stubRandom(0.9);
    const { w, at, home, last } = makeWitch();
    at(DIAG_M.x, DIAG_M.z);
    assert(last().includes('blue book'), last());
    home();
    w.deal();
    assert(w.reading.cards.every((c) => c.rev), 'all reversed');
    assert(w.reading.said.includes('M on your shoes'));
  });
  test('full moon: a ten-card Celtic Cross', () => {
    const { w } = makeWitch();
    w.eggs = new Set(['full']); w.checkMoon();
    w.deal();
    eq(w.reading.cards.length, 10);
    assert(w.panel.querySelector('.witch-spread').classList.contains('celtic'));
    eq(w.panel.querySelectorAll('.witch-spread figcaption b')[9].textContent, 'Outcome');
  });
  test('new moon: her table is empty with a note, gone gathering', () => {
    const { w, last } = makeWitch();
    w.eggs = new Set(['new']); w.checkMoon();
    assert(w.newMoon && w.tables.every((t) => !t.her.visible && t.note.visible), 'both tables empty');
    eq(w.words(), 'Read the note');
    w.pressF();
    assert(last().includes('Gone gathering'));
    assert(!w.dealing && !w.panelOpen, 'no reading');
  });
  test('The Tower: Burton Tower tolls thirteen', () => {
    setBellTower({ x: 820, y: 60, z: 20 });
    const audio = fakeAudio();
    const { w } = makeWitch({ audio });
    w.deal({ cards: [['M16', 0], ['Cups-2', 0], ['Wands-5', 0]], oracle: 'rock', loteria: null });
    const bells = audio.emits.find((e) => e.kind === 'bells');
    assert(bells, 'the bells rang');
    eq(bells.o.strikes, 13);
  });
  test('three wanted stars: she will not read', () => {
    let stars = 3;
    const { w, last } = makeWitch({ wantedStars: () => stars });
    w.pressF();
    assert(last().includes('sirens') && !w.dealing);
    stars = 2; w.pressF(); assert(w.choosing, 'reads again at two');
  });
  test('the 79th card: with every Major collected she draws XXII The Wolverine, once', () => {
    const { w } = makeWitch();
    w.state.tarot = TAROT.filter((c) => c.major).map((c) => c.id);
    w.deal();
    eq(w.reading.cards[2].id, 'M22');
    assert(w.state.wolverine && w.state.tarot.includes('M22'));
    w.deal();
    assert(w.reading.cards[2].id !== 'M22', 'only once');
  });
  test('the Fae: on the Fairy Door errand a tiny door is on Main St, with a secret card', () => {
    const { w, at, last } = makeWitch();
    w.deal({ cards: THREE_MINORS, oracle: 'fairy', loteria: null });
    w.update(0.3);
    assert(w.fairy.visible, 'the door is out');
    // walking up to it takes you through Main St, the errand's place, first
    at(-22, 118); at(-33.8, 118);
    assert(w.state.oracle.includes('fae'), 'The Fae found');
    assert(last().includes('The Fae'), last());
    assert(!w.fairy.visible, 'the door is gone once found');
  });
  test('no tiny door on any other errand', () => {
    const { w } = makeWitch();
    w.deal({ cards: THREE_MINORS, oracle: 'rock', loteria: null });
    w.update(0.3);
    assert(!w.fairy.visible);
  });
  test('Death at midnight reads true, and the candles gutter', () => {
    const { w } = makeWitch();
    w.eggs = new Set(['midnight']);
    w.deal({ cards: [['M13', 0], ['Cups-2', 0], ['Wands-5', 0]], oracle: 'rock', loteria: null });
    eq(w.panel.querySelector('.tcard-meaning').textContent, 'Not an ending — a change.');
    assert(w.gutter > 0, 'guttering');
    w.update(0.1);
    assert(w.tables[0].flames[0].flame.scale.y < 0.7, 'the flames low');
  });
  test('¡Lotería!: one of the abuela’s cards slips out, with its verse, and goes in the grimoire', () => {
    const { w } = makeWitch();
    w.deal({ cards: THREE_MINORS, oracle: 'rock', loteria: 'L27' });
    const row = w.panel.querySelector('.witch-loteria');
    assert(row, 'the Lotería row');
    assert(row.textContent.includes('El Corazón') && row.textContent.includes('No me extrañes, corazón'));
    eq(w.state.loteria, ['L27']);
    assert(w.reading.said.includes('¡Lotería!'));
  });
  test('Lotería odds: one in ten, one in three on Día de Muertos, with marigolds and papel picado on the table', () => {
    stubRandom(0.2);
    const { w } = makeWitch();
    w.eggs = new Set(); w.checkMoon(); w.deal();
    eq(w.reading.loteria, null, 'no Lotería at 0.2 on an ordinary day');
    w.eggs = new Set(['muertos']); w.checkMoon(); w.deal();
    assert(w.reading.loteria, 'a Lotería card at 0.2 on Día de Muertos');
    assert(w.tables.every((t) => t.muertos.visible), 'both tables dressed for Día de Muertos');
  });
});

suite('Witch: keys, music, grimoire and past readings', () => {
  test('G opens the grimoire, P switches to past readings, Escape closes; F closes her panel', () => {
    const { w } = makeWitch();
    w.deal({ cards: THREE_MINORS, oracle: 'rock', loteria: null });
    key('KeyG'); assert(w.grimoireOpen && !w.grimoire.hidden); eq(w.grimoireTab, 'cards');
    key('KeyP'); eq(w.grimoireTab, 'past');
    key('Escape'); assert(!w.grimoireOpen);
    key('KeyP'); assert(w.grimoireOpen); eq(w.grimoireTab, 'past', 'P from the panel opens past readings');
    key('KeyG'); assert(!w.grimoireOpen);
    key('KeyF'); assert(!w.panelOpen, 'F closed the panel');
  });
  test('on foot, G opens the grimoire anywhere once it has cards; in a car G is left to the tow', () => {
    const { w, cm, at } = makeWitch();
    at(WITCH_TABLE.x + 500, WITCH_TABLE.z);
    eq(key('KeyG').defaultPrevented, false, 'empty grimoire, far off: not hers');
    w.state.tarot = ['M0'];
    key('KeyG'); assert(w.grimoireOpen); w.closeGrimoire();
    cm.activeMode = 'car';
    eq(key('KeyG').defaultPrevented, false, 'in a car');
  });
  test('her music suggestion: shown under the reading, Y takes it', () => {
    let taken = 0;
    const vibe = { suggest: (card) => ({ id: 'rnb', name: 'R&B', why: `${card.suit}: something` }), takeSuggestion: () => { taken++; } };
    const { w } = makeWitch({ vibe: () => vibe });
    w.deal({ cards: [['Wands-5', 0], ['Swords-9', 0], ['Cups-2', 0]], oracle: 'rock', loteria: null });
    assert(w.panel.querySelector('.witch-vibe').textContent.includes('Cups: something → R&B'));
    key('KeyY');
    eq(taken, 1);
    assert(w.panel.querySelector('.witch-vibe button').disabled);
  });
  test('the grimoire counts what came true: cards face up, the rest face down', () => {
    const { w, at } = makeWitch();
    w.deal({ cards: THREE_MINORS, oracle: 'rock', loteria: 'L2' });
    at(THE_ROCK.x, THE_ROCK.z);
    w.openGrimoire('cards');
    eq(w.grimoire.querySelector('.witch-count').textContent, `3 / 78 · 1 / ${ORACLE.length} oracle · 1 / 36 lotería`);
    eq(w.grimoire.querySelectorAll('.witch-grid .tcard.known').length, 3 + 1 + 1);
    eq(w.grimoire.querySelectorAll(".witch-grid .tcard.unknown").length, 75 + (ORACLE.length - 1) + (LOTERIA.length - 1));
  });
  test('past readings: each kept with its cards, peeks, Lotería and what came of it', () => {
    const { w, at, home } = makeWitch();
    w.deal({ cards: THREE_MINORS, oracle: 'rock', loteria: null });
    w.peek('bottom');
    at(THE_ROCK.x, THE_ROCK.z); // came true
    home(); w.deal({ cards: [['M1', 1], ['M2', 0], ['M3', 0]], oracle: 'alley', loteria: 'L46' });
    w.deal({ cards: [['M4', 0], ['M5', 0], ['M7', 0]], oracle: 'bells', loteria: null }); // sets the last aside
    eq(w.state.history.map((e) => e.outcome), ['open', 'aside', 'true']);
    eq(w.state.history[2].peeks.length, 1);
    eq(w.state.history[1].cards[0], ['M1', 1], 'reversal kept');
    w.openGrimoire('past');
    const items = [...w.grimoire.querySelectorAll('.witch-past')];
    eq(items.length, 3);
    eq(items.map((li) => li.querySelector('.witch-past-status').className.split(' ')[1]), ['open', 'aside', 'true']);
    assert(items[1].textContent.includes('¡Lotería! 46'));
    assert(items[1].querySelector('.tcard').classList.contains('rev'), 'reversed card upside down');
    assert(items[2].textContent.includes('Peeked:'));
    assert(w.grimoire.querySelector('[data-tab="past"]').textContent.includes('(3)'));
  });
  test('past readings keep the last 60', () => {
    const { w } = makeWitch();
    for (let i = 0; i < 63; i++) w.deal({ cards: THREE_MINORS, oracle: 'rock', loteria: null });
    eq(w.state.history.length, 60);
  });
});

suite('Witch: saved between plays', () => {
  test('the grimoire, the errand and past readings survive a reload', () => {
    const a = makeWitch();
    a.w.deal({ cards: THREE_MINORS, oracle: 'rock', loteria: 'L8' });
    a.at(THE_ROCK.x, THE_ROCK.z);
    a.home();
    a.w.deal({ cards: [['M0', 0], ['M1', 0], ['Cups-9', 0]], oracle: 'alley', loteria: null });
    const saved = JSON.parse(localStorage.getItem('lamp.save.witch'));
    assert(saved && saved.history.length === 2, 'saved');
    const b = makeWitch();
    eq(b.w.state.tarot.length, 3); eq(b.w.state.loteria, ['L8']);
    eq(b.w.state.quest.oracle, 'alley');
    eq(b.w.state.history.length, 2);
    b.w.drawQuest(true);
    assert(b.w.questEl.textContent.includes('Graffiti Alley'), 'the errand line back');
  });
  test('dispose takes her panel, grimoire, line and keys away', () => {
    const { w } = makeWitch();
    w.dispose();
    eq(document.querySelectorAll('.witch-panel, .witch-grimoire, .witch-quest').length, 0);
    w.state.tarot = ['M0'];
    eq(key('KeyG').defaultPrevented, false, 'her keys are gone');
    makeWitch(); // (the cleanup disposes the first again: harmless)
  });
});

suite('Witch of Kerrytown: her sister at the Farmers Market', () => {
  const KT = WITCH_SITES.find((s) => s.id === 'kerrytown');
  const atKerrytown = (h) => h.at(KT.table.x + 1.5, KT.table.z);
  test('there are three witches, the Diag’s, Kerrytown’s and Georgetown’s, each a long way from the others', () => {
    eq(WITCH_SITES.map((s) => s.id), ['diag', 'kerrytown', 'georgetown']);
    for (const a of WITCH_SITES) for (const b of WITCH_SITES) if (a !== b) assert(Math.hypot(a.table.x - b.table.x, a.table.z - b.table.z) > 500, `${a.id}–${b.id}`);
    assert(Math.hypot(KT.table.x - WITCH_TABLE.x, KT.table.z - WITCH_TABLE.z) > 500);
  });
  test('her table stands at Kerrytown, drawn there, in green velvet with an orange cat', () => {
    const scene = new THREE.Scene(); scene.matrixWorldAutoUpdate = false;
    const { w } = makeWitch({ scene });
    const t = w.tables[1];
    const p = new THREE.Vector3().setFromMatrixPosition(t.group.matrixWorld);
    near(p.x, KT.table.x, 0.01); near(p.z, KT.table.z, 0.01);
    assert(scene.children.includes(t.group), 'in the scene');
    eq(KT.cloth, 0x123d2a);
    eq(t.cats.length, 1);
    eq(t.cats[0].children[0].material.color.getHex(), 0xc8742a, 'an orange cat');
  });
  test('only the table near you is drawn', () => {
    const h = makeWitch();
    atKerrytown(h);
    assert(h.w.tables[1].group.visible && !h.w.tables[0].group.visible);
  });
  test('F at her table: her own lines, her name on the reading', async () => {
    const h = makeWitch();
    atKerrytown(h);
    eq(h.w.words(), 'Have your cards read');
    h.w.pressF(); key('KeyF');
    assert(KT.shuffles.some((l) => h.notices[0].includes(l)), `her line: ${h.notices[0]}`);
    await waitFor(() => h.w.panelOpen, 2500, 'her reading');
    eq(h.w.panel.querySelector('h2').textContent, 'The Witch of Kerrytown');
    eq(h.w.reading.table, h.w.tables[1]);
    assert(h.w.tables[1].spread.every((m) => m.visible) && !h.w.tables[0].spread[0].visible, 'the cards on her table only');
  });
  test('she never sends you to Kerrytown Market or the Farmers Market, where you already are', () => {
    stubRandom(0.5);
    const h = makeWitch();
    atKerrytown(h);
    h.w.state.oracle = ORACLE.filter((o) => o.id !== 'kerrytown' && o.id !== 'market').map((o) => o.id); // only those left unseen
    for (let i = 0; i < 30; i++) { h.w.deal(); assert(!['kerrytown', 'market'].includes(h.w.reading.oracle), `sent to ${h.w.reading.oracle}`); }
  });
  test('one grimoire: a reading from her comes true into the same book, and Past readings says who read it', () => {
    const h = makeWitch();
    h.w.deal({ cards: THREE_MINORS, oracle: 'rock', loteria: null }); // the Diag's
    h.at(THE_ROCK.x, THE_ROCK.z);
    atKerrytown(h);
    h.w.deal({ cards: [['M0', 0], ['M1', 0], ['Cups-9', 0]], oracle: 'alley', loteria: null });
    h.at(487, 12); // Graffiti Alley
    eq(h.w.state.tarot.length, 6);
    eq(h.w.state.history.map((e) => e.site), ['kerrytown', 'diag']);
    h.w.openGrimoire('past');
    const kinds = [...h.w.grimoire.querySelectorAll('.witch-past-kind')].map((k) => k.textContent);
    assert(kinds[0].includes('at Kerrytown') && kinds[1].includes('on the Diag'), kinds.join(' | '));
  });
  test('a reading at one table puts away the cards on the other', () => {
    const h = makeWitch();
    h.w.deal({ cards: THREE_MINORS, oracle: 'rock', loteria: null });
    atKerrytown(h);
    h.w.pressF(); // a new reading here, not the Diag's again
    assert(h.w.choosing === h.w.tables[1], 'she asks');
    h.w.deal({ table: h.w.tables[1], cards: [['M0', 0], ['M1', 0], ['M2', 0]], oracle: 'rock', loteria: null });
    assert(!h.w.tables[0].spread[0].visible, 'the Diag’s cards put away');
  });
  test('walking off from her table closes her reading', () => {
    const h = makeWitch();
    atKerrytown(h);
    h.w.deal({ table: h.w.tables[1], cards: THREE_MINORS, oracle: 'rock', loteria: null });
    assert(h.w.panelOpen);
    h.at(KT.table.x + 12, KT.table.z);
    assert(!h.w.panelOpen);
  });
  test('the block M is the Diag witch’s egg: nothing from Kerrytown', () => {
    const h = makeWitch();
    atKerrytown(h);
    h.at(DIAG_M.x, DIAG_M.z);
    assert(h.last().includes('blue book'), 'the Diag witch saw it');
  });
  test('her Lotería line is her own', () => {
    const h = makeWitch();
    h.w.deal({ table: h.w.tables[1], cards: THREE_MINORS, oracle: 'rock', loteria: 'L23' });
    assert(h.w.reading.said.includes('Our abuela’s deck'), h.w.reading.said);
  });
  test('Teleport → each witch stands you in front of her table, facing her', () => {
    for (const s of WITCH_SITES) {
      const tp = TELEPORT_LOCATIONS[`witch-${s.id}`];
      assert(tp && tp.foot, s.id);
      near(Math.hypot(tp.x - s.table.x, tp.z - s.table.z), 2.6, 0.01, `${s.id}: in front`);
      near(Math.atan2(s.table.x - tp.x, s.table.z - tp.z), tp.heading, 1e-6, `${s.id}: facing her`);
      assert(Math.hypot(tp.x - s.table.x, tp.z - s.table.z) < 4, 'within reach on arrival: F works at once');
    }
  });
});

suite('Witch of Georgetown: the country club, and Maui, Ada and Nova', () => {
  const GT = WITCH_SITES.find((s) => s.id === 'georgetown');
  const atGeorgetown = (h) => h.at(GT.table.x + 1.5, GT.table.z);
  test('her table is by the Georgetown Country Club’s first tee, clear of it', () => {
    const tee = GOLF_COURSES.find((c) => c.name === 'Georgetown Country Club').holes.find((h) => h.ref === '1').line;
    const d = Math.hypot(GT.table.x - tee[0], GT.table.z - tee[1]);
    assert(d > 4 && d < 15, `${d.toFixed(1)} m from the tee`);
    eq(GT.name, 'The Witch of Georgetown');
  });
  test('three cats: Maui (a boy) and Ada (a girl, after Ada Lovelace), Siamese; Nova, a black cat, a girl', () => {
    const cats = GT.cats.map((c) => [c.name, c.sex, c.breed]);
    eq(cats, [['Maui', 'boy', 'Siamese'], ['Ada', 'girl', 'Siamese'], ['Nova', 'girl', 'black cat']]);
    eq(GT.cats[1].after, 'Ada Lovelace');
  });
  test('all three are at her table: the Siamese dark at the points with blue eyes, Nova black on the table top', () => {
    const { w } = makeWitch();
    const t = w.tables[2];
    eq(t.cats.map((c) => c.name), ['Maui', 'Ada', 'Nova']);
    const [maui, ada, nova] = t.cats;
    for (const c of [maui, ada]) {
      eq(c.children.length, 10, `${c.name}: body, head, mask, two paws, two ears, two eyes, tail`);
      const eye = c.children.find((m) => m.material?.isMeshBasicNodeMaterial);
      assert(eye.material.color.b > eye.material.color.r, `${c.name}'s eyes are blue`);
    }
    eq(nova.children.length, 7, 'Nova: plain black, no points');
    eq(nova.userData.cat.fur, 0x0b0a0e);
    assert(nova.position.y > 0.7, 'Nova sits on the table');
    eq(t.tails.length, 3);
  });
  test('the Diag witch keeps her black cat and the Diag’s five on the grass; Kerrytown keeps one', () => {
    const { w } = makeWitch();
    eq(w.tables[0].cats.length, 6); eq(w.tables[1].cats.length, 1);
  });
  test('walking up, she introduces them by name, once a visit', () => {
    const h = makeWitch();
    h.at(GT.table.x + 20, GT.table.z);
    h.at(GT.table.x + 5, GT.table.z);
    const intro = h.notices.filter((n) => n.includes('Maui'));
    eq(intro.length, 1);
    for (const word of ['Maui', 'Ada', 'Ada Lovelace', 'Nova', 'Siamese', 'black cat']) assert(intro[0].includes(word), word);
    h.at(GT.table.x + 3, GT.table.z);
    eq(h.notices.filter((n) => n.includes('Maui')).length, 1, 'not again while you stay');
    h.at(GT.table.x + 100, GT.table.z); h.at(GT.table.x + 5, GT.table.z);
    eq(h.notices.filter((n) => n.includes('Maui')).length, 2, 'again on the next visit');
  });
  test('the cats hide with her at new moon', () => {
    const { w } = makeWitch();
    w.eggs = new Set(['new']); w.checkMoon();
    assert(w.tables[2].cats.every((c) => !c.visible));
  });
  test('F at her table: her reading, her name, her cats in her lines', async () => {
    const h = makeWitch();
    atGeorgetown(h);
    eq(h.w.words(), 'Have your cards read');
    h.w.pressF(); key('KeyF');
    assert(GT.shuffles.some((l) => h.notices.at(-1).includes(l)), h.notices.at(-1));
    await waitFor(() => h.w.panelOpen, 2500, 'her reading');
    eq(h.w.panel.querySelector('h2').textContent, 'The Witch of Georgetown');
    assert(GT.shuffles.some((l) => l.includes('Ada Lovelace')) && GT.shuffles.some((l) => l.includes('Nova')) && GT.shuffles.some((l) => l.includes('Maui')));
  });
  test('Teleport → The Witch of Georgetown', () => {
    const tp = TELEPORT_LOCATIONS['witch-georgetown'];
    assert(tp && tp.foot);
    near(Math.hypot(tp.x - GT.table.x, tp.z - GT.table.z), 2.6, 0.01);
  });
});

suite('Pull cards anywhere: your pocket deck (K)', () => {
  const FAR = { x: 3000, z: 2000 }; // nowhere near a witch
  test('K, far from every witch, pulls a reading from your pocket deck', async () => {
    const h = makeWitch();
    h.at(FAR.x, FAR.z);
    eq(key('KeyK').defaultPrevented, true);
    assert(h.w.choosing?.pocket, 'your deck: choose first');
    key('KeyK');
    assert(WITCH_POCKET.shuffles.some((l) => h.notices.at(-1).includes(l)), h.notices.at(-1));
    await waitFor(() => h.w.panelOpen, 2500, 'the pocket reading');
    eq(h.w.panel.querySelector('h2').textContent, 'Your pocket deck');
    eq(h.w.reading.cards.length, 3);
    assert(h.w.reading.table.pocket);
    assert(h.w.tables.every((t) => !t.spread[0].visible), 'no witch’s table shows the cards');
  });
  test('the top bar’s cards button does the same', async () => {
    const h = makeWitch();
    h.at(FAR.x, FAR.z);
    const b = document.getElementById('btn-pocket');
    assert(b, 'the button is in the top bar');
    b.click();
    assert(h.w.choosing?.pocket);
    h.w.panel.querySelector('[data-act="shuffle"]').click();
    await waitFor(() => h.w.panelOpen, 2500, 'the pocket reading');
  });
  test('it works at the wheel too, and stays open as you drive', () => {
    const h = makeWitch({ mode: 'car' });
    h.at(FAR.x, FAR.z);
    h.w.deal({ table: h.w.pocket, cards: THREE_MINORS, oracle: 'rock', loteria: null });
    assert(h.w.panelOpen);
    h.at(FAR.x + 300, FAR.z);
    assert(h.w.panelOpen, 'not closed by moving: there’s no table to leave');
    key('KeyK');
    assert(!h.w.panelOpen, 'K again puts it away');
  });
  test('its errand comes true like any other, and Past readings say “from your pocket”', () => {
    const h = makeWitch();
    h.at(FAR.x, FAR.z);
    h.w.deal({ table: h.w.pocket, cards: THREE_MINORS, oracle: 'rock', loteria: null });
    h.at(THE_ROCK.x, THE_ROCK.z);
    assert(h.w.state.quest.done);
    eq(h.w.state.tarot.length, 3);
    eq(h.w.state.history[0].site, 'pocket');
    h.w.openGrimoire('past');
    assert(h.w.grimoire.querySelector('.witch-past-kind').textContent.includes('from your pocket'));
  });
  test('by a witch’s table, K is her reading, not your pocket’s', async () => {
    const h = makeWitch();
    key('KeyK');
    eq(h.w.choosing, h.w.tables[0]);
    key('KeyF');
    await waitFor(() => h.w.panelOpen, 2500, 'her reading');
    eq(h.w.reading.table, h.w.tables[0]);
  });
  test('the cards still don’t like sirens', () => {
    const h = makeWitch({ wantedStars: () => 4 });
    h.at(FAR.x, FAR.z);
    key('KeyK');
    assert(!h.w.dealing && h.last().includes('sirens'));
  });
  test('your own deck works at new moon, when the witches are gone gathering', () => {
    const h = makeWitch();
    h.w.eggs = new Set(['new']); h.w.checkMoon();
    h.at(FAR.x, FAR.z);
    key('KeyK');
    assert(h.w.choosing?.pocket, 'your deck still reads');
  });
  test('a Lotería card in your pocket deck has its own line', () => {
    const h = makeWitch();
    h.w.deal({ table: h.w.pocket, cards: THREE_MINORS, oracle: 'rock', loteria: 'L35' });
    assert(h.w.reading.said.includes('got in with yours'), h.w.reading.said);
  });
});

suite('Choosing a reading: the spread and a guidance deck', () => {
  const openChooser = () => { const h = makeWitch(); h.w.pressF(); return h; };
  test('the chooser offers five spreads and five guidance decks (or none)', () => {
    const { w } = openChooser();
    eq([...w.panel.querySelectorAll('[data-spread]')].map((b) => b.dataset.spread), ['one', 'three', 'five', 'horseshoe', 'celtic']);
    eq([...w.panel.querySelectorAll('[data-guidance]')].map((b) => b.dataset.guidance), ['none', 'kitchen', 'cats', 'moon', 'numerology', 'loteria']);
    eq(w.panel.querySelector('[data-spread][aria-pressed="true"]').dataset.spread, 'three', 'three cards to start');
    eq(w.panel.querySelector('[data-guidance][aria-pressed="true"]').dataset.guidance, 'none');
  });
  for (const [i, sp] of SPREADS.entries()) {
    test(`${sp.name}: ${sp.positions.length} card${sp.positions.length > 1 ? 's' : ''}, each in its place`, async () => {
      const { w } = openChooser();
      key(`Digit${i + 1}`);
      eq(w.panel.querySelector('[data-spread][aria-pressed="true"]').dataset.spread, sp.id, 'chosen by its number');
      key('KeyF');
      await waitFor(() => w.panelOpen, 2500, 'the reading');
      eq(w.reading.cards.length, sp.positions.length);
      eq(new Set(w.reading.cards.map((c) => c.id)).size, sp.positions.length, 'no card twice');
      eq([...w.panel.querySelectorAll('.witch-spread figcaption b')].map((b) => b.textContent), sp.positions);
      eq(w.panel.querySelector('.witch-spread-name').textContent, sp.name);
      eq(w.reading.deck.length, 78 - sp.positions.length, 'the rest left to peek at');
    });
  }
  test('the spread’s last card is its Future: a Major with a place there is a second stop', () => {
    const { w } = makeWitch();
    w.deal({ spread: 'horseshoe', cards: [['Cups-1', 0], ['Cups-2', 0], ['Cups-3', 0], ['Cups-4', 0], ['Cups-5', 0], ['Cups-6', 0], ['M16', 0]], oracle: 'rock', loteria: null });
    eq(w.state.quest.bonus, { card: 'M16', place: 'burton' });
    w.deal({ spread: 'one', cards: [['M19', 0]], oracle: 'rock', loteria: null });
    eq(w.state.quest.bonus, { card: 'M19', place: 'stadium' });
  });
  test('clicking chooses too; the choice is kept for next time', async () => {
    const h = openChooser();
    h.w.panel.querySelector('[data-spread="five"]').click();
    h.w.panel.querySelector('[data-guidance="cats"]').click();
    h.w.panel.querySelector('[data-act="shuffle"]').click();
    await waitFor(() => h.w.panelOpen, 2500, 'the reading');
    eq(h.w.state.choice, { spread: 'five', guidance: 'cats' });
    h.w.closePanel(); h.at(WITCH_TABLE.x + 40, WITCH_TABLE.z); h.home();
    h.w.pressF();
    eq(h.w.panel.querySelector('[data-spread][aria-pressed="true"]').dataset.spread, 'five', 'remembered');
    eq(h.w.panel.querySelector('[data-guidance][aria-pressed="true"]').dataset.guidance, 'cats');
    eq(JSON.parse(localStorage.getItem('lamp.save.witch')).choice.guidance, 'cats', 'saved');
  });
  test('at full moon the Celtic Cross is laid out ready, and you can still choose another', async () => {
    const h = makeWitch();
    h.w.eggs = new Set(['full']); h.w.checkMoon();
    h.w.pressF();
    eq(h.w.panel.querySelector('[data-spread][aria-pressed="true"]').dataset.spread, 'celtic');
    assert(h.w.panel.querySelector('.witch-say').textContent.includes('full'));
    key('Digit1'); key('KeyF');
    await waitFor(() => h.w.panelOpen, 2500, 'the reading');
    eq(h.w.reading.cards.length, 1);
  });
  test('Escape, or walking off, puts the chooser away with nothing dealt', () => {
    const h = openChooser();
    key('Escape');
    assert(!h.w.choosing && h.w.panel.hidden && !h.w.dealing);
    h.w.pressF();
    h.at(WITCH_TABLE.x + 10, WITCH_TABLE.z);
    assert(!h.w.choosing, 'walked off');
  });
  test('sirens and the new moon are refused before you choose', () => {
    const h = makeWitch({ wantedStars: () => 3 });
    h.w.pressF();
    assert(!h.w.choosing && h.last().includes('sirens'));
  });
  for (const d of GUIDANCE_DECKS) {
    test(`guidance from ${d.name}: one more card, its advice, kept in the grimoire`, () => {
      const { w } = makeWitch();
      w.deal({ cards: [['Cups-2', 0], ['Wands-5', 0], ['Swords-9', 0]], oracle: 'rock', loteria: null, guidance: d.id });
      const g = GUIDANCE_BY_ID.get(w.reading.guidance);
      eq(g.deck, d.id);
      const row = w.panel.querySelector('.witch-guidance');
      assert(row, 'the guidance row');
      assert(row.textContent.includes(d.name) && row.textContent.includes(g.name) && row.textContent.includes(g.message || g.reading), row.textContent);
      eq(w.state.guidance, [g.id], 'kept at once');
      if (d.id === 'loteria') eq(w.state.loteria, [g.id], 'and counts as the abuela’s');
      w.openGrimoire('cards');
      if (d.id !== 'loteria') assert(w.grimoire.textContent.includes(`${d.name} (guidance)`), 'its own section');
      assert(w.grimoire.querySelector(`[data-card="${g.id}"]`), 'face up in the grimoire');
    });
  }
  test('no guidance deck, no guidance card', () => {
    const { w } = makeWitch();
    w.deal({ cards: [['Cups-2', 0], ['Wands-5', 0], ['Swords-9', 0]], oracle: 'rock', loteria: null, guidance: 'none' });
    eq(w.reading.guidance, null);
    assert(!w.panel.querySelector('.witch-guidance'));
  });
  test('past readings name the spread and the guidance', () => {
    const { w } = makeWitch();
    w.deal({ spread: 'horseshoe', oracle: 'rock', loteria: null, guidance: 'moon', guidanceCard: 'N-4' });
    w.openGrimoire('past');
    const item = w.grimoire.querySelector('.witch-past');
    assert(item.querySelector('.witch-past-kind').textContent.startsWith('The Horseshoe'));
    assert(item.textContent.includes('Guidance (The Moon Oracle): Full Moon'), item.textContent);
    eq(item.querySelectorAll('.tcard').length, 7);
    eq(w.state.history[0].spread, 'horseshoe');
  });
  test('the pocket deck asks too', () => {
    const h = makeWitch();
    h.at(3000, 2000);
    key('KeyK');
    eq(h.w.panel.querySelector('h2').textContent, 'Your pocket deck');
    eq(h.w.panel.querySelectorAll('[data-spread]').length, 5);
  });
});

suite('The bigger decks', () => {
  test('every one of the 38 errands goes to a real place in the game (none falls back to the witch’s own table)', () => {
    const real = new Set([...Object.keys(TELEPORT_LOCATIONS), ...LANDMARKS.map((l) => l.id), ...Object.keys(WITCH_EXTRA_PLACES), 'oldtree']);
    for (const o of ORACLE) {
      assert(real.has(o.place), `${o.name}: ${o.place} is not a place in the game`);
      const p = witchPlaceAt(o.place);
      assert(Number.isFinite(p.x) && Number.isFinite(p.z) && p.r > 0, o.name);
      assert(!(p.x === WITCH_TABLE.x && p.z === WITCH_TABLE.z), `${o.name} fell back to the Diag`);
    }
  });
  test('an errand to a new place comes true there', () => {
    const { w, at } = makeWitch();
    w.deal({ cards: THREE_MINORS, oracle: 'skatepark', loteria: null });
    const p = witchPlaceAt('skatepark');
    at(p.x, p.z);
    assert(w.state.quest.done && w.state.oracle.includes('skatepark'));
  });
  test('the Numerology Deck also reads today’s number', () => {
    const { w } = makeWitch();
    w.deal({ cards: THREE_MINORS, oracle: 'rock', loteria: null, guidance: 'numerology', guidanceCard: 'U-734' });
    const row = w.panel.querySelector('.witch-guidance');
    assert(row.textContent.includes('Seven Three Four') && row.textContent.includes('area code'), row.textContent);
    const today = row.querySelector('.witch-today');
    assert(today && /^Today adds up to (\d+)/.test(today.textContent), today?.textContent);
    eq(w.reading.today, dayNumber());
  });
  test('no today’s number with the other decks', () => {
    const { w } = makeWitch();
    w.deal({ cards: THREE_MINORS, oracle: 'rock', loteria: null, guidance: 'cats' });
    assert(!w.panel.querySelector('.witch-today'));
  });
});

suite('Saves from earlier versions still load', () => {
  // what each earlier version of the game kept in 'lamp.save.witch' (and the vibe and the radio)
  const OLD = {
    'the first version (no past readings)': { tarot: ['M0', 'Cups-2'], oracle: ['rock'], loteria: ['L27'], quest: { oracle: 'alley', place: 'graffiti', cards: ['M1', 'M2', 'M3'], peeks: [], bonus: null, stage: 'oracle', done: false }, wolverine: false, readings: 2 },
    'past readings, before the other witches': { tarot: ['M0'], oracle: ['rock'], loteria: [], quest: { at: 1, oracle: 'bells', place: 'burton', cards: ['M4', 'M5', 'M7'], peeks: ['Cups-3'], bonus: { card: 'M7', place: 'airport' }, stage: 'bonus', done: false }, wolverine: false, readings: 3,
      history: [{ at: 1, cards: [['M4', 0], ['M5', 1], ['M7', 0]], oracle: 'bells', loteria: null, peeks: [['Cups-3', 0, 'top']], full: false, midnight: false, outcome: 'true' }, { at: 0, cards: CELTIC_TEN(), oracle: 'rock', loteria: 'L2', peeks: [], full: true, outcome: 'aside' }] },
    'three witches, before the chooser': { tarot: [], oracle: [], loteria: [], quest: { at: 5, oracle: 'fairy', place: 'mainst', cards: ['M1', 'M2', 'M3'], peeks: [], bonus: null, stage: 'oracle', done: false }, wolverine: false, readings: 1,
      history: [{ at: 5, site: 'georgetown', cards: [['M1', 0], ['M2', 0], ['M3', 0]], oracle: 'fairy', loteria: null, peeks: [], outcome: 'open' }] },
    'a broken save': { tarot: 'oops', history: 'not a list', choice: { spread: 'twelve' }, quest: null },
    'not even an object': 'garbage'
  };
  function CELTIC_TEN() { return ['M0', 'M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'M8', 'M9'].map((id) => [id, 0]); }
  for (const [name, saved] of Object.entries(OLD)) {
    test(name, async () => {
      localStorage.setItem('lamp.save.witch', JSON.stringify(saved));
      localStorage.setItem('lamp.save.vibe', JSON.stringify({ id: 'detroit', call: 'Exclusively Eminem', text: 'eminem' }));
      localStorage.setItem('lamp.save.radio', JSON.stringify({ own: 3, phones: 14, byCar: {} }));
      const h = makeWitch();
      h.w.update(0.3);
      h.w.drawQuest(true);
      h.w.openGrimoire('cards'); h.w.openGrimoire('past'); h.w.closeGrimoire();
      h.w.pressF();
      assert(h.w.choosing, 'she still reads');
      key('KeyF');
      await waitFor(() => h.w.panelOpen, 2500, 'a reading');
      eq(h.w.reading.cards.length, 3);
    });
  }
});

suite('The three sisters: the youngest, the middle one, the eldest', () => {
  const [DIAG, KT, GT] = WITCH_SITES;
  const atTable = (h, site) => h.at(site.table.x + 1.5, site.table.z);
  test('the Diag’s is the youngest, Kerrytown’s the middle one, Georgetown’s the eldest', () => {
    eq(WITCH_SITES.map((s) => [s.id, s.sister]), [['diag', 'youngest'], ['kerrytown', 'middle'], ['georgetown', 'eldest']]);
    assert(GT.eldest && !DIAG.eldest && !KT.eldest);
  });
  test('each talks like it: the baby of the family, the middle child, the one who taught them both', () => {
    assert(DIAG.shuffles.some((l) => l.includes('big sisters')));
    assert(KT.shuffles.some((l) => l.includes('Middle child')) && KT.shuffles.some((l) => l.includes('Either of them')));
    assert(GT.shuffles.some((l) => l.includes('taught both my sisters')) && GT.shuffles.some((l) => l.includes('I read you')));
    assert(!GT.shuffles.some((l) => l.includes('youngest')) && !KT.shuffles.some((l) => l.includes('I taught her everything')), 'the old order is gone');
    assert(GT.greet.includes('eldest'));
  });
  test('the middle one shuffles hard: one card in two reversed (one in three elsewhere)', () => {
    eq(KT.reversals, 1 / 2); eq(DIAG.reversals, 1 / 3); eq(GT.reversals, 1 / 3); eq(WITCH_POCKET.reversals, 1 / 3);
    stubRandom(0.4); // between 1/3 and 1/2
    const { w } = makeWitch();
    w.deal({ table: w.tables[1], spread: 'three' });
    assert(w.reading.cards.every((c) => c.rev), 'all reversed at Kerrytown');
    w.deal({ table: w.tables[0], spread: 'three' });
    assert(w.reading.cards.every((c) => !c.rev), 'none on the Diag');
  });
  test('the eldest reads through sirens; her sisters won’t', () => {
    const h = makeWitch({ wantedStars: () => 4 });
    atTable(h, GT);
    h.w.pressF();
    assert(h.w.choosing, 'she asks what kind of reading');
    assert(h.last().includes('Sirens? They can wait'), h.last());
    h.w.cancelChooser();
    atTable(h, KT);
    h.w.pressF();
    assert(!h.w.choosing && h.last().includes('sirens'), 'Kerrytown refuses');
  });
  test('the eldest reads through sirens all the way to the cards', async () => {
    const h = makeWitch({ wantedStars: () => 3 });
    atTable(h, GT);
    h.w.pressF(); key('KeyF');
    await waitFor(() => h.w.panelOpen, 2500, 'her reading');
    eq(h.w.reading.table.site.id, 'georgetown');
  });
  test('the block M’s curse stops at the eldest’s table', () => {
    stubRandom(0.9);
    const h = makeWitch();
    h.at(DIAG_M.x, DIAG_M.z);
    h.w.deal({ table: h.w.tables[2], spread: 'three' });
    assert(h.w.reading.cards.every((c) => !c.rev), 'nothing reversed');
    assert(h.w.reading.said.includes('Not at my table'), h.w.reading.said);
    h.w.deal({ table: h.w.tables[0], spread: 'three' });
    assert(h.w.reading.cards.every((c) => c.rev), 'still cursed on the Diag');
  });
});

suite('The cat mob: draw a cat’s card and the cats follow you', () => {
  const QUEEN = [['Wands-13', 0], ['Cups-2', 0], ['Swords-9', 0]];
  const MOON = [['Cups-3', 0], ['M18', 0], ['Wands-5', 0]];
  const mobAt = (w) => w.mobCats.map((m) => m.cat.position);
  test('the Diag’s cats wait on the grass round her table, each named', () => {
    const { w } = makeWitch();
    const t = w.tables[0];
    eq(t.cats.map((c) => c.name), ['cat', 'Concha', 'Humo', 'Tamal', 'Señor Bigotes', 'Canela']);
    for (const c of t.cats.slice(1)) {
      const d = Math.hypot(c.position.x, c.position.z);
      assert(d > 1.2 && d < 3.5 && c.position.y === 0, `${c.name} on the grass, ${d.toFixed(1)} m out`);
      assert(c.visible, `${c.name} there`);
    }
    eq(t.tails.length, 6);
  });
  test('no cat card, no cats', () => {
    const { w } = makeWitch();
    w.deal({ cards: THREE_MINORS, oracle: 'rock', loteria: null });
    eq(w.state.mob, 0); eq(w.mobCats.length, 0);
    assert(!w.reading.said.includes('cats'));
  });
  test('the Queen of Wands (her black cat at her feet): the Diag’s five leave the grass and come with you', () => {
    const { w } = makeWitch();
    w.deal({ cards: QUEEN, oracle: 'rock', loteria: null });
    eq(w.state.mob, 5); eq(w.mobCats.length, 5);
    eq(w.mobCats.map((m) => m.cat.name), ['Concha', 'Humo', 'Tamal', 'Señor Bigotes', 'Canela']);
    assert(w.reading.said.includes('Queen of Wands') && w.reading.said.includes('every errand'), w.reading.said);
    assert(w.tables[0].cats.slice(1).every((c) => !c.visible), 'gone from the grass');
    assert(w.tables[0].cats[0].visible, 'her own black cat stays with her');
    eq(w.reading.cats.joined.length, 5);
  });
  test('The Moon and The High Priestess call them too, anywhere in the spread, upright or reversed', () => {
    for (const cards of [MOON, [['M2', 1], ['Cups-2', 0], ['Swords-9', 0]]]) {
      const { w } = makeWitch();
      w.deal({ cards, oracle: 'rock', loteria: null });
      eq(w.state.mob, 5, cards[0][0]);
      localStorage.removeItem('lamp.save.witch');
    }
  });
  test('so does any card of the Cat Oracle, as guidance', () => {
    const { w } = makeWitch();
    w.deal({ cards: THREE_MINORS, oracle: 'rock', loteria: null, guidance: 'cats', guidanceCard: 'C-loaf' });
    eq(w.state.mob, 5);
    assert(w.reading.said.includes('The Loaf'), w.reading.said);
  });
  test('they follow you, on foot, sitting round you and watching you', () => {
    const scene = new THREE.Scene(); scene.matrixWorldAutoUpdate = false;
    const h = makeWitch({ scene });
    h.w.deal({ cards: QUEEN, oracle: 'rock', loteria: null });
    h.at(THE_ROCK.x, THE_ROCK.z);
    for (let i = 0; i < 8; i++) h.w.update(0.3);
    for (const m of h.w.mobCats) {
      const c = m.cat.position, d = Math.hypot(c.x - THE_ROCK.x, c.z - THE_ROCK.z);
      assert(m.cat.visible && d > 0.8 && d < 3.5, `${m.cat.name} ${d.toFixed(1)} m from you`);
      const drawn = new THREE.Vector3().setFromMatrixPosition(m.cat.matrixWorld);
      near(drawn.x, c.x, 0.01, `${m.cat.name} drawn where she is`);
    }
    const spots = mobAt(h.w).map((c) => `${c.x.toFixed(1)},${c.z.toFixed(1)}`);
    eq(new Set(spots).size, 5, 'each in her own spot');
  });
  test('they trot after you as you walk, and catch up when you drive off', () => {
    const h = makeWitch();
    h.w.deal({ cards: QUEEN, oracle: 'rock', loteria: null });
    h.at(1000, 500);
    for (let i = 0; i < 8; i++) h.w.update(0.3);
    h.person.position.set(1006, 0, 500);
    h.w.update(0.1);
    const moving = h.w.mobCats.map((m) => m.cat.position.x);
    h.w.update(0.1);
    assert(h.w.mobCats.every((m, i) => m.cat.position.x > moving[i]), 'trotting after you');
    h.cm.activeMode = 'car';
    h.person.position.set(1600, 0, 900);
    for (let i = 0; i < 10; i++) h.w.update(0.3);
    for (const c of mobAt(h.w)) assert(Math.hypot(c.x - 1600, c.z - 900) < 8, 'caught up with the car, round it');
  });
  test('on every errand after: the errand coming true, new readings and a reload all keep them', () => {
    const h = makeWitch();
    h.w.deal({ cards: QUEEN, oracle: 'rock', loteria: null });
    h.at(THE_ROCK.x, THE_ROCK.z);
    assert(h.w.state.quest.done, 'the errand came true');
    eq(h.w.mobCats.length, 5);
    h.home();
    h.w.deal({ cards: THREE_MINORS, oracle: 'alley', loteria: null });
    eq(h.w.state.mob, 5, 'a reading with no cat card keeps them');
    eq(JSON.parse(localStorage.getItem('lamp.save.witch')).mob, 5, 'saved');
    const b = makeWitch();
    eq(b.w.mobCats.length, 5, 'back after a reload');
    assert(b.w.tables[0].cats.slice(1).every((c) => !c.visible), 'and not back on the grass');
  });
  test('each cat card after brings more, up to thirteen; then she says so', () => {
    const { w } = makeWitch();
    w.deal({ cards: QUEEN, oracle: 'rock', loteria: null }); eq(w.state.mob, 5);
    w.deal({ cards: MOON, oracle: 'rock', loteria: null }); eq(w.state.mob, 8);
    assert(w.reading.said.includes('More cats'), w.reading.said);
    w.deal({ cards: QUEEN, oracle: 'rock', loteria: null }); eq(w.state.mob, 11);
    w.deal({ cards: QUEEN, oracle: 'rock', loteria: null }); eq(w.state.mob, 13);
    eq(w.mobCats.length, 13);
    w.deal({ cards: QUEEN, oracle: 'rock', loteria: null }); eq(w.state.mob, 13);
    assert(w.reading.said.includes('already following'), w.reading.said);
    eq(w.state.history[0].cats, undefined, 'none joined');
    eq(w.state.history[1].cats, 2);
  });
  test('the pocket deck calls them too', () => {
    const { w } = makeWitch();
    w.deal({ table: w.pocket, cards: QUEEN, oracle: 'rock', loteria: null });
    eq(w.state.mob, 5);
  });
  test('the grimoire names who follows you; Past readings say when they joined', () => {
    const { w } = makeWitch();
    w.deal({ cards: QUEEN, oracle: 'rock', loteria: null });
    w.closePanel?.();
    w.openGrimoire('cards');
    eq(w.grimoire.querySelector('.witch-mob').textContent, '🐈‍⬛ Following you: Concha, Humo, Tamal, Señor Bigotes and Canela');
    w.openGrimoire('past');
    eq(w.grimoire.querySelector('.witch-past-cats').textContent, '🐈‍⬛ 5 cats started following you');
  });
  test('the cats joining meow (on the game’s own sound)', () => {
    const audio = fakeAudio();
    const { w } = makeWitch({ audio });
    let oscillators = 0;
    const make = audio.context.createOscillator.bind(audio.context);
    audio.context.createOscillator = () => { oscillators++; return make(); };
    w.deal({ cards: THREE_MINORS, oracle: 'rock', loteria: null });
    const plain = oscillators;
    w.deal({ cards: QUEEN, oracle: 'rock', loteria: null });
    eq(oscillators - plain, plain + 3, 'the deal, and three meows');
  });
  test('a save with a broken count of cats is put right', () => {
    for (const [kept, want] of [['lots', 0], [99, 13], [-2, 0], [4.7, 4]]) {
      localStorage.setItem('lamp.save.witch', JSON.stringify({ mob: kept }));
      const { w } = makeWitch();
      eq(w.state.mob, want, String(kept));
      eq(w.mobCats.length, want);
    }
  });
  test('dispose takes the cats away too', () => {
    const scene = new THREE.Scene();
    const { w } = makeWitch({ scene });
    w.deal({ cards: QUEEN, oracle: 'rock', loteria: null });
    assert(scene.children.includes(w.mob));
    w.dispose();
    assert(!scene.children.includes(w.mob));
  });
});
