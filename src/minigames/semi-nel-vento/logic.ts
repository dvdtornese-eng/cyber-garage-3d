// Semi nel vento: che cosa cade dall'albero, dove il vento lo porta e che cosa finisce nel cesto.
// Solo numeri: x in metri da sinistra a destra (0 = sotto il tronco), y l'altezza da terra, secondi.

import { seeded } from '../shell/random';

export type Kind = 'seed' | 'winged' | 'leaf';

export interface Level {
  /** Semi da avere nel cesto. */
  need: number;
  /** Semi che l'albero lascia cadere; al primo livello non finiscono. */
  seeds: number;
  /** Secondi fra un seme e il successivo. */
  gap: number;
  /** Ciò che c'è di nuovo, un livello alla volta: poi resta. */
  leaves: boolean;
  wind: boolean;
  /** Il vento cambia verso. */
  turns: boolean;
  /** Un seme su due ha le ali. */
  winged: boolean;
  /** Seme e foglia scendono insieme, uno di fianco all'altra. */
  pairs: boolean;
}

const level = (need: number, seeds: number, gap: number, news: number): Level => ({
  need,
  seeds,
  gap,
  leaves: news > 0,
  wind: news > 1,
  turns: news > 2,
  winged: news > 3,
  pairs: news > 4,
});

export const LEVELS: readonly Level[] = [
  level(5, Infinity, 1.7, 0),
  level(6, 9, 1.5, 1),
  level(7, 10, 1.5, 2),
  level(7, 10, 1.5, 3),
  level(7, 10, 1.5, 4),
  level(8, 12, 1.5, 5),
];

/** Metà del tratto in cui si muove il cesto. */
export const HALF = 1.35;
/** Di quanto, al più, si nasce oltre il tratto. */
export const EDGE = HALF + 0.35;
/** Da dove cadono e a che altezza è la bocca del cesto. */
export const TOP = 2.15;
export const MOUTH = 0.36;
/** Metà della bocca del cesto, contando la grossezza di ciò che cade. */
export const CATCH = 0.3;
/** Metri al secondo del cesto. */
export const SPEED = 2.8;
/** «Senza fretta»: l'albero va più piano, il cesto no. */
export const CALM = 0.7;
/** Di quanto scende al secondo ogni cosa, quanto la porta il vento e quanto dondola. */
export const AIR: Readonly<Record<Kind, { fall: number; drag: number; sway: number }>> = {
  seed: { fall: 0.8, drag: 1, sway: 0 },
  winged: { fall: 0.55, drag: 1.5, sway: 0.05 },
  leaf: { fall: 0.65, drag: 1.3, sway: 0.13 },
};
/** Il vento: metri al secondo, e i secondi di un giro completo quando cambia verso. */
const STEADY = 0.3;
const GUST = 0.42;
const PERIOD = 8;
/** Quando arriva al cesto la prima cosa. */
const FIRST = 2.8;
const SWING = 2.6;

export const fallTime = (kind: Kind): number => (TOP - MOUTH) / AIR[kind].fall;

export interface Item {
  kind: Kind;
  /** Quando si stacca e quando è all'altezza della bocca. */
  born: number;
  land: number;
  x0: number;
  phase: number;
  state: 'wait' | 'air' | 'in' | 'past';
}

export interface Caught {
  item: Item;
  /** Dentro il cesto, o passata di fianco. */
  in: boolean;
}

export interface Game {
  readonly rules: Level;
  readonly items: readonly Item[];
  /** Secondi dell'albero. */
  readonly time: number;
  readonly basket: number;
  /** Semi nel cesto. */
  readonly count: number;
  /** La fila più lunga di semi presi. */
  readonly best: number;
  /** Foglie finite nel cesto. */
  readonly dirty: number;
  readonly over: 'won' | 'lost' | null;
  wind(at: number): number;
  x(item: Item, at: number): number;
  y(item: Item, at: number): number;
  /** Avanza: il cesto va verso `target`. Torna ciò che è appena arrivato all'altezza della bocca. */
  step(delta: number, target: number): readonly Caught[];
}

export function createGame(at: number, calm: boolean, seed: number): Game {
  const rules = LEVELS[at]!;
  const random = seeded(seed);
  const between = (from: number, to: number) => from + random() * (to - from);
  const side = () => (random() < 0.5 ? -1 : 1);
  const way = side();
  const shift = between(0, Math.PI * 2);
  const omega = (Math.PI * 2) / PERIOD;

  const wind = (time: number): number =>
    !rules.wind ? 0 : rules.turns ? GUST * Math.sin(omega * time + shift) : STEADY * way;
  /** Metri percorsi dall'aria fra due momenti. */
  const blown = (from: number, to: number): number =>
    !rules.wind
      ? 0
      : rules.turns
        ? (GUST / omega) * (Math.cos(omega * from + shift) - Math.cos(omega * to + shift))
        : STEADY * way * (to - from);
  const drift = (kind: Kind, born: number, time: number, phase: number): number =>
    AIR[kind].drag * blown(born, time) +
    AIR[kind].sway * (Math.sin(SWING * (time - born) + phase) - Math.sin(phase));

  const items: Item[] = [];
  /** Fin dove può arrivare ciò che si stacca da sopra l'albero. */
  function reach(kind: Kind, land: number, phase: number): [number, number, number] {
    const moved = drift(kind, land - fallTime(kind), land, phase);
    return [Math.max(-HALF, moved - EDGE), Math.min(HALF, moved + EDGE), moved];
  }
  /** Fra i posti chiesti si prende quello che, arrivandoci, resta più lontano da `apart`. */
  function add(kind: Kind, land: number, wanted: readonly number[], apart = 0): number {
    const phase = between(0, Math.PI * 2);
    const [low, high, moved] = reach(kind, land, phase);
    const [x] = wanted
      .map((one) => Math.max(low, Math.min(high, one)))
      .sort((a, b) => Math.abs(b - apart) - Math.abs(a - apart)) as [number];
    items.push({ kind, born: land - fallTime(kind), land, x0: x - moved, phase, state: 'wait' });
    return x;
  }

  let made = 0;
  let last = 0;
  /** Il prossimo seme cade lontano dal precedente, ma sempre a portata. */
  function next(): number {
    const step = between(0.5, 1.3) * side();
    const wanted = Math.abs(last + step) > HALF ? last - step : last + step;
    return Math.max(-HALF, Math.min(HALF, wanted));
  }
  function grow(count: number): void {
    for (; made < count; made++) {
      const kind = rules.winged && made % 2 === 1 ? 'winged' : 'seed';
      const land = FIRST + made * rules.gap;
      const before = last;
      last = add(kind, land, [next()]);
      if (!rules.leaves) continue;
      if (rules.pairs && made % 2 === 0) {
        // Di fianco al seme, dalla parte dove c'è posto.
        const off = between(0.55, 0.7) * side();
        add('leaf', land, [last + off, last - off], last);
      } else if (made > 0 && (rules.pairs || made % 3 !== 2)) {
        // Prima del seme, dove si sta per andare o dove si è appena stati.
        add('leaf', land - rules.gap / 2, [(made % 2 ? last : before) + between(-0.08, 0.08)]);
      }
    }
  }
  grow(Number.isFinite(rules.seeds) ? rules.seeds : 12);

  let time = 0;
  let basket = 0;
  let count = 0;
  let row = 0;
  let best = 0;
  let dirty = 0;
  let over: Game['over'] = null;
  const arrived: Caught[] = [];
  const x = (item: Item, now: number) => item.x0 + drift(item.kind, item.born, now, item.phase);
  const y = (item: Item, now: number) => TOP - AIR[item.kind].fall * (now - item.born);

  return {
    rules,
    items,
    get time() {
      return time;
    },
    get basket() {
      return basket;
    },
    get count() {
      return count;
    },
    get best() {
      return best;
    },
    get dirty() {
      return dirty;
    },
    get over() {
      return over;
    },
    wind,
    x,
    y,
    step(delta, target) {
      arrived.length = 0;
      // A partita finita ciò che è in aria finisce di cadere, ma non conta più.
      if (over) {
        time += delta * (calm ? CALM : 1);
        return arrived;
      }
      const most = SPEED * delta;
      const goal = Math.max(-HALF, Math.min(HALF, target));
      basket += Math.max(-most, Math.min(most, goal - basket));
      time += delta * (calm ? CALM : 1);
      // Al primo livello i semi non finiscono.
      if (!Number.isFinite(rules.seeds) && time > FIRST + (made - 4) * rules.gap) grow(made + 4);
      let left = 0;
      for (const item of items) {
        if (item.state === 'wait' && time >= item.born) item.state = 'air';
        if (item.state === 'air' && time >= item.land) {
          const hit = Math.abs(x(item, item.land) - basket) <= CATCH;
          item.state = hit ? 'in' : 'past';
          if (item.kind === 'leaf') {
            if (hit) {
              dirty++;
              row = 0;
              count = Math.max(0, count - 1);
            }
          } else if (hit) {
            count++;
            best = Math.max(best, ++row);
          } else row = 0;
          arrived.push({ item, in: hit });
        }
        if (item.state === 'wait' || item.state === 'air') left++;
      }
      if (count >= rules.need) over = 'won';
      else if (!left) over = 'lost';
      return arrived;
    },
  };
}
