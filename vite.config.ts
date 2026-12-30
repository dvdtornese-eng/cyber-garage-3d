import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { densePage } from './scripts/denso.mjs';
import { packedModels } from './scripts/impacca.mjs';

/**
 * Due uscite dallo stesso codice:
 * - `dist/`: cartella per il sito, con file separati e percorsi relativi;
 * - `dist-portable/`: un solo HTML con tutto dentro, che si apre anche con un doppio clic.
 */
/** La licenza MIT di three.js accompagna entrambe le uscite. */
const threeLicense = join(dirname(createRequire(import.meta.url).resolve('three')), '../LICENSE');
const license = {
  name: 'license',
  transformIndexHtml: (html: string) =>
    html.replace('</html>', `</html>\n<!--\nthree.js\n${readFileSync(threeLicense, 'utf8')}-->`),
};

export default defineConfig(({ mode }) => {
  const portable = mode === 'portable';
  return {
    base: './',
    plugins: [packedModels('src/assets/models'), license, ...(portable ? [viteSingleFile(), densePage] : [])],
    // n8ao chiede anche «postprocessing» per una variante che non usiamo: gli basta la stessa classe Pass.
    resolve: { alias: { postprocessing: 'three/examples/jsm/postprocessing/Pass.js' } },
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
