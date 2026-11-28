// The lava tide: one slow, inescapable sine on a 45 second period. It starts at the low mark,
// reaches its peak halfway through, and returns. The whole cavern reads the same level.

import { TIDE_LOW, TIDE_HIGH, TIDE_PERIOD } from './palette.js';

export class Tide {
  constructor(startTime = 0) {
    this.time = startTime;
    this.level = TIDE_LOW;
    this.mix = 0;
    this.setTime(startTime);
  }

  setTime(time) {
    this.time = time;
    this.phase = ((time % TIDE_PERIOD) + TIDE_PERIOD) % TIDE_PERIOD;
    this.mix = 0.5 - 0.5 * Math.cos((this.phase / TIDE_PERIOD) * Math.PI * 2);
    this.level = TIDE_LOW + (TIDE_HIGH - TIDE_LOW) * this.mix;
    const half = TIDE_PERIOD / 2;
    this.secondsToPeak = this.mix > 0.9995 ? 0 : this.phase < half ? half - this.phase : TIDE_PERIOD - this.phase + half;
    this.rising = this.phase < half;
  }

  update(dt) {
    this.setTime(this.time + dt);
  }

  /** How far above the low mark the lava sits, 0..1. */
  fill() {
    return this.mix;
  }

  state() {
    if (this.mix > 0.985) return 'AT PEAK';
    if (this.mix < 0.015) return 'AT LOW MARK';
    return this.rising ? 'RISING' : 'FALLING';
  }

  nextPeakText() {
    return `${Math.max(0, Math.ceil(this.secondsToPeak))}s`;
  }
}
