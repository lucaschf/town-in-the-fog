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

/** Standard layout: buttons of a controller. */
const PAD = { jump: 0, use: 2, light: 3, menu: 9, up: 12, down: 13, left: 14, right: 15 };
/** Any of these runs: shoulders and triggers. */
const PAD_RUN = [4, 5, 6, 7];
const STICK = 0.35;

/**
 * Which way a thumb points on the touch pad, from its middle (-0.5 to 0.5). Walking has the wider share, because a
 * thumb that walks drifts up and down, and crouching by accident stops her.
 * @param {string} [before] the way it pointed until now, which it keeps near the border and in the middle
 */
export function padWay(x, y, before) {
  if (Math.hypot(x, y) < 0.08) return before;
  const wasUpright = before === 'up' || before === 'down';
  const isUpright = Math.abs(y) > Math.abs(x) * (wasUpright ? 0.9 : 1.3);
  if (isUpright) return y < 0 ? 'up' : 'down';
  return x < 0 ? 'left' : 'right';
}

/** Keyboard, controllers and on-screen buttons. Buttons are any element with `data-action`. */
export class Controls {
  constructor() {
    this.enabled = false;
    /** The keys and buttons that are down, with what each one does. Two can ask for the same thing. */
    this.down = new Map();
    /** Pressed since the last `read`, so a tap shorter than a frame is not lost. */
    this.tapped = new Set();
    /** Buttons of a controller that were down when a menu closed. They count again once they are let go. */
    this.stale = new Set();
    /** Running is a toggle on touch screens. */
    this.isRunning = false;
    /** Whether the last thing she was moved with is a controller. The screen names its buttons then. */
    this.hasPad = false;

    addEventListener('keydown', (event) => {
      this.hasPad = false;
      const action = KEYS[event.code];
      if (!action || !this.enabled) return;
      event.preventDefault();
      if (!event.repeat) this.press(event.code, action);
    });
    addEventListener('keyup', (event) => this.down.delete(event.code));
    addEventListener('blur', () => this.release());
    for (const button of document.querySelectorAll('[data-action]')) this.bindButton(button);
    this.bindPad(document.querySelector('#touch-pad'));
  }

  press(source, action) {
    this.down.set(source, action);
    this.tapped.add(action);
  }

  bindButton(button) {
    const { action } = button.dataset;
    // Holding two buttons with one thumb is hard, so running is a toggle on touch screens.
    const isToggle = action === 'run';
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.hasPad = false;
      if (isToggle) {
        this.isRunning = !this.isRunning;
        button.setAttribute('aria-pressed', String(this.isRunning));
        return;
      }
      this.press(event.pointerId, action);
      button.classList.add('held');
      button.setPointerCapture(event.pointerId);
    });
    if (isToggle) return;
    for (const type of ['pointerup', 'pointercancel'])
      button.addEventListener(type, (event) => {
        this.down.delete(event.pointerId);
        button.classList.remove('held');
      });
  }

  /** The four ways of the touch pad. The thumb may slide from one to another, and out of the pad. */
  bindPad(pad) {
    const ways = [...pad.querySelectorAll('[data-way]')];
    const mark = () => {
      const held = new Set(this.down.values());
      for (const way of ways) way.classList.toggle('held', held.has(way.dataset.way));
    };
    const follow = (event) => {
      const { left, top, width, height } = pad.getBoundingClientRect();
      const x = (event.clientX - left) / width - 0.5;
      const y = (event.clientY - top) / height - 0.5;
      const before = this.down.get(event.pointerId);
      const way = padWay(x, y, before);
      if (way === before) return;
      if (way) this.press(event.pointerId, way);
      mark();
    };
    pad.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.hasPad = false;
      pad.setPointerCapture(event.pointerId);
      follow(event);
    });
    pad.addEventListener('pointermove', (event) => {
      if (pad.hasPointerCapture(event.pointerId)) follow(event);
    });
    for (const type of ['pointerup', 'pointercancel'])
      pad.addEventListener(type, (event) => {
        this.down.delete(event.pointerId);
        mark();
      });
  }

  release() {
    this.down.clear();
    this.tapped.clear();
    this.stale = new Set(
      Object.entries(this.readPad() ?? {}).flatMap(([action, isDown]) => (isDown ? action : [])),
    );
    for (const held of document.querySelectorAll('#touch-controls .held')) held.classList.remove('held');
    this.isRunning = false;
    document.querySelector('[data-action="run"]')?.setAttribute('aria-pressed', 'false');
  }

  /** What a controller is doing, in the same words as the keys. Null when there is none. */
  readPad() {
    const pad = [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected);
    if (!pad) return null;
    const isDown = (i) => Boolean(pad.buttons[i]?.pressed);
    const [x = 0, y = 0] = pad.axes;
    const state = { run: PAD_RUN.some(isDown) };
    for (const [action, i] of Object.entries(PAD)) state[action] = isDown(i);
    state.left ||= x < -STICK;
    state.right ||= x > STICK;
    state.up ||= y < -0.6;
    state.down ||= y > 0.6;
    if (Object.values(state).some(Boolean)) this.hasPad = true;
    return state;
  }

  /** True in the moment the menu button of a controller goes down. */
  asksForMenu() {
    const isDown = Boolean(this.readPad()?.menu);
    const isNew = isDown && !this.wasMenuDown;
    this.wasMenuDown = isDown;
    return isNew;
  }

  read() {
    const pad = this.readPad();
    for (const action of this.stale) {
      if (pad?.[action]) pad[action] = false;
      else this.stale.delete(action);
    }
    const held = new Set([...this.down.values(), ...this.tapped]);
    this.tapped.clear();
    const isOn = (action) => held.has(action) || Boolean(pad?.[action]);
    return {
      dir: (isOn('right') ? 1 : 0) - (isOn('left') ? 1 : 0),
      run: this.isRunning || isOn('run'),
      jump: isOn('jump'),
      up: isOn('up'),
      down: isOn('down'),
      use: isOn('use'),
      light: isOn('light'),
    };
  }
}
