// 3D value noise: deterministic, cheap, and shapeless enough to carve caverns that feel grown
// rather than gridded. fbm stacks octaves with halving amplitude.

import { hash3 } from './rng.js';

const fade = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

export function value3(x, y, z, salt) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const fx = fade(x - xi);
  const fy = fade(y - yi);
  const fz = fade(z - zi);
  const c000 = hash3(xi, yi, zi, salt);
  const c100 = hash3(xi + 1, yi, zi, salt);
  const c010 = hash3(xi, yi + 1, zi, salt);
  const c110 = hash3(xi + 1, yi + 1, zi, salt);
  const c001 = hash3(xi, yi, zi + 1, salt);
  const c101 = hash3(xi + 1, yi, zi + 1, salt);
  const c011 = hash3(xi, yi + 1, zi + 1, salt);
  const c111 = hash3(xi + 1, yi + 1, zi + 1, salt);
  const x00 = lerp(c000, c100, fx);
  const x10 = lerp(c010, c110, fx);
  const x01 = lerp(c001, c101, fx);
  const x11 = lerp(c011, c111, fx);
  return lerp(lerp(x00, x10, fy), lerp(x01, x11, fy), fz);
}

export function fbm3(x, y, z, octaves, salt) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let fx = x;
  let fy = y;
  let fz = z;
  for (let i = 0; i < octaves; i += 1) {
    sum += amp * value3(fx, fy, fz, salt + i * 101);
    norm += amp;
    amp *= 0.5;
    fx *= 2.02;
    fy *= 1.97;
    fz *= 2.03;
  }
  return sum / norm;
}

/** Ridged noise: folds value noise into sharp ridges, used for cave veins and ember cracks. */
export function ridge3(x, y, z, octaves, salt) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let fx = x;
  let fy = y;
  let fz = z;
  for (let i = 0; i < octaves; i += 1) {
    const v = 1 - Math.abs(value3(fx, fy, fz, salt + i * 37) * 2 - 1);
    sum += amp * v * v;
    norm += amp;
    amp *= 0.5;
    fx *= 2.11;
    fy *= 2.07;
    fz *= 2.05;
  }
  return sum / norm;
}
