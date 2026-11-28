// Cavern generation: one deterministic 96 x 48 x 96 voxel world, carved by fbm value noise plus a
// spiral descent, then furnished with a camp chamber at the top and the Ember Heart shrine at the
// bottom. Also owns the voxel storage and the glow-light index the renderer reads.

import { fbm3, ridge3 } from './noise3.js';
import { hash3, Rng } from './rng.js';
import {
  AIR,
  BASALT,
  STONE,
  OBSIDIAN,
  EMBERSTONE,
  CRYSTAL,
  LAVA,
  ORE,
  SHARD,
  BRICK,
  FORGE,
  HEART,
  VENT,
  MOSS,
  BLOCKS,
} from './palette.js';

export const WORLD_W = 96;
export const WORLD_H = 48;
export const WORLD_D = 96;
export const CHUNK = 16;

export const CAMP = { x: 48.5, y: 37, z: 53.5 };
export const CAMP_CENTER = { x: 48.5, y: 37, z: 48.5 };
export const HEART_POS = { x: 48, y: 13, z: 48 };
export const FORGE_POS = { x: 48, y: 37, z: 43 };

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const glowKey = (x, y, z) => `${x},${y},${z}`;

export class World {
  constructor(seed = 1337) {
    this.seed = seed >>> 0;
    this.w = WORLD_W;
    this.h = WORLD_H;
    this.d = WORLD_D;
    this.data = new Uint8Array(this.w * this.h * this.d);
    this.glow = [];
    this.glowIndex = new Map();
    this.crystalCells = [];
    this.shardCells = [];
    this.spawn = { ...CAMP };
    this.dirtyChunks = new Set();
  }

  idx(x, y, z) {
    return (y * this.d + z) * this.w + x;
  }

  inside(x, y, z) {
    return x >= 0 && y >= 0 && z >= 0 && x < this.w && y < this.h && z < this.d;
  }

  get(x, y, z) {
    if (!this.inside(x, y, z)) return y >= this.h ? AIR : OBSIDIAN;
    return this.data[this.idx(x, y, z)];
  }

  isSolid(x, y, z) {
    return this.get(x, y, z) !== AIR;
  }

  rawSet(x, y, z, id) {
    if (!this.inside(x, y, z)) return;
    this.data[this.idx(x, y, z)] = id;
  }

  setBlock(x, y, z, id) {
    if (!this.inside(x, y, z)) return false;
    const i = this.idx(x, y, z);
    const old = this.data[i];
    if (old === id) return false;
    this.data[i] = id;
    this.unregisterGlow(x, y, z);
    if (id !== AIR) this.registerGlow(x, y, z, id);
    this.markDirtyAround(x, y, z);
    return true;
  }

  markDirtyAround(x, y, z) {
    const cx = Math.floor(x / CHUNK);
    const cy = Math.floor(y / CHUNK);
    const cz = Math.floor(z / CHUNK);
    const lx = x % CHUNK;
    const ly = y % CHUNK;
    const lz = z % CHUNK;
    this.dirtyChunks.add(`${cx},${cy},${cz}`);
    if (lx === 0 && cx > 0) this.dirtyChunks.add(`${cx - 1},${cy},${cz}`);
    if (lx === CHUNK - 1) this.dirtyChunks.add(`${cx + 1},${cy},${cz}`);
    if (ly === 0 && cy > 0) this.dirtyChunks.add(`${cx},${cy - 1},${cz}`);
    if (ly === CHUNK - 1) this.dirtyChunks.add(`${cx},${cy + 1},${cz}`);
    if (lz === 0 && cz > 0) this.dirtyChunks.add(`${cx},${cy},${cz - 1}`);
    if (lz === CHUNK - 1) this.dirtyChunks.add(`${cx},${cy},${cz + 1}`);
  }

  registerGlow(x, y, z, id) {
    const def = BLOCKS[id];
    if (!def || !def.glow) return;
    const key = glowKey(x, y, z);
    if (this.glowIndex.has(key)) return;
    this.glowIndex.set(key, this.glow.length);
    this.glow.push({
      x: x + 0.5,
      y: y + 0.5,
      z: z + 0.5,
      r: def.glow[0],
      g: def.glow[1],
      b: def.glow[2],
      radius: def.radius,
      id,
    });
  }

  unregisterGlow(x, y, z) {
    const key = glowKey(x, y, z);
    const at = this.glowIndex.get(key);
    if (at === undefined) return;
    this.glow[at] = null;
    this.glowIndex.delete(key);
    this.crystalCells = this.crystalCells.filter((c) => !(c.x === x && c.y === y && c.z === z));
    this.shardCells = this.shardCells.filter((c) => !(c.x === x && c.y === y && c.z === z));
  }

  addCrystalCell(x, y, z) {
    if (!this.crystalCells.some((c) => c.x === x && c.y === y && c.z === z)) this.crystalCells.push({ x, y, z });
  }

  rebuildGlowIndex() {
    this.glow = [];
    this.glowIndex.clear();
    this.crystalCells = [];
    this.shardCells = [];
    for (let y = 0; y < this.h; y += 1) {
      for (let z = 0; z < this.d; z += 1) {
        for (let x = 0; x < this.w; x += 1) {
          const id = this.data[this.idx(x, y, z)];
          if (id === CRYSTAL) this.crystalCells.push({ x, y, z });
          if (id === SHARD) this.shardCells.push({ x, y, z });
          this.registerGlow(x, y, z, id);
        }
      }
    }
  }

  carveSphere(cx, cy, cz, radius) {
    const r = Math.ceil(radius);
    const x0 = Math.max(2, Math.floor(cx) - r);
    const x1 = Math.min(this.w - 3, Math.ceil(cx) + r);
    const y0 = Math.max(2, Math.floor(cy) - r);
    const y1 = Math.min(this.h - 3, Math.ceil(cy) + r);
    const z0 = Math.max(2, Math.floor(cz) - r);
    const z1 = Math.min(this.d - 3, Math.ceil(cz) + r);
    const rr = radius * radius;
    for (let y = y0; y <= y1; y += 1) {
      for (let z = z0; z <= z1; z += 1) {
        for (let x = x0; x <= x1; x += 1) {
          const dx = x + 0.5 - cx;
          const dy = y + 0.5 - cy;
          const dz = z + 0.5 - cz;
          if (dx * dx + dy * dy + dz * dz <= rr) this.rawSet(x, y, z, AIR);
        }
      }
    }
  }

  carveEllipsoid(cx, cy, cz, rx, ry, rz, minY = 0) {
    const x0 = Math.max(2, Math.floor(cx - rx));
    const x1 = Math.min(this.w - 3, Math.ceil(cx + rx));
    const y0 = Math.max(Math.max(2, minY), Math.floor(cy - ry));
    const y1 = Math.min(this.h - 4, Math.ceil(cy + ry));
    const z0 = Math.max(2, Math.floor(cz - rz));
    const z1 = Math.min(this.d - 3, Math.ceil(cz + rz));
    for (let y = y0; y <= y1; y += 1) {
      for (let z = z0; z <= z1; z += 1) {
        for (let x = x0; x <= x1; x += 1) {
          const nx = (x + 0.5 - cx) / rx;
          const ny = (y + 0.5 - cy) / ry;
          const nz = (z + 0.5 - cz) / rz;
          if (nx * nx + ny * ny + nz * nz <= 1) this.rawSet(x, y, z, AIR);
        }
      }
    }
  }

  carveCapsule(ax, ay, az, bx, by, bz, radius) {
    const steps = Math.max(2, Math.ceil(Math.hypot(bx - ax, by - ay, bz - az) / 1.4));
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      this.carveSphere(ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t, radius);
    }
  }

  generate() {
    this.seedRng = new Rng(this.seed);
    this.fillRockBed();
    this.carveCaverns();
    this.carveCamp();
    this.carveHeartShrine();
    this.carveSpiral();
    this.carveBranches();
    this.fillLavaFloor();
    this.buildCamp();
    this.buildAltar();
    this.growSpikes();
    this.seedCrystalsAndOre();
    this.seedShards();
    this.rebuildGlowIndex();
    return this;
  }

  fillRockBed() {
    for (let y = 0; y < this.h; y += 1) {
      for (let z = 0; z < this.d; z += 1) {
        for (let x = 0; x < this.w; x += 1) {
          let id;
          if (x < 2 || x > this.w - 3 || z < 2 || z > this.d - 3 || y < 1 || y > this.h - 3) {
            id = OBSIDIAN;
          } else {
            const band = fbm3(x * 0.05, y * 0.11, z * 0.05, 2, this.seed + 11);
            const deep = y < 18;
            id = band > 0.52 ? STONE : BASALT;
            if (deep && band > 0.64) id = OBSIDIAN;
          }
          this.data[this.idx(x, y, z)] = id;
        }
      }
    }
  }

  carveCaverns() {
    for (let y = 4; y < this.h - 4; y += 1) {
      for (let z = 3; z < this.d - 3; z += 1) {
        for (let x = 3; x < this.w - 3; x += 1) {
          const n = fbm3(x * 0.075, y * 0.19, z * 0.075, 4, this.seed + 3);
          const veins = fbm3(x * 0.031 + 9, y * 0.07, z * 0.031, 2, this.seed + 71);
          const carve = n * 0.7 + veins * 0.3;
          const bias = y > 30 ? 0.025 : y < 7 ? 0.012 : 0;
          if (carve > 0.545 + bias) this.rawSet(x, y, z, AIR);
        }
      }
    }
  }

  carveCamp() {
    this.carveEllipsoid(48.5, 40.5, 48.5, 12.5, 6.8, 12.5, 37);
    this.carveCapsule(48.5, 38, 48.5, 60, 38, 17, 3.2);
  }

  carveHeartShrine() {
    this.carveEllipsoid(48.5, 10.5, 48.5, 15.5, 10.5, 15.5, 1);
  }

  spiralPoint(t) {
    const ang = -1.15 + t * Math.PI * 2.32;
    const rad = 30 - 21 * t;
    return {
      x: 48.5 + Math.cos(ang) * rad,
      y: 38 - 29 * t,
      z: 48.5 + Math.sin(ang) * rad,
    };
  }

  carveSpiral() {
    for (let i = 0; i <= 280; i += 1) {
      const p = this.spiralPoint(i / 280);
      const wobble = Math.sin(i * 0.21) * 0.55 + Math.sin(i * 0.07) * 0.35;
      this.carveSphere(p.x, p.y, p.z, 3.35 + wobble);
    }
  }

  carveBranches() {
    const rng = new Rng(this.seed ^ 0x9e3779b9);
    for (let i = 0; i < 7; i += 1) {
      const t = 0.12 + i * 0.115;
      const p = this.spiralPoint(t);
      const ang = i * 2.1 + 0.6;
      const dist = rng.float(9, 17);
      const cx = clamp(p.x + Math.cos(ang) * dist, 10, 86);
      const cz = clamp(p.z + Math.sin(ang) * dist, 10, 86);
      const cy = clamp(p.y + rng.float(-4, 5), 8, 33);
      this.carveEllipsoid(cx, cy, cz, rng.float(5, 8), rng.float(4, 6.5), rng.float(5, 8), 3);
      this.carveCapsule(p.x, p.y, p.z, cx, cy, cz, 2.9 + rng.float(0, 0.7));
    }
  }

  fillLavaFloor() {
    for (let y = 0; y <= 3; y += 1) {
      for (let z = 3; z < this.d - 3; z += 1) {
        for (let x = 3; x < this.w - 3; x += 1) {
          if (this.data[this.idx(x, y, z)] === AIR) this.data[this.idx(x, y, z)] = LAVA;
        }
      }
    }
    // A few molten shelves deep down, to make the descent read as a living furnace.
    for (let i = 0; i < 26; i += 1) {
      const a = i * 2.399;
      const x = Math.round(48 + Math.cos(a) * (10 + (i % 7) * 3));
      const z = Math.round(48 + Math.sin(a) * (10 + (i % 5) * 4));
      const y = 5 + (i % 3);
      if (this.get(x, y, z) === AIR) this.rawSet(x, y, z, LAVA);
    }
  }

  buildCamp() {
    // Raised ashbrick floor, rim, pillars, forge and a fire vent.
    for (let dz = -10; dz <= 10; dz += 1) {
      for (let dx = -10; dx <= 10; dx += 1) {
        const d = Math.hypot(dx, dz);
        const x = 48 + dx;
        const z = 48 + dz;
        if (d <= 9.4) {
          this.rawSet(x, 36, z, d > 8.1 ? BRICK : BASALT);
          this.rawSet(x, 35, z, STONE);
          for (let y = 37; y <= 44; y += 1) this.rawSet(x, y, z, AIR);
        } else if (d <= 10.6) {
          this.rawSet(x, 36, z, BRICK);
          this.rawSet(x, 37, z, AIR);
        }
      }
    }
    for (const [px, pz] of [[40, 40], [56, 40], [40, 56], [56, 56]]) {
      for (let y = 37; y <= 41; y += 1) this.rawSet(px, y, pz, BRICK);
      this.rawSet(px, 42, pz, CRYSTAL);
      this.rawSet(px - 1, 38, pz, MOSS);
      this.rawSet(px + 1, 39, pz, MOSS);
    }
    this.rawSet(48, 36, 43, BRICK);
    this.rawSet(48, 37, 43, FORGE);
    this.rawSet(48, 38, 43, VENT);
    this.rawSet(49, 37, 43, BRICK);
    this.rawSet(47, 37, 43, BRICK);
    this.rawSet(48, 37, 45, VENT);
    // A low bench and a couple of crystal lamps flanking the forge.
    this.rawSet(44, 37, 44, BRICK);
    this.rawSet(52, 37, 44, BRICK);
    this.rawSet(44, 38, 44, CRYSTAL);
    this.rawSet(52, 38, 44, CRYSTAL);
    // Carve a deliberate doorway to the spiral connector.
    this.carveCapsule(48.5, 38, 55, 60, 38, 20, 3.4);
  }

  buildAltar() {
    // Lava floor of the chamber, then a stepped obsidian ziggurat rising above the high tide mark.
    for (let dz = -15; dz <= 15; dz += 1) {
      for (let dx = -15; dx <= 15; dx += 1) {
        const x = 48 + dx;
        const z = 48 + dz;
        const d = Math.hypot(dx, dz);
        if (d > 15) continue;
        for (let y = 0; y <= 4; y += 1) this.rawSet(x, y, z, y <= 3 ? LAVA : AIR);
        for (let y = 5; y <= 19; y += 1) this.rawSet(x, y, z, AIR);
      }
    }
    const radii = [8.4, 7.4, 6.3, 5.1, 3.9, 2.7, 1.6];
    for (let i = 0; i < radii.length; i += 1) {
      const y = 5 + i;
      const r = radii[i];
      for (let dz = -9; dz <= 9; dz += 1) {
        for (let dx = -9; dx <= 9; dx += 1) {
          if (Math.hypot(dx, dz) <= r) {
            this.rawSet(48 + dx, y, 48 + dz, i % 2 === 0 ? OBSIDIAN : BASALT);
          }
        }
      }
      if (i < radii.length - 1) {
        const ring = radii[i + 1] + 0.75;
        for (let dz = -9; dz <= 9; dz += 1) {
          for (let dx = -9; dx <= 9; dx += 1) {
            const d = Math.hypot(dx, dz);
            if (d > radii[i + 1] - 0.5 && d <= ring && (dx + dz) % 2 === 0) {
              this.rawSet(48 + dx, y, 48 + dz, VENT);
            }
          }
        }
      }
    }
    // Four tall pillars around the altar.
    for (const [px, pz] of [[38, 38], [58, 38], [38, 58], [58, 58]]) {
      for (let y = 5; y <= 12; y += 1) {
        this.rawSet(px, y, pz, OBSIDIAN);
        if (y >= 9 && y <= 10) this.rawSet(px + 1, y, pz, VENT);
      }
      this.rawSet(px, 13, pz, EMBERSTONE);
    }
    this.rawSet(HEART_POS.x, HEART_POS.y, HEART_POS.z, HEART);
    this.rawSet(HEART_POS.x, HEART_POS.y - 1, HEART_POS.z, OBSIDIAN);
    this.rawSet(HEART_POS.x, HEART_POS.y - 2, HEART_POS.z, VENT);
    // Four ember lamps on the chamber floor lip.
    for (const [px, pz] of [[36, 48], [60, 48], [48, 36], [48, 60]]) {
      this.rawSet(px, 5, pz, VENT);
      this.rawSet(px, 6, pz, EMBERSTONE);
    }
  }

  growSpikes() {
    const rng = new Rng(this.seed ^ 0x51ed270b);
    for (let i = 0; i < 900; i += 1) {
      const x = rng.int(4, this.w - 5);
      const z = rng.int(4, this.d - 5);
      const y = rng.int(6, this.h - 5);
      if (this.get(x, y, z) !== AIR) continue;
      const above = this.get(x, y + 1, z) !== AIR;
      const below = this.get(x, y - 1, z) !== AIR;
      if (above && !below) {
        const len = rng.int(1, 3);
        for (let k = 0; k < len; k += 1) {
          if (this.get(x, y - k, z) === AIR) this.rawSet(x, y - k, z, BASALT);
        }
      } else if (below && !above) {
        const len = rng.int(1, 2);
        for (let k = 0; k < len; k += 1) {
          if (this.get(x, y + k, z) === AIR) this.rawSet(x, y + k, z, BASALT);
        }
      }
    }
  }

  exposed(x, y, z) {
    return (
      this.get(x - 1, y, z) === AIR ||
      this.get(x + 1, y, z) === AIR ||
      this.get(x, y - 1, z) === AIR ||
      this.get(x, y + 1, z) === AIR ||
      this.get(x, y, z - 1) === AIR ||
      this.get(x, y, z + 1) === AIR
    );
  }

  seedCrystalsAndOre() {
    for (let y = 6; y <= 35; y += 1) {
      for (let z = 3; z < this.d - 3; z += 1) {
        for (let x = 3; x < this.w - 3; x += 1) {
          const i = this.idx(x, y, z);
          const id = this.data[i];
          if (id === AIR) {
            const floor = this.get(x, y - 1, z);
            const wall =
              this.get(x - 1, y, z) !== AIR ||
              this.get(x + 1, y, z) !== AIR ||
              this.get(x, y, z - 1) !== AIR ||
              this.get(x, y, z + 1) !== AIR;
            if (floor === AIR && !wall) continue;
            const vein = ridge3(x * 0.16, y * 0.16, z * 0.16, 2, this.seed + 41);
            let p = 0.0014 + vein * 0.0052;
            if (floor !== AIR && floor !== LAVA) p += 0.0042;
            if (wall) p += 0.0012;
            if (hash3(x, y, z, this.seed + 8) < p) {
              this.rawSet(x, y, z, CRYSTAL);
              this.addCrystalCell(x, y, z);
              for (let k = 0; k < 3; k += 1) {
                const sx = x + (k === 0 ? 1 : k === 1 ? 0 : -1);
                const sz = z + (k === 0 ? 0 : k === 1 ? 1 : 0);
                const sy = y + (k === 2 ? 1 : 0);
                if (hash3(sx, sy, sz, this.seed + 19) < 0.32 && this.get(sx, sy, sz) === AIR) {
                  this.rawSet(sx, sy, sz, CRYSTAL);
                  this.addCrystalCell(sx, sy, sz);
                }
              }
            }
          } else if ((id === STONE || id === BASALT) && this.exposed(x, y, z)) {
            const h = hash3(x, y, z, this.seed + 27);
            if (y < 26 && h < 0.0035) {
              this.rawSet(x, y, z, EMBERSTONE);
            } else if (y >= 8 && h > 0.0035 && h < 0.0062) {
              this.rawSet(x, y, z, ORE);
            } else if (y > 31 && h > 0.985) {
              this.rawSet(x, y, z, MOSS);
            }
          }
        }
      }
    }
  }

  seedShards() {
    for (let i = 0; i < 12; i += 1) {
      const t = 0.28 + i * 0.058;
      const p = this.spiralPoint(t);
      const dirX = p.x - 48.5;
      const dirZ = p.z - 48.5;
      const len = Math.hypot(dirX, dirZ) || 1;
      const x = Math.round(p.x + (dirX / len) * 2.4);
      const z = Math.round(p.z + (dirZ / len) * 2.4);
      const y = Math.round(p.y);
      this.carveSphere(x + 0.5, y + 0.5, z + 0.5, 2.1);
      this.rawSet(x, y - 1, z, OBSIDIAN);
      this.rawSet(x, y, z, SHARD);
      this.rawSet(x + 1, y, z, EMBERSTONE);
      this.rawSet(x - 1, y, z, EMBERSTONE);
      this.rawSet(x, y, z + 1, VENT);
      this.rawSet(x, y + 2, z, EMBERSTONE);
    }
  }

  findForge() {
    return FORGE_POS;
  }

  crystalLightAt(x, y, z, within = 8) {
    let best = Infinity;
    for (const c of this.crystalCells) {
      const dx = c.x + 0.5 - x;
      const dy = c.y + 0.5 - y;
      const dz = c.z + 0.5 - z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < best) best = d2;
    }
    return best <= within * within ? Math.sqrt(best) : Infinity;
  }
}
