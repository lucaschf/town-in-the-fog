const KEY = 'town-in-the-fog/level-1';

/** Storage can be blocked or empty, so every access is optional. */
export function loadSave() {
  try {
    return JSON.parse(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}

export function writeSave(save) {
  try {
    if (save) localStorage.setItem(KEY, JSON.stringify(save));
    else localStorage.removeItem(KEY);
  } catch {
    // Playing without saving is fine.
  }
}
