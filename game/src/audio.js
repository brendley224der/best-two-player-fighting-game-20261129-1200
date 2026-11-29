// Tiny WebAudio blips for hits, blocks, fireballs and K.O.s. No audio
// files: every sound is a single oscillator. The context is created on
// the first user gesture; if the browser refuses audio, the game simply
// plays on silently.
export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      context = null;
    }
    return context;
  }

  function blip(frequency, duration, type, gain) {
    const ctx = ensure();
    if (!ctx || muted) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume();
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = type || 'square';
      osc.frequency.value = frequency;
      amp.gain.setValueAtTime(gain || 0.08, ctx.currentTime);
      amp.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      osc.connect(amp);
      amp.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    } catch {
      // Audio is decoration; never let it break the game.
    }
  }

  return {
    unlock() { ensure(); },
    hit() { blip(180, 0.09, 'square', 0.09); },
    block() { blip(320, 0.05, 'triangle', 0.06); },
    jump() { blip(520, 0.08, 'sine', 0.05); },
    fireball() { blip(240, 0.18, 'sawtooth', 0.06); },
    ko() { blip(90, 0.5, 'sawtooth', 0.12); },
    round() { blip(660, 0.12, 'square', 0.07); },
    toggleMute() { muted = !muted; return muted; },
  };
}
