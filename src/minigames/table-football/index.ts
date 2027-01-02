// Calcio balilla: le stecche seguono il mouse o le frecce (anche W e S), clic o Spazio calcia.

import './view.css';
import { make } from '../shell/dom';
import type { ShellFactory } from '../shell/types';
import { OPPONENTS, advanceMatch, createMatch, type Happening, type Input, type Match } from './logic';
import { createTable } from './view';

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
/** Che frazione dell'altezza del riquadro porta le stecche da un capo all'altro. */
const MOUSE_SPAN = 0.28;
/** Entro tanti pixel il dito ha solo toccato. */
const TAP = 8;
const clamp = (slide: number) => Math.max(-1, Math.min(1, slide));

/** Il risultato in parole: chi vince davanti. */
export function resultOf(match: Match): { won: boolean; score: number; first: number; second: number } {
  const [mine, theirs] = match.goals;
  const won = match.winner === 0;
  return {
    won,
    // Il record è la vittoria con più scarto; senza vittoria non c'è.
    score: won ? mine - theirs : 0,
    first: Math.max(mine, theirs),
    second: Math.min(mine, theirs),
  };
}

const create: ShellFactory = (context) => {
  const opponent = OPPONENTS[context.level]!;
  const match = createMatch(context.seed, context.calm);
  const table = createTable(context);
  const input: Input = { move: 0, slide: null, kick: false };
  const held = new Set<string>();
  const listeners = new AbortController();
  const { signal } = listeners;
  const name = context.t(`mg.football.name.${opponent.id}`);
  let over = false;

  // Il punteggio resta in vista, con il colore di ogni squadra accanto al nome.
  const score = make('p', 'tf-score');
  const sides = [context.t('mg.football.you'), name].map((who, i) => {
    const points = make('b');
    score.append(make('i', i ? 'tf-theirs' : 'tf-mine'), ` ${who} `, points);
    return points;
  });
  const showScore = () => sides.forEach((points, i) => (points.textContent = String(match.goals[i])));
  showScore();
  context.host.append(score);

  function steer(): void {
    let up = false;
    let down = false;
    for (const code of held) {
      up ||= UP.has(code);
      down ||= DOWN.has(code);
    }
    input.move = up === down ? 0 : up ? -1 : 1;
  }

  context.host.addEventListener(
    'keydown',
    (event) => {
      if (event.code === 'Space') {
        event.preventDefault();
        if (!event.repeat) input.kick = true;
      } else if (UP.has(event.code) || DOWN.has(event.code)) {
        event.preventDefault();
        held.add(event.code);
        // Chi usa i tasti non è tirato indietro dal mouse fermo.
        input.slide = null;
        steer();
      }
    },
    { signal },
  );
  window.addEventListener(
    'keyup',
    (event) => {
      held.delete(event.code);
      steer();
    },
    { signal },
  );
  /** Il dito che muove le stecche, e da dove è partito. */
  let finger: { id: number; y: number; slide: number; moved: boolean } | null = null;
  context.host.addEventListener(
    'pointermove',
    (event) => {
      const box = context.host.getBoundingClientRect();
      if (event.pointerType !== 'touch') {
        input.slide = (event.clientY - box.top - box.height / 2) / (box.height * MOUSE_SPAN);
        return;
      }
      // Col dito conta lo spostamento: le stecche non saltano dove ci si appoggia, e il tocco calcia soltanto.
      if (finger?.id !== event.pointerId) return;
      finger.moved ||= Math.abs(event.clientY - finger.y) > TAP;
      if (finger.moved)
        input.slide = clamp(finger.slide + (event.clientY - finger.y) / (box.height * MOUSE_SPAN));
    },
    { signal },
  );
  context.host.addEventListener(
    'pointerdown',
    (event) => {
      input.kick = true;
      // Un secondo dito calcia mentre il primo muove.
      if (event.pointerType === 'touch' && !finger)
        finger = { id: event.pointerId, y: event.clientY, slide: match.teams[0].slide, moved: false };
    },
    { signal },
  );
  const lift = (event: PointerEvent) => {
    if (finger?.id === event.pointerId) finger = null;
  };
  context.host.addEventListener('pointerup', lift, { signal });
  context.host.addEventListener('pointercancel', lift, { signal });

  function tell(happened: Happening): void {
    if (happened === 'kick') context.tone(190, 0.07);
    else if (happened === 'block') context.tone(140, 0.05);
    else if (happened === 'wall') context.tone(110, 0.04);
    else if (happened === 'goal-mine' || happened === 'goal-theirs') {
      context.tone(happened === 'goal-mine' ? 520 : 260, 0.25);
      showScore();
      // Un gol si festeggia per un secondo, in grande.
      const cheer = make('p', happened === 'goal-mine' ? 'tf-goal' : 'tf-goal tf-goal-theirs');
      cheer.setAttribute('aria-hidden', 'true');
      cheer.textContent = context.t('mg.football.cheer');
      cheer.addEventListener('animationend', () => cheer.remove());
      context.host.querySelector('.tf-goal')?.remove();
      context.host.append(cheer);
      context.hint(
        context.t(`mg.football.${happened}`, { mine: match.goals[0], theirs: match.goals[1], name }),
      );
    }
  }

  context.hint(context.t('mg.football.versus'));
  table.sync(match, 0);

  return {
    view: table.view,
    update(delta) {
      if (over) return;
      const before = match.tick;
      tell(advanceMatch(match, input, opponent, delta));
      // Il calcio chiesto resta finché un passo delle regole non lo ha letto.
      if (match.tick !== before) input.kick = false;
      table.sync(match, delta);
      if (match.winner === null) return;
      over = true;
      // A partita ferma gli omini tornano dritti.
      for (const team of match.teams) team.kick = 0;
      table.sync(match, 0);
      const { won, score, first, second } = resultOf(match);
      const word = (n: number) => context.t(`mg.football.n${n}`);
      const a = word(first);
      context.finish({
        won,
        score,
        line: context.t(`mg.football.${won ? 'won' : 'lost'}.${opponent.id}`, {
          a: a.charAt(0).toUpperCase() + a.slice(1),
          b: word(second),
        }),
      });
    },
    dispose() {
      listeners.abort();
      score.remove();
      table.dispose();
    },
  };
};

export default create;
