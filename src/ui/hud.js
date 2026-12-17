import { MAX_BREATH } from '../game/heroine.js';
import { clamp } from '../game/math.js';

const find = (selector) => document.querySelector(selector);

/** What each note is written on. The looks are in `notes.css`, and the sheets in `public/art/papers`. */
const PAPERS = {
  warning: 'notice',
  mourners: 'notice',
  mountain: 'notice',
  diary: 'notebook',
  digger: 'notebook',
  vigil: 'notebook',
  route: 'notebook',
  rules: 'letter',
  letter: 'typed',
  line3: 'order',
  maid: 'burnt',
  child: 'child',
  shift: 'typed',
  memo: 'typed',
  cards: 'order',
  log: 'notebook',
};
/** Two of them share the sheet of another. */
const SAME_SHEET = { typed: 'letter', order: 'notice' };
const paperUrl = (paper) => `${import.meta.env.BASE_URL}art/papers/${SAME_SHEET[paper] ?? paper}.webp`;

/** Seconds of breath left when the bar changes color. */
const LAST_BREATH = 2;

/** Pushing against something she could climb says how. */
function climbPrompt({ climbable, facing, pushTime, x, y }) {
  if (!climbable || pushTime < 0.15) return null;
  return { label: 'climb', key: 'space', x: x + facing * 60, y };
}

/** Everything drawn with HTML over the canvas. It only touches the DOM when a value changes. */
export class Hud {
  constructor(strings) {
    this.strings = strings;
    this.cache = new Map();
    this.messageTimer = 0;
    this.hintTimer = 0;
    this.paper = null;
    // Loaded ahead, so the first note does not open without its paper.
    this.sheets = [...new Set(Object.values(PAPERS))].map((paper) => {
      const image = new Image();
      image.src = paperUrl(paper);
      return image;
    });
  }

  setPaper(paper) {
    if (this.paper === paper) return;
    this.paper = paper;
    const sheet = find('#note .sheet');
    sheet.dataset.paper = paper;
    sheet.style.setProperty('--paper', `url('${new URL(paperUrl(paper), document.baseURI)}')`);
  }

  text(selector, value) {
    if (this.cache.get(selector) === value) return;
    this.cache.set(selector, value);
    find(selector).textContent = value;
  }

  show(selector, visible) {
    this.toggle(selector, 'visible', visible);
  }

  toggle(selector, name, isOn) {
    const key = `${selector}:${name}`;
    if (this.cache.get(key) === isOn) return;
    this.cache.set(key, isOn);
    find(selector).classList.toggle(name, isOn);
  }

  style(selector, property, value) {
    const key = `${selector}:${property}`;
    if (this.cache.get(key) === value) return;
    this.cache.set(key, value);
    find(selector).style[property] = value;
  }

  showMessage(key) {
    this.text('#message-text', this.strings.messages[key]);
    // Long ones stay for longer.
    this.messageTimer = clamp(2.5 + 0.045 * this.strings.messages[key].length, 4, 10);
  }

  showHint(key, seconds = 5) {
    this.text('#hint', this.strings.hints[key]);
    this.hintTimer = seconds;
  }

  clear() {
    this.messageTimer = 0;
    this.hintTimer = 0;
  }

  /** @param {import('../render/renderer.js').Renderer} renderer */
  update(dt, game, renderer, { playing, hasPad }) {
    const { strings } = this;
    const { heroine } = game;
    const prompt = game.prompt ?? climbPrompt(heroine);
    this.messageTimer -= dt;
    this.hintTimer -= dt;
    this.show('#message', this.messageTimer > 0 && (playing || !game.isEnding));
    this.show('#hint', this.hintTimer > 0 && !game.openNote);
    this.text('#objective', playing && game.objective ? strings.objectives[game.objective] : '');

    this.show('#prompt', Boolean(prompt) && !game.openNote);
    if (prompt) {
      const x = renderer.screenX(prompt.x) / renderer.pixelRatio;
      const y = renderer.screenY(prompt.y - 820) / renderer.pixelRatio;
      const progress = prompt.progress ?? (prompt.hold ? clamp(game.useTime / prompt.hold, 0, 1) : 0);
      this.text('#prompt-text', strings.prompts[prompt.label]);
      this.text('#prompt-key', (hasPad ? strings.padKeys : strings.keys)[prompt.key ?? 'use']);
      this.style('#prompt', 'transform', `translate(${x}px, ${y}px) translate(-50%, 0)`);
      this.style('#prompt-progress', 'transform', `scaleX(${progress})`);
    }

    this.show('#note', Boolean(game.openNote));
    if (game.openNote) {
      const note = strings.notes[game.openNote];
      this.setPaper(PAPERS[game.openNote] ?? 'notice');
      this.text('#note-title', note.title);
      this.text('#note-body', note.body);
      this.text('#note-signature', note.signature);
    }

    // Tells whether she is really behind it, and before that, that she could be.
    const cover = heroine.hidingSpot ?? (game.threatDistance < 3200 ? heroine.nearbyCover : null);
    const isFree = !heroine.holdingBreath && !heroine.action && !game.openNote && !prompt;
    this.show('#cover', playing && Boolean(cover) && isFree);
    if (cover) {
      const x = renderer.screenX(cover.x) / renderer.pixelRatio;
      const y = renderer.screenY(-1010) / renderer.pixelRatio;
      this.text(
        '#cover',
        !heroine.hidingSpot ? strings.ui.hide : game.isGivenAway ? strings.ui.givenAway : strings.ui.hidden,
      );
      this.style('#cover', 'transform', `translate(${x}px, ${y}px) translate(-50%, 0)`);
    }

    const breathing = heroine.holdingBreath || heroine.breath < MAX_BREATH - 0.05;
    this.show('#breath', breathing);
    if (breathing) {
      this.style('#breath-left', 'transform', `scaleX(${heroine.breath / MAX_BREATH})`);
      const isShort = heroine.holdingBreath && heroine.breath < LAST_BREATH;
      this.style('#breath-left', 'background', isShort ? '#e8a33d' : '');
    }

    this.show('#touch-controls', playing && !hasPad && !game.openNote);
    if (document.body.classList.contains('touch')) this.lightKeys(game, prompt);

    let darkness = game.darkness;
    // The result is written over the last image of the level. Only an ending with its own picture goes to black.
    if (game.isEnding) darkness = game.curtain * (game.ending ? 1 : 0.18);
    else if (!playing) darkness = 0;
    this.style('#fade', 'opacity', darkness.toFixed(3));
  }
  /** On touch screens, the buttons that would do something here stand out. */
  lightKeys(game, prompt) {
    const { heroine } = game;
    const climbsDown = heroine.action === 'ladder' || Boolean(heroine.ladderDown);
    const key = prompt && (prompt.key ?? 'use');
    this.toggle('[data-way="up"]', 'ready', heroine.canClimb);
    this.toggle('[data-way="down"]', 'ready', climbsDown || Boolean(heroine.nearbyCover));
    this.text('#down-text', climbsDown ? this.strings.ui.climbDown : this.strings.ui.crouch);
    this.toggle('[data-action="use"]', 'ready', key === 'use');
    this.toggle('[data-action="jump"]', 'ready', key === 'space');
    const light = String(Boolean(game.lightOn));
    if (this.cache.get('light') === light) return;
    this.cache.set('light', light);
    find('[data-action="light"]').setAttribute('aria-pressed', light);
  }
}
