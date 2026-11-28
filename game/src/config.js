// Tidebound's tuning in one place: the size of the archipelago, the tide's marks and rhythm, every
// block kind with its colour and name, and the player's body, speeds and air. Lengths are in blocks
// (one block is one unit), time in seconds, and the sea is a single global height in blocks.

/** The fixed simulation step, in seconds. */
export const STEP = 1 / 60;

/** The voxel world: 96 by 96 columns, 44 blocks tall. */
export const WORLD = { x: 96, y: 44, z: 96, chunk: 16 };
/** The fixed seed a plain visit gets, so the same islands greet every player. */
export const DEFAULT_SEED = 20261128;

/** The tide: its low and high marks, the length of a full rise-and-fall, and how long before a turn the horn sounds. */
export const SEA = { low: 10, high: 14, period: 46, warn: 3.5 };

/** The pearl count that lights the lighthouse. */
export const PEARLS_NEEDED = 6;

export const AIR = 0;
export const SAND = 1;
export const CLAY = 2;
export const CORAL = 3;
export const WOOD = 4;
export const LEAF = 5;
export const STONE = 6;
export const SHELL = 7;
export const PEARLBED = 8;
export const DEEPROCK = 9;
export const BEACON = 10;
export const EMBER = 11;

/**
 * Every block kind: its name (for the HUD and messages), its flat colour, whether it stops the
 * player, and how much light it gives off (0 for none; an ember block glows).
 */
export const BLOCKS = [
  { name: 'Air', color: [0, 0, 0], solid: false, glow: 0 },
  { name: 'Sand', color: [0.89, 0.81, 0.59], solid: true, glow: 0 },
  { name: 'Clay', color: [0.69, 0.55, 0.46], solid: true, glow: 0 },
  { name: 'Coral', color: [0.86, 0.44, 0.38], solid: true, glow: 0 },
  { name: 'Palm Wood', color: [0.64, 0.47, 0.31], solid: true, glow: 0 },
  { name: 'Palm Frond', color: [0.34, 0.58, 0.35], solid: true, glow: 0 },
  { name: 'Reef Stone', color: [0.52, 0.54, 0.62], solid: true, glow: 0 },
  { name: 'Shell', color: [0.94, 0.9, 0.81], solid: true, glow: 0 },
  { name: 'Pearl Bed', color: [0.13, 0.33, 0.38], solid: true, glow: 0 },
  { name: 'Deep Rock', color: [0.27, 0.29, 0.38], solid: true, glow: 0 },
  { name: 'Shrine Stone', color: [0.78, 0.63, 0.36], solid: true, glow: 0 },
  { name: 'Ember Glass', color: [1.05, 0.78, 0.4], solid: true, glow: 1 },
];

/** The five blocks in the hotbar, in key order (1 to 5). */
export const HOTBAR = [SAND, CLAY, CORAL, WOOD, STONE];

/** The player's box, eye height, walking, swimming, jumping and reach. */
export const PLAYER = {
  width: 0.62,
  height: 1.74,
  eye: 1.56,
  walk: 5.0,
  swim: 3.2,
  jump: 7.2,
  gravity: 23,
  reach: 6.2,
  airMax: 22,
  airDrain: 1,
  airRefill: 6,
  stepUp: 0.55,
};

/** How the colours are shaded by facing and by depth under the tide. */
export const LIGHT = {
  top: 1.0,
  sideX: 0.84,
  sideZ: 0.76,
  bottom: 0.55,
  jitter: 0.05,
  underwater: [0.24, 0.44, 0.55],
};

export const MESSAGES = {
  drowned: 'The tide took you',
  fell: 'Lost to the deep',
};
