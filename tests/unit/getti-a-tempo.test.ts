import { describe, expect, it } from 'vitest';
import {
  chart,
  LEVELS,
  pressJets,
  startJets,
  tickJets,
  type Chart,
} from '../../src/minigames/getti-a-tempo/logic';

const STEP = 1 / 60;

/** Gioca un livello premendo negli istanti dati (secondi, in ordine). */
function play(levelChart: Chart, presses: readonly number[]) {
  const state = startJets(levelChart);
  let next = 0;
  while (state.elapsed < levelChart.end) {
    tickJets(levelChart, state, STEP);
    while (next < presses.length && presses[next]! <= state.elapsed) {
      pressJets(levelChart, state);
      next += 1;
    }
  }
  return state;
}

const perfect = (levelChart: Chart) =>
  levelChart.jets
    .filter((jet) => !jet.fake)
    .map((jet) => jet.at)
    .sort((a, b) => a - b);

describe('getti a tempo', () => {
  it('ogni livello si vince premendo a tempo, anche senza fretta', () => {
    for (let level = 0; level < LEVELS.length; level++)
      for (const calm of [false, true])
        for (const seed of [1, 2, 99]) {
          const levelChart = chart(level, calm, seed);
          expect(levelChart.jets.filter((jet) => !jet.fake)).toHaveLength(LEVELS[level]!.jets);
          const state = play(levelChart, perfect(levelChart));
          expect(state.hits, `livello ${level + 1}`).toBe(levelChart.total);
          expect(state.best).toBe(levelChart.total);
        }
  });

  it('premere a raffica non basta', () => {
    // Il primo livello non si perde: lì il giro ricomincia.
    for (let level = 1; level < LEVELS.length; level++)
      for (const every of [0.05, 0.1, 0.2, 0.3, 0.45]) {
        const levelChart = chart(level, false, 5);
        const presses = Array.from({ length: Math.ceil(levelChart.end / every) }, (_, i) => i * every);
        expect(play(levelChart, presses).hits, `livello ${level + 1}, ogni ${every}`).toBeLessThan(
          levelChart.need,
        );
      }
  });

  it('senza fretta dimezza il ritmo e raddoppia la finestra', () => {
    const quick = chart(2, false, 3);
    const calm = chart(2, true, 3);
    expect(calm.beat).toBeCloseTo(quick.beat * 2);
    expect(calm.window).toBeCloseTo(quick.window * 2);
  });

  it('al primo livello i getti ricominciano finché non bastano, e le prese restano', () => {
    const levelChart = chart(0, false, 3);
    const state = startJets(levelChart);
    state.hits = levelChart.need - 1;
    while (state.elapsed + STEP < levelChart.end) tickJets(levelChart, state, STEP);
    expect(state.verdict).not.toContain(null);
    tickJets(levelChart, state, STEP);
    expect(state.elapsed).toBe(0);
    expect(state.verdict.every((verdict) => verdict === null)).toBe(true);
    expect(state.hits).toBe(levelChart.need - 1);
  });

  it('lo stesso seme dà la stessa partita', () => {
    expect(chart(4, false, 12)).toEqual(chart(4, false, 12));
  });

  it('il getto finto lasciato andare non toglie nulla, premuto spezza la fila', () => {
    const levelChart = chart(4, false, 7);
    const fake = levelChart.jets.find((jet) => jet.fake)!;
    expect(play(levelChart, perfect(levelChart)).verdict).toContain('let-be');
    const state = play(
      levelChart,
      [...perfect(levelChart), fake.at].sort((a, b) => a - b),
    );
    expect(state.verdict).toContain('fake');
    expect(state.best).toBeLessThan(levelChart.total);
  });

  it('dopo l’ultimo getto restano almeno 1,2 secondi prima del risultato', () => {
    for (let level = 0; level < LEVELS.length; level++) {
      const { jets, end } = chart(level, false, 7);
      expect(end - Math.max(...jets.map((jet) => jet.at))).toBeGreaterThanOrEqual(1.2 - 1e-9);
    }
  });
});
