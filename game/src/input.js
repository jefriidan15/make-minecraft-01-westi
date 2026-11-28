// Keyboard, mouse and pointer lock. Mouse look is accumulated between frames and consumed once,
// keys are held for movement, and one-shot actions (E, F, M, digits, Esc, R) queue up so a fast
// press can never be lost between frames.

export class Input {
  constructor(canvas, handlers) {
    this.canvas = canvas;
    this.keys = new Set();
    this.buttons = new Set();
    this.dx = 0;
    this.dy = 0;
    this.wheel = 0;
    this.enabled = true;
    this.queue = [];
    this.locked = false;
    this.handlers = handlers || {};

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' || e.code === 'Tab' || e.code.startsWith('Arrow')) e.preventDefault();
      if (!this.keys.has(e.code)) this.queue.push(e.code);
      this.keys.add(e.code);
      if (e.code === 'Escape') this.queue.push('Escape');
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.buttons.clear();
    });
    canvas.addEventListener('mousedown', (e) => {
      e.preventDefault();
      this.buttons.add(e.button);
      if (this.handlers.click) this.handlers.click(e.button, this.locked);
    });
    window.addEventListener('mouseup', (e) => {
      this.buttons.delete(e.button);
    });
    window.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.dx += e.movementX || 0;
      this.dy += e.movementY || 0;
    });
    window.addEventListener('wheel', (e) => {
      this.wheel += Math.sign(e.deltaY);
      e.preventDefault();
    }, { passive: false });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.canvas;
      if (this.handlers.lockChange) this.handlers.lockChange(this.locked);
    });
  }

  requestLock() {
    if (this.locked) return;
    const p = this.canvas.requestPointerLock?.();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  }

  releaseLock() {
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
  }

  mouseDelta() {
    const d = [this.dx, this.dy];
    this.dx = 0;
    this.dy = 0;
    return d;
  }

  takeWheel() {
    const w = this.wheel;
    this.wheel = 0;
    return w;
  }

  takeKeys() {
    const q = this.queue;
    this.queue = [];
    return q;
  }

  clearQueue() {
    this.queue = [];
  }
}
