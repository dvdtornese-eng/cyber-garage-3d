// La bacheca degli appunti: foglietti da appendere, spostare e tagliare, fili da tirare.
// Qui si mostra e si raccolgono i gesti; che cosa vale lo decide la simulazione. Tutto si fa anche da tastiera.

import './board.css';
import { button, make } from '../logic/dom';

export interface Spot {
  /** Centro del foglietto, in percentuale della bacheca. */
  x: number;
  y: number;
}

export interface Card {
  id: string;
  text: string;
  /** Dove sta: appeso in bacheca o sparso nel cassetto. */
  place: 'board' | 'tray';
  spot: Spot;
  /** Nota lunga: le idee una dopo l'altra, con le forbici in mezzo. */
  pieces?: readonly { text: string; cut: boolean }[];
}

export interface Thread {
  a: string;
  b: string;
  /** Filo percorso seguendo i collegamenti. */
  followed: boolean;
}

export interface BoardView {
  cards: readonly Card[];
  threads: readonly Thread[];
  /** Con `true` ogni foglietto ha la sua puntina da cui tirare un filo. */
  linking: boolean;
  /** Foglietti e forbici da indicare. */
  highlights: readonly string[];
  /** Foglietto scelto, o percorsi: restano accesi. */
  marked: readonly string[];
}

export interface BoardIntents {
  /** Il foglietto è stato toccato (mouse o tastiera). */
  touch(id: string): void;
  /** Un foglietto del cassetto è stato lasciato sulla bacheca. */
  drop(id: string): void;
  link(a: string, b: string): void;
  cut(at: number): void;
}

export interface BoardTexts {
  board: string;
  tray: string;
  pin: string;
  cut: string;
}

const SVG = 'http://www.w3.org/2000/svg';
/** Oltre questa distanza in pixel è un trascinamento, non un tocco. */
const DRAG = 6;

export function createBoard(host: HTMLElement, texts: BoardTexts, intents: BoardIntents) {
  const root = make('div', 'studio');
  const board = make('div', 'studio-board');
  board.setAttribute('role', 'group');
  board.setAttribute('aria-label', texts.board);
  const threads = document.createElementNS(SVG, 'svg');
  threads.classList.add('studio-threads');
  threads.setAttribute('aria-hidden', 'true');
  board.append(threads);
  const tray = make('div', 'studio-tray');
  tray.setAttribute('role', 'group');
  tray.setAttribute('aria-label', texts.tray);
  root.append(board, tray);
  host.append(root);

  const nodes = new Map<string, HTMLElement>();
  /** Dove il giocatore ha messo i foglietti: resta finché l'attività è aperta. */
  const moved = new Map<string, Spot>();
  let view: BoardView | null = null;
  /** Filo che si sta tirando: foglietto di partenza e punta, in pixel della bacheca. */
  let pulling: { from: string; x: number; y: number } | null = null;
  let dragged = false;

  const spotOf = (card: Card) => moved.get(card.id) ?? card.spot;
  const inside = (value: number) => Math.min(92, Math.max(8, value));
  const pointIn = (event: PointerEvent): Spot => {
    const box = board.getBoundingClientRect();
    return {
      x: inside(((event.clientX - box.left) / box.width) * 100),
      y: inside(((event.clientY - box.top) / box.height) * 100),
    };
  };
  const over = (event: PointerEvent) => {
    const box = board.getBoundingClientRect();
    return (
      event.clientX >= box.left &&
      event.clientX <= box.right &&
      event.clientY >= box.top &&
      event.clientY <= box.bottom
    );
  };

  function place(node: HTMLElement, spot: Spot): void {
    node.style.left = `${spot.x}%`;
    node.style.top = `${spot.y}%`;
  }

  /** La puntina di un foglietto appeso: in cima, al centro. */
  function pinAt(id: string): { x: number; y: number } | null {
    const node = nodes.get(id);
    if (!node || node.parentElement !== board) return null;
    return { x: node.offsetLeft, y: node.offsetTop - node.offsetHeight / 2 + 8 };
  }

  function draw(): void {
    const paths: SVGPathElement[] = [];
    const yarn = (a: { x: number; y: number }, b: { x: number; y: number }, className: string) => {
      const sag = Math.min(14, Math.hypot(b.x - a.x, b.y - a.y) * 0.05);
      const d = `M${a.x} ${a.y} Q${(a.x + b.x) / 2} ${(a.y + b.y) / 2 + sag} ${b.x} ${b.y}`;
      for (const layer of ['studio-yarn-shadow', 'studio-yarn']) {
        const path = document.createElementNS(SVG, 'path');
        path.setAttribute('d', d);
        path.setAttribute('class', `${layer} ${className}`);
        paths.push(path);
      }
    };
    for (const thread of view?.threads ?? []) {
      const a = pinAt(thread.a);
      const b = pinAt(thread.b);
      if (a && b) yarn(a, b, thread.followed ? 'studio-followed' : '');
    }
    if (pulling) {
      const a = pinAt(pulling.from);
      if (a) yarn(a, pulling, 'studio-loose');
    }
    threads.replaceChildren(...paths);
  }

  /** Trascinare sposta il foglietto; dalla puntina tira un filo. */
  function handleDrag(node: HTMLElement, id: string): void {
    node.addEventListener('pointerdown', (event) => {
      const target = event.target as HTMLElement;
      if (event.button !== 0 || target.closest('.studio-scissors')) return;
      const fromPin = target.closest('.studio-pin') !== null;
      const start = { x: event.clientX, y: event.clientY };
      const home = node.getBoundingClientRect();
      const grab = { x: start.x - (home.left + home.width / 2), y: start.y - (home.top + home.height / 2) };
      const inTray = node.parentElement === tray;
      const stop = new AbortController();
      dragged = false;
      const move = (now: PointerEvent) => {
        if (!dragged && Math.hypot(now.clientX - start.x, now.clientY - start.y) < DRAG) return;
        dragged = true;
        const box = board.getBoundingClientRect();
        if (fromPin) {
          pulling = { from: id, x: now.clientX - box.left, y: now.clientY - box.top };
          return draw();
        }
        node.classList.add('studio-held');
        if (inTray) {
          node.style.translate = `${now.clientX - start.x}px ${now.clientY - start.y}px`;
          return;
        }
        const spot = {
          x: inside(((now.clientX - grab.x - box.left) / box.width) * 100),
          y: inside(((now.clientY - grab.y - box.top) / box.height) * 100),
        };
        moved.set(id, spot);
        place(node, spot);
        draw();
      };
      const end = (now: PointerEvent) => {
        stop.abort();
        node.classList.remove('studio-held');
        node.style.translate = '';
        pulling = null;
        if (!dragged) return;
        if (fromPin) {
          const hit = document
            .elementFromPoint(now.clientX, now.clientY)
            ?.closest<HTMLElement>('[data-card]');
          draw();
          if (hit && hit.dataset.card !== id) intents.link(id, hit.dataset.card!);
          return;
        }
        if (inTray && now.type === 'pointerup' && over(now)) {
          moved.set(id, pointIn(now));
          intents.drop(id);
          // Rifiutato: torna nel cassetto e la sua posizione non serve.
          if (node.parentElement === tray) moved.delete(id);
        }
        draw();
      };
      // Sulla finestra: un gesto veloce esce dal foglietto prima del primo movimento.
      window.addEventListener('pointermove', move, { signal: stop.signal });
      window.addEventListener('pointerup', end, { signal: stop.signal });
      window.addEventListener('pointercancel', end, { signal: stop.signal });
    });
    // Dopo un trascinamento il tocco che segue non conta.
    node.addEventListener(
      'click',
      (event) => {
        if (!dragged || event.detail === 0) return;
        event.stopPropagation();
        dragged = false;
      },
      true,
    );
  }

  function create(card: Card): HTMLElement {
    const node = make('div', 'studio-card');
    node.dataset.card = card.id;
    // Un'inclinazione sua, sempre la stessa: foglietti appesi a mano.
    const lean = [...card.id].reduce((sum, c) => sum + c.charCodeAt(0), 0);
    node.style.setProperty('--tilt', `${((lean % 7) - 3) * 0.6}deg`);
    handleDrag(node, card.id);
    return node;
  }

  function fill(node: HTMLElement, card: Card, linking: boolean, highlights: readonly string[]): void {
    const signature = JSON.stringify([card.pieces, linking && card.place === 'board']);
    if (node.dataset.signature !== signature) {
      node.dataset.signature = signature;
      const parts: HTMLElement[] = [];
      if (card.pieces) {
        node.classList.add('studio-long');
        card.pieces.forEach((piece, i) => {
          parts.push(make('p', 'studio-piece', piece.text));
          if (i === card.pieces!.length - 1) return;
          const scissors = button('✂', `cut-${i + 1}`, () => intents.cut(i + 1), 'studio-scissors');
          scissors.setAttribute('aria-label', `${texts.cut}: ${piece.text}`);
          scissors.disabled = piece.cut;
          parts.push(scissors);
        });
      } else {
        parts.push(button(card.text, `card-${card.id}`, () => intents.touch(card.id), 'studio-note'));
        if (linking && card.place === 'board') {
          const pin = button('', `pin-${card.id}`, () => intents.touch(card.id), 'studio-pin');
          pin.setAttribute('aria-label', `${texts.pin}: ${card.text}`);
          parts.unshift(pin);
        }
      }
      node.replaceChildren(...parts);
    }
    for (const scissors of node.querySelectorAll<HTMLElement>('.studio-scissors'))
      scissors.classList.toggle('studio-hint', highlights.includes(scissors.dataset.key!));
  }

  function render(next: BoardView): void {
    view = next;
    const active = document.activeElement as HTMLElement | null;
    const focused = active && root.contains(active) ? active.dataset.key : undefined;
    const wanted = new Set(next.cards.map((card) => card.id));
    for (const [id, node] of nodes)
      if (!wanted.has(id)) {
        node.remove();
        nodes.delete(id);
      }
    for (const card of next.cards) {
      let node = nodes.get(card.id);
      if (!node) nodes.set(card.id, (node = create(card)));
      fill(node, card, next.linking, next.highlights);
      const home = card.place === 'board' ? board : tray;
      if (node.parentElement !== home) home.append(node);
      if (card.place === 'board') place(node, spotOf(card));
      else node.style.left = node.style.top = '';
      node.classList.toggle('studio-hint', next.highlights.includes(card.id));
      node.classList.toggle('studio-marked', next.marked.includes(card.id));
      node.querySelector('.studio-note')?.setAttribute('aria-pressed', String(next.marked.includes(card.id)));
    }
    tray.hidden = !next.cards.some((card) => card.place === 'tray');
    // Il fuoco resta sul foglietto anche se ha cambiato posto.
    if (focused && document.activeElement !== active) {
      const same = root.querySelector<HTMLElement>(`[data-key="${focused}"]:not(:disabled)`);
      (same ?? root.querySelector<HTMLElement>('button:not(:disabled)'))?.focus();
    }
    draw();
  }

  const resize = new ResizeObserver(draw);
  resize.observe(board);

  return {
    render,
    dispose(): void {
      resize.disconnect();
      root.remove();
    },
  };
}
