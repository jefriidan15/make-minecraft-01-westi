// The four staged scenes behind ?shot=start|play|build|end: each one resets the archipelago, walks the
// run to a chosen moment (which pearls are carried, where the tide stands, which blocks are built)
// and stands the camera where the scene reads best. No randomness here: the same seed, the same frame.
import { CORAL, PLAYER, STONE } from './config.js';
import { MODE_LOST, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';
import { setTide } from './tide.js';

/** Stand the camera at a point (the eye, not the feet) and aim it at another. */
function aim(game, eye, target) {
  const dx = target[0] - eye[0];
  const dy = target[1] - eye[1];
  const dz = target[2] - eye[2];
  game.body.x = eye[0];
  game.body.y = eye[1] - PLAYER.eye;
  game.body.z = eye[2];
  game.body.yaw = Math.atan2(-dx, -dz);
  game.body.pitch = Math.atan2(dy, Math.hypot(dx, dz));
}

/** Nudge the aim of the shot (radians), to frame the world beside the screen's text. */
function offsetAim(game, yaw, pitch) {
  game.body.yaw += yaw;
  game.body.pitch += pitch;
}

function groundAt(game, x, z) {
  return game.world.top(Math.floor(x), Math.floor(z)) + 1;
}

export function stageShot(name, game) {
  game.reset();
  game.setClockOverride(24.0);
  const f = game.world.features;

  if (name === 'play') {
    // Low water: the tide pools are open and a pearl glows in the nearest of them.
    game.run.mode = MODE_PLAY;
    game.run.time = 96;
    game.run.pearls = 2;
    game.run.prompt = 'E — take the pearl';
    game.run.inventory[CORAL] = 3;
    f.pearls[0].taken = true;
    f.pearls[1].taken = true;
    setTide(game.tide, 41);
    const pool = f.pools[0];
    const eye = [pool.x, 20.56, pool.z + 9];
    aim(game, eye, [pool.x, 11.6, pool.z]);
    return;
  }

  if (name === 'build') {
    // A stair of placed stone up the reef spire to the ledge pearl, at a rising tide.
    game.run.mode = MODE_PLAY;
    game.run.time = 158;
    game.run.pearls = 3;
    game.run.slot = 4;
    game.run.inventory[STONE] = 3;
    game.run.built = 17;
    game.run.dug = 29;
    game.run.prompt = 'E — take the pearl';
    const s = f.spire;
    const stepY = s.y - 5;
    for (let i = 0; i < 6; i += 1) {
      game.world.set(s.x - 9 + i, stepY + i, s.z + 3, STONE);
      game.world.set(s.x - 9 + i, stepY + i, s.z + 4, STONE);
    }
    game.world.set(s.x - 2, stepY + 5, s.z + 3, STONE);
    setTide(game.tide, 30);
    const eye = [s.x - 12, stepY + 10.56, s.z + 13];
    aim(game, eye, [s.x - 6, 21.5, s.z + 3]);
    return;
  }

  if (name === 'end') {
    // The shrine full, the lamp lit, the tide in: the win screen beside a burning lighthouse.
    game.run.mode = MODE_WON;
    game.run.won = true;
    game.run.placed = 6;
    game.run.pearls = 0;
    game.run.time = 212;
    game.run.built = 31;
    game.run.dug = 44;
    for (const pearl of f.pearls) pearl.taken = true;
    setTide(game.tide, 20);
    const lamp = f.lighthouse;
    const eye = [lamp.x - 10, f.summit + 3.4, lamp.z + 13];
    aim(game, eye, [lamp.x, lamp.y + 1.2, lamp.z]);
    offsetAim(game, 0.3, 0.04);
    return;
  }

  // start (or an unknown shot name): the title over the island, seen from the water.
  game.run.mode = MODE_TITLE;
  setTide(game.tide, 15);
  const shrine = f.shrine;
  const eye = [shrine.x + 26, f.summit + 1.5, shrine.z + 30];
  aim(game, eye, [shrine.x + 2, shrine.y + 6, shrine.z]);
  offsetAim(game, 0.34, 0.06);
}
