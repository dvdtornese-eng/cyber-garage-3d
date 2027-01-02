// Il telefono si riconosce una volta sola, all'avvio: dal puntatore grossolano, dal lato corto dello schermo e dal
// browser. Il computer non cambia. Il risultato sta anche sul documento (`data-device`) per chi lo legge nelle pagine.

export interface DeviceHints {
  /** Il puntatore è un dito (`(pointer: coarse)`). */
  coarse: boolean;
  /** Lato corto dello schermo, in pixel logici. */
  shortSide: number;
  userAgent: string;
}

/** Un telefono: iPhone, Android di telefono, oppure un dito su uno schermo piccolo. Un iPad resta fuori. */
export const isPhoneHints = ({ coarse, shortSide, userAgent }: DeviceHints): boolean =>
  /iPhone|Android.+Mobile/i.test(userAgent) || (coarse && shortSide <= 600);

let phone: boolean | undefined;

/** Vero sul telefono. Falso dove non ci sono né finestra né browser (prove in Node). */
export function isPhone(): boolean {
  if (phone === undefined) {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
    phone = isPhoneHints({
      coarse: window.matchMedia?.('(pointer: coarse)').matches ?? false,
      shortSide: Math.min(window.screen.width, window.screen.height),
      userAgent: navigator.userAgent,
    });
    document.documentElement.dataset.device = phone ? 'phone' : 'desktop';
  }
  return phone;
}
