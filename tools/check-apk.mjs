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
await device.shell(`am start -n ${PACKAGE}/.GameActivity`);
const page = await (await device.webView({ pkg: PACKAGE })).page();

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
const heroineX = () => page.evaluate(() => window.townInTheFog.game.heroine.x);
const before = await heroineX();
const pad = await page.evaluate(() => {
  const { left, top, width, height } = document.querySelector('#touch-pad').getBoundingClientRect();
  const { devicePixelRatio: ratio } = window;
  return { x: (left + width * 0.85) * ratio, y: (top + height / 2) * ratio };
});
// A real finger, through Android: presses the right side of the pad for eight seconds, because an emulator is slow.
await device.shell(
  `input swipe ${Math.round(pad.x)} ${Math.round(pad.y)} ${Math.round(pad.x)} ${Math.round(pad.y)} 8000`,
);
const after = await heroineX();
console.log('walked', Math.round(after - before));
assert(after > before + 100, 'the pad must move her');

if (picture) await device.screenshot({ path: picture });

await device.shell('input keyevent BACK');
await page.waitForFunction(() => document.querySelector('#menu').open);
console.log('the back button pauses');
assert.deepEqual(errors, []);
await device.close();
