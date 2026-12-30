import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';

/**
 * Due uscite dallo stesso codice:
 * - `dist/`: cartella per il sito, con file separati e percorsi relativi;
 * - `dist-portable/`: un solo HTML con tutto dentro, che si apre anche con un doppio clic.
 */
/** La licenza MIT di three.js accompagna entrambe le uscite. */
const license = {
  name: 'license',
  transformIndexHtml: (html: string) =>
    html.replace(
      '</html>',
      `</html>\n<!--\nthree.js\n${readFileSync('node_modules/three/LICENSE', 'utf8')}-->`,
    ),
};

export default defineConfig(({ mode }) => {
  const portable = mode === 'portable';
  return {
    base: './',
    plugins: portable ? [license, viteSingleFile()] : [license],
    build: {
      target: 'es2022',
      outDir: portable ? 'dist-portable' : 'dist',
      copyPublicDir: !portable,
      assetsInlineLimit: portable ? () => true : 0,
      chunkSizeWarningLimit: 1200,
    },
    test: { include: ['tests/unit/**/*.test.ts'] },
  };
});
