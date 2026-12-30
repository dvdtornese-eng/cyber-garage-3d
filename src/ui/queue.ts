// Coda delle notifiche: se ne vede una alla volta, così non si sovrappongono.

export interface Notice {
  text: string;
  tone: 'status' | 'alert' | 'success';
  /** Durata chiesta da chi la manda; assente: dipende dalla lunghezza del testo. */
  seconds?: number;
}

/** Esegue `run` dopo `ms` millisecondi e restituisce la funzione che annulla. */
export type Schedule = (run: () => void, ms: number) => () => void;

const later: Schedule = (run, ms) => {
  const timer = setTimeout(run, ms);
  return () => clearTimeout(timer);
};

/** Secondi per leggere con calma un testo. */
export const readingSeconds = (text: string, min = 3.5, max = 9): number =>
  Math.min(max, Math.max(min, 2.5 + text.length * 0.05));

export function createQueue(
  show: (notice: Notice | null) => void,
  schedule: Schedule = later,
): (notice: Notice) => void {
  const pending: Notice[] = [];
  let current: Notice | null = null;
  let cancel = () => {};

  const next = () => {
    current = pending.shift() ?? null;
    show(current);
    if (current) cancel = schedule(next, (current.seconds ?? readingSeconds(current.text)) * 1000);
  };

  return (notice) => {
    // La stessa notizia già in vista o in attesa non si ripete.
    if (current?.text === notice.text || pending.some((other) => other.text === notice.text)) return;
    if (notice.tone !== 'alert') pending.push(notice);
    else if (current && current.tone !== 'alert') {
      // Un avviso passa subito davanti; la notizia interrotta si rivede dopo.
      cancel();
      pending.unshift(notice, current);
      current = null;
    } else {
      const index = pending.findIndex((other) => other.tone !== 'alert');
      pending.splice(index < 0 ? pending.length : index, 0, notice);
    }
    if (!current) next();
  };
}
