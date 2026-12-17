/**
 * Plays the start of the game in the app, on a phone or emulator that `adb` sees. It needs the debug build, because
 * only that one lets its page be looked at.
 *
 *   node tools/check-apk.mjs android/app/build/outputs/apk/debug/app-debug.apk picture.png
 */
import assert from 'node:assert/strict';
import { _android } from 'playwright';

const PACKAGE = 'io.github.lucaschf.towninthefog';
const [apk, picture] = process.argv.slice(2);

const [device] = await _android.devices();
assert(device, 'no device');
device.setDefaultTimeout(180_000);
await device.shell(`am force-stop ${PACKAGE}`);
await device.installApk(apk);
// Android explains full screen the first time, and that window would take the finger and the back button. Phones in a
// shop do not show it.
await device.shell('settings put global device_demo_mode 1');
await device.shell(`am start -n ${PACKAGE}/.GameActivity`);
const page = await (await device.webView({ pkg: PACKAGE })).page();

console.log('installed and open');

const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
await page.waitForFunction(() => window.townInTheFog?.isReady(), null, { timeout: 180_000 });
const screen = await page.evaluate(() => ({
  width: innerWidth,
  height: innerHeight,
  isTouch: document.body.classList.contains('touch'),
}));
console.log('ready', screen);
assert(screen.width > screen.height, 'the phone must lie on its side');
assert(screen.isTouch, 'the buttons must be there');

await page.evaluate(() => window.townInTheFog.play('town'));
const focus = String(await device.shell('dumpsys window | grep mCurrentFocus')).trim();
assert(focus.includes('GameActivity'), `something is over the game: ${focus}`);

const heroineX = () => page.evaluate(() => window.townInTheFog.game.heroine.x);
const before = await heroineX();
const pad = await page.evaluate(() => {
  const { left, top, width, height } = document.querySelector('#touch-pad').getBoundingClientRect();
  const { devicePixelRatio: ratio } = window;
  return { x: (left + width * 0.85) * ratio, y: (top + height / 2) * ratio, shown: innerWidth * ratio };
});
// The strip with the camera stays black, and it is on the left here.
const sizes = String(await device.shell('wm size'))
  .match(/\d+/g)
  .map(Number);
const strip = Math.max(...sizes) - pad.shown;
const finger = [pad.x + strip, pad.y].map(Math.round).join(' ');
// A real finger, through Android: presses the right side of the pad for eight seconds, as an emulator is slow.
await device.shell(`input swipe ${finger} ${finger} 8000`);
const after = await heroineX();
console.log('walked', Math.round(after - before), 'with a finger at', finger);
if (picture) await device.screenshot({ path: picture });
console.log('picture taken');
assert(after > before + 100, 'the pad must move her');

await device.shell('input keyevent BACK');
await page.waitForFunction(() => document.querySelector('#menu').open);
console.log('the back button pauses');
assert.deepEqual(errors, []);
await device.close();
// What is left of the connection would keep the process alive.
process.exit();
