// The four staged scenes behind ?shot=start|play|build|end: each one resets the archipelago, walks the
// run to a chosen moment (which pearls are carried, where the tide stands, which blocks are built)
// and stands the camera where the scene reads best. No randomness here: the same seed, the same frame.
import { CLAY, CORAL, PLAYER, SAND, STONE } from './config.js';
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

export function stageShot(name, game) {
  game.reset();
  game.setClockOverride(24.0);
  const f = game.world.features;

  if (name === 'play') {
    // Low water: the tide pool is open, the flat around it shows, and a pearl glows in the basin.
    game.run.mode = MODE_PLAY;
    game.run.time = 96;
    game.run.pearls = 2;
    game.run.prompt = 'E — take the pearl';
    game.run.inventory[CORAL] = 3;
    f.pearls[0].taken = true;
    f.pearls[1].taken = true;
    setTide(game.tide, 1.2); // just past low water: the pools are open and the flat is bare
    const pool = f.pools[0];
    const eye = [pool.x + 2.5, 22.0, pool.z + 6.5];
    aim(game, eye, [pool.x, 11.6, pool.z - 0.5]);
    offsetAim(game, 0.03, 0.01);
    return;
  }

  if (name === 'build') {
    // A stair of placed stone climbing the reef pillar to the ledge pearl, round high water.
    game.run.mode = MODE_PLAY;
    game.run.time = 158;
    game.run.pearls = 3;
    game.run.slot = 4;
    game.run.inventory[STONE] = 3;
    game.run.built = 17;
    game.run.dug = 29;
    game.run.prompt = 'E — take the pearl';
    const p = f.pillar;
    const foot = p.y - 4; // four placed steps climb to the ledge
    for (let i = 0; i < 4; i += 1) {
      game.world.set(p.x - 4 + i, foot + i, p.z + 3, STONE);
      if (i < 3) game.world.set(p.x - 4 + i, foot + i, p.z + 4, i % 2 === 0 ? SAND : CLAY);
    }
    game.world.set(p.x - 5, foot - 1, p.z + 3, CLAY);
    setTide(game.tide, 4);
    const eye = [p.x + 4, p.y + 1.6, p.z + 9];
    aim(game, eye, [p.x - 2, p.y - 0.5, p.z + 2]);
    offsetAim(game, 0.0, 0.02);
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
    const eye = [lamp.x - 17, lamp.y + 3.5, lamp.z + 19];
    aim(game, eye, [lamp.x - 2, lamp.y - 1.5, lamp.z]);
    offsetAim(game, -0.02, 0.04);
    return;
  }

  // start (or an unknown shot name): the whole island from the water, title card to the left.
  game.run.mode = MODE_TITLE;
  setTide(game.tide, 15);
  const shrine = f.shrine;
  const eye = [shrine.x + 19, f.summit + 8, shrine.z + 25];
  aim(game, eye, [shrine.x - 2, shrine.y + 1, shrine.z - 3]);
  offsetAim(game, -0.08, 0.02);
}
