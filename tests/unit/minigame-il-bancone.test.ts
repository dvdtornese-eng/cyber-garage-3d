import { describe, expect, it } from 'vitest';
import {
  BURN,
  KINDS,
  LEVELS,
  TIMES,
  failed,
  open,
  openBar,
  ordersOf,
  over,
  press,
  step,
  wanting,
  type Level,
} from '../../src/minigames/il-bancone/logic';
import { seeded } from '../../src/minigames/shell/random';

/**
 * Una partita simulata: `hands` secondi fra un gesto e l'altro. Chi fa una cosa per volta aspetta la macchina prima di
 * toccarne un'altra; chi è capace le tiene tutte al lavoro, le lente per prime.
 */
function play(level: Level, seed: number, hands: number, oneByOne: boolean) {
  const bar = openBar(level, seeded(seed));
  let [time, rest] = [0, hands];
  for (; !over(bar) && !failed(bar) && time < 400; time += 0.05) {
    step(bar, 0.05, () => {});
    rest -= 0.05;
    if (rest > 0) continue;
    const working = bar.posts.findIndex(({ state }) => state === 'busy' || state === 'ready');
    const act = (kind: number) => {
      press(bar, kind);
      rest = hands;
    };
    const burnt = bar.posts.findIndex(({ state }) => state === 'burnt');
    const give = KINDS.findIndex(
      (_, kind) => (bar.posts[kind]!.state === 'ready' || !TIMES[kind]) && wanting(bar, kind),
    );
    if (burnt >= 0) act(burnt);
    else if (give >= 0) act(give);
    else if (!oneByOne || working < 0) {
      const begin = [3, 1, 2].find((kind) => bar.posts[kind]!.state === 'idle' && open(bar, kind) > 0);
      if (begin !== undefined) act(begin);
    }
  }
  return { won: over(bar) && !failed(bar), time, gone: bar.gone };
}
const wins = (level: Level, hands: number, oneByOne: boolean) => {
  let won = 0;
  for (let seed = 1; seed <= 100; seed++) if (play(level, seed, hands, oneByOne).won) won += 1;
  return won;
};

describe('Il bancone', () => {
  it('ognuno chiede da una a tre cose diverse, solo fra quelle del livello', () => {
    for (const level of LEVELS)
      for (let seed = 1; seed < 60; seed++) {
        const orders = ordersOf(level, seeded(seed));
        expect(orders).toHaveLength(level.guests);
        for (const wants of orders) {
          expect(wants.length).toBeGreaterThan(0);
          expect(wants.length).toBeLessThanOrEqual(level.most);
          expect(new Set(wants).size).toBe(wants.length);
          expect(wants.every((kind) => level.kinds.includes(kind))).toBe(true);
        }
      }
  });

  it('una macchina parte, finisce, e il toast dimenticato si brucia', () => {
    const bar = openBar(LEVELS[3]!, seeded(4));
    step(bar, 0.5, () => {});
    expect(press(bar, 3).kind).toBe('start');
    expect(press(bar, 3).kind).toBe('busy');
    const heard: string[] = [];
    for (let i = 0; i < 20 * (TIMES[3] + BURN + 1); i++) step(bar, 0.05, ({ kind }) => heard.push(kind));
    expect(heard.filter((kind) => kind === 'ready' || kind === 'burnt')).toEqual(['ready', 'burnt']);
    expect(press(bar, 3).kind).toBe('clear');
    expect(bar.posts[3]!.state).toBe('idle');
  });

  it('chi è calmo ma ne fa partire più d’una vince sempre; una per volta basta solo all’inizio', () => {
    expect(wins(LEVELS[0]!, 3, true)).toBe(100);
    expect(wins(LEVELS[1]!, 2, true)).toBe(100);
    for (const level of LEVELS.slice(0, 5)) expect(wins(level, 1.6, false)).toBe(100);
    expect(wins(LEVELS[5]!, 1.2, false)).toBe(100);
    expect(wins(LEVELS[5]!, 1.6, true)).toBeLessThan(40);
  });
});
