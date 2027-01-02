// I disegni dei gesti: piccoli, di linea, animati dal foglio di stile. Uno per gesto, uguali in ogni gioco.

import type { Gesture } from '../content/howto';

const NS = 'http://www.w3.org/2000/svg';

type Shape = readonly [tag: string, attributes: Record<string, string>, text?: string];

const path = (d: string, extra: Record<string, string> = {}): Shape => ['path', { d, ...extra }];
const box = (
  x: number,
  y: number,
  width: number,
  height: number,
  extra: Record<string, string> = {},
): Shape => ['rect', { x: `${x}`, y: `${y}`, width: `${width}`, height: `${height}`, rx: '4', ...extra }];
const word = (x: number, y: number, text: string, extra: Record<string, string> = {}): Shape => [
  'text',
  { x: `${x}`, y: `${y}`, 'text-anchor': 'middle', class: 'bf-word', ...extra },
  text,
];

/** La freccia del puntatore, con la punta in (x, y). */
const cursor = (x: number, y: number, moving: string): Shape =>
  path(`M${x} ${y}l0 17 4-4 3 7 4-2-3-7 6 0z`, { class: `bf-fill ${moving}` });
const ring = (x: number, y: number): Shape => ['circle', { cx: `${x}`, cy: `${y}`, r: '7', class: 'bf-tap' }];
const keycap = (x: number, y: number, width: number, label: string, pressed = ''): Shape[] => [
  box(x, y, width, 16, { class: pressed }),
  word(x + width / 2, y + 12, label),
];

const DRAWINGS: Record<Gesture, readonly Shape[]> = {
  move: [
    path('M10 38h44', { class: 'bf-dash' }),
    path('M14 34l-6 4 6 4M50 34l6 4-6 4'),
    cursor(28, 8, 'bf-slide'),
  ],
  click: [box(18, 26, 28, 16), ring(30, 26), cursor(30, 26, 'bf-press')],
  drag: [
    ring(22, 20),
    path('M22 20q14-14 26 6', { class: 'bf-dash' }),
    path('M44 22l5 5 2-7'),
    cursor(22, 20, 'bf-carry'),
  ],
  hold: [ring(28, 18), ['circle', { cx: '28', cy: '18', r: '11', class: 'bf-fillup' }], cursor(28, 18, '')],
  arrows: [
    ...keycap(24, 6, 16, '↑'),
    ...keycap(6, 26, 16, '←'),
    ...keycap(24, 26, 16, '↓'),
    ...keycap(42, 26, 16, '→', 'bf-key'),
  ],
  space: [...keycap(6, 22, 52, 'Spazio', 'bf-key')],
  'key-e': [...keycap(24, 18, 18, 'E', 'bf-key')],
  walk: [
    ...keycap(24, 6, 16, 'W', 'bf-key'),
    ...keycap(6, 26, 16, 'A'),
    ...keycap(24, 26, 16, 'S'),
    ...keycap(42, 26, 16, 'D'),
  ],
  watch: [
    path('M6 24q26-26 52 0q-26 26-52 0z'),
    ['circle', { cx: '32', cy: '24', r: '7', class: 'bf-fill bf-look' }],
  ],
  wait: [
    ['circle', { cx: '32', cy: '24', r: '17' }],
    path('M32 24v-12', { class: 'bf-hand' }),
    path('M32 24h8'),
  ],
};

export function picture(gesture: Gesture): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 64 48');
  svg.setAttribute('class', `bf-pic bf-pic-${gesture}`);
  svg.setAttribute('aria-hidden', 'true');
  for (const [tag, attributes, text] of DRAWINGS[gesture]) {
    const node = document.createElementNS(NS, tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    if (text) node.textContent = text;
    svg.append(node);
  }
  return svg;
}
