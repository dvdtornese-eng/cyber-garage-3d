import { PerspectiveCamera, Scene } from 'three';
import type { Collider } from '../../src/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AreaDefinition, GameContext, Vec3 } from '../../src/contracts';
import createPlayer from '../../src/player';
import { angleDiff, approach, armLength, closeUp, insideWalls, swing } from '../../src/player/logic/camera';
import { glance } from '../../src/player/stations';

type Listener = (event: object) => void;

const area: AreaDefinition = {
  id: 'prova',
  nameKey: 'area.campus',
  bounds: { min: [-50, -50], max: [50, 50] },
  colliders: [],
  spawns: { default: { position: [0, 0, 0], heading: 0 } },
  interactables: [],
  npcIds: [],
};

describe('la camera alle spalle', () => {
  const listeners = new Map<string, Listener[]>();
  const listen = (type: string, listener: Listener) =>
    listeners.set(type, [...(listeners.get(type) ?? []), listener]);
  const fire = (type: string, event: object) => listeners.get(type)?.forEach((l) => l(event));

  beforeEach(() => {
    listeners.clear();
    vi.stubGlobal('addEventListener', listen);
    vi.stubGlobal('HTMLElement', class {});
    vi.stubGlobal('document', {
      addEventListener: () => {},
      querySelector: () => null,
      createElement: () => ({
        getContext: () => ({
          createRadialGradient: () => ({ addColorStop: () => {} }),
          fillRect: () => {},
        }),
      }),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  async function start(reducedMotion = false) {
    const camera = new PerspectiveCamera(55, 16 / 9);
    let where: (id: string) => readonly number[] | null = () => null;
    const canvas = { addEventListener: listen, setPointerCapture: () => {}, clientHeight: 720 };
    const game = {
      canvas,
      camera,
      mode: 'world',
      reducedMotion,
      quality: { shadows: false },
      content: { models: new Map(), npcs: new Map() },
      events: {
        on: (type: string, listener: Listener) => listen(`game:${type}`, listener),
        emit: () => {},
      },
      save: {
        state: {
          avatar: { body: 'male', hair: 'short', colors: {} },
          location: null,
          world: { flags: {} },
          activities: {},
        },
        update: () => {},
      },
      provideAnchor: (_kind: string, locate: typeof where) => {
        where = locate;
        return () => {};
      },
    } as unknown as GameContext;
    const player = createPlayer(game);
    await player.areaEntered!(
      { scene: new Scene() },
      area,
      area.spawns.default,
      {} as Parameters<NonNullable<typeof player.areaEntered>>[3],
    );
    const feet = () => where('player')!;
    /** Dove guarda la camera, come angolo: lo stesso di chi le dà le spalle. */
    const view = () => Math.atan2(feet()[0]! - camera.position.x, feet()[2]! - camera.position.z);
    const run = (seconds: number, fps = 60) => {
      for (let i = 0; i < Math.round(seconds * fps); i++) player.update!(1 / fps);
    };
    const key = (type: 'keydown' | 'keyup', code: string) =>
      fire(type, { code, preventDefault: () => {}, target: null });
    const drag = (pixels: number) => {
      fire('pointerdown', { button: 0, pointerId: 1, offsetX: 0, offsetY: 0 });
      fire('pointermove', {
        pointerId: 1,
        buttons: 1,
        movementX: pixels,
        movementY: 0,
        offsetX: 40,
        offsetY: 0,
      });
      fire('pointerup', {});
    };
    const sit = (seat: object) => fire('game:player:sit', seat);
    return { feet, view, run, key, drag, sit };
  }

  it('seduti la camera resta sulla visuale scelta, anche se stava ancora girando', async () => {
    const game = await start();
    game.key('keydown', 'KeyD');
    game.run(0.2);
    game.key('keyup', 'KeyD');
    game.sit({ position: [1, 0, 1], heading: 0, view: 2 });
    game.run(2);
    expect(Math.abs(angleDiff(game.view(), 2))).toBeLessThan(0.05);
  });

  it.each([
    ['KeyD', -Math.PI / 2],
    ['KeyA', Math.PI / 2],
    ['KeyS', Math.PI],
  ])('dopo una svolta con %s entro un secondo si vede dove si va', async (code, turned) => {
    for (const fps of [30, 144]) {
      const game = await start();
      game.key('keydown', code);
      game.run(1.2, fps);
      expect(Math.abs(angleDiff(game.view(), turned))).toBeLessThan(0.1);
      game.key('keyup', code);
    }
  });

  it.each(['KeyS', 'KeyA', 'KeyD'])(
    'tenendo premuto %s si cammina dritto, senza girare in tondo',
    async (code) => {
      const game = await start();
      game.key('keydown', code);
      game.run(1);
      const first = [...game.feet()];
      game.run(1);
      const second = [...game.feet()];
      game.run(1);
      const third = game.feet();
      const before = Math.atan2(second[0]! - first[0]!, second[2]! - first[2]!);
      const after = Math.atan2(third[0]! - second[0]!, third[2]! - second[2]!);
      expect(Math.abs(angleDiff(after, before))).toBeLessThan(0.02);
      expect(Math.hypot(third[0]! - second[0]!, third[2]! - second[2]!)).toBeGreaterThan(2);
    },
  );

  it('finisce di girare anche dopo un colpetto, senza scatti', async () => {
    const game = await start();
    game.key('keydown', 'KeyD');
    game.run(0.2);
    game.key('keyup', 'KeyD');
    let last = game.view();
    for (let i = 0; i < 90; i++) {
      game.run(1 / 60);
      expect(Math.abs(angleDiff(game.view(), last))).toBeLessThan(0.1);
      last = game.view();
    }
    // Con un colpetto il personaggio si gira quasi del tutto: la camera sta dietro a lui.
    expect(Math.abs(angleDiff(last, -Math.PI / 2))).toBeLessThan(0.25);
  });

  it('dopo una mossa col mouse aspetta, e il mouse guida anche il cammino', async () => {
    const game = await start();
    game.key('keydown', 'KeyW');
    game.run(0.5);
    game.drag(200);
    game.run(1);
    // La visuale è quella scelta a mano (1 radiante) e si cammina verso lì.
    expect(angleDiff(game.view(), -1)).toBeCloseTo(0, 1);
    const from = [...game.feet()];
    game.run(0.5);
    const to = game.feet();
    expect(angleDiff(Math.atan2(to[0]! - from[0]!, to[2]! - from[2]!), -1)).toBeCloseTo(0, 1);
    game.key('keyup', 'KeyW');
    game.drag(200);
    game.run(2);
    expect(angleDiff(game.view(), -2)).toBeCloseTo(0, 1);
  });

  it.each([
    ['KeyS', Math.PI],
    ['KeyD', -Math.PI / 2],
  ])('con «riduci movimento» torna alle spalle con %s in un solo stacco', async (code, turned) => {
    const game = await start(true);
    game.key('keydown', code);
    let last = game.view();
    const jumps: number[] = [];
    for (let i = 0; i < 180; i++) {
      game.run(1 / 60);
      const step = Math.abs(angleDiff(game.view(), last));
      if (step > 0.05) jumps.push(i / 60);
      last = game.view();
    }
    expect(jumps).toHaveLength(1);
    expect(jumps[0]).toBeGreaterThan(0.4);
    expect(jumps[0]).toBeLessThan(1);
    expect(Math.abs(angleDiff(last, turned))).toBeLessThan(0.1);
  });

  it('con «riduci movimento» anche un colpetto porta la camera dietro, da fermi', async () => {
    const game = await start(true);
    game.key('keydown', 'KeyS');
    game.run(0.25);
    game.key('keyup', 'KeyS');
    game.run(1);
    expect(Math.abs(angleDiff(game.view(), Math.PI))).toBeLessThan(0.2);
  });

  it('la molla non rimbalza e non dipende dai fotogrammi', () => {
    const after = (fps: number) => {
      let angle = 0;
      let speed = 0;
      for (let i = 0; i < fps; i++) {
        [angle, speed] = swing(angle, speed, 3, 5.5, 1 / fps);
        expect(angle).toBeLessThanOrEqual(3);
      }
      return angle;
    };
    expect(after(30)).toBeCloseTo(after(144), 5);
  });
});

describe('il braccio della camera', () => {
  const pillar = {
    bounds: { min: [-20, -20] as const, max: [20, 20] as const },
    colliders: [{ kind: 'box' as const, center: [0, -2] as const, size: [1, 0.3] as const }],
  };

  it('passando davanti a un ostacolo si stringe e si riallarga senza scatti, e non ci entra mai', () => {
    const arm = { soft: 0, hard: 0 };
    let reach = 4;
    let shortest = reach;
    let worst = 0;
    for (let x = -4; x <= 4; x += 2.2 / 60) {
      armLength(arm, x, 0, 0, 4, pillar, false);
      const before = reach;
      reach = approach(reach, arm, 1 / 60);
      expect(reach).toBeLessThanOrEqual(arm.hard + 1e-9);
      worst = Math.max(worst, Math.abs(reach - before));
      shortest = Math.min(shortest, reach);
    }
    expect(shortest).toBeLessThan(1.8);
    // Prima del raggio di lato lo scatto era di oltre due metri in un fotogramma.
    expect(worst).toBeLessThan(0.45);
    expect(reach).toBeGreaterThan(3.5);
  });

  it('senza niente attorno resta dove la si vuole', () => {
    const arm = armLength({ soft: 0, hard: 0 }, 5, 5, 0, 4, pillar, false);
    expect(arm).toEqual({ soft: 4, hard: 4 });
  });
});

describe('lo sguardo verso la postazione', () => {
  const station = {
    id: 'banco',
    labelKey: 'area.campus',
    position: [0, 0, 2] as const,
    radius: 2.5,
    availability: 'ready' as const,
    actions: [],
  };
  const look = (at: Vec3, yaw: number, open = true) =>
    glance({ weight: 0, target: [0, 0, 0] }, [station], at, yaw, () => open);

  it('si sposta verso ciò che si ha davanti, di poco, e non verso ciò che sta alle spalle', () => {
    const ahead = look([0, 0, 0], 0);
    expect(ahead.weight).toBeGreaterThan(0.05);
    expect(ahead.weight).toBeLessThan(0.3);
    expect(ahead.target[2]).toBe(2);
    expect(look([0, 0, 0], Math.PI).weight).toBe(0);
    expect(look([0, 0, -3], 0).weight).toBe(0);
    expect(look([0, 0, 0], 0, false).weight).toBe(0);
  });
});

describe('con le spalle al muro', () => {
  const pose = () => ({ lift: 0, push: 0, drop: 0, side: 0, widen: 0 });
  /** Di quanto si guarda in giù: dalla camera al punto guardato, in gradi. */
  const down = (reach: number, free: number, lift: number) => {
    const at = closeUp(pose(), reach, free, lift);
    return (Math.atan2(at.lift + at.drop, reach + at.push) * 180) / Math.PI;
  };

  it('la camera non guarda più a piombo: si abbassa, guarda avanti e passa sopra la spalla', () => {
    // Prima: 0,3 metri indietro e 2,4 sopra, cioè 83 gradi in giù.
    expect(down(0.33, 4, 2.38)).toBeLessThan(35);
    const at = closeUp(pose(), 0.33, 4, 2.38);
    expect(at.side).toBeGreaterThan(0.2);
    expect(at.lift).toBeLessThan(1.1);
  });

  it('con lo spazio che serve non cambia nulla, nemmeno se è il giocatore a guardare dall’alto', () => {
    for (const [reach, free] of [
      [4, 4],
      [2, 2.4],
      [0.9, 0.9],
    ] as const)
      expect(closeUp(pose(), reach, free, 1.2)).toEqual({ lift: 1.2, push: 0, drop: 0, side: 0, widen: 0 });
  });

  it('avvicinandosi al muro l’inquadratura cambia senza scatti', () => {
    let last = down(2.4, 4, 1.16);
    for (let reach = 2.4; reach >= 0.3; reach -= 0.02) {
      const now = down(reach, 4, Math.max(1.16, Math.sqrt(Math.max(0, 2.4 ** 2 - reach ** 2))));
      expect(Math.abs(now - last), `a ${reach.toFixed(2)} m`).toBeLessThan(4);
      last = now;
    }
  });
});

describe('le pareti', () => {
  // Una parete a nord, spessa 0,2, con la faccia interna a z = 0.
  const walls: Collider[] = [{ wall: true, kind: 'box', center: [0, -0.1], size: [10, 0.2] }];

  it('la camera non le attraversa: si ferma poco prima, anche partendo molto vicino', () => {
    // Giocatore a mezzo metro, camera che vorrebbe stare 30 cm oltre la parete.
    const kept = insideWalls(0, 0.5, 0, -0.3, walls);
    expect(0.5 - kept * 0.8).toBeCloseTo(0.12);
    expect(insideWalls(0, 0.05, 0, -0.3, walls)).toBe(0);
  });

  it('lontano dalle pareti non tocca nulla', () => {
    expect(insideWalls(0, 3, 0.3, 1, walls)).toBe(1);
    expect(insideWalls(2, 2, 2, 2, walls)).toBe(1);
  });
});

describe('un arredo subito dietro', () => {
  it('si sfiora, così del giocatore non resta solo la testa', () => {
    const area = {
      bounds: { min: [-10, -10], max: [10, 10] },
      colliders: [{ kind: 'box', center: [0, 1.5], size: [3, 1] }],
    } as const;
    const arm = armLength({ soft: 0, hard: 0 }, 0, 0, Math.PI, 3, area as never, true);
    expect(arm.soft).toBeCloseTo(0.88);
    expect(arm.soft).toBeLessThanOrEqual(arm.hard);
  });
});
