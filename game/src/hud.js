// HUD: plain DOM over the canvas. Bars, counters, the six-slot hotbar, the tide gauge, the mining
// ring, prompts and the start / pause / win / collapse cards.

import { BLOCK_ORDER, BLOCKS, SWATCH, PICK_NAMES, SHARDS_TOTAL, TIDE_LOW, TIDE_HIGH } from './palette.js';

const $ = (id) => document.getElementById(id);

export class Hud {
  constructor() {
    this.healthFill = $('healthFill');
    this.healthVal = $('healthVal');
    this.heatFill = $('heatFill');
    this.heatVal = $('heatVal');
    this.crystalCount = $('crystalCount');
    this.shardCount = $('shardCount');
    this.pickTier = $('pickTier');
    this.depthText = $('depthText');
    this.tideFill = $('tideFill');
    this.tideState = $('tideState');
    this.tideLevel = $('tideLevel');
    this.tideNext = $('tideNext');
    this.promptEl = $('prompt');
    this.toastEl = $('toast');
    this.ringEl = $('ring');
    this.ringCircle = this.ringEl.querySelector('circle');
    this.hitFlash = $('hitFlash');
    this.muteTag = $('muteTag');
    this.hotbar = $('hotbar');
    this.root = $('hud');
    this.overlay = $('overlay');
    this.pauseEl = $('pause');
    this.winEl = $('win');
    this.deadEl = $('dead');
    this.deadTitle = $('deadTitle');
    this.deadText = $('deadText');
    this.winTally = $('winTally');
    this.toastTimer = 0;
    this.flashTimer = 0;
    this.slots = [];
    this.buildHotbar(0);
  }

  buildHotbar(selected) {
    this.hotbar.innerHTML = '';
    this.slots = [];
    BLOCK_ORDER.forEach((id, i) => {
      const slot = document.createElement('div');
      slot.className = 'slot' + (i === selected ? ' on' : '');
      slot.innerHTML = `<span class="num">${i + 1}</span><span class="sw" style="background:${SWATCH[id]}"></span><span class="nm">${BLOCKS[id].name.toUpperCase()}</span>`;
      this.hotbar.appendChild(slot);
      this.slots.push(slot);
    });
  }

  selectHotbar(index) {
    this.slots.forEach((slot, i) => slot.classList.toggle('on', i === index));
  }

  update(s) {
    this.healthFill.style.width = `${Math.max(0, Math.min(100, s.health))}%`;
    this.healthVal.textContent = String(Math.max(0, Math.ceil(s.health)));
    this.heatFill.style.width = `${Math.max(0, Math.min(100, s.heat))}%`;
    this.heatVal.textContent = String(Math.max(0, Math.round(s.heat)));
    this.heatFill.style.filter = s.heat > 75 ? 'brightness(1.35) saturate(1.3)' : 'none';
    this.crystalCount.textContent = String(s.crystals);
    this.shardCount.textContent = String(Math.min(SHARDS_TOTAL, s.shards));
    this.pickTier.textContent = PICK_NAMES[s.pickTier] || PICK_NAMES[0];
    this.depthText.textContent = `${Math.max(0, Math.round(s.depth))} m`;
    const mix = Math.max(0, Math.min(1, s.tideMix));
    this.tideFill.style.width = `${8 + mix * 92}%`;
    this.tideState.textContent = s.tideState;
    this.tideState.style.color = mix > 0.8 ? '#ff8a4c' : '#ffe1c4';
    const metres = (TIDE_LOW + (TIDE_HIGH - TIDE_LOW) * mix).toFixed(1);
    this.tideLevel.textContent = `${metres} m · ${s.tideRising ? 'RISING' : 'FALLING'}`;
    this.tideNext.innerHTML = `PEAK IN <b>${s.tideNext}</b>`;
    this.tideNext.style.color = s.tideNextSeconds < 8 ? '#ff9a5c' : '';
    this.muteTag.textContent = s.muted ? 'SOUND OFF · M' : 'SOUND ON · M';
  }

  prompt(html) {
    if (!html) {
      this.promptEl.style.opacity = '0';
      return;
    }
    if (this.promptEl.innerHTML !== html) this.promptEl.innerHTML = html;
    this.promptEl.style.opacity = '1';
  }

  ring(progress) {
    if (progress <= 0) {
      this.ringEl.style.opacity = '0';
      return;
    }
    this.ringEl.style.opacity = '1';
    const p = Math.max(0, Math.min(1, progress));
    this.ringCircle.setAttribute('stroke-dashoffset', String(113.1 * (1 - p)));
  }

  toast(text, ms = 1800) {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toastEl.classList.remove('show'), ms);
  }

  flash() {
    this.hitFlash.style.opacity = '0.9';
    clearTimeout(this.flashTimer);
    this.flashTimer = setTimeout(() => {
      this.hitFlash.style.opacity = '0';
    }, 120);
  }

  hideStart() {
    this.overlay.style.display = 'none';
  }

  showStart() {
    this.overlay.style.display = 'flex';
  }

  showPause(show) {
    this.pauseEl.style.display = show ? 'flex' : 'none';
  }

  showWin(show, tally = '') {
    this.winEl.style.display = show ? 'flex' : 'none';
    if (show) this.winTally.textContent = tally;
  }

  showDead(show, title = 'THE HEAT TOOK YOU', text = 'You wake at camp, crystals still in your pack. The tide keeps its rhythm.') {
    this.deadEl.style.display = show ? 'flex' : 'none';
    this.deadTitle.textContent = title;
    this.deadText.textContent = text;
  }
}
