import { DEFAULTS, loadSettings, writeSettings } from './settings.js';

const find = (selector) => document.querySelector(selector);

/**
 * The menu over the game: what to do with this run, and the settings. Every input in `#menu` named after a
 * setting changes it at once, so the player hears and sees the result behind the menu.
 */
export class Menu {
  /**
   * @param {{onChange: (settings:object) => void, onOpen: () => void, onClose: () => void,
   *   onRetry: () => void, onQuit: () => void}} actions
   */
  constructor(actions) {
    this.actions = actions;
    this.dialog = find('#menu');
    this.form = find('#menu form');
    this.settings = loadSettings();
    this.fill();

    this.form.addEventListener('input', ({ target }) => {
      if (!(target.name in DEFAULTS)) return;
      this.settings[target.name] =
        target.type === 'checkbox' ? target.checked : target.type === 'range' ? +target.value : target.value;
      this.changed();
    });
    this.form.addEventListener('submit', (event) => event.preventDefault());
    find('#defaults').addEventListener('click', () => {
      Object.assign(this.settings, DEFAULTS);
      this.fill();
      this.changed();
    });

    // Escape also closes it, so everything that must happen on the way out hangs on `close`.
    this.dialog.addEventListener('close', () => {
      const action = this.next ?? 'onClose';
      this.next = null;
      this.actions[action]();
    });
    find('#resume').addEventListener('click', () => this.dialog.close());
    find('#retry').addEventListener('click', () => this.leave('onRetry'));
    find('#quit').addEventListener('click', () => this.leave('onQuit'));

    const fullscreen = find('#fullscreen');
    fullscreen.closest('label').hidden = !document.fullscreenEnabled;
    fullscreen.addEventListener('change', () => {
      const change = fullscreen.checked
        ? document.documentElement.requestFullscreen()
        : document.exitFullscreen();
      change.catch(() => (fullscreen.checked = Boolean(document.fullscreenElement)));
    });
    document.addEventListener('fullscreenchange', () => {
      fullscreen.checked = Boolean(document.fullscreenElement);
    });
  }

  get isOpen() {
    return this.dialog.open;
  }

  /** @param {boolean} inGame false on the title, where there is no run to go back to */
  open(inGame) {
    if (this.isOpen) return;
    this.dialog.classList.toggle('in-game', inGame);
    this.dialog.showModal();
    this.dialog.scrollTop = 0;
    find('#resume').focus();
    this.actions.onOpen();
  }

  close() {
    this.dialog.close();
  }

  leave(action) {
    this.next = action;
    this.dialog.close();
  }

  toggleSound() {
    this.settings.sound = !this.settings.sound;
    this.fill();
    this.changed();
  }

  fill() {
    for (const [name, value] of Object.entries(this.settings)) {
      const field = this.form.elements[name];
      if (field.type === 'checkbox') field.checked = value;
      else field.value = value;
    }
    this.mark();
  }

  /** The drawn part of each slider, up to its handle. */
  mark() {
    for (const slider of this.form.querySelectorAll('[type="range"]'))
      slider.style.setProperty('--filled', `${slider.value}%`);
  }

  changed() {
    this.mark();
    writeSettings(this.settings);
    this.actions.onChange(this.settings);
  }
}
