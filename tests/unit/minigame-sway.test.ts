import { describe, expect, it } from 'vitest';
import {
  CRATES,
  GATE_LIMIT,
  LEVELS,
  rigAt,
  STEP,
  step,
  swing,
  target,
  weightX,
  type Rules,
} from '../../src/minigames/non-farlo-dondolare/logic';

/** Un giocatore semplice: porta il carrello verso la cassa piano, e segue il peso per calmarlo. */
function play(rules: Rules, calm = false): { seconds: number; bumps: number } {
  const rig = rigAt(rules);
  let aim = rig.x;
  let time = 0;
  while (rig.crate < CRATES && time < 90) {
    const goal = target(rules, rig.crate);
    aim += Math.max(-0.6 * STEP, Math.min(0.6 * STEP, goal - aim));
    step(rig, rules, { to: aim + 0.3 * rules.cable * rig.angle }, calm);
    time += STEP;
  }
  return { seconds: rig.crate === CRATES ? time : Infinity, bumps: rig.bumps };
}

describe('Non farlo dondolare', () => {
  it('ogni livello si vince con un giocatore semplice, in un tempo ragionevole', () => {
    const times = LEVELS.map((rules) => play(rules));
    expect(times.every(({ seconds }) => seconds < 40)).toBe(true);
    // Dal primo all'ultimo diventa più lungo.
    expect(times.at(-1)!.seconds).toBeGreaterThan(times[0]!.seconds);
    expect(play(LEVELS[5]!, true).seconds).toBeLessThanOrEqual(times[5]!.seconds);
  });

  it('un carrello che parte di colpo fa dondolare il peso, e il passaggio stretto lo ferma', () => {
    const rules = LEVELS[2]!;
    const rig = rigAt(rules);
    let bumped = 0;
    let largest = 0;
    for (let i = 0; i < 600; i++) {
      const event = step(rig, rules, { push: 1 });
      largest = Math.max(largest, swing(rig, rules));
      if (event.kind === 'bumped') bumped = event.swing;
    }
    expect(largest).toBeGreaterThan(GATE_LIMIT);
    expect(bumped).toBeGreaterThan(GATE_LIMIT);
    expect(rig.bumps).toBeGreaterThan(0);
    expect(weightX(rig, rules)).toBeLessThan(target(rules, 0));
  });

  it('non si posa finché oscilla', () => {
    const rules = LEVELS[0]!;
    const rig = { ...rigAt(rules), x: target(rules, 0), angle: 0.4 };
    for (let i = 0; i < 60; i++) expect(step(rig, rules, { to: rig.x }).kind).toBe('none');
  });
});
