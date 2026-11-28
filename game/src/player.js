// The swimmer: a box walked and swum through the voxel grid, stopped by solid blocks on each axis in
// turn, buoyant when the tide is over its chest, and the reach a pearl or a block is taken from.
import { BLOCKS, PLAYER } from './config.js';
import { clamp } from './gl.js';

export function createPlayer(world) {
  const half = PLAYER.width / 2;
  const body = {
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, onGround: false, swimming: false, wading: false,
  };

  function spawnAt(spawn) {
    body.x = spawn.x;
    body.y = spawn.y;
    body.z = spawn.z;
    body.vx = 0;
    body.vy = 0;
    body.vz = 0;
    body.yaw = spawn.yaw;
    body.pitch = -0.05;
    body.onGround = false;
  }

  function blocked(x, y, z) {
    const x0 = Math.floor(x - half);
    const x1 = Math.floor(x + half);
    const z0 = Math.floor(z - half);
    const z1 = Math.floor(z + half);
    const y0 = Math.floor(y);
    const y1 = Math.floor(y + PLAYER.height - 0.001);
    for (let cy = y0; cy <= y1; cy += 1) {
      for (let cz = z0; cz <= z1; cz += 1) {
        for (let cx = x0; cx <= x1; cx += 1) if (BLOCKS[world.get(cx, cy, cz)].solid) return true;
      }
    }
    return false;
  }

  /** A whole step: `wish` is the wanted horizontal direction in world space, already normalised. */
  function update(dt, wish, jump, seaLevel) {
    const depth = seaLevel - (body.y + 0.55);
    body.swimming = depth > 0.85;
    body.wading = depth > 0.05 && !body.swimming;
    const speed = body.swimming ? PLAYER.swim : body.wading ? PLAYER.walk * 0.62 : PLAYER.walk;

    const targetX = wish.x * speed;
    const targetZ = wish.z * speed;
    const accel = body.onGround ? 16 : 8;
    body.vx += (targetX - body.vx) * Math.min(1, accel * dt);
    body.vz += (targetZ - body.vz) * Math.min(1, accel * dt);

    if (body.swimming) {
      body.vy -= 9.5 * dt;
      if (jump) body.vy += 13 * dt;
      body.vy = clamp(body.vy, -3.4, 3.4);
    } else {
      if (jump && body.onGround) {
        body.vy = PLAYER.jump;
        body.onGround = false;
      }
      body.vy -= PLAYER.gravity * dt;
      body.vy = Math.max(body.vy, -26);
    }

    const nx = body.x + body.vx * dt;
    if (!blocked(nx, body.y, body.z)) body.x = nx;
    else body.vx = 0;

    const nz = body.z + body.vz * dt;
    if (!blocked(body.x, body.y, nz)) body.z = nz;
    else body.vz = 0;

    const ny = body.y + body.vy * dt;
    if (!blocked(body.x, ny, body.z)) {
      body.y = ny;
      body.onGround = false;
    } else {
      if (body.vy < 0) body.onGround = true;
      body.vy = 0;
    }

    // Keep the swimmer inside the archipelago's walls.
    body.x = clamp(body.x, 0.4, world.width - 0.4);
    body.z = clamp(body.z, 0.4, world.depth - 0.4);
    return body;
  }

  function eye() {
    return { x: body.x, y: body.y + PLAYER.eye, z: body.z };
  }

  /** Whether a block cell would be placed inside the swimmer. */
  function overlaps(cx, cy, cz) {
    return (
      cx + 1 > body.x - half && cx < body.x + half &&
      cz + 1 > body.z - half && cz < body.z + half &&
      cy + 1 > body.y + 0.02 && cy < body.y + PLAYER.height - 0.02
    );
  }

  function inReach(cell) {
    const e = eye();
    const d = Math.hypot(cell.x + 0.5 - e.x, cell.y + 0.5 - e.y, cell.z + 0.5 - e.z);
    return d <= PLAYER.reach + 0.6;
  }

  return { body, half, spawnAt, update, blocked, eye, overlaps, inReach };
}
