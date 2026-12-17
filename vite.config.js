import { defineConfig } from 'vite';

export default defineConfig({
  // Relative URLs, so the build also works from a subfolder or a static host.
  base: './',
  build: { target: 'es2022' },
});
