const KEYS = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ShiftLeft: 'run',
  ShiftRight: 'run',
  Space: 'jump',
  KeyE: 'use',
  Enter: 'use',
  KeyF: 'light',
};

/** Keyboard and on-screen buttons. Buttons are any element with `data-action`. */
export class Controls {
  constructor() {
    this.enabled = false;
    this.held = {};

    addEventListener('keydown', (event) => {
      const action = KEYS[event.code];
      if (!action || !this.enabled) return;
      event.preventDefault();
      this.held[action] = true;
    });
    addEventListener('keyup', (event) => {
      const action = KEYS[event.code];
      if (action) this.held[action] = false;
    });
    addEventListener('blur', () => this.release());
    for (const button of document.querySelectorAll('[data-action]')) this.bindButton(button);
  }

  bindButton(button) {
    const { action } = button.dataset;
    // Holding two buttons with one thumb is hard, so running is a toggle on touch screens.
    const isToggle = action === 'run';
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      if (isToggle) {
        this.held.run = !this.held.run;
        button.setAttribute('aria-pressed', String(this.held.run));
        return;
      }
      this.held[action] = true;
      button.setPointerCapture(event.pointerId);
    });
    if (isToggle) return;
    for (const type of ['pointerup', 'pointercancel']) {
      button.addEventListener(type, () => (this.held[action] = false));
    }
  }

  release() {
    this.held = {};
    document.querySelector('[data-action="run"]')?.setAttribute('aria-pressed', 'false');
  }

  read() {
    const { held } = this;
    return {
      dir: (held.right ? 1 : 0) - (held.left ? 1 : 0),
      run: Boolean(held.run),
      jump: Boolean(held.jump),
      up: Boolean(held.up),
      down: Boolean(held.down),
      use: Boolean(held.use),
      light: Boolean(held.light),
    };
  }
}
