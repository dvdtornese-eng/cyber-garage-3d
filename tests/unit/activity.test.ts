import { describe, expect, test } from 'vitest';
import { content } from '../../src/content';
import { demoView } from '../../src/activities/logic/demo';
import { pickTerminal, toolFor, type Picking } from '../../src/activities/logic/pick';
import {
  currentPosition,
  fits,
  moduleEntry,
  nextTouch,
  openModule,
  perform,
  positions,
  restart,
  solve,
  startSession,
  stateBefore,
  type Session,
} from '../../src/activities/logic/session';
import { demoActions, type SimAction } from '../../src/contracts';
import { simulateState, type ElectronicsState } from '../../src/simulation/electronics';

const activity = content.activities.get('led-circuit')!;
const simulation = content.simulations.get('electronics')!;
const all = positions(activity);

const step = (s: Session) => currentPosition(activity, s)!.step;
const bySelf = (s: Session) =>
  demoActions(step(s).demo).reduce((now, action) => perform(activity, simulation, now, action).session, s);
const helped = (mode: 'demo' | 'assisted') => (s: Session) =>
  solve(activity, simulation, s, step(s).id, mode).session;
const playAll = (play: (s: Session) => Session) =>
  all.reduce((s) => play(s), startSession(activity, simulation));
const advanceTo = (stepId: string) => {
  let s = startSession(activity, simulation);
  while (step(s).id !== stepId) s = helped('assisted')(s);
  return s;
};
const lit = (s: Session) => simulateState(s.state as ElectronicsState).brightness;

describe('attività a cui sono stati aggiunti passi', () => {
  test.each(['robot-arm', 'drone-build', 'print-3d', 'network-safety'])(
    '%s: chi l’aveva finita la ritrova finita, con tutti i moduli aperti',
    (id) => {
      const now = content.activities.get(id)!;
      const sim = content.simulations.get(now.simulationId)!;
      // Il salvataggio di prima: un passo per modulo, versione 1.
      const saved = {
        ...startSession(now, sim).progress,
        activityVersion: 1,
        completed: true,
        times: 1,
        completedModules: now.modules.map((module) => module.id),
        completionMode: Object.fromEntries(
          now.modules.map((m) => [`${m.id}/${m.steps[0]!.id}`, 'self' as const]),
        ),
        current: null,
      };
      const { progress } = startSession(now, sim, saved);
      expect(progress).toMatchObject({ completed: true, times: 1, current: null });
      expect(progress.completedModules).toEqual(saved.completedModules);
      for (const module of now.modules)
        expect(moduleEntry(now, progress, module.id), module.id).not.toBeNull();
    },
  );
});

describe('le tre modalità', () => {
  test.each([
    ['self', bySelf],
    ['demo', helped('demo')],
    ['assisted', helped('assisted')],
  ] as const)('%s arriva in fondo con il LED acceso', (mode, play) => {
    const s = playAll(play);
    expect(s.progress.current).toBeNull();
    expect(s.progress.completed).toBe(true);
    expect(s.progress.completedModules).toEqual(activity.modules.map((m) => m.id));
    expect(Object.values(s.progress.completionMode)).toEqual(all.map(() => mode));
    expect(lit(s)).toBe('on');
  });

  test('l’aiuto riparte dallo stato di inizio passo anche dopo un pasticcio', () => {
    let s = advanceTo('filo-nero');
    s = perform(activity, simulation, s, {
      type: 'connect-wire',
      wire: 'black',
      from: 'pin-uscita',
      to: 'pin-massa',
    }).session;
    s = helped('assisted')(s);
    expect(s.state).toEqual(stateBefore(activity, simulation, 8));
  });

  test('ripetere la stessa conclusione non salta passi', () => {
    const once = helped('demo')(startSession(activity, simulation));
    expect(solve(activity, simulation, once, 'processore', 'demo').session).toBe(once);
  });

  test('un tocco sbagliato non completa i passi successivi', () => {
    let s = startSession(activity, simulation);
    for (const part of ['power', 'pins', 'processor']) {
      s = perform(activity, simulation, s, { type: 'select-part', part }).session;
    }
    expect(step(s).id).toBe('piedini');
    s = perform(activity, simulation, s, { type: 'select-part', part: 'memory' }).session;
    expect(step(s).id).toBe('piedini');
  });

  test('un’azione non offerta dal passo non cambia il banco', () => {
    const s = advanceTo('led');
    const outcome = perform(activity, simulation, s, { type: 'set-power', on: true });
    expect(outcome.session).toBe(s);
    expect(outcome.feedbackKey).toBe('activity.not-yet');
  });

  test('a attività finita si sperimenta liberamente', () => {
    const s = playAll(helped('assisted'));
    const off: SimAction = { type: 'set-power', on: false };
    expect(lit(perform(activity, simulation, s, off).session)).toBe('off');
  });
});

describe('moduli, uscita e ripresa', () => {
  test('non si salta avanti; il modulo aperto non si azzera', () => {
    const s = advanceTo('resistenza');
    expect(openModule(activity, simulation, s, 'collegare')).toBe(s);
    expect(openModule(activity, simulation, s, 'posizionare')).toBe(s);
  });

  test('tornare indietro e poi avanti riporta al punto raggiunto, senza perdere nulla', () => {
    const before = advanceTo('resistenza');
    const back = openModule(activity, simulation, before, 'conoscere');
    expect(step(back).id).toBe('processore');
    const again = openModule(activity, simulation, back, 'posizionare');
    expect(step(again).id).toBe('resistenza');
    expect(again.state).toEqual(before.state);
    expect(again.progress.completionMode).toEqual(before.progress.completionMode);
  });

  test('riprende dall’inizio del passo salvato', () => {
    const s = advanceTo('filo-rosso');
    const messy = perform(activity, simulation, s, {
      type: 'connect-wire',
      wire: 'red',
      from: 'a9',
      to: 'a10',
    }).session;
    const saved = JSON.parse(JSON.stringify(messy.progress));
    expect(startSession(activity, simulation, saved)).toEqual(s);
  });

  test('versione cambiata: si riparte dal modulo corrente', () => {
    const s = advanceTo('resistenza');
    const resumed = startSession(activity, simulation, { ...s.progress, simulationVersion: 0 });
    expect(step(resumed).id).toBe('breadboard');
    expect(resumed.progress.completedModules).toEqual(['conoscere']);
  });
});

describe('salvataggi rovinati', () => {
  test.each([...content.activities.values()])('gli stati di $id si riconoscono, quelli rotti no', (item) => {
    const sim = content.simulations.get(item.simulationId)!;
    for (let i = 0; i <= positions(item).length; i++)
      expect(fits(sim.initial(), stateBefore(item, sim, i))).toBe(true);
    for (const broken of [{}, 7, [], 'x']) expect(fits(sim.initial(), broken)).toBe(false);
  });

  test('con uno stato rotto si riparte dall’inizio del modulo, senza perdere i passi fatti', () => {
    const { progress } = advanceTo(all[2]!.step.id);
    const again = startSession(activity, simulation, { ...progress, checkpoint: {} });
    expect(again.progress.completionMode).toEqual(progress.completionMode);
    expect(fits(simulation.initial(), again.state)).toBe(true);
    expect(currentPosition(activity, again)).not.toBeNull();
  });
});

describe('dimostrazione e tocchi', () => {
  test('l’anteprima mostra il gesto solo quando avviene', () => {
    const s = advanceTo('led');
    const demo = step(s).demo;
    const first = demoView(simulation, s.progress.checkpoint, demo, 0);
    expect((first.state as ElectronicsState).led).toBeNull();
    expect(first.highlights).toEqual(['c5', 'c6']);
    const last = demoView(simulation, s.progress.checkpoint, demo, demo.length - 1);
    expect((last.state as ElectronicsState).led).not.toBeNull();
    expect(s.state).toBe(s.progress.checkpoint);
  });

  test('due punti fanno un pezzo; lo stesso punto due volte annulla', () => {
    const start: Picking = { tool: 'led', ohms: 330, first: null };
    const one = pickTerminal(start, 'c5');
    expect(pickTerminal(one.picking, 'c6').action).toEqual({ type: 'place-led', anode: 'c5', cathode: 'c6' });
    expect(pickTerminal(one.picking, 'c5')).toEqual({ picking: start, action: null });
  });

  test('lo strumento segue il passo', () => {
    expect(all.map((p) => toolFor(p.step))).toEqual([
      null,
      null,
      null,
      null,
      'led',
      'resistor',
      'red',
      'black',
      null,
    ]);
  });
});

test('la cosa da toccare si indica finché non la si tocca, anche dopo un tocco sbagliato', () => {
  const start = startSession(activity, simulation);
  const pointed = (s: Session) => nextTouch(simulation, s.state, step(s));
  expect(pointed(start)).toEqual({ type: 'select-part', part: 'processor' });
  const wrong = perform(activity, simulation, start, { type: 'select-part', part: 'power' }).session;
  expect(pointed(wrong)).toEqual({ type: 'select-part', part: 'processor' });
  expect(pointed(advanceTo('led'))).toMatchObject({ type: 'place-led', anode: 'c5', cathode: 'c6' });
});

test('dove c’è da scegliere non si indica la risposta, e ciò che è fatto non si indica più', () => {
  const pointedTypes = (id: string) => {
    const other = content.activities.get(id)!;
    const rules = content.simulations.get(other.simulationId)!;
    return positions(other).map((at) => {
      const before = stateBefore(other, rules, at.index);
      const after = stateBefore(other, rules, at.index + 1);
      expect(nextTouch(rules, after, at.step)?.type).not.toBe('router');
      return nextTouch(rules, before, at.step)?.type ?? null;
    });
  };
  expect(pointedTypes('network-safety')).toEqual(['hop', 'inspect', 'seal', null, null, null, null, null]);
  expect(pointedTypes('robot-arm')).toEqual(['clear', 'speed', null, null, null, null]);
});

test('«Ricomincia da capo» torna al primo passo senza togliere ciò che è fatto', () => {
  const done = playAll(bySelf);
  const again = restart(activity, simulation, done);
  expect(step(again).id).toBe('processore');
  expect(again.state).toEqual(startSession(activity, simulation).state);
  expect(again.progress.completionMode).toEqual(done.progress.completionMode);
  expect(again.progress.completed).toBe(true);
  const end = all.reduce((s) => bySelf(s), again);
  expect(end.progress.current).toBeNull();
});
