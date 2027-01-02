// La bacheca degli appunti: foglietti da appendere, spostare e tagliare, fili da tirare.
// Qui si mostra e si raccolgono i gesti; che cosa vale lo decide la simulazione. Tutto si fa anche da tastiera.

import './board.css';
import { button, make } from '../logic/dom';
import type { Collect, Item } from './mirror';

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
  /** La domanda da cui parte la mappa. */
  title?: boolean;
}

export interface Thread {
  a: string;
  b: string;
  /** Filo percorso seguendo i collegamenti. */
  followed?: boolean;
  /** Parola scritta sul filo: diventa una freccia da `a` a `b`. */
  word?: string;
  /** Con le forbici per tagliarlo. */
  cuttable?: boolean;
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
  /** Nel cassetto non c'è più niente da appendere: sul telefono lascia il posto alla bacheca. */
  spare: boolean;
}

export interface BoardIntents {
  /** Il foglietto è stato toccato (mouse o tastiera). */
  touch(id: string): void;
  /** Un foglietto del cassetto è stato lasciato sulla bacheca. */
  drop(id: string): void;
  link(a: string, b: string): void;
  cut?(at: number): void;
  unlink?(a: string, b: string): void;
}

export interface BoardTexts {
  board: string;
  tray: string;
  pin: string;
  cut: string;
}

const SVG = 'http://www.w3.org/2000/svg';
/** Oltre questa distanza in pixel è un trascinamento, non un tocco: il dito trema di più. */
const DRAG = 6;
const FINGER_DRAG = 12;

/** Telefono di traverso, col dito: la stessa condizione dei fogli di stile. */
export const compact = (): boolean => window.matchMedia('(pointer: coarse) and (max-height: 560px)').matches;

export function createBoard(host: HTMLElement, texts: BoardTexts, intents: BoardIntents) {
  const root = make('div', 'studio mirrored');
  const board = make('div', 'studio-board');
  board.setAttribute('role', 'group');
  board.setAttribute('aria-label', texts.board);
  const threads = document.createElementNS(SVG, 'svg');
  threads.classList.add('studio-threads');
  threads.setAttribute('aria-hidden', 'true');
  const tags = make('div', 'studio-tags');
  board.append(threads, tags);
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

  /** Il punto sul bordo di un foglietto, nella direzione dell'altro: la freccia non copre le parole. */
  function edgeAt(id: string, toward: string): { x: number; y: number } | null {
    const node = nodes.get(id);
    const other = nodes.get(toward);
    if (node?.parentElement !== board || other?.parentElement !== board) return null;
    const dx = other.offsetLeft - node.offsetLeft;
    const dy = other.offsetTop - node.offsetTop;
    const scale = Math.min(
      1,
      (node.offsetWidth / 2 + 4) / Math.abs(dx || 1),
      (node.offsetHeight / 2 + 4) / Math.abs(dy || 1),
    );
    return { x: node.offsetLeft + dx * scale, y: node.offsetTop + dy * scale };
  }

  function draw(): void {
    const paths: SVGPathElement[] = [];
    const path = (d: string, className: string) => {
      const node = document.createElementNS(SVG, 'path');
      node.setAttribute('d', d);
      node.setAttribute('class', className);
      paths.push(node);
    };
    const yarn = (
      a: { x: number; y: number },
      b: { x: number; y: number },
      className: string,
      sag: number,
    ) => {
      const d = `M${a.x} ${a.y} Q${(a.x + b.x) / 2} ${(a.y + b.y) / 2 + sag} ${b.x} ${b.y}`;
      for (const layer of ['studio-yarn-shadow', 'studio-yarn']) path(d, `${layer} ${className}`);
    };
    const sagOf = (a: { x: number; y: number }, b: { x: number; y: number }) =>
      Math.min(14, Math.hypot(b.x - a.x, b.y - a.y) * 0.05);
    for (const thread of view?.threads ?? []) {
      const written = thread.word !== undefined;
      const a = written ? edgeAt(thread.a, thread.b) : pinAt(thread.a);
      const b = written ? edgeAt(thread.b, thread.a) : pinAt(thread.b);
      if (!a || !b) continue;
      yarn(a, b, thread.followed ? 'studio-followed' : '', written ? 0 : sagOf(a, b));
      if (!written) continue;
      // Punta della freccia sul foglietto d'arrivo.
      const angle = Math.atan2(b.y - a.y, b.x - a.x);
      const wing = (turn: number) =>
        `${b.x - 13 * Math.cos(angle + turn)} ${b.y - 13 * Math.sin(angle + turn)}`;
      path(`M${wing(0.55)} L${b.x} ${b.y} L${wing(-0.55)} Z`, 'studio-arrow');
      const tag = tags.querySelector<HTMLElement>(`[data-wire="${thread.a}>${thread.b}"]`);
      if (tag) {
        tag.style.left = `${(a.x + b.x) / 2}px`;
        tag.style.top = `${(a.y + b.y) / 2}px`;
      }
    }
    if (pulling) {
      const a = pinAt(pulling.from);
      if (a) yarn(a, pulling, 'studio-loose', sagOf(a, pulling));
    }
    threads.replaceChildren(...paths);
  }

  /** Le targhette sui fili: la parola e, se serve, le forbici. */
  function label(next: BoardView): void {
    const written = next.threads.filter((thread) => thread.word !== undefined);
    const wanted = new Set(written.map((thread) => `${thread.a}>${thread.b}`));
    for (const node of [...tags.children] as HTMLElement[])
      if (!wanted.has(node.dataset.wire!)) node.remove();
    for (const thread of written) {
      const wire = `${thread.a}>${thread.b}`;
      let node = tags.querySelector<HTMLElement>(`[data-wire="${wire}"]`);
      if (!node) {
        node = make('div', 'studio-tag');
        node.dataset.wire = wire;
        tags.append(node);
      }
      const signature = `${thread.word}|${thread.cuttable ? 1 : 0}`;
      if (node.dataset.signature !== signature) {
        node.dataset.signature = signature;
        node.replaceChildren(make('span', '', thread.word));
        if (thread.cuttable) {
          const scissors = button(
            '✂',
            `wire-${wire}`,
            () => intents.unlink?.(thread.a, thread.b),
            'studio-snip',
          );
          scissors.setAttribute('aria-label', `${texts.cut}: ${thread.word}`);
          node.append(scissors);
        }
      }
      node.classList.toggle('studio-hint', next.highlights.includes(`wire-${wire}`));
    }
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
      const slop = event.pointerType === 'touch' ? FINGER_DRAG : DRAG;
      const move = (now: PointerEvent) => {
        if (!dragged && Math.hypot(now.clientX - start.x, now.clientY - start.y) < slop) return;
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
          // Sul telefono la bacheca è piccola e cambia altezza: il foglietto va al suo posto.
          if (!compact()) moved.set(id, pointIn(now));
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
          const scissors = button('✂', `cut-${i + 1}`, () => intents.cut?.(i + 1), 'studio-scissors');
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
      node.classList.toggle('studio-question', card.title === true);
      node.classList.toggle('studio-hint', next.highlights.includes(card.id));
      node.classList.toggle('studio-marked', next.marked.includes(card.id));
      node.querySelector('.studio-note')?.setAttribute('aria-pressed', String(next.marked.includes(card.id)));
    }
    tray.hidden = !next.cards.some((card) => card.place === 'tray');
    tray.classList.toggle('studio-spare', next.spare);
    label(next);
    // Il fuoco resta sul foglietto anche se ha cambiato posto.
    if (focused && document.activeElement !== active) {
      const same = root.querySelector<HTMLElement>(`[data-key="${focused}"]:not(:disabled)`);
      (same ?? root.querySelector<HTMLElement>('button:not(:disabled)'))?.focus();
    }
    draw();
  }

  const resize = new ResizeObserver(draw);
  resize.observe(board);

  /** Che cosa c'è in bacheca, per il suo doppio in 3D. */
  const collect: Collect = (measure) => {
    const items: Item[] = [{ ...measure(board), kind: 'cork' }];
    // Ciò che non si vede (cassetto messo via sul telefono) non ha un doppio.
    if (tray.offsetWidth > 0) items.push({ ...measure(tray), kind: 'tray' });
    for (const node of nodes.values()) {
      if (node.offsetWidth === 0) continue;
      const state = node.classList.contains('studio-marked')
        ? 'marked'
        : node.classList.contains('studio-question')
          ? 'question'
          : '';
      items.push({
        ...measure(node),
        kind: 'paper',
        w: node.offsetWidth,
        h: node.offsetHeight,
        tilt: parseFloat(node.style.getPropertyValue('--tilt')) || 0,
        state,
      });
      const pin = node.querySelector('.studio-pin');
      // Anche senza filo da tirare il foglietto appeso ha la sua puntina.
      if (node.parentElement === board)
        items.push(
          pin
            ? { ...measure(pin), kind: 'pin', state }
            : { ...measure(node), y: measure(node).y - node.offsetHeight / 2 + 12, kind: 'pin', state },
        );
    }
    const area = measure(threads);
    const origin = [area.x - area.w / 2, area.y - area.h / 2];
    for (const path of threads.querySelectorAll('.studio-yarn, .studio-arrow')) {
      const points = path
        .getAttribute('d')!
        .match(/-?[\d.]+/g)!
        .map(Number);
      const moved = points.map((value, i) => value + origin[i % 2]!).join(' ');
      const arrow = path.classList.contains('studio-arrow');
      items.push({
        kind: arrow ? 'arrow' : 'yarn',
        x: 0,
        y: 0,
        w: path.classList.contains('studio-followed') ? 1 : 0,
        h: 0,
        state: moved,
      });
    }
    return items;
  };

  return {
    render,
    collect,
    dispose(): void {
      resize.disconnect();
      root.remove();
    },
  };
}
