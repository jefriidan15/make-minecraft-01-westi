// Procedural block atlas: one 128x128 canvas holding 16 tiles of 32x32, drawn pixel by pixel from
// coordinate hashes so every run produces exactly the same image. Nothing is loaded from disk.

import { hash3 } from './rng.js';
import {
  T_BASALT,
  T_BASALTTOP,
  T_STONE,
  T_OBSIDIAN,
  T_EMBERSTONE,
  T_CRYSTAL,
  T_LAVA,
  T_ORE,
  T_SHARD,
  T_BRICK,
  T_FORGE,
  T_FORGETOP,
  T_HEART,
  T_HEARTLIT,
  T_VENT,
  T_MOSS,
} from './palette.js';

const TILE = 32;
const ATLAS_TILES = 4;
const SIZE = TILE * ATLAS_TILES;

const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : v | 0);
const mix = (a, b, t) => a + (b - a) * t;

function speckle(lx, ly, tile, base, spread) {
  const n = hash3(lx, ly, tile, 17);
  const m = hash3(lx >> 1, ly >> 1, tile, 29);
  return base + (n - 0.5) * spread + (m - 0.5) * spread * 0.6;
}

function rock(lx, ly, tile, r, g, b, spread) {
  const k = (hash3(lx, ly, tile, 3) - 0.5) * spread;
  const grain = (hash3(lx >> 2, ly >> 2, tile, 9) - 0.5) * spread * 0.8;
  return [clamp255(r + k + grain), clamp255(g + k + grain), clamp255(b + k + grain)];
}

function crystalTile(lx, ly) {
  const cx = 15.5;
  const cy = 15.5;
  const d = Math.abs(lx - cx) / 14.5 + Math.abs(ly - cy) / 15.5;
  if (d > 1) {
    const k = speckle(lx, ly, T_CRYSTAL, 18, 12);
    return [k * 0.55, k * 0.9, k * 1.0];
  }
  const facet = Math.abs(Math.sin((lx - ly) * 0.55 + hash3(lx >> 2, ly >> 2, 77, 3) * 2.4));
  const core = 1 - d;
  const bright = 0.45 + 0.55 * Math.pow(core, 1.3) + facet * 0.12;
  return [clamp255(26 + 110 * bright * bright), clamp255(150 + 105 * bright), clamp255(190 + 65 * bright)];
}

function lavaTile(lx, ly) {
  const wave = Math.sin(lx * 0.52 + Math.sin(ly * 0.23) * 2.2) * 0.5 + 0.5;
  const vein = Math.pow(Math.max(0, Math.sin((lx + ly * 0.6) * 0.36 + hash3(lx >> 2, ly >> 2, 5, 41) * 3)), 3);
  const heat = 0.35 + wave * 0.35 + vein * 0.55;
  return [clamp255(120 + 135 * heat), clamp255(24 + 120 * heat * heat), clamp255(8 + 36 * vein)];
}

function oreTile(lx, ly) {
  const base = rock(lx, ly, T_ORE, 92, 86, 82, 34);
  for (let i = 0; i < 4; i += 1) {
    const ox = 4 + hash3(i, 1, 3, 12) * 23;
    const oy = 4 + hash3(i, 2, 3, 13) * 23;
    const r = 1.6 + hash3(i, 3, 3, 14) * 2.2;
    const dd = (lx - ox) * (lx - ox) + (ly - oy) * (ly - oy);
    if (dd < r * r) {
      const hot = 1 - Math.sqrt(dd) / r;
      return [clamp255(200 + 55 * hot), clamp255(100 + 110 * hot), clamp255(20 + 40 * hot)];
    }
  }
  return base;
}

function shardTile(lx, ly) {
  const base = rock(lx, ly, T_SHARD, 46, 38, 42, 22);
  const dx = Math.abs(lx - 15.5);
  const dy = Math.abs(ly - 15.5);
  const star = Math.min(dx * 1.9 + dy * 0.35, dy * 1.9 + dx * 0.35);
  if (star < 7.5) {
    const hot = 1 - star / 7.5;
    return [clamp255(230 + 25 * hot), clamp255(165 + 80 * hot), clamp255(70 + 120 * hot)];
  }
  return base;
}

function forgeTile(lx, ly) {
  const base = rock(lx, ly, T_FORGE, 44, 38, 44, 18);
  if (ly > 17) {
    const slot = ((lx + 2) % 9) < 5 && ly > 19 && ly < 28;
    if (slot) {
      const heat = 0.55 + 0.45 * Math.sin(lx * 0.9 + ly * 0.5);
      return [clamp255(210 + 45 * heat), clamp255(74 + 90 * heat), clamp255(18 + 16 * heat)];
    }
    return [clamp255(base[0] * 0.75), clamp255(base[1] * 0.72), clamp255(base[2] * 0.74)];
  }
  if (ly < 4) return [clamp255(base[0] + 12), clamp255(base[1] + 10), clamp255(base[2] + 10)];
  return base;
}

function forgeTopTile(lx, ly) {
  const d = Math.max(Math.abs(lx - 15.5), Math.abs(ly - 15.5));
  if (d < 6) {
    const heat = 0.6 + 0.4 * Math.sin(lx * 0.7 + ly * 0.4);
    return [clamp255(235), clamp255(110 + 70 * heat), clamp255(24 + 20 * heat)];
  }
  if (d > 13) return [40, 34, 40];
  return rock(lx, ly, T_FORGETOP, 58, 50, 54, 16);
}

function heartTile(lx, ly, lit) {
  const dx = lx - 15.5;
  const dy = ly - 15.5;
  const r = Math.sqrt(dx * dx + dy * dy);
  const vein = Math.abs(Math.sin(Math.atan2(dy, dx) * 4 + r * 0.55));
  if (lit) {
    const glow = Math.max(0, 1 - r / 15);
    return [
      clamp255(120 + 135 * glow + vein * 20),
      clamp255(36 + 150 * glow * glow),
      clamp255(10 + 60 * glow * glow),
    ];
  }
  if (r < 5.5) return [98, 34, 18];
  if (vein > 0.86 && r < 13) return [122, 48, 24];
  return rock(lx, ly, T_HEART, 30, 22, 32, 14);
}

function brickTile(lx, ly) {
  const row = Math.floor(ly / 8);
  const shift = row % 2 === 0 ? 0 : 4;
  const u = (lx + shift) % 16;
  const v = ly % 8;
  if (v < 1 || u < 1) return [54, 44, 42];
  const k = (hash3(lx, ly, T_BRICK, 21) - 0.5) * 22;
  const warm = (row * 7 + Math.floor((lx + shift) / 16)) % 3;
  return [clamp255(120 + warm * 6 + k), clamp255(96 + warm * 4 + k), clamp255(86 + warm * 3 + k)];
}

function ventTile(lx, ly) {
  const base = rock(lx, ly, T_VENT, 34, 27, 30, 14);
  const crack = Math.abs(Math.sin(lx * 0.36 + Math.sin(ly * 0.4) * 2.5));
  if (crack > 0.985) return [clamp255(222), clamp255(96), clamp255(22)];
  if (crack > 0.945) return [clamp255(126), clamp255(48), clamp255(16)];
  return base;
}

function mossTile(lx, ly) {
  const base = rock(lx, ly, T_MOSS, 34, 52, 48, 18);
  const d = hash3(lx, ly, T_MOSS, 55);
  if (d > 0.9) return [clamp255(120 + 80 * d), clamp255(230), clamp255(160)];
  if (d > 0.8) return [clamp255(52), clamp255(130), clamp255(102)];
  return base;
}

function paintTile(tile, lx, ly) {
  switch (tile) {
    case T_BASALT:
      return rock(lx, ly, T_BASALT, 54, 48, 60, 26);
    case T_BASALTTOP:
      return rock(lx, ly, T_BASALTTOP, 66, 58, 72, 30);
    case T_STONE:
      return rock(lx, ly, T_STONE, 100, 96, 92, 34);
    case T_OBSIDIAN: {
      const sheen = Math.sin(lx * 0.3 + ly * 0.45) * 10;
      return rock(lx, ly, T_OBSIDIAN, 34 + sheen, 24 + sheen, 46 + sheen, 20);
    }
    case T_EMBERSTONE: {
      const base = rock(lx, ly, T_EMBERSTONE, 40, 30, 33, 18);
      const crack = Math.abs(Math.sin(lx * 0.42 + ly * 0.3 + hash3(lx >> 2, ly >> 2, 4, 31) * 3));
      if (crack > 0.965) return [clamp255(232), clamp255(108), clamp255(28)];
      if (crack > 0.9) return [clamp255(150), clamp255(58), clamp255(18)];
      return base;
    }
    case T_CRYSTAL:
      return crystalTile(lx, ly);
    case T_LAVA:
      return lavaTile(lx, ly);
    case T_ORE:
      return oreTile(lx, ly);
    case T_SHARD:
      return shardTile(lx, ly);
    case T_BRICK:
      return brickTile(lx, ly);
    case T_FORGE:
      return forgeTile(lx, ly);
    case T_FORGETOP:
      return forgeTopTile(lx, ly);
    case T_HEART:
      return heartTile(lx, ly, false);
    case T_HEARTLIT:
      return heartTile(lx, ly, true);
    case T_VENT:
      return ventTile(lx, ly);
    case T_MOSS:
      return mossTile(lx, ly);
    default:
      return [255, 0, 255];
  }
}

export function buildBlockTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: false });
  const img = ctx.createImageData(SIZE, SIZE);
  const data = img.data;
  for (let y = 0; y < SIZE; y += 1) {
    const tileY = Math.floor(y / TILE);
    for (let x = 0; x < SIZE; x += 1) {
      const tileX = Math.floor(x / TILE);
      const tile = tileY * ATLAS_TILES + tileX;
      const rgb = paintTile(tile, x - tileX * TILE, y - tileY * TILE);
      const o = (y * SIZE + x) * 4;
      data[o] = rgb[0];
      data[o + 1] = rgb[1];
      data[o + 2] = rgb[2];
      data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

export const TILE_UV = 1 / ATLAS_TILES;
export const TILE_INSET = 0.35 / SIZE;

export { mix };
