import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Percorsi relativi: la build funziona in qualsiasi cartella del sito.
  base: './',
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 900 },
  test: { include: ['tests/unit/**/*.test.ts'] },
});
