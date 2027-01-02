import {
  AnimationClip,
  BoxGeometry,
  Group,
  Mesh,
  PerspectiveCamera,
  Scene,
  VectorKeyframeTrack,
} from 'three';
import { describe, expect, it } from 'vitest';
import {
  CHARACTER_ANIMATIONS,
  meetsAll,
  newSave,
  roomAt,
  type GameContext,
  type GameEvents,
  type ModelScope,
  type Vec3,
} from '../../src/contracts';
// Le prove degli sblocchi usano le regole vere, anche con lo sblocco acceso.
import { lockedContent as content } from '../../src/content';
import campus from '../../src/content/areas/campus';
import system from '../../src/npc';
import { MEET_DISTANCE } from '../../src/npc/logic/social';
import { SEATS } from '../../src/content/rooms/garage-break';

const models: ModelScope = {
  load: async () => {
    const root = new Group();
    root.add(new Mesh(new BoxGeometry(0.5, 1.7, 0.4).translate(0, 0.85, 0)));
    const animations = CHARACTER_ANIMATIONS.map((name) => new AnimationClip(name, 1, []));
    return { root, animations, placeholder: true };
  },
  dispose() {},
};

function fakeGame(maxNpcs = 8) {
  const listeners = new Map<string, ((event: never) => void)[]>();
  const emitted: [string, unknown][] = [];
  const save = newSave();
  let anchor: (id: string) => Vec3 | null = () => null;
  const game = {
    content,
    quality: { maxNpcs },
    mode: 'world',
    events: {
      on(type: string, listener: (event: never) => void) {
        listeners.set(type, [...(listeners.get(type) ?? []), listener]);
        return () => {};
      },
      emit(type: string, event: unknown) {
        emitted.push([type, event]);
        for (const listener of listeners.get(type) ?? []) listener(event as never);
      },
    },
    save: { state: save, update: (change: (draft: typeof save) => void) => change(save) },
    meets: (conditions: Parameters<typeof meetsAll>[0]) => meetsAll(conditions, save, content),
    provideAnchor(_kind: string, locate: typeof anchor) {
      anchor = locate;
      return () => {};
    },
    player: [0, 0, 25] as Vec3,
    text: (key: string) => key,
    locate(): Vec3 | null {
      return this.player;
    },
  };
  const npcSystem = system(game as unknown as GameContext);
  const scene = new Scene();
  const enter = () =>
    npcSystem.areaEntered!(
      { scene },
      { ...campus, npcIds: ['pixel', 'nives', 'tullio', 'miro', 'amal'] },
      campus.spawns.default,
      models,
    );
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += 0.05) npcSystem.update!(0.05);
  };
  const barks = () =>
    emitted.filter(([type]) => type === 'npc:bark').map(([, e]) => e as GameEvents['npc:bark']);
  const enterGarage = (scope = models) => {
    const garage = content.areas.get('garage')!;
    return npcSystem.areaEntered!({ scene }, garage, garage.spawns.default, scope);
  };
  return {
    game,
    save,
    scene,
    npcSystem,
    enter,
    enterGarage,
    run,
    barks,
    emitted,
    // Una copia: l'elenco che il personaggio dà è sempre lo stesso.
    at: (id: string): Vec3 | null => {
      const found = anchor(id);
      return found && [...found];
    },
  };
}

describe('il sistema dei personaggi', () => {
  it('mette in scena chi sta nell’area, entro il limite della qualità', async () => {
    const full = fakeGame();
    await full.enter();
    expect(full.scene.children).toHaveLength(5);
    expect(full.save.world.flags['campus-project-lantern']).toBe(true);
    const low = fakeGame(2);
    await low.enter();
    expect(low.scene.children.map((c) => c.name).sort()).toEqual(['npc-nives', 'npc-pixel']);
    expect(low.at('tullio')).toBeNull();
  });

  it('tra le stanze entrano tutti e il tetto vale per chi si disegna, il più vicino', async () => {
    const t = fakeGame(2);
    await t.enterGarage();
    const garage = content.areas.get('garage')!;
    expect(t.scene.children).toHaveLength(garage.npcIds.length);
    const [x, , z] = t.at('miro-rete')!;
    t.game.player = [x, 0, z];
    t.run(0.1);
    const drawn = t.scene.children.filter((c) => c.visible && c.name.startsWith('npc-')).map((c) => c.name);
    expect(drawn).toHaveLength(2);
    expect(drawn).toContain('npc-miro-rete');
  });

  it('chi è coperto dai muri non si disegna', async () => {
    const t = fakeGame();
    const garage = content.areas.get('garage')!;
    const sees = (x: number, z: number) => roomAt(garage.rooms, x, z)?.id === 'break';
    await t.npcSystem.areaEntered!({ scene: t.scene, sees }, garage, garage.spawns.default, models);
    t.run(0.1);
    const drawn = t.scene.children.filter((c) => c.visible).map((c) => c.name);
    expect(drawn).toContain('npc-lina');
    for (const name of drawn) {
      const [x, , z] = t.at(name.slice('npc-'.length))!;
      expect(sees(x, z)).toBe(true);
    }
  });

  it('chi ha il posto dietro una porta chiusa sta fuori, e ci entra quando si apre', async () => {
    const t = fakeGame();
    await t.enterGarage();
    const garage = content.areas.get('garage')!;
    const roomOf = (id: string) => {
      const [x, , z] = t.at(id)!;
      return roomAt(garage.rooms, x, z)?.id;
    };
    expect(roomOf('rocco')).toBe('hangar');
    expect(roomOf('miro-rete')).toBe('hangar');
    for (const id of ['led-circuit', 'robot-arm'])
      t.save.activities[id] = {
        activityVersion: 1,
        simulationVersion: 1,
        completed: true,
        times: 1,
        firstAt: null,
        lastAt: null,
        completedModules: [],
        completionMode: {},
        current: null,
        checkpoint: null,
      };
    t.game.events.emit('activity:completed', { activityId: 'robot-arm', first: true });
    const seen = new Set<string | undefined>();
    for (let i = 0; i < 60; i++) {
      t.run(2);
      seen.add(roomOf('rocco'));
      seen.add(roomOf('miro-rete'));
    }
    expect(seen).toContain('robotics');
    expect(seen).toContain('network');
  });

  it('fa camminare, saluta una volta sola chi arriva e libera tutto all’uscita', async () => {
    const t = fakeGame();
    await t.enter();
    const before = t.at('nives');
    t.run(30);
    expect(t.at('nives')).not.toEqual(before);
    expect(t.barks().filter((b) => b.textKey.includes('.hello.'))).toEqual([]);

    const [x, , z] = t.at('pixel')!;
    t.game.player = [x + 1.5, 0, z];
    t.run(20);
    expect(t.barks().filter((b) => b.textKey.startsWith('npc.pixel.hello'))).toHaveLength(1);

    t.npcSystem.areaLeaving!();
    expect(t.scene.children).toHaveLength(0);
    expect(t.at('pixel')).toBeNull();
  });

  it('si ferma a parlare e poi riprende', async () => {
    const t = fakeGame();
    await t.enter();
    t.game.events.emit('experience:opened', { target: { kind: 'talk', npcId: 'nives' } });
    const still = t.at('nives');
    t.run(20);
    expect(t.at('nives')).toEqual(still);
    t.game.events.emit('experience:closed', { target: { kind: 'talk', npcId: 'nives' } });
    t.run(20);
    expect(t.at('nives')).not.toEqual(still);
  });

  it('chi è seduto muove la bocca quando la battuta è sua, se il modello sa farlo', async () => {
    const t = fakeGame();
    const clip = (name: string, size: number) =>
      new AnimationClip(name, 1, [new VectorKeyframeTrack('body.scale', [0], [size, size, size])]);
    await t.enterGarage({
      ...models,
      load: async (id) => {
        const model = await models.load(id);
        model.root.children[0]!.name = 'body';
        return { ...model, animations: [...model.animations, clip('sit-talk', 2)] };
      },
    });
    const body = t.scene.getObjectByName('npc-teo')!.getObjectByName('body')!;
    t.run(1);
    expect(body.scale.x).toBe(1);
    t.game.events.emit('experience:opened', { target: { kind: 'talk', npcId: 'teo' } });
    t.run(1);
    expect(body.scale.x).toBeCloseTo(2);
  });

  it('chi si alza dal divano lo fa col suo movimento, dall’inizio alla fine', async () => {
    const t = fakeGame();
    const clip = (name: string, size: number) =>
      new AnimationClip(name, 1, [new VectorKeyframeTrack('body.scale', [0], [size, size, size])]);
    await t.enterGarage({
      ...models,
      load: async (id) => {
        const model = await models.load(id);
        model.root.children[0]!.name = 'body';
        const own = model.animations.filter((item) => item.name !== 'stand-up');
        return { ...model, animations: [...own, clip('stand-up', 3)] };
      },
    });
    const body = t.scene.getObjectByName('npc-teo')!.getObjectByName('body')!;
    let most = 0;
    let seconds = 0;
    // Resta sul divano quaranta secondi: si guarda quando il movimento comincia e quanto dura.
    for (let i = 0; i < 900; i++) {
      t.run(0.1);
      if (body.scale.x > 2.5) seconds += 0.1;
      most = Math.max(most, body.scale.x);
    }
    expect(most).toBeCloseTo(3);
    expect(seconds).toBeGreaterThan(0.5);
    expect(seconds).toBeLessThan(2.5);
  });

  it('chi prende in prestito un movimento non lo prende da una mascotte, che ha altre ossa', async () => {
    const t = fakeGame();
    const grow = (bone: string) =>
      new AnimationClip('work', 1, [new VectorKeyframeTrack(`${bone}.scale`, [0], [2, 2, 2])]);
    const borrower = content.npcs.get('ada')!.modelId;
    await t.enterGarage({
      ...models,
      load: async (id) => {
        const robot = id === content.npcs.get('byte')!.modelId;
        // La mascotte arriva per prima: è il caso in cui il prestito andava storto.
        if (!robot) await new Promise((done) => setTimeout(done));
        const model = await models.load(id);
        const arm = new Group();
        arm.name = robot ? 'upperarml' : 'upperarm_l';
        const head = new Group();
        head.name = 'head';
        model.root.add(arm, head);
        const own = model.animations.filter((clip) => clip.name !== 'work');
        return { ...model, animations: id === borrower ? own : [...own, grow(arm.name)] };
      },
    });
    t.run(2);
    expect(t.scene.getObjectByName('npc-ada')!.getObjectByName('upperarm_l')!.scale.x).toBeCloseTo(2);
  });

  it('chi è fuori dall’inquadratura è già in posa, non a braccia aperte', async () => {
    const t = fakeGame();
    // Guarda dalla parte opposta al campus: nessuno è inquadrato.
    const camera = new PerspectiveCamera();
    camera.position.set(0, 2, 500);
    camera.rotateY(Math.PI);
    Object.assign(t.game, { camera });
    await t.enterGarage({
      ...models,
      load: async (id) => {
        const model = await models.load(id);
        const arm = new Group();
        arm.name = 'upperarm_l';
        model.root.add(arm);
        const turned = (name: string, value: number) =>
          new AnimationClip(name, 1, [
            new VectorKeyframeTrack('upperarm_l.scale', [0], [value, value, value]),
          ]);
        const poses = model.animations.map(({ name }) => turned(name, name === 'wave' ? 3 : 2));
        return { ...model, animations: poses };
      },
    });
    const arm = () => t.scene.getObjectByName('npc-ada')!.getObjectByName('upperarm_l')!.scale.x;
    expect(arm()).toBeCloseTo(2);
    // Saluta chi le arriva accanto, anche se la telecamera guarda altrove.
    const [x, , z] = t.at('ada')!;
    t.game.player = [x + 1, 0, z];
    t.run(1);
    expect(arm()).toBeCloseTo(3);
  });

  it('due che stanno insieme si parlano a turno, e chi ascolta tace', async () => {
    const t = fakeGame();
    await t.enter();
    t.game.player = [9.5, 0, 12];
    const chats = () => t.barks().filter((bark) => bark.textKey.startsWith('conv.'));
    t.run(120);
    const who = chats().map((bark) => bark.npcId);
    expect(new Set(who)).toEqual(new Set(['miro', 'amal']));
    expect(who.length).toBeGreaterThanOrEqual(4);
    expect(who.length).toBeLessThanOrEqual(12);
    who.slice(0, 4).forEach((npc, i) => i > 0 && expect(npc).not.toBe(who[i - 1]));
  });

  it('la conversazione si ferma quando il giocatore parla con uno dei due', async () => {
    const t = fakeGame();
    await t.enter();
    t.game.player = [9.5, 0, 12];
    const chats = () => t.barks().filter((bark) => bark.textKey.startsWith('conv.'));
    for (let second = 0; second < 60 && chats().length === 0; second++) t.run(1);
    expect(chats()).toHaveLength(1);
    t.game.events.emit('experience:opened', { target: { kind: 'talk', npcId: 'amal' } });
    t.run(20);
    expect(chats()).toHaveLength(1);
  });

  it('fa i complimenti anche a chi si incontra dopo, in un’altra area', async () => {
    const t = fakeGame();
    await t.enter();
    t.game.events.emit('activity:completed', { activityId: 'led-circuit' });
    t.npcSystem.areaLeaving!();
    await t.enter();
    const [x, , z] = t.at('pixel')!;
    t.game.player = [x + 1.5, 0, z];
    t.run(2);
    expect(t.barks().map((b) => b.textKey)).toContain('npc.pixel.cheer.led-circuit');
  });

  it('appena si torna nel Garage, il più vicino commenta quell’attività senza farsi raggiungere', async () => {
    const t = fakeGame();
    await t.enter();
    const [x, , z] = t.at('pixel')!;
    // Troppo lontano per un saluto, abbastanza vicino per un commento.
    t.game.player = [x - 5, 0, z];
    t.game.mode = 'experience';
    t.game.events.emit('activity:completed', { activityId: 'led-circuit' });
    t.run(1);
    expect(t.barks()).toEqual([]);
    t.game.mode = 'world';
    t.run(1);
    expect(t.barks().map((b) => b.textKey)).toEqual(['npc.pixel.cheer.led-circuit']);
  });

  it('a fine attività chi è lì vicino si volta, e parla uno solo', async () => {
    const t = fakeGame();
    await t.enter();
    const [x, , z] = t.at('pixel')!;
    // Abbastanza lontano da non farsi salutare, abbastanza vicino da essere visto.
    const player: Vec3 = [x - 5, 0, z];
    t.game.player = player;
    const near = ['pixel', 'nives', 'tullio', 'miro', 'amal'].filter((id) => {
      const [ax, , az] = t.at(id)!;
      return Math.hypot(player[0] - ax, player[2] - az) <= 7;
    });
    t.game.events.emit('activity:completed', { activityId: 'led-circuit' });
    t.run(1);
    expect(t.barks()).toHaveLength(1);
    for (const id of near) {
      const [ax, , az] = t.at(id)!;
      const person = t.scene.getObjectByName(`npc-${id}`)!;
      const off = Math.atan2(player[0] - ax, player[2] - az) - person.rotation.y;
      expect(Math.cos(off)).toBeGreaterThan(0.9);
    }
  });

  it('dopo una partita persa nessuno fa i complimenti', async () => {
    const t = fakeGame();
    await t.enter();
    const [x, , z] = t.at('tullio')!;
    t.game.player = [x - 5, 0, z];
    t.game.events.emit('minigame:finished', { minigameId: 'radio-tuner', won: false });
    t.run(1);
    expect(t.barks()).toEqual([]);
    t.game.events.emit('minigame:finished', { minigameId: 'radio-tuner', won: true });
    t.run(1);
    expect(t.barks().map((b) => b.textKey)).toContain('npc.tullio.cheer.radio-tuner');
  });

  it('segna le novità solo a una nuova visita', async () => {
    const t = fakeGame();
    await t.enter();
    expect(t.save.world.flags['campus-news']).toBeUndefined();
    const state = t.save.world.npcs['campus-life'] as { visits: number; steps: number; seen: number };
    t.save.world.npcs['campus-life'] = { ...state, seen: state.seen - 3_600_000 };
    await t.enter();
    expect(t.save.world.flags['campus-news']).toBe(true);
    expect(t.save.world.flags['campus-stage-1']).toBe(true);
  });

  it('due che si incrociano si fermano un momento a parlare', async () => {
    const t = fakeGame();
    await t.enterGarage();
    const together = new Set<string>();
    for (let second = 0; second < 600; second++) {
      t.run(1);
      const ids = ['byte', 'ada', 'rocco', 'lina', 'teo'];
      for (const a of ids)
        for (const b of ids) {
          const [p, q] = [t.at(a)!, t.at(b)!];
          if (a < b && Math.hypot(p[0] - q[0], p[2] - q[2]) < MEET_DISTANCE) together.add(`${a}-${b}`);
        }
    }
    expect(together.size).toBeGreaterThan(0);
  });

  it('parlando con uno studente seduto ci si siede accanto', async () => {
    const t = fakeGame();
    await t.enterGarage();
    t.run(1);
    t.game.events.emit('experience:opened', { target: { kind: 'talk', npcId: 'teo' } });
    expect(t.emitted.filter(([type]) => type === 'player:sit')).toEqual([['player:sit', SEATS[1].guest]]);
  });

  it('dopo una partita commenta solo chi ha una frase per quel gioco', async () => {
    const t = fakeGame();
    await t.enterGarage();
    const [x, , z] = t.at('lina')!;
    t.game.player = [x - 1, 0, z];
    const result = { level: 0, won: true, score: 2, record: true };
    t.game.events.emit('minigame:finished', { minigameId: 'table-football', ...result });
    t.run(0.1);
    expect(t.barks()[0]?.textKey).toBe('npc.lina.cheer.table-football');
  });

  /** Modelli in cui si vede che movimento fanno: chi parla ha il corpo grande il doppio. */
  const telling: ModelScope = {
    ...models,
    load: async (id) => {
      const model = await models.load(id);
      model.root.children[0]!.name = 'body';
      const clip = (name: string) =>
        new AnimationClip(name, 1, [
          new VectorKeyframeTrack('body.scale', [0], new Array(3).fill(name === 'talk' ? 2 : 1)),
        ]);
      return { ...model, animations: model.animations.map(({ name }) => clip(name)) };
    },
  };
  const size = (t: ReturnType<typeof fakeGame>, id: string) =>
    t.scene.getObjectByName(`npc-${id}`)!.getObjectByName('body')!.scale.x;

  it('due che chiacchierano non parlano insieme: uno dice e l’altro ascolta', async () => {
    const t = fakeGame();
    await t.npcSystem.areaEntered!(
      { scene: t.scene },
      { ...campus, npcIds: ['miro', 'amal'] },
      campus.spawns.default,
      telling,
    );
    // Le battute partono quando qualcuno le può sentire.
    t.run(0.1);
    const [x, , z] = t.at('miro')!;
    t.game.player = [x + 2.5, 0, z];
    const said = { miro: 0, amal: 0 };
    // Mezzo minuto: prima si rincontrano, poi parlano a turno.
    for (let i = 0; i < 450; i++) {
      t.run(0.1);
      const [miro, amal] = [size(t, 'miro') > 1.9, size(t, 'amal') > 1.9];
      expect(miro && amal).toBe(false);
      if (miro) said.miro++;
      if (amal) said.amal++;
    }
    expect(said.miro).toBeGreaterThan(20);
    expect(said.amal).toBeGreaterThan(20);
  });

  it('finita la battuta chi parla col giocatore ascolta la risposta', async () => {
    const t = fakeGame();
    await t.npcSystem.areaEntered!(
      { scene: t.scene },
      { ...campus, npcIds: ['nives'] },
      campus.spawns.default,
      telling,
    );
    t.game.events.emit('experience:opened', { target: { kind: 'talk', npcId: 'nives' } });
    const nodeId = content.dialogues.get('nives')!.entries.at(-1)!.nodeId;
    t.game.events.emit('dialogue:line', { npcId: 'nives', dialogueId: 'nives', nodeId });
    t.run(1);
    expect(size(t, 'nives')).toBeCloseTo(2);
    t.run(12);
    expect(size(t, 'nives')).toBeCloseTo(1);
  });

  it.each([
    ['di corsa si volta e si scosta', 4.8],
    ['camminando non si muove', 2.2],
  ])('chi sta fermo, se gli si passa accanto %s', async (_, pace) => {
    const t = fakeGame();
    await t.npcSystem.areaEntered!(
      { scene: t.scene },
      { ...campus, npcIds: ['amal'] },
      campus.spawns.default,
      models,
    );
    const [x, , z] = t.at('amal')!;
    const person = t.scene.getObjectByName('npc-amal')!;
    const before = person.rotation.y;
    let turned = 0;
    let aside = 0;
    // Alle spalle no: da sud, mezzo metro di lato, e tira dritto.
    for (let south = z - 6; south < z + 4; south += pace * 0.05) {
      t.game.player = [x + 0.5, 0, south];
      t.run(0.05);
      turned = Math.max(turned, Math.abs(person.rotation.y - before));
      aside = Math.max(aside, x - t.at('amal')![0]);
    }
    if (pace > 3) {
      expect(turned).toBeGreaterThan(0.8);
      expect(aside).toBeGreaterThan(0.4);
      // Passato, torna al suo posto e al suo lavoro.
      t.run(6);
      expect(t.at('amal')![0]).toBeCloseTo(x, 1);
      expect(person.rotation.y).toBeCloseTo(before, 1);
    } else {
      expect(aside).toBeLessThan(0.05);
    }
  });

  it('dietro il menu il campus sta fermo', async () => {
    const t = fakeGame();
    await t.enter();
    t.game.mode = 'menu';
    const still = t.at('nives');
    t.run(20);
    expect(t.at('nives')).toEqual(still);
  });

  it('quando qualcuno parla dice alla camera dove sta il suo viso', async () => {
    const world = fakeGame();
    await world.enter();
    world.game.player = [0, 0, 25];
    world.run(0.1);
    world.game.events.emit('dialogue:line', { npcId: 'nives', dialogueId: 'nives', nodeId: 'none' });
    // Prima finisce il passo e si gira: l'inquadratura non parte subito.
    world.run(0.1);
    expect(world.emitted.some(([type]) => type === 'dialogue:framing')).toBe(false);
    world.run(1.5);
    const [, framing] = world.emitted.find(([type]) => type === 'dialogue:framing')!;
    const { head, heading } = framing as GameEvents['dialogue:framing'];
    const [x, , z] = world.at('nives')!;
    expect(head[0]).toBeCloseTo(x);
    expect(head[2]).toBeCloseTo(z);
    expect(head[1]).toBeGreaterThan(1);
    expect(heading).toBeCloseTo(Math.atan2(0 - x, 25 - z));
  });

  it('chi sta fra la camera e il viso di chi parla non si disegna, finché si parla', async () => {
    const world = fakeGame();
    await world.enter();
    world.run(0.1);
    const other = world.scene.getObjectByName('npc-tullio')!;
    const [x, , z] = world.at('nives')!;
    const camera = new PerspectiveCamera();
    camera.position.set(2 * other.position.x - x, 1.5, 2 * other.position.z - z);
    Object.assign(world.game, { camera });
    world.game.player = [other.position.x, 0, other.position.z];
    world.run(0.1);
    expect(other.visible).toBe(true);
    world.game.events.emit('dialogue:line', { npcId: 'nives', dialogueId: 'nives', nodeId: 'none' });
    world.run(1.5);
    expect(other.visible).toBe(false);
    expect(world.scene.getObjectByName('npc-nives')!.visible).toBe(true);
    world.game.events.emit('dialogue:ended', { dialogueId: 'nives', npcId: 'nives' });
    world.run(0.1);
    expect(other.visible).toBe(true);
  });
});
