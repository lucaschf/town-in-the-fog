const KEY = 'town-in-the-fog/settings/v1';

/** Sliders go from 0 to 100. For music, ambience and brightness 50 is how the game was made. */
export const DEFAULTS = {
  sound: true,
  volume: 100,
  music: 50,
  ambience: 50,
  brightness: 50,
  quality: 'auto',
  shake: true,
};

/** Keeps only known settings of the right type. Storage can be blocked, empty or from another version. */
export function cleanSettings(stored) {
  const settings = { ...DEFAULTS };
  for (const [name, value] of Object.entries(stored ?? {}))
    if (name in DEFAULTS && typeof value === typeof DEFAULTS[name]) settings[name] = value;
  return settings;
}

export function loadSettings() {
  try {
    return cleanSettings(JSON.parse(localStorage.getItem(KEY)));
  } catch {
    return { ...DEFAULTS };
  }
}

export function writeSettings(settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // They last until the page closes.
  }
}
