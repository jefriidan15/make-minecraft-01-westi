// The block palette. No borrowed names: basalt, stone, obsidian, emberstone, glow-crystal, lava,
// ember ore, ember shard, ashbrick, forge, the Ember Heart, ember vents and glow moss.
//
// Tile numbers point into the 4x4 procedural atlas built in textures.js (four rows of four).

export const AIR = 0;
export const BASALT = 1;
export const STONE = 2;
export const OBSIDIAN = 3;
export const EMBERSTONE = 4;
export const CRYSTAL = 5;
export const LAVA = 6;
export const ORE = 7;
export const SHARD = 8;
export const BRICK = 9;
export const FORGE = 10;
export const HEART = 11;
export const HEARTLIT = 12;
export const VENT = 13;
export const MOSS = 14;

export const T_BASALT = 0;
export const T_BASALTTOP = 15;
export const T_STONE = 1;
export const T_OBSIDIAN = 2;
export const T_EMBERSTONE = 3;
export const T_CRYSTAL = 4;
export const T_LAVA = 5;
export const T_ORE = 6;
export const T_SHARD = 7;
export const T_BRICK = 8;
export const T_FORGE = 9;
export const T_FORGETOP = 10;
export const T_HEART = 11;
export const T_HEARTLIT = 12;
export const T_VENT = 13;
export const T_MOSS = 14;

// tiles: [top, side, bottom]; hardness in seconds of tier-I mining; emit feeds the emissive term in
// the shader; glow is the light colour a block contributes, with a radius in voxels.
export const BLOCKS = {
  [BASALT]: { name: 'Basalt', tiles: [T_BASALTTOP, T_BASALT, T_BASALT], hardness: 0.45, emit: 0, glow: null, radius: 0 },
  [STONE]: { name: 'Stone', tiles: [T_STONE, T_STONE, T_STONE], hardness: 0.7, emit: 0, glow: null, radius: 0 },
  [OBSIDIAN]: { name: 'Obsidian', tiles: [T_OBSIDIAN, T_OBSIDIAN, T_OBSIDIAN], hardness: 2.5, emit: 0, glow: null, radius: 0 },
  [EMBERSTONE]: { name: 'Emberstone', tiles: [T_EMBERSTONE, T_EMBERSTONE, T_EMBERSTONE], hardness: 0.95, emit: 0.22, glow: [1.0, 0.42, 0.16], radius: 4.5 },
  [CRYSTAL]: { name: 'Glow-Crystal', tiles: [T_CRYSTAL, T_CRYSTAL, T_CRYSTAL], hardness: 1.1, emit: 1, glow: [0.42, 0.95, 1.0], radius: 7.5 },
  [LAVA]: { name: 'Lava', tiles: [T_LAVA, T_LAVA, T_LAVA], hardness: 999, emit: 1, glow: [1.0, 0.38, 0.08], radius: 5 },
  [ORE]: { name: 'Ember Ore', tiles: [T_ORE, T_ORE, T_ORE], hardness: 1.3, emit: 0.25, glow: [1.0, 0.6, 0.2], radius: 3.5 },
  [SHARD]: { name: 'Ember Shard', tiles: [T_SHARD, T_SHARD, T_SHARD], hardness: 2.0, emit: 0.55, glow: [1.0, 0.82, 0.42], radius: 5 },
  [BRICK]: { name: 'Ashbrick', tiles: [T_BRICK, T_BRICK, T_BRICK], hardness: 0.55, emit: 0, glow: null, radius: 0 },
  [FORGE]: { name: 'Camp Forge', tiles: [T_FORGETOP, T_FORGE, T_FORGE], hardness: 999, emit: 0.55, glow: [1.0, 0.52, 0.2], radius: 6 },
  [HEART]: { name: 'Ember Heart', tiles: [T_HEART, T_HEART, T_HEART], hardness: 999, emit: 0.35, glow: [0.9, 0.3, 0.1], radius: 3 },
  [HEARTLIT]: { name: 'Ember Heart', tiles: [T_HEARTLIT, T_HEARTLIT, T_HEARTLIT], hardness: 999, emit: 1, glow: [1.0, 0.66, 0.22], radius: 11 },
  [VENT]: { name: 'Ember Vent', tiles: [T_VENT, T_VENT, T_VENT], hardness: 0.85, emit: 0.6, glow: [1.0, 0.46, 0.14], radius: 4 },
  [MOSS]: { name: 'Glow Moss', tiles: [T_MOSS, T_MOSS, T_MOSS], hardness: 0.3, emit: 0.32, glow: [0.35, 0.95, 0.68], radius: 3 },
};

export const BLOCK_ORDER = [BASALT, STONE, EMBERSTONE, OBSIDIAN, CRYSTAL, BRICK];

export const PICK_NAMES = ['I · ASH PICK', 'II · EMBER PICK', 'III · HEART PICK'];
export const PICK_SPEED = [1, 1.8, 2.9];
export const PICK_COST = [0, 10, 10];

export function blockDef(id) {
  return BLOCKS[id] ?? null;
}

export function isSolid(id) {
  return id !== AIR;
}

export function isBreakable(id) {
  return id !== AIR && id !== LAVA && id !== FORGE && id !== HEART && id !== HEARTLIT;
}

/** CSS colours for the hotbar swatches (sampled from the same palette as the textures). */
export const SWATCH = {
  [BASALT]: 'linear-gradient(145deg,#4a4152,#2c2634 60%,#5a4c5e)',
  [STONE]: 'linear-gradient(145deg,#7a7470,#514c4a 60%,#8c8580)',
  [EMBERSTONE]: 'radial-gradient(circle at 35% 35%,#ffb066,#7a2a12 45%,#231820)',
  [OBSIDIAN]: 'linear-gradient(145deg,#2a1e3c,#0d0914 60%,#3a2350)',
  [CRYSTAL]: 'radial-gradient(circle at 40% 35%,#d8ffff,#5ad8ee 40%,#1a5f80)',
  [BRICK]: 'linear-gradient(145deg,#8a7468,#5a4a44 60%,#9a8074)',
};

export const TIDE_LOW = 4.0;
export const TIDE_HIGH = 12.0;
export const TIDE_PERIOD = 45;
export const SHARDS_TOTAL = 12;
