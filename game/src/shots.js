// Screenshot scenes. Each one stages a fixed camera and a little of the world's own staging so the
// four dossier images read at a glance: camp, crystal grove, tide at peak, the lit Ember Heart.

import { Rng } from './rng.js';
import {
  AIR,
  BASALT,
  STONE,
  OBSIDIAN,
  EMBERSTONE,
  CRYSTAL,
  LAVA,
  SHARD,
  BRICK,
  HEARTLIT,
  VENT,
  MOSS,
} from './palette.js';
import { HEART_POS, CAMP_CENTER } from './cavern.js';

function carve(world, cx, cy, cz, rx, ry, rz, minY = 1) {
  world.carveEllipsoid(cx, cy, cz, rx, ry, rz, minY);
}

function bubble(world, x, y, z) {
  world.carveSphere(x, y, z, 1.9);
}

function crystalCluster(world, rng, x, y, z, count = 5) {
  world.rawSet(x, y, z, CRYSTAL);
  for (let i = 0; i < count; i += 1) {
    const ox = rng.int(-2, 2);
    const oy = rng.int(-1, 2);
    const oz = rng.int(-2, 2);
    if (world.get(x + ox, y + oy, z + oz) === AIR) world.rawSet(x + ox, y + oy, z + oz, CRYSTAL);
  }
}

function campStage(world) {
  const rng = new Rng(4001);
  // A brick apron and path leading the eye to the forge, two low crystal stands and a ring of
  // ember vents around the cold campfire.
  for (let dz = 41; dz <= 45; dz += 1) {
    for (let dx = 46; dx <= 50; dx += 1) world.rawSet(dx, 36, dz, BRICK);
  }
  for (let z = 46; z <= 55; z += 1) {
    for (let x = 47; x <= 49; x += 1) world.rawSet(x, 36, z, BRICK);
  }
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * Math.PI * 2;
    world.rawSet(Math.round(48 + Math.cos(a) * 5), 37, Math.round(52 + Math.sin(a) * 5), VENT);
  }
  world.rawSet(46, 39, 41, MOSS);
  world.rawSet(50, 40, 41, MOSS);
  world.rawSet(45, 37, 48, BRICK);
  world.rawSet(52, 37, 52, BRICK);
  bubble(world, 48.5, 38.6, 58.5);
}

function groveStage(world) {
  const rng = new Rng(9007);
  carve(world, 26, 24, 69, 12.5, 8.5, 12.5, 12);
  // Floor and a few broken plinths.
  for (let dz = -11; dz <= 11; dz += 1) {
    for (let dx = -11; dx <= 11; dx += 1) {
      const d = Math.hypot(dx, dz);
      if (d > 11) continue;
      world.rawSet(26 + dx, 15, 69 + dz, d > 9.5 ? OBSIDIAN : BASALT);
      world.rawSet(26 + dx, 14, 69 + dz, STONE);
    }
  }
  // Crystal colonnade down both walls, and one great central bloom.
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * Math.PI * 2;
    const rad = 9.2;
    const x = Math.round(26 + Math.cos(a) * rad);
    const z = Math.round(69 + Math.sin(a) * rad);
    const y = rng.int(17, 25);
    if (world.get(x, y, z) === AIR) crystalCluster(world, rng, x, y, z, 3);
  }
  for (let i = 0; i < 18; i += 1) {
    const x = 26 + rng.int(-8, 8);
    const z = 69 + rng.int(-8, 8);
    const y = 16 + rng.int(0, 2);
    if (Math.hypot(x - 26, z - 69) > 3 && world.get(x, y, z) === AIR) world.rawSet(x, y, z, CRYSTAL);
  }
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    const x = Math.round(26 + Math.cos(a) * 4.2);
    const z = Math.round(69 + Math.sin(a) * 4.2);
    for (let y = 16; y <= 19; y += 1) world.rawSet(x, y, z, CRYSTAL);
  }
  world.rawSet(26, 20, 69, CRYSTAL);
  world.rawSet(24, 21, 67, CRYSTAL);
  world.rawSet(28, 21, 71, CRYSTAL);
  for (let i = 0; i < 10; i += 1) {
    const x = 26 + rng.int(-10, 10);
    const z = 69 + rng.int(-10, 10);
    world.rawSet(x, 15, z, i % 3 === 0 ? EMBERSTONE : BASALT);
  }
  // A shard shrine in the back, to hint at the goal.
  world.rawSet(26, 17, 60, OBSIDIAN);
  world.rawSet(26, 18, 60, SHARD);
  world.rawSet(25, 18, 60, EMBERSTONE);
  world.rawSet(27, 18, 60, EMBERSTONE);
  bubble(world, 26, 25.4, 79);
}

function tideStage(world) {
  const rng = new Rng(3301);
  carve(world, 72, 15, 25, 18, 11, 16, 2);
  for (let dz = -16; dz <= 16; dz += 1) {
    for (let dx = -18; dx <= 18; dx += 1) {
      const d = Math.hypot(dx / 17.5, dz / 15.5);
      if (d > 1) continue;
      const x = 72 + dx;
      const z = 25 + dz;
      for (let y = 0; y <= 4; y += 1) world.rawSet(x, y, z, LAVA);
      for (let y = 5; y <= 8; y += 1) world.rawSet(x, y, z, AIR);
    }
  }
  // A shelf on the near side and a broken bridge out over the lava, level with the peak.
  for (let dx = -4; dx <= 4; dx += 1) {
    for (let dz = 9; dz <= 15; dz += 1) {
      world.rawSet(72 + dx, 9, 25 + dz, dz > 13 ? BRICK : BASALT);
    }
  }
  for (let i = 0; i < 12; i += 1) {
    const z = 33 - i;
    if (i % 5 === 3) continue;
    world.rawSet(71, 13, z, BASALT);
    world.rawSet(72, 13, z, BRICK);
    if (i % 3 === 0) {
      world.rawSet(70, 13, z, BASALT);
      world.rawSet(70, 14, z, VENT);
    }
  }
  for (let dz = -3; dz <= 3; dz += 1) {
    for (let dx = -3; dx <= 3; dx += 1) {
      if (Math.hypot(dx, dz) > 3) continue;
      world.rawSet(72 + dx, 13, 25 + dz, (dx + dz) % 3 === 0 ? OBSIDIAN : BASALT);
    }
  }
  world.rawSet(72, 14, 25, CRYSTAL);
  world.rawSet(71, 14, 26, CRYSTAL);
  for (let i = 0; i < 14; i += 1) {
    const x = 72 + rng.int(-16, 16);
    const z = 25 + rng.int(-14, 14);
    if (world.get(x, 12, z) === AIR && rng.next() > 0.4) {
      world.rawSet(x, 12, z, EMBERSTONE);
      if (rng.next() > 0.5) world.rawSet(x, 13, z, VENT);
    }
  }
  for (let i = 0; i < 18; i += 1) {
    const x = 72 + rng.int(-15, 15);
    const z = 25 + rng.int(-13, 13);
    const y = rng.int(20, 23);
    if (world.get(x, y, z) === AIR) world.rawSet(x, y, z, BASALT);
    if (rng.next() > 0.6) world.rawSet(x, y - 1, z, BASALT);
  }
  world.rawSet(72, 12, 15, CRYSTAL);
  world.rawSet(74, 13, 15, CRYSTAL);
  bubble(world, 72, 20.6, 39);
}

function heartStage(world) {
  world.rawSet(HEART_POS.x, HEART_POS.y, HEART_POS.z, HEARTLIT);
  for (const [x, y, z] of [[43, 13, 54], [53, 13, 54], [43, 15, 42], [53, 15, 42]]) {
    world.rawSet(x, y, z, CRYSTAL);
  }
  for (let i = 0; i < 10; i += 1) {
    const a = (i / 10) * Math.PI * 2;
    const x = Math.round(48 + Math.cos(a) * 11);
    const z = Math.round(48 + Math.sin(a) * 11);
    if (world.get(x, 6, z) === AIR) world.rawSet(x, 6, z, VENT);
    if (world.get(x, 7, z) === AIR) world.rawSet(x, 7, z, EMBERSTONE);
  }
  bubble(world, 48, 19.2, 63);
}

export function prepareShotWorld(world, name) {
  if (name === 'camp') campStage(world);
  else if (name === 'crystal') groveStage(world);
  else if (name === 'tide') tideStage(world);
  else if (name === 'heart') heartStage(world);
  world.rebuildGlowIndex();
}

export const SHOT_CONFIG = {
  camp: {
    camera: { x: 54, y: 42, z: 57, yaw: -2.708, pitch: -0.305, fov: 70 },
    tideTime: 13,
    hotbar: 4,
    stats: { crystals: 8, shards: 0, pickTier: 0, health: 100, heat: 14, depth: 0 },
  },
  crystal: {
    camera: { x: 26, y: 26.6, z: 77.5, yaw: Math.PI, pitch: -0.21, fov: 72 },
    tideTime: 30,
    hotbar: 4,
    stats: { crystals: 41, shards: 5, pickTier: 2, health: 71, heat: 57, depth: 14 },
  },
  tide: {
    camera: { x: 72, y: 19.4, z: 35.5, yaw: Math.PI, pitch: -0.42, fov: 74 },
    tideTime: 22.5,
    hotbar: 2,
    stats: { crystals: 33, shards: 7, pickTier: 2, health: 54, heat: 78, depth: 23 },
  },
  heart: {
    camera: { x: 48, y: 15.9, z: 53.4, yaw: Math.PI, pitch: -0.36, fov: 74 },
    tideTime: 3.5,
    hotbar: 4,
    stats: { crystals: 64, shards: 12, pickTier: 2, health: 91, heat: 26, depth: 24 },
  },
};

export { CAMP_CENTER };
