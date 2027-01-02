// Un filtro alla porta: le regole si leggono in ordine, vince la prima che si applica, chi non è previsto resta fuori.

import { seeded } from '../shell/random';

export const HOUSE = 'CASA';
/** Bollini imitati male: cambia una lettera. */
export const FAKES = ['CASE', 'CAZA', 'CAFA', 'CASO'];
export const PORTS = [22, 23, 80, 443];
export const ERRORS_ALLOWED = 2;

export type RuleId = 'list' | 'tech' | 'invite' | 'port' | 'badge' | 'badge-open';
export type Field = 'badge' | 'port' | 'invite' | 'tags';

export interface Level {
  rules: readonly RuleId[];
  fields: readonly Field[];
  packets: number;
  /** Secondi per rispondere; 0 = senza tempo. */
  seconds: number;
  /** Non si perde: chi sbaglia riprova con la stessa scatola. */
  forgiving?: boolean;
  open: readonly number[];
  /** Le porte aperte da metà partita in poi. */
  later?: readonly number[];
  fakes?: boolean;
}

const WEB = [80, 443];
export const LEVELS: readonly Level[] = [
  { rules: ['badge'], fields: ['badge'], packets: 10, seconds: 0, open: WEB, forgiving: true },
  { rules: ['port', 'badge'], fields: ['badge', 'port'], packets: 12, seconds: 0, open: WEB },
  { rules: ['invite', 'badge'], fields: ['badge', 'invite'], packets: 12, seconds: 4, open: WEB },
  {
    rules: ['port', 'invite', 'badge'],
    fields: ['badge', 'port', 'invite'],
    packets: 14,
    seconds: 4,
    open: WEB,
    later: [22, 443],
  },
  {
    rules: ['port', 'invite', 'badge'],
    fields: ['badge', 'port', 'invite'],
    packets: 14,
    seconds: 3.5,
    open: WEB,
    fakes: true,
  },
  {
    rules: ['list', 'tech', 'badge-open'],
    fields: ['badge', 'port', 'tags'],
    packets: 16,
    seconds: 3.5,
    open: WEB,
  },
];

export interface Packet {
  badge: string | null;
  port: number;
  invited: boolean;
  listed: boolean;
  tech: boolean;
}

export interface Verdict {
  enters: boolean;
  /** La regola che decide, contata da 0; -1: nessuna, quindi fuori. */
  rule: number;
}

export function judge(rules: readonly RuleId[], packet: Packet, open: readonly number[]): Verdict {
  const badge = packet.badge === HOUSE;
  const applies: Record<RuleId, boolean> = {
    list: packet.listed,
    tech: packet.tech,
    invite: !packet.invited,
    port: !open.includes(packet.port),
    badge,
    'badge-open': badge && open.includes(packet.port),
  };
  const rule = rules.findIndex((id) => applies[id]);
  const id = rules[rule];
  return { enters: id === 'tech' || id === 'badge' || id === 'badge-open', rule };
}

export type Mistake = 'nobadge' | 'fake' | 'port' | 'invite' | 'list' | 'in';

/** Perché la risposta giusta era quella: per dirlo a chi ha sbagliato. */
export function reason(rules: readonly RuleId[], packet: Packet, open: readonly number[]): Mistake {
  const { enters, rule } = judge(rules, packet, open);
  if (enters) return 'in';
  const id = rules[rule];
  if (id === 'list' || id === 'invite' || id === 'port') return id;
  if (packet.badge === null) return 'nobadge';
  return packet.badge === HOUSE ? 'port' : 'fake';
}

export interface Game {
  level: Level;
  queue: Packet[];
  index: number;
  errors: number;
  streak: number;
  best: number;
  mistakes: (Mistake | 'late')[];
  /** La scatola alla porta è già stata sbagliata una volta. */
  again: boolean;
}

const openAt = (level: Level, index: number): readonly number[] =>
  level.later && index >= level.packets / 2 ? level.later : level.open;

export const openPorts = (game: Game) => openAt(game.level, game.index);

export function createGame(at: number, seed: number): Game {
  const level = LEVELS[at]!;
  const random = seeded(seed);
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)]!;
  const sample = (open: readonly number[]): Packet => ({
    badge: random() < 0.75 ? (level.fakes && random() < 0.35 ? pick(FAKES) : HOUSE) : null,
    port: random() < 0.7 ? pick(open) : pick(PORTS),
    invited: !level.fields.includes('invite') || random() < 0.75,
    listed: level.fields.includes('tags') && random() < 0.18,
    tech: level.fields.includes('tags') && random() < 0.22,
  });
  // Metà entrano e metà no, in ordine sparso: indovinare non paga.
  const wanted = Array.from({ length: level.packets }, (_, i) => i % 2 === 0);
  for (let i = wanted.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [wanted[i], wanted[j]] = [wanted[j]!, wanted[i]!];
  }
  const queue = wanted.map((enters, i) => {
    const open = openAt(level, i);
    let packet = sample(open);
    for (let tries = 0; tries < 200 && judge(level.rules, packet, open).enters !== enters; tries++)
      packet = sample(open);
    return packet;
  });
  return { level, queue, index: 0, errors: 0, streak: 0, best: 0, mistakes: [], again: false };
}

export const current = (game: Game) => game.queue[game.index];

export const isOver = (game: Game) => game.errors > ERRORS_ALLOWED || game.index >= game.queue.length;

/** La risposta al pacchetto alla porta; `null`: il tempo è finito. Torna se era giusta e, se no, perché. */
export function decide(game: Game, answer: boolean | null) {
  const packet = current(game)!;
  const open = openPorts(game);
  const verdict = judge(game.level.rules, packet, open);
  const why = reason(game.level.rules, packet, open);
  const right = answer === verdict.enters;
  if (!right) {
    game.streak = 0;
    game.mistakes.push(answer === null ? 'late' : why);
    if (!game.level.forgiving) game.errors++;
  } else if (!game.again) game.best = Math.max(game.best, ++game.streak);
  // Dove non si perde la scatola resta alla porta finché non va dalla parte giusta.
  game.again = !right && !!game.level.forgiving;
  if (!game.again) game.index++;
  return { right, why, rule: verdict.rule, enters: verdict.enters };
}

/** L'errore fatto più spesso: il consiglio guarda quello. */
export function worst(game: Game): Mistake | 'late' {
  const count = (kind: string) => game.mistakes.filter((other) => other === kind).length;
  return game.mistakes.reduce((top, kind) => (count(kind) > count(top) ? kind : top), game.mistakes[0]!);
}
