import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['dist/', 'screenshots/', 'site-dist/'] },
  js.configs.recommended,
  {
    files: ['src/**/*.js', 'site/**/*.js'],
    languageOptions: { globals: globals.browser },
    rules: { 'prefer-const': 'error', 'no-var': 'error', eqeqeq: 'error' },
  },
  // The rules of the game run without a page, so the tests can play it.
  {
    files: ['src/game/**/*.js'],
    languageOptions: { globals: { window: 'off', document: 'off', localStorage: 'off' } },
  },
  {
    files: ['tests/**', 'tools/**', '*.config.js'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
];
