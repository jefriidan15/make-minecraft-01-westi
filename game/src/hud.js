// The heads-up display and the four screens, as DOM over the canvas: the pearl tally, the tide gauge
// with its countdown and arrow, the air meter, the five-slot hotbar with counts, the crosshair, a hint
// line and a toast. The screens are the title, pause, the lit lighthouse and a lost run.
import { BLOCKS, HOTBAR, PEARLS_NEEDED, PLAYER } from './config.js';
import { MODE_LOST, MODE_PAUSED, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';
import { tideName } from './tide.js';

const PARTS = ['#e5cf96', '#b08a72', '#e2745f', '#a97b4f', '#8d8ea2'];

function mmss(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function createHud(root) {
  root.innerHTML = `
    <div id="tint"></div>
    <div id="hud">
      <div id="pearls" class="panel">
        <div class="row"><span class="label">PEARLS</span><b id="pearl-count">0 / 6</b></div>
        <div class="row small"><span>SHRINE</span><b id="shrine-count">0 / 6</b></div>
      </div>
      <div id="tide" class="panel">
        <div class="row"><span class="label">TIDE</span><b id="tide-state">RISING</b></div>
        <div id="tide-gauge"><div id="tide-fill"></div><i id="tide-low"></i><i id="tide-high"></i></div>
        <div class="row small"><span id="tide-arrow">&#9650;</span><span id="tide-count">0:23</span></div>
      </div>
      <div id="timer">00:00</div>
      <div id="air-wrap" class="panel"><span class="label">AIR</span><div id="air-track"><div id="air-fill"></div></div></div>
      <div id="crosshair"></div>
      <div id="prompt"></div>
      <div id="toast"></div>
      <div id="hotbar"></div>
      <div id="help">WASD move &middot; Space jump / swim &middot; LMB mine &middot; RMB place &middot; 1-5 blocks &middot; E pearl / shrine &middot; Esc pause &middot; R restart</div>
      <div id="lockhint">Click to look around</div>
    </div>
    <div id="screen" class="hidden"></div>`;

  const $ = (id) => root.querySelector(`#${id}`);
  const el = {
    pearlCount: $('pearl-count'),
    shrineCount: $('shrine-count'),
    tide: $('tide'),
    tideState: $('tide-state'),
    tideFill: $('tide-fill'),
    tideCount: $('tide-count'),
    tideArrow: $('tide-arrow'),
    timer: $('timer'),
    airWrap: $('air-wrap'),
    airFill: $('air-fill'),
    prompt: $('prompt'),
    toast: $('toast'),
    hotbar: $('hotbar'),
    screen: $('screen'),
    tint: $('tint'),
    lockhint: $('lockhint'),
  };

  const slots = HOTBAR.map((id, i) => {
    const slot = document.createElement('div');
    slot.className = 'slot';
    slot.innerHTML = `<span class="key">${i + 1}</span><i style="background:${PARTS[i]}"></i><span class="name">${BLOCKS[id].name}</span><span class="count">0</span>`;
    el.hotbar.appendChild(slot);
    return { node: slot, count: slot.querySelector('.count') };
  });

  let screenMode = '';

  function showScreen(game) {
    const { run } = game;
    const mode = run.mode;
    if (mode === screenMode) return;
    screenMode = mode;
    if (mode === MODE_PLAY) {
      el.screen.className = 'hidden';
      el.screen.innerHTML = '';
      return;
    }
    el.screen.className = `show ${mode}${mode === MODE_TITLE || mode === MODE_WON ? ' left' : ''}`;
    const controls = `
      <div class="controls">
        <span><b>WASD</b> walk and swim</span><span><b>Space</b> jump, rise</span>
        <span><b>LMB</b> mine a block</span><span><b>RMB</b> place a block</span>
        <span><b>1-5</b> sand, clay, coral, palm, stone</span><span><b>E</b> pearl / shrine</span>
      </div>`;
    if (mode === MODE_TITLE) {
      el.screen.innerHTML = `
        <div class="card title">
          <div class="eyebrow">a tidal voxel archipelago</div>
          <h1>TIDEBOUND</h1>
          <p class="lede">Every forty-six seconds the sea climbs the beach and slips away again.
          Gather six pearls from the flats, the pools and the grotto, and set them in the shrine
          to wake the lighthouse.</p>
          ${controls}
          <div class="cta">Click to cast off</div>
          <div class="foot">Watch the water. At low tide the tide pools open; at low tide the ledge is still a climb.</div>
        </div>`;
    } else if (mode === MODE_PAUSED) {
      el.screen.innerHTML = `
        <div class="card">
          <div class="eyebrow">the tide waits</div>
          <h1>Paused</h1>
          <p class="lede">${run.pearls} pearls carried, ${run.placed} set in the shrine.</p>
          ${controls}
          <div class="cta">Click to go on</div>
        </div>`;
    } else if (mode === MODE_WON) {
      el.screen.innerHTML = `
        <div class="card win">
          <div class="eyebrow">all six pearls set</div>
          <h1>The lighthouse burns</h1>
          <p class="lede">The tide keeps its rhythm, and every boat past the reef now has a light to steer by.</p>
          <div class="stats"><span>${mmss(run.time)}</span><span>${run.dug} blocks mined</span><span>${run.built} placed</span></div>
          <div class="cta">R or click &mdash; another tide</div>
        </div>`;
    } else if (mode === MODE_LOST) {
      el.screen.innerHTML = `
        <div class="card lost">
          <div class="eyebrow">${run.message === 'The tide took you' ? 'out of air' : 'lost to the deep'}</div>
          <h1>${run.message || 'The tide took you'}</h1>
          <p class="lede">${run.pearls} pearls carried, ${run.placed} set in the shrine, ${mmss(run.time)} on the water.</p>
          <div class="cta">R or click &mdash; try the tide again</div>
        </div>`;
    }
  }

  function update(game, locked) {
    const { run, tide } = game;
    const playing = run.mode === MODE_PLAY;
    root.classList.toggle('playing', playing);
    el.pearlCount.textContent = `${run.pearls} / ${PEARLS_NEEDED}`;
    el.shrineCount.textContent = `${run.placed} / ${PEARLS_NEEDED}`;
    el.timer.textContent = mmss(run.time);
    el.tideState.textContent = tideName(tide);
    el.tideCount.textContent = `0:${String(Math.max(0, Math.ceil(tide.turnIn))).padStart(2, '0')}`;
    el.tideArrow.innerHTML = tide.rising ? '&#9650;' : '&#9660;';
    el.tideArrow.className = tide.rising ? 'up' : 'down';
    const fill = (tide.level - 10) / 4;
    el.tideFill.style.height = `${Math.round(fill * 100)}%`;
    const under = game.body.y + PLAYER.eye < tide.level;
    el.tint.className = under ? 'under' : '';
    el.airWrap.style.opacity = under || run.air < PLAYER.airMax ? '1' : '0';
    const airPct = Math.round((run.air / PLAYER.airMax) * 100);
    el.airFill.style.width = `${airPct}%`;
    el.airFill.className = airPct < 30 ? 'low' : '';
    HOTBAR.forEach((id, i) => {
      slots[i].count.textContent = String(run.inventory[id] ?? 0);
      slots[i].node.classList.toggle('active', run.slot === i);
    });
    el.prompt.textContent = playing ? run.prompt : '';
    el.toast.textContent = playing ? run.message : '';
    el.lockhint.style.opacity = playing && !locked ? '1' : '0';
    showScreen(game);

    // The tide gauge only matters while the game is running.
    el.tide.style.opacity = run.mode === MODE_TITLE ? '0.9' : '1';
  }

  return { update };
}
