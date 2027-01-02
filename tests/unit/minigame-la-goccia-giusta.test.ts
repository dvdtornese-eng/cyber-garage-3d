import { describe, expect, it } from 'vitest';
import {
  hold,
  inside,
  LEVELS,
  marks,
  sips,
  SIP,
  startRun,
  state,
  tick,
  under,
  type Run,
} from '../../src/minigames/la-goccia-giusta/logic';

const STEP = 1 / 60;
/** Oltre questo il livello è troppo lungo: i giochi nascosti durano circa un minuto. */
const MOST = 75;
const SEEDS = [0, 1];

/** Ciò che un giocatore vede: arriva alle sue dita con un ritardo. */
interface Seen {
  pot: number;
  /** Acqua del vaso sotto il braccio, misurata fra le due tacche (0 bassa, 1 alta). */
  at: number;
}

const look = (run: Run): Seen => {
  const pot = under(run);
  const [low, high] = marks(run);
  return { pot, at: pot < 0 ? 0 : (run.pots[pot]!.water - low) / (high - low) };
};

type Player = (seen: Seen, holding: boolean, time: number) => boolean;

/** Guarda il tubo: preme vicino alla tacca bassa, lascia verso la metà. */
const watcher =
  (from = 0.35, to = 0.48): Player =>
  (seen, holding) => {
    if (seen.pot < 0) return holding;
    return holding ? seen.at < to : seen.at < from;
  };

function play(level: number, player: Player, { delay = 0.2, calm = false, seed = 0 } = {}) {
  const run = startRun(level, seed, calm);
  const memory: Seen[] = [];
  let time = 0;
  let worst = 0;
  // Il primo tocco: prima la terra non beve.
  hold(run, true);
  while (state(run) === 'playing' && time < MOST) {
    memory.push(look(run));
    const seen = memory[Math.max(0, memory.length - 1 - Math.round(delay / STEP))]!;
    hold(run, player(seen, run.held, time));
    tick(run, STEP);
    for (const pot of run.pots) worst = Math.max(worst, pot.droop);
    time += STEP;
  }
  return { run, time, worst, result: state(run) };
}

describe('la goccia giusta', () => {
  it('ha sei livelli, e ognuno aggiunge una cosa sola', () => {
    expect(LEVELS).toHaveLength(6);
    const added = LEVELS.slice(1).map((rules, i) => {
      const before = LEVELS[i]!;
      return [
        i === 0 && rules.drink > before.drink && 'sole',
        !before.tail && rules.tail > 0 && 'gocce in ritardo',
        !before.drift && rules.drift > 0 && 'tacche che si muovono',
        before.pots === 1 && rules.pots === 2 && 'due vasi',
        !before.ramp && rules.ramp && 'getto che cresce',
      ].filter(Boolean);
    });
    expect(added).toEqual([
      ['sole'],
      ['gocce in ritardo'],
      ['tacche che si muovono'],
      ['due vasi'],
      ['getto che cresce'],
    ]);
  });

  it('chi guarda il tubo con 0,2 secondi di ritardo vince ogni livello, anche senza fretta', () => {
    for (let level = 0; level < LEVELS.length; level++)
      for (const calm of [false, true])
        for (const seed of SEEDS) {
          const { result, time, worst } = play(level, watcher(), { calm, seed });
          const where = `livello ${level + 1}, calma ${calm}, seme ${seed}`;
          expect(result, where).toBe('won');
          expect(time, where).toBeLessThan(60);
          expect(time, where).toBeGreaterThan(8);
          // Giocando così la pianta non crolla; solo l'ultimo livello ci va vicino.
          expect(worst, where).toBeLessThan(level === 5 ? 0.97 : 0.6);
        }
  });

  it('chi è più lento (0,35 secondi) vince lo stesso', () => {
    for (let level = 0; level < LEVELS.length; level++)
      for (const seed of SEEDS)
        expect(play(level, watcher(), { delay: 0.35, seed }).result, `livello ${level + 1}`).toBe('won');
  });

  it('il primo livello non si può perdere', () => {
    const players: Player[] = [() => false, () => true, (_, __, time) => time % 2 < 1];
    for (const player of players)
      for (const calm of [false, true]) expect(play(0, player, { calm }).result).not.toBe('lost');
  });

  it('dal secondo, chi tiene sempre premuto o non torna più a premere perde', () => {
    for (let level = 1; level < LEVELS.length; level++) {
      expect(play(level, () => true).result, `sempre, livello ${level + 1}`).toBe('lost');
      expect(play(level, (_, __, time) => time < 0.5).result, `mai, livello ${level + 1}`).toBe('lost');
    }
  });

  it('dal secondo, premere a ritmo senza guardare non basta', () => {
    for (let level = 1; level < LEVELS.length; level++)
      for (const every of [0.15, 0.4, 1, 2, 3])
        for (const seed of SEEDS) {
          const player: Player = (_, __, time) => time % (every * 2) < every;
          const { result } = play(level, player, { seed });
          expect(result, `livello ${level + 1}, ogni ${every}`).not.toBe('won');
        }
  });

  it('al secondo la terra beve di più: l’acqua cala prima', () => {
    const left = (level: number) => {
      const run = startRun(level, 0, false);
      hold(run, true);
      hold(run, false);
      run.pots[0]!.water = 0.6;
      for (let i = 0; i < 60; i++) tick(run, STEP);
      return run.pots[0]!.water;
    };
    expect(left(1)).toBeLessThan(left(0) - 0.03);
  });

  it('al terzo, dopo aver lasciato cadono ancora delle gocce', () => {
    const rise = (level: number) => {
      const run = startRun(level, 0, false);
      hold(run, true);
      for (let i = 0; i < 30; i++) tick(run, STEP);
      hold(run, false);
      let added = 0;
      for (let i = 0; i < 90; i++) {
        const before = run.pots[0]!.water;
        tick(run, STEP);
        added += Math.max(0, run.pots[0]!.water - before);
      }
      return added;
    };
    expect(rise(2)).toBeGreaterThan(rise(1) + 0.08);
  });

  it('al quarto le tacche si muovono, e restano dentro il tubo', () => {
    const run = startRun(3, 0, false);
    const lows: number[] = [];
    for (let time = 0; time < 12; time += 0.1) {
      run.time = time;
      const [low, high] = marks(run);
      expect(low).toBeGreaterThan(0.15);
      expect(high).toBeLessThan(0.9);
      lows.push(low);
    }
    expect(Math.max(...lows) - Math.min(...lows)).toBeGreaterThan(0.18);
  });

  it('al quinto il braccio passa da un vaso all’altro, e resta dov’è mentre si preme', () => {
    const run = startRun(4, 0, false);
    const visited = new Set<number>();
    for (let i = 0; i < 600; i++) {
      tick(run, STEP);
      visited.add(under(run));
    }
    expect([...visited].sort()).toEqual([-1, 0, 1]);
    hold(run, true);
    for (let i = 0; i < 60; i++) tick(run, STEP);
    const pot = under(run);
    expect(pot).toBeGreaterThanOrEqual(0);
    for (let i = 0; i < 120; i++) tick(run, STEP);
    expect(under(run)).toBe(pot);
  });

  it('al sesto, la stessa pressione lunga porta più acqua in coda che in testa', () => {
    const run = startRun(5, 0, false);
    hold(run, true);
    const amounts: number[] = [];
    for (let i = 0; i < 120; i++) {
      tick(run, STEP);
      const last = run.drops.at(-1);
      if (last) amounts.push(last.amount);
    }
    expect(amounts.at(-1)!).toBeGreaterThan(amounts[0]! * 2);
  });

  it('un solo vaso trascurato fa perdere, anche se l’altro sta benissimo', () => {
    const carer = watcher();
    const first: Player = (seen, holding, time) => (seen.pot === 0 ? carer(seen, holding, time) : false);
    expect(play(4, first).result).toBe('lost');
  });

  it('il conto cresce solo fra le tacche, e il record è il più lungo di fila', () => {
    const run = startRun(0, 0, false);
    hold(run, true);
    while (!inside(run, 0)) tick(run, STEP);
    expect(sips(run)).toBe(0);
    for (let i = 0; i < Math.ceil((SIP * 2) / STEP); i++) {
      hold(run, run.pots[0]!.water < 0.55);
      tick(run, STEP);
    }
    expect(sips(run)).toBe(2);
    expect(run.best).toBe(2);
  });

  it('la terra non beve finché non si è toccato, e lo stesso seme dà la stessa partita', () => {
    const run = startRun(1, 3, false);
    for (let i = 0; i < 600; i++) tick(run, STEP);
    expect(run.pots[0]).toEqual({ water: expect.closeTo(0.28), droop: 0 });
    expect(play(5, watcher(), { seed: 7 }).time).toBe(play(5, watcher(), { seed: 7 }).time);
  });
});
