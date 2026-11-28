// Boot and the one loop: read input, advance the game in fixed sixtieths, hand the frame to the
// renderer and the HUD, and play the sounds the run asks for. ?seed=N grows another archipelago;
// ?shot=start|play|build|end stages a screenshot scene instead and sets window.__shotReady.
import { DEFAULT_SEED, STEP } from './config.js';
import { createAudio } from './audio.js';
import { MODE_LOST, MODE_PAUSED, MODE_PLAY, MODE_TITLE, MODE_WON, createGame } from './game.js';
import { createHud } from './hud.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';
import { clamp } from './gl.js';

const MAX_FRAME = 0.2;
const SENSITIVITY = 0.0023;
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : DEFAULT_SEED;

const canvas = document.getElementById('game');
const game = createGame(seed);
const renderer = createRenderer(canvas);
const hud = createHud(document.getElementById('ui'));
const audio = createAudio();
const input = createInput(canvas);

renderer.setWorld(game.world);
// A small handle for local play-testing and the screenshot pass.
window.__game = game;
window.__renderer = renderer;

function resize() {
  renderer.resize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', resize);
resize();

function startRun() {
  game.reset();
  game.run.mode = MODE_PLAY;
  renderer.setWorld(game.world);
  audio.unlock();
  audio.startSurf();
}

function advance(dt) {
  const state = input.take();
  const playing = game.run.mode === MODE_PLAY;
  if (playing && input.locked) {
    game.body.yaw -= state.dx * SENSITIVITY;
    game.body.pitch = clamp(game.body.pitch - state.dy * SENSITIVITY, -1.45, 1.45);
  }

  for (const action of state.actions) {
    if (action === 'click') {
      if (game.run.mode === MODE_TITLE || game.run.mode === MODE_WON || game.run.mode === MODE_LOST) {
        startRun();
      } else if (game.run.mode === MODE_PAUSED) {
        game.run.mode = MODE_PLAY;
      }
    } else if (action === 'confirm' && game.run.mode === MODE_TITLE) {
      startRun();
    } else if (action === 'pause') {
      if (game.run.mode === MODE_PLAY) {
        game.run.mode = MODE_PAUSED;
        if (document.pointerLockElement) document.exitPointerLock();
      } else if (game.run.mode === MODE_PAUSED) {
        game.run.mode = MODE_PLAY;
      }
    } else if (action === 'restart') {
      startRun();
    } else if (action === 'interact' && game.run.mode === MODE_PLAY) {
      game.interact();
    }
  }

  let steps = 0;
  while (game.run.mode === MODE_PLAY && dt > 0 && steps < 12) {
    const controls = {
      wish: input.wish(game.body.yaw),
      jump: input.jump(),
      mine: state.mine,
      place: state.place,
      slot: state.slot,
    };
    game.step(STEP, controls);
    state.mine = false;
    state.place = false;
    dt -= STEP;
    steps += 1;
  }

  for (const event of game.takeEvents()) {
    if (event.type === 'mine') audio.thock();
    else if (event.type === 'place') audio.thunk();
    else if (event.type === 'pearl') audio.chime();
    else if (event.type === 'placePearl') audio.chime();
    else if (event.type === 'horn') audio.horn();
    else if (event.type === 'splash') audio.splash();
    else if (event.type === 'win') audio.fanfare();
    else if (event.type === 'drown') audio.drown();
  }
  for (const cell of game.takeDirty()) renderer.rebuildAt(cell.x, cell.z);

  hud.update(game, input.locked);
  renderer.draw(game);
}

function loop() {
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    advance(dt);
  }
  requestAnimationFrame(frame);
}

function runShot(name) {
  stageShot(name, game);
  renderer.setWorld(game.world);
  hud.update(game, true);
  let painted = 0;
  function paint() {
    renderer.draw(game);
    hud.update(game, true);
    painted += 1;
    if (painted < 4) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

if (shot) {
  runShot(shot);
} else {
  canvas.addEventListener('click', () => {
    if (game.run.mode === MODE_PLAY && !document.pointerLockElement) canvas.requestPointerLock();
  });
  document.addEventListener('pointerlockchange', () => {
    if (!document.pointerLockElement && game.run.mode === MODE_PLAY) game.run.mode = MODE_PAUSED;
  });
  loop();
}
