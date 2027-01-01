// Ciò che un minigioco deve dare al motore e ciò che il motore gli presta.
// Aggiungerne uno: `games/<engineId>/index.ts` (il gioco) e `content/minigames/<id>.ts` (i sei livelli).

import type { Id, Json, SoundCue, TextKey } from '../contracts';

export interface MinigameDefinition {
  id: Id;
  titleKey: TextKey;
  /** La regola, in una frase. */
  ruleKey: TextKey;
  /** Nome della cartella in `minigames/games`. */
  engineId: Id;
  levels: readonly Json[];
}

export interface MinigameResult {
  won: boolean;
  /** Serve solo a battere il proprio risultato. */
  score?: number;
  /** Una riga in più sotto l'esito, per dire che cosa è andato storto. */
  messageKey?: TextKey;
}

export interface MinigameHost {
  /** Vuota, col fuoco: il gioco ci costruisce il suo schermo e ascolta lì tasti e mouse. */
  readonly surface: HTMLElement;
  text(key: TextKey, values?: Readonly<Record<string, string | number>>): string;
  sound(cue: SoundCue): void;
  /** Una nota breve, per i giochi che suonano. Rispetta volume e muto. */
  tone(hz: number, seconds: number): void;
  /** Frase annunciata ai lettori di schermo. */
  say(message: string): void;
  readonly reducedMotion: boolean;
  /** Chiude il livello. Conta solo la prima volta. */
  finish(result: MinigameResult): void;
}

export interface MinigameRun {
  /** Secondi dal fotogramma precedente. Il tempo si conta qui, non con i timer. */
  update?(delta: number): void;
  dispose(): void;
}

export interface MinigameEngine {
  /** Quale punteggio è il migliore. */
  best: 'high' | 'low';
  /** Ha la versione «Senza fretta». */
  timed: boolean;
  start(host: MinigameHost, level: Json, options: { index: number; relaxed: boolean }): MinigameRun;
}
