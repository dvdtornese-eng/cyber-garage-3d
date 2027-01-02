import { describe, expect, it } from 'vitest';
import howto from '../../src/content/texts/it/howto';
import touch from '../../src/content/texts/it/howto-touch';

// Sul telefono non ci sono mouse né tastiera: nessuna spiegazione deve nominarli.
// «Tasto» e «freccia» restano buoni: nei giochi sono pulsanti e disegni che si vedono.
const COMPUTER = /clic|mouse|tastiera|con le frecce|\b(spazio|invio|maiusc|backspace|tab|esc|wasd)\b|rotell/i;

describe('Come si gioca, col dito', () => {
  it('nessuna frase letta sul telefono parla di mouse o di tasti', () => {
    const variants: Record<string, string> = touch;
    const wrong = Object.entries({ ...(howto as Record<string, string>), ...variants })
      // Le righe dei tasti col dito non si mostrano.
      .filter(([key]) => key.startsWith('how.') && !/\.key\d+$/.test(key) && !key.endsWith('.touch'))
      .map(([key, text]) => [key, variants[`${key}.touch`] ?? text] as const)
      .filter(([, text]) => COMPUTER.test(text))
      .map(([key, text]) => `${key}: ${text}`);
    expect(wrong).toEqual([]);
  });
});
