import { describe, expect, it } from 'vitest';
import {
  HALF,
  INFECTED,
  LEVELS,
  OFF,
  OK,
  announced,
  createGame,
  healthy,
  isOver,
  place,
  pull,
  score,
  why,
  won,
  type Game,
  type Planned,
} from '../../src/minigames/tieni-acceso-il-garage/logic';
import { seeded } from '../../src/minigames/shell/random';

type Player = 'caso' | 'attento' | 'esperto';

/** I giocatori della scheda (prova-tieni-acceso.py), con le sole mosse che il livello concede. */
function choose(game: Game, player: Player, random: () => number): Planned[] {
  const { moves, services } = game.rules;
  const doors = game.state.map((_, i) => i);
  if (player === 'caso')
    return [0, 1].map(() => ({
      move: moves[Math.floor(random() * moves.length)]!,
      at: Math.floor(random() * services),
    }));
  const wanted: Planned[] = announced(game)
    .filter(({ at }) => game.shield[at] === 0 && (game.state[at] === OK || game.state[at] === INFECTED))
    .map(({ at }) => ({ move: 'scudo', at }));
  for (const at of doors) if (game.state[at] === INFECTED) wanted.push({ move: 'rimetti', at });
  for (const at of doors)
    if (game.state[at] === OFF || game.state[at] === HALF) wanted.push({ move: 'rimetti', at });
  if (player === 'esperto' && moves.includes('copia'))
    for (const at of doors) if (!game.copy[at] && game.state[at] === OK) wanted.push({ move: 'copia', at });
  // Ogni tanto si dimentica di qualcosa.
  const forget = player === 'attento' ? 0.12 : 0.03;
  return wanted.filter(() => random() > forget).slice(0, 2);
}

function play(level: number, seed: number, player: Player): Game {
  const random = seeded(seed * 7919 + level);
  const game = createGame(level, seed, false);
  while (!isOver(game)) {
    for (const { move, at } of choose(game, player, random)) place(game, move, at);
    pull(game);
  }
  return game;
}

const rate = (level: number, player: Player, games = 1000) => {
  let wins = 0;
  for (let n = 0; n < games; n++) wins += Number(won(play(level, n * 13 + 5, player)));
  return (wins / games) * 100;
};

describe('Tieni acceso il Garage', () => {
  it('i livelli sono quelli della scheda, e le mosse arrivano un poco alla volta', () => {
    expect(LEVELS.map((l) => [l.services, l.turns, l.attacks, l.need])).toEqual([
      [3, 5, 1, 2],
      [4, 6, 1.3, 3],
      [4, 7, 1.7, 3],
      [5, 7, 2, 4],
      [5, 8, 2.3, 4],
      [5, 9, 2.6, 4],
    ]);
    expect(LEVELS.map((l) => l.moves.length)).toEqual([2, 2, 3, 4, 4, 4]);
    expect(LEVELS.map((l) => l.kinds.length)).toEqual([1, 2, 3, 3, 4, 4]);
  });

  it('i giocatori simulati ritrovano i numeri della scheda', { timeout: 60_000 }, () => {
    // Percentuali di vittoria del programma di prova, sei livelli.
    const attento = [98, 96, 92, 80, 70, 59];
    const esperto = [100, 100, 99, 96, 90, 77];
    LEVELS.forEach((rules, level) => {
      const careful = rate(level, 'attento');
      const expert = rate(level, 'esperto');
      expect(Math.abs(careful - attento[level]!), `attento, livello ${level + 1}`).toBeLessThan(6);
      if (rules.moves.includes('copia'))
        expect(Math.abs(expert - esperto[level]!), `esperto, livello ${level + 1}`).toBeLessThan(6);
      else expect(expert).toBeGreaterThanOrEqual(careful - 2);
      // A caso si vince solo nei primi due livelli, dove si impara: poi quasi mai.
      const luck = [45, 15, 2, 1, 1, 1][level]!;
      expect(rate(level, 'caso'), `caso, livello ${level + 1}`).toBeLessThan(luck);
    });
  });

  it('lo stesso seme dà la stessa partita, senza due attacchi sullo stesso sportello', () => {
    expect(createGame(5, 42, false)).toEqual(createGame(5, 42, false));
    for (let seed = 1; seed <= 200; seed++)
      LEVELS.forEach((rules, level) => {
        for (const wave of createGame(level, seed, false).waves) {
          expect(new Set(wave.map((hit) => hit.at)).size).toBe(wave.length);
          expect(wave.length).toBeGreaterThanOrEqual(Math.floor(rules.attacks));
          for (const hit of wave) expect(rules.kinds).toContain(hit.kind);
        }
      });
  });

  /** Una partita del livello dato con gli attacchi scritti a mano. */
  const scripted = (level: number, waves: Game['waves'], calm = false): Game => ({
    ...createGame(level, 1, calm),
    waves: Array.from({ length: LEVELS[level]!.turns }, (_, i) => waves[i] ?? []),
  });

  it('si cambia idea prima della leva; «Più lento» dà tre mosse', () => {
    const game = scripted(3, []);
    expect(place(game, 'scudo', 0)).toBe('placed');
    expect(place(game, 'scudo', 0)).toBe('removed');
    expect(place(game, 'rimetti', 0)).toBe('no');
    place(game, 'scudo', 0);
    place(game, 'copia', 1);
    expect(place(game, 'stacca', 2)).toBe('full');
    const calm = scripted(3, [], true);
    for (const at of [0, 1, 2]) expect(place(calm, 'scudo', at)).toBe('placed');
    expect(place(scripted(0, []), 'copia', 0)).toBe('no');
  });

  it('lo scudo dura due turni; «Stacca» solo uno', () => {
    const attack = [{ kind: 'password', at: 0 } as const];
    const game = scripted(2, [attack, attack, attack]);
    place(game, 'scudo', 0);
    expect(pull(game)!.stopped).toEqual([0]);
    expect(pull(game)!.stopped).toEqual([0]);
    expect(pull(game)!.off).toEqual([0]);
    const cut = scripted(2, [attack, attack]);
    place(cut, 'stacca', 0);
    pull(cut);
    expect(cut.state[0]).toBe(OK);
    pull(cut);
    expect(cut.state[0]).toBe(OFF);
  });

  it('senza copia si riaccende in due turni, con la copia in uno', () => {
    const attack = [{ kind: 'password', at: 1 } as const];
    const slow = scripted(3, [attack]);
    pull(slow);
    place(slow, 'rimetti', 1);
    pull(slow);
    expect(slow.state[1]).toBe(HALF);
    place(slow, 'rimetti', 1);
    pull(slow);
    expect(slow.state[1]).toBe(OK);
    const fast = scripted(3, [[], attack]);
    place(fast, 'copia', 1);
    pull(fast);
    pull(fast);
    place(fast, 'rimetti', 1);
    pull(fast);
    expect(fast.state[1]).toBe(OK);
    expect(fast.copy[1]).toBe(false);
    expect(fast.revived).toBe(1);
  });

  it('l’infezione passa al vicino a destra, e chi perde legge da dove è partita', () => {
    const game = scripted(2, [[{ kind: 'contagio', at: 3 }]]);
    pull(game);
    expect(game.state).toEqual([OK, OK, OK, INFECTED]);
    pull(game);
    expect(game.state).toEqual([INFECTED, OK, OK, INFECTED]);
    while (!isOver(game)) pull(game);
    expect(won(game)).toBe(false);
    expect(why(game)).toMatchObject({ kind: 'spread', at: 3 });
    expect(pull(game)).toBeNull();
  });

  it('il record: prima i servizi sani, poi le mosse risparmiate', () => {
    const game = scripted(0, []);
    while (!isOver(game)) pull(game);
    expect(healthy(game)).toBe(3);
    expect(score(game)).toBe(310);
  });
});
