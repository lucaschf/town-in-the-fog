/** Change the version of a level when it moves things around, so old checkpoints are not used. */
const KEYS = {
  town: 'town-in-the-fog/level-1/v2',
  cemetery: 'town-in-the-fog/level-2/v1',
  mansion: 'town-in-the-fog/level-3/v1',
  village: 'town-in-the-fog/level-4/v1',
  laboratory: 'town-in-the-fog/level-5/v1',
};

/** Storage can be blocked or empty, so every access is optional. */
export function loadSave(level) {
  try {
    const save = JSON.parse(localStorage.getItem(KEYS[level]));
    return save?.checkpoint ? save : null;
  } catch {
    return null;
  }
}

export function writeSave(level, save) {
  try {
    if (save) localStorage.setItem(KEYS[level], JSON.stringify(save));
    else localStorage.removeItem(KEYS[level]);
  } catch {
    // Playing without saving is fine.
  }
}
