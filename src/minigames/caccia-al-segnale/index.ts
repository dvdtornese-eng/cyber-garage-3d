// Caccia al segnale: si cammina nella piazza con l'antenna in mano e si va dove le tacche sono di più.

import './view.css';
import { roverSpot } from '../../content/areas/campus';
import type { ShellFactory } from '../shell/types';
import { createAntenna } from './antenna';
import { createHunt, type Point, type Verdict } from './logic';
import { blink, createProp, type PropKind } from './props';
import { SPOTS } from './spots';

/** Che cosa si cerca, livello per livello. */
const THINGS: readonly PropKind[] = ['remote', 'thermometer', 'bottle', 'key', 'beacon', 'toaster'];
/** Il coperchio del robot delle consegne. */
const LID = 0.6;
/** Secondi fra due ticchettii: a segnale muto e a segnale pieno. */
const TICK = { slow: 1.3, fast: 0.22 };
/** Dopo tanti secondi fermi, il consiglio. */
const STILL = 20;

const create: ShellFactory = ({
  level,
  calm,
  seed,
  host,
  walker,
  canvas,
  t,
  hint,
  tone,
  feedback,
  finish,
}) => {
  /** Col dito le istruzioni non parlano di tasti. */
  const finger = matchMedia('(pointer: coarse)').matches;
  const here = () => {
    const [x, , z] = walker!.here().position;
    return [x, z] as const;
  };
  // Al secondo livello si cerca fra i fiori.
  const places = SPOTS.filter((spot) => level !== 1 || spot.flowers);
  const rover: [number, number] = [roverSpot[0], roverSpot[2]];
  const hunt = createHunt({
    level,
    calm,
    seed,
    spots: places.map((spot): Point => [spot.x, spot.z]),
    start: here(),
    rover,
  });
  const total = hunt.rules.notches;
  const antenna = createAntenna(walker!, canvas, total);

  /** Posa un oggetto dove trasmette, sul piano che c'è lì. */
  const put = (kind: PropKind, [x, z]: Point) => {
    const prop = createProp(kind);
    const y = places.find((spot) => spot.x === x && spot.z === z)?.y ?? LID;
    prop.group.position.set(x, y, z);
    // Girato verso il centro della piazza.
    prop.group.rotation.y = Math.atan2(-x, -z);
    antenna.scene?.add(prop.group);
    return prop;
  };
  const thing = put(THINGS[level]!, hunt.target);
  const other = hunt.decoy ? put('walkie', hunt.decoy) : null;

  let over = false;
  let shown = -1;
  let tick = 0;
  let second = 0;
  let since = 1;
  let still = 0;
  /** Il gesto che la prova guidata aspetta, e quanto si è camminato e girato. */
  let teaching = '';
  let walked = 0;
  let turned = 0;
  let last = here();
  let faced = antenna.heading;

  const box = document.createElement('div');
  box.className = 'cs';
  const what = document.createElement('p');
  what.textContent = t(`mg-signal.what.${level + 1}`);
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'cg-btn cg-btn-primary';
  button.textContent = t(finger ? 'mg-signal.here.touch' : 'mg-signal.here');
  box.append(what, button);
  host.append(box);
  hint(t('how.caccia-al-segnale.now'));

  // Il misuratore in piccolo, in basso a sinistra, con il numero e la lucina dei colpi.
  const meter = document.createElement('div');
  meter.className = 'cs-meter';
  meter.setAttribute('role', 'img');
  const bars = Array.from({ length: total }, () => document.createElement('i'));
  const column = document.createElement('span');
  column.append(...bars);
  const count = document.createElement('b');
  const beat = document.createElement('em');
  meter.append(column, count, beat);
  document.body.append(meter);

  const say = (verdict: Exclude<Verdict, { kind: 'found' }>): string => {
    if (verdict.kind !== 'far') return t(`mg-signal.${verdict.kind}`);
    const near = verdict.notches >= verdict.total / 2;
    return t(near ? 'mg-signal.near' : 'mg-signal.far', { n: verdict.notches, total: verdict.total });
  };

  function answer(): void {
    if (over) return;
    const verdict = hunt.claim(here(), antenna.heading);
    if (verdict.kind === 'found') {
      const { x, y, z } = thing.group.position;
      thing.lamp(true);
      feedback('success', 1, [x, y + 0.3, z]);
      return end(true, t('mg-signal.line'));
    }
    feedback('error', 0.5);
    if (hunt.lost) return end(false, say(verdict));
    hint(say(verdict));
  }

  function end(won: boolean, line: string): void {
    over = true;
    // Sotto arriva l'esito: nel riquadro piccolo il tasto gli lascia il posto.
    button.hidden = true;
    finish({ won, score: Math.max(1, Math.round(hunt.seconds)), line });
  }

  function show(): void {
    if (hunt.notches === shown) return;
    shown = hunt.notches;
    antenna.light(shown);
    bars.forEach((bar, i) => bar.classList.toggle('cs-on', i < shown));
    count.textContent = `${shown}/${total}`;
    meter.setAttribute('aria-label', t('mg-signal.meter', { n: shown, total }));
  }

  /** Chi sta fermo riceve il consiglio; in prova, girarsi trascinando e camminare col dito contano. */
  function watch(delta: number): void {
    const [x, z] = here();
    const step = Math.hypot(x - last[0], z - last[1]);
    const turn = Math.abs(Math.atan2(Math.sin(antenna.heading - faced), Math.cos(antenna.heading - faced)));
    last = [x, z];
    faced = antenna.heading;
    walked += step;
    turned += turn;
    if (step > 0.005 || turn > 0.005) still = 0;
    else if (still < STILL && (still += delta) >= STILL) hint(t('how.caccia-al-segnale.stuck'));
    if (teaching !== 'walk' || (walked < 2.5 && turned < 3)) return;
    walked = turned = 0;
    // La prova ascolta i tasti per camminare: senza `code`, il giocatore non si muove.
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'w' }));
  }

  // Il fuoco resta al mondo: Spazio continua a saltare.
  button.addEventListener('pointerdown', (event) => event.preventDefault());
  button.addEventListener('click', answer);
  const onKey = (event: KeyboardEvent) => {
    if (over || event.code !== 'KeyE' || event.ctrlKey || event.metaKey || event.altKey) return;
    // Con una finestra o la mappa davanti, i tasti non sono del gioco.
    if (document.querySelector('dialog[open], .cg-bigmap:not([hidden])')) return;
    // Qui E vuol dire «È qui»: ciò che si ha davanti (robot, fontana, persone) non si apre.
    event.stopPropagation();
    if (!event.repeat) answer();
  };
  window.addEventListener('keydown', onKey, true);
  show();
  feedback('touch', 0.3);

  return {
    spot: (gesture) => {
      teaching = gesture;
      return gesture === 'key-e' ? button : null;
    },
    update(delta: number): void {
      if (over) return;
      if (hunt.rules.moves) {
        rover[0] = roverSpot[0];
        rover[1] = roverSpot[2];
        thing.group.position.set(rover[0], LID, rover[1]);
      }
      hunt.step(delta, here(), antenna.heading);
      show();
      watch(delta);
      // Il ticchettio si fa più fitto; chi è quello giusto fa due colpi e una pausa.
      since += delta;
      if (second > 0 && (second -= delta) <= 0) tone(1250, 0.03);
      if ((tick -= delta) <= 0) {
        tick = TICK.slow + (TICK.fast - TICK.slow) * (hunt.notches / total);
        since = 0;
        if (hunt.notches > 0) {
          tone(1250, 0.03);
          if (hunt.beats === 2) second = 0.09;
        }
      }
      // Le lucine lampeggiano a tempo: due lampi quella giusta, uno l'altra.
      thing.lamp(blink(since, 2));
      other?.lamp(blink(since, 1));
      beat.classList.toggle('cs-beat', hunt.notches > 0 && blink(since, hunt.beats));
    },
    dispose(): void {
      window.removeEventListener('keydown', onKey, true);
      antenna.dispose();
      thing.dispose();
      other?.dispose();
      meter.remove();
      box.remove();
    },
  };
};

export default create;
