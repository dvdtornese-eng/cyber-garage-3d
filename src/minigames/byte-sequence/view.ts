// Il visore di BYTE in primo piano: vetro nero, quattro segnali ai quattro lati e la fila delle tacche.

import './view.css';
import { make } from '../shell/dom';
import { SIGNALS } from './logic';

const ICONS: Record<(typeof SIGNALS)[number], string> = {
  sole: '<circle cx="24" cy="24" r="9"/><path d="M24 4v7M24 37v7M4 24h7M37 24h7M10 10l5 5M33 33l5 5M38 10l-5 5M15 33l-5 5"/>',
  goccia:
    '<path d="M24 5C17 15 11 22 11 30a13 13 0 0 0 26 0c0-8-6-15-13-25Z"/><path d="M18 31a7 7 0 0 0 6 6"/>',
  foglia: '<path d="M9 39C8 20 20 8 40 8c1 20-12 33-31 31Z"/><path d="M9 39 30 18M18 30h9M18 30v-9"/>',
  stella: '<path d="m24 5 5.6 11.8 12.9 1.7-9.4 9 2.4 12.8L24 34l-11.5 6.3 2.4-12.8-9.4-9 12.9-1.7Z"/>',
};

export function icon(signal: number): SVGSVGElement {
  const node = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  node.setAttribute('viewBox', '0 0 48 48');
  node.setAttribute('aria-hidden', 'true');
  node.classList.add('bs-icon');
  node.innerHTML = ICONS[SIGNALS[signal]!];
  return node;
}

export function createVisor(host: HTMLElement, names: readonly string[], onPress: (signal: number) => void) {
  const visor = make('div', 'bs-visor');
  const pads = SIGNALS.map((_, signal) => {
    const pad = make('button', 'bs-pad');
    pad.type = 'button';
    pad.dataset.signal = String(signal);
    pad.setAttribute('aria-label', names[signal]!);
    const twice = make('span', 'bs-twice', '×2');
    twice.hidden = true;
    pad.append(icon(signal), twice);
    pad.addEventListener('click', () => onPress(signal));
    return pad;
  });
  const eye = make('div', 'bs-eye');
  visor.append(eye, ...pads);
  const ticks = make('ol', 'bs-ticks');
  const side = make('div', 'bs-side');
  host.append(visor, ticks, side);

  /** Quale segnale sta in quale lato: cambia quando due si scambiano di posto. */
  const places = [0, 1, 2, 3];
  const place = () => places.forEach((signal, side) => (pads[signal]!.dataset.side = String(side)));
  place();

  return {
    pads,
    side,
    /** Il segnale che sta nel lato indicato (0 su, 1 destra, 2 giù, 3 sinistra). */
    at: (side: number) => places[side]!,
    swap(a: number, b: number): void {
      [places[a], places[b]] = [places[b]!, places[a]!];
      place();
    },
    light(signal: number, on: boolean, double = false): void {
      pads[signal]!.classList.toggle('bs-lit', on);
      pads[signal]!.querySelector<HTMLElement>('.bs-twice')!.hidden = !(on && double);
      visor.dataset.glow = on ? pads[signal]!.dataset.side : '';
    },
    /** `done` tacche piene; `drawings` i disegni dei passi, se si possono mostrare. */
    ticks(total: number, done: number, drawings: readonly number[] | null): void {
      ticks.replaceChildren(
        ...Array.from({ length: total }, (_, i) => {
          const tick = make('li', i < done ? 'bs-done' : '');
          if (drawings) tick.append(icon(drawings[i]!));
          return tick;
        }),
      );
    },
  };
}
