// Sfx: every sound is synthesized with WebAudio (oscillator + noise), no audio files.
// The context is created on the first user gesture; in screenshot mode there is no
// gesture, so every call is guarded and silent there.

export function createSfx() {
  let ctx = null;
  let master = null;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.14;
      master.connect(ctx.destination);
    } catch {
      return null;
    }
    return ctx;
  }

  function tone(freq, dur, type, slideTo) {
    const c = ensure();
    if (!c) return;
    try {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, c.currentTime);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
      g.gain.setValueAtTime(0.9, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
      o.connect(g);
      g.connect(master);
      o.start();
      o.stop(c.currentTime + dur + 0.02);
    } catch { /* sound is decoration, never fatal */ }
  }

  function noise(dur, filterFreq) {
    const c = ensure();
    if (!c) return;
    try {
      const len = Math.floor(c.sampleRate * dur);
      const buf = c.createBuffer(1, len, c.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = c.createBufferSource();
      src.buffer = buf;
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = filterFreq || 800;
      const g = c.createGain();
      g.gain.value = 0.8;
      src.connect(f);
      f.connect(g);
      g.connect(master);
      src.start();
    } catch { /* sound is decoration, never fatal */ }
  }

  return {
    unlock() { ensure(); },
    scan() { tone(880, 0.35, 'sine', 1760); tone(1320, 0.2, 'sine', 1320); },
    pickup() { tone(660, 0.12, 'triangle', 990); },
    crystal() { tone(523, 0.3, 'sine'); setTimeout(() => tone(784, 0.3, 'sine'), 90); setTimeout(() => tone(1046, 0.4, 'sine'), 180); },
    discovery() { tone(392, 0.4, 'triangle'); setTimeout(() => tone(523, 0.4, 'triangle'), 120); setTimeout(() => tone(659, 0.5, 'triangle'), 240); },
    slingshot() { tone(220, 0.6, 'sawtooth', 880); },
    hit() { noise(0.25, 500); tone(120, 0.25, 'square', 60); },
    jump() { tone(330, 0.5, 'sine', 990); },
    win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.5, 'triangle'), i * 140)); },
    lose() { tone(330, 0.6, 'sawtooth', 110); },
  };
}
