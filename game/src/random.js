// Seeded randomness: mulberry32 for choices the world makes once, and a lattice value-noise with
// fbm octaves for the shapes of the islands. The same seed always grows the same archipelago, which
// is what lets a screenshot be staged again and again.

export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A stable hash of whole coordinates, 0 to 1. */
export function hash3(x, y, z) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smooth(t) {
  return t * t * (3 - 2 * t);
}

/** Value noise over the x/z plane, seeded once, smooth between lattice points. */
export function createNoise2(random) {
  const size = 256;
  const table = new Float32Array(size * size);
  for (let i = 0; i < table.length; i += 1) table[i] = random();
  const at = (x, z) => table[((z & (size - 1)) * size + (x & (size - 1)))];
  return function noise(x, z) {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    const fx = smooth(x - ix);
    const fz = smooth(z - iz);
    const a = at(ix, iz);
    const b = at(ix + 1, iz);
    const c = at(ix, iz + 1);
    const d = at(ix + 1, iz + 1);
    return (a + (b - a) * fx) * (1 - fz) + (c + (d - c) * fx) * fz;
  };
}

/** Layered noise: broad shapes plus finer detail, kept in 0 to 1. */
export function createFbm(noise) {
  return function fbm(x, z, octaves = 4) {
    let sum = 0;
    let amp = 0.5;
    let scale = 1;
    let norm = 0;
    for (let i = 0; i < octaves; i += 1) {
      sum += noise(x * scale, z * scale) * amp;
      norm += amp;
      amp *= 0.5;
      scale *= 2.03;
    }
    return sum / norm;
  };
}
