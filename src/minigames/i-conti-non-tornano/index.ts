// «Due prove si smentiscono. Mettile una accanto all'altra»: trascinando, o toccando prima l'una e poi l'altra.

import type { ShellFactory } from '../shell/types';
import { accuse, asking, clashes, clock, compare, createGame, isLost, isOver, tied, WALK } from './logic';
import { createBoard } from './view';

/** Millisecondi di pressione che ingrandiscono una prova, e pixel oltre i quali si sta trascinando. */
const LONG = 450;
const SLOP = 10;

const create: ShellFactory = (context) => {
  const { level, seed, calm, host, t, sound, hint, finish } = context;
  const game = createGame(level, seed, calm);
  const { proofs } = game;
  /** La coppia che si smentisce: serve alla prova guidata. */
  const answer = clashes(proofs, game.level.walk)[0]!;
  /** La prova scelta per prima. */
  let held: number | null = null;
  let person: number | null = null;
  let press: { at: number; id: number; x: number; y: number; timer: number } | null = null;
  let dragging = false;
  let zoomed = false;
  /** Il clic che chiude un trascinamento o un ingrandimento non conta. */
  let swallow = false;

  const board = createBoard(host, game, t, choose);
  const { cards, chips, columns } = board;

  function choose(who: number): void {
    person = person === who ? null : who;
    chips.forEach((chip, i) => chip.setAttribute('aria-pressed', String(i === person)));
    cards.forEach((card, i) => card.classList.toggle('cn-dim', person !== null && proofs[i]!.who !== person));
    sound('part-pick');
  }

  function paint(): void {
    cards.forEach((card, i) => {
      card.setAttribute('aria-pressed', String(i === held));
      card.classList.toggle('cn-tied', tied(game, i));
      if (asking(game) && !game.solved && tied(game, i)) card.dataset.stamp = t('mg-conti.stamp');
      else delete card.dataset.stamp;
    });
    board.threads(game.threads);
    board.origin(held);
    board.misses();
  }

  /** La frase del confronto vero: l'orologio corretto, poi la strada. */
  function sentence(result: ReturnType<typeof compare>, a: number, b: number): string {
    if (result === 'nameless' || result === 'others' || result === 'place') return t(`mg-conti.${result}`);
    const one = proofs[a]!;
    const two = proofs[b]!;
    const fixed = [one, two]
      .filter((p) => p.off)
      .map((p) =>
        t('mg-conti.fix', {
          source: t(`mg-conti.fixed.${p.source}`),
          real: clock(p.time),
        }),
      );
    const gap = Math.abs(one.time - two.time);
    const values = {
      who: t(`npc.${game.people[one.who]}.name`),
      time: clock(one.time),
      other: clock(two.time),
      from: t(`mg-conti.from.${one.place}`),
      to: t(`mg-conti.to.${two.place}`),
      n: WALK[one.place]![two.place]!,
      gap,
    };
    const words =
      result === 'clash'
        ? gap === 0
          ? 'mg-conti.clash-time'
          : gap === 1
            ? 'mg-conti.clash-one'
            : 'mg-conti.clash-walk'
        : game.level.walk
          ? 'mg-conti.fits-walk'
          : 'mg-conti.fits-time';
    return [...fixed, t(words, values)].join(' ');
  }

  function finished(): void {
    const won = !isLost(game);
    // La storia intera: chi non poteva, quale carta sbagliava e perché, e com'è finita.
    const [a, b] = game.threads[0] ?? answer;
    const fake = proofs[a]!.fake ? proofs[a]! : proofs.find((p) => p.fake)!;
    const other = proofs[a]!.fake ? proofs[b]! : proofs[a]!;
    const line = won
      ? [
          t('mg-conti.story', {
            who: t(`npc.${game.people[fake.who]}.name`),
            first: t(`mg-conti.in.${other.place}`),
            time: clock(other.time),
            second: t(`mg-conti.in.${fake.place}`),
            other: clock(fake.time),
          }),
          t('mg-conti.because', {
            source: t(`mg-conti.the.${fake.source}`),
            why: t(`mg-conti.why.${fake.source}`),
          }),
          t(`mg-conti.end.${game.story}`),
        ].join(' ')
      : t('mg-conti.lose');
    finish({ won, score: game.misses + 1, line });
  }

  function together(a: number, b: number): void {
    held = null;
    if (a === b || isOver(game)) return paint();
    const threads = game.threads.length;
    const result = compare(game, a, b);
    sound(result === 'clash' ? 'part-place' : 'try-again');
    const words = [sentence(result, a, b)];
    if (asking(game) && result === 'clash') words.push(t(threads ? 'mg-conti.second' : 'mg-conti.who'));
    paint();
    hint(words.join(' '));
    if (isOver(game)) finished();
  }

  function pick(at: number): void {
    if (isOver(game)) return;
    if (held === null && asking(game) && tied(game, at)) {
      const right = accuse(game, at);
      sound(right ? 'part-place' : 'try-again');
      paint();
      if (!right) hint(t('mg-conti.wrong'));
      if (isOver(game)) finished();
      return;
    }
    if (held !== null && held !== at) return together(held, at);
    held = held === at ? null : at;
    sound('part-pick');
    paint();
    if (held !== null) hint(t('mg-conti.next'));
  }

  const cardAt = (target: EventTarget | null) =>
    target instanceof Element ? target.closest<HTMLElement>('.cn-card') : null;

  function release(): void {
    if (!press) return;
    window.clearTimeout(press.timer);
    cards[press.at]!.style.translate = '';
    cards[press.at]!.classList.remove('cn-drag');
    board.zoom(null);
    press = null;
    dragging = false;
    zoomed = false;
  }

  function onPointerDown(event: PointerEvent): void {
    swallow = false;
    const card = cardAt(event.target);
    if (!card || press || isOver(game)) return;
    const at = Number(card.dataset.at);
    const timer = window.setTimeout(() => {
      zoomed = true;
      board.zoom(at);
    }, LONG);
    press = { at, id: event.pointerId, x: event.clientX, y: event.clientY, timer };
  }

  function onPointerMove(event: PointerEvent): void {
    if (!press || event.pointerId !== press.id) return;
    const dx = event.clientX - press.x;
    const dy = event.clientY - press.y;
    if (!dragging) {
      if (Math.hypot(dx, dy) < SLOP) return;
      window.clearTimeout(press.timer);
      board.zoom(null);
      zoomed = false;
      dragging = true;
      host.setPointerCapture(event.pointerId);
      cards[press.at]!.classList.add('cn-drag');
      board.origin(press.at);
    }
    cards[press.at]!.style.translate = `${dx}px ${dy}px`;
  }

  function onPointerUp(event: PointerEvent): void {
    if (!press || event.pointerId !== press.id) return;
    const { at } = press;
    const dropped = dragging;
    swallow = dragging || zoomed;
    release();
    if (!dropped) return;
    const onto = document
      .elementsFromPoint(event.clientX, event.clientY)
      .map(cardAt)
      .find((card) => card && card !== cards[at]);
    if (onto) together(at, Number(onto.dataset.at));
    else board.origin(held);
  }

  function onClick(event: MouseEvent): void {
    const card = cardAt(event.target);
    // `detail` è 0 quando il clic viene dalla tastiera.
    if (!card || (swallow && event.detail !== 0)) return;
    pick(Number(card.dataset.at));
  }

  const STEPS: Readonly<Record<string, number>> = {
    ArrowLeft: -1,
    ArrowRight: 1,
    ArrowUp: -columns,
    ArrowDown: columns,
  };

  function onKeyDown(event: KeyboardEvent): void {
    const step = STEPS[event.key];
    if (step) {
      event.preventDefault();
      const now = cards.indexOf(document.activeElement as HTMLButtonElement);
      const next = now < 0 ? 0 : now + step;
      cards[next >= 0 && next < cards.length ? next : now]!.focus();
    } else if (/^[1-4]$/.test(event.key) && Number(event.key) <= chips.length) {
      choose(Number(event.key) - 1);
    } else if (event.key === 'Escape' && held !== null) {
      // Con una prova scelta Esc la lascia, senza chiudere il gioco.
      event.preventDefault();
      event.stopPropagation();
      held = null;
      paint();
    }
  }

  const look = (event: Event) => {
    const card = cardAt(event.target);
    if (card && held === null) board.origin(Number(card.dataset.at));
  };
  const noMenu = (event: Event) => event.preventDefault();
  host.addEventListener('pointerdown', onPointerDown);
  host.addEventListener('pointermove', onPointerMove);
  host.addEventListener('pointerup', onPointerUp);
  host.addEventListener('pointercancel', release);
  host.addEventListener('click', onClick);
  host.addEventListener('keydown', onKeyDown);
  host.addEventListener('focusin', look);
  host.addEventListener('pointerover', look);
  host.addEventListener('contextmenu', noMenu);
  paint();

  return {
    // Nella prova: la persona, poi le sue due prove.
    spot(gesture) {
      if (gesture === 'click') return chips[proofs[answer[0]]!.who]!;
      if (gesture === 'watch') return cards[answer[0]]!;
      if (gesture !== 'drag') return null;
      const first = held ?? (dragging ? press!.at : null);
      return cards[first === answer[0] ? answer[1] : answer[0]]!;
    },
    update() {},
    dispose() {
      release();
      board.dispose();
      host.removeEventListener('pointerdown', onPointerDown);
      host.removeEventListener('pointermove', onPointerMove);
      host.removeEventListener('pointerup', onPointerUp);
      host.removeEventListener('pointercancel', release);
      host.removeEventListener('click', onClick);
      host.removeEventListener('keydown', onKeyDown);
      host.removeEventListener('focusin', look);
      host.removeEventListener('pointerover', look);
      host.removeEventListener('contextmenu', noMenu);
    },
  };
};

export default create;
