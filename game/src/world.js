// The archipelago itself: a seeded height field of several sand islands over shallow tidal flats,
// filled with sand, clay, reef stone and coral; two tide pools; a flooded stone grotto; a spire with a
// high ledge; the summit shrine and its lighthouse; palms, shells and the six pearls. Also the voxel
// read/write a run needs: solid tests, the block under the sky, a raycast for mining and placing.
import {
  AIR, BEACON, BLOCKS, CLAY, CORAL, DEEPROCK, EMBER, LEAF, PEARLBED, SAND, SEA, SHELL, STONE, WOOD, WORLD,
} from './config.js';
import { createFbm, createNoise2, createRandom, hash3 } from './random.js';

/** The islands, as a centre, a radius and the height their middle rises by. */
const ISLANDS = [
  { cx: 50, cz: 48, r: 27, peak: 13.4 }, // the tall island, its summit holding the shrine
  { cx: 21, cz: 70, r: 12.5, peak: 5.6 },
  { cx: 76, cz: 23, r: 13, peak: 6.2 },
  { cx: 24, cz: 22, r: 9.5, peak: 3.6 },
];

export const CHUNK = WORLD.chunk;

export function createWorld(seed) {
  const sx = WORLD.x;
  const sy = WORLD.y;
  const sz = WORLD.z;
  const cells = new Uint8Array(sx * sy * sz);
  const heights = new Int16Array(sx * sz);

  let rng = createRandom(seed);
  let fbm = createFbm(createNoise2(rng));
  const features = {
    pearls: [],
    shrine: { x: 0, y: 0, z: 0 },
    lighthouse: { x: 0, y: 0, z: 0, top: 0 },
    pools: [],
    grotto: { x: 0, y: 0, z: 0, floor: 0 },
    spire: { x: 0, y: 0, z: 0 },
    spawn: { x: 0, y: 0, z: 0, yaw: 0 },
    summit: 0,
  };

  const index = (x, y, z) => (y * sz + z) * sx + x;
  const inside = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < sx && y < sy && z < sz;

  function get(x, y, z) {
    if (x < 0 || z < 0 || x >= sx || z >= sz || y < 0) return DEEPROCK;
    if (y >= sy) return AIR;
    return cells[index(x, y, z)];
  }
  function set(x, y, z, id) {
    if (inside(x, y, z)) cells[index(x, y, z)] = id;
  }
  function solid(x, y, z) {
    return BLOCKS[get(Math.floor(x), Math.floor(y), Math.floor(z))].solid;
  }
  function top(x, z) {
    for (let y = sy - 1; y >= 0; y -= 1) if (BLOCKS[get(x, y, z)].solid) return y;
    return 0;
  }

  function islandHeight(x, z) {
    let h = 8.9 + fbm(x * 0.055, z * 0.055, 3) * 2.0;
    for (const island of ISLANDS) {
      const d = Math.hypot(x - island.cx, z - island.cz) / island.r;
      if (d >= 1) continue;
      const fall = Math.pow(1 - d, 1.25);
      h += island.peak * fall;
      h += (fbm(x * 0.14 + island.cx * 3, z * 0.14 + island.cz * 5, 3) - 0.5) * 3.0 * fall;
    }
    return h;
  }

  /** The block a column's top cell gets, by its height and a little noise. */
  function surfaceBlock(x, z, h) {
    const n = fbm(x * 0.16 + 41, z * 0.16 + 17, 3);
    if (h <= 10.2) {
      if (n > 0.66 && h >= 8.6) return CORAL;
      if (n < 0.3) return PEARLBED;
      return SAND;
    }
    if (h <= 13.7) return n > 0.82 ? SHELL : SAND;
    if (h <= 16.8) return n > 0.62 ? SAND : CLAY;
    return n > 0.7 ? CLAY : STONE;
  }

  function fillTerrain() {
    for (let z = 0; z < sz; z += 1) {
      for (let x = 0; x < sx; x += 1) {
        const h = Math.max(4, Math.min(sy - 6, Math.round(islandHeight(x, z))));
        heights[z * sx + x] = h;
        for (let y = 0; y <= h; y += 1) {
          const depth = h - y;
          let id;
          if (y === 0) id = DEEPROCK;
          else if (depth === 0) id = surfaceBlock(x, z, h);
          else if (depth <= 2) id = h <= 13.7 ? SAND : h <= 16.8 ? CLAY : STONE;
          else if (y < 4) id = DEEPROCK;
          else id = STONE;
          set(x, y, z, id);
        }
      }
    }
  }

  /** A flat beach cell of the given heights near a point, searching outward. */
  function flatSpot(cx, cz, minH, maxH, radius = 14) {
    for (let r = 0; r <= radius; r += 1) {
      for (let a = 0; a < 24; a += 1) {
        const angle = (a / 24) * Math.PI * 2;
        const x = Math.round(cx + Math.cos(angle) * r);
        const z = Math.round(cz + Math.sin(angle) * r);
        if (x < 3 || z < 3 || x >= sx - 3 || z >= sz - 3) continue;
        const h = top(x, z);
        if (h < minH || h > maxH) continue;
        let flat = true;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (Math.abs(top(x + dx, z + dz) - h) > 1) flat = false;
        if (flat) return { x, z, h };
      }
    }
    return null;
  }

  /** Cut a shallow basin into the sand: dry at low tide, deep enough to swim in at high tide. */
  function carvePool(cx, cz) {
    const floor = SEA.low + 0.6; // top of the basin floor sits at 11.6
    const radius = 3.1;
    for (let dz = -5; dz <= 5; dz += 1) {
      for (let dx = -5; dx <= 5; dx += 1) {
        const x = cx + dx;
        const z = cz + dz;
        const d = Math.hypot(dx, dz);
        if (d <= radius) {
          const f = Math.round(floor - (d > radius - 1.1 ? 0.5 : 0));
          for (let y = f; y < sy; y += 1) set(x, y, z, AIR);
          set(x, f, d < 1.5 ? PEARLBED : SAND);
          set(x, f - 1, SAND);
          set(x, f - 2, CLAY);
          heights[z * sx + x] = f;
        } else if (d <= radius + 1.15) {
          const t = top(x, z);
          if (t < Math.round(floor) + 1) {
            // A rim of coral and shell heads marks the pool from the sand.
            set(x, t + 1, hash3(x, 3, z) < 0.34 ? CORAL : hash3(x, 9, z) < 0.16 ? SHELL : SAND);
            heights[z * sx + x] = t + 1;
          }
        }
      }
    }
    features.pools.push({ x: cx, z: cz, floor: Math.round(floor) });
    return Math.round(floor);
  }

  /** A stone dome on the shore with a mouth to the sea, dry at low tide and flooded at high tide. */
  function buildGrotto(cx, cz, mouthAngle) {
    const floor = SEA.low + 0.8; // 10.8, its top at 11.8: dry at the low mark
    const f = Math.round(floor);
    const r = 4.4;
    // Clear the room and lay its floor.
    for (let dz = -7; dz <= 7; dz += 1) {
      for (let dx = -7; dx <= 7; dx += 1) {
        const d = Math.hypot(dx, dz);
        const x = cx + dx;
        const z = cz + dz;
        if (d <= r) {
          for (let y = f; y <= f + 5; y += 1) set(x, y, z, AIR);
          set(x, f, d < 1.8 ? PEARLBED : d < 3 ? CORAL : SAND);
          for (let y = f - 3; y < f; y += 1) set(x, y, z, SAND);
        } else if (d <= r + 1.4) {
          for (let y = f - 2; y <= f + 5; y += 1) set(x, y, z, y < f ? SAND : STONE);
          heights[z * sx + x] = f + 5;
        }
      }
    }
    // Roof: a stone lid with coral on top.
    for (let dz = -6; dz <= 6; dz += 1) {
      for (let dx = -6; dx <= 6; dx += 1) {
        const d = Math.hypot(dx, dz);
        if (d > r + 1.4) continue;
        for (let y = f + 5; y <= f + 6; y += 1) set(cx + dx, y, cz + dz, STONE);
        if (hash3(cx + dx, f + 6, cz + dz) < 0.18) set(cx + dx, f + 7, cz + dz, CORAL);
      }
    }
    // The mouth: a two-wide arch on the side facing the water.
    const mx = Math.round(Math.cos(mouthAngle));
    const mz = Math.round(Math.sin(mouthAngle));
    for (let step = Math.round(r) - 1; step <= Math.round(r) + 4; step += 1) {
      for (let side = -1; side <= 1; side += 1) {
        const x = cx + mx * step - mz * side;
        const z = cz + mz * step + mx * side;
        for (let y = f; y <= f + 2; y += 1) set(x, y, z, AIR);
        set(x, f - 1, z, SAND);
      }
    }
    features.grotto = { x: cx, z: cz, floor: f };
    heights[cz * sx + cx] = f;
    return f;
  }

  /** A reef-stone spire with a ledge five blocks above the reef: the pearl up there wants building up to. */
  function buildSpire(cx, cz) {
    const base = top(cx, cz);
    const platform = base + 5;
    for (let dz = -2; dz <= 2; dz += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        const d = Math.max(Math.abs(dx), Math.abs(dz));
        const x = cx + dx;
        const z = cz + dz;
        if (d <= 1) {
          for (let y = base + 1; y <= platform; y += 1) set(x, y, z, STONE);
        }
        if (d <= 2) {
          set(x, platform, z, STONE);
          set(x, platform - 1, z, d === 1 ? STONE : CLAY);
        }
      }
    }
    set(cx, platform + 1, cz, CORAL);
    features.spire = { x: cx, y: platform, z: cz };
    return platform;
  }

  /** The shrine on the summit: a paved plaza, a ring of shrine stones, an altar, and the lighthouse. */
  function buildShrine(cx, cz) {
    let summit = 0;
    for (let dz = -7; dz <= 7; dz += 1) for (let dx = -7; dx <= 7; dx += 1) summit = Math.max(summit, top(cx + dx, cz + dz));
    for (let dz = -7; dz <= 7; dz += 1) {
      for (let dx = -7; dx <= 7; dx += 1) {
        const x = cx + dx;
        const z = cz + dz;
        const d = Math.hypot(dx, dz);
        for (let y = summit - 1; y <= summit; y += 1) set(x, y, z, y === summit ? (d <= 5.4 ? BEACON : CLAY) : STONE);
        for (let y = summit + 1; y <= summit + 13; y += 1) set(x, y, z, AIR);
        heights[z * sx + x] = summit;
      }
    }
    // A ring of short shrine pillars around the altar, with a gap on the seaward side.
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      const x = Math.round(cx + Math.cos(a) * 3.9);
      const z = Math.round(cz + Math.sin(a) * 3.9);
      set(x, summit + 1, z, BEACON);
      if (i % 2 === 0) set(x, summit + 2, z, BEACON);
    }
    set(cx, summit + 1, cz, BEACON);
    set(cx, summit + 2, cz, EMBER);

    // The lighthouse: a banded stone tower, a wide gallery, and a glowing lamp room under a roof.
    const lx = cx + 6;
    const lz = cz - 4;
    const baseY = summit + 1;
    for (let y = baseY; y <= baseY + 7; y += 1) {
      for (let dz = -1; dz <= 1; dz += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const id = y === baseY + 4 ? BEACON : y === baseY + 7 ? CLAY : STONE;
          set(lx + dx, y, lz + dz, id);
        }
      }
    }
    for (let dz = -2; dz <= 2; dz += 1) for (let dx = -2; dx <= 2; dx += 1) set(lx + dx, baseY + 8, lz + dz, BEACON);
    for (let dz = -1; dz <= 1; dz += 1) for (let dx = -1; dx <= 1; dx += 1) set(lx + dx, baseY + 9, lz + dz, EMBER);
    for (let dz = -1; dz <= 1; dz += 1) for (let dx = -1; dx <= 1; dx += 1) set(lx + dx, baseY + 10, lz + dz, STONE);
    set(lx, baseY + 11, lz, EMBER);
    features.shrine = { x: cx, y: summit + 1, z: cz };
    features.lighthouse = { x: lx + 0.5, y: baseY + 9, z: lz + 0.5, top: baseY + 9 };
    features.summit = summit;
    return summit;
  }

  /** A palm: a leaning trunk of wood and a crown of fronds. */
  function plantPalm(x, z) {
    const base = top(x, z) + 1;
    const height = 4 + Math.floor(rng() * 3);
    const leanX = rng() < 0.5 ? 1 : -1;
    let tx = x;
    let tz = z;
    for (let i = 0; i < height; i += 1) {
      if (i === Math.floor(height / 2)) tx += leanX;
      set(tx, base + i, tz, WOOD);
    }
    const crown = base + height;
    set(tx, crown, tz, LEAF);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      set(tx + dx, crown - (Math.abs(dx) + Math.abs(dz) > 1 ? 1 : 0), tz + dz, LEAF);
    }
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) set(tx + dx, crown - 2, tz + dz, LEAF);
  }

  function addPearl(x, y, z, kind) {
    if (get(x, y, z) !== AIR) set(x, y, z, AIR);
    features.pearls.push({ x: x + 0.5, y: y + 0.55, z: z + 0.5, taken: false, kind });
  }

  /** Whether a point is far enough from every feature that a palm will not grow through it. */
  function clearOfFeatures(x, z, pad) {
    for (const p of features.pearls) if (Math.hypot(p.x - x, p.z - z) < pad) return false;
    for (const p of features.pools) if (Math.hypot(p.x - x, p.z - z) < pad + 3) return false;
    const g = features.grotto;
    if (Math.hypot(g.x - x, g.z - z) < pad + 6) return false;
    const s = features.spire;
    if (Math.hypot(s.x - x, s.z - z) < pad + 3) return false;
    const sh = features.shrine;
    if (Math.hypot(sh.x - x, sh.z - z) < pad + 6) return false;
    return true;
  }

  function generate() {
    rng = createRandom(seed);
    fbm = createFbm(createNoise2(rng));
    cells.fill(AIR);
    features.pearls.length = 0;
    features.pools.length = 0;

    fillTerrain();

    // Two tide pools on the middle island and on the north-east one.
    const poolA = flatSpot(21, 70, 11, 13, 12) ?? { x: 21, z: 62 };
    const floorA = carvePool(poolA.x, poolA.z);
    const poolB = flatSpot(76, 23, 11, 13, 12) ?? { x: 70, z: 24 };
    const floorB = carvePool(poolB.x, poolB.z);

    // The grotto on the tall island's seaward flank, its mouth turned out to sea.
    const grottoSpot = flatSpot(50, 48, 11, 13, 26) ?? { x: 40, z: 66 };
    let mouth = Math.atan2(grottoSpot.z - 48, grottoSpot.x - 50);
    if (!Number.isFinite(mouth)) mouth = 0;
    const grottoFloor = buildGrotto(grottoSpot.x, grottoSpot.z, mouth);

    // The spire on the tall island's high ground.
    const spireSpot = flatSpot(50, 48, 15, 19, 12) ?? { x: 55, z: 52 };
    const ledge = buildSpire(spireSpot.x, spireSpot.z);

    // The shrine on the summit of the tall island.
    let cx = 50;
    let cz = 48;
    let best = 0;
    for (let dz = -8; dz <= 8; dz += 1) {
      for (let dx = -8; dx <= 8; dx += 1) {
        const h = top(cx + dx, cz + dz);
        if (h > best) {
          best = h;
          cx = 50 + dx;
          cz = 48 + dz;
        }
      }
    }
    buildShrine(cx, cz);

    // Palms on the dry sand, kept clear of the shrine, pools, grotto and spire.
    let palms = 0;
    for (let z = 4; z < sz - 4 && palms < 34; z += 2) {
      for (let x = 4; x < sx - 4 && palms < 34; x += 2) {
        const h = top(x, z);
        if (h < 13 || h > 16) continue;
        if (hash3(x, h, z) > 0.055) continue;
        if (!clearOfFeatures(x, z, 3)) continue;
        plantPalm(x, z);
        palms += 1;
      }
    }

    // Shells and coral rubble along the beaches, and coral heads on the tidal flats.
    for (let z = 2; z < sz - 2; z += 1) {
      for (let x = 2; x < sx - 2; x += 1) {
        const h = top(x, z);
        const roll = hash3(x, 7, z);
        if (h >= 12 && h <= 14 && roll > 0.985 && get(x, h, z) === SAND) set(x, h, z, SHELL);
        if (h >= 8 && h <= 10 && roll > 0.93 && get(x, h, z) === SAND) {
          set(x, h, z, CORAL);
          if (roll > 0.985) set(x, h + 1, z, CORAL);
        }
      }
    }

    // The six pearls: two on the beaches, two in the tide pools, one in the grotto, one on the ledge.
    const beachA = flatSpot(50, 48, 12, 13, 20) ?? { x: 60, z: 60, h: 13 };
    addPearl(beachA.x, top(beachA.x, beachA.z) + 1, beachA.z, 'beach');
    const beachB = flatSpot(76, 23, 12, 13, 12) ?? { x: 80, z: 28, h: 13 };
    addPearl(beachB.x, top(beachB.x, beachB.z) + 1, beachB.z, 'beach');
    addPearl(features.pools[0].x, floorA + 1, features.pools[0].z, 'pool');
    addPearl(features.pools[1].x, floorB + 1, features.pools[1].z, 'pool');
    addPearl(features.grotto.x, grottoFloor + 1, features.grotto.z, 'grotto');
    addPearl(features.spire.x, ledge + 1, features.spire.z, 'ledge');

    // The player starts on the tall island's beach looking out over the tidal flats.
    const spawn = flatSpot(50, 48, 12, 13, 22) ?? { x: 50, z: 68, h: 13 };
    features.spawn = {
      x: spawn.x + 0.5,
      y: top(spawn.x, spawn.z) + 1.02,
      z: spawn.z + 0.5,
      yaw: Math.atan2(spawn.x - 50, spawn.z - 48) + Math.PI,
    };
    return features;
  }

  /** The first solid voxel a ray meets, with the face it entered by; null within `max` blocks. */
  function raycast(ox, oy, oz, dx, dy, dz, max) {
    let x = Math.floor(ox);
    let y = Math.floor(oy);
    let z = Math.floor(oz);
    const stepX = dx > 0 ? 1 : -1;
    const stepY = dy > 0 ? 1 : -1;
    const stepZ = dz > 0 ? 1 : -1;
    const tDeltaX = Math.abs(1 / (dx || 1e-9));
    const tDeltaY = Math.abs(1 / (dy || 1e-9));
    const tDeltaZ = Math.abs(1 / (dz || 1e-9));
    let tMaxX = ((dx > 0 ? x + 1 - ox : ox - x) || 1e-9) * tDeltaX;
    let tMaxY = ((dy > 0 ? y + 1 - oy : oy - y) || 1e-9) * tDeltaY;
    let tMaxZ = ((dz > 0 ? z + 1 - oz : oz - z) || 1e-9) * tDeltaZ;
    let nx = 0;
    let ny = 0;
    let nz = 0;
    let t = 0;
    while (t <= max) {
      const id = get(x, y, z);
      if (BLOCKS[id].solid) return { x, y, z, nx, ny, nz, id, distance: t };
      if (tMaxX < tMaxY && tMaxX < tMaxZ) {
        x += stepX;
        t = tMaxX;
        tMaxX += tDeltaX;
        nx = -stepX;
        ny = 0;
        nz = 0;
      } else if (tMaxY < tMaxZ) {
        y += stepY;
        t = tMaxY;
        tMaxY += tDeltaY;
        nx = 0;
        ny = -stepY;
        nz = 0;
      } else {
        z += stepZ;
        t = tMaxZ;
        tMaxZ += tDeltaZ;
        nx = 0;
        ny = 0;
        nz = -stepZ;
      }
    }
    return null;
  }

  function mine(x, y, z) {
    const id = get(x, y, z);
    if (id === AIR || id === BEACON || id === EMBER) return AIR;
    set(x, y, z, AIR);
    return id;
  }

  function place(x, y, z, id) {
    if (get(x, y, z) !== AIR) return false;
    set(x, y, z, id);
    return true;
  }

  generate();
  return {
    width: sx,
    depth: sz,
    height: sy,
    cells,
    features,
    generate,
    get,
    set,
    solid,
    top,
    raycast,
    mine,
    place,
  };
}
