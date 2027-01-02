// Chi sta al bancone aspetta: mentre una macchina lavora si fa dell'altro. Qui stanno i tempi, chi arriva e che cosa chiede.

/** I posti di lavoro, da sinistra: biscotti, caffè, spremuta, toast. */
export const KINDS = ['cookie', 'coffee', 'juice', 'toast'] as const;
/** Quanti secondi ci mette ognuno. Il biscotto è già pronto. */
export const TIMES = [0, 3.2, 2.2, 5.5] as const;
/** Dopo quanti secondi un toast dimenticato si brucia. */
export const BURN = 6;
/** Secondi prima che il posto lasciato libero si riempia di nuovo. */
const REST = 2;
const TOAST = 3;

export interface Level {
  kinds: readonly number[];
  guests: number;
  /** Quanti possono aspettare insieme. */
  together: number;
  /** Quante cose chiede al massimo una persona. */
  most: number;
  /** Quanti secondi aspetta; 0 = per sempre. */
  patience: number;
  /** Secondi fra un arrivo e l'altro. */
  gap: number;
  /** Quanti possono andarsene senza niente. */
  lost: number;
  burns?: boolean;
}

export const LEVELS: readonly Level[] = [
  { kinds: [0, 1], guests: 3, together: 1, most: 2, patience: 0, gap: 1, lost: 0 },
  { kinds: [0, 1, 2], guests: 4, together: 2, most: 2, patience: 40, gap: 3, lost: 1 },
  { kinds: [0, 1, 3], guests: 5, together: 2, most: 3, patience: 36, gap: 4, lost: 1 },
  { kinds: [1, 2, 3], guests: 5, together: 2, most: 3, patience: 34, gap: 4, lost: 1, burns: true },
  { kinds: [0, 1, 2, 3], guests: 7, together: 3, most: 3, patience: 36, gap: 3.5, lost: 1, burns: true },
  { kinds: [0, 1, 2, 3], guests: 9, together: 3, most: 3, patience: 32, gap: 2.6, lost: 1, burns: true },
];

export interface Guest {
  /** Chi è: un numero da 0, sempre diverso. */
  who: number;
  /** Il posto al bancone, da sinistra. */
  seat: number;
  wants: readonly number[];
  got: boolean[];
  /** Da quanto aspetta. */
  waited: number;
}
export interface Post {
  state: 'idle' | 'busy' | 'ready' | 'burnt';
  /** Da quanti secondi è in questo stato. */
  for: number;
}
export interface Bar {
  level: Level;
  orders: number[][];
  next: number;
  /** Quanto manca al prossimo arrivo. */
  until: number;
  guests: Guest[];
  posts: Post[];
  served: number;
  gone: number;
}

export type Event =
  { kind: 'arrive' | 'happy' | 'leave'; guest: Guest } | { kind: 'ready' | 'burnt'; post: number };

/** Le richieste: mai due uguali di fila, e dal terzo livello in poi almeno un toast ogni due persone. */
export function ordersOf(level: Level, random: () => number): number[][] {
  const all: number[][] = [];
  for (let i = 0; i < level.guests; i++) {
    let wants: number[];
    do {
      const many = i === 0 ? 2 : 1 + Math.floor(random() * level.most);
      wants = [...level.kinds]
        .map((kind) => [random(), kind] as const)
        .sort((a, b) => a[0] - b[0])
        .slice(0, many)
        .map(([, kind]) => kind)
        .sort();
      if (level.kinds.includes(TOAST) && i % 2 === 0 && !wants.includes(TOAST))
        wants[wants.length - 1] = TOAST;
    } while (i > 0 && String(wants) === String(all[i - 1]));
    all.push(wants);
  }
  return all;
}

export const openBar = (level: Level, random: () => number): Bar => ({
  level,
  orders: ordersOf(level, random),
  next: 0,
  until: 0.4,
  guests: [],
  posts: KINDS.map(() => ({ state: 'idle', for: 0 })),
  served: 0,
  gone: 0,
});

const missing = (guest: Guest, kind: number) =>
  guest.wants.findIndex((want, i) => want === kind && !guest.got[i]);

/** Chi aspetta da più tempo e vuole `kind`. */
export const wanting = (bar: Bar, kind: number): Guest | undefined =>
  bar.guests.find((guest) => missing(guest, kind) >= 0);
/** Quante richieste di `kind` non sono ancora servite. */
export const open = (bar: Bar, kind: number): number =>
  bar.guests.filter((guest) => missing(guest, kind) >= 0).length;

export const over = ({ level, served, gone }: Bar): boolean => served + gone >= level.guests;
export const failed = ({ level, gone }: Bar): boolean => gone > level.lost;

export type Press =
  | { kind: 'start' | 'busy' | 'nobody' | 'clear' }
  | { kind: 'serve'; guest: Guest; slot: number; done: boolean };

/** Si tocca un posto: se è fermo parte, se è pronto si serve chi aspetta da più tempo. */
export function press(bar: Bar, kind: number): Press {
  const post = bar.posts[kind]!;
  if (post.state === 'busy') return { kind: 'busy' };
  if (post.state === 'burnt') {
    Object.assign(post, { state: 'idle', for: 0 });
    return { kind: 'clear' };
  }
  if (post.state === 'idle' && TIMES[kind]) {
    Object.assign(post, { state: 'busy', for: 0 });
    return { kind: 'start' };
  }
  const guest = wanting(bar, kind);
  if (!guest) return { kind: 'nobody' };
  const slot = missing(guest, kind);
  guest.got[slot] = true;
  Object.assign(post, { state: 'idle', for: 0 });
  const done = guest.got.every(Boolean);
  if (done) {
    bar.guests.splice(bar.guests.indexOf(guest), 1);
    bar.served += 1;
    bar.until = Math.max(bar.until, REST);
  }
  return { kind: 'serve', guest, slot, done };
}

export function step(bar: Bar, delta: number, tell: (event: Event) => void): void {
  const { level, guests, posts } = bar;
  posts.forEach((post, i) => {
    post.for += delta;
    if (post.state === 'busy' && post.for >= TIMES[i]!) {
      Object.assign(post, { state: 'ready', for: 0 });
      tell({ kind: 'ready', post: i });
    } else if (post.state === 'ready' && level.burns && i === TOAST && post.for > BURN) {
      Object.assign(post, { state: 'burnt', for: 0 });
      tell({ kind: 'burnt', post: i });
    }
  });
  for (let i = guests.length - 1; i >= 0; i--) {
    const guest = guests[i]!;
    guest.waited += delta;
    if (!level.patience || guest.waited < level.patience) continue;
    guests.splice(i, 1);
    bar.gone += 1;
    bar.until = Math.max(bar.until, REST);
    tell({ kind: 'leave', guest });
  }
  bar.until -= delta;
  if (bar.until > 0 || guests.length >= level.together || bar.next >= level.guests) return;
  const taken = guests.map(({ seat }) => seat);
  const seat = (level.together === 1 ? [1] : level.together === 2 ? [0, 2] : [1, 0, 2]).find(
    (one) => !taken.includes(one),
  )!;
  const wants = bar.orders[bar.next]!;
  const guest = { who: bar.next, seat, wants, got: wants.map(() => false), waited: 0 };
  bar.next += 1;
  bar.until = level.gap;
  guests.push(guest);
  tell({ kind: 'arrive', guest });
}
