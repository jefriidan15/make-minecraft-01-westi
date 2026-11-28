// The delver: a small AABB with gravity, a walk/sprint speed, jump, automatic half-block step-up,
// head bob for footsteps, and the DDA voxel raycast used for mining and placing.

import { AIR, isSolid } from './palette.js';

export const PLAYER_HALF = 0.31;
export const PLAYER_HEIGHT = 1.74;
export const EYE_HEIGHT = 1.6;

export class Player {
  constructor(world) {
    this.world = world;
    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.yaw = Math.PI;
    this.pitch = -0.08;
    this.onGround = false;
    this.bob = 0;
    this.stepDistance = 0;
    this.health = 100;
    this.heat = 12;
    this.crystals = 0;
    this.shards = 0;
    this.pickTier = 0;
    this.lantern = true;
    this.spawn = { ...world.spawn };
    this.respawn(world);
  }

  respawn(world = this.world) {
    this.world = world;
    this.x = world.spawn.x;
    this.y = world.spawn.y;
    this.z = world.spawn.z;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.onGround = false;
    this.health = 100;
    this.heat = 14;
    this.yaw = Math.PI;
    this.pitch = -0.06;
    this.stepDistance = 0;
  }

  eye() {
    const bobY = this.onGround ? Math.sin(this.bob * 2) * 0.035 : 0;
    return [this.x, this.y + EYE_HEIGHT + bobY, this.z];
  }

  collides(x, y, z) {
    const w = this.world;
    const x0 = Math.floor(x - PLAYER_HALF);
    const x1 = Math.floor(x + PLAYER_HALF);
    const y0 = Math.floor(y + 0.02);
    const y1 = Math.floor(y + PLAYER_HEIGHT - 0.02);
    const z0 = Math.floor(z - PLAYER_HALF);
    const z1 = Math.floor(z + PLAYER_HALF);
    for (let yy = y0; yy <= y1; yy += 1) {
      for (let zz = z0; zz <= z1; zz += 1) {
        for (let xx = x0; xx <= x1; xx += 1) {
          if (isSolid(w.get(xx, yy, zz))) return true;
        }
      }
    }
    return false;
  }

  moveHorizontal(axis, amount, dt) {
    if (amount === 0) return;
    const nx = axis === 'x' ? this.x + amount : this.x;
    const nz = axis === 'z' ? this.z + amount : this.z;
    if (!this.collides(nx, this.y, nz)) {
      this.x = nx;
      this.z = nz;
      return;
    }
    // Step up a single block if that clears the obstacle, so tunnel floors feel walkable.
    if (this.onGround && !this.collides(nx, this.y + 0.62, nz)) {
      this.y += 0.62;
      this.x = nx;
      this.z = nz;
      return;
    }
    if (axis === 'x') this.vx = 0;
    else this.vz = 0;
  }

  update(dt, input, world) {
    this.world = world;
    const keys = input.keys;
    const fwd = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
    const side = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
    const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
    const speed = sprint ? 7.1 : 4.45;
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    let wx = sin * fwd + cos * side;
    let wz = cos * fwd - sin * side;
    const len = Math.hypot(wx, wz);
    if (len > 0) {
      wx /= len;
      wz /= len;
    }
    const accel = this.onGround ? 15 : 5;
    const k = 1 - Math.exp(-accel * dt);
    this.vx += (wx * speed - this.vx) * k;
    this.vz += (wz * speed - this.vz) * k;

    if (keys.has('Space') && this.onGround) {
      this.vy = 8.35;
      this.onGround = false;
    }
    this.vy -= 26.5 * dt;
    if (this.vy < -38) this.vy = -38;

    const wasGround = this.onGround;
    this.onGround = false;
    this.moveHorizontal('x', this.vx * dt, dt);
    this.moveHorizontal('z', this.vz * dt, dt);

    const ny = this.y + this.vy * dt;
    if (!this.collides(this.x, ny, this.z)) {
      this.y = ny;
    } else if (this.vy < 0) {
      // Slide down to the first blocked step instead of snapping through a floor.
      let landed = this.y;
      for (let s = 1; s <= 16; s += 1) {
        const cand = this.y + ((ny - this.y) * s) / 16;
        if (this.collides(this.x, cand, this.z)) break;
        landed = cand;
      }
      this.y = landed;
      this.vy = 0;
      this.onGround = true;
    } else {
      this.vy = 0;
    }
    if (wasGround && !this.onGround && this.vy <= 0) this.onGround = false;

    const moving = Math.hypot(this.vx, this.vz);
    if (this.onGround && moving > 0.4) {
      const before = this.bob;
      this.bob += dt * (moving * 1.55);
      this.stepDistance += dt * moving;
      if (this.stepDistance > 2.1) {
        this.stepDistance = 0;
        this.justStepped = true;
      }
      if (this.bob - before < 0) this.bob = 0;
    } else {
      this.bob += dt * 0.8;
    }
    if (this.y < -6) {
      this.respawn(world);
      this.health = Math.max(1, this.health - 10);
    }
  }
}

/** DDA voxel traversal. Returns the first non-air block and the face normal of the entry face. */
export function raycast(world, origin, dir, maxDist = 7) {
  let x = Math.floor(origin[0]);
  let y = Math.floor(origin[1]);
  let z = Math.floor(origin[2]);
  const stepX = dir[0] > 0 ? 1 : dir[0] < 0 ? -1 : 0;
  const stepY = dir[1] > 0 ? 1 : dir[1] < 0 ? -1 : 0;
  const stepZ = dir[2] > 0 ? 1 : dir[2] < 0 ? -1 : 0;
  const invX = dir[0] !== 0 ? 1 / Math.abs(dir[0]) : Infinity;
  const invY = dir[1] !== 0 ? 1 / Math.abs(dir[1]) : Infinity;
  const invZ = dir[2] !== 0 ? 1 / Math.abs(dir[2]) : Infinity;
  let tMaxX = dir[0] !== 0 ? (stepX > 0 ? x + 1 - origin[0] : origin[0] - x) * invX : Infinity;
  let tMaxY = dir[1] !== 0 ? (stepY > 0 ? y + 1 - origin[1] : origin[1] - y) * invY : Infinity;
  let tMaxZ = dir[2] !== 0 ? (stepZ > 0 ? z + 1 - origin[2] : origin[2] - z) * invZ : Infinity;
  let nx = 0;
  let ny = 0;
  let nz = 0;
  let t = 0;
  for (let i = 0; i < 96; i += 1) {
    const id = world.get(x, y, z);
    if (id !== AIR) return { x, y, z, id, nx, ny, nz, dist: t };
    if (tMaxX < tMaxY && tMaxX < tMaxZ) {
      x += stepX;
      t = tMaxX;
      tMaxX += invX;
      nx = -stepX;
      ny = 0;
      nz = 0;
    } else if (tMaxY < tMaxZ) {
      y += stepY;
      t = tMaxY;
      tMaxY += invY;
      nx = 0;
      ny = -stepY;
      nz = 0;
    } else {
      z += stepZ;
      t = tMaxZ;
      tMaxZ += invZ;
      nx = 0;
      ny = 0;
      nz = -stepZ;
    }
    if (t > maxDist) break;
  }
  return null;
}
