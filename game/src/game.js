// Game: the loop that ties the cavern, the delver, the tide and the HUD together. Mining and
// placing, heat and health, the camp forge, ember shards, the Heart, sound and particles all live
// here; the renderer and HUD only draw what this file decides.

import { World, CAMP_CENTER, FORGE_POS, HEART_POS, WORLD_D } from './cavern.js';
import { Renderer } from './render.js';
import { Player, raycast, EYE_HEIGHT, PLAYER_HALF, PLAYER_HEIGHT } from './player.js';
import { Input } from './input.js';
import { Tide } from './lava.js';
import { Hud } from './hud.js';
import { Sfx } from './audio.js';
import { prepareShotWorld, SHOT_CONFIG } from './shots.js';
import { Rng } from './rng.js';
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
  HEARTLIT,
  VENT,
  MOSS,
  BLOCK_ORDER,
  BLOCKS,
  PICK_SPEED,
  SHARDS_TOTAL,
  isBreakable,
} from './palette.js';

const SEED = 734213;
const MAX_PARTICLES = 900;

const CHIP_COLORS = {
  [BASALT]: [0.44, 0.4, 0.5],
  [STONE]: [0.64, 0.6, 0.56],
  [OBSIDIAN]: [0.22, 0.15, 0.34],
  [EMBERSTONE]: [1.0, 0.46, 0.16],
  [CRYSTAL]: [0.46, 0.96, 1.0],
  [LAVA]: [1.0, 0.42, 0.1],
  [ORE]: [1.0, 0.68, 0.2],
  [SHARD]: [1.0, 0.86, 0.46],
  [BRICK]: [0.62, 0.5, 0.44],
  [FORGE]: [1.0, 0.55, 0.2],
  [HEART]: [1.0, 0.4, 0.15],
  [HEARTLIT]: [1.0, 0.7, 0.25],
  [VENT]: [1.0, 0.5, 0.16],
  [MOSS]: [0.4, 1.0, 0.7],
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

function lookAngles(from, to) {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const dz = to[2] - from[2];
  const flat = Math.hypot(dx, dz) || 1;
  return { yaw: Math.atan2(dx, dz), pitch: Math.atan2(dy, flat) };
}

export class Game {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.seed = options.seed ?? SEED;
    this.shotName = options.shot || null;
    this.world = new World(this.seed).generate();
    if (this.shotName && SHOT_CONFIG[this.shotName]) prepareShotWorld(this.world, this.shotName);
    this.renderer = new Renderer(canvas, this.world);
    this.player = new Player(this.world);
    this.tide = new Tide(2);
    this.hud = new Hud();
    this.sfx = new Sfx();
    this.rng = new Rng(0x51a7c0de);
    this.selected = 0;
    this.started = false;
    this.paused = false;
    this.won = false;
    this.dead = false;
    this.mining = false;
    this.mineProgress = 0;
    this.mineKey = '';
    this.chipTimer = 0;
    this.emberTimer = 0;
    this.lavaTick = 0;
    this.anim = 0;
    this.shot = null;
    this.shotFrames = 0;
    this.target = null;
    this.particles = [];
    this.particleData = new Float32Array(MAX_PARTICLES * 7);
    this.flags = { firstCrystal: false, firstOre: false, tideWarned: false, lowTide: false };
    this.lastTime = 0;
    this.shotStart = typeof performance !== 'undefined' ? performance.now() : 0;
    this.camera = { x: CAMP_CENTER.x, y: 40.5, z: CAMP_CENTER.z + 18, yaw: Math.PI, pitch: -0.22, fov: 64 };

    this.input = new Input(canvas, {
      click: (button, locked) => this.onClick(button, locked),
      lockChange: (locked) => this.onLockChange(locked),
    });
    this.bindUi();
    this.hud.root.style.opacity = '0';

    if (this.shotName && SHOT_CONFIG[this.shotName]) this.startShot();
    else {
      this.hud.selectHotbar(this.selected);
      this.hud.update(this.hudState());
    }

    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
    window.__emberdeep = { game: this, world: this.world, player: this.player };
  }

  bindUi() {
    const overlay = document.getElementById('overlay');
    overlay.addEventListener('click', () => {
      if (!this.started) this.begin();
    });
    document.getElementById('resumeBtn').addEventListener('click', (e) => {
      e.stopPropagation();
      this.setPaused(false);
    });
    document.getElementById('pauseRestart').addEventListener('click', (e) => {
      e.stopPropagation();
      this.restart();
    });
    document.getElementById('winRestart').addEventListener('click', (e) => {
      e.stopPropagation();
      this.restart();
    });
    document.getElementById('deadRestart').addEventListener('click', (e) => {
      e.stopPropagation();
      this.restart();
    });
    const respawn = document.getElementById('deadRespawn');
    if (respawn) {
      respawn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.respawnAfterDeath();
      });
    }
  }

  startShot() {
    const cfg = SHOT_CONFIG[this.shotName];
    this.shot = cfg;
    this.started = true;
    this.paused = false;
    this.hud.hideStart();
    this.hud.root.style.opacity = '1';
    this.hud.showPause(false);
    this.hud.showWin(false);
    this.hud.showDead(false);
    const stats = cfg.stats;
    this.player.health = stats.health;
    this.player.heat = stats.heat;
    this.player.crystals = stats.crystals;
    this.player.shards = stats.shards;
    this.player.pickTier = stats.pickTier;
    this.shotDepth = stats.depth;
    this.player.x = cfg.camera.x;
    this.player.y = cfg.camera.y - EYE_HEIGHT;
    this.player.z = cfg.camera.z;
    this.player.yaw = cfg.camera.yaw;
    this.player.pitch = cfg.camera.pitch;
    this.tide.setTime(cfg.tideTime);
    this.hud.selectHotbar(cfg.hotbar ?? 0);
    this.hud.prompt(null);
    this.hud.ring(0);
    this.hud.update(this.hudState());
  }

  begin() {
    if (this.started) return;
    this.started = true;
    this.hud.hideStart();
    this.hud.root.style.opacity = '1';
    this.sfx.ensure();
    this.hud.toast('THE CAVERN IS BREATHING — WATCH THE TIDE', 2800);
    this.input.requestLock();
  }

  onClick(button, locked) {
    if (this.shotName) return;
    if (!this.started) {
      this.begin();
      return;
    }
    if (this.won || this.dead || this.paused) return;
    if (!locked) {
      this.input.requestLock();
      return;
    }
    if (button === 0) this.mining = true;
    if (button === 2) this.placeBlock();
  }

  onLockChange(locked) {
    if (this.shotName) return;
    if (!locked && this.started && !this.paused && !this.won && !this.dead) this.setPaused(true);
  }

  setPaused(paused) {
    if (this.shotName) return;
    if (this.won || this.dead) return;
    this.paused = paused;
    this.hud.showPause(paused);
    if (paused) {
      this.mining = false;
      this.input.releaseLock();
    } else {
      this.input.requestLock();
    }
  }

  handleKeys() {
    const keys = this.input.takeKeys();
    for (const code of keys) {
      if (code.startsWith('Digit')) {
        const n = Number(code.slice(5));
        if (n >= 1 && n <= BLOCK_ORDER.length) {
          this.selected = n - 1;
          this.hud.selectHotbar(this.selected);
        }
      } else if (code === 'KeyF') {
        this.player.lantern = !this.player.lantern;
        this.hud.toast(this.player.lantern ? 'LANTERN LIT' : 'LANTERN OUT', 1000);
      } else if (code === 'KeyM') {
        const muted = this.sfx.toggleMute();
        this.hud.toast(muted ? 'SOUND MUTED' : 'SOUND ON', 1000);
      } else if (code === 'KeyE') {
        this.interact();
      }
    }
    const wheel = this.input.takeWheel();
    if (wheel !== 0) {
      this.selected = (this.selected + wheel + BLOCK_ORDER.length) % BLOCK_ORDER.length;
      this.hud.selectHotbar(this.selected);
    }
  }

  loop(now) {
    requestAnimationFrame(this.loop);
    const t = now / 1000;
    let dt = this.lastTime ? t - this.lastTime : 0.016;
    this.lastTime = t;
    dt = clamp(dt, 0, 0.05);
    this.anim += dt;

    if (this.shot) {
      this.tide.setTime(this.shot.tideTime);
      this.hud.update(this.hudState());
      this.render(dt);
      this.shotFrames += 1;
      if (this.shotFrames === 3) {
        window.__shotReady = true;
        window.__shotMs = Math.round(performance.now() - this.shotStart);
      }
      return;
    }

    if (this.started && !this.paused && !this.won && !this.dead) this.update(dt);
    else this.player.bob += dt * 0.55;
    this.render(dt);
  }

  update(dt) {
    const p = this.player;
    if (this.input.locked) {
      const [dx, dy] = this.input.mouseDelta();
      p.yaw -= dx * 0.0023;
      p.pitch = clamp(p.pitch - dy * 0.0023, -1.45, 1.45);
    }
    this.handleKeys();
    p.update(dt, this.input, this.world);
    if (p.justStepped) {
      this.sfx.step();
      p.justStepped = false;
    }
    this.tide.update(dt);
    this.updateSurvival(dt);
    if (this.dead) {
      this.hud.update(this.hudState());
      return;
    }
    this.updateMining(dt);
    this.updateInteraction();
    this.updateParticles(dt);
    this.updateAmbient(dt);
    this.hud.update(this.hudState());
    this.sfx.setTide(this.tide.mix);
  }

  updateSurvival(dt) {
    const p = this.player;
    const fx = Math.floor(p.x);
    const fz = Math.floor(p.z);
    const feet = Math.floor(p.y + 0.08);
    const feetBlock = this.world.get(fx, feet, fz);
    const level = this.tide.level;
    const atLevel = this.world.get(fx, Math.floor(level - 0.15), fz) === AIR;
    const inLava = feetBlock === LAVA || (p.y < level - 0.05 && atLevel && this.world.get(fx, feet, fz) === AIR);
    const depth = Math.max(0, 37 - p.y);
    let heatRate = depth * 0.055;
    if (inLava) heatRate += 30;
    else if (p.y < level + 2.6) heatRate += (level + 2.6 - p.y) * 0.7;

    const crystalDist = this.world.crystalLightAt(p.x, p.y + 1, p.z, 8);
    if (crystalDist < 8) heatRate -= (1 - crystalDist / 8) * 10.5;
    const campDist = Math.hypot(p.x - CAMP_CENTER.x, p.z - CAMP_CENTER.z);
    const atCamp = campDist < 13 && p.y > 29;
    if (atCamp) heatRate -= 8.5;
    p.heat = clamp(p.heat + heatRate * dt, 0, 100);

    if (inLava) {
      p.health -= 27 * dt;
      this.lavaTick += dt;
      if (this.lavaTick > 0.32) {
        this.lavaTick = 0;
        this.hud.flash();
        this.burst(p.x, level + 0.2, p.z, [1, 0.45, 0.12], 4, 2.6);
        if (this.sfx.ctx) this.sfx.mine(2.4);
      }
      if (p.health <= 0) {
        p.health = 0;
        this.die('THE TIDE TOOK YOU', 'The lava closes over your lantern. You wake at camp with your crystals and shards — the cavern is patient.');
        return;
      }
    } else if (atCamp && p.heat < 55) {
      p.health = Math.min(100, p.health + 2.4 * dt);
    }

    if (p.heat >= 100) {
      p.heat = 100;
      this.die('THE HEAT TOOK YOU', 'Your lantern gutters and the dark pours in. You wake at camp, crystals still in your pack.');
    }
  }

  updateInteraction() {
    const p = this.player;
    const forgeDist = Math.hypot(p.x - (FORGE_POS.x + 0.5), p.y - (FORGE_POS.y + 0.5), p.z - (FORGE_POS.z + 0.5));
    const heartDist = Math.hypot(p.x - (HEART_POS.x + 0.5), p.y - (HEART_POS.y + 0.5), p.z - (HEART_POS.z + 0.5));
    this.forgeNear = forgeDist < 4.6;
    this.heartNear = heartDist < 5.2;
    const t = this.target;
    let prompt = '';
    if (this.forgeNear) {
      prompt = p.pickTier < 2
        ? `PRESS <b>E</b> — FORGE A ${p.pickTier === 0 ? 'II' : 'III'} PICK · 10 CRYSTALS`
        : 'PICK III — THE FORGE HAS NOTHING LEFT TO GIVE';
    } else if (this.heartNear) {
      prompt = p.shards >= SHARDS_TOTAL
        ? 'PRESS <b>E</b> — LIGHT THE EMBER HEART'
        : `THE EMBER HEART IS COLD · ${p.shards} / ${SHARDS_TOTAL} SHARDS`;
    } else if (t && t.id === CRYSTAL) {
      prompt = 'HOLD <b>LMB</b> — MINE GLOW CRYSTAL';
    } else if (t && t.id === SHARD) {
      prompt = 'HOLD <b>LMB</b> — CLAIM AN EMBER SHARD';
    } else if (t && t.id === LAVA) {
      prompt = '<b>LAVA</b> — DO NOT TOUCH';
    } else if (t && t.id === FORGE) {
      prompt = 'THE CAMP FORGE — PRESS <b>E</b> TO UPGRADE';
    }
    this.hud.prompt(prompt);
  }

  updateMining(dt) {
    const p = this.player;
    const eye = p.eye();
    const cp = Math.cos(p.pitch);
    const dir = [Math.sin(p.yaw) * cp, Math.sin(p.pitch), Math.cos(p.yaw) * cp];
    const target = raycast(this.world, eye, dir, 6.5);
    this.target = target;
    if (!target || !this.input.buttons.has(0) || this.paused || this.dead || this.won) {
      this.mineProgress = 0;
      this.mineKey = '';
      this.hud.ring(0);
      return;
    }
    if (!isBreakable(target.id)) {
      this.mineProgress = 0;
      this.hud.ring(0);
      return;
    }
    const key = `${target.x},${target.y},${target.z}`;
    if (key !== this.mineKey) {
      this.mineKey = key;
      this.mineProgress = 0;
    }
    const def = this.blockDef(target.id);
    const speed = PICK_SPEED[p.pickTier] || 1;
    this.mineProgress += (dt * speed) / def.hardness;
    this.hud.ring(this.mineProgress);
    this.chipTimer -= dt;
    if (this.chipTimer <= 0) {
      this.chipTimer = 0.16;
      this.sfx.mine(def.hardness);
      this.spawnBlockChips(target.x, target.y, target.z, 2, 0.5);
    }
    if (this.mineProgress >= 1) {
      this.breakBlock(target);
      this.mineProgress = 0;
      this.hud.ring(0);
    }
  }

  blockDef(id) {
    return BLOCKS[id] ?? { hardness: 1 };
  }

  breakBlock(target) {
    const id = this.world.get(target.x, target.y, target.z);
    if (!isBreakable(id)) return;
    this.world.setBlock(target.x, target.y, target.z, AIR);
    this.spawnBlockChips(target.x + 0.5, target.y + 0.5, target.z + 0.5, 9, 1.7, id);
    this.sfx.crack(id === ORE || id === SHARD || id === OBSIDIAN ? 2 : 1);
    const p = this.player;
    if (id === CRYSTAL) {
      p.crystals += 1;
      this.sfx.chime();
      this.burst(target.x + 0.5, target.y + 0.6, target.z + 0.5, [0.45, 0.95, 1], 5, 1.9);
      if (!this.flags.firstCrystal) {
        this.flags.firstCrystal = true;
        this.hud.toast('GLOW CRYSTAL · LIGHT, CURRENCY, COOLING', 2600);
      }
    } else if (id === ORE) {
      p.crystals += 3;
      this.sfx.chime();
      this.burst(target.x + 0.5, target.y + 0.6, target.z + 0.5, [1, 0.7, 0.24], 7, 2.2);
      if (!this.flags.firstOre) {
        this.flags.firstOre = true;
        this.hud.toast('EMBER ORE · +3 GLOW CRYSTALS', 2200);
      }
    } else if (id === SHARD) {
      p.shards += 1;
      this.sfx.shard();
      this.burst(target.x + 0.5, target.y + 0.7, target.z + 0.5, [1, 0.85, 0.45], 18, 3.2);
      this.hud.toast(`EMBER SHARD ${p.shards} / ${SHARDS_TOTAL}`, 2400);
      if (p.shards >= SHARDS_TOTAL) this.hud.toast('ALL TWELVE SHARDS — FIND THE EMBER HEART', 3600);
    }
  }

  placeBlock() {
    const p = this.player;
    if (!this.target) return;
    const t = this.target;
    const px = t.x + t.nx;
    const py = t.y + t.ny;
    const pz = t.z + t.nz;
    if (!this.world.inside(px, py, pz)) return;
    if (this.world.get(px, py, pz) !== AIR) return;
    if (this.blockOverlapsPlayer(px, py, pz)) {
      this.sfx.deny();
      return;
    }
    const id = BLOCK_ORDER[this.selected];
    this.world.setBlock(px, py, pz, id);
    this.sfx.place();
    this.spawnBlockChips(px + 0.5, py + 0.5, pz + 0.5, 4, 0.9, id);
    if (id === CRYSTAL) this.hud.toast('CRYSTAL PLANTED — IT COOLS THE AIR', 1600);
  }

  blockOverlapsPlayer(px, py, pz) {
    const p = this.player;
    const minX = p.x - PLAYER_HALF;
    const maxX = p.x + PLAYER_HALF;
    const minZ = p.z - PLAYER_HALF;
    const maxZ = p.z + PLAYER_HALF;
    return px < maxX && px + 1 > minX && pz < maxZ && pz + 1 > minZ && py < p.y + PLAYER_HEIGHT && py + 1 > p.y;
  }

  interact() {
    const p = this.player;
    if (this.forgeNear) {
      if (p.pickTier >= 2) {
        this.hud.toast('PICK III IS ALREADY YOURS', 1400);
        return;
      }
      if (p.crystals < 10) {
        this.sfx.deny();
        this.hud.toast(`THE FORGE WANTS 10 CRYSTALS — YOU HAVE ${p.crystals}`, 2000);
        return;
      }
      p.crystals -= 10;
      p.pickTier += 1;
      this.sfx.forge();
      this.burst(FORGE_POS.x + 0.5, FORGE_POS.y + 1.2, FORGE_POS.z + 0.5, [1, 0.62, 0.22], 26, 3.4);
      this.hud.toast(`PICK ${p.pickTier === 1 ? 'II' : 'III'} FORGED — FASTER DIGGING`, 2600);
      return;
    }
    if (this.heartNear) {
      if (p.shards < SHARDS_TOTAL) {
        this.sfx.deny();
        this.hud.toast(`THE HEART NEEDS ALL 12 SHARDS — ${p.shards} SET`, 2000);
        return;
      }
      this.lightHeart();
      return;
    }
    this.hud.toast('NOTHING TO INTERACT WITH HERE', 1100);
  }

  lightHeart() {
    this.world.setBlock(HEART_POS.x, HEART_POS.y, HEART_POS.z, HEARTLIT);
    this.won = true;
    this.mining = false;
    this.input.releaseLock();
    this.sfx.win();
    this.burst(HEART_POS.x + 0.5, HEART_POS.y + 0.5, HEART_POS.z + 0.5, [1, 0.72, 0.28], 120, 5.5);
    this.hud.prompt(null);
    this.hud.ring(0);
    this.hud.showWin(true, `${this.player.shards} / ${SHARDS_TOTAL} SHARDS · ${this.player.crystals} CRYSTALS · PICK ${['I', 'II', 'III'][this.player.pickTier]}`);
  }

  die(title, text) {
    if (this.dead || this.won) return;
    this.dead = true;
    this.mining = false;
    this.sfx.collapse();
    this.input.releaseLock();
    this.hud.prompt(null);
    this.hud.ring(0);
    this.hud.showDead(true, title, text);
  }

  respawnAfterDeath() {
    this.dead = false;
    this.player.respawn(this.world);
    this.player.health = 100;
    this.player.heat = 16;
    this.hud.showDead(false);
    this.hud.toast('BACK AT CAMP — THE TIDE KEEPS ITS RHYTHM', 2400);
    if (this.started) this.input.requestLock();
  }

  restart() {
    this.world = new World(this.seed).generate();
    this.renderer.dispose();
    this.renderer.world = this.world;
    this.renderer.buildAllChunks();
    this.renderer.lavaLevel = -1;
    this.player = new Player(this.world);
    this.player.lantern = true;
    this.tide = new Tide(2);
    this.dead = false;
    this.won = false;
    this.paused = false;
    this.mining = false;
    this.mineProgress = 0;
    this.target = null;
    this.particles = [];
    this.selected = 0;
    this.flags = { firstCrystal: false, firstOre: false, tideWarned: false, lowTide: false };
    this.hud.showWin(false);
    this.hud.showDead(false);
    this.hud.showPause(false);
    this.hud.selectHotbar(0);
    this.hud.prompt(null);
    this.hud.ring(0);
    this.hud.update(this.hudState());
    this.started = true;
    this.hud.hideStart();
    this.hud.root.style.opacity = '1';
    this.input.requestLock();
  }

  updateAmbient(dt) {
    this.emberTimer -= dt;
    if (this.emberTimer > 0) return;
    this.emberTimer = 0.14;
    const p = this.player;
    const a = this.rng.float(0, Math.PI * 2);
    const r = this.rng.float(5, 19);
    const x = p.x + Math.cos(a) * r;
    const z = p.z + Math.sin(a) * r;
    const y = this.tide.level + this.rng.float(0.1, 3.4);
    if (x < 3 || z < 3 || x > this.world.w - 3 || z > WORLD_D - 3) return;
    if (this.world.get(Math.floor(x), Math.floor(y), Math.floor(z)) !== AIR) return;
    this.addParticle(x, y, z, this.rng.float(-0.16, 0.16), this.rng.float(0.35, 1.0), this.rng.float(-0.16, 0.16), [1, this.rng.float(0.3, 0.62), 0.08], this.rng.float(0.06, 0.13), false, 0.02, 1.6);
  }

  spawnBlockChips(x, y, z, count, power, forcedId = 0) {
    const id = forcedId || this.world.get(Math.floor(x), Math.floor(y), Math.floor(z));
    const color = CHIP_COLORS[id] || [0.7, 0.66, 0.6];
    for (let i = 0; i < count; i += 1) {
      this.addParticle(
        x + this.rng.float(-0.32, 0.32),
        y + this.rng.float(-0.32, 0.32),
        z + this.rng.float(-0.32, 0.32),
        this.rng.float(-power, power),
        this.rng.float(0.6, power * 1.7),
        this.rng.float(-power, power),
        color,
        this.rng.float(0.08, 0.2),
        true,
        9.5,
        this.rng.float(0.45, 0.95),
      );
    }
  }

  burst(x, y, z, color, count, power) {
    for (let i = 0; i < count; i += 1) {
      this.addParticle(
        x + this.rng.float(-0.2, 0.2),
        y + this.rng.float(-0.2, 0.2),
        z + this.rng.float(-0.2, 0.2),
        this.rng.float(-power, power),
        this.rng.float(0.2, power),
        this.rng.float(-power, power),
        color,
        this.rng.float(0.07, 0.22),
        true,
        5.5,
        this.rng.float(0.6, 1.5),
      );
    }
  }

  addParticle(x, y, z, vx, vy, vz, color, size, gravity, drag, life) {
    if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
    this.particles.push({
      x, y, z, vx, vy, vz, color, size, gravity, drag, life, max: life,
    });
  }

  updateParticles(dt) {
    const alive = [];
    for (const p of this.particles) {
      p.life -= dt;
      if (p.life <= 0) continue;
      p.vy -= p.gravity * dt;
      p.vx *= 1 - p.drag * dt;
      p.vz *= 1 - p.drag * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      alive.push(p);
    }
    this.particles = alive;
  }

  buildParticleData() {
    const data = this.particleData;
    let n = 0;
    for (const p of this.particles) {
      if (n >= MAX_PARTICLES) break;
      const o = n * 7;
      const fade = Math.min(1, p.life / Math.max(0.08, p.max * 0.4));
      data[o] = p.x;
      data[o + 1] = p.y;
      data[o + 2] = p.z;
      data[o + 3] = p.color[0] * fade;
      data[o + 4] = p.color[1] * fade;
      data[o + 5] = p.color[2] * fade;
      data[o + 6] = p.size;
      n += 1;
    }
    return { data, count: n };
  }

  hudState() {
    const p = this.player;
    return {
      health: p.health,
      heat: p.heat,
      crystals: p.crystals,
      shards: p.shards,
      pickTier: p.pickTier,
      depth: this.shot ? this.shotDepth : Math.max(0, 37 - p.y),
      tideMix: this.tide.mix,
      tideState: this.tide.state(),
      tideRising: this.tide.rising,
      tideNext: this.tide.nextPeakText(),
      tideNextSeconds: this.tide.secondsToPeak,
      muted: this.sfx.muted,
    };
  }

  render() {
    const p = this.player;
    let camera;
    if (this.shot) {
      camera = this.shot.camera;
    } else if (!this.started) {
      const t = this.anim * 0.11;
      const eye = [CAMP_CENTER.x + Math.cos(t) * 17, 41.2, CAMP_CENTER.z + Math.sin(t) * 17];
      const angles = lookAngles(eye, [CAMP_CENTER.x, 38.5, CAMP_CENTER.z]);
      camera = { x: eye[0], y: eye[1], z: eye[2], yaw: angles.yaw, pitch: angles.pitch, fov: 64 };
    } else {
      const eye = p.eye();
      camera = { x: eye[0], y: eye[1], z: eye[2], yaw: p.yaw, pitch: p.pitch, fov: 64 };
    }
    const particles = this.buildParticleData();
    this.renderer.draw(camera, {
      lantern: this.shot ? true : p.lantern,
      time: this.anim,
      lavaLevel: this.tide.level,
      particles,
      target: this.shot ? null : this.target,
      mineProgress: this.mineProgress,
    });
  }
}
