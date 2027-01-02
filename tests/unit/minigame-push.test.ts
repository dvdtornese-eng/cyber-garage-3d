import { describe, expect, it } from 'vitest';
import {
  descending,
  LEVELS,
  needle,
  OVER,
  STEP,
  step,
  wheelAt,
  type Rules,
} from '../../src/minigames/la-spinta-giusta/logic';
import { seeded } from '../../src/minigames/shell/random';

/**
 * Una persona: vede il pedale che comincia a scendere, e preme e lascia con il suo ritardo e i suoi errori. Quando la
 * ruota gira regolare va a tempo, e sbaglia in proporzione.
 */
function play(rules: Rules, seed: number, calm = false) {
  const random = seeded(seed);
  const near = () => (random() + random() + random() - 1.5) / 1.5;
  const wheel = wheelAt(rules, seed);
  const late = 0.12 + random() * 0.16;
  let was = false;
  let changed = 0;
  let pace = 1;
  let from = Infinity;
  let to = -Infinity;
  for (;;) {
    const down = descending(wheel);
    if (down !== was) {
      pace = Math.min(1, (wheel.time - changed) / 0.9);
      changed = wheel.time;
      if (down) from = wheel.time + (late + near() * 0.12) * pace;
      else to = wheel.time + (late * 0.7 + near() * 0.12) * pace;
    }
    was = down;
    const enough = rules.red !== null && needle(wheel) > rules.red * 0.85;
    const pressed = wheel.time >= from && (to < from || wheel.time < to) && !enough;
    const event = step(wheel, rules, pressed, calm);
    if (event === 'won' || event === 'late' || wheel.time > 200) return { won: event === 'won', wheel };
  }
}

const people = 200;
const rate = (rules: Rules) =>
  Array.from({ length: people }, (_, seed) => play(rules, seed * 97 + 5)).filter(({ won }) => won).length /
  people;

describe('La spinta giusta', () => {
  it('chi preme mentre scende, con ritardi umani, vince: sempre ai primi livelli, quasi sempre agli ultimi', () => {
    const rates = LEVELS.map(rate);
    expect(rates.slice(0, 3)).toEqual([1, 1, 1]);
    for (const value of rates) expect(value).toBeGreaterThan(0.8);
  });

  it('tenere premuto sempre non porta da nessuna parte', () => {
    for (const rules of LEVELS) {
      const wheel = wheelAt(rules, 3);
      let most = 0;
      for (let i = 0; i < 60 / STEP; i++) {
        step(wheel, rules, true);
        most = Math.max(most, needle(wheel));
      }
      expect(most).toBeLessThan(0.8);
    }
  });

  it('la lancetta sale con la spinta giusta e scende con quella sbagliata', () => {
    const rules = LEVELS[0]!;
    const right = wheelAt(rules, 1);
    const wrong = wheelAt(rules, 1);
    for (let i = 0; i < 4 / STEP; i++) {
      step(right, rules, descending(right));
      step(wrong, rules, !descending(wrong));
    }
    expect(needle(right)).toBeGreaterThan(needle(wrong) * 2);
    expect(right.hindered).toBeLessThan(0.05);
  });

  it('oltre la cima gira, e da sola continua ancora', () => {
    const rules = { ...LEVELS[1]!, goal: 9 };
    const wheel = wheelAt(rules, 1);
    while (needle(wheel) < OVER + 0.3) step(wheel, rules, descending(wheel));
    const turns = wheel.turns;
    for (let i = 0; i < 3 / STEP; i++) step(wheel, rules, false);
    expect(wheel.turns).toBeGreaterThan(turns + 1);
  });

  it('sopra il rosso scatta il freno, e non si perde', () => {
    const rules = LEVELS[5]!;
    const wheel = wheelAt(rules, 1);
    let brakes = 0;
    while (wheel.time < 30) if (step(wheel, { ...rules, hold: 99 }, descending(wheel)) === 'brake') brakes++;
    expect(brakes).toBeGreaterThan(0);
  });

  it('senza fretta il tempo non finisce', () => {
    const rules = LEVELS[5]!;
    const wheel = wheelAt(rules, 1);
    while (wheel.time < 120) expect(step(wheel, rules, false, true)).not.toBe('late');
  });
});
