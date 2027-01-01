// Livello raggiunto, record per livello, «Senza fretta» e volte. Conti puri: dove si salvano lo decide chi chiama.

export const LEVELS = 6;

export interface MinigameProgress {
  /** Livelli vinti di fila: 0 = ancora nessuno. */
  level: number;
  /** Record, chiave = numero del livello (0..5). */
  best: Readonly<Record<number, number>>;
  calm: boolean;
  times: number;
}

export const newProgress = (): MinigameProgress => ({ level: 0, best: {}, calm: false, times: 0 });

export function afterPlay(
  before: MinigameProgress,
  level: number,
  result: { won: boolean; score: number },
  better: 'high' | 'low',
): MinigameProgress {
  const old = before.best[level];
  const beats =
    result.won &&
    result.score > 0 &&
    (old === undefined || (better === 'high' ? result.score > old : result.score < old));
  return {
    ...before,
    level: result.won ? Math.max(before.level, level + 1) : before.level,
    best: beats ? { ...before.best, [level]: result.score } : before.best,
    times: before.times + 1,
  };
}

/** Il primo livello ancora da vincere; vinti tutti, l'ultimo. */
export const reached = (progress: MinigameProgress): number => Math.min(progress.level, LEVELS - 1);
