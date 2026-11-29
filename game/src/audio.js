// Synthesized sound effects: hits, blocks, fireballs and K.O.s, each one
// a single WebAudio oscillator — no audio files. The context is created on
// the first user gesture; if the browser refuses audio, the game simply
// plays on silently.
//
// Every sound is a row in SOUNDS: frequency, length in seconds, wave
// shape, and volume. play() looks the row up by name and rings it.
const SOUNDS = {
  hit: [180, 0.09, 'square', 0.09],
  block: [320, 0.05, 'triangle', 0.06],
  jump: [520, 0.08, 'sine', 0.05],
  fireball: [240, 0.18, 'sawtooth', 0.06],
  ko: [90, 0.5, 'sawtooth', 0.12],
  round: [660, 0.12, 'square', 0.07],
};

export function createAudio() {
  let context = null;
  let muted = false;

  function audioContext() {
    if (context) return context;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      context = new Ctor();
    } catch {
      context = null;
    }
    return context;
  }

  function ring(freq, length, wave, volume) {
    const ctx = audioContext();
    if (!ctx || muted) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume();
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = wave;
      osc.frequency.value = freq;
      amp.gain.setValueAtTime(volume, ctx.currentTime);
      amp.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + length);
      osc.connect(amp);
      amp.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + length);
    } catch {
      // Audio is decoration; never let it break the game.
    }
  }

  function play(name) {
    const row = SOUNDS[name];
    if (row) ring(row[0], row[1], row[2], row[3]);
  }

  return {
    unlock() { audioContext(); },
    hit() { play('hit'); },
    block() { play('block'); },
    jump() { play('jump'); },
    fireball() { play('fireball'); },
    ko() { play('ko'); },
    round() { play('round'); },
    toggleMute() { muted = !muted; return muted; },
  };
}
