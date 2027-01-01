import { describe, expect, it } from 'vitest';
import campus from '../../src/content/areas/campus';
import people from '../../src/content/npcs/campus';

/** Dove le persone si fermano: partenza e arrivi del loro giro. */
const stops = people.flatMap((person) =>
  [person.start.position, ...person.routine.flatMap((step) => (step.kind === 'walk' ? [step.to] : []))].map(
    (at) => ({ id: person.id, at }),
  ),
);

describe('Segreti della piazza', () => {
  it('nessuno sta addosso a dove si ferma una persona: il cartellino resterebbe il suo', () => {
    const hidden = campus.interactables.filter((item) => item.secret);
    expect(hidden.length).toBeGreaterThan(0);
    const close = hidden.flatMap((item) =>
      stops
        .filter(({ at }) => Math.hypot(at[0] - item.position[0], at[2] - item.position[2]) < 2)
        .map(({ id }) => `${item.id} e ${id}`),
    );
    expect(close).toEqual([]);
  });
});
