// The twist: one slow sine wave that raises and lowers the whole sea between its low and high marks.
// Everything that is true of the water — which rock is dark, where the swimmer floats, whether a
// pearl is dry enough to take — is read from the level this returns.
import { SEA } from './config.js';

export function createTide() {
  return { time: 0, level: SEA.low, rising: true, turnIn: SEA.period / 2, horn: false };
}

/** Advance the tide by `dt` seconds; sets `horn` when the turn is now only `SEA.warn` away. */
export function updateTide(tide, dt) {
  const before = tide.turnIn;
  tide.time = (tide.time + dt) % SEA.period;
  const phase = tide.time / SEA.period;
  const s = (1 - Math.cos(phase * Math.PI * 2)) / 2;
  tide.level = SEA.low + (SEA.high - SEA.low) * s;
  tide.rising = phase < 0.5;
  tide.turnIn = (tide.rising ? 0.5 - phase : 1 - phase) * SEA.period;
  tide.horn = before > SEA.warn && tide.turnIn <= SEA.warn;
  return tide;
}

/** Put the tide at a chosen point of its cycle (0 low, 0.5 high), for a staged screenshot. */
export function setTide(tide, time) {
  tide.time = ((time % SEA.period) + SEA.period) % SEA.period;
  updateTide(tide, 0);
  tide.horn = false;
  return tide;
}

/** A short name for the water's moment, for the HUD. */
export function tideName(tide) {
  if (tide.turnIn < 0.9) return tide.rising ? 'HIGH TIDE' : 'LOW TIDE';
  return tide.rising ? 'RISING' : 'FALLING';
}
