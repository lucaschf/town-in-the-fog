import './fonts.css';
import './style.css';
import './notes.css';
import './menu.css';
import './touch.css';
import { GameAudio } from './audio/audio.js';
import { Cemetery } from './game/cemetery/cemetery.js';
import { clamp } from './game/math.js';
import { Laboratory } from './game/laboratory/laboratory.js';
import { Mansion } from './game/mansion/mansion.js';
import { Town } from './game/town/town.js';
import { Village } from './game/village/village.js';
import { Assets } from './render/assets.js';
import { Gl } from './render/gl.js';
import { Renderer } from './render/renderer.js';
import strings from './strings/pt-BR.js';
import { Controls } from './ui/input.js';
import { Hud } from './ui/hud.js';
import { Menu } from './ui/menu.js';
import { PadMenu } from './ui/pad-menu.js';
import { PerformanceMeter } from './ui/performance-meter.js';
import { loadSave, writeSave } from './ui/save.js';

/** Physics runs in steps no longer than this, whatever the screen refresh rate. */
const MAX_STEP = 0.0084;

const find = (selector) => document.querySelector(selector);
// Some phones say that a finger can hover, so what the main pointer is like counts too.
const isTouch = matchMedia('(hover: none), (pointer: coarse)').matches;
document.body.classList.toggle('touch', isTouch);

const gl = new Gl(find('#screen'));
const audio = new GameAudio();
const controls = new Controls();
const hud = new Hud(strings);
const meter = new PerformanceMeter(find('#performance'), gl);

const padMenu = new PadMenu(controls);
const assets = new Assets(gl);
let renderer = null;
let playing = false;
let cutCamera = true;
let showCollision = false;

/** In the order they are played. */
const LEVELS = { town: Town, cemetery: Cemetery, mansion: Mansion, village: Village, laboratory: Laboratory };
const levelNames = Object.keys(LEVELS);
let levelName = levelNames[0];
let game = new LEVELS[levelName]();

const menu = new Menu({
  onChange: applySettings,
  onOpen() {
    controls.enabled = false;
    controls.release();
    // Opening it is a click or a key, so the sound may start here and the sliders have something to change.
    audio.start();
  },
  onClose() {
    controls.enabled = playing;
    document.activeElement?.blur();
  },
  onRetry: () => play(levelName, loadSave(levelName)),
  onQuit: showTitle,
});
applySettings(menu.settings);

/** Sliders are squared, which is closer to how loudness is heard. 50 is the mix the game was made with. */
function applySettings(settings) {
  const { sound, volume, music, ambience } = settings;
  audio.setMix({
    volume: sound ? (volume / 100) ** 2 : 0,
    music: (music / 50) ** 2,
    ambience: (ambience / 50) ** 2,
  });
  renderer?.applySettings(settings);
}

function showTitle() {
  playing = false;
  controls.enabled = false;
  game = new LEVELS[levelName]();
  cutCamera = true;
  hud.clear();
  find('#ending').classList.remove('visible');
  find('#title').classList.add('visible');
  showContinues();
}

function showContinues() {
  for (const button of document.querySelectorAll('[data-continue]'))
    button.hidden = !loadSave(button.dataset.continue);
}

/** Shows how much of a level is here, over whatever is on the screen. */
function showProgress(done, total) {
  const wait = find('#wait');
  wait.textContent = done < total ? strings.ui.loading(Math.round((100 * done) / total)) : '';
  wait.classList.toggle('visible', done < total);
}

/** True while the pictures of another level are on their way. A second click does nothing, and the last image stays. */
let isLoading = false;

async function play(name = levelName, save = null) {
  if (isLoading) return;
  // Asked for now, because the browser only lets sound start inside a click.
  audio.start();
  if (name !== levelName) {
    const next = new LEVELS[name]();
    isLoading = true;
    playing = false;
    try {
      await assets.load(name, next.level, showProgress);
    } catch (error) {
      // The pictures of the level before are gone too, so only a reload helps.
      console.error(error);
      find('#wait').textContent = strings.ui.loadError;
      return;
    }
    isLoading = false;
    levelName = name;
    game = next;
  }
  writeSave(name, save);
  game.start(save);
  if (save) game.holdCreatures();
  game.events.length = 0;
  cutCamera = true;
  playing = true;
  controls.enabled = true;
  controls.release();
  find('#title').classList.remove('visible');
  find('#ending').classList.remove('visible');
  hud.clear();
  if (!save) hud.showHint(isTouch ? 'touch' : controls.hasPad ? 'pad' : 'keyboard', 7);
}

function showEnding() {
  playing = false;
  controls.enabled = false;
  const next = levelNames[levelNames.indexOf(levelName) + 1];
  find('#next').hidden = !next;
  const ending = game.ending === 'coat' ? 'laboratoryCoat' : levelName;
  find('#ending-stage').textContent = strings.endings[ending].stage ?? '';
  find('#ending h1').textContent = strings.endings[ending].title;
  find('#ending-text').textContent = strings.endings[ending].body;
  // Whole address, because in a style a short one starts from the folder of the style sheet.
  const address = new URL(`${import.meta.env.BASE_URL}art/ending-${game.ending}.webp`, document.baseURI);
  const picture = game.ending ? `url(${address})` : '';
  find('#ending').style.setProperty('--picture', picture || 'none');
  find('#again').textContent = game.keepsCheckpoint ? strings.ui.backToChoice : strings.ui.again;
  find('#result').textContent = strings.ui.result(
    game.time,
    game.faints,
    game.marksFound,
    game.level.marks.length,
  );
  find('#ending').classList.add('visible');
}

function prepareNext() {
  if (!game.keepsCheckpoint) writeSave(levelName, null);
  const next = levelNames[levelNames.indexOf(levelName) + 1];
  if (next) assets.prefetch(next, new LEVELS[next]().level);
}

function handleEvent({ name, data }) {
  const offset = data?.x === undefined ? 0 : data.x - game.heroine.x;
  if (Math.abs(offset) < 3500) audio.play(name, data, clamp(offset / 1600, -1, 1));

  renderer.ambience.react(name, data, game);

  if (name === 'message') hud.showMessage(data);
  else if (name === 'hint') hud.showHint(data);
  else if (name === 'checkpoint') writeSave(levelName, game.save());
  else if (name === 'ending') prepareNext();
  else if (name === 'respawn') {
    cutCamera = true;
    for (const snuffer of game.snuffers) snuffer.opacity = 1;
  }
}

function update(dt, input) {
  const steps = Math.max(1, Math.ceil(dt / MAX_STEP));
  for (let i = 0; i < steps; i++) game.step(dt / steps, input);
  for (const event of game.events) handleEvent(event);
  game.events.length = 0;
  renderer.moveCamera(dt, game, { cut: cutCamera });
  cutCamera = false;
  audio.update(dt, game);
  if (game.isOver) showEnding();
}

function draw(dt) {
  renderer.draw(dt, game);
  if (showCollision) renderer.drawCollision(game);
  hud.update(dt, game, renderer, { playing, hasPad: controls.hasPad });
}

/** Lowers the resolution only after several seconds of slow frames, never for a single hitch. */
const watchdog = { frames: 0, elapsed: 0, slowRounds: 0 };
function watchFrameRate(frameTime) {
  if (!playing || frameTime > 200) return;
  watchdog.elapsed += frameTime;
  if (++watchdog.frames < 90) return;
  watchdog.slowRounds = watchdog.elapsed / watchdog.frames > 24 ? watchdog.slowRounds + 1 : 0;
  watchdog.frames = 0;
  watchdog.elapsed = 0;
  if (watchdog.slowRounds < 4) return;
  watchdog.slowRounds = 0;
  renderer.lowerQuality();
}

let previous = 0;
let paused = false;
function loop(now) {
  requestAnimationFrame(loop);
  const frameTime = previous ? now - previous : 0;
  previous = now;
  if (paused || isLoading) return;
  const started = performance.now();
  watchFrameRate(frameTime);
  const dt = Math.min(0.05, frameTime / 1000);
  if (playing && controls.asksForMenu()) {
    if (menu.isOpen) menu.close();
    else menu.open(true);
  }
  const isPaused = menu.isOpen && playing;
  if (!playing || isPaused) padMenu.step();
  else padMenu.rest();
  if (playing && !isPaused) update(dt, controls.read());
  else audio.idle(game.level.scenery.bed);
  if (!playing && !game.isEnding) renderer.frameTitle();
  draw(isPaused ? 0 : dt);
  meter.add(frameTime, performance.now() - started);
}

for (const button of document.querySelectorAll('[data-play]'))
  button.addEventListener('click', () => play(button.dataset.play));
for (const button of document.querySelectorAll('[data-continue]')) {
  const name = button.dataset.continue;
  button.addEventListener('click', () => play(name, loadSave(name)));
}
showContinues();
find('#to-title').addEventListener('click', showTitle);
find('#again').addEventListener('click', () =>
  play(levelName, game.keepsCheckpoint ? loadSave(levelName) : null),
);
find('#next').addEventListener('click', () => play(levelNames[levelNames.indexOf(levelName) + 1]));
find('#note').addEventListener('click', () => (game.openNote = null));
find('#open-menu').addEventListener('click', () => menu.open(true));
find('#open-settings').addEventListener('click', () => menu.open(false));
document.addEventListener('visibilitychange', () => {
  audio.setAwake(!document.hidden);
  if (document.hidden && playing && !paused) menu.open(true);
});
// A long press on a button must not open the menu of the browser.
document.addEventListener('contextmenu', (event) => isTouch && event.preventDefault());
// The browser keeps the Escape that leaves the full screen to itself, so the pause comes from here.
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement && playing) menu.open(true);
});
addEventListener('resize', () => renderer?.resize());
addEventListener('keydown', (event) => {
  const { code } = event;
  if (code === 'Escape' && playing && !menu.isOpen) {
    // Without this the same key press would also close the dialog it opens.
    event.preventDefault();
    if (game.openNote) game.openNote = null;
    else menu.open(true);
  }
  if (code === 'KeyM') menu.toggleSound();
  if (code === 'KeyP') meter.toggle();
  if (code === 'KeyO') showCollision = !showCollision;
});

try {
  await assets.load(levelName, game.level, showProgress);
  renderer = new Renderer(gl, assets);
  renderer.applySettings(menu.settings);
  for (const button of document.querySelectorAll('#title .button')) button.disabled = false;
  requestAnimationFrame(loop);
} catch (error) {
  console.error(error);
  find('#wait').textContent = strings.ui.loadError;
  find('#wait').classList.add('visible');
}

/** The back button of a phone closes what is open, or pauses. False on the title, where it leaves the game. */
function goBack() {
  if (menu.isOpen) menu.close();
  else if (game.openNote) game.openNote = null;
  else if (playing) menu.open(true);
  else if (!find('#title').classList.contains('visible')) showTitle();
  else return isLoading;
  return true;
}

// Hooks for the browser checks in tools/screenshots.mjs, and for the app in android/.
window.townInTheFog = {
  goBack,
  get renderer() {
    return renderer;
  },
  get game() {
    return game;
  },
  play,
  isReady: () => renderer !== null,
  pause: () => (paused = true),
  advance(seconds, input = {}) {
    const dt = 1 / 60;
    for (let t = 0; t < seconds; t += dt) update(dt, { dir: 0, ...input });
    draw(dt);
  },
  cutCamera: () => (cutCamera = true),
  showCollision: (visible) => (showCollision = visible),
};
