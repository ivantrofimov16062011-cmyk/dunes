// Клавиатура + геймпад.
export class Input {
  constructor() {
    this.keys = new Set();
    this.pressed = new Set();
    this.mouseDX = 0; this.mouseDY = 0; this.dragging = false; this.wheel = 0;
    addEventListener('keydown', (e) => {
      if (e.repeat) { if (['ArrowUp', 'ArrowDown', 'Space', 'Tab'].includes(e.code)) e.preventDefault(); return; }
      this.keys.add(e.code);
      this.pressed.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    addEventListener('mousedown', (e) => { if (e.target.tagName === 'CANVAS') this.dragging = true; });
    addEventListener('mouseup', () => { this.dragging = false; });
    addEventListener('mousemove', (e) => { if (this.dragging) { this.mouseDX += e.movementX; this.mouseDY += e.movementY; } });
    addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); }, { passive: true });
    this.padPrev = [];
  }

  down(...codes) { return codes.some((c) => this.keys.has(c)); }
  hit(...codes) { return codes.some((c) => this.pressed.has(c)); }

  poll() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = [...pads].find((p) => p && p.connected);
    this.pad = null;
    if (pad) {
      const b = pad.buttons.map((x) => x.value);
      const prev = this.padPrev;
      const edge = (i) => b[i] > 0.5 && !(prev[i] > 0.5);
      this.pad = {
        steer: Math.abs(pad.axes[0]) > 0.12 ? pad.axes[0] : 0,
        throttle: b[7] || 0, brake: b[6] || 0,
        handbrake: b[0] > 0.5, nitro: b[1] > 0.5, horn: b[10] > 0.5,
        lookX: pad.axes[2] || 0, lookY: pad.axes[3] || 0,
        camera: edge(3), lights: edge(2), reset: edge(8), pause: edge(9), mode: edge(12), diff: edge(13),
      };
      this.padPrev = b;
    }
  }

  endFrame() { this.pressed.clear(); this.mouseDX = 0; this.mouseDY = 0; this.wheel = 0; }
}
