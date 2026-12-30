import { describe, expect, test } from 'vitest';
import { content } from '../../src/content';
import simulation, { simulateState, type ElectronicsState } from '../../src/simulation/electronics';
import { nodeOf, simulate, type Circuit } from '../../src/simulation/electronics/circuit';

const good: Circuit = {
  led: { anode: 'c5', cathode: 'c6' },
  resistor: { a: 'b2', b: 'b5', ohms: 330 },
  wires: [
    ['pin-uscita', 'a2'],
    ['a6', 'pin-massa'],
  ],
  powered: true,
};
const status = (change: Partial<Circuit>) => simulate({ ...good, ...change }).status;

test('mezza riga è un punto solo, le due metà sono separate', () => {
  expect(nodeOf('a5')).toBe(nodeOf('e5'));
  expect(nodeOf('e5')).not.toBe(nodeOf('f5'));
});

describe('circuito', () => {
  test('corretto: acceso; spento: nessuna corrente', () => {
    expect(simulate(good)).toMatchObject({ status: 'ok', brightness: 'on' });
    expect(simulate({ ...good, powered: false })).toEqual({ status: 'ok', milliamps: 0, brightness: 'off' });
  });

  test.each<[string, Partial<Circuit>, string]>([
    ['polarità invertita', { led: { anode: 'c6', cathode: 'c5' } }, 'reversed'],
    ['manca un filo', { wires: [['pin-uscita', 'a2']] }, 'open'],
    ['manca la resistenza', { resistor: null }, 'open'],
    ['resistenza troppo piccola', { resistor: { a: 'b2', b: 'b5', ohms: 10 } }, 'overcurrent'],
    ['resistenza troppo grande', { resistor: { a: 'b2', b: 'b5', ohms: 10000 } }, 'dim'],
    ['LED scavalcato', { led: { anode: 'c5', cathode: 'd5' } }, 'led-shorted'],
    ['cortocircuito', { wires: [['pin-uscita', 'pin-massa']] }, 'short'],
    [
      'senza resistenza in serie',
      {
        wires: [
          ['pin-uscita', 'a5'],
          ['a6', 'pin-massa'],
        ],
      },
      'overcurrent',
    ],
  ])('%s', (_name, change, expected) => {
    expect(status(change)).toBe(expected);
  });
});

describe('suggerimenti', () => {
  const activity = content.activities.get('led-circuit')!;
  const solved = activity.modules
    .flatMap((m) => m.steps)
    .flatMap((s) => s.demo)
    .reduce(
      (state, beat) => (beat.kind === 'action' ? simulation.apply(state, beat.action).state : state),
      simulation.initial(),
    );
  const hint = (change: Partial<ElectronicsState>, goal: string) =>
    simulation.check({ ...solved, ...change }, goal).feedbackKeys[0];

  test('la soluzione accende il LED e raggiunge ogni obiettivo del circuito', () => {
    expect(simulateState(solved).brightness).toBe('on');
    expect(simulation.check(solved, 'lit').reached).toBe(true);
  });

  test.each<[Partial<ElectronicsState>, string, string]>([
    [{ led: null }, 'led-placed', 'need-led'],
    [{ led: { anode: 'c6', cathode: 'c5' } }, 'led-placed', 'led-reversed'],
    [{ led: { anode: 'c8', cathode: 'c9' } }, 'led-placed', 'other-rows'],
    [{ resistor: { a: 'b2', b: 'b5', ohms: 10 } }, 'resistor-placed', 'resistor-small'],
    [{ resistor: { a: 'b2', b: 'b5', ohms: 10000 } }, 'resistor-placed', 'resistor-big'],
    [{ blackWire: null }, 'black-wired', 'need-black'],
    [{ powered: false }, 'lit', 'switch-on'],
  ])('%o per %s', (change, goal, key) => {
    expect(hint(change, goal)).toBe(`electronics.hint.${key}`);
    expect(content.texts.has(`electronics.hint.${key}`)).toBe(true);
  });

  test('cortocircuito', () => {
    expect(hint({ blackWire: ['a2', 'pin-massa'] }, 'black-wired')).toBe('electronics.circuit.short');
  });
});
