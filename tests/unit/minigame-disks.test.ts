import { describe, expect, it } from 'vitest';
import {
  COPY,
  LEVELS,
  missing,
  rackAt,
  SIZE,
  step,
  touch,
  type Rules,
} from '../../src/minigames/dischi-al-volo/logic';
import { seeded } from '../../src/minigames/shell/random';

const DT = 1 / 20;

/** Una persona: vede il guasto, ci arriva col dito, sfila, infila. A volte prende il disco accanto. */
function play(rules: Rules, seed: number) {
  const random = seeded(seed * 17 + 3);
  const fate = seeded(seed * 29 + 11);
  const rack = rackAt(rules);
  const react = 0.4 + random() * 0.35;
  const slips = 0.004 + random() * 0.018;
  const hands = 0.85 + random() * 0.45;
  const seen = new Map<number, number>();
  let busy = 0;
  let aim = -1;
  while (rack.time < 200) {
    const event = step(rack, rules, DT, fate);
    if (event === 'won' || event === 'lost') return { won: event === 'won', rack };
    rack.disks.forEach(({ state }, i) => {
      const due =
        state === 'broken' ||
        state === 'empty' ||
        (state === 'tired' && !missing(rack, Math.floor(i / SIZE)));
      if (!due) seen.delete(i);
      else if (!seen.has(i)) seen.set(i, rack.time);
    });
    if (rack.time < busy) continue;
    if (aim < 0) {
      // Prima i rotti, poi i posti vuoti, poi gli stanchi: in ordine di arrivo.
      const rank = (i: number) => (rack.disks[i]!.state === 'tired' ? 1000 : 0) + seen.get(i)!;
      const [next] = [...seen.keys()]
        .filter((i) => rack.time - seen.get(i)! > react)
        .sort((a, b) => rank(a) - rank(b));
      if (next === undefined) continue;
      aim = next;
      busy = rack.time + (0.65 + random() * 0.5) * hands;
      continue;
    }
    const wrong = rack.disks[aim]!.state !== 'empty' && random() < slips * rules.groups;
    const at = wrong ? (aim % SIZE ? aim - 1 : aim + 1) : aim;
    if (touch(rack, rules, at) === 'lost') return { won: false, rack };
    if (wrong) busy = rack.time + 0.6;
    else if (rack.disks[aim]!.state === 'empty') busy = rack.time + (0.45 + random() * 0.35) * hands;
    else aim = -1;
  }
  return { won: false, rack };
}

describe('Dischi al volo', () => {
  it('un disco rotto si sfila, se ne infila uno nuovo, e dopo la copia il gruppo è coperto', () => {
    const rules = LEVELS[0]!;
    const rack = rackAt(rules);
    rack.disks[2]!.state = 'broken';
    expect(missing(rack, 0)).toBe(1);
    expect(touch(rack, rules, 1)).toBe('locked');
    expect(touch(rack, rules, 2)).toBe('pulled');
    expect(touch(rack, rules, 2)).toBe('placed');
    expect(touch(rack, rules, 2)).toBe('none');
    rack.next = Infinity;
    for (let t = 0; t < COPY + 0.1; t += DT) step(rack, rules, DT, () => 0);
    expect(missing(rack, 0)).toBe(0);
  });

  it('sfilare un disco sano da un gruppo scoperto fa perdere i dati', () => {
    const rules = LEVELS[1]!;
    const rack = rackAt(rules);
    rack.disks[0]!.state = 'broken';
    expect(touch(rack, rules, 4)).toBe('pulled');
    // La prima volta la leva resiste e avvisa.
    expect(touch(rack, rules, 1)).toBe('spared');
    expect(touch(rack, rules, 1)).toBe('lost');
  });

  it('chi non fa niente perde, tranne al primo livello e senza fretta', () => {
    LEVELS.forEach((rules, level) => {
      for (const calm of [false, true]) {
        const rack = rackAt(rules);
        const random = seeded(level + 5);
        let event = step(rack, rules, DT, random, calm);
        while (rack.time < 90 && event !== 'lost') event = step(rack, rules, DT, random, calm);
        expect(event === 'lost').toBe(level > 0 && !calm);
      }
    });
  });

  it('una persona attenta vince: sempre all’inizio, di solito alla fine', () => {
    const rates = LEVELS.map((rules) => {
      let won = 0;
      for (let seed = 1; seed <= 150; seed++) if (play(rules, seed).won) won++;
      return won / 150;
    });
    expect(rates[0]).toBe(1);
    for (const rate of rates) expect(rate).toBeGreaterThan(0.75);
  });
});
