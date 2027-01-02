import { describe, expect, it } from 'vitest';
import {
  CHECKS,
  decide,
  fault,
  fields,
  HURRY,
  LEVELS,
  makeTurn,
  PEOPLE,
  startRun,
  state,
  type Arrival,
  type Check,
  type Turn,
} from '../../src/minigames/chi-passa/logic';
import { drawList, nameOf } from '../../src/minigames/chi-passa/papers';
import { seeded } from '../../src/minigames/shell/random';

/** Le cose scritte che non tornano, una per controllo del livello: chi gioca le confronta una per una. */
function written(turn: Turn, arrival: Arrival): Record<Check, boolean> {
  const row = turn.list.find((permit) => permit.who === arrival.who);
  return {
    name: !row,
    day: arrival.day !== turn.day,
    hour: !!row && !(row.from <= turn.hour && turn.hour < row.to),
    room: !!row && arrival.room !== row.room,
    single: arrival.companion !== null,
  };
}

/**
 * Un turno giocato da chi ha i limiti di una persona, con i numeri della scheda: legge, confronta una cosa
 * alla volta, a volte non vede o sbaglia leva, e se il tempo sta per scadere tira a indovinare.
 */
function play(level: number, seed: number) {
  const random = seeded(seed * 2654435761 + level);
  const between = (a: number, b: number) => a + random() * (b - a);
  const rules = LEVELS[level]!;
  const turn = makeTurn(level, seed);
  const run = startRun(turn);
  const reading = between(0.35, 0.6);
  const pace = between(0.8, 1.3);
  while (state(run) === 'on') {
    const arrival = turn.arrivals[run.at]!;
    const wrong = written(turn, arrival);
    let time = reading;
    let found = false;
    const order = CHECKS.slice(0, rules.checks)
      .map((check) => ({ check, at: random() }))
      .sort((a, b) => a.at - b.at);
    for (const { check } of order) {
      time += pace * between(0.7, 1.4);
      if (random() < (wrong[check] ? 0.95 : 0.008)) {
        found = true;
        break;
      }
    }
    let open = !found;
    // Chi ha fretta a volte riesce a farsi passare la fretta addosso.
    const right = open === !CHECKS.slice(0, rules.checks).some((check) => wrong[check]);
    if (arrival.hurried && right && random() < 0.06) open = !open;
    if (random() < 0.01) open = !open;
    const limit = rules.patience * (arrival.hurried ? HURRY : 1);
    // Con la tacca agli sgoccioli si tira lo stesso, a indovinare: meglio che lasciar scadere.
    decide(run, limit && time > limit ? random() < 0.5 : open);
  }
  return { won: state(run) === 'won', run };
}

describe('Chi passa?', () => {
  it('ha i numeri della scheda', () => {
    expect(LEVELS.map((l) => [l.people, l.checks, l.patience, l.allowed, l.hurried, l.pairs])).toEqual([
      [6, 1, 0, Infinity, 0, 0],
      [8, 2, 8, 1, 0, 0],
      [8, 3, 8, 1, 0, 0],
      [9, 4, 9, 1, 0, 0],
      [10, 4, 9, 1, 3, 0],
      [12, 5, 9, 1, 3, 2],
    ]);
  });

  it('l’elenco mostra le cose confrontate nell’ordine: nome, giorno, ora, stanza', () => {
    expect(fields(5)).toEqual(['name', 'day', 'hour', 'room']);
    const turn = makeTurn(3, 4);
    const written: [string, number][] = [];
    const paper = {
      fillText: (text: string, x: number) => written.push([text, x]),
      fillRect() {},
    } as unknown as CanvasRenderingContext2D;
    const words = (key: string) => key;
    drawList(paper, turn, words);
    const at = (text: string) => written.find(([word]) => word === text)![1];
    const across = ['mg-chi.name', 'mg-chi.valid', 'mg-chi.hours', 'mg-chi.where'].map(at);
    expect(across).toEqual([...across].sort((a, b) => a - b));
    // Il giorno sta nella sua colonna, non sopra il nome.
    expect(at(`mg-chi.day.${turn.day}`.slice(0, 3))).toBe(across[1]);
    expect(at(nameOf(words, turn.list[0]!.who))).toBe(across[0]);
  });

  it('metà va fermata, per una cosa sola di quelle che il livello controlla', () => {
    LEVELS.forEach((rules, level) => {
      for (let seed = 1; seed <= 200; seed++) {
        const turn = makeTurn(level, seed);
        expect(turn.arrivals).toHaveLength(rules.people);
        expect(turn.arrivals.filter((a) => a.hurried)).toHaveLength(rules.hurried);
        expect(turn.arrivals.filter((a) => a.companion !== null)).toHaveLength(rules.pairs);
        const faults = turn.arrivals.map((a) => fault(turn, a));
        expect(faults.filter(Boolean)).toHaveLength(Math.floor(rules.people / 2));
        turn.arrivals.forEach((arrival, i) => {
          const wrong = CHECKS.slice(0, rules.checks).filter((check) => written(turn, arrival)[check]);
          expect(wrong).toEqual(faults[i] ? [faults[i]] : []);
        });
        const everyone = turn.arrivals.flatMap((a) =>
          a.companion === null ? [a.who] : [a.who, a.companion],
        );
        expect(new Set(everyone).size).toBe(everyone.length);
        expect(new Set(turn.list.map((row) => row.who)).size).toBe(turn.list.length);
        expect(turn.list.length).toBeGreaterThanOrEqual(6);
      }
    });
  });

  it('chi è non conta: ognuno passa o si ferma più o meno lo stesso numero di volte', () => {
    const seen = Array.from({ length: PEOPLE }, () => [0, 0]);
    for (let seed = 1; seed <= 3000; seed++) {
      const turn = makeTurn(seed % 6, seed);
      for (const arrival of turn.arrivals) {
        const count = seen[arrival.who]!;
        count[0]! += fault(turn, arrival) ? 1 : 0;
        count[1]! += 1;
      }
    }
    for (const [stopped, all] of seen) expect(Math.abs(stopped! / all! - 0.5)).toBeLessThan(0.06);
  });

  it('lo stesso seme dà lo stesso turno', () => {
    expect(makeTurn(5, 7)).toEqual(makeTurn(5, 7));
    expect(makeTurn(5, 7)).not.toEqual(makeTurn(5, 8));
  });

  it('il tempo scaduto conta un errore e lascia la persona in attesa', () => {
    const run = startRun(makeTurn(1, 3));
    expect(decide(run, null).right).toBe(false);
    expect([run.errors, run.waiting, run.entered, run.at]).toEqual([1, 1, 0, 1]);
    expect(state(run)).toBe('on');
    decide(run, null);
    expect(state(run)).toBe('lost');
  });

  it('chi gioca da persona vince tutti e sei i livelli', () => {
    // Al primo colpo e entro tre, come nella prova dei numeri: dal 100 % al 64 %, e dal 95 % in su.
    const first = [1, 0.96, 0.95, 0.94, 0.82, 0.64];
    LEVELS.forEach((_, level) => {
      let once = 0;
      let thrice = 0;
      const games = 2000;
      for (let seed = 1; seed <= games; seed++) {
        const won = play(level, seed).won;
        once += Number(won);
        thrice += Number(won || play(level, seed + games).won || play(level, seed + games * 2).won);
      }
      expect(once / games, `livello ${level + 1}`).toBeGreaterThan(first[level]! - 0.04);
      expect(thrice / games, `livello ${level + 1}`).toBeGreaterThanOrEqual(0.95);
    });
  });
});
