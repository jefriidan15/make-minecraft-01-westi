// Every sound in EMBERDEEP is synthesized at runtime with WebAudio: filtered noise for picks and
// footsteps, sine partials for crystal chimes and the win arpeggio, a metallic ring for the forge,
// and a low bubbling loop for the lava tide. No audio file is loaded.

import { Rng } from './rng.js';

export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.bubbleGain = null;
    this.droneGain = null;
    this.noise = null;
    this.rng = new Rng(99173);
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    const ctx = new Ctx();
    this.ctx = ctx;
    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.62;
    master.connect(ctx.destination);
    this.master = master;
    const len = Math.floor(ctx.sampleRate * 2);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = this.rng.float(-1, 1);
    this.noise = buffer;
    this.startAmbience();
    return ctx;
  }

  startAmbience() {
    const ctx = this.ctx;
    if (!ctx || this.bubbleGain) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 190;
    band.Q.value = 1.4;
    const bubble = ctx.createGain();
    bubble.gain.value = 0.035;
    src.connect(band).connect(bubble).connect(this.master);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.41;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.026;
    lfo.connect(lfoGain).connect(bubble.gain);
    src.start();
    lfo.start();
    this.bubbleGain = bubble;

    const drone = ctx.createOscillator();
    drone.type = 'sawtooth';
    drone.frequency.value = 41;
    const dFilter = ctx.createBiquadFilter();
    dFilter.type = 'lowpass';
    dFilter.frequency.value = 120;
    const dGain = ctx.createGain();
    dGain.gain.value = 0.026;
    drone.connect(dFilter).connect(dGain).connect(this.master);
    drone.start();
    this.droneGain = dGain;
  }

  setTide(mix) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (this.bubbleGain) this.bubbleGain.gain.setTargetAtTime(0.025 + mix * 0.09, t, 0.4);
    if (this.droneGain) this.droneGain.gain.setTargetAtTime(0.02 + mix * 0.03, t, 0.6);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.62, this.ctx.currentTime, 0.05);
    return this.muted;
  }

  noiseBurst(duration, frequency, q, gain, type = 'bandpass') {
    const ctx = this.ctx;
    if (!ctx) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.8 + this.rng.float(0, 0.5);
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const env = ctx.createGain();
    const now = ctx.currentTime;
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), now + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(filter).connect(env).connect(this.master);
    src.start(now, this.rng.float(0, 1.4), duration + 0.02);
  }

  tone(freq, duration, gain, type = 'sine', delay = 0, endFreq = null) {
    const ctx = this.ctx;
    if (!ctx) return;
    const osc = ctx.createOscillator();
    osc.type = type;
    const now = ctx.currentTime + delay;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), now + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(env).connect(this.master);
    osc.start(now);
    osc.stop(now + duration + 0.05);
  }

  mine(hardness = 1) {
    if (!this.ctx) return;
    this.noiseBurst(0.12 + hardness * 0.03, 520 + 220 / hardness, 2.2, 0.12);
    this.tone(96 + this.rng.float(-12, 12), 0.09, 0.07, 'square');
  }

  crack(hardness = 1) {
    this.noiseBurst(0.24, 360, 1.4, 0.18);
    this.tone(62, 0.2, 0.1, 'triangle');
    if (hardness > 1.6) this.tone(180, 0.12, 0.04, 'square');
  }

  chime() {
    const notes = [1046, 1318, 1568, 2093];
    const n = notes[Math.floor(this.rng.next() * notes.length)];
    this.tone(n, 0.42, 0.09, 'sine');
    this.tone(n * 1.5, 0.28, 0.045, 'sine', 0.02);
    this.tone(n * 2.02, 0.18, 0.02, 'sine', 0.04);
  }

  place() {
    this.noiseBurst(0.14, 260, 1.1, 0.16);
    this.tone(120, 0.1, 0.08, 'triangle');
  }

  step() {
    this.noiseBurst(0.075, 340 + this.rng.float(-40, 40), 0.9, 0.045);
  }

  forge() {
    this.tone(1480, 0.5, 0.06, 'square', 0, 1380);
    this.tone(2210, 0.33, 0.035, 'sine', 0.01);
    this.noiseBurst(0.2, 2400, 1.6, 0.08);
    this.tone(220, 0.6, 0.05, 'triangle');
  }

  deny() {
    this.tone(180, 0.16, 0.07, 'square', 0, 120);
  }

  collapse() {
    this.tone(220, 0.9, 0.1, 'sawtooth', 0, 55);
    this.noiseBurst(0.8, 180, 0.8, 0.12, 'lowpass');
  }

  shard() {
    this.tone(880, 0.3, 0.08, 'sine');
    this.tone(1320, 0.45, 0.06, 'sine', 0.05);
    this.tone(1760, 0.6, 0.05, 'sine', 0.11);
    this.tone(2640, 0.7, 0.025, 'sine', 0.17);
  }

  win() {
    const seq = [523, 659, 784, 1046, 1318, 1568];
    seq.forEach((f, i) => {
      this.tone(f, 0.55, 0.09, 'triangle', i * 0.13);
      this.tone(f * 2, 0.4, 0.035, 'sine', i * 0.13 + 0.01);
    });
    this.tone(1046, 1.6, 0.07, 'sine', 0.8);
    this.tone(1568, 1.6, 0.05, 'sine', 0.8);
  }
}
