// Il motore unico dei minigiochi: regola, livelli, «Senza fretta», risultato, «Ancora» ed «Esci».
// Il gioco vive nella superficie; tutto ciò che sta intorno è uguale per tutti.

import './minigames.css';
import type { GameContext, SoundCue, TextKey } from '../contracts';
import { key, make } from './dom';
import { afterPlay, nextLevel, type MinigameProgress } from './progress';
import { createTones } from './tone';
import type { MinigameDefinition, MinigameEngine, MinigameResult, MinigameRun } from './types';

export interface MinigameOptions {
  game: GameContext;
  definition: MinigameDefinition;
  engine: MinigameEngine;
  progress: MinigameProgress;
  onProgress(progress: MinigameProgress): void;
  onExit(): void;
}

export function mountMinigame(host: HTMLElement, options: MinigameOptions) {
  const { game, definition, engine, onProgress, onExit } = options;
  const t = (textKey: TextKey, values?: Readonly<Record<string, string | number>>) =>
    game.text(textKey, values);
  const levels = definition.levels.length;
  let progress = options.progress;
  let index = nextLevel(progress, levels);
  let relaxed = false;
  let run: MinigameRun | null = null;

  const tones = createTones(() => {
    const { muted, volumes } = game.save.state.settings;
    return muted ? 0 : volumes.effects;
  });

  const root = make('div', game.reducedMotion ? 'mg mg-still' : 'mg');
  const cabinet = make('div', 'mg-cabinet cg-frame');
  const bar = make('div', 'mg-bar');
  const levelName = make('span', 'mg-level');
  const record = make('span', 'mg-record');
  bar.append(levelName, record);
  const view = make('div', 'mg-view');
  const status = make('p', 'mg-status');
  status.setAttribute('role', 'status');
  cabinet.append(bar, view);
  root.append(cabinet, status);
  host.append(root);

  function header(): void {
    levelName.textContent = t('mg.level', { n: index + 1, total: levels });
    record.textContent = progress.best === null ? '' : t('mg.record', { score: progress.best });
  }

  function stop(): void {
    run?.dispose();
    run = null;
  }

  function choices(): HTMLElement {
    const list = make('div', 'mg-levels');
    list.setAttribute('role', 'group');
    list.setAttribute('aria-label', t('mg.levels'));
    for (let i = 0; i < levels; i++) {
      const node = key(
        String(i + 1),
        `level-${i + 1}`,
        () => {
          index = i;
          intro(`level-${i + 1}`);
        },
        'cg-btn mg-chip',
      );
      node.disabled = i > progress.level;
      node.setAttribute('aria-pressed', String(i === index));
      node.setAttribute('aria-label', t('mg.level', { n: i + 1, total: levels }));
      list.append(node);
    }
    return list;
  }

  function intro(focus = 'play'): void {
    stop();
    header();
    const card = make('div', 'mg-card mg-screen');
    card.append(make('p', 'mg-rule', t(definition.ruleKey)), choices());
    const row = make('div', 'mg-row');
    const go = key(t('mg.start'), 'play', play, 'cg-btn cg-btn-primary');
    row.append(go);
    if (engine.timed) {
      const slow = key(t('mg.relaxed'), 'relaxed', () => {
        relaxed = !relaxed;
        slow.setAttribute('aria-pressed', String(relaxed));
      });
      slow.setAttribute('aria-pressed', String(relaxed));
      row.append(slow);
    }
    card.append(row);
    view.replaceChildren(card);
    card.querySelector<HTMLElement>(`[data-key="${focus}"]`)?.focus();
  }

  function play(): void {
    stop();
    header();
    const surface = make('div', 'mg-surface');
    surface.tabIndex = 0;
    surface.setAttribute('role', 'group');
    surface.setAttribute('aria-label', t(definition.ruleKey));
    view.replaceChildren(surface);
    surface.focus();
    status.textContent = '';
    let over = false;
    run = engine.start(
      {
        surface,
        text: t,
        sound: (cue: SoundCue) => game.events.emit('sound', { cue }),
        tone: tones.play,
        say: (message) => (status.textContent = message),
        reducedMotion: game.reducedMotion,
        finish(result) {
          if (over) return;
          over = true;
          finished(result, surface);
        },
      },
      definition.levels[index]!,
      { index, relaxed },
    );
  }

  /** Il gioco resta in vista, fermo, sotto l'esito. */
  function finished(result: MinigameResult, surface: HTMLElement): void {
    // Si finisce dentro un gesto o un aggiornamento del gioco: lo si chiude appena è tornato.
    const done = run;
    queueMicrotask(() => {
      if (run === done) run = null;
      done?.dispose();
    });
    surface.inert = true;
    progress = afterPlay(progress, index, result, engine.best);
    onProgress(progress);
    header();
    game.events.emit('sound', { cue: result.won ? 'success' : 'try-again' });

    const played = index;
    if (result.won) index = Math.min(index + 1, levels - 1);
    const card = make('div', 'mg-result mg-screen');
    card.setAttribute('role', 'group');
    const last = result.won && played === levels - 1;
    const headline = make('p', 'mg-headline', t(last ? 'mg.all-done' : result.won ? 'mg.won' : 'mg.lost'));
    card.append(headline);
    if (result.messageKey) card.append(make('p', '', t(result.messageKey)));
    else if (result.won && !last) card.append(make('p', '', t('mg.next', { n: index + 1 })));
    const again = key(t('mg.again'), 'again', play, 'cg-btn cg-btn-primary');
    const row = make('div', 'mg-row');
    row.append(again, key(t('mg.exit'), 'exit', onExit));
    card.append(row);
    view.append(card);
    status.textContent = headline.textContent;
    again.focus();
  }

  // Sull'esito e sulla regola, E vale come Invio sul tasto scelto.
  function onKey(event: KeyboardEvent): void {
    const target = document.activeElement;
    if (event.key.toLowerCase() !== 'e' || event.repeat || !(target instanceof HTMLButtonElement)) return;
    if (!root.contains(target)) return;
    event.preventDefault();
    target.click();
  }
  root.addEventListener('keydown', onKey);

  intro();

  return {
    update: (delta: number) => run?.update?.(delta),
    dispose(): void {
      stop();
      tones.dispose();
      root.remove();
    },
  };
}
