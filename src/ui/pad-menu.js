const CONTROLS = 'button:not([disabled]):not([hidden]), a[href], input';

/** What can be chosen on the screen that is on top: the open dialog, the ending or the title. */
function choices() {
  const screen =
    document.querySelector('dialog[open]') ??
    document.querySelector('#ending.visible') ??
    document.querySelector('#title.visible');
  return [...(screen?.querySelectorAll(CONTROLS) ?? [])].filter((item) => item.offsetParent !== null);
}

/** Lets a controller move through the menus. The browser only does that for keys. */
export class PadMenu {
  constructor(controls) {
    this.controls = controls;
    this.before = {};
  }

  /** Call once per frame while a menu is open. */
  step() {
    const state = this.controls.readPad() ?? {};
    const isNew = (action) => Boolean(state[action] && !this.before[action]);
    const items = choices();
    const current = items.indexOf(document.activeElement);
    const item = items[current];
    const step = (isNew('right') ? 1 : 0) - (isNew('left') ? 1 : 0);
    const move = (isNew('down') ? 1 : 0) - (isNew('up') ? 1 : 0);
    if (step && item?.type === 'range') {
      if (step > 0) item.stepUp(2);
      else item.stepDown(2);
      item.dispatchEvent(new Event('input', { bubbles: true }));
      item.dispatchEvent(new Event('change', { bubbles: true }));
    } else if ((move || step) && items.length) {
      const next = current < 0 ? 0 : (current + (move || step) + items.length) % items.length;
      items[next].focus({ focusVisible: true });
    }
    if (isNew('jump')) (item ?? items[0])?.click();
    this.before = state;
  }

  /** The button that closed the menu is still down, and must not count twice. */
  rest() {
    this.before = { jump: true };
  }
}
