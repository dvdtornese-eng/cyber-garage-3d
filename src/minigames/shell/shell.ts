// Il guscio comune dei minigiochi: regola, livelli, «Senza fretta», risultato, record, uscita.
// Il gioco vive nel riquadro (o nella sua scena); tutto ciò che sta intorno è uguale per tutti.

import './shell.css';
import type { ExperienceInstance, GameContext, ModelScope, TextKey } from '../../contracts';
import { key, make } from './dom';
import { afterPlay, LEVELS, reached, type MinigameProgress } from './progress';
import { createTones } from './tone';
import type { Minigame, MinigameInstance } from './types';

export interface ShellOptions {
  game: GameContext;
  models: ModelScope;
  minigame: Minigame;
  progress: MinigameProgress;
  onProgress(progress: MinigameProgress): void;
  onExit(): void;
}

export function createShell(host: HTMLElement, options: ShellOptions) {
  const { game, models, minigame, onProgress, onExit } = options;
  const t = (textKey: TextKey, values?: Record<string, string | number>) => game.text(textKey, values);
  let progress = options.progress;
  let level = reached(progress);
  let run: MinigameInstance | null = null;

  const tones = createTones(() => {
    const { muted, volumes } = game.save.state.settings;
    return muted ? 0 : volumes.effects;
  });

  const root = make('div', game.reducedMotion ? 'mg mg-still' : 'mg');
  const cabinet = make('div', 'mg-cabinet');
  const bar = make('div', 'mg-bar');
  const levelName = make('span');
  const record = make('span');
  bar.append(levelName, record);
  const view = make('div', 'mg-view');
  const status = make('p', 'mg-hint');
  status.setAttribute('role', 'status');
  cabinet.append(bar, view, status);
  root.append(cabinet);
  host.append(root);

  function header(): void {
    levelName.textContent = t('mg.level', { n: level + 1, total: LEVELS });
    const best = progress.best[level];
    record.textContent = best === undefined ? '' : t(minigame.recordKey, { score: best });
  }

  function save(next: MinigameProgress): void {
    progress = next;
    onProgress(progress);
  }

  function stop(): void {
    run?.dispose();
    run = null;
    tones.noise(0);
    root.classList.remove('mg-3d');
  }

  function choices(): HTMLElement {
    const list = make('div', 'mg-row');
    list.setAttribute('role', 'group');
    list.setAttribute('aria-label', t('mg.levels'));
    for (let i = 0; i < LEVELS; i++) {
      const node = key(
        String(i + 1),
        `level-${i + 1}`,
        () => {
          level = i;
          intro(`level-${i + 1}`);
        },
        'cg-btn mg-chip',
      );
      node.disabled = i > progress.level;
      node.setAttribute('aria-pressed', String(i === level));
      node.setAttribute('aria-label', t('mg.level', { n: i + 1, total: LEVELS }));
      list.append(node);
    }
    return list;
  }

  function calmBox(): HTMLElement {
    const label = make('label', 'mg-calm');
    const box = make('input');
    box.type = 'checkbox';
    box.checked = progress.calm;
    box.dataset.key = 'calm';
    box.addEventListener('change', () => save({ ...progress, calm: box.checked }));
    label.append(box, make('span', '', t('mg.calm')));
    return label;
  }

  function intro(focus = 'play'): void {
    stop();
    header();
    status.textContent = '';
    const card = make('div', 'mg-card');
    if (progress.times === 0) card.append(make('p', 'mg-found', t('mg.found')));
    card.append(
      make('p', 'mg-rule', t(minigame.ruleKey)),
      choices(),
      calmBox(),
      key(t('mg.start'), 'play', play, 'cg-btn cg-btn-primary'),
    );
    view.replaceChildren(card);
    card.querySelector<HTMLElement>(`[data-key="${focus}"]`)?.focus();
  }

  function play(): void {
    stop();
    header();
    status.textContent = '';
    const surface = make('div', 'mg-surface');
    surface.tabIndex = 0;
    surface.setAttribute('role', 'group');
    surface.setAttribute('aria-label', t(minigame.ruleKey));
    view.replaceChildren(surface);
    surface.focus();
    let over = false;
    const playing = level;
    run = minigame.create({
      level: playing,
      calm: progress.calm,
      reducedMotion: game.reducedMotion,
      seed: Math.floor(Math.random() * 0x7fffffff),
      host: surface,
      models,
      t,
      sound: (cue) => game.events.emit('sound', { cue }),
      hint: (text) => (status.textContent = text),
      finish(result) {
        if (over) return;
        over = true;
        finished(playing, result, surface);
      },
      tone: tones.play,
      noise: tones.noise,
      canvas: game.canvas,
      quality: game.quality,
      environment: (name) => game.environment(name),
    });
    if (run.view) {
      root.classList.add('mg-3d');
      fit();
    }
  }

  /** Il gioco resta in vista, fermo, sotto l'esito. */
  function finished(
    played: number,
    result: { won: boolean; score: number; line: string },
    surface: HTMLElement,
  ): void {
    surface.inert = true;
    tones.noise(0);
    save(afterPlay(progress, played, result, minigame.better));
    header();
    status.textContent = '';
    game.events.emit('sound', { cue: result.won ? 'success' : 'try-again' });

    const last = result.won && played === LEVELS - 1;
    const card = make('div', 'mg-result');
    card.setAttribute('role', 'group');
    const words = make('div');
    words.setAttribute('role', 'status');
    card.append(words);
    const row = make('div', 'mg-row');
    const exit = key(t('mg.exit'), 'exit', onExit, last ? 'cg-btn cg-btn-primary' : 'cg-btn');
    let primary = exit;
    if (!result.won) {
      primary = key(t('mg.retry'), 'again', play, 'cg-btn cg-btn-primary');
      row.append(primary, exit);
    } else {
      if (!last) {
        primary = key(
          t('mg.go-level', { n: played + 2 }),
          'next',
          () => {
            level = played + 1;
            play();
          },
          'cg-btn cg-btn-primary',
        );
        row.append(primary);
      }
      row.append(key(t('mg.again'), 'again', play), exit);
    }
    card.append(row);
    view.append(card);
    // Il testo entra dopo il riquadro, così i lettori di schermo lo annunciano.
    words.append(make('p', 'mg-line-result', result.line));
    const best = progress.best[played];
    if (best !== undefined) words.append(make('p', '', t(minigame.recordKey, { score: best })));
    if (last) words.append(make('p', '', t('mg.all-done')));
    primary.focus();
  }

  /** Il motore aggiorna le proporzioni solo al ridimensionamento: la scena nata dopo le prende da qui. */
  function fit(): void {
    const camera = run?.view?.camera;
    const { clientWidth, clientHeight } = game.canvas;
    if (!camera || clientWidth === 0 || clientHeight === 0) return;
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', fit);

  intro();

  const instance: ExperienceInstance = {
    update(delta: number): void {
      // A partita finita il gioco resta com'è.
      if (run && !view.querySelector('.mg-result')) run.update(delta);
    },
    dispose(): void {
      window.removeEventListener('resize', fit);
      stop();
      tones.dispose();
      root.remove();
    },
  };
  // Il motore la legge a ogni fotogramma: c'è solo mentre un gioco con una scena sta girando.
  Object.defineProperty(instance, 'view', { get: () => run?.view });
  return instance;
}
