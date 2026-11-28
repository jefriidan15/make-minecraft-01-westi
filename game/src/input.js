// Keyboard, mouse and pointer lock. Held keys are read every frame; a click, a number key, E, R and
// Escape are one-shot actions taken once by the loop. Mouse movement turns the head only while the
// pointer is locked, and losing the lock pauses the game.
export function createInput(canvas) {
  const keys = new Set();
  const look = { dx: 0, dy: 0 };
  const clicks = { mine: false, place: false };
  let actions = [];
  let slot = -1;
  let locked = false;

  const down = (event) => {
    if (event.code === 'Tab') event.preventDefault();
    if (!event.repeat) {
      if (event.code === 'KeyE') actions.push('interact');
      if (event.code === 'KeyR') actions.push('restart');
      if (event.code === 'Escape' || event.code === 'KeyP') actions.push('pause');
      if (/^Digit[1-5]$/.test(event.code)) slot = Number(event.code.slice(5)) - 1;
      if (event.code === 'Space') actions.push('confirm');
    }
    keys.add(event.code);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
  };
  const up = (event) => keys.delete(event.code);

  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('mousedown', (event) => {
    if (event.button === 0) clicks.mine = true;
    if (event.button === 2) clicks.place = true;
    actions.push('click');
  });
  canvas.addEventListener('mousemove', (event) => {
    if (!locked) return;
    look.dx += event.movementX || 0;
    look.dy += event.movementY || 0;
  });
  document.addEventListener('pointerlockchange', () => {
    locked = document.pointerLockElement === canvas;
  });

  return {
    keys,
    get locked() {
      return locked;
    },
    take() {
      const view = { dx: look.dx, dy: look.dy, mine: clicks.mine, place: clicks.place, actions: actions.slice(), slot };
      look.dx = 0;
      look.dy = 0;
      clicks.mine = false;
      clicks.place = false;
      actions = [];
      slot = -1;
      return view;
    },
    wish(yaw) {
      const f = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      const s = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      const x = -Math.sin(yaw) * f + Math.cos(yaw) * s;
      const z = -Math.cos(yaw) * f - Math.sin(yaw) * s;
      const len = Math.hypot(x, z);
      return len > 0 ? { x: x / len, z: z / len } : { x: 0, z: 0 };
    },
    jump() {
      return keys.has('Space');
    },
  };
}
