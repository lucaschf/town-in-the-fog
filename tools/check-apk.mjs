/**
 * Plays the start of the game in the app, on a phone or emulator that `adb` sees. It needs the debug build, because
 * only that one lets its page be looked at.
 *
 *   node tools/check-apk.mjs android/app/build/outputs/apk/debug/app-debug.apk picture.png
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';

const PACKAGE = 'io.github.lucaschf.towninthefog';
const PORT = 9333;
const [apk, picture] = process.argv.slice(2);

const adb = (...args) => execFileSync('adb', args, { timeout: 90_000, maxBuffer: 1 << 26 });
const shell = (command) => adb('shell', command).toString().trim();

/** Asks until there is an answer. */
async function until(what, ask, seconds = 120) {
  const end = Date.now() + seconds * 1000;
  let problem = '';
  while (Date.now() < end) {
    try {
      const answer = await ask();
      if (answer) return answer;
    } catch (error) {
      problem = error.message;
    }
    await wait(1000);
  }
  throw new Error(`waited too long: ${what}. ${problem}`);
}

/** Runs code in the page of the app. */
async function connect(address) {
  const socket = new WebSocket(address);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = () => reject(new Error('no connection'));
  });
  const waiting = new Map();
  let id = 0;
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    waiting.get(message.id)?.(message);
  };
  return (expression) =>
    new Promise((resolve, reject) => {
      const params = { expression, awaitPromise: true, returnByValue: true };
      setTimeout(() => reject(new Error(`no answer to ${expression}`)), 60_000).unref();
      waiting.set(++id, ({ result }) =>
        result?.exceptionDetails
          ? reject(new Error(result.exceptionDetails.exception?.description))
          : resolve(result?.result?.value),
      );
      socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params }));
    });
}

// Android explains full screen the first time, and that window would take the finger and the back button. Phones in a
// shop do not show it.
shell('settings put global device_demo_mode 1');
adb('install', '-r', apk);
shell(`am start -W -n ${PACKAGE}/.GameActivity`);
console.log('installed and open');

const pid = await until('the app', () => shell(`pidof ${PACKAGE}`));
adb('forward', `tcp:${PORT}`, `localabstract:webview_devtools_remote_${pid}`);
const address = await until('its page', async () => {
  const answer = await fetch(`http://127.0.0.1:${PORT}/json`, { signal: AbortSignal.timeout(5000) });
  return (await answer.json()).find(({ type }) => type === 'page')?.webSocketDebuggerUrl;
});
const page = await connect(address);
await until('the pictures', () => page('Boolean(window.townInTheFog?.isReady())'));

const screen = await page(`({
  width: innerWidth * devicePixelRatio,
  height: innerHeight * devicePixelRatio,
  isTouch: document.body.classList.contains('touch'),
})`);
console.log('ready', screen);
assert(screen.width > screen.height, 'the phone must lie on its side');
assert(screen.isTouch, 'the buttons must be there');

await page(`townInTheFog.play('town')`);
await wait(3000);
const focus = shell('dumpsys window | grep mCurrentFocus');
assert(focus.includes('GameActivity'), `something is over the game: ${focus}`);

const before = await page('townInTheFog.game.heroine.x');
const pad = await page(`(() => {
  const { left, top, width, height } = document.querySelector('#touch-pad').getBoundingClientRect();
  return { x: (left + width * 0.85) * devicePixelRatio, y: (top + height / 2) * devicePixelRatio };
})()`);
// The strip with the camera stays black, and it is on the left here.
const strip = Math.max(...shell('wm size').match(/\d+/g).map(Number)) - screen.width;
const finger = [pad.x + strip, pad.y].map(Math.round).join(' ');
// A real finger, through Android: presses the right side of the pad for eight seconds, as an emulator is slow.
shell(`input swipe ${finger} ${finger} 8000`);
const walked = Math.round((await page('townInTheFog.game.heroine.x')) - before);
console.log('walked', walked, 'with a finger at', finger);
if (picture) writeFileSync(picture, adb('exec-out', 'screencap', '-p'));
assert(walked > 100, 'the pad must move her');

shell('input keyevent BACK');
await until('the menu, after the back button', () => page(`document.querySelector('#menu').open`), 30);
console.log('the back button pauses');
process.exit();
