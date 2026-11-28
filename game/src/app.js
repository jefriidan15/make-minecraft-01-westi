// Browser entry: read the optional ?shot= query used for the four dossier screenshots, boot the
// game, and surface a readable error card if WebGL or a module failed.

import { Game } from './game.js';

const canvas = document.getElementById('view');
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const known = ['camp', 'crystal', 'tide', 'heart'];
const choice = shot && known.includes(shot) ? shot : null;

function fail(message) {
  const overlay = document.getElementById('overlay');
  overlay.style.display = 'flex';
  overlay.innerHTML = `<div class="card"><div class="eyebrow">EMBERDEEP</div><h1 style="font-size:40px">THE DEEP IS DARK</h1><div class="line"></div><p class="lede">${message}</p><p class="fine">A WebGL-capable desktop Chrome is required.</p></div>`;
}

try {
  const game = new Game(canvas, { shot: choice });
  if (choice) {
    document.body.dataset.shot = choice;
    window.__shotName = choice;
  }
  window.addEventListener('resize', () => game.renderer.resize());
} catch (err) {
  console.error(err);
  fail(String(err && err.message ? err.message : err));
}
