// I componenti arrivano sul loro nastro di carta: due fasce sono due cifre, la terza dice quanti zeri. Qui si decide che
// cosa passa e che cosa si chiede.

export const COLORS = [
  '#17130f',
  '#7b4420',
  '#d6281b',
  '#ff8417',
  '#ffdb24',
  '#2e9d3b',
  '#2459d8',
  '#8b3dc2',
  '#808a94',
  '#f7f5ef',
] as const;

/** Lo spazio fra due componenti, e da dove a dove si vedono. */
export const GAP = 0.3;
export const EDGE = 1.35;
export const MANY = Math.ceil((EDGE * 2) / GAP) + 1;

export interface Level {
  /** C'è la terza fascia, quella degli zeri? E quanti al massimo. */
  zeros: number;
  /** Metri al secondo. */
  speed: number;
  goal: number;
  /** Quanti sbagli si possono fare. */
  slips: number;
  /** Il biglietto mostra anche i colori. */
  shown?: boolean;
  /** Passano quelli che si confondono: cifre scambiate, uno zero in più. */
  alike?: boolean;
  /** Sul cartello mancano i numeri dispari. */
  torn?: boolean;
}

export const LEVELS: readonly Level[] = [
  { zeros: 0, speed: 0.13, goal: 4, slips: 99, shown: true },
  { zeros: 0, speed: 0.14, goal: 5, slips: 4 },
  { zeros: 3, speed: 0.14, goal: 5, slips: 4 },
  { zeros: 3, speed: 0.15, goal: 5, slips: 4, alike: true },
  { zeros: 4, speed: 0.24, goal: 6, slips: 4, alike: true },
  { zeros: 4, speed: 0.17, goal: 6, slips: 4, alike: true, torn: true },
];

/** Due cifre e quanti zeri: 47 con 2 zeri fa 4700. */
export interface Part {
  digits: number;
  zeros: number;
}

export const worth = ({ digits, zeros }: Part): number => digits * 10 ** zeros;
export const same = (a: Part, b: Part): boolean => a.digits === b.digits && a.zeros === b.zeros;

/** I colori di un componente, come numeri da 0 a 9. Senza la terza fascia quando il livello non la usa. */
export const bandsOf = (part: Part, level: Level): number[] =>
  level.zeros
    ? [Math.floor(part.digits / 10), part.digits % 10, part.zeros]
    : [Math.floor(part.digits / 10), part.digits % 10];

/** «4 700» e non «4700»: i gruppi da tre si leggono meglio. */
export const spell = (value: number): string => String(value).replace(/\B(?=(\d{3})+$)/g, ' ');

export const anyPart = (level: Level, random: () => number): Part => ({
  digits: 10 + Math.floor(random() * 90),
  zeros: level.zeros ? 1 + Math.floor(random() * level.zeros) : 0,
});

/** Uno che somiglia a quello chiesto: cifre scambiate, una cifra accanto, oppure uno zero in più o in meno. */
function lookalike(wanted: Part, level: Level, random: () => number): Part {
  const [tens, ones] = [Math.floor(wanted.digits / 10), wanted.digits % 10];
  const kind = Math.floor(random() * 3);
  if (kind === 0 && ones && ones !== tens) return { digits: ones * 10 + tens, zeros: wanted.zeros };
  if (kind === 1 && level.zeros)
    return {
      digits: wanted.digits,
      zeros: wanted.zeros === level.zeros ? wanted.zeros - 1 : wanted.zeros + 1,
    };
  return { digits: tens * 10 + ((ones + 1 + Math.floor(random() * 8)) % 10), zeros: wanted.zeros };
}

export interface Feed {
  level: Level;
  wanted: Part;
  /** Da quanti componenti non passa quello chiesto. */
  since: number;
  random: () => number;
}

export const startFeed = (level: Level, random: () => number): Feed => ({
  level,
  wanted: anyPart(level, random),
  since: 1,
  random,
});

/** Il prossimo componente sul nastro: quello chiesto passa almeno una volta ogni quattro. */
export function nextPart(feed: Feed): Part {
  const { level, wanted, random } = feed;
  if (feed.since >= 3 || random() < 0.16) {
    feed.since = 0;
    return { ...wanted };
  }
  feed.since += 1;
  for (;;) {
    const part = level.alike && random() < 0.6 ? lookalike(wanted, level, random) : anyPart(level, random);
    if (!same(part, wanted)) return part;
  }
}

/** Il prossimo biglietto, diverso da quello di prima. Se un componente in vista va bene, qualche volta si chiede quello. */
export function nextWanted(feed: Feed, seen: readonly Part[]): void {
  const fresh = seen.filter((part) => !same(part, feed.wanted));
  const pick = fresh.length && feed.random() < 0.5 ? fresh[Math.floor(feed.random() * fresh.length)]! : null;
  let next = pick ?? anyPart(feed.level, feed.random);
  while (same(next, feed.wanted)) next = anyPart(feed.level, feed.random);
  feed.wanted = { ...next };
  feed.since = pick ? 1 : 3;
}
