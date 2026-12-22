// Your vibe (vibe.js): the picker, the words, Claude by way of the vibe server, saving, the witch's pick, the chase
import { suite, test, cleanup, assert, eq, key } from '/tests/harness.js';
import { Vibe, VIBES, suggestFor, matchWords } from '/js/vibe.js';
import { STATIONS } from '/js/radio.js';
import { TAROT_BY_ID } from '/js/tarot-deck.js';

function fakeRadio() {
  return { tuned: [], boosts: [], song: null, setVibe(i) { this.tuned.push(i); }, setBoost(k) { this.boosts.push(k); } };
}
function makeVibe(opts = {}) {
  const radio = opts.radio || fakeRadio();
  const notices = [];
  let stars = opts.stars ?? 0;
  const v = new Vibe({ radio, notice: (t) => notices.push(t), wantedStars: () => stars, audio: () => opts.audio ?? null });
  cleanup(() => v.dispose());
  return { v, radio, notices, setStars: (n) => { stars = n; } };
}
const mock = (mode) => fetch('/__mock', { method: 'POST', body: JSON.stringify({ mode }) });
const callOf = (i) => STATIONS[i]?.call;

suite('Vibe: matching words (no AI)', () => {
  const cases = [
    ["something that feels like Sunday at my tía's house", 'cumbia', 'Cumbia Total', /tía/],
    ["80s Madonna, I'm driving fast", 'throwbacks', 'Heart 80s'],
    ["destiny's child please", 'throwbacks', 'Heart 90s'],
    ['put on some eminem', 'detroit', 'Exclusively Eminem'],
    ['slim shady', 'detroit', 'Exclusively Eminem'],
    ['motown, the supremes', 'detroit', 'Radio Motown', /Motown/],
    ['banda y corridos', 'mexican', 'La Mejor'],
    ['bad bunny reggaeton', 'latin', 'El Zol'],
    ['kendrick and some boom bap', 'hiphop', 'West Coast'],
    ['slow r&b, I miss someone', 'rnb', 'Classic R&B']
  ];
  for (const [text, vibe, call, line] of cases) {
    test(`“${text}” → ${vibe} (${call})`, () => {
      const m = matchWords(text);
      eq([m.vibe, m.call], [vibe, call]);
      if (line) assert(line.test(m.line), m.line);
    });
  }
  test('nonsense matches nothing', () => eq(matchWords('asdfgh qwerty'), null));
  test('every vibe’s stations are real stations on the dial, each an https stream', () => {
    for (const v of VIBES) for (const c of v.calls) {
      const s = STATIONS.find((st) => st.call === c);
      assert(s, `${v.id}: ${c} missing from radio.js`);
      eq(s.vibe, v.id, `${c} belongs to ${v.id}`);
      assert(s.url.startsWith('https://'), `${c} is https`);
    }
  });
});

suite('Vibe: the witch’s pick from the Future card', () => {
  const cases = [['Cups-3', 'rnb'], ['Wands-1', 'hiphop'], ['Swords-9', 'detroit'], ['Pentacles-4', 'mexican'], ['M6', 'rnb'],
    ['M19', 'latin'], ['M13', 'detroit'], ['M16', 'detroit'], ['M17', 'throwbacks'], ['M22', 'detroit'], ['M0', 'cumbia']];
  for (const [id, vibe] of cases) test(`${TAROT_BY_ID.get(id).name} → ${vibe}`, () => { const s = suggestFor(TAROT_BY_ID.get(id)); eq(s.id, vibe); assert(s.why && s.name); });
  test('no card, no pick', () => eq(suggestFor(null), null));
});

suite('Vibe: the picker', () => {
  test('the menu’s Music vibe item opens it and Escape closes it; J is the bucket list’s key, not this', async () => {
    const html = await (await fetch('/index.html')).text();
    assert(html.includes('id="btn-vibe"'), 'the item is in the game’s ⋯ menu');
    const item = document.createElement('button');
    item.id = 'btn-vibe'; document.body.appendChild(item);
    cleanup(() => item.remove());
    const { v } = makeVibe();
    item.click(); assert(v.open && !v.panel.hidden);
    key('Escape'); assert(!v.open);
    eq(key('KeyJ').defaultPrevented, false); assert(!v.open, 'J is left alone');
  });
  test('it lists every vibe and Ann Arbor radio', () => {
    const { v } = makeVibe();
    eq(v.panel.querySelectorAll('.vibe-chip').length, VIBES.length + 1);
  });
  test('picking a genre tunes the car and the earbuds, says a line, and is saved for next time', () => {
    const { v, radio, notices } = makeVibe();
    v.panel.querySelector('[data-vibe="detroit"]').click();
    eq(callOf(radio.tuned.at(-1)), 'Exclusively Eminem');
    assert(v.panel.querySelector('[data-vibe="detroit"]').classList.contains('active'));
    eq(JSON.parse(localStorage.getItem('lamp.save.vibe')).call, 'Exclusively Eminem');
    assert(notices.length === 1, 'a line back (as a notice with the picker closed)');
    const again = makeVibe();
    eq(callOf(again.radio.tuned[0]), 'Exclusively Eminem', 'back on at the next start');
  });
  test('Ann Arbor radio puts the dial back on WCBN', () => {
    const { v, radio } = makeVibe();
    v.choose('rnb'); v.choose(null);
    eq(callOf(radio.tuned.at(-1)), 'WCBN');
    eq(JSON.parse(localStorage.getItem('lamp.save.vibe')).id, null);
  });
  test('the witch’s suggestion shows in the picker, and Take it takes it', () => {
    const { v, radio } = makeVibe();
    v.suggest(TAROT_BY_ID.get('Cups-2'));
    assert(!v.witchEl.hidden && v.witchEl.textContent.includes('miss someone'));
    v.witchEl.querySelector('[data-act="witch"]').click();
    eq(callOf(radio.tuned.at(-1)), 'Classic R&B');
    assert(v.witchEl.hidden, 'taken');
  });
});

suite('Vibe: describe your vibe (Claude via vibe-server.py)', () => {
  test('uses Claude’s pick when the server answers: the vibe, which station, its line and its beat', async () => {
    await mock('ok');
    const { v, radio } = makeVibe();
    await v.ask('the music my dad played in the car in Detroit');
    eq(callOf(radio.tuned.at(-1)), 'Radio Motown', '"second" station');
    eq(v.replyEl.textContent, 'Motown it is!');
    eq(v.state.beat, 'techno');
  });
  test('falls back to matching words when there is no AI (503)', async () => {
    await mock('503');
    const { v, radio } = makeVibe();
    await v.ask('eminem please');
    eq(callOf(radio.tuned.at(-1)), 'Exclusively Eminem');
  });
  test('ignores an answer naming a vibe that doesn’t exist', async () => {
    await mock('badvibe');
    const { v, radio } = makeVibe();
    await v.ask('some cumbia');
    eq(callOf(radio.tuned.at(-1)), 'Cumbia Total');
  });
  test('says so when it can’t place the words, and changes nothing', async () => {
    await mock('503');
    const { v, radio } = makeVibe();
    await v.ask('zzzz');
    eq(radio.tuned.length, 0);
    assert(v.replyEl.textContent.includes('couldn’t place'));
  });
  test('the box submits on Enter / Play it', async () => {
    await mock('503');
    const { v, radio } = makeVibe();
    v.input.value = 'banda';
    v.panel.querySelector('form').requestSubmit();
    for (let i = 0; i < 50 && !radio.tuned.length; i++) await new Promise((r) => setTimeout(r, 20));
    eq(callOf(radio.tuned.at(-1)), 'La Mejor');
  });
});

suite('Vibe: the chase', () => {
  test('the music gets louder with each wanted star', () => {
    const { v, radio, setStars } = makeVibe();
    v.update(0.1); setStars(3); v.update(0.1); setStars(5); v.update(0.1);
    eq(radio.boosts, [0, 0.6, 1]);
  });
  test('the beat is the vibe’s style, or the Michigan car’s drumline', () => {
    const context = new OfflineAudioContext(1, 44100, 44100);
    Object.defineProperty(context, 'state', { get: () => 'running' });
    const { v, radio } = makeVibe({ audio: { enabled: true, context, mix: context.destination } });
    v.choose('cumbia'); v.update(0.1); eq(v.beat.style, 'cumbia');
    radio.song = { beat: 'march' }; v.update(0.1); eq(v.beat.style, 'march');
  });
});
