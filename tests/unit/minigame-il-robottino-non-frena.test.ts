import { describe, expect, it } from 'vitest';
import {
  ROOMS,
  docked,
  floorOf,
  slide,
  solve,
  track,
  turned,
  type Floor,
  type Way,
} from '../../src/minigames/il-robottino-non-frena/logic';

const WAYS: readonly Way[] = [0, 1, 2, 3];

/** Tutti i punti in cui il robottino può trovarsi, con o senza batteria. */
function everywhere(floor: Floor): [at: number, battery: boolean][] {
  const seen = new Set<string>([`${floor.start} false`]);
  const queue: [number, boolean][] = [[floor.start, false]];
  for (let i = 0; i < queue.length; i++) {
    const [at, battery] = queue[i]!;
    if (docked(floor, at, battery)) continue;
    for (const way of WAYS) {
      const move = slide(floor, at, way, battery);
      const key = `${move.path.at(-1)} ${move.battery}`;
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push([move.path.at(-1)!, move.battery]);
    }
  }
  return queue;
}

describe('Il robottino non frena', () => {
  it('scivola finché qualcosa lo ferma, e il tappeto lo ferma', () => {
    const floor = floorOf(['S..#', '....', '.o.G']);
    expect(slide(floor, 0, 1, false)).toEqual({ path: [0, 1, 2], way: 1, battery: false, by: 'crate' });
    expect(slide(floor, 0, 2, false).by).toBe('wall');
    expect(slide(floor, 8, 1, false)).toEqual({ path: [8, 9], way: 1, battery: false, by: 'mat' });
    expect(slide(floor, 0, 0, false).path).toEqual([0]);
  });

  it('contro una sponda gira ad angolo retto e non ci entra dentro', () => {
    const floor = floorOf(['...', 'S./', '..G']);
    const move = slide(floor, 3, 1, false);
    expect(move.path).toEqual([3, 4, 5, 2]);
    expect(track(floor, move.path)).toEqual([
      [0, 1],
      [1, 1],
      [1.5, 1],
      [2, 0.5],
      [2, 0],
    ]);
    expect(slide(floorOf(['...', 'S.\\', '..G']), 3, 1, false).path).toEqual([3, 4, 5, 8]);
  });

  it('la batteria si prende passando, e senza non si ricarica', () => {
    const floor = floorOf(['S.bG']);
    expect(docked(floor, 3, false)).toBe(false);
    const move = slide(floor, 0, 1, false);
    expect(move.battery).toBe(true);
    expect(docked(floor, move.path.at(-1)!, move.battery)).toBe(true);
  });

  it('ogni stanza, anche allo specchio, si risolve da qualunque punto e non gira mai in tondo', () => {
    ROOMS.forEach((rooms, level) => {
      expect(rooms.length).toBe(3);
      for (const source of rooms)
        for (const across of [false, true])
          for (const over of [false, true]) {
            const floor = floorOf(turned(source, across, over));
            const name = `livello ${level + 1}: ${source.join(' ')}`;
            expect(new Set(source.map((row) => row.length)).size, name).toBe(1);
            expect(solve(floor)!.length, name).toBe(solve(floorOf(source))!.length);
            for (const [at, battery] of everywhere(floor)) {
              expect(solve(floor, at, battery), name).not.toBeNull();
              if (!docked(floor, at, battery))
                for (const way of WAYS) expect(slide(floor, at, way, battery).by, name).not.toBe('loop');
            }
          }
    });
  });

  it('si comincia con tre mosse e si arriva al massimo a otto', () => {
    const most = ROOMS.map((rooms) => Math.max(...rooms.map((room) => solve(floorOf(room))!.length)));
    expect(most[0]).toBe(3);
    expect([...most].sort((a, b) => a - b)).toEqual(most);
    expect(most.at(-1)).toBe(8);
  });
});
