import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadSave, writeSave } from '../src/ui/save.js';
import { DEFAULTS, cleanSettings } from '../src/ui/settings.js';

test('settings from storage never break the game', () => {
  assert.deepEqual(cleanSettings(null), DEFAULTS);
  assert.deepEqual(cleanSettings({ music: 'loud', shake: 1, unknown: 3 }), DEFAULTS);
  assert.equal(cleanSettings({ music: 0 }).music, 0);
});

test('each level has its own saved game', () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (key) => store.get(String(key)) ?? null,
    setItem: (key, value) => store.set(String(key), value),
    removeItem: (key) => store.delete(String(key)),
  };
  const levels = ['town', 'cemetery', 'mansion', 'village'];
  for (const level of levels) writeSave(level, { checkpoint: level });
  for (const level of levels) assert.equal(loadSave(level).checkpoint, level);
  delete globalThis.localStorage;
});
