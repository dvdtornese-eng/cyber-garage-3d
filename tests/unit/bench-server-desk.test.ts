import { describe, expect, it } from 'vitest';
import {
  actionFor,
  answerTo,
  isRunning,
  isServed,
  sentBetween,
  targetOf,
} from '../../src/activities/server/commands';
import serverDesk, { type ServerDeskState } from '../../src/simulation/server-desk';

const start: ServerDeskState = {
  ...serverDesk.initial(),
  requests: [
    { id: 'r1', client: 'Computer', service: 'pages', nome: 'Computer: la pagina' },
    { id: 'r2', client: 'Telefono', service: 'pages', nome: 'Telefono: la pagina' },
    { id: 'r3', client: 'Orologio', service: 'time', nome: 'Orologio: che ora è?' },
  ],
};
const run = (state: ServerDeskState, ...picks: Parameters<typeof actionFor>[0][]) =>
  picks.reduce((now, pick) => serverDesk.apply(now, actionFor(pick)).state, state);
const power = { kind: 'power' } as const;
const pages = { kind: 'service', service: 'pages' } as const;
const ask = (request: string) => ({ kind: 'client', request }) as const;

describe('banco del server', () => {
  it('ogni cosa toccata diventa l’azione della simulazione', () => {
    expect(actionFor(power)).toEqual({ type: 'power' });
    expect(actionFor(pages)).toEqual({ type: 'service', id: 'pages' });
    expect(actionFor(ask('r3'))).toEqual({ type: 'ask', id: 'r3' });
  });

  it('la dimostrazione indica il comando che fa quella azione', () => {
    expect([power, pages, ask('r2')].map((pick) => targetOf(actionFor(pick)))).toEqual([
      'power',
      'service-pages',
      'ask-r2',
    ]);
  });

  it('dice se la richiesta torna, torna a vuoto o si perde', () => {
    expect(answerTo(start, 'r1')).toBe('silent');
    expect(answerTo(run(start, power), 'r3')).toBe('refused');
    expect(answerTo(run(start, power, pages), 'r1')).toBe('answer');
  });

  it('a server spento lucine e servizi risultano spenti, anche se lo stato li ricorda', () => {
    const on = run(start, power, pages, ask('r1'));
    expect([isServed(on, 'r1'), isRunning(on, 'pages')]).toEqual([true, true]);
    const off = run(on, power);
    expect(off.served).toEqual(['r1']);
    expect([isServed(off, 'r1'), isRunning(off, 'pages')]).toEqual([false, false]);
  });

  it('con «Completalo per me» partono le richieste servite o quella andata a vuoto', () => {
    const ready = run(start, power, pages);
    expect(sentBetween(ready, run(ready, ask('r1'), ask('r2')))).toEqual(['r1', 'r2']);
    const off = run(ready, power);
    expect(sentBetween(off, run(off, ask('r2')))).toEqual(['r2']);
  });
});
