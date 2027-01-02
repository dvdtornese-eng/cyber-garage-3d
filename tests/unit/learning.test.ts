import { describe, expect, it } from 'vitest';
import { perform, startSession } from '../../src/activities/logic/session';
import { standingBy } from '../../src/app/places';
// Le prove degli sblocchi usano le regole vere, anche con lo sblocco acceso.
import { lockedContent as content } from '../../src/content';
import { isReady } from '../../src/content/ready-rooms';
import { validateContent } from '../../src/content/validate';
import {
  activitiesAt,
  courseProgress,
  followedCourse,
  meets,
  meetsAll,
  newMinigame,
  newSave,
  nextStep,
  recordPlay,
  restarted,
  skillState,
  startState,
  type ActivityDefinition,
  type ActivityProgress,
  type HelpMode,
  type RoomDefinition,
  type SaveState,
} from '../../src/contracts';
import { opensHere } from '../../src/ui/journal/model';
import { example } from '../fixtures/example';

const course = example.courses.get('lamps-course')!;
const done = (mode: HelpMode = 'self', completed = true): ActivityProgress => ({
  activityVersion: 1,
  simulationVersion: 1,
  completed,
  times: completed ? 1 : 0,
  firstAt: null,
  lastAt: null,
  completedModules: [],
  completionMode: { 'power/switch': mode },
  current: null,
  checkpoint: null,
});
const saveWith = (change: (save: SaveState) => void): SaveState => {
  const save = newSave();
  change(save);
  return save;
};

describe('corsi', () => {
  it('il prossimo passo segue l’ordine e la prova finale arriva per ultima', () => {
    const save = newSave();
    expect(nextStep(course, save, example)).toEqual({ kind: 'explore', objectId: 'lamp' });
    save.exploredObjects.push('lamp');
    expect(nextStep(course, save, example)).toEqual({ kind: 'activity', activityId: 'light-the-lamp' });
    save.activities['light-the-lamp'] = done();
    expect(nextStep(course, save, example)).toEqual({ kind: 'activity', activityId: 'lamp-trial' });
    expect(courseProgress(course, save)).toEqual({ done: 2, total: 3, completed: false });
    save.activities['lamp-trial'] = done();
    expect(nextStep(course, save, example)).toBeNull();
    expect(courseProgress(course, save).completed).toBe(true);
    expect(meets({ kind: 'course-completed', courseId: course.id }, save, example)).toBe(true);
  });

  it('senza prova finale un corso non risulta mai finito', () => {
    const save = saveWith((s) => {
      for (const id of content.activities.keys()) s.activities[id] = done();
      s.exploredObjects.push('electronics-board');
    });
    for (const item of content.courses.values())
      if (!item.trialId) expect(courseProgress(item, save).completed, item.id).toBe(false);
  });

  it('chi ha un’attività a metà segue già il suo corso', () => {
    expect(followedCourse(newSave(), example)).toBeNull();
    const save = saveWith((s) => (s.activities['light-the-lamp'] = done('self', false)));
    expect(followedCourse(save, example)?.id).toBe(course.id);
  });

  it('una competenza è tua dopo due cose diverse risolte da soli', () => {
    const save = newSave();
    expect(skillState('lamps', save, example)).toBe('unknown');
    save.activities['lamp-is-off'] = done('assisted');
    expect(skillState('lamps', save, example)).toBe('tried');
    save.activities['lamp-is-off'] = done();
    expect(skillState('lamps', save, example)).toBe('tried');
    save.activities['lamp-trial'] = done();
    expect(skillState('lamps', save, example)).toBe('yours');
  });

  it('il banco propone solo ciò che serve adesso', () => {
    const save = newSave();
    expect(activitiesAt('table', save, example)).toEqual([]);
    save.exploredObjects.push('lamp');
    save.activities['light-the-lamp'] = done();
    expect(activitiesAt('table', save, example).map(({ id }) => id)).toEqual(['lamp-trial']);
  });
});

describe('condizioni nuove', () => {
  const on = { kind: 'flag', flag: 'on' } as const;
  it('ne basta una', () => {
    const save = saveWith((s) => (s.world.flags.on = true));
    expect(meets({ kind: 'any', conditions: [{ kind: 'flag', flag: 'x' }, on] }, save, example)).toBe(true);
    expect(meets({ kind: 'any', conditions: [on] }, newSave(), example)).toBe(false);
  });

  it('conta casi, favori, scoperte e minigiochi', () => {
    const save = saveWith((s) => {
      s.activities['lamp-is-off'] = done();
      s.activities['light-the-lamp'] = done();
      s.discoveries['under-the-table'] = 1;
      s.minigames.blink = { reached: 1, best: [3], plays: 2 };
      s.minigames.sway = { reached: 0, best: [], plays: 4 };
    });
    for (const of of ['case', 'favour', 'discovery', 'minigame'] as const) {
      expect(meets({ kind: 'count', of, atLeast: 1 }, save, example), of).toBe(true);
      expect(meets({ kind: 'count', of, atLeast: 2 }, save, example), of).toBe(false);
      expect(meets({ kind: 'count', of, atLeast: 1 }, newSave(), example), of).toBe(false);
    }
  });
});

describe('minigiochi', () => {
  const high = { better: 'high' } as const;
  it('vincere apre il livello dopo, perdere non toglie niente', () => {
    const won = recordPlay(newMinigame(), high, 0, { won: true, score: 5 });
    expect(won).toEqual({ record: true, progress: { reached: 1, best: [5], plays: 1 } });
    const lost = recordPlay(won.progress, high, 1, { won: false, score: 9 });
    expect(lost).toEqual({ record: false, progress: { reached: 1, best: [5, null], plays: 2 } });
    expect(recordPlay(lost.progress, high, 0, { won: true, score: 4 }).record).toBe(false);
    expect(recordPlay(lost.progress, { better: 'low' }, 0, { won: true, score: 4 }).progress.best[0]).toBe(4);
  });
});

describe('situazioni di partenza', () => {
  const electronics = content.simulations.get('electronics')!;
  const dim: ActivityDefinition = {
    id: 'led-fioca',
    version: 1,
    kind: 'case',
    titleKey: 'led.title',
    summaryKey: 'led.summary',
    level: 'intro',
    simulationId: 'electronics',
    setup: {
      breadboard: true,
      led: { anode: 'c5', cathode: 'c6' },
      resistor: { a: 'b2', b: 'b5', ohms: 10000 },
      redWire: ['pin-uscita', 'a2'],
      blackWire: ['a6', 'pin-massa'],
      powered: true,
    },
    modules: [
      {
        id: 'caso',
        titleKey: 'led.title',
        objectiveKey: 'led.summary',
        steps: [
          {
            id: 'ripara',
            instructionKey: 'led.summary',
            hintKeys: [],
            goalId: 'circuit',
            goalParams: { status: 'ok', powered: true },
            actionTypes: ['remove', 'place-resistor', 'connect-wire', 'set-power'],
            demo: [{ kind: 'action', action: { type: 'place-resistor', a: 'b2', b: 'b5', ohms: 330 } }],
            successKey: 'led.summary',
          },
        ],
      },
    ],
  };
  const withCase = (item: ActivityDefinition) =>
    validateContent({ ...content, activities: new Map([...content.activities, [item.id, item]]) });

  it('un caso è solo dati, e si controlla da solo', () => {
    expect(withCase(dim)).toEqual([]);
    const solved = { ...dim.setup, resistor: { a: 'b2', b: 'b5', ohms: 330 } };
    expect(withCase({ ...dim, setup: solved }).join()).toMatch(/già risolta/);
    expect(withCase({ ...dim, setup: { luce: 1 } }).join()).toMatch(/non conosce «luce»/);
  });

  it('vale ogni circuito giusto, non solo quello della dimostrazione', () => {
    const start = startSession(dim, electronics);
    expect(start.state).toEqual(startState(electronics, dim));
    const moved = perform(dim, electronics, start, {
      type: 'connect-wire',
      wire: 'red',
      from: 'pin-uscita',
      to: 'a9',
    });
    expect(moved.activityCompleted).toBeUndefined();
    const fixed = perform(dim, electronics, moved.session, {
      type: 'place-resistor',
      a: 'd9',
      b: 'd5',
      ohms: 330,
    });
    expect(fixed.activityCompleted).toBe(true);
  });

  it('«Rifai» riparte dall’inizio, resta completata e si conclude di nuovo', () => {
    const repair = { type: 'place-resistor', a: 'b2', b: 'b5', ohms: 330 };
    const { progress } = perform(dim, electronics, startSession(dim, electronics), repair).session;
    const again = startSession(dim, electronics, restarted(dim, electronics, progress));
    expect(again.progress).toMatchObject({
      completed: true,
      current: { moduleId: 'caso', stepId: 'ripara' },
    });
    expect(perform(dim, electronics, again, repair).activityCompleted).toBe(true);
  });
});

describe('«Portami lì»', () => {
  const activities = [...content.activities.keys()];
  const here = (activityId: string) => opensHere({ kind: 'activity', activityId }, content);
  const stations = new Set(
    Object.values(
      import.meta.glob<RoomDefinition>('../../src/content/rooms/*.ts', { eager: true, import: 'default' }),
    )
      .filter((room) => !isReady(room))
      .flatMap((room) => room.interactables.map((item) => item.id)),
  );

  it('si apre dal Libretto solo ciò che aspetta la sua stanza', () => {
    for (const id of activities.filter(here))
      expect(stations, id).toContain(content.activities.get(id)!.stationId);
    const [first] = content.activities.values();
    const waiting = {
      ...content,
      activities: new Map([['x', { ...first!, id: 'x', stationId: 'altrove' }]]),
    };
    expect(opensHere({ kind: 'activity', activityId: 'x' }, waiting)).toBe(true);
    expect(here('led-circuit')).toBe(false);
  });

  it.each(activities.filter((id) => !here(id)))('a stanze aperte si arriva davanti a %s', (activityId) => {
    const place = standingBy({ kind: 'activity', activityId }, content, () => true);
    expect(place, 'dentro una stanza aperta').not.toBeNull();
    // Le stanze del piano sotto stanno nell'area garage-sotto, sempre raggiunta dal Garage.
    expect(place?.area.id).toMatch(/^garage/);
  });

  it('non si entra in una stanza ancora chiusa', () => {
    const arrive = (save: SaveState) =>
      standingBy({ kind: 'activity', activityId: 'robot-arm' }, content, (c) => meetsAll(c, save, content));
    expect(arrive(newSave())).toBeNull();
    expect(arrive(saveWith((s) => (s.activities['led-circuit'] = done())))).not.toBeNull();
  });
});
