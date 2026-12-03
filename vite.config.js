import { defineConfig } from 'vite';

export default defineConfig({
  publicDir: false,
  base: './',
  build: {
    outDir: 'public/assets',
    emptyOutDir: true,
    manifest: true,
    rolldownOptions: { input: 'src/main.js' },
  },
});
