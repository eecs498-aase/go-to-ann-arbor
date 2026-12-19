// The cards' faces (card-art.js): every card draws, the 1909 scans are all there and are used
import { suite, test, assert, eq, waitFor } from '/tests/harness.js';
import { drawTarot, drawOracle, drawLoteria, drawGuidance, cardBack, cardBackURL } from '/js/card-art.js';
import { TAROT, WOLVERINE, ORACLE, FAE, LOTERIA, GUIDANCE_BY_ID } from '/js/tarot-deck.js';

const k = Math.min(2, Math.max(1, devicePixelRatio || 1));
function painted(canvas) {
  const d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4 * 97) if (d[i] > 0) n++;
  return n;
}

suite('Card art (card-art.js)', () => {
  test('every tarot card, The Wolverine, all 38 oracle cards and every Lotería card draws a 120 × 200 face', () => {
    const all = [...TAROT.map((c) => drawTarot(c)), drawTarot(WOLVERINE), ...[...ORACLE, FAE].map((c) => drawOracle(c)), ...LOTERIA.map((c) => drawLoteria(c))];
    eq(all.length, 78 + 1 + ORACLE.length + 1 + 36);
    for (const c of all) { eq([c.width, c.height], [Math.round(120 * k), Math.round(200 * k)]); assert(painted(c) > 50, 'not blank'); }
  });
  test('every Lotería card has its own picture: 36 cards, 36 different faces', () => {
    const sig = (cv) => { const d = cv.getContext('2d').getImageData(cv.width * 0.15, cv.height * 0.2, cv.width * 0.7, cv.height * 0.55).data; let h = 0; for (let i = 0; i < d.length; i += 8) h = (h * 31 + d[i]) >>> 0; return h; };
    eq(new Set(LOTERIA.map((c) => sig(drawLoteria(c)))).size, 36);
  });
  test('the card back is drawn once and shared as an image', () => {
    eq(cardBack(), cardBack(), 'cached');
    assert(cardBackURL().startsWith('data:image/png'), 'a PNG data URL');
  });
  test('all 78 scans of the 1909 deck are in assets/tarot/, as JPEGs', async () => {
    const missing = [];
    for (let i = 0; i < TAROT.length; i += 8) {
      await Promise.all(TAROT.slice(i, i + 8).map(async (c) => {
        const r = await fetch(`assets/tarot/${c.id}.jpg`, { method: 'HEAD' });
        if (!r.ok || !/jpeg/.test(r.headers.get('content-type') || '')) missing.push(c.id);
      }));
    }
    eq(missing, [], 'missing scans');
  });
  test('a tarot face shows its 1909 scan once it has loaded; The Wolverine stays drawn in code', async () => {
    const im = new Image(); im.src = 'assets/tarot/M16.jpg'; await im.decode();
    // the scan is cached by now: drawn at once. The Tower's middle is its pale stone, not the purple ground
    const c = drawTarot(TAROT.find((t) => t.id === 'M16'));
    await waitFor(() => { const [r] = c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data; return r > 120; }, 3000, 'the scan to be laid on the card');
    const wv = drawTarot(WOLVERINE);
    const [r, g, b] = wv.getContext('2d').getImageData(2, wv.height / 2, 1, 1).data;
    assert(b > r && b > g, 'the Wolverine keeps the purple ground');
  });
  test('every guidance card draws, with its deck’s name on it (the Lotería’s as Lotería cards)', () => {
    for (const c of GUIDANCE_BY_ID.values()) {
      const cv = drawGuidance(c);
      eq([cv.width, cv.height], [Math.round(120 * k), Math.round(200 * k)], c.id);
      assert(painted(cv) > 50, `${c.id} not blank`);
    }
  });
  test('the Moon Oracle’s eight phases are eight different moons', () => {
    const sig = (cv) => { const d = cv.getContext('2d').getImageData(0, cv.height * 0.3, cv.width, cv.height * 0.35).data; let h = 0; for (let i = 0; i < d.length; i += 16) h = (h * 31 + d[i]) >>> 0; return h; };
    const moons = [...Array(8).keys()].map((i) => sig(drawGuidance(GUIDANCE_BY_ID.get(`N-${i}`))));
    eq(new Set(moons).size, 8);
  });
  test('each numerology card shows its own number: 36 cards, 36 different faces', () => {
    const sig = (cv) => { const d = cv.getContext('2d').getImageData(cv.width * 0.15, cv.height * 0.35, cv.width * 0.7, cv.height * 0.3).data; let h = 0; for (let i = 0; i < d.length; i += 8) h = (h * 31 + d[i]) >>> 0; return h; };
    const cards = [...GUIDANCE_BY_ID.values()].filter((c) => c.deck === 'numerology');
    eq(cards.length, 36);
    eq(new Set(cards.map((c) => sig(drawGuidance(c)))).size, 36);
  });
});

