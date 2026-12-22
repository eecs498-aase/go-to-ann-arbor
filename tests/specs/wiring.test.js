// The game's own files hook the new features in (main.js, index.html, traffic.js), and every asset is credited:
// a guard against a merge or an edit quietly unhooking one
import { suite, test, assert } from '/tests/harness.js';

const text = async (path) => { const r = await fetch(path); assert(r.ok, `${path} is served`); return r.text(); };

suite('Wiring into the game', () => {
  test('main.js makes the witch and the vibe, updates them each frame and disposes them', async () => {
    const main = await text('js/main.js');
    for (const s of ["import { Witch } from './witch.js'", "import { Vibe } from './vibe.js'", "import { songFor, getMichiganSpot } from './car-songs.js'",
      'new Witch(', 'new Vibe(', 'witch.update(dt)', 'vibe.update(dt)', 'witch.pressF()', 'witch.words()', 'songFor(look)',
      'witch.dispose()', 'vibe.dispose()', 'wantedStars: () => trafficSystem.wantedStars'])
      assert(main.includes(s), `main.js is missing: ${s}`);
  });
  test('F on foot asks the witch before golf, fishing and cars are looked at', async () => {
    const main = await text('js/main.js');
    const f = main.indexOf('witch.pressF()'), car = main.indexOf('const tee = teeToPlay(p);');
    assert(f > 0 && car > 0 && f < car, 'witch.pressF() comes first in getInOrOut');
  });
  test('the police’s stars reach the witch and the music (traffic.js)', async () => {
    assert((await text('js/traffic.js')).includes('get wantedStars() { return wanted.stars; }'));
  });
  test('after a bank job the wallet is the only cash on player one’s screen', async () => {
    assert((await text('js/main.js')).includes('balance: player && (visitor || own || balance) ? balance : undefined'));
  });
  test('Teleport lists The Michigan Car and all three witches', async () => {
    const html = await text('index.html');
    for (const id of ['michigancar', 'witch-diag', 'witch-kerrytown', 'witch-georgetown']) assert(html.includes(`data-teleport="${id}"`), id);
  });
  test('the recording and the card scans are credited', async () => {
    const credits = await text('/__repo/credits.json'), readme = await text('/__repo/README.md');
    for (const t of [credits, readme]) {
      assert(t.includes('The_Victors_March_(1914)'), 'The Victors credited');
      assert(t.includes('Rider-Waite_tarot_deck_(Roses_%26_Lilies)'), 'the 1909 deck credited');
    }
  });
});
