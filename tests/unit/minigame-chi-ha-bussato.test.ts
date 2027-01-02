import { describe, expect, it } from 'vitest';
import {
  createGame,
  current,
  decide,
  HOUSE,
  isOver,
  judge,
  LEVELS,
  openPorts,
  reason,
  worst,
  type Packet,
} from '../../src/minigames/chi-ha-bussato/logic';

const packet = (extra: Partial<Packet> = {}): Packet => ({
  badge: HOUSE,
  port: 443,
  invited: true,
  listed: false,
  tech: false,
  ...extra,
});

describe('Chi ha bussato?', () => {
  it('vince la prima regola che si applica, e chi non è previsto resta fuori', () => {
    const { rules, open } = LEVELS[5]!;
    expect(judge(rules, packet({ tech: true, invited: false, badge: null, port: 23 }), open).enters).toBe(
      true,
    );
    expect(judge(rules, packet({ tech: true, listed: true }), open)).toEqual({ enters: false, rule: 0 });
    expect(judge(LEVELS[4]!.rules, packet({ invited: false }), open).enters).toBe(false);
    expect(judge(rules, packet({ badge: 'CAZA' }), open)).toEqual({ enters: false, rule: -1 });
    expect(reason(rules, packet({ badge: 'CAZA' }), open)).toBe('fake');
    expect(reason(rules, packet({ port: 23 }), open)).toBe('port');
    expect(reason(rules, packet({ badge: null }), open)).toBe('nobadge');
  });

  it('ogni livello ha metà che entra e metà no, e rispondendo giusto si arriva in fondo', () => {
    LEVELS.forEach((level, at) => {
      for (const seed of [1, 7, 99, 1234]) {
        const game = createGame(at, seed);
        let inside = 0;
        while (!isOver(game)) {
          const enters = judge(level.rules, current(game)!, openPorts(game)).enters;
          if (enters) inside++;
          expect(decide(game, enters).right).toBe(true);
        }
        expect(inside).toBe(level.packets / 2);
        expect(game.best).toBe(level.packets);
      }
    });
  });

  it('a metà del quarto livello cambiano le porte', () => {
    const game = createGame(3, 5);
    expect(openPorts(game)).toEqual([80, 443]);
    game.index = 7;
    expect(openPorts(game)).toEqual([22, 443]);
  });

  it('al terzo errore è finita, e il consiglio guarda lo sbaglio più frequente', () => {
    const game = createGame(2, 3);
    decide(game, null);
    decide(game, null);
    expect(isOver(game)).toBe(false);
    decide(game, null);
    expect(isOver(game)).toBe(true);
    expect(worst(game)).toBe('late');
  });

  it('al primo livello non si perde: niente tempo, e la scatola sbagliata resta alla porta', () => {
    expect(LEVELS.slice(0, 2).map((level) => level.seconds)).toEqual([0, 0]);
    const game = createGame(0, 3);
    const box = current(game);
    const enters = judge(LEVELS[0]!.rules, box!, openPorts(game)).enters;
    for (let i = 0; i < 5; i++) expect(decide(game, !enters).right).toBe(false);
    expect([isOver(game), game.errors, current(game)]).toEqual([false, 0, box]);
    expect(decide(game, enters).right).toBe(true);
    // Una scatola ripresa non conta nella fila di quelle giuste.
    expect([game.index, game.best]).toEqual([1, 0]);
  });

  it('l’ultimo livello ha tre regole', () => {
    expect(LEVELS[5]!.rules).toHaveLength(3);
  });
});
