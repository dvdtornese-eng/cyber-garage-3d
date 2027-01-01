import { describe, expect, it } from 'vitest';
import {
  ANGLE,
  BALLS,
  LEVELS,
  advance,
  advice,
  createGame,
  isOver,
  launch,
  trace,
  type Game,
} from '../../src/minigames/canestro-di-carta/logic';

function play(game: Game, angle: number, force: number, still = true): boolean {
  launch(game, angle, force);
  for (let i = 0; i < 1000; i++) {
    const landed = advance(game, 1 / 60, still);
    if (landed) return landed.result === 'in';
  }
  throw new Error('la pallina non arriva');
}

/** Il lancio che entra con più margine: il centro di ciò che funziona. */
function aim(level: number): { angle: number; force: number; margin: number } {
  let found = { angle: 0, force: 0, margin: 0 };
  for (let angle = 35; angle <= 65; angle += 5) {
    let run: number[] = [];
    for (let i = 0; i <= 500; i++) {
      const force = i / 500;
      if (play(createGame(level), angle, force)) run.push(force);
      else {
        if (run.length > found.margin)
          found = { angle, force: run[Math.floor(run.length / 2)]!, margin: run.length };
        run = [];
      }
    }
  }
  return found;
}

/** Un giocatore che sbaglia di poco: un grado e mezzo e un centesimo di forza, sempre gli stessi tiri. */
function noisy(level: number, angle: number, force: number): number {
  let seed = 7;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const error = () => (random() + random() + random() - 1.5) * 2;
  let made = 0;
  for (let i = 0; i < 300; i++)
    if (play(createGame(level), angle + error() * 1.5, force + error() * 0.012)) made++;
  return made / 300;
}

describe('canestro di carta', () => {
  it('i puntini della mira passano dove passa la pallina, anche col vento', () => {
    for (const [index, level] of LEVELS.entries()) {
      const game = createGame(index);
      const shown: [number, number][] = [];
      trace(level, 50, 0.4, 0.05, 1, (x, y) => shown.push([x, y]));
      expect(shown.length).toBeGreaterThan(5);
      launch(game, 50, 0.4);
      const flown: [number, number][] = [];
      // Si guarda solo il primo tratto, lontano dal cestino e dal suo bordo.
      for (let i = 0; i < 60; i++) {
        advance(game, 1 / 120, true);
        flown.push([game.flight!.x, game.flight!.y]);
      }
      for (const [x, y] of shown.slice(0, 5))
        expect(Math.min(...flown.map(([a, b]) => Math.hypot(a - x, b - y)))).toBeLessThan(0.03);
    }
  });

  it('più si va avanti, meno strada si vede', () => {
    const count = (part: number) => {
      let n = 0;
      trace(LEVELS[0]!, 50, 0.5, 0.05, part, () => n++);
      return n;
    };
    expect(LEVELS[0]!.aim).toBe(1);
    expect(LEVELS.every((level, i) => !i || level.aim <= LEVELS[i - 1]!.aim)).toBe(true);
    expect(count(0.5)).toBeLessThan(count(1));
  });

  const rates = LEVELS.map((_, level) => {
    const { angle, force, margin } = aim(level);
    return { margin, rate: noisy(level, angle, force) };
  });

  it('ogni livello si può vincere, e la difficoltà sale', () => {
    for (const { margin, rate } of rates) {
      expect(margin).toBeGreaterThan(3);
      expect(rate).toBeGreaterThan(0.25);
    }
    expect(rates[0]!.rate).toBeGreaterThan(0.9);
    expect(rates[1]!.rate).toBeGreaterThan(0.7);
    expect(rates[5]!.rate).toBeLessThan(rates[0]!.rate);
  });

  it('lo stesso lancio va più o meno lontano secondo l’angolo', () => {
    const where = (angle: number) => {
      const game = createGame(0);
      play(game, angle, 0.5);
      return game.flight!.miss!;
    };
    expect(where(45)).toBeGreaterThan(where(ANGLE.max));
    expect(where(45)).toBeGreaterThan(where(ANGLE.min));
  });

  it('conta canestri e serie, e dopo sei palline non si lancia più', () => {
    const game = createGame(0);
    const { angle, force } = aim(0);
    play(game, angle, force);
    play(game, angle, force);
    play(game, angle, 0);
    play(game, angle, force);
    expect(game).toMatchObject({ made: 3, best: 2, streak: 1, thrown: 4 });
    play(game, angle, force);
    play(game, angle, force);
    expect(isOver(game)).toBe(true);
    expect(game.thrown).toBe(BALLS);
    expect(launch(game, angle, force)).toBe(false);
  });

  it('dopo una sconfitta consiglia secondo dove sono finiti i lanci', () => {
    const miss = (force: number, times: number, game = createGame(0)) => {
      for (let i = 0; i < times; i++) play(game, 45, force);
      return game;
    };
    expect(advice(miss(1, 6))).toBe('less');
    expect(advice(miss(0, 6))).toBe('more');
    expect(advice(miss(0, 3, miss(1, 3)))).toBe('angle');
  });

  it('non parte una seconda pallina mentre la prima è in volo', () => {
    const game = createGame(0);
    expect(launch(game, 45, 0.5)).toBe(true);
    expect(launch(game, 45, 0.5)).toBe(false);
  });
});
