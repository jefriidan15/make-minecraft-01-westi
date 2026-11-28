// The rules of a tidebound run: the archipelago, the swimmer, the clock of the tide, the five blocks
// carried, the pearls taken and the ones set in the shrine, the air, and how the run ends. One step
// advances the tide, the body, whatever the mouse asked to mine or place, and the air.
import { AIR, BEACON, BLOCKS, CLAY, CORAL, DEEPROCK, EMBER, HOTBAR, MESSAGES, PEARLBED, PEARLS_NEEDED, PLAYER, SAND, SHELL, STONE, WOOD } from './config.js';
import { createPlayer } from './player.js';
import { createTide, updateTide } from './tide.js';
import { createWorld } from './world.js';

export const MODE_TITLE = 'title';
export const MODE_PLAY = 'play';
export const MODE_PAUSED = 'paused';
export const MODE_WON = 'won';
export const MODE_LOST = 'lost';

/** Mining one block of each kind fills the hotbar with this kind. */
const YIELD = {
  [SAND]: SAND,
  [CLAY]: CLAY,
  [CORAL]: CORAL,
  [WOOD]: WOOD,
  [STONE]: STONE,
  [SHELL]: SAND,
  [PEARLBED]: CLAY,
  [DEEPROCK]: STONE,
};

export function createGame(seed) {
  const world = createWorld(seed);
  const player = createPlayer(world);
  const body = player.body;
  const tide = createTide();
  const run = {
    mode: MODE_TITLE,
    time: 0,
    pearls: 0,
    placed: 0,
    slot: 0,
    inventory: { [SAND]: 6, [CLAY]: 4, [CORAL]: 2, [WOOD]: 4, [STONE]: 8 },
    air: PLAYER.airMax,
    dug: 0,
    built: 0,
    message: '',
    messageTime: 0,
    prompt: '',
    won: false,
    seed,
  };
  const particles = [];
  const events = [];
  const dirty = [];
  let clock = 0;
  let clockOverride = null;
  let mineCooldown = 0;
  let wasSwimming = false;

  function say(text, seconds = 2.6) {
    run.message = text;
    run.messageTime = seconds;
  }

  function reset() {
    world.generate();
    player.spawnAt(world.features.spawn);
    run.time = 0;
    run.pearls = 0;
    run.placed = 0;
    run.slot = 0;
    run.inventory = { [SAND]: 6, [CLAY]: 4, [CORAL]: 2, [WOOD]: 4, [STONE]: 8 };
    run.air = PLAYER.airMax;
    run.dug = 0;
    run.built = 0;
    run.message = '';
    run.messageTime = 0;
    run.prompt = '';
    run.won = false;
    particles.length = 0;
    dirty.length = 0;
    mineCooldown = 0;
    wasSwimming = false;
    tide.time = 0;
    updateTide(tide, 0);
    tide.horn = false;
    return run;
  }

  /** Break the aimed block, if one is in reach and the mining cooldown allows. */
  function mineAimed() {
    if (mineCooldown > 0) return false;
    const e = player.eye();
    const { forward } = look();
    const hit = world.raycast(e.x, e.y, e.z, forward[0], forward[1], forward[2], PLAYER.reach);
    if (!hit || !player.inReach(hit)) return false;
    const id = world.mine(hit.x, hit.y, hit.z);
    if (id === AIR) {
      if (hit.id === BEACON || hit.id === EMBER) say('The shrine holds firm', 1.6);
      return false;
    }
    mineCooldown = 0.16;
    run.dug += 1;
    const into = YIELD[id];
    if (into !== undefined) run.inventory[into] = (run.inventory[into] ?? 0) + 1;
    const color = BLOCKS[id].color;
    for (let i = 0; i < 12; i += 1) {
      particles.push({
        x: hit.x + 0.5,
        y: hit.y + 0.5,
        z: hit.z + 0.5,
        vx: (Math.random() - 0.5) * 3.2,
        vy: Math.random() * 3.4 + 0.6,
        vz: (Math.random() - 0.5) * 3.2,
        life: 0.55 + Math.random() * 0.35,
        color,
      });
    }
    dirty.push({ x: hit.x, z: hit.z });
    events.push({ type: 'mine', id });
    return true;
  }

  /** Place the selected block against the aimed face, if there is one, it is in reach and it is carried. */
  function placeAimed() {
    const id = HOTBAR[run.slot];
    if ((run.inventory[id] ?? 0) <= 0) {
      say(`No ${BLOCKS[id].name.toLowerCase()} left — mine some`, 1.8);
      return false;
    }
    const e = player.eye();
    const { forward } = look();
    const hit = world.raycast(e.x, e.y, e.z, forward[0], forward[1], forward[2], PLAYER.reach);
    if (!hit) return false;
    const tx = hit.x + hit.nx;
    const ty = hit.y + hit.ny;
    const tz = hit.z + hit.nz;
    if (player.overlaps(tx, ty, tz)) return false;
    if (!world.place(tx, ty, tz, id)) return false;
    run.inventory[id] -= 1;
    run.built += 1;
    dirty.push({ x: tx, z: tz });
    events.push({ type: 'place', id });
    return true;
  }

  function nearestPearl() {
    let best = null;
    let bestD = 2.9;
    for (const pearl of world.features.pearls) {
      if (pearl.taken) continue;
      const d = Math.hypot(pearl.x - body.x, pearl.y - (body.y + 0.9), pearl.z - body.z);
      if (d < bestD) {
        best = pearl;
        bestD = d;
      }
    }
    return best;
  }

  function atShrine() {
    const s = world.features.shrine;
    return Math.hypot(s.x - body.x, s.z - body.z) < 6 && Math.abs(s.y - (body.y + 0.9)) < 6;
  }

  /** E: take a dry pearl, or set the carried ones into the shrine. */
  function interact() {
    const pearl = nearestPearl();
    if (pearl) {
      if (pearl.y < tide.level + 0.1) {
        say('The pearl is under the tide — wait for low water', 2.6);
        return false;
      }
      pearl.taken = true;
      run.pearls += 1;
      events.push({ type: 'pearl' });
      say(`Pearl ${run.pearls} of ${PEARLS_NEEDED}`, 2);
      if (run.pearls === PEARLS_NEEDED) say('All six — carry them to the shrine', 3.4);
      return true;
    }
    if (atShrine()) {
      if (run.placed >= PEARLS_NEEDED) {
        say('The shrine is full', 2);
        return false;
      }
      if (run.pearls === 0) {
        say(`The shrine wants ${PEARLS_NEEDED} pearls — you carry none`, 2.4);
        return false;
      }
      run.placed += run.pearls;
      run.pearls = 0;
      events.push({ type: 'placePearl' });
      if (run.placed >= PEARLS_NEEDED) {
        run.placed = PEARLS_NEEDED;
        run.mode = MODE_WON;
        run.won = true;
        events.push({ type: 'win' });
      } else {
        say(`${run.placed} of ${PEARLS_NEEDED} pearls set — the lamp is warming`, 2.8);
      }
      return true;
    }
    return false;
  }

  function look() {
    const cp = Math.cos(body.pitch);
    return {
      forward: [-Math.sin(body.yaw) * cp, Math.sin(body.pitch), -Math.cos(body.yaw) * cp],
    };
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.vy -= 18 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
    }
  }

  function lose(kind) {
    if (run.mode !== MODE_PLAY) return;
    run.mode = MODE_LOST;
    run.message = kind === 'fell' ? MESSAGES.fell : MESSAGES.drowned;
    events.push({ type: kind === 'fell' ? 'fall' : 'drown' });
  }

  /** One fixed step of play. `controls` carries the wish direction, jump and the mouse's asks. */
  function step(dt, controls) {
    if (run.mode !== MODE_PLAY) return;
    clock += dt;
    run.time += dt;
    if (run.messageTime > 0) {
      run.messageTime -= dt;
      if (run.messageTime <= 0) run.message = '';
    }
    updateTide(tide, dt);
    if (tide.horn) events.push({ type: 'horn' });

    player.update(dt, controls.wish, controls.jump, tide.level);
    if (controls.slot >= 0) run.slot = controls.slot;

    // Air: the head is under whenever the eye is below the sea.
    const eyeY = body.y + PLAYER.eye;
    if (eyeY < tide.level) {
      run.air = Math.max(0, run.air - dt * PLAYER.airDrain);
      if (run.air <= 0) {
        lose('drowned');
      }
    } else {
      run.air = Math.min(PLAYER.airMax, run.air + dt * PLAYER.airRefill);
    }

    // A splash when the swimmer drops under or lifts out.
    if (body.swimming !== wasSwimming) {
      if (body.swimming) events.push({ type: 'splash' });
      wasSwimming = body.swimming;
    }

    mineCooldown = Math.max(0, mineCooldown - dt);
    if (controls.mine) mineAimed();
    if (controls.place) placeAimed();

    updateParticles(dt);
    if (body.y < -4) lose('fell');

    // What the player is standing next to, for the E prompt.
    const pearl = nearestPearl();
    if (pearl) run.prompt = pearl.y < tide.level + 0.1 ? 'The pearl is under the tide' : 'E — take the pearl';
    else if (atShrine() && run.placed < PEARLS_NEEDED) run.prompt = run.pearls + run.placed >= PEARLS_NEEDED ? 'E — wake the lighthouse' : `E — set pearls in the shrine (${run.pearls} carried)`;
    else run.prompt = '';
  }

  function takeEvents() {
    const taken = events.slice();
    events.length = 0;
    return taken;
  }

  function takeDirty() {
    const taken = dirty.slice();
    dirty.length = 0;
    return taken;
  }

  reset();
  return {
    seed,
    world,
    player,
    body,
    tide,
    run,
    particles,
    get clock() {
      return clockOverride ?? clock;
    },
    setClockOverride(value) {
      clockOverride = value;
    },
    reset,
    step,
    interact,
    look,
    takeEvents,
    takeDirty,
    mineAimed,
    placeAimed,
    say,
  };
}
