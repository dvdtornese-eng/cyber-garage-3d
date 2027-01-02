import { expect, test } from 'vitest';
import { COMPACT_SPOTS as BRAIN } from '../../src/activities/studio/brain';
import { COMPACT_SPOTS as MAP } from '../../src/activities/studio/map';
import texts from '../../src/content/texts/it/studio';
import { CONCEPTS, EXTRA, QUESTION } from '../../src/simulation/concept-map';
import { LONG_NOTE, PIECES, USEFUL_NOTES } from '../../src/simulation/second-brain';

const all: Record<string, string> = texts;
const COMPUTER = /mouse|\bclic|\btasti|\btastiera|frecc[ei]\b|\binvio\b|\btab\b/i;

test('col dito nessun testo dello Studio parla di comandi da computer o di cose che non si fanno', () => {
  const shown = Object.keys(all)
    .filter((key) => !key.endsWith('.touch'))
    .map((key) => all[`${key}.touch`] ?? all[key]!);
  expect(shown.filter((text) => COMPUTER.test(text))).toEqual([]);
  // I pezzi del programma col dito non si trascinano.
  expect(all['vibe.act.place.how.touch']).not.toMatch(/trascina/i);
});

test('ogni testo per il dito ha il suo testo di base', () => {
  const orphans = Object.keys(all).filter((key) => key.endsWith('.touch') && !all[key.slice(0, -6)]);
  expect(orphans).toEqual([]);
});

test('sul telefono ogni foglietto che va in bacheca ha il suo posto', () => {
  for (const id of [...USEFUL_NOTES, ...PIECES, LONG_NOTE]) expect(BRAIN[id], id).toBeDefined();
  for (const id of [QUESTION, ...CONCEPTS, EXTRA]) expect(MAP[id], id).toBeDefined();
});
