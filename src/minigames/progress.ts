// Livello raggiunto, miglior risultato e volte giocate. Conti puri: dove si salvano lo decide chi chiama.

export interface MinigameProgress {
  /** Livelli superati di fila: 0 = ancora nessuno. */
  level: number;
  best: number | null;
  times: number;
}

export const newProgress = (): MinigameProgress => ({ level: 0, best: null, times: 0 });

export function afterPlay(
  before: MinigameProgress,
  index: number,
  result: { won: boolean; score?: number },
  better: 'high' | 'low',
): MinigameProgress {
  const { score } = result;
  const beats =
    result.won &&
    score !== undefined &&
    (before.best === null || (better === 'high' ? score > before.best : score < before.best));
  return {
    level: result.won ? Math.max(before.level, index + 1) : before.level,
    best: beats ? score : before.best,
    times: before.times + 1,
  };
}

/** Il primo livello ancora da superare; finiti tutti, l'ultimo. */
export const nextLevel = (progress: MinigameProgress, levels: number): number =>
  Math.min(progress.level, levels - 1);
