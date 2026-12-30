import { describe, expect, it } from 'vitest';
import { SEATS } from '../../src/content/rooms/garage-break';
import type { GameContext, Vec3 } from '../../src/contracts';
import { signState } from '../../src/world/garage/rooms/break/sign';

function game(completed: boolean, where: Vec3 | null): GameContext {
  return {
    content: { npcs: new Map([['lina', {}]]) },
    save: { state: { activities: completed ? { 'vibe-coding': { completed: true } } : {} } },
    locate: () => where,
  } as unknown as GameContext;
}

describe('il cartello dell’area pausa', () => {
  const [x, y, z] = SEATS[0]!.host.position;

  it('è spento finché l’attività non è completata', () => {
    expect(signState(game(false, [x, y, z]))).toBe('off');
  });

  it('dice occupata se uno studente è seduto, libera altrimenti', () => {
    expect(signState(game(true, [x, 1.4, z]))).toBe('busy');
    expect(signState(game(true, [x + 3, y, z]))).toBe('free');
    expect(signState(game(true, null))).toBe('free');
  });
});
