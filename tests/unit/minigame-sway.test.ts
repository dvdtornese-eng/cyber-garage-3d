import { describe, expect, it } from 'vitest';
import {
  CRATES,
  GATE_LIMIT,
  LEVELS,
  REST,
  resume,
  rigAt,
  steadiness,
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
    // Come chi tiene il mouse in movimento: dopo un urto il carrello riparte.
    resume(rig);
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

  it('dopo un urto il carrello aspetta un comando nuovo, e l’urto si conta una volta sola', () => {
    for (const rules of LEVELS.filter(({ gate }) => gate)) {
      const rig = rigAt(rules);
      // Il mouse resta fermo oltre il passaggio per dieci secondi.
      const held = { to: target(rules, 0) };
      for (let i = 0; i < 1200; i++) step(rig, rules, held);
      expect(rig.bumps).toBe(1);
      expect(rig.stopped).toBe(true);
      const place = rig.x;
      for (let i = 0; i < 120; i++) step(rig, rules, held);
      expect(rig.x).toBe(place);
      // Un comando nuovo: il carrello riparte.
      resume(rig);
      for (let i = 0; i < REST / STEP; i++) step(rig, rules, held);
      expect(rig.x).toBeGreaterThan(place);
    }
  });

  it('il colore del cavo: verde quando si può posare, rosso quando si urterebbe', () => {
    const [first, , gated] = LEVELS;
    expect(steadiness(first!, first!.still - 1)).toBe('still');
    expect(steadiness(first!, GATE_LIMIT + 5)).toBe('near');
    expect(steadiness(gated!, GATE_LIMIT - 1)).toBe('near');
    expect(steadiness(gated!, GATE_LIMIT + 1)).toBe('far');
  });
});
