// Disegni a tratto per biglietti e cassetti, su una griglia di 24: si scrivono nei dati come `chiave` o `chiave:#c69c45`.

import { INK, type Pen } from './paper';

const ICONS = {
  key: 'M12 16.5a4.5 4.5 0 1 1-9 0a4.5 4.5 0 1 1 9 0M10.7 13.3L20 4M16 8l3 3M13.2 10.8l2.2 2.2',
  twins:
    'M10 17a3.5 3.5 0 1 1-7 0a3.5 3.5 0 1 1 7 0M9 14.5L15 8.5M12.6 11l2 2M17 17a3.5 3.5 0 1 1-7 0a3.5 3.5 0 1 1 7 0M16 14.5L22 8.5M19.6 11l2 2',
  broken: 'M11 17a4 4 0 1 1-8 0a4 4 0 1 1 8 0M10 14l2.6-2.6M12 9l2 1.2l.4 2.4M16.4 8L21 3.4M18 6.4l2.6 2.6',
  lost: 'M10 17a3.5 3.5 0 1 1-7 0a3.5 3.5 0 1 1 7 0M9 14.5L16 7.5M13 10.5l2 2M17 3.6a2.4 2.4 0 1 1 3.4 2.6l-.9 1.3M19.5 10.4v.1',
  padlock: 'M5 11h14v9.5H5zM8 11V8a4 4 0 0 1 8 0v3M12 14.5v2.5',
  bin: 'M4 7h16M9 7V4h6v3M6 7l1 13.5h10L18 7M10 11v5.5M14 11v5.5',
  forum: 'M3.5 5h17v10.5H12L7.5 20v-4.5h-4zM8 9h8M8 12h5',
  shop: 'M5 8.5h14l-1 12H6zM8.5 11V7.5a3.5 3.5 0 0 1 7 0V11',
  codes: 'M3 6.5h18v11H3zM7 12v.1M12 12v.1M17 12v.1',
  phrase: 'M4 6h16M4 11h11M4 16h6M16 20a2.6 2.6 0 1 1 5.2 0M18.6 17.4V13',
  same: 'M2.5 9h5v6h-5zM9.5 9h5v6h-5zM16.5 9h5v6h-5zM5 5v1M12 5v1M19 5v1M5 5h14',
  leak: 'M12 3S5.5 10.5 5.5 15a6.5 6.5 0 0 0 13 0C18.5 10.500 12 3 12 3zM9 15.500a3 3 0 0 0 3 3',
  program: 'M3 4.500h18v15H3zM3 8.500h18M10 11.500l4.500 2.700l-4.500 2.700z',
  links:
    'M8.500 12a2.500 2.500 0 1 1-5 0a2.500 2.500 0 1 1 5 0M20.500 6a2.500 2.500 0 1 1-5 0a2.500 2.500 0 1 1 5 0M20.500 18a2.500 2.500 0 1 1-5 0a2.500 2.500 0 1 1 5 0M8.200 10.900L15.700 7.100M8.200 13.100l7.500 3.800',
  file: 'M6 3h8l5 5v13H6zM14 3v5h5M9 13h7M9 17h5',
  photo:
    'M3 5h18v14H3zM10 10a1.700 1.700 0 1 1-3.400 0a1.700 1.700 0 1 1 3.400 0M4 18l6-5l3.500 3l3-3.500L21 17',
  archive: 'M3 4h18v5H3zM5 9v11.500h14V9M10 13h4',
  sheet: 'M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6zM9 17.500h6',
  bolt: 'M13 2.500L5 14h6l-1 7.500L18.500 10H12z',
  hourglass: 'M6 3h12M6 21h12M7.500 3v3.500L12 12l-4.500 5.500V21M16.500 3v3.500L12 12l4.500 5.500V21',
  mug: 'M4.500 9h11v7.500a4 4 0 0 1-4 4h-3a4 4 0 0 1-4-4zM15.500 11H18a2.500 2.500 0 0 1 0 5.500h-2.500M8 3v3M12 3v3',
  vault: 'M3 3.500h18v17H3zM16.500 12a4.500 4.500 0 1 1-9 0a4.500 4.500 0 1 1 9 0M12 7.500v9M7.500 12h9',
  shield: 'M12 3l8 3v6c0 5-4 8-8 9c-4-1-8-4-8-9V6zM8.500 12l2.500 2.500l4.500-5',
  renew: 'M4 11.500a8 8 0 0 1 14-5M18.500 3v4h-4M20 12.500a8 8 0 0 1-14 5M5.500 21v-4h4',
  person: 'M16 8a4 4 0 1 1-8 0a4 4 0 1 1 8 0M4 21c0-5 4-7 8-7s8 2 8 7',
  ten: 'M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0M12 6v6L8.800 9.200',
  eleven: 'M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0M12 5.500V12L10 8.500',
  twelve: 'M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0M12 5.500V12M12 12v-3.500',
} as const;

export const ICON_NAMES: readonly string[] = Object.keys(ICONS);

/** Disegna l'icona con il centro in `x`, `y`. Senza colore nei dati usa `color`. */
export function drawIcon(pen: Pen, picture: string, x: number, y: number, size: number, color = INK): void {
  const [name = '', own] = picture.split(':');
  const path = ICONS[name as keyof typeof ICONS] as string | undefined;
  if (!path) return;
  pen.save();
  pen.translate(x - size / 2, y - size / 2);
  pen.scale(size / 24, size / 24);
  pen.lineCap = pen.lineJoin = 'round';
  const shape = new Path2D(path);
  if (own) {
    // Un bordo scuro sotto il colore: si legge anche l'ottone sulla carta chiara.
    pen.strokeStyle = INK;
    pen.lineWidth = 4;
    pen.stroke(shape);
  }
  pen.strokeStyle = own ?? color;
  pen.lineWidth = 2;
  pen.stroke(shape);
  pen.restore();
}
