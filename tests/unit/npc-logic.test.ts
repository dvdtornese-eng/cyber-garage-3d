import { describe, expect, it } from 'vitest';
import type { RoutineStep } from '../../src/contracts';
import {
  LONG_AWAY_MS,
  NEW_VISIT_MS,
  STAGES,
  campusFlags,
  evolve,
  projectOf,
  stageOf,
} from '../../src/npc/logic/campus';
import { WALK_SPEED, advance, createWalker, openRoutine, plannerFor } from '../../src/npc/logic/routine';
import {
  GREET_COOLDOWN,
  canGreet,
  greeted,
  lineFor,
  newManners,
  updateInterval,
} from '../../src/npc/logic/social';

const routine: RoutineStep[] = [
  { kind: 'walk', to: [WALK_SPEED * 2, 0, 0] },
  { kind: 'stay', seconds: 3, animation: 'work', heading: 1 },
  { kind: 'walk', to: [0, 0, 0] },
];
const start = { position: [0, 0, 0] as const, heading: 0 };

describe('routine dei personaggi', () => {
  it('cammina, si ferma e riparte', () => {
    const walker = createWalker({ start, routine });
    advance(walker, routine, 1);
    expect(walker).toMatchObject({ animation: 'walk', x: WALK_SPEED });
    expect(walker.heading).toBeCloseTo(Math.PI / 2);
    advance(walker, routine, 2);
    expect(walker).toMatchObject({ animation: 'work', heading: 1, x: WALK_SPEED * 2 });
    advance(walker, routine, 3);
    expect(walker.animation).toBe('walk');
    expect(walker.heading).toBeCloseTo(-Math.PI / 2);
  });

  it('arriva nello stesso punto con passi grandi o piccoli', () => {
    const big = createWalker({ start, routine });
    const small = createWalker({ start, routine });
    advance(big, routine, 20);
    for (let i = 0; i < 1000; i++) advance(small, routine, 0.02);
    expect(small.x).toBeCloseTo(big.x, 5);
    expect(small.index).toBe(big.index);
  });

  it('senza routine resta fermo, e una routine di soli passi nulli non si blocca', () => {
    const still = createWalker({ start, routine: [] });
    advance(still, [], 10);
    expect(still).toMatchObject({ x: 0, animation: 'idle' });
    const empty: RoutineStep[] = [{ kind: 'walk', to: [0, 0, 0] }];
    advance(createWalker({ start, routine: empty }), empty, 10);
  });
});

describe('arrivo al posto di lavoro', () => {
  // Il percorso vero si ferma a distanza dal banco: chi lavora deve fare anche l'ultimo passo.
  const plan = plannerFor({ findPath: () => ({ points: [{ x: 0, z: 0.5 }], complete: false }) });
  const bench: RoutineStep[] = [
    { kind: 'walk', to: [0, 0, 0] },
    { kind: 'stay', animation: 'work', seconds: 10, heading: 0 },
  ];

  it('finisce proprio a ridosso del banco, non dove arriva il percorso', () => {
    const walker = createWalker({ start: { position: [0, 0, 2], heading: 0 }, routine: bench }, plan);
    advance(walker, bench, 3, plan);
    expect(walker).toMatchObject({ x: 0, z: 0, animation: 'work' });
  });
});

describe('buone maniere', () => {
  it('saluta una volta e non insiste', () => {
    const manners = newManners();
    expect(canGreet(manners, 10, 0)).toBe(false);
    // Finché il saluto non parte davvero, resta da fare.
    expect([canGreet(manners, 2, 1), canGreet(manners, 2, 1)]).toEqual([true, true]);
    greeted(manners, 1);
    expect(canGreet(manners, 2, 500)).toBe(false);
    // Ci si allontana e si torna subito: ancora troppo presto.
    expect(canGreet(manners, 7, 2)).toBe(false);
    expect(canGreet(manners, 2, 3)).toBe(false);
    expect(canGreet(manners, 2, 1 + GREET_COOLDOWN)).toBe(true);
  });

  it('dice le frasi a turno e aggiorna meno chi è lontano', () => {
    const keys = new Set(['a.1', 'a.2']);
    const has = (key: string) => keys.has(key);
    expect([0, 1, 2].map((turn) => lineFor(has, 'a', turn))).toEqual(['a.1', 'a.2', 'a.1']);
    expect(lineFor(has, 'b', 0)).toBeNull();
    expect(updateInterval(3)).toBe(0);
    expect(updateInterval(50)).toBeGreaterThan(updateInterval(20));
  });
});

describe('il campus fra una visita e l’altra', () => {
  const first = evolve(undefined, 1_000_000);

  it('non cambia nella stessa visita', () => {
    expect(evolve(first, 1_000_000 + NEW_VISIT_MS - 1)).toMatchObject({ visits: 1, steps: 0 });
  });

  it('avanza di una tappa a visita e di due dopo un giorno', () => {
    const next = evolve(first, first.seen + NEW_VISIT_MS);
    expect(next).toMatchObject({ visits: 2, steps: 1 });
    expect(evolve(next, next.seen + LONG_AWAY_MS * 30)).toMatchObject({ visits: 3, steps: 3 });
  });

  it('è deterministico, ignora l’orologio indietro e i dati rovinati', () => {
    expect(evolve(first, first.seen + NEW_VISIT_MS)).toEqual(evolve(first, first.seen + NEW_VISIT_MS));
    expect(evolve(first, 0)).toMatchObject({ visits: 1, steps: 0 });
    expect(evolve({ visits: -1 }, 5)).toEqual({ visits: 1, steps: 0, seen: 5 });
  });

  it('passa al progetto successivo e accende un solo segno per volta', () => {
    const state = { ...first, steps: STAGES + 2 };
    expect([projectOf(state), stageOf(state)]).toEqual(['weather', 2]);
    const on = Object.entries(campusFlags(state)).filter(([, value]) => value);
    expect(on.map(([name]) => name)).toEqual(['campus-project-weather', 'campus-stage-2']);
  });
});

describe('il giro con le porte chiuse', () => {
  const walk = (x: number): RoutineStep => ({ kind: 'walk', to: [x, 0, 0] });
  const stay = (seconds: number): RoutineStep => ({ kind: 'stay', seconds, animation: 'work' });
  // Oltre x = 10 c'è una stanza chiusa.
  const open = (x: number) => x < 10;
  const day = {
    start: { position: [12, 0, 0] as const, heading: 0 },
    routine: [stay(1), walk(2), stay(2), walk(12)],
  };

  it('salta le tappe oltre la porta con le loro soste e parte da un posto aperto', () => {
    const result = openRoutine(day, open);
    expect(result.routine).toEqual([stay(2), walk(2)]);
    expect(result.start.position).toEqual([2, 0, 0]);
    expect(result.locked).toBe(true);
  });

  it('a porte aperte lascia tutto com’è', () => {
    const result = openRoutine(day, () => true);
    expect(result).toEqual({ ...day, locked: false });
  });
});
