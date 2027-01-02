// Un armadio di dischi. Ogni ripiano è un gruppo di quattro che si coprono a vicenda: se ne manca uno gli altri bastano,
// se ne mancano due i dati sono persi. Si cambia il disco rotto e si aspetta che il nuovo sia stato riempito.

export const SIZE = 4;
/** Secondi per riempire un disco nuovo. */
export const COPY = 3;
/** Un disco stanco avvisa così tanto prima di rompersi. */
export const WARNING = 7;
/** Secondi prima del primo guasto. */
const FIRST = 2;

export interface Rules {
  groups: number;
  faults: number;
  /** Secondi fra un guasto e l'altro, in media. */
  every: number;
  /** In un gruppo scoperto il secondo guasto non arriva prima. */
  grace: number;
  /** Quanti dei guasti si annunciano prima. */
  tired: number;
  /** Le leve dei dischi sani sono bloccate. */
  locked: boolean;
  /** Due copie insieme vanno più piano. */
  slow: boolean;
}

export const LEVELS: readonly Rules[] = [
  { groups: 1, faults: 3, every: 6, grace: Infinity, tired: 0, locked: true, slow: false },
  { groups: 2, faults: 6, every: 5.5, grace: 11, tired: 0, locked: false, slow: false },
  { groups: 3, faults: 8, every: 4.6, grace: 10, tired: 0, locked: false, slow: false },
  { groups: 3, faults: 9, every: 4.2, grace: 9.5, tired: 3, locked: false, slow: false },
  { groups: 4, faults: 11, every: 3.8, grace: 9.5, tired: 3, locked: false, slow: false },
  { groups: 4, faults: 13, every: 3.5, grace: 9, tired: 4, locked: false, slow: true },
];

/**
 * `well` sano, `tired` sta per rompersi, `broken` rotto e ancora dentro, `empty` posto vuoto, `copy` disco nuovo che si
 * sta riempiendo.
 */
export type State = 'well' | 'tired' | 'broken' | 'empty' | 'copy';

export interface Disk {
  state: State;
  /** Secondi: quelli che restano a un disco stanco, o quelli già copiati. */
  time: number;
}

export interface Rack {
  disks: Disk[];
  /** Da quanto ogni gruppo è scoperto; 0 = coperto. */
  bare: number[];
  faults: number;
  tired: number;
  next: number;
  time: number;
  /** Secondi passati con almeno un gruppo scoperto: il punteggio, meno è meglio. */
  exposed: number;
  /** La prima volta che si tira un disco sano da un gruppo scoperto la leva resiste: è un avviso. */
  spared: boolean;
}

export const rackAt = (rules: Rules): Rack => ({
  disks: Array.from({ length: rules.groups * SIZE }, () => ({ state: 'well', time: 0 })),
  bare: Array.from({ length: rules.groups }, () => 0),
  faults: 0,
  tired: 0,
  next: FIRST,
  time: 0,
  exposed: 0,
  spared: false,
});

export const groupOf = (index: number): number => Math.floor(index / SIZE);
const works = ({ state }: Disk): boolean => state === 'well' || state === 'tired';

/** Quanti dischi mancano a un gruppo. */
export function missing(rack: Rack, group: number): number {
  let count = 0;
  for (let i = group * SIZE; i < (group + 1) * SIZE; i++) if (!works(rack.disks[i]!)) count++;
  return count;
}

export type Event = 'none' | 'fault' | 'tired' | 'copied' | 'won' | 'lost';
export type Touch = 'none' | 'pulled' | 'placed' | 'locked' | 'spared' | 'lost';

/** Si tocca un posto: si sfila il disco che c'è, o si infila quello nuovo. */
export function touch(rack: Rack, rules: Rules, index: number): Touch {
  const disk = rack.disks[index];
  if (!disk || disk.state === 'copy') return 'none';
  if (disk.state === 'empty') {
    disk.state = 'copy';
    disk.time = 0;
    return 'placed';
  }
  if (rules.locked && disk.state === 'well') return 'locked';
  if (disk.state !== 'broken' && missing(rack, groupOf(index)) && !rack.spared) {
    rack.spared = true;
    return 'spared';
  }
  disk.state = 'empty';
  disk.time = 0;
  return missing(rack, groupOf(index)) > 1 ? 'lost' : 'pulled';
}

export function step(rack: Rack, rules: Rules, delta: number, random: () => number, calm = false): Event {
  rack.time += delta;
  let event: Event = 'none';
  const copies = rack.disks.reduce((sum, { state }) => sum + Number(state === 'copy'), 0);
  const pace = rules.slow && copies > 1 ? 0.7 : 1;
  for (const disk of rack.disks) {
    if (disk.state === 'copy') {
      disk.time += delta * pace;
      if (disk.time < COPY) continue;
      disk.state = 'well';
      disk.time = 0;
      event = 'copied';
    } else if (disk.state === 'tired') {
      disk.time -= delta;
      if (disk.time > 0) continue;
      disk.state = 'broken';
      event = 'fault';
    }
  }

  // Il prossimo guasto: mai due nello stesso gruppo prima dello scampo.
  if (rack.faults < rules.faults && rack.time >= rack.next) {
    const free = rack.bare
      .map((_, group) => group)
      .filter((group) => {
        if (rack.disks.slice(group * SIZE, (group + 1) * SIZE).some(({ state }) => state === 'tired'))
          return false;
        return !missing(rack, group) || (!calm && rack.bare[group]! >= rules.grace);
      });
    // Chi è scoperto da troppo tempo ha la precedenza: aspettare è il rischio.
    const late = free.filter((group) => missing(rack, group));
    const pool = late.length ? late : free;
    if (!pool.length || (calm && rack.disks.some((disk) => !works(disk)))) rack.next = rack.time + 0.5;
    else {
      const group = pool[Math.floor(random() * pool.length)]!;
      const ready = [0, 1, 2, 3].map((i) => group * SIZE + i).filter((i) => rack.disks[i]!.state === 'well');
      const disk = rack.disks[ready[Math.floor(random() * ready.length)]!]!;
      const left = rules.faults - rack.faults;
      const soft =
        rack.tired < rules.tired && !late.length && random() < (rules.tired - rack.tired) / left + 0.15;
      if (soft) {
        rack.tired++;
        disk.state = 'tired';
        disk.time = WARNING;
      } else disk.state = 'broken';
      rack.faults++;
      rack.next = rack.time + rules.every * (0.65 + random() * 0.7) * (calm ? 1.5 : 1);
      event = soft ? 'tired' : 'fault';
    }
  }

  let open = false;
  for (let group = 0; group < rack.bare.length; group++) {
    const gone = missing(rack, group);
    if (gone > 1) return 'lost';
    rack.bare[group] = gone ? rack.bare[group]! + delta : 0;
    open ||= gone > 0;
  }
  if (open) rack.exposed += delta;
  if (rack.faults === rules.faults && rack.disks.every(({ state }) => state === 'well')) return 'won';
  return event;
}
