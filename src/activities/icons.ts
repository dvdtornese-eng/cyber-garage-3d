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
  panel: 'M5 5h14l2.5 11h-19zM12 5v11M4 10.500h16M9 20h6M12 16v4',
  turbine:
    'M12 11v10.500M9.5 21.500h5M12 9.500V2M12 9.500l6.5 3.700M12 9.500l-6.5 3.700M13 9.500a1 1 0 1 1-2 0a1 1 0 1 1 2 0',
  battery: 'M3 8h16v9H3zM19 11h2.500v3H19M6.5 10.500v4M10 10.500v4M13.5 10.500v4',
  flywheel:
    'M20 11a8 8 0 1 1-16 0a8 8 0 1 1 16 0M14 11a2 2 0 1 1-4 0a2 2 0 1 1 4 0M12 3v6M12 13v6M4 11h6M14 11h6M6 21.500h12',
  bulb: 'M9 17c0-2.5-3.5-4-3.5-8a6.5 6.5 0 0 1 13 0c0 4-3.5 5.5-3.5 8zM9.5 20h5M12 17v-5',
  kettle: 'M7 9h9l2 11H5zM8.5 9a3 3 0 0 1 6 0M11.5 6V4M16.8 12H19a2.5 2.5 0 0 1 .5 5M7 11L3.5 9.5',
  plug: 'M8 3v5M16 3v5M5.5 8h13v3.500a6.5 6.5 0 0 1-13 0zM12 18v3.5',
  sticker:
    'M12 2.500l2.5 4l4.5-.500l.5 4.500l3 3.500l-4 2l-1 4.500l-4.5-1.500l-4 2l-1.5-4.300L3 15l2-4l-1.5-4.300l4.5.300zM13 7.500l-3 5h4l-2.5 4',
  antenna:
    'M12 21.500V9M9 21.500h6M13 8a1 1 0 1 1-2 0a1 1 0 1 1 2 0M8.5 11a5 5 0 0 1 0-6M15.5 11a5 5 0 0 0 0-6M5.8 13a9 9 0 0 1 0-10M18.2 13a9 9 0 0 0 0-10',
  brush:
    'M13 10.500L20 3l1 1l-7.5 7M13.5 11a3.5 3.5 0 0 1-1 6c-2.5 1-5.5 3.5-9 3c2-1 1.5-3 2.5-5.500a4 4 0 0 1 7.5-3.5',
  microwave:
    'M2.5 5h19v13.500h-19zM5 7.500h10.500v8.500H5zM18.5 8.500v.100M18.5 11.500v.100M18.5 14.500v.100M7.5 11c1-1.5 2-1.5 3 0s2 1.5 3 0M5 21h2M17 21h2',
  wall: 'M3 4h18v16H3zM3 9.300h18M3 14.700h18M9 4v5.300M15 4v5.300M6 9.300v5.400M12 9.300v5.400M18 9.300v5.400M9 14.700V20M15 14.700V20',
  near: 'M7.5 6.500a2 2 0 1 1-4 0a2 2 0 1 1 4 0M2.5 20v-5a3 3 0 0 1 6 0v5M20.5 6.500a2 2 0 1 1-4 0a2 2 0 1 1 4 0M15.5 20v-5a3 3 0 0 1 6 0v5M10 11.500h4M10 11.500l1.3-1.300M10 11.500l1.3 1.300M14 11.500l-1.3-1.300M14 11.500l-1.3 1.3',
  plus: 'M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0M12 7.500v9M7.5 12h9',
  noise: 'M2 12h2.500l1.5-5l2.5 11l2.5-14l2 15l2.5-12l2 8l1.5-3H22',
  equal: 'M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0M8 10h8M8 14h8',
  friend:
    'M2.5 11L9 5l6.5 6M4.5 9.500V20h9V9.500M7.5 20v-4.500h3V20M21.5 11.500a2 2 0 1 1-4 0a2 2 0 1 1 4 0M16.5 20v-3a3 3 0 0 1 6 0v3',
  folders: 'M2.5 6.500h6l1.5 2h7.500v9h-15zM6.5 20.500h15v-9',
  stick: 'M8 9h8v12H8zM9.5 9V3h5v6M11 5.500v.100M13 5.500v.100M12 13v4',
  drive: 'M4 3.500h16v17H4zM17 10a5 5 0 1 1-10 0a5 5 0 1 1 10 0M12 10l3.5 5.500M7 18v.100M10 18h7',
  cloud:
    'M7 18a4.5 4.5 0 0 1-.5-9a6 6 0 0 1 11.5 1.500a3.8 3.8 0 0 1 0 7.500zM12 15.500v-5M9.8 12.500L12 10.300l2.2 2.2',
  mirror: 'M2.5 5h7v14h-7zM14.5 5h7v14h-7zM12 3v2M12 7v2M12 11v2M12 15v2M12 19v2M5 15.500h2M17 15.500h2',
  home: 'M3 11.500L12 4l9 7.500M5.5 9.500V20h13V9.500M10 20v-5.500h4V20',
  away: 'M2 13l5-4.500l5 4.500M3.5 12v7h7v-7M14 9.500l4-3.500l4 3.500M15.5 8.500V14h5V8.500M8 5c2-2.5 5-3 7-2M13.5 1.500L15.5 3L13.8 4.8',
  cross: 'M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0M8.5 8.500l7 7M15.5 8.500l-7 7',
  border: 'M4 8V4h4M11 4h2.500M16.5 4H20v4M20 11v2.500M20 16.500V20h-4M13 20h-2.500M7.5 20H4v-4M4 13v-2.5',
  inside: 'M3 3h18v18H3zM14 8.500a2 2 0 1 1-4 0a2 2 0 1 1 4 0M8.5 18v-2.500a3.5 3.5 0 0 1 7 0V18',
  pause: 'M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0M9.8 8.500v7M14.2 8.500v7',
  stairs: 'M3 20h4.500v-4H12v-4h4.500V8H21M4 11l6.5-6.500M10.5 4.500H7M10.5 4.500V8',
  chair: 'M7 3v10h10V3M7 8h10M7 13v8M17 13v8M5.5 13h13',
  table: 'M2.5 8h19v3h-19zM5 11v9.500M19 11v9.500M5 15h14',
  headset: 'M3 8h18v8.500h-5.500L13.5 14h-3l-2 2.500H3zM5 8c1-3 3.5-4 7-4s6 1 7 4',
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
