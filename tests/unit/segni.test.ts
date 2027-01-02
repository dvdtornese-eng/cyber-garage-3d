import { describe, expect, it } from 'vitest';
import { content } from '../../src/content';
import { newSave, type InteractableDefinition, type Catalogue } from '../../src/contracts';
import {
  FAR_REACH,
  SECRET_REACH,
  askingNpc,
  goalOf,
  kindOf,
  heightOf,
  planSigns,
  shows,
  sizeAt,
  stackOffsets,
  stateOf,
  tipBeside,
  verbOf,
} from '../../src/segni/logic';
import { TWITCH, createTouch, hitSign } from '../../src/segni/touch';

const empty: Catalogue = { activities: new Map(), courses: new Map(), favours: new Map() };

const station = (over: Partial<InteractableDefinition>): InteractableDefinition => ({
  id: 'x',
  labelKey: 'station.x',
  position: [0, 0, 0],
  radius: 2,
  availability: 'ready',
  actions: [{ labelKey: 'a', kind: 'discover', discoveryId: 'd' }],
  ...over,
});

describe('forma del segno', () => {
  it('il gioco batte l’attività, l’attività la scoperta, la scoperta la porta', () => {
    expect(
      kindOf([
        { labelKey: 'a', kind: 'discover', discoveryId: 'd' },
        { labelKey: 'b', kind: 'play', minigameId: 'm' },
      ]),
    ).toBe('play');
    expect(
      kindOf([
        { labelKey: 'a', kind: 'discover', discoveryId: 'd' },
        { labelKey: 'b', kind: 'explore', objectId: 'o' },
      ]),
    ).toBe('activity');
    expect(kindOf([{ labelKey: 'a', kind: 'discover', discoveryId: 'd' }])).toBe('discover');
    expect(kindOf([{ labelKey: 'a', kind: 'travel', areaId: 'garage', spawnId: 'default' }])).toBe('go');
    expect(kindOf([{ labelKey: 'a', kind: 'talk', npcId: 'lina' }])).toBe('talk');
    expect(kindOf([])).toBe('activity');
  });
});

describe('stato del segno', () => {
  it('aperto finché l’azione resta da fare, fatto quando è fatta', () => {
    const item = station({});
    const save = newSave();
    expect(stateOf(item, save, empty)).toBe('open');
    save.discoveries = { d: 1 };
    expect(stateOf(item, save, empty)).toBe('done');
  });

  it('in uso finché un’attività della postazione è lasciata a metà', () => {
    const item = station({ actions: [{ labelKey: 'a', kind: 'activity', activityId: 'att' }] });
    const save = newSave();
    const progress = {
      activityVersion: 1,
      simulationVersion: 1,
      completed: false,
      times: 0,
      firstAt: null,
      lastAt: null,
      completedModules: [],
      completionMode: {},
      current: { moduleId: 'm', stepId: 's' },
      checkpoint: null,
    };
    save.activities = { att: progress };
    expect(stateOf(item, save, empty)).toBe('busy');
    save.activities = { att: { ...progress, completed: true, current: null } };
    expect(stateOf(item, save, empty)).toBe('done');
  });

  it('chiuso quando le condizioni non valgono, sospeso quando non è ancora aperto', () => {
    const save = newSave();
    const locked = station({ requires: [{ kind: 'discovered', discoveryId: 'z' }] });
    expect(stateOf(locked, save, empty)).toBe('locked');
    expect(stateOf(station({ availability: 'soon' }), save, empty)).toBe('soon');
  });

  it('una postazione che solo porta altrove non si segna come fatta', () => {
    const door = station({
      actions: [{ labelKey: 'a', kind: 'travel', areaId: 'garage', spawnId: 'default' }],
    });
    expect(stateOf(door, newSave(), empty)).toBe('open');
  });
});

describe('parola dell’azione', () => {
  it('dice che cosa succede, o perché non succede ancora', () => {
    expect(verbOf('play', 'open')).toBe('sign.verb.play');
    expect(verbOf('play', 'done')).toBe('sign.verb.replay');
    expect(verbOf('activity', 'busy')).toBe('sign.verb.resume');
    expect(verbOf('talk', 'idle')).toBe('sign.verb.talk');
    expect(verbOf('go', 'open')).toBe('sign.verb.go');
    expect(verbOf('discover', 'locked')).toBe('sign.verb.locked');
  });

  it('ogni parola ha il suo testo, e nessuna dice «interagisci» o «missione»', () => {
    const kinds = ['activity', 'play', 'discover', 'talk', 'go'] as const;
    const states = ['open', 'busy', 'done', 'soon', 'locked', 'idle'] as const;
    for (const kind of kinds)
      for (const state of states) {
        const text = content.texts.get(verbOf(kind, state));
        expect(text).toBeTruthy();
        expect(text).not.toMatch(/interag|mission/i);
      }
  });
});

describe('segno accanto all’etichetta', () => {
  const box = { left: 100, top: 200, right: 300, bottom: 260 };
  const tip = { x: 0, y: 0 };

  it('sta appena sopra l’etichetta, al centro', () => {
    tipBeside(box, 40, 50, tip);
    expect(tip).toEqual({ x: 200, y: 196 });
  });

  it('se sopra non c’è posto va a sinistra', () => {
    tipBeside({ ...box, top: 20, bottom: 80 }, 40, 50, tip);
    expect(tip).toEqual({ x: 74, y: 80 });
  });
});

describe('persone', () => {
  it('chi ha un favore da chiedere si distingue da chi si può solo salutare', () => {
    const favour = [...content.favours.values()][0]!;
    const save = newSave();
    expect(askingNpc(favour.npcId, save, content)).toBe(true);
    expect(askingNpc('nessuno', save, content)).toBe(false);
    save.favours = [favour.id];
    expect(askingNpc(favour.npcId, save, content)).toBe(false);
  });
});

describe('quando il segno si vede', () => {
  const base = { state: 'open' as const, secret: false, on: true, seen: true };

  it('da lontano i segni normali, da vicino quelli nascosti', () => {
    expect(shows({ ...base, distance: FAR_REACH - 1 })).toBe(true);
    expect(shows({ ...base, distance: FAR_REACH + 1 })).toBe(false);
    expect(shows({ ...base, secret: true, distance: SECRET_REACH - 1 })).toBe(true);
    expect(shows({ ...base, secret: true, distance: SECRET_REACH + 1 })).toBe(false);
    expect(SECRET_REACH).toBeLessThan(FAR_REACH);
  });

  it('un gioco nascosto chiuso compare spento da più vicino; con l’impostazione spenta o dietro un muro nessun segno compare', () => {
    expect(shows({ ...base, secret: true, state: 'locked', distance: 1 })).toBe(true);
    expect(shows({ ...base, on: false, distance: 1 })).toBe(false);
    expect(shows({ ...base, seen: false, distance: 1 })).toBe(false);
  });

  it('cresce con la distanza, ma resta entro limiti', () => {
    expect(sizeAt(0)).toBe(0.12);
    expect(sizeAt(10)).toBeCloseTo(0.4);
    expect(sizeAt(1000)).toBe(0.6);
  });
});

describe('segni sullo stesso punto', () => {
  it('un segno sta sopra la sua cosa, non sulla lampada appesa o sul palo che le sta sopra', () => {
    const area = {
      interactables: [station({ id: 'palo', position: [2, 0, 3], labelHeight: 1.1 })],
      npcIds: [],
    };
    // Senza superficie nota la quota è quella della scritta; con la superficie trovata, quella sale solo se è vicina.
    expect(planSigns(area, () => false)[0]!.height).toBeCloseTo(1.28);
    expect(heightOf(1.1, 1.4, 0)).toBeCloseTo(1.58);
    expect(heightOf(1.1, 3.4, 0)).toBeCloseTo(1.28);
  });

  it('il secondo sale di un passo, gli altri restano dove sono', () => {
    expect(
      stackOffsets([
        [1, 1],
        [1, 1],
        [5, 5],
      ]),
    ).toEqual([0, 0.42, 0]);
  });
});

describe('ogni cosa interattiva ha il suo segno', () => {
  it('ogni postazione del campus e del Garage, e ogni persona con una conversazione', () => {
    for (const area of content.areas.values()) {
      const planned = planSigns(area, (id) => Boolean(content.npcs.get(id)?.dialogueId));
      const stations = planned.filter((sign) => sign.station).map((sign) => sign.station!.id);
      expect(stations.sort()).toEqual(area.interactables.map((item) => item.id).sort());
      const people = planned.filter((sign) => sign.npcId).map((sign) => sign.npcId);
      const expected = area.npcIds.filter((id) => content.npcs.get(id)?.dialogueId);
      expect(people).toEqual(expected);
    }
  });

  it('i giochi nascosti compaiono solo da vicino, le postazioni normali da lontano', () => {
    const campus = planSigns(content.areas.get('campus')!, () => false);
    const radio = campus.find((sign) => sign.key === 'i:tullio-radio')!;
    expect(radio.secret).toBe(true);
    expect(radio.kind).toBe('play');
    const door = campus.find((sign) => sign.key === 'i:garage-door')!;
    expect(door.secret).toBe(false);
    expect(door.kind).toBe('go');
  });
});

describe('obiettivo dell’accoglienza', () => {
  it('la prima volta in piazza si va al Garage, dentro ci si avvicina a un segno', () => {
    expect(goalOf('campus', newSave(), content)).toEqual({ key: 'welcome.goal.enter' });
    expect(goalOf('garage', newSave(), content)).toEqual({ key: 'welcome.goal.sign' });
  });

  it('con un corso scelto è il suo prossimo passo, col titolo che esiste', () => {
    const save = newSave();
    save.course = 'il-braccio-obbedisce';
    const goal = goalOf('garage', save, content);
    expect(goal.key).toBe('welcome.goal.step');
    expect(content.texts.get(goal.title!)).toBeTruthy();
  });

  it('i testi della scheda ci sono e non parlano di missioni', () => {
    const keys = [...content.texts.keys()].filter((key) => key.startsWith('welcome.'));
    expect(keys.length).toBeGreaterThan(8);
    for (const key of keys) expect(content.texts.get(key)).not.toMatch(/mission|interag/i);
  });
});

describe('il segno risponde al mouse e al dito', () => {
  const box = (key: string, left: number) => ({
    key,
    left,
    top: 0,
    right: left + 50,
    bottom: 100,
    at: [1, 2, 3] as const,
  });

  it('si prende quello col centro più vicino; fuori da tutti, nessuno', () => {
    const boxes = [box('i:a', 0), box('i:b', 30)];
    expect(hitSign(45, 50, boxes)!.key).toBe('i:b');
    expect(hitSign(5, 50, boxes)!.key).toBe('i:a');
    expect(hitSign(200, 50, boxes)).toBeNull();
  });

  it('premendo annuncia feedback:touch e dice con che cosa e su chi', () => {
    const sent: unknown[] = [];
    const touch = createTouch((type, feedback) => sent.push([type, feedback]));
    expect(touch.press('mouse', box('i:a', 0))).toEqual({
      kind: 'mouse',
      target: { interactableId: 'a', npcId: null },
    });
    expect(touch.press('touch', box('n:lina', 0))).toEqual({
      kind: 'touch',
      target: { interactableId: null, npcId: 'lina' },
    });
    expect(touch.press('mouse', null)).toBeNull();
    expect(sent).toEqual([
      ['feedback:touch', { at: [1, 2, 3], strength: 0.2 }],
      ['feedback:touch', { at: [1, 2, 3], strength: 0.2 }],
    ]);
  });

  it('risponde già al primo fotogramma, entro un decimo di secondo, e torna com’era', () => {
    const touch = createTouch(() => {});
    touch.poke('i:a');
    expect(touch.scale('i:a', false)).toBeGreaterThan(1.15);
    expect(touch.scale('i:b', false)).toBe(1);
    touch.step(0.05);
    expect(touch.scale('i:a', false)).toBeGreaterThan(1.1);
    for (let t = 0.05; t < TWITCH; t += 1 / 60) touch.step(1 / 60);
    expect(TWITCH).toBeLessThan(0.3);
    expect(touch.scale('i:a', false)).toBe(1);
  });

  it('con il movimento ridotto non si muove: cambia solo colore', () => {
    const touch = createTouch(() => {});
    touch.poke('i:a');
    expect(touch.scale('i:a', true)).toBe(1);
    expect(touch.tinted('i:a', true)).toBe(true);
    expect(touch.tinted('i:a', false)).toBe(false);
    touch.step(TWITCH);
    expect(touch.tinted('i:a', true)).toBe(false);
  });
});
