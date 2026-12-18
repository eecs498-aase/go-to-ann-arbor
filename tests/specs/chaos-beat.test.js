// The chase's beat (chaos-beat.js): silent under three stars, playing from three, in each style
import { suite, test, assert, eq } from '/tests/harness.js';
import { ChaosBeat, BEAT_STYLES } from '/js/chaos-beat.js';

function offline(seconds = 1) {
  const context = new OfflineAudioContext(1, Math.round(44100 * seconds), 44100);
  Object.defineProperty(context, 'state', { get: () => 'running' });
  return { enabled: true, context, mix: context.destination };
}
async function loudness(stars, style, enabled = true) {
  const audio = offline(1);
  audio.enabled = enabled;
  const beat = new ChaosBeat(() => audio);
  beat.update(0.016, stars, style);
  const buf = await audio.context.startRendering();
  let peak = 0;
  for (const v of buf.getChannelData(0)) peak = Math.max(peak, Math.abs(v));
  return { peak, beat };
}

suite('Chaos beat (chaos-beat.js)', () => {
  test('every style is sixteen steps of real sounds', () => {
    eq(Object.keys(BEAT_STYLES).sort(), ['boombap', 'cumbia', 'dembow', 'disco', 'march', 'rnb', 'techno']);
    for (const [name, st] of Object.entries(BEAT_STYLES)) {
      assert(st.bpm >= 60 && st.bpm <= 140, `${name} bpm`);
      for (const k of ['kick', 'snare', 'clap', 'hat', 'open', 'guiro', 'bell']) assert(st[k].every((s) => s >= 0 && s < 16), `${name}.${k}`);
      assert(st.bass.every(([s]) => s >= 0 && s < 16), `${name}.bass`);
    }
  });
  test('silent under three stars', async () => { const { peak, beat } = await loudness(2, 'cumbia'); eq(beat.level, 0); eq(peak, 0); });
  test('plays from three stars, louder with more', async () => {
    const three = await loudness(3, 'techno'), five = await loudness(5, 'techno');
    assert(three.peak > 0, 'audible at three');
    assert(five.beat.level > three.beat.level, 'louder at five');
  });
  for (const style of Object.keys(BEAT_STYLES)) test(`the ${style} style plays`, async () => { const { peak, beat } = await loudness(4, style); eq(beat.style, style); assert(peak > 0); });
  test('an unknown style plays boom-bap', async () => { const { beat } = await loudness(4, 'polka'); eq(beat.style, 'boombap'); });
  test('silent with the game’s sound off', async () => { const { peak } = await loudness(5, 'disco', false); eq(peak, 0); });
  test('nothing without a sound system yet', () => { const b = new ChaosBeat(() => null); b.update(0.1, 5, 'disco'); eq(b.level, 0); });
});
