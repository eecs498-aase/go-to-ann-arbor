// tests/specs/helpers.js — a Witch of the Diag with a stand-in player around it
import * as THREE from 'three/webgpu';
import { Witch, WITCH_TABLE } from '/js/witch.js';
import { cleanup } from '/tests/harness.js';

// opts: { audio, wantedStars, vibe, scene, mode }
function makeWitch(opts = {}) {
  const person = { position: new THREE.Vector3(WITCH_TABLE.x, 0, WITCH_TABLE.z + 2) };
  const cm = { activeMode: opts.mode || 'person', entities: { person }, getActiveEntity: () => person };
  const notices = [];
  const scene = opts.scene || new THREE.Scene();
  const w = new Witch({ scene, cm, notice: (t) => notices.push(t), audio: () => opts.audio ?? null, wantedStars: opts.wantedStars || (() => 0), vibe: opts.vibe || (() => null) });
  cleanup(() => w.dispose());
  w.update(0.05);
  const at = (x, z) => { person.position.set(x, 0, z); w.update(0.3); };
  const home = () => at(WITCH_TABLE.x, WITCH_TABLE.z + 2);
  return { w, person, cm, notices, scene, at, home, last: () => notices[notices.length - 1] || '' };
}

// a sound system the witch can play through without a speaker: an offline context, and `emit` recorded
function fakeAudio() {
  const context = new OfflineAudioContext(1, 44100, 44100);
  const emits = [];
  return { enabled: true, context, mix: context.destination, emits, emit: (kind, src, o) => { emits.push({ kind, src, o }); return true; } };
}

export { makeWitch, fakeAudio, WITCH_TABLE };
