// Il guscio comune dei minigiochi: regola, livelli, «Senza fretta», risultato, record, uscita.
// Il gioco vive nel riquadro (o nella sua scena); tutto ciò che sta intorno è uguale per tutti.

import './shell.css';
import { Vector3 } from 'three';
import {
  meetsAll,
  newMinigame,
  recordPlay,
  type ExperienceInstance,
  type GameContext,
  type MinigameDefinition,
  type MinigameResult,
  type ModelScope,
  type TextKey,
  type Walker,
} from '../../contracts';
import { key, make } from './dom';
import { createTones } from './tone';
import type { ShellContext, ShellFactory } from './types';

export interface ShellOptions {
  game: GameContext;
  models: ModelScope;
  definition: MinigameDefinition;
  create: ShellFactory;
  /** Il livello chiesto (da 0); assente: il primo non ancora vinto. */
  level?: number | undefined;
  onExit(): void;
  /** La finestra si fa da parte, per i giochi «a piedi». */
  onWalk?(): void;
}

export function createShell(host: HTMLElement, options: ShellOptions) {
  const { game, models, definition, create, onExit } = options;
  const { id, levels } = definition;
  const t = (textKey: TextKey, values?: Readonly<Record<string, string | number>>) =>
    game.text(textKey, values);
  const progress = () => game.save.state.minigames[id] ?? newMinigame();
  const reached = () => Math.min(progress().reached, levels - 1);
  let level = Math.max(0, Math.min(options.level ?? reached(), reached()));
  let run: ReturnType<ShellFactory> | null = null;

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

  /** Il record del livello in parole; vuoto se non c'è (0 = nessun record). */
  const recordText = (at: number) => {
    const best = progress().best[at];
    return best ? t(definition.recordKey, { n: best }) : '';
  };

  function header(): void {
    levelName.textContent = t('mg.level', { n: level + 1, total: levels });
    record.textContent = recordText(level);
  }

  let crouched = false;
  const offPosture = definition.walk
    ? game.events.on('player:posture', ({ posture }) => (crouched = posture === 'crouch'))
    : undefined;
  const heading = new Vector3();
  const walker: Walker = {
    here() {
      game.camera.getWorldDirection(heading);
      return {
        position: game.locate({ kind: 'player' }) ?? [0, 0, 0],
        heading: Math.atan2(heading.x, heading.z),
        crouched,
      };
    },
    photo: (from, to, width, height) => game.snapshot(from, to, width, height),
  };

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
    for (let i = 0; i < levels; i++) {
      const node = key(
        String(i + 1),
        `level-${i + 1}`,
        () => {
          level = i;
          intro(`level-${i + 1}`);
        },
        'cg-btn mg-chip',
      );
      node.disabled = i > progress().reached;
      node.setAttribute('aria-pressed', String(i === level));
      node.setAttribute('aria-label', t('mg.level', { n: i + 1, total: levels }));
      list.append(node);
    }
    return list;
  }

  function calmBox(): HTMLElement {
    const label = make('label', 'mg-calm');
    const box = make('input');
    box.type = 'checkbox';
    box.checked = game.save.state.settings.calm;
    box.dataset.key = 'calm';
    // Resta scelta, per tutti i giochi.
    box.addEventListener('change', () =>
      game.save.update((draft) => {
        draft.settings.calm = box.checked;
      }),
    );
    label.append(box, make('span', '', t('mg.calm')));
    return label;
  }

  function intro(focus = 'play'): void {
    stop();
    header();
    status.textContent = '';
    const card = make('div', 'mg-card');
    if (!meetsAll(definition.requires, game.save.state, game.content)) return closed(card);
    if (progress().plays === 0) card.append(make('p', 'mg-found', t('mg.found')));
    card.append(
      make('p', 'mg-rule', t(definition.ruleKey)),
      choices(),
      calmBox(),
      key(t('mg.start'), 'play', play, 'cg-btn cg-btn-primary'),
    );
    preview(card);
    card.querySelector<HTMLElement>(`[data-key="${focus}"]`)?.focus();
  }

  /** Manca ancora qualcosa: si dice che cosa, con l'indizio quando è un oggetto da trovare. */
  function closed(card: HTMLElement): void {
    card.append(make('p', 'mg-rule', t('mg.closed')));
    for (const condition of definition.requires ?? []) {
      if (condition.kind !== 'discovered') continue;
      const discovery = game.content.discoveries.get(condition.discoveryId);
      if (discovery) card.append(make('p', 'mg-clue', t(discovery.clueKey)));
    }
    const exit = key(t('mg.exit'), 'exit', onExit, 'cg-btn cg-btn-primary');
    card.append(exit);
    view.replaceChildren(card);
    exit.focus();
  }

  function play(): void {
    stop();
    header();
    status.textContent = '';
    const surface = make('div', 'mg-surface');
    surface.tabIndex = 0;
    surface.setAttribute('role', 'group');
    surface.setAttribute('aria-label', t(definition.ruleKey));
    view.replaceChildren(surface);
    surface.focus();
    if (definition.walk) options.onWalk?.();
    let over = false;
    const playing = level;
    begin(surface, {
      hint: (text) => (status.textContent = text),
      finish(result) {
        if (over) return;
        over = true;
        finished(playing, result, surface);
      },
    });
  }

  function begin(
    surface: HTMLElement,
    wire: Pick<ShellContext, 'hint' | 'finish'> & { sound?: ShellContext['sound'] },
  ): void {
    run = create({
      level,
      calm: game.save.state.settings.calm,
      reducedMotion: game.reducedMotion,
      seed: Math.floor(Math.random() * 0x7fffffff),
      ...(definition.walk ? { walker } : {}),
      host: surface,
      models,
      t,
      sound: (cue) => game.events.emit('sound', { cue }),
      tone: tones.play,
      noise: tones.noise,
      canvas: game.canvas,
      quality: game.quality,
      environment: (name) => game.environment(name),
      ...wire,
    });
    if (run.view) {
      root.classList.add('mg-3d');
      fit();
    }
  }

  /** Dietro la regola si vede già la scena, ferma: si capisce a che cosa si gioca. */
  function preview(card: HTMLElement): void {
    // Un gioco a piedi non ha scena sua: dietro c'è il mondo.
    if (definition.walk) return view.replaceChildren(card);
    const scene = make('div', 'mg-surface mg-preview');
    scene.inert = true;
    view.replaceChildren(scene, card);
    begin(scene, { hint() {}, finish() {}, sound() {} });
    tones.noise(0);
    if (run?.view) return;
    stop();
    scene.remove();
  }

  /** Il gioco resta in vista, fermo, sotto l'esito. */
  function finished(played: number, result: MinigameResult, surface: HTMLElement): void {
    surface.inert = true;
    tones.noise(0);
    const outcome = recordPlay(progress(), definition, played, result);
    game.save.update((draft) => {
      draft.minigames[id] = outcome.progress;
    });
    const { won, score } = result;
    game.events.emit('minigame:finished', {
      minigameId: id,
      level: played,
      won,
      score,
      record: outcome.record,
    });
    header();
    status.textContent = '';
    game.events.emit('sound', { cue: result.won ? 'success' : 'try-again' });

    const last = result.won && played === levels - 1;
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
    // Il record sta già in alto: qui si dice solo quando è nuovo.
    if (outcome.record && progress().plays > 1) words.append(make('p', '', t('mg.new-record')));
    if (last) words.append(make('p', '', t('mg.all-done')));
    // A piedi il fuoco resta al mondo: le frecce continuano a far camminare.
    if (!definition.walk) primary.focus();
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
      // Dietro la regola il gioco sta fermo.
      if (view.querySelector('.mg-card')) return;
      if (view.querySelector('.mg-result')) run?.after?.(delta);
      else run?.update(delta);
    },
    dispose(): void {
      window.removeEventListener('resize', fit);
      offPosture?.();
      stop();
      tones.dispose();
      root.remove();
    },
  };
  // Il motore la legge a ogni fotogramma: c'è solo mentre un gioco con una scena sta girando.
  Object.defineProperty(instance, 'view', { get: () => run?.view });
  return instance;
}
