import { describe, expect, it } from 'vitest';
import {
  createJudge,
  LEVELS,
  settle,
  solid,
  TILT_MAX,
  worstAxis,
  wrap,
} from '../../src/minigames/l-ombra-giusta/logic';
import { tableLap } from '../../src/world/garage/rooms/ideas/lap';

describe('L’ombra giusta', () => {
  it('sei livelli: prima un asse solo, poi due, con un errore concesso che si stringe', () => {
    expect(LEVELS.map(({ axes }) => axes)).toEqual([1, 1, 2, 2, 2, 2]);
    expect(LEVELS.map(({ slack }) => slack)).toEqual([12, 9, 12, 9, 8, 7]);
  });

  it('in ogni livello la posa pensata e quelle vicine riempiono la sagoma, la partenza no', () => {
    for (const level of LEVELS)
      for (const calm of [false, true]) {
        const judge = createJudge(level, calm);
        const { yaw, tilt } = level.target;
        expect(judge.off(level.target), level.shape).toBe(0);
        const half = level.slack / 2;
        expect(judge.fits({ yaw: yaw - half, tilt }), level.shape).toBe(true);
        expect(judge.fits({ yaw: yaw + half, tilt }), level.shape).toBe(true);
        if (level.axes === 2) {
          expect(judge.fits({ yaw, tilt: tilt + half }), level.shape).toBe(true);
          expect(judge.fits({ yaw, tilt: tilt - half }), level.shape).toBe(true);
        } else expect(tilt).toBe(0);
        expect(judge.fits(level.start), `${level.shape}: partenza`).toBe(false);
      }
  });

  it('con due assi le pose giuste sono poche: a caso non si vince', () => {
    for (const level of LEVELS.filter(({ axes }) => axes === 2)) {
      const judge = createJudge(level, false);
      let all = 0;
      let right = 0;
      for (let yaw = -175; yaw <= 180; yaw += 10)
        for (let tilt = -TILT_MAX; tilt <= TILT_MAX; tilt += 10) {
          all++;
          if (judge.fits({ yaw, tilt })) right++;
        }
      expect(right / all, level.shape).toBeLessThan(0.06);
    }
  });

  it('da tastiera, a passi di 6 e 2 gradi, la posa pensata si raggiunge esatta o quasi', () => {
    for (const level of LEVELS) {
      const judge = createJudge(level, false, solid(level.shape));
      const near = (from: number, to: number) => from + Math.round(wrap(to - from) / 2) * 2;
      const pose = {
        yaw: near(level.start.yaw, level.target.yaw),
        tilt: near(level.start.tilt, level.target.tilt),
      };
      expect(judge.fits(pose), level.shape).toBe(true);
    }
  });

  it('a livello vinto l’oggetto scivola dove l’ombra riempie la sagoma, anche da una posa gemella', () => {
    for (const level of LEVELS) {
      const judge = createJudge(level, false);
      // Appena dentro il margine: si arriva esatti.
      const edge = { yaw: level.target.yaw + level.slack * 0.8, tilt: level.target.tilt };
      expect(judge.off(settle(level, edge, judge.off)), level.shape).toBe(0);
      // Ogni posa buona trovata altrove nel giro non peggiora e non salta dall'altra parte.
      for (let yaw = -175; yaw <= 180; yaw += 5) {
        const pose = { yaw, tilt: level.target.tilt };
        if (!judge.fits(pose)) continue;
        const done = settle(level, pose, judge.off);
        expect(judge.off(done), `${level.shape} ${yaw}`).toBeLessThanOrEqual(judge.off(pose));
        expect(Math.abs(wrap(done.yaw - yaw)), `${level.shape} ${yaw}`).toBeLessThanOrEqual(level.slack * 3);
      }
    }
  });

  it('chi è fermo riceve l’asse più lontano', () => {
    const level = LEVELS[3]!;
    expect(worstAxis(level, { yaw: level.target.yaw, tilt: -40 })).toBe('tilt');
    expect(worstAxis(level, { yaw: -60, tilt: level.target.tilt })).toBe('yaw');
    expect(worstAxis(LEVELS[0]!, { yaw: -60, tilt: 0 })).toBe('yaw');
    expect(wrap(190)).toBe(-170);
    expect(wrap(-180)).toBe(180);
  });

  it('la lampada si trova solo facendo tutto il giro del tavolo, senza allontanarsi', () => {
    const at = (turn: number, radius: number) => [Math.sin(turn) * radius, Math.cos(turn) * radius] as const;
    const visited = new Set<number>();
    for (let i = 0; i < 7; i++)
      expect(tableLap(visited, ...at((i / 8) * Math.PI * 2 + 0.1, 1.5))).toBe(false);
    expect(tableLap(visited, ...at((7 / 8) * Math.PI * 2 + 0.1, 1.5))).toBe(true);
    // Uscendo si ricomincia.
    expect(tableLap(visited, 5, 0)).toBe(false);
    expect(visited.size).toBe(0);
  });
});
