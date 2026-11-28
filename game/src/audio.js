// Every sound Tidebound makes is synthesized here with WebAudio: a soft loop of surf, a thock for a
// block broken, a thunk for one placed, a chime for a pearl, a low horn when the tide is about to
// turn, a splash on breaking the surface and a short fanfare for the lighthouse.
// No audio files: the browser makes the noise and the tones.

export function createAudio() {
  let ctx = null;
  let master = null;
  let surf = null;
  let noise = null;

  function ensure() {
    if (!ctx) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function noiseBuffer() {
    if (noise) return noise;
    const seconds = 3;
    noise = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = noise.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i += 1) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2 + white * 0.15;
    }
    return noise;
  }

  function tone(freq, endFreq, duration, type, volume, delay = 0) {
    if (!ensure()) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + duration);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(volume, t0 + Math.min(0.02, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  function hiss(duration, from, to, volume, type = 'bandpass', delay = 0) {
    if (!ensure()) return;
    const t0 = ctx.currentTime + delay;
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer();
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(from, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, to), t0 + duration);
    filter.Q.value = 1.1;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(t0);
    source.stop(t0 + duration + 0.02);
  }

  /** The ever-present surf: filtered noise with a slow swell. */
  function startSurf() {
    if (!ensure() || surf) return;
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer();
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    const gain = ctx.createGain();
    gain.gain.value = 0.11;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.11;
    const depth = ctx.createGain();
    depth.gain.value = 0.055;
    lfo.connect(depth);
    depth.connect(gain.gain);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start();
    lfo.start();
    surf = { source, lfo };
  }

  return {
    unlock() {
      ensure();
    },
    startSurf,
    thock() {
      hiss(0.075, 1100, 220, 0.22, 'lowpass');
      tone(180, 70, 0.12, 'triangle', 0.16);
    },
    thunk() {
      tone(140, 82, 0.2, 'sine', 0.24);
      hiss(0.06, 700, 200, 0.1, 'lowpass');
    },
    chime() {
      tone(880, 880, 0.5, 'sine', 0.18);
      tone(1320, 1320, 0.7, 'sine', 0.1, 0.04);
      tone(1760, 1760, 0.55, 'sine', 0.06, 0.09);
    },
    horn() {
      tone(74, 72, 1.5, 'sawtooth', 0.11);
      tone(111, 108, 1.4, 'sawtooth', 0.07, 0.03);
      hiss(1.1, 300, 160, 0.05, 'lowpass');
    },
    splash() {
      hiss(0.4, 1800, 380, 0.22, 'bandpass');
      tone(220, 90, 0.22, 'sine', 0.08);
    },
    drown() {
      hiss(0.9, 900, 120, 0.16, 'lowpass');
      tone(150, 55, 0.9, 'sine', 0.12);
    },
    fanfare() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => tone(freq, freq, 0.55, 'triangle', 0.16, i * 0.15));
      tone(1567.98, 1567.98, 1.1, 'sine', 0.08, 0.6);
    },
  };
}
