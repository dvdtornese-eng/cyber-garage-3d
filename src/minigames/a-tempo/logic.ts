// «Tocca ogni blocco sul battito, con la sua mano e nel suo verso.» Le regole, senza scena né suono.

/** Un battito del tema del Garage, in secondi: una battuta (`src/audio/loops.ts`) ne ha quattro. */
export const BEAT = 2.742875 / 4;
/** Battiti di musica prima del primo blocco: si fa in tempo a sentire il ritmo. */
export const INTRO = 6;
/** Chi colpisce molto prima manda via il blocco: fino a quante finestre prima. */
const HASTY = 1.6;
/** Sotto questo scarto, in secondi, il colpo è perfetto. */
const SHARP = 0.09;

/** 0 sinistra, 1 destra. */
export type Hand = 0 | 1;
export type Way = 'up' | 'down' | 'left' | 'right';
/** Perché un blocco è andato perso. */
export type Why = 'early' | 'late' | 'hand' | 'way' | 'still';

export interface Rules {
  /** Posti nella musica: in ognuno c'è un blocco, o due. */
  slots: number;
  /** Battiti fra un posto e il seguente. */
  every: number;
  hands: 1 | 2;
  ways: readonly Way[];
  /** In quanti posti i blocchi sono due, uno per mano. */
  pairs: number;
  /** Secondi prima e dopo il battito in cui il colpo vale. */
  window: number;
  /** Blocchi da prendere. */
  need: number;
}

const ALL: readonly Way[] = ['up', 'down', 'left', 'right'];

export const LEVELS: readonly Rules[] = [
  { slots: 16, every: 2, hands: 1, ways: [], pairs: 0, window: 0.3, need: 0 },
  { slots: 20, every: 2, hands: 2, ways: [], pairs: 0, window: 0.28, need: 13 },
  { slots: 20, every: 2, hands: 2, ways: ['up', 'down'], pairs: 0, window: 0.27, need: 13 },
  { slots: 24, every: 2, hands: 2, ways: ALL, pairs: 0, window: 0.26, need: 16 },
  { slots: 24, every: 2, hands: 2, ways: ALL, pairs: 6, window: 0.26, need: 21 },
  { slots: 40, every: 1, hands: 2, ways: ALL, pairs: 4, window: 0.23, need: 26 },
];

export interface Block {
  /** Secondi dall'inizio del brano. */
  at: number;
  hand: Hand;
  /** Senza verso va bene un colpo qualunque. */
  way: Way | null;
  state: 'coming' | 'hit' | 'missed';
  /** Quando è stato colpito o perso. */
  when: number;
}

export interface Song {
  blocks: Block[];
  window: number;
  need: number;
  caught: number;
  streak: number;
  best: number;
  missed: Record<Why, number>;
}

const pick = <T>(list: readonly T[], random: () => number): T => list[Math.floor(random() * list.length)]!;
const MIRROR: Record<Way, Way> = { up: 'up', down: 'down', left: 'right', right: 'left' };

/**
 * I blocchi del brano. Le figure durano quattro posti e si ripetono due volte, come in una canzone: la seconda volta la
 * mano sa già dove andare. Sul quarto posto di ogni figura veloce si respira.
 */
export function songAt(rules: Rules, random: () => number, calm = false): Song {
  const every = rules.every * (calm ? 2 : 1);
  const slots = calm ? Math.ceil(rules.slots / 2) : rules.slots;
  const pairs = calm ? Math.floor(rules.pairs / 2) : rules.pairs;
  const figures = Math.ceil(slots / 4);
  // Le coppie cadono sul primo posto della figura, dove la musica batte più forte.
  const first = Math.max(0, figures - pairs);
  const blocks: Block[] = [];
  let figure: { hand: Hand; way: Way | null }[] = [];
  for (let slot = 0; slot < slots; slot++) {
    const place = slot % 4;
    const at = (INTRO + slot * every) * BEAT;
    if (place === 0 && (slot / 4) % 2 === 0) {
      const lead: Hand = rules.hands === 1 || random() < 0.5 ? 1 : 0;
      // O una mano per volta, o due colpi per mano.
      const double = random() < 0.4;
      figure = [0, 1, 2, 3].map((i) => {
        const other = rules.hands === 2 && (double ? i >= 2 : i % 2 === 1);
        return {
          hand: (other ? 1 - lead : lead) as Hand,
          way: rules.ways.length ? pick(rules.ways, random) : null,
        };
      });
    }
    if (rules.every === 1 && !calm && place === 3) continue;
    const { hand, way } = figure[place]!;
    const block = (side: Hand, to: Way | null): Block => ({
      at,
      hand: side,
      way: to,
      state: 'coming',
      when: 0,
    });
    blocks.push(block(hand, way));
    if (place === 0 && slot / 4 >= first) blocks.push(block((1 - hand) as Hand, way && MIRROR[way]));
  }
  const whole =
    rules.every === 1 ? rules.slots - Math.floor(rules.slots / 4) + rules.pairs : rules.slots + rules.pairs;
  return {
    blocks,
    window: rules.window * (calm ? 1.6 : 1),
    need: Math.floor((rules.need * blocks.length) / whole),
    caught: 0,
    streak: 0,
    best: 0,
    missed: { early: 0, late: 0, hand: 0, way: 0, still: 0 },
  };
}

function lose(song: Song, block: Block, why: Why, time: number): void {
  block.state = 'missed';
  block.when = time;
  song.missed[why] += 1;
  song.streak = 0;
}

export interface Stroke {
  result: 'perfect' | 'good' | 'early' | 'way' | 'air';
  block: Block | null;
}

/** Un colpo della mano al secondo `time`. `way` è null per un tocco senza verso. */
export function strike(song: Song, hand: Hand, way: Way | null, time: number): Stroke {
  let block: Block | null = null;
  for (const one of song.blocks) {
    if (one.state !== 'coming' || one.hand !== hand) continue;
    const gap = one.at - time;
    if (gap > song.window * HASTY || gap < -song.window) continue;
    if (!block || Math.abs(gap) < Math.abs(block.at - time)) block = one;
  }
  if (!block) return { result: 'air', block };
  const gap = block.at - time;
  if (gap > song.window) {
    lose(song, block, 'early', time);
    return { result: 'early', block };
  }
  if (block.way && block.way !== way) {
    lose(song, block, 'way', time);
    return { result: 'way', block };
  }
  block.state = 'hit';
  block.when = time;
  song.caught += 1;
  song.streak += 1;
  song.best = Math.max(song.best, song.streak);
  return { result: Math.abs(gap) <= SHARP ? 'perfect' : 'good', block };
}

/** I blocchi passati senza essere colpiti. `swung` dice quando ogni mano si è mossa l'ultima volta. */
export function pass(song: Song, time: number, swung: readonly [number, number]): Why | null {
  let why: Why | null = null;
  for (const block of song.blocks) {
    if (block.state !== 'coming') continue;
    if (block.at + song.window >= time) break;
    const near = (moment: number) => Math.abs(moment - block.at) < song.window * HASTY;
    why = near(swung[block.hand]) ? 'late' : near(swung[block.hand ? 0 : 1]) ? 'hand' : 'still';
    lose(song, block, why, time);
  }
  return why;
}

export const over = (song: Song) => song.blocks.every(({ state }) => state !== 'coming');
export const won = (song: Song) => song.caught >= song.need;
/** L'errore più frequente, per la frase di chi perde. */
export const worst = (song: Song): Why =>
  (Object.keys(song.missed) as Why[]).reduce((a, b) => (song.missed[b] > song.missed[a] ? b : a));
