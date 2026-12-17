/** The light in the first picture follows the pointer. Without one it stays on her phone. */
const scene = document.querySelector('.scene');
document.querySelector('.hero').addEventListener('pointermove', (event) => {
  if (event.pointerType === 'touch') return;
  const box = scene.getBoundingClientRect();
  scene.style.setProperty('--x', `${event.clientX - box.left}px`);
  scene.style.setProperty('--y', `${event.clientY - box.top}px`);
});

/** The page is written in Portuguese, and every text carries its English version in `data-en`. */
const KEY = 'town-in-the-fog/page-language';
const ENGLISH = {
  title: 'Town in the Fog · horror game in the browser',
  description:
    'Town in the Fog is a horror platformer. You got off the last bus to start a night shift, and the old staff of the town still comes to work. Free, in the browser.',
};
const meta = document.querySelector('meta[name="description"]');
const portuguese = { title: document.title, description: meta.content };
const texts = [...document.querySelectorAll('[data-en]')].map((element) => ({
  element,
  pt: element.textContent,
  en: element.dataset.en,
}));
const pictures = [...document.querySelectorAll('[data-en-alt]')].map((element) => ({
  element,
  pt: element.alt,
  en: element.dataset.enAlt,
}));
const button = document.querySelector('#lang');

function setLanguage(language) {
  const isEnglish = language === 'en';
  for (const { element, pt, en } of texts) element.textContent = isEnglish ? en : pt;
  for (const { element, pt, en } of pictures) element.alt = isEnglish ? en : pt;
  const head = isEnglish ? ENGLISH : portuguese;
  document.title = head.title;
  meta.content = head.description;
  document.documentElement.lang = isEnglish ? 'en' : 'pt-BR';
  button.textContent = isEnglish ? 'PT' : 'EN';
  button.setAttribute('aria-label', isEnglish ? 'Mudar para português' : 'Switch to English');
}

function savedLanguage() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

const asked = new URLSearchParams(location.search).get('lang');
const language = asked ?? savedLanguage() ?? (/^pt/i.test(navigator.language) ? 'pt' : 'en');
if (language === 'en') setLanguage('en');

button.addEventListener('click', () => {
  const next = document.documentElement.lang === 'en' ? 'pt' : 'en';
  setLanguage(next);
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // The choice lasts until the page closes.
  }
});
