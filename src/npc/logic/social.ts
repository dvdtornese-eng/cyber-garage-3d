/** Regole di buona educazione: salutare chi arriva, senza mai insistere. */

export const GREET_DISTANCE = 3;
/** Dopo un saluto ci si deve allontanare almeno così perché ne arrivi un altro. */
export const REARM_DISTANCE = 6;
export const GREET_COOLDOWN = 90;
export const WAVE_SECONDS = 1.8;
/** Chi sta entro questa distanza commenta subito un'attività appena finita. */
export const REACT_DISTANCE = 7;
/** Per quanto chi è lì vicino guarda chi ha appena finito, in secondi, e a che altezza. */
export const LOOK_SECONDS = 2.5;
export const LOOK_HEIGHT = 1.55;
/** Pausa minima fra due fumetti, di chiunque siano. */
export const BARK_GAP = 5;
export const CHAT_EVERY = 14;
export const CHAT_HEARING = 8;
/** Due che si incrociano così vicini si fermano un momento. */
export const MEET_DISTANCE = 1.4;
export const MEET_SECONDS = 5;
/** Prima di fermarsi di nuovo con qualcuno. */
export const MEET_GAP = 45;
/** Fuori dall'inquadratura basta seguire la giornata di rado. */
export const UNSEEN_INTERVAL = 0.5;

export interface Manners {
  armed: boolean;
  /** Secondi di gioco dell'ultimo saluto. */
  greetedAt: number;
}

export const newManners = (): Manners => ({ armed: true, greetedAt: -GREET_COOLDOWN });

/** true quando è il momento di salutare. Il saluto si conta solo con `greeted`. */
export function canGreet(manners: Manners, distance: number, now: number): boolean {
  if (distance > REARM_DISTANCE) manners.armed = true;
  return manners.armed && distance <= GREET_DISTANCE && now - manners.greetedAt >= GREET_COOLDOWN;
}

export function greeted(manners: Manners, now: number): void {
  manners.armed = false;
  manners.greetedAt = now;
}

/** Ogni quanti secondi aggiornare un personaggio: da lontano si risparmia. 0 = a ogni fotogramma. */
export const updateInterval = (distance: number): number => (distance < 14 ? 0 : distance < 28 ? 0.1 : 0.35);

/** Le frasi di una serie sono «<base>.1», «<base>.2», …: si dicono a turno. */
export function lineFor(has: (key: string) => boolean, base: string, turn: number): string | null {
  let count = 0;
  while (has(`${base}.${count + 1}`)) count++;
  return count === 0 ? null : `${base}.${(turn % count) + 1}`;
}

/** La battuta per un'attività finita: quella fatta apposta, se c'è, altrimenti quella di sempre. */
export function cheerFor(has: (key: string) => boolean, npcId: string, activityId: string): string | null {
  const general = `npc.${npcId}.cheer`;
  const own = `${general}.${activityId}`;
  return has(own) ? own : has(general) ? general : null;
}

/** Quanto parla uno prima che tocchi all'altro, in secondi. */
export const TURN_SECONDS = 3.8;

/**
 * Due che chiacchierano parlano a turno, mai insieme: vero quando tocca ad `a`. Dipende solo dalla coppia e
 * dall'orologio, quindi tutti e due rispondono in modo coerente.
 */
export function hasTurn(a: string, b: string, now: number): boolean {
  const first = a < b;
  const offset = (a.length + b.length) % 2;
  return (Math.floor(now / TURN_SECONDS) + offset) % 2 === (first ? 0 : 1);
}

/** Per quanto dura una battuta detta al giocatore, a occhio, dalla sua lunghezza. */
export const speakingSeconds = (text: string): number => Math.min(9, Math.max(1.8, 0.8 + text.length / 15));

/** Da quanto veloce il giocatore «corre», in m/s, e da quanto vicino lo si nota. */
export const RUSH = { speed: 3.2, within: 3.5, aside: 1.1, seconds: 1.6, again: 6, teleport: 12 };
/** Chi resta appiccicato: da quanto vicino, dopo quanto, e ogni quanto al massimo. */
export const LINGER = { within: 1.2, after: 0.8, seconds: 2, again: 14 };

/** Il giocatore arriva di corsa: quanto passerà di lato (col segno), o null se non è il caso di badarci. */
export function rushing(
  /** Dal giocatore alla persona. */
  x: number,
  z: number,
  /** Velocità del giocatore. */
  vx: number,
  vz: number,
): number | null {
  const speed = Math.hypot(vx, vz);
  if (speed < RUSH.speed || Math.hypot(x, z) > RUSH.within) return null;
  // Chi si sta già allontanando non spaventa nessuno.
  if ((x * vx + z * vz) / speed < -0.3) return null;
  return (x * vz - z * vx) / speed;
}
