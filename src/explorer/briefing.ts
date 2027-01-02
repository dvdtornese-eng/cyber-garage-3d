// La spiegazione uguale per tutti: che cosa ottenere, i passi col disegno, i tasti. E la prova guidata,
// che spunta un passo alla volta quando si fa davvero quel gesto.

import './briefing.css';
import { HOWTO, type Gesture, type HowTo } from '../content/howto';
import type { Id, TextKey } from '../contracts';
import { picture } from './pictures';
import { shownGesture } from './touch';

type Text = (key: TextKey, values?: Readonly<Record<string, string | number>>) => string;

export const howtoOf = (id: Id): HowTo | undefined => HOWTO[id];

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function stepList(id: Id, howto: HowTo, t: Text): HTMLOListElement {
  const list = make('ol', 'bf-steps');
  howto.steps.forEach((gesture, i) => {
    const item = make('li', 'bf-step');
    item.append(
      picture(shownGesture(gesture)),
      make('span', 'bf-number', `${i + 1}`),
      make('span', '', t(`how.${id}.${i + 1}`)),
    );
    list.append(item);
  });
  return list;
}

/** Obiettivo in una frase, passi e tasti: da mettere nel riquadro di chi spiega. */
export function briefing(id: Id, howto: HowTo, t: Text): HTMLElement {
  const node = make('div', 'bf');
  node.append(make('p', 'bf-goal', t(`how.${id}.goal`)), stepList(id, howto, t));
  const keys = make('ul', 'bf-keys');
  howto.keys.forEach((caps, i) => {
    const item = make('li', '');
    for (const cap of caps) item.append(make('kbd', 'bf-cap', cap));
    item.append(make('span', '', t(`how.${id}.key${i + 1}`)));
    keys.append(item);
  });
  node.append(keys);
  return node;
}

/** Quanto bisogna muoversi perché conti, in pixel. */
const REACH = 40;
const ARROWS = /^Arrow/;
const WALK = /^([wasd]|Arrow.*)$/i;

/** Un cerchio che pulsa sul punto da toccare: un elemento, o un punto del riquadro in pixel. */
export type Spot = Element | readonly [x: number, y: number] | null;

export function createSpot(host: HTMLElement) {
  const ring = make('div', 'bf-spot');
  ring.setAttribute('aria-hidden', 'true');
  ring.hidden = true;
  host.append(ring);
  return {
    at(spot: Spot): void {
      ring.hidden = !spot;
      if (!spot) return;
      const box = host.getBoundingClientRect();
      let x: number;
      let y: number;
      if (spot instanceof Element) {
        const target = spot.getBoundingClientRect();
        x = target.left + target.width / 2 - box.left;
        y = target.top + target.height / 2 - box.top;
      } else [x, y] = spot;
      ring.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    },
    dispose: () => ring.remove(),
  };
}

/**
 * La prova: un riquadro in alto con il passo da fare adesso. Ascolta i gesti su `surface`; quelli che non
 * si fanno con le mani («guarda», «aspetta») passano da soli dopo qualche secondo.
 */
export function createTrial(
  surface: HTMLElement,
  id: Id,
  howto: HowTo,
  t: Text,
  on: { done(): void },
  from = 0,
) {
  const panel = make('div', 'bf-trial');
  panel.setAttribute('role', 'status');
  let at = from;
  let timer = 0;
  let travelled = 0;
  let last: { x: number; y: number } | null = null;
  let down: { x: number; y: number; time: number } | null = null;

  function show(): void {
    const gesture = howto.steps[at];
    window.clearTimeout(timer);
    travelled = 0;
    if (!gesture) {
      panel.classList.add('bf-over');
      panel.replaceChildren(make('p', 'bf-trial-text', t('how.try-done')));
      return on.done();
    }
    const text = make('p', 'bf-trial-text');
    text.append(
      make('strong', '', `${t('how.try-now')} (${at + 1}/${howto.steps.length})`),
      make('span', '', t(`how.${id}.${at + 1}`)),
    );
    panel.replaceChildren(picture(shownGesture(gesture)), text);
    if (gesture === 'watch' || gesture === 'wait') timer = window.setTimeout(next, 3500);
  }

  function next(): void {
    at++;
    show();
  }

  /** Conta il gesto del passo, o quello che col dito lo sostituisce. */
  const did = (...gestures: Gesture[]) => {
    const now = howto.steps[at];
    if (now && (gestures.includes(now) || gestures.includes(shownGesture(now)))) next();
  };

  const listeners = new AbortController();
  const options = { signal: listeners.signal, capture: true };
  surface.addEventListener(
    'pointerdown',
    (event) => (down = { x: event.clientX, y: event.clientY, time: performance.now() }),
    options,
  );
  surface.addEventListener(
    'pointermove',
    (event) => {
      if (last) travelled += Math.hypot(event.clientX - last.x, event.clientY - last.y);
      last = { x: event.clientX, y: event.clientY };
      if (travelled < REACH) return;
      if (down) did('drag', 'move');
      else did('move');
    },
    options,
  );
  window.addEventListener(
    'pointerup',
    (event) => {
      if (!down) return;
      const held = performance.now() - down.time;
      const still = Math.hypot(event.clientX - down.x, event.clientY - down.y) < REACH;
      down = null;
      if (held > 500) did('hold');
      else if (still) did('click');
    },
    options,
  );
  // Sulla finestra: nei giochi a piedi i tasti vanno al mondo.
  window.addEventListener(
    'keydown',
    (event) => {
      if (ARROWS.test(event.key)) did('arrows', 'move', 'drag', 'click');
      if (event.key === ' ') did('space', 'hold', 'click');
      if (event.key === 'e' || event.key === 'E') did('key-e');
      if (WALK.test(event.key)) did('walk');
    },
    options,
  );
  show();

  return {
    element: panel,
    /** Il passo aperto (da 0): dopo l'ultimo, la prova è finita. */
    get step(): number {
      return at;
    },
    /** Il gesto che si sta aspettando. */
    get gesture(): Gesture | undefined {
      return howto.steps[at];
    },
    /** Il gioco è già riuscito: la prova si chiude da sé. */
    complete(): void {
      if (at >= howto.steps.length) return;
      at = howto.steps.length - 1;
      next();
    },
    dispose(): void {
      window.clearTimeout(timer);
      listeners.abort();
      panel.remove();
    },
  };
}
