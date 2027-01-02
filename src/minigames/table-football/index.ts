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
  context.host.addEventListener(
    'pointermove',
    (event) => {
      const box = context.host.getBoundingClientRect();
      input.slide = (event.clientY - box.top - box.height / 2) / (box.height * MOUSE_SPAN);
    },
    { signal },
  );
  context.host.addEventListener('pointerdown', () => (input.kick = true), { signal });

  function tell(happened: Happening): void {
    if (happened === 'kick') context.tone(190, 0.07);
    else if (happened === 'block') context.tone(140, 0.05);
    else if (happened === 'wall') context.tone(110, 0.04);
    else if (happened === 'goal-mine' || happened === 'goal-theirs') {
      context.tone(happened === 'goal-mine' ? 520 : 260, 0.25);
      showScore();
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
