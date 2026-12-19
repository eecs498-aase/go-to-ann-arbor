// The radio (radio.js): the vibe stations, tuning to a vibe, louder in a chase, and a car's own song
import { suite, test, cleanup, assert, eq, near } from '/tests/harness.js';
import { CarRadio, STATIONS } from '/js/radio.js';
import { songFor, MICHIGAN } from '/js/car-songs.js';

// no real streams in the tests: the audio element's play() is a stand-in
function quietPlay() {
  const real = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () { return Promise.resolve(); };
  cleanup(() => { HTMLMediaElement.prototype.play = real; window.__radioAudio?.removeAttribute('src'); });
}
const IN_CAR = { inCar: true, carKey: 'sedan:1:0', own: false, phones: false, soundOn: true };

suite('Radio (radio.js)', () => {
  test('the dial keeps Ann Arbor’s six stations and adds the vibes’ streams', () => {
    eq(STATIONS.slice(0, 6).map((s) => s.call), ['WCBN', 'WEMU', 'Michigan Public', 'W4 Country', '107one', 'WTKA']);
    const vibes = STATIONS.filter((s) => s.vibe);
    eq(vibes.length, 9);
    assert(vibes.some((s) => s.call === 'Exclusively Eminem' && s.vibe === 'detroit'), 'Eminem for Detroit');
  });
  test('a vibe tunes your own car and your earbuds, and is saved', () => {
    quietPlay();
    const r = new CarRadio();
    const i = STATIONS.findIndex((s) => s.call === 'Cumbia Total');
    r.setVibe(i);
    eq([r.own, r.phones], [i, i]);
    eq(JSON.parse(localStorage.getItem('lamp.save.radio')).phones, i);
    r.update(0.1, { inCar: false, carKey: null, own: false, phones: true, soundOn: true });
    eq(r.playing, i, 'the earbuds play it');
    assert(r.audio.src.includes('ACIR40'), r.audio.src);
  });
  test('louder in a chase, never past full volume', () => {
    quietPlay();
    const r = new CarRadio();
    r.update(0.1, { ...IN_CAR, own: true });
    const v0 = r.audio?.volume ?? r.volume();
    r.setBoost(1);
    assert(r.volume() > v0 && r.volume() <= 1, `${v0} → ${r.volume()}`);
    near(r.audio.volume, r.volume(), 1e-6, 'the playing stream turned up');
  });
  test('the Michigan car plays only Hail to the Victors, on repeat, and its dial won’t turn', () => {
    quietPlay();
    const r = new CarRadio();
    const song = songFor(MICHIGAN);
    r.update(0.1, { ...IN_CAR, song });
    eq(r.playing, -2);
    assert(r.audio.src.endsWith('assets/audio/the-victors-1914.m4a'), r.audio.src);
    eq(r.audio.loop, true);
    eq(document.getElementById('radio-station').textContent, 'Hail to the Victors');
    eq(document.getElementById('cb-radio-name').textContent, 'Victors');
    const st = r.station; r.tune(1); eq(r.station, st, 'tune does nothing');
  });
  test('out of the Michigan car the radio is the radio again', () => {
    quietPlay();
    const r = new CarRadio();
    r.update(0.1, { ...IN_CAR, song: songFor(MICHIGAN) });
    r.update(0.1, { ...IN_CAR, carKey: 'suv:2:0', song: null });
    eq(r.song, null);
    assert(r.playing >= -1 && r.playing !== -2, 'a station or off');
    if (r.playing >= 0) eq(r.audio.loop, false);
  });
  test('the recording is there and is a real AAC file', async () => {
    const res = await fetch('assets/audio/the-victors-1914.m4a');
    assert(res.ok);
    const bytes = new Uint8Array(await res.arrayBuffer());
    assert(bytes.length > 500000, 'over half a megabyte');
    eq(String.fromCharCode(...bytes.slice(4, 8)), 'ftyp', 'an MP4/M4A container');
  });
});
