import { describe, expect, it } from 'vitest';
import {
  CATCH,
  createHunt,
  FAR,
  HOLD,
  LEVELS,
  mirror,
  strength,
  type Point,
} from '../../src/minigames/caccia-al-segnale/logic';
import { SPOTS as HIDES } from '../../src/minigames/caccia-al-segnale/spots';
import { seeded } from '../../src/minigames/shell/random';
import campus, { layout } from '../../src/content/areas/campus';
import type { Collider } from '../../src/contracts';

/** Si parte dall'antenna appoggiata alla panchina. */
const START: Point = layout.secrets.antenna;
const SPOTS: Point[] = HIDES.map(({ x, z }) => [x, z]);

const STEP = 1 / 20;
/** Limiti umani: gira piano, legge con ritardo, sbaglia la direzione, vede l'oggetto solo da vicino. */
const HUMAN = { turn: 1.5, late: 0.25, aim: 0.2, sight: 3, react: 0.4, walk: 2.2, run: 4.8 };

/** Gioca come una persona: un giro, si va dove le tacche erano di più, e da capo. Dà i secondi, o null. */
function play(level: number, seed: number, limit = 180): number | null {
  // Il robot delle consegne fa avanti e indietro davanti all'ala destra del Garage.
  const rover: [number, number] = [8.5, -15.6];
  let gone = 2;
  const hunt = createHunt({ level, calm: false, seed, spots: SPOTS, start: START, rover });
  const random = seeded(seed * 7 + 1);
  let at: Point = START;
  let heading = random() * 2 * Math.PI;
  const seen: { notches: number; beats: number }[] = [];
  const pass = () => {
    gone = (gone + 0.75 * STEP) % 19.4;
    rover[0] = 6.5 + (gone > 9.7 ? 19.4 - gone : gone);
    hunt.step(STEP, at, heading);
    seen.push({ notches: hunt.notches, beats: hunt.beats });
  };
  const gap = (to: Point) => Math.hypot(to[0] - at[0], to[1] - at[1]);
  const toward = (to: Point) => Math.atan2(to[0] - at[0], to[1] - at[1]);
  const move = (speed: number) => {
    at = [
      Math.max(-30, Math.min(30, at[0] + Math.sin(heading) * speed * STEP)),
      Math.max(-31, Math.min(30, at[1] + Math.cos(heading) * speed * STEP)),
    ];
  };
  /** Quel che si legge adesso è di un attimo fa. */
  const read = () => seen[Math.max(0, seen.length - 1 - Math.round(HUMAN.late / STEP))]!;

  while (hunt.seconds < limit) {
    // Un giro intero: si segna dove le tacche (di chi fa due colpi) sono di più.
    let best = -1;
    let x = 0;
    let z = 0;
    for (let turned = 0; turned < 2 * Math.PI; turned += HUMAN.turn * STEP) {
      heading += HUMAN.turn * STEP;
      pass();
      const { notches, beats } = read();
      if (beats === 1 || notches < best) continue;
      if (notches > best) x = z = 0;
      best = notches;
      x += Math.sin(heading);
      z += Math.cos(heading);
    }
    const left = 1 - Math.max(0, best) / hunt.rules.notches;
    const far = Math.max(1.5, Math.min(7, left * hunt.rules.range * 0.5));
    heading = Math.atan2(x, z) + (random() * 2 - 1) * HUMAN.aim;
    // Chi lo vede non lo molla più.
    for (let done = 0; (done < far || gap(hunt.target) <= HUMAN.sight) && hunt.seconds < limit;) {
      // Da vicino l'oggetto si vede: ci si va, ci si ferma un attimo e si preme.
      if (gap(hunt.target) <= HUMAN.sight) {
        heading = toward(hunt.target);
        if (gap(hunt.target) <= CATCH * 0.8) {
          for (let wait = 0; wait < HUMAN.react; wait += STEP) pass();
          if (hunt.claim(at, heading).kind === 'found') return hunt.seconds;
          if (hunt.lost) return null;
        }
      }
      const speed = far > 4 ? HUMAN.run : HUMAN.walk;
      move(speed);
      done += speed * STEP;
      pass();
    }
  }
  return null;
}

/** Distanza sul piano tra un punto e il bordo di un ostacolo (negativa o zero: dentro). */
function clear(collider: Collider, x: number, z: number): number {
  const [cx, cz] = collider.center;
  if (collider.kind === 'circle') return Math.hypot(x - cx, z - cz) - collider.radius;
  return Math.hypot(
    Math.max(Math.abs(x - cx) - collider.size[0] / 2, 0),
    Math.max(Math.abs(z - cz) - collider.size[1] / 2, 0),
  );
}

/** Dove si arriva a piedi dall'ingresso della piazza, su una griglia di un quarto di metro. */
function reachable(): Point[] {
  const { min, max } = campus.bounds;
  const [sx, , sz] = campus.spawns.default.position;
  const seen = new Set<string>();
  const found: Point[] = [];
  const queue: [number, number][] = [[sx * 4, sz * 4]];
  while (queue.length) {
    const [i, j] = queue.pop()!;
    const x = i / 4;
    const z = j / 4;
    if (seen.has(`${i},${j}`) || x < min[0] || x > max[0] || z < min[1] || z > max[1]) continue;
    seen.add(`${i},${j}`);
    // Il giocatore è largo 40 cm per parte.
    if (campus.colliders.some((collider) => clear(collider, x, z) <= 0.4)) continue;
    found.push([x, z]);
    queue.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
  }
  return found;
}

describe('caccia al segnale', () => {
  it('ha i numeri della scheda', () => {
    expect(
      LEVELS.map((l) => [l.range, l.notches, l.noise, l.echo, Number(l.moves), Number(l.decoy)]),
    ).toEqual([
      [45, 8, 0, 0, 0, 0],
      [45, 8, 0.05, 0, 0, 0],
      [40, 7, 0.05, 0.35, 0, 0],
      [40, 7, 0.06, 0.35, 0, 1],
      [40, 7, 0.06, 0.3, 1, 0],
      [36, 6, 0.07, 0.35, 1, 1],
    ]);
  });

  it('si sente di più puntando verso chi trasmette e avvicinandosi', () => {
    const source: Point = [0, 20];
    expect(strength([0, 0], 0, source, 40)).toBeCloseTo(0.5);
    expect(strength([0, 0], Math.PI, source, 40)).toBeCloseTo(0.5 * 0.35);
    expect(strength([0, 10], 0, source, 40)).toBeGreaterThan(strength([0, 0], 0, source, 40));
    expect(strength([0, 0], 0, [0, 50], 40)).toBe(0);
  });

  it('stesso seme, stessa partita; il nascondiglio è lontano da dove si parte', () => {
    for (let seed = 0; seed < 50; seed++) {
      const make = () => createHunt({ level: 5, calm: false, seed, spots: SPOTS, start: START });
      const [a, b] = [make(), make()];
      for (let i = 0; i < 100; i++) {
        a.step(STEP, START, i / 20);
        b.step(STEP, START, i / 20);
      }
      expect([a.target, a.notches, a.decoy]).toEqual([b.target, b.notches, b.decoy]);
      const fresh = make();
      expect(Math.hypot(fresh.target[0] - START[0], fresh.target[1] - START[1])).toBeGreaterThanOrEqual(FAR);
    }
  });

  it('la tacca resta ferma un quarto di secondo', () => {
    const hunt = createHunt({ level: 5, calm: false, seed: 3, spots: SPOTS, start: START });
    let last = 0;
    let since = HOLD;
    for (let i = 0; i < 2000; i++) {
      hunt.step(0.02, START, i / 10);
      since += 0.02;
      if (hunt.notches === last) continue;
      expect(since).toBeGreaterThanOrEqual(HOLD - 1e-9);
      since = 0;
      last = hunt.notches;
    }
  });

  it('«è qui» dice perché no, e dal secondo livello al terzo errore si chiude', () => {
    const options = { calm: true, seed: 1, spots: [[12, -12]] as Point[], start: START };
    const first = createHunt({ level: 0, ...options });
    for (let i = 0; i < 5; i++) expect(first.claim(START, 0).kind).toBe('far');
    expect(first.lost).toBe(false);
    const third = createHunt({ level: 2, ...options });
    const wall = mirror(third.target);
    const close: Point = [-22, -12];
    expect(third.claim(close, Math.atan2(wall[0] - close[0], wall[1] - close[1])).kind).toBe('echo');
    third.claim(START, 0);
    expect(third.lost).toBe(false);
    third.claim(START, 0);
    expect(third.lost).toBe(true);
    expect(third.claim([12, -11], 0).kind).toBe('found');
    const two = createHunt({
      level: 3,
      ...options,
      spots: [
        [12, -12],
        [-12, -12],
      ],
    });
    expect(two.claim(two.decoy!, 0).kind).toBe('decoy');
  });

  it('nei livelli 5 e 6 si cerca il robot delle consegne, dove sta adesso', () => {
    const rover: [number, number] = [8.5, -15.6];
    const hunt = createHunt({ level: 5, calm: true, seed: 2, spots: SPOTS, start: START, rover });
    rover[0] = 14;
    expect(hunt.target).toEqual([14, -15.6]);
    expect(Math.hypot(hunt.decoy![0] - 14, hunt.decoy![1] + 15.6)).toBeGreaterThanOrEqual(FAR);
    expect(hunt.claim([14, -14], 0).kind).toBe('found');
  });

  it('i nascondigli sono almeno 14, lontani dalla partenza e raggiungibili a piedi', () => {
    expect(HIDES.length).toBeGreaterThanOrEqual(14);
    expect(HIDES.filter((spot) => spot.flowers).length).toBeGreaterThanOrEqual(4);
    const walkable = reachable();
    for (const { x, z, y } of HIDES) {
      // Ciò che sta per terra non finisce dentro un muretto o un arredo.
      if (y < 0.1)
        expect(
          campus.colliders.every((collider) => clear(collider, x, z) > 0),
          `${x}, ${z}`,
        ).toBe(true);
      const where = `${x}, ${z}`;
      expect(Math.hypot(x - START[0], z - START[1]), where).toBeGreaterThanOrEqual(FAR);
      // Ci si arriva abbastanza vicino perché «È qui» valga.
      expect(
        walkable.some(([px, pz]) => Math.hypot(px - x, pz - z) <= CATCH - 0.5),
        where,
      ).toBe(true);
      // Mai dentro il Garage.
      expect(Math.abs(x) < layout.garage.width / 2 && z < layout.garage.front && z > layout.garage.back).toBe(
        false,
      );
    }
  });

  it('i sei livelli si vincono giocando con limiti umani', () => {
    for (let level = 0; level < LEVELS.length; level++) {
      const times = Array.from({ length: 100 }, (_, seed) => play(level, seed + 1));
      const won = times.filter((s): s is number => s !== null).sort((a, b) => a - b);
      expect(won.length, `livello ${level + 1}`).toBeGreaterThanOrEqual(90);
      expect(won[Math.floor(won.length / 2)], `livello ${level + 1}`).toBeLessThan(60);
    }
  });
});
