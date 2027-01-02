import { describe, expect, it } from 'vitest';
import { createIdleLife, IDLE_ORDER, IDLE_PACE } from '../../src/player/logic/idle';

const run = (life: ReturnType<typeof createIdleLife>, seconds: number, calm = true) => {
  const seen: string[] = [];
  for (let t = 0; t < seconds; t += 0.1) {
    const gesture = life.next(0.1, calm);
    if (gesture && gesture !== seen.at(-1)) seen.push(gesture);
  }
  return seen;
};

describe('chi aspetta non sta di marmo', () => {
  it('dopo qualche secondo fermo fa un gesto dietro l’altro, con pause in mezzo', () => {
    const life = createIdleLife();
    expect(run(life, IDLE_PACE.first - 0.2)).toEqual([]);
    expect(run(life, (IDLE_PACE.hold + IDLE_PACE.rest) * 3)).toEqual(IDLE_ORDER.slice(0, 3));
  });

  it('camminando smette, e dopo riprende dal gesto successivo senza fretta', () => {
    const life = createIdleLife();
    run(life, IDLE_PACE.first + 1);
    expect(life.next(0.1, false)).toBeNull();
    expect(run(life, IDLE_PACE.first - 0.2)).toEqual([]);
    expect(run(life, 1)).toEqual([IDLE_ORDER[1]]);
  });
});
