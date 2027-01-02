// Caccia al segnale: dove sta ciò che trasmette, quanto forte si sente e che cosa succede a dire «è qui».
// Solo numeri: pianta x, z in metri, direzioni come il giocatore (radianti, 0 = verso +Z).

import { seeded } from '../shell/random';

export type Point = readonly [x: number, z: number];

export interface Level {
  /** Fin dove si sente, in metri. */
  range: number;
  /** Tacche del misuratore. */
  notches: number;
  /** Disturbo: scarto tipico della forza, 0..1. */
  noise: number;
  /** Quanto è forte il rimbalzo sul muro (0 = nessuno). */
  echo: number;
  /** Ciò che si cerca sta sul robot delle consegne, e va con lui. */
  moves: boolean;
  /** C'è un secondo trasmettitore, che non è quello giusto. */
  decoy: boolean;
}

const level = (range: number, notches: number, noise = 0, echo = 0, moves = false, decoy = false): Level => ({
  range,
  notches,
  noise,
  echo,
  moves,
  decoy,
});

export const LEVELS: readonly Level[] = [
  level(45, 8),
  level(45, 8, 0.05),
  level(40, 7, 0.05, 0.35),
  level(40, 7, 0.06, 0.35, false, true),
  level(40, 7, 0.06, 0.3, true),
  level(36, 6, 0.07, 0.35, true, true),
];

/** A meno di tanti metri «è qui» vale. */
export const CATCH = 2.5;
/** Un nascondiglio sta almeno così lontano da dove si parte. */
export const FAR = 14;
/** La tacca resta ferma almeno tanto prima di cambiare. */
export const HOLD = 0.25;
/** «È qui» sbagliati che chiudono la partita, dal secondo livello. */
export const TRIES = 3;
/** Fin dove arriva il rimbalzo. */
const ECHO_RANGE = 60;

/** Quanto si sente `source` da `at` con l'antenna puntata verso `heading`: conta la distanza, molto l'angolo. */
export function strength(at: Point, heading: number, source: Point, range: number): number {
  const dx = source[0] - at[0];
  const dz = source[1] - at[1];
  const aim = Math.cos(Math.atan2(dx, dz) - heading);
  return Math.max(0, 1 - Math.hypot(dx, dz) / range) * (0.35 + 0.65 * Math.max(0, aim));
}

/** Da dove sembra arrivare il rimbalzo: un muro dalla parte opposta. */
export const mirror = ([x, z]: Point): Point => [x * 0.3 + (x > 0 ? -30 : 30), z];

const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export type Verdict =
  | { kind: 'found' }
  /** Si è sopra l'altro trasmettitore. */
  | { kind: 'decoy' }
  /** Ciò che si sente da qui è il muro. */
  | { kind: 'echo' }
  | { kind: 'far'; notches: number; total: number };

export interface HuntOptions {
  level: number;
  /** «Più lento»: senza disturbo. */
  calm: boolean;
  seed: number;
  /** I nascondigli veri: li dà chi conosce il posto. */
  spots: readonly Point[];
  start: Point;
  /** Dove sta il robot delle consegne, aggiornato da chi lo muove: nei livelli 5 e 6 si cerca lui. */
  rover?: Point;
}

/** Una partita. Il tempo passa solo con `step`: stesso seme e stessi passi, stessa partita. */
export function createHunt({ level: at, calm, seed, spots, start, rover }: HuntOptions) {
  const rules = LEVELS[at]!;
  const random = seeded(seed);
  const pick = (list: readonly Point[]) => list[Math.floor(random() * list.length)]!;
  /** Scarto a campana (Box-Muller). */
  const gauss = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());

  const away = spots.filter((spot) => distance(spot, start) >= FAR);
  const hide = away.length
    ? pick(away)
    : spots.reduce((best, spot) => (distance(spot, start) > distance(best, start) ? spot : best));
  const target: Point = rules.moves && rover ? rover : hide;
  // Il falso sta lontano da quello vero; di più se quello vero cammina.
  const apart = rules.moves ? FAR : FAR / 2;
  const others = spots.filter((spot) => distance(spot, target) >= apart);
  const decoy = rules.decoy && others.length ? pick(others) : null;

  let seconds = 0;
  let misses = 0;
  let notches = 0;
  /** Quanto manca prima che la tacca possa cambiare, e che il disturbo si rinnovi. */
  let hold = 0;
  let fresh = 0;
  let noise = 0;
  /** Colpi del ticchettio di chi si sente di più: due quello giusto, uno l'altro. */
  let beats: 1 | 2 = 2;

  function hear(from: Point, heading: number) {
    const direct = strength(from, heading, target, rules.range);
    const echo = rules.echo * strength(from, heading, mirror(target), ECHO_RANGE);
    const other = decoy ? strength(from, heading, decoy, rules.range) : 0;
    return { direct, echo, other };
  }

  return {
    rules,
    decoy,
    get target(): Point {
      return target;
    },
    get notches(): number {
      return notches;
    },
    get beats(): 1 | 2 {
      return beats;
    },
    get seconds(): number {
      return seconds;
    },
    get misses(): number {
      return misses;
    },
    /** Finiti i tentativi. Al primo livello non si conta niente. */
    get lost(): boolean {
      return at > 0 && misses >= TRIES;
    },
    step(delta: number, from: Point, heading: number): void {
      seconds += delta;
      if ((fresh -= delta) <= 0) {
        fresh = HOLD;
        noise = calm ? 0 : gauss() * rules.noise;
      }
      const { direct, echo, other } = hear(from, heading);
      beats = other > Math.max(direct, echo) ? 1 : 2;
      const raw = Math.round(Math.min(1, Math.max(0, Math.max(direct, echo, other) + noise)) * rules.notches);
      if ((hold -= delta) <= 0 && raw !== notches) {
        notches = raw;
        hold = HOLD;
      }
    },
    /** «È qui». */
    claim(from: Point, heading: number): Verdict {
      if (distance(from, target) <= CATCH) return { kind: 'found' };
      misses++;
      if (decoy && distance(from, decoy) <= CATCH) return { kind: 'decoy' };
      const { direct, echo, other } = hear(from, heading);
      if (echo > direct && echo > other) return { kind: 'echo' };
      return { kind: 'far', notches, total: rules.notches };
    },
  };
}
