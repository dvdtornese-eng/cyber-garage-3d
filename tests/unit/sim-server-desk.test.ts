import { describe, expect, it } from 'vitest';
import type { Json, SimAction } from '../../src/contracts';
import texts from '../../src/content/texts/it/sim-server-desk';
import serverDesk, { type ServerDeskState } from '../../src/simulation/server-desk';

const start = (): ServerDeskState => ({
  ...serverDesk.initial(),
  requests: [
    { id: 'r1', client: 'Computer', service: 'pages', nome: 'Computer: la pagina' },
    { id: 'r2', client: 'Telefono', service: 'pages', nome: 'Telefono: la pagina' },
    { id: 'r3', client: 'Orologio', service: 'time', nome: 'Orologio: che ora è?' },
  ],
});

const run = (actions: readonly SimAction[], state = start()) =>
  actions.reduce((current, action) => {
    const result = serverDesk.apply(current, action);
    expect(result.accepted).toBe(true);
    return result.state;
  }, state);

// Le dimostrazioni dei passi dell'attività, nell'ordine.
const steps: { goalId: string; params?: Json; demo: SimAction[] }[] = [
  { goalId: 'on', demo: [{ type: 'power' }] },
  { goalId: 'service', params: { id: 'pages' }, demo: [{ type: 'service', id: 'pages' }] },
  {
    goalId: 'served',
    params: { service: 'pages' },
    demo: [
      { type: 'ask', id: 'r1' },
      { type: 'ask', id: 'r2' },
    ],
  },
  {
    goalId: 'served',
    demo: [
      { type: 'service', id: 'time' },
      { type: 'ask', id: 'r3' },
    ],
  },
  { goalId: 'silent', demo: [{ type: 'power' }, { type: 'ask', id: 'r2' }] },
];

const on: SimAction[] = [{ type: 'power' }, { type: 'service', id: 'pages' }];

describe('server-desk', () => {
  it('parte spento, senza obiettivi raggiunti', () => {
    for (const state of [serverDesk.initial(), start()])
      for (const goal of serverDesk.goalIds) {
        expect(serverDesk.check(state, goal).reached).toBe(false);
        expect(serverDesk.check(state, goal, { id: 'pages', service: 'pages' }).reached).toBe(false);
      }
  });

  it('accetta ogni dimostrazione e raggiunge il suo traguardo, non prima', () => {
    let state = start();
    for (const { goalId, params, demo } of steps) {
      expect(serverDesk.check(state, goalId, params).reached).toBe(false);
      state = run(demo, state);
      expect(serverDesk.check(state, goalId, params)).toEqual({ reached: true, feedbackKeys: [] });
    }
  });

  it('a server spento non avvia servizi, e la richiesta resta senza risposta', () => {
    const state = start();
    const refused = serverDesk.apply(state, { type: 'service', id: 'pages' });
    expect(refused).toMatchObject({ accepted: false, feedbackKey: 'sim.server-desk.off' });
    expect(refused.state).toBe(state);
    expect(serverDesk.apply(state, { type: 'ask', id: 'r1' })).toMatchObject({
      accepted: true,
      feedbackKey: 'sim.server-desk.silent',
      state: { silent: true, served: [] },
    });
  });

  it('senza il servizio giusto non risponde', () => {
    const state = run(on);
    const result = serverDesk.apply(state, { type: 'ask', id: 'r3' });
    expect(result).toMatchObject({ accepted: false, feedbackKey: 'sim.server-desk.no-service' });
    expect(result.state).toBe(state);
    expect(serverDesk.check(state, 'service', { id: 'time' }).reached).toBe(false);
    expect(serverDesk.check(state, 'silent').reached).toBe(false);
  });

  it('rifiuta le azioni non valide senza cambiare lo stato', () => {
    const state = run(on);
    const invalid: SimAction[] = [
      { type: 'boh' },
      { type: 'service' },
      { type: 'service', id: 'posta' },
      { type: 'ask' },
      { type: 'ask', id: 'r9' },
    ];
    for (const action of invalid) {
      const result = serverDesk.apply(state, action);
      expect(result).toMatchObject({ accepted: false, feedbackKey: 'sim.server-desk.invalid' });
      expect(result.state).toBe(state);
    }
  });

  it('usa i parametri dei traguardi', () => {
    const state = run([...on, { type: 'ask', id: 'r1' }, { type: 'ask', id: 'r1' }]);
    expect(state.served).toEqual(['r1']);
    expect(serverDesk.check(state, 'served', { service: 'pages' }).reached).toBe(false);
    expect(serverDesk.check(state, 'served', { service: 'posta' }).reached).toBe(false);
    expect(serverDesk.check(state, 'service').reached).toBe(false);
    // Senza parametro servono tutte le richieste, non solo quelle delle pagine.
    const pages = run([{ type: 'ask', id: 'r2' }], state);
    expect(serverDesk.check(pages, 'served', { service: 'pages' }).reached).toBe(true);
    expect(serverDesk.check(pages, 'served').reached).toBe(false);
  });

  it('ha un testo per ogni spiegazione', () => {
    for (const goal of serverDesk.goalIds)
      for (const key of serverDesk.check(serverDesk.initial(), goal).feedbackKeys)
        expect(texts).toHaveProperty([key]);
  });

  it('non modifica lo stato ricevuto', () => {
    let state = start();
    for (const action of steps.flatMap((step) => step.demo)) {
      const before = structuredClone(state);
      const next = serverDesk.apply(state, action).state;
      expect(state).toEqual(before);
      state = next;
    }
  });
});
