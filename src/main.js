import './style.css';
import { GameAudio } from './audio/audio.js';
import { Game } from './game/game.js';
import { level } from './game/level1.js';
import { clamp } from './game/math.js';
import { loadAssets } from './render/assets.js';
import { Gl } from './render/gl.js';
import { Renderer } from './render/renderer.js';
import strings from './strings/pt-BR.js';
import { Controls } from './ui/input.js';
import { Hud } from './ui/hud.js';
import { PerformanceMeter } from './ui/performance-meter.js';
import { loadSave, writeSave } from './ui/save.js';

/** Physics runs in steps no longer than this, whatever the screen refresh rate. */
const MAX_STEP = 0.0084;

const find = (selector) => document.querySelector(selector);
const isTouch = matchMedia('(hover: none)').matches;
document.body.classList.toggle('touch', isTouch);

const gl = new Gl(find('#screen'));
const game = new Game();
const audio = new GameAudio();
const controls = new Controls();
const hud = new Hud(strings);
const meter = new PerformanceMeter(find('#performance'), gl);

let renderer = null;
let playing = false;
let cutCamera = true;
let showCollision = false;
const savedGame = loadSave();

function play(save = null) {
  writeSave(save);
  game.start(save);
  game.events.length = 0;
  cutCamera = true;
  playing = true;
  controls.enabled = true;
  controls.release();
  find('#title').classList.remove('visible');
  find('#ending').classList.remove('visible');
  hud.clear();
  if (!save) hud.showHint(isTouch ? 'touch' : 'keyboard', 7);
  audio.start();
}

function showEnding() {
  playing = false;
  controls.enabled = false;
  find('#result').textContent = strings.ui.result(
    game.time,
    game.faints,
    game.marksFound,
    level.marks.length,
  );
  find('#ending').classList.add('visible');
}

function handleEvent({ name, data }) {
  const offset = data?.x === undefined ? 0 : data.x - game.heroine.x;
  if (Math.abs(offset) < 3500) audio.play(name, data, clamp(offset / 1600, -1, 1));

  if (name === 'message') hud.showMessage(data);
  else if (name === 'hint') hud.showHint(data);
  else if (name === 'checkpoint') writeSave(game.save());
  else if (name === 'ending') writeSave(null);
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
  if (game.endingTime > 8) showEnding();
}

function draw(dt) {
  renderer.draw(dt, game);
  if (showCollision) renderer.drawCollision(game);
  hud.update(dt, game, renderer, { playing });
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
  if (paused) return;
  const started = performance.now();
  watchFrameRate(frameTime);
  const dt = Math.min(0.05, frameTime / 1000);
  if (playing) update(dt, controls.read());
  else if (!game.isEnding) renderer.frameTitle();
  draw(dt);
  meter.add(frameTime, performance.now() - started);
}

find('#start').addEventListener('click', () => play());
find('#again').addEventListener('click', () => play());
find('#continue').addEventListener('click', () => play(savedGame));
find('#continue').hidden = !savedGame?.checkpoint;
find('#note').addEventListener('click', () => (game.openNote = null));
find('#sound').addEventListener('click', ({ currentTarget }) => {
  currentTarget.textContent = audio.toggleMute() ? strings.ui.soundOn : strings.ui.soundOff;
  currentTarget.blur();
});
addEventListener('resize', () => renderer?.resize());
addEventListener('keydown', ({ code }) => {
  if (code === 'KeyP') meter.toggle();
  if (code === 'KeyO') showCollision = !showCollision;
});

const loading = find('#loading');
try {
  const assets = await loadAssets(gl, (done, total) => {
    loading.textContent = done < total ? strings.ui.loading(done, total) : '';
  });
  renderer = new Renderer(gl, assets);
  find('#start').disabled = false;
  requestAnimationFrame(loop);
} catch (error) {
  console.error(error);
  loading.textContent = strings.ui.loadError;
}

// Hooks for the browser checks in tools/screenshots.mjs.
window.townInTheFog = {
  game,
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
