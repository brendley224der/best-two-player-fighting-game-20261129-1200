// Synthesized sound effects: hits, blocks, fireballs and K.O.s, each one
// a single WebAudio oscillator — no audio files. The context is created on
// the first user gesture; if the browser refuses audio, the game simply
// plays on silently.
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

  function tone(freq, length, wave, volume) {
    const ctx = audioContext();
    if (!ctx || muted) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume();
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = wave || 'square';
      osc.frequency.value = freq;
      amp.gain.setValueAtTime(volume || 0.08, ctx.currentTime);
      amp.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + length);
      osc.connect(amp);
      amp.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + length);
    } catch {
      // Audio is decoration; never let it break the game.
    }
  }

  return {
    unlock() { audioContext(); },
    hit() { tone(180, 0.09, 'square', 0.09); },
    block() { tone(320, 0.05, 'triangle', 0.06); },
    jump() { tone(520, 0.08, 'sine', 0.05); },
    fireball() { tone(240, 0.18, 'sawtooth', 0.06); },
    ko() { tone(90, 0.5, 'sawtooth', 0.12); },
    round() { tone(660, 0.12, 'square', 0.07); },
    toggleMute() { muted = !muted; return muted; },
  };
}
