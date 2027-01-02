import { describe, expect, it } from 'vitest';
import { BOARDS, mirrored } from '../../src/minigames/denti-in-fila/boards';
import {
  KINDS,
  TEETH,
  contact,
  fits,
  fixedOf,
  judge,
  loadOf,
  runTrain,
  settle,
  type Board,
  type Gear,
  type Kind,
} from '../../src/minigames/denti-in-fila/logic';
import { seeded } from '../../src/minigames/shell/random';

const gear = (x: number, y: number, kind: Kind): Gear => ({ at: [x, y], radii: KINDS[kind] });

/** Posa la soluzione scritta nei dati nell’ordine: la calamita fa il resto. */
function build(board: Board, upTo = board.answer.length): Gear[] {
  const placed: Gear[] = [];
  for (const [kind, x, y] of board.answer.slice(0, upTo)) {
    const at = settle([x, y], KINDS[kind], [...fixedOf(board), ...placed], board.bolts);
    expect(at, `${kind} ${x} ${y}`).not.toBeNull();
    placed.push({ at: at!, radii: KINDS[kind] });
  }
  return placed;
}

/** Chi prova a caso: accosta una ruota qualunque a una che gira, più o meno verso il carico. */
function wander(board: Board, random: () => number): boolean {
  const placed: Gear[] = [];
  const left = [...board.tray];
  while (left.length) {
    const { train, loads, done } = judge(board, placed);
    if (done || train.jam) return done;
    const all = [...fixedOf(board), ...placed];
    const radii = KINDS[left.splice(Math.floor(random() * left.length), 1)[0]!];
    const from = all[train.order[Math.floor(random() * train.order.length)]!]!;
    const goal = board.goals[loads.findIndex((load) => load !== 'up')]!;
    const layer = from.radii[0] ? 0 : 1;
    const angle = Math.atan2(goal.at[1] - from.at[1], goal.at[0] - from.at[0]) + (random() - 0.5) * 2.4;
    const far = from.radii[layer] + radii[layer];
    const at = settle(
      [from.at[0] + Math.cos(angle) * far, from.at[1] + Math.sin(angle) * far],
      radii,
      all,
      board.bolts,
    );
    if (at) placed.push({ at, radii });
  }
  return judge(board, placed).done;
}

describe('Denti in fila', () => {
  it('chi è toccato gira al contrario, e più piano se è più grande', () => {
    const { turns, jam } = runTrain([gear(0, 0, 'small'), gear(3, 0, 'medium'), gear(8, 0, 'large')]);
    expect(turns.map((turn) => +turn.toFixed(3))).toEqual([1, -0.5, 0.333]);
    expect(jam).toBeNull();
    // Tre in cerchio, a triangolo: si bloccano.
    const ring = [gear(2, 2, 'medium'), gear(6, 2, 'medium')];
    const top = settle([4, 5.2], KINDS.medium, ring, [])!;
    expect(runTrain([...ring, { at: top, radii: KINDS.medium }]).jam).not.toBeNull();
  });

  it('la doppia rallenta: la grande riceve, la piccola spinge il carico pesante', () => {
    const goal = { at: [8, 0] as const, radii: [0, 3] as const, way: 1 as const, slow: 6 };
    const { turns } = runTrain([gear(0, 0, 'small'), goal, gear(4, 0, 'double')]);
    expect(turns[1]).toBeCloseTo(1 / 9);
    expect(loadOf(goal, turns[1]!)).toBe('up');
    expect(loadOf(goal, 1 / 3)).toBe('heavy');
    expect(loadOf(goal, -1 / 9)).toBe('back');
  });

  it('la calamita accosta i denti e non copre niente', () => {
    const fixed = [gear(4, 4, 'medium')];
    const at = settle([7.4, 4.2], KINDS.small, fixed, [])!;
    expect(contact({ at, radii: KINDS.small }, fixed[0]!)).toEqual({ mesh: 0, clash: false });
    expect(settle([4, 4.3], KINDS.large, fixed, [])).toBeNull();
    expect(settle([12, 4], KINDS.small, fixed, [[12, 4]])).toBeNull();
    expect(settle([12, 4], KINDS.small, fixed, [])).toEqual([12, 4]);
  });

  it('ogni pannello, anche allo specchio, ha la sua soluzione e non si vince prima', () => {
    BOARDS.forEach((boards, level) => {
      expect(boards.length).toBe(3);
      for (const source of boards)
        for (const [across, over] of [
          [false, false],
          [true, false],
          [false, true],
          [true, true],
        ] as const) {
          const board = mirrored(source, across, over);
          const fixed = fixedOf(board);
          fixed.forEach((one, i) =>
            expect(
              fits(
                one,
                fixed.filter((_, j) => j !== i),
                board.bolts,
              ),
            ).toBe(true),
          );
          const left = [...board.tray];
          for (const [kind] of board.answer) expect(left.splice(left.indexOf(kind), 1)).toEqual([kind]);
          expect(judge(board, build(board)).done, `livello ${level + 1}`).toBe(true);
          for (let n = 0; n < board.answer.length; n++)
            expect(judge(board, build(board, n)).done).toBe(false);
        }
    });
  });

  it('anche chi va a caso prima o poi ci riesce, e i primi livelli sono i più facili', () => {
    const rate = BOARDS.map((boards, level) => {
      let wins = 0;
      const random = seeded(level + 1);
      for (let i = 0; i < 1500; i++) wins += Number(wander(boards[i % 3]!, random));
      return wins / 1500;
    });
    expect(Math.min(...rate), rate.join(' ')).toBeGreaterThan(0.001);
    expect(rate[0]).toBeGreaterThan(0.12);
    expect(rate[0]).toBeGreaterThan(rate[1]!);
    expect(rate[1]).toBeGreaterThan(rate[2]!);
  });

  it('i denti di due ruote che si toccano sono grandi uguali', () => {
    for (const radii of Object.values(KINDS)) for (const r of radii) expect((r * TEETH) % 8).toBe(0);
  });
});
