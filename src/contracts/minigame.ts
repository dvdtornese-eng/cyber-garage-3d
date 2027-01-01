import type { PerspectiveCamera, Scene } from 'three';
import type { SoundCue } from './audio';
import type { Id, TextKey, Vec3 } from './common';
import type { Condition } from './conditions';
import type { ModelScope } from './runtime';

/**
 * Minigioco: dati in src/content/minigames/<id>.ts, gioco in src/minigames/<id>/. Un minuto, una regola, un comando.
 * Si trova nel mondo (azione `play` di una postazione o di un dialogo) e da lì si rigioca dal Libretto.
 */
export interface MinigameDefinition {
  id: Id;
  titleKey: TextKey;
  /** La regola, in una frase. */
  ruleKey: TextKey;
  /** Dove si trova, per il Libretto. */
  placeKey: TextKey;
  /** Quanti livelli. Ognuno si apre vincendo quello prima. */
  levels: number;
  /** Il record in parole, con {n}. */
  recordKey: TextKey;
  /** Quale risultato è migliore. */
  better: 'high' | 'low';
  /** Per esempio la pallina da trovare. */
  requires?: readonly Condition[];
  /** Si gioca camminando nel posto vero: il gioco non copre il mondo e riceve `walker`. */
  walk?: boolean;
}

/** Ciò che serve a un gioco «a piedi». E e gli altri tasti li ascolta lui, su `window`. */
export interface Walker {
  /** Dove si è, dove si guarda (radianti, 0 = verso +Z) e se si è accovacciati. */
  here(): { position: Vec3; heading: number; crouched: boolean };
  photo(from: Vec3, to: Vec3, width: number, height: number): HTMLCanvasElement;
}

/** Ciò che resta di un minigioco. Esiste da quando lo si è trovato. */
export interface MinigameProgress {
  /** Livelli vinti, in fila dal primo. */
  reached: number;
  /** Miglior risultato di ogni livello vinto. */
  best: (number | null)[];
  plays: number;
}

export interface MinigameResult {
  won: boolean;
  score: number;
  /** Una riga su che cosa si è fatto, già scritta. */
  line: string;
}

/** Tutto ciò che un gioco riceve da src/minigames/index.ts, che mette regola, livelli, risultato e uscita uguali per tutti. */
export interface MinigameContext {
  /** Da 0. */
  level: number;
  /** «Senza fretta». */
  calm: boolean;
  reducedMotion: boolean;
  /** Stesso seme, stessa partita: serve alle prove. */
  seed: number;
  /** Dove disegnare se non c'è una scena, e dove ascoltare mouse e tasti. */
  host: HTMLElement;
  models: ModelScope;
  /** Solo nei giochi «a piedi». */
  walker?: Walker;
  t(key: TextKey, values?: Readonly<Record<string, string | number>>): string;
  sound(cue: SoundCue): void;
  /** Riga in basso, letta anche dai lettori di schermo. */
  hint(text: string): void;
  /** Una volta sola, a partita finita. */
  finish(result: MinigameResult): void;
}

export interface MinigameInstance {
  view?: { scene: Scene; camera: PerspectiveCamera; contact?: number };
  /** Niente oggetti nuovi qui dentro. */
  update(delta: number): void;
  dispose(): void;
}

/** src/minigames/<id>/index.ts: `export default`. Le regole stanno in `logic.ts`, senza scena né DOM, con le loro prove. */
export type MinigameFactory = (context: MinigameContext) => MinigameInstance;

export const newMinigame = (): MinigameProgress => ({ reached: 0, best: [], plays: 0 });

/** Segna una partita. `record`: è il primo risultato del livello o il migliore. */
export function recordPlay(
  progress: MinigameProgress,
  { better }: Pick<MinigameDefinition, 'better'>,
  level: number,
  { won, score }: Pick<MinigameResult, 'won' | 'score'>,
): { progress: MinigameProgress; record: boolean } {
  const best = [...progress.best];
  while (best.length <= level) best.push(null);
  const old = best[level]!;
  const record = won && (old === null || (better === 'high' ? score > old : score < old));
  if (record) best[level] = score;
  const reached = won && level === progress.reached ? level + 1 : progress.reached;
  return { record, progress: { reached, best, plays: progress.plays + 1 } };
}
