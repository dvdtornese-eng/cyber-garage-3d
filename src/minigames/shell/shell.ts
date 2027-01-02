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
import { briefing, createSpot, createTrial, howtoOf, type Spot } from '../../explorer/briefing';
import { touchKey } from '../../explorer/touch';
import { picture } from '../../explorer/pictures';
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

/** Dopo tanti secondi senza toccare niente compare l'aiuto. */
export const STUCK = 20;
/** Quanto si guarda la scena, a partita finita, prima del riquadro dell’esito (millisecondi). */
const SHOWN = 1200;

export function createShell(host: HTMLElement, options: ShellOptions) {
  const { game, models, definition, create, onExit } = options;
  const { id, levels } = definition;
  const t = (textKey: TextKey, values?: Readonly<Record<string, string | number>>) =>
    game.text(touchKey(game, textKey), values);
  const progress = () => game.save.state.minigames[id] ?? newMinigame();
  const reached = () => Math.min(progress().reached, levels - 1);
  let level = Math.max(0, Math.min(options.level ?? reached(), reached()));
  let run: ReturnType<ShellFactory> | null = null;
  const howto = howtoOf(id);
  /** La prova guidata in corso: si gioca al primo livello, calmi, e non conta. */
  let trial: ReturnType<typeof createTrial> | null = null;
  let trialOver = false;
  let spot: ReturnType<typeof createSpot> | null = null;
  let idle = 0;
  /** Partita finita: prima si guarda come è andata sulla scena, poi arriva il riquadro. */
  let over = false;
  let later = 0;

  const tones = createTones(() => {
    const { muted, volumes } = game.save.state.settings;
    return muted ? 0 : volumes.effects;
  });

  const root = make('div', game.reducedMotion ? 'mg mg-still' : 'mg');
  const cabinet = make('div', 'mg-cabinet');
  const bar = make('div', game.reducedMotion ? 'mg-bar mg-still' : 'mg-bar');
  const levelName = make('span');
  const record = make('span');
  const side = make('span', 'mg-side');
  bar.append(levelName, record, side);
  const view = make('div', 'mg-view');
  const status = make('p', 'mg-hint');
  status.setAttribute('role', 'status');
  cabinet.append(view, status);
  root.append(cabinet);
  host.append(root);
  // Livello e «Come si fa» stanno nella barra del titolo: sulla scena coprirebbero ciò che si tocca.
  const head = host.previousElementSibling;
  if (head?.tagName === 'HEADER') head.insertBefore(bar, head.lastElementChild);
  else cabinet.prepend(bar);

  /** Il riquadro libero sulla tela, in pixel: i giochi con una scena inquadrano questo. */
  const area = { left: 0, top: 0, right: 0, bottom: 0 };
  let moved = true;
  const sizes = typeof ResizeObserver === 'function' ? new ResizeObserver(() => (moved = true)) : null;
  sizes?.observe(view);
  sizes?.observe(game.canvas);
  const free = (): typeof area => {
    if (!moved) return area;
    const canvas = game.canvas.getBoundingClientRect();
    const box = view.getBoundingClientRect();
    moved = !box.width || !sizes;
    area.left = box.left - canvas.left;
    area.top = box.top - canvas.top;
    area.right = area.left + box.width;
    area.bottom = area.top + box.height;
    return area;
  };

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
  const projected = new Vector3();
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

  /** Il comando in alto a destra: uno solo alla volta, o nessuno. */
  function sideKey(node?: HTMLButtonElement): void {
    side.replaceChildren(...(node ? [node] : []));
  }

  function stop(): void {
    run?.dispose();
    run = null;
    trial?.dispose();
    trial = null;
    trialOver = false;
    over = false;
    window.clearTimeout(later);
    spot?.dispose();
    spot = null;
    sideKey();
    root.classList.remove('mg-trying');
    bar.classList.remove('mg-trying');
    view.querySelector('.mg-help')?.remove();
    view.querySelector('.mg-stuck')?.remove();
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
    const fresh = progress().plays === 0;
    if (fresh) card.append(make('p', 'mg-found', t('mg.found')));
    card.append(
      howto ? briefing(id, howto, t) : make('p', 'mg-rule', t(definition.ruleKey)),
      ...newsAt(level),
      choices(),
      calmBox(),
    );
    const start = key(t('mg.start'), 'play', play, fresh && howto ? 'cg-btn' : 'cg-btn cg-btn-primary');
    if (howto) {
      const row = make('div', 'mg-row');
      // Chi non ha mai giocato trova la prova per prima.
      row.append(
        key(t('how.try'), 'trial', () => practise(), fresh ? 'cg-btn cg-btn-primary' : 'cg-btn'),
        start,
      );
      card.append(row);
      if (fresh && focus === 'play') focus = 'trial';
    } else card.append(start);
    preview(card);
    card.querySelector<HTMLElement>(`[data-key="${focus}"]`)?.focus({ preventScroll: true });
  }

  /** La riga sulla regola che cambia a questo livello, se cambia. */
  function newsAt(at: number): HTMLElement[] {
    if (!howto?.news?.includes(at + 1)) return [];
    return [make('p', 'bf-new', `${t('how.level-new')}: ${t(`how.${id}.new${at + 1}`)}`)];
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

  /** La superficie nuova su cui gira una partita, o la prova. */
  function stage(): HTMLElement {
    const surface = make('div', 'mg-surface');
    surface.tabIndex = 0;
    surface.setAttribute('role', 'group');
    surface.setAttribute('aria-label', t(definition.ruleKey));
    view.replaceChildren(surface);
    surface.focus();
    if (definition.walk) options.onWalk?.();
    return surface;
  }

  /** Finché il gioco non dice altro, la riga in basso dice che cosa fare adesso. */
  function now(): void {
    status.textContent = howto ? t(`how.${id}.now`) : '';
    if (howto) status.dataset.now = t('how.now');
  }

  /** Prova sulla scena vera: non si perde (si ricomincia) e non si segna niente. */
  function practise(from = 0): void {
    if (!howto) return;
    stop();
    header();
    now();
    const surface = stage();
    const chosen = level;
    level = 0;
    header();
    begin(
      surface,
      {
        hint: (text) => (status.textContent = text),
        finish(result) {
          if (result.won) {
            trialOver = true;
            trial?.complete();
            return;
          }
          // Si ricomincia dal passo a cui si era, fuori dal giro di disegno in corso.
          const at = trial?.step ?? 0;
          const again = run;
          window.setTimeout(() => run === again && practise(at), 900);
        },
      },
      true,
    );
    level = chosen;
    const go = () => {
      level = chosen;
      play();
    };
    sideKey(key(t('how.try-skip'), 'skip', go, 'cg-btn'));
    // Invio comincia; lo Spazio resta al gioco, che si può ancora provare.
    let ready = false;
    surface.addEventListener('keydown', (event) => ready && event.key === 'Enter' && go());
    spot = createSpot(view);
    trial = createTrial(
      surface,
      id,
      howto,
      t,
      {
        done() {
          ready = true;
          sideKey(key(t('how.try-start'), 'go', go, 'cg-btn cg-btn-primary'));
        },
      },
      from,
    );
    // Nella barra, al posto del livello: sulla scena coprirebbe qualcosa da toccare.
    root.classList.add('mg-trying');
    bar.classList.add('mg-trying');
    bar.insertBefore(trial.element, side);
  }

  /** Il riquadro «Come si fa», sopra la partita ferma. */
  function help(): void {
    if (!howto || view.querySelector('.mg-help')) return;
    const surface = view.querySelector<HTMLElement>('.mg-surface');
    const card = make('div', 'mg-help');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', t('how.title'));
    const resume = key(
      t('how.resume'),
      'resume',
      () => {
        card.remove();
        if (surface) surface.inert = false;
        surface?.focus();
        idle = 0;
      },
      'cg-btn cg-btn-primary',
    );
    card.append(briefing(id, howto, t), resume);
    if (surface) surface.inert = true;
    tones.noise(0);
    view.append(card);
    resume.focus();
  }

  /** Fermo da un po': un consiglio, che sparisce al primo gesto. */
  function stuck(): void {
    if (!howto || view.querySelector('.mg-stuck')) return;
    const bubble = make('div', 'mg-stuck');
    bubble.setAttribute('role', 'status');
    const words = make('p', '');
    words.append(make('strong', '', t('how.stuck-title')), make('span', '', t(`how.${id}.stuck`)));
    bubble.append(picture(howto.steps[howto.steps.length - 1]!), words);
    view.append(bubble);
  }

  const awake = () => {
    idle = 0;
    view.querySelector('.mg-stuck')?.remove();
  };
  const signals = ['pointerdown', 'pointermove', 'keydown', 'wheel'] as const;
  for (const type of signals) window.addEventListener(type, awake, { capture: true, passive: true });

  function play(): void {
    stop();
    header();
    now();
    const surface = stage();
    if (howto) sideKey(key(t('how.help'), 'help', help, 'cg-btn mg-helpkey'));
    idle = 0;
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
    gentle = false,
  ): void {
    run = create({
      level,
      calm: gentle || game.save.state.settings.calm,
      reducedMotion: game.reducedMotion,
      seed: Math.floor(Math.random() * 0x7fffffff),
      ...(definition.walk ? { walker } : {}),
      host: surface,
      models,
      t,
      sound: (cue) => game.events.emit('sound', { cue }),
      tone: tones.play,
      feedback: (kind, strength, at) => game.events.emit(`feedback:${kind}`, { strength, ...(at && { at }) }),
      noise: tones.noise,
      musicVolume: () => {
        const { muted, volumes } = game.save.state.settings;
        return muted ? 0 : volumes.music;
      },
      canvas: game.canvas,
      free,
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
    sideKey();
    view.querySelector('.mg-stuck')?.remove();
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
    over = true;
    later = window.setTimeout(() => {
      view.append(card);
      // Il testo entra dopo il riquadro, così i lettori di schermo lo annunciano.
      words.append(make('p', 'mg-line-result', result.line));
      // Il record sta già in alto: qui si dice solo quando è nuovo.
      if (outcome.record && progress().plays > 1) words.append(make('p', '', t('mg.new-record')));
      if (last) words.append(make('p', '', t('mg.all-done')));
      // A piedi il fuoco resta al mondo: le frecce continuano a far camminare.
      if (!definition.walk) primary.focus();
    }, SHOWN);
  }

  /** Un punto della scena del gioco diventa un punto del riquadro. */
  function onScreen(at: Spot | Vector3): Spot {
    if (!(at instanceof Vector3)) return at;
    const camera = run?.view?.camera;
    if (!camera) return null;
    projected.copy(at).project(camera);
    const canvas = game.canvas.getBoundingClientRect();
    const box = view.getBoundingClientRect();
    return [
      canvas.left - box.left + ((projected.x + 1) / 2) * canvas.width,
      canvas.top - box.top + ((1 - projected.y) / 2) * canvas.height,
    ];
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
      // E resta fermo anche mentre si legge come si fa.
      if (view.querySelector('.mg-card, .mg-help')) return;
      if (over) return run?.after?.(delta);
      if (trial) spot?.at(trialOver || !trial.gesture ? null : onScreen(run?.spot?.(trial.gesture) ?? null));
      if (trialOver) return run?.after?.(delta);
      run?.update(delta);
      // La partita può essersi chiusa dentro run.update: allora l’aiuto non serve più.
      if (run && !over && !trial && !definition.walk && (idle += delta) >= STUCK) stuck();
    },
    dispose(): void {
      window.removeEventListener('resize', fit);
      for (const type of signals) window.removeEventListener(type, awake, { capture: true });
      offPosture?.();
      stop();
      tones.dispose();
      sizes?.disconnect();
      bar.remove();
      root.remove();
    },
  };
  // Il motore la legge a ogni fotogramma: c'è solo mentre un gioco con una scena sta girando.
  Object.defineProperty(instance, 'view', { get: () => run?.view });
  return instance;
}
