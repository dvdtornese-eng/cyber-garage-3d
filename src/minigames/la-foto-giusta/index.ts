// La foto giusta: si cammina nella piazza vera e si dice «da qui» nel punto in cui è stata scattata.

import './view.css';
import type { ShellFactory } from '../shell/types';
import { aligned, eyes, judge, LEVELS, warmth, type Verdict } from './logic';

const create: ShellFactory = ({ level, calm, host, walker, t, hint, sound, tone, finish }) => {
  const shot = LEVELS[level]!;
  /** Col dito le istruzioni non parlano di tasti. */
  const finger = matchMedia('(pointer: coarse)').matches;
  const how = t(finger ? 'mg-photo.touch' : 'mg-photo.how');
  let tries = 0;
  let over = false;
  /** La direzione giusta, già detta (solo «Senza fretta»). */
  let facing = false;

  const box = document.createElement('div');
  box.className = 'fg';
  const print = document.createElement('div');
  print.className = 'fg-print';
  const [x, z] = shot.spot;
  const photo = walker!.photo([x, eyes(shot), z], [...shot.look], 960, 640);
  photo.setAttribute('role', 'img');
  photo.setAttribute('aria-label', t('mg-photo.alt'));
  print.append(photo);
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'cg-btn cg-btn-primary';
  button.textContent = t(finger ? 'mg-photo.here.touch' : 'mg-photo.here');
  box.append(print, button);
  host.append(box);
  hint(how);

  /** La foto ingrandita in mezzo allo schermo, e da dove la si stava guardando. */
  let big: { frame: HTMLElement; x: number; z: number } | null = null;
  const shrink = () => {
    big?.frame.remove();
    big = null;
  };
  const enlarge = () => {
    if (big) return shrink();
    const frame = document.createElement('div');
    frame.className = 'fg-print fg-big';
    const copy = document.createElement('canvas');
    copy.width = photo.width;
    copy.height = photo.height;
    copy.getContext('2d')?.drawImage(photo, 0, 0);
    copy.setAttribute('role', 'img');
    copy.setAttribute('aria-label', t('mg-photo.alt'));
    frame.append(copy);
    frame.addEventListener('click', shrink);
    document.body.append(frame);
    const [x, , z] = walker!.here().position;
    big = { frame, x, z };
  };
  print.title = t('mg-photo.zoom');
  print.addEventListener('click', enlarge);

  const say = (verdict: Exclude<Verdict, { kind: 'found' }>): string => {
    if (verdict.kind === 'turn') return t(`mg-photo.turn.${verdict.side}`);
    if (!('a' in verdict)) return t(`mg-photo.${verdict.kind}`);
    const a = t(`mg-photo.mark.${verdict.a}`);
    if (verdict.kind === 'order')
      return t(`mg-photo.order.${verdict.side}`, { a, b: t(`mg-photo.of.${verdict.b}`) });
    if (verdict.kind === 'apart') return t('mg-photo.apart', { a, b: t(`mg-photo.from.${verdict.b}`) });
    if (verdict.kind === 'together') return t('mg-photo.together', { a, b: t(`mg-photo.to.${verdict.b}`) });
    return t(`mg-photo.${verdict.kind}`, { a });
  };

  function answer(): void {
    if (over) return;
    tries++;
    const pose = walker!.here();
    const verdict = judge(shot, pose);
    if (verdict.kind !== 'found') {
      facing = false;
      // Che la foto è presa dal basso si dice solo dopo averci provato.
      const low = shot.crouched && !pose.crouched && verdict.kind !== 'lower';
      hint(low ? `${say(verdict)} ${t('mg-photo.low')}` : say(verdict));
      return sound('try-again');
    }
    over = true;
    // Sotto arriva l'esito: nel riquadro piccolo il tasto gli lascia il posto.
    button.hidden = true;
    finish({
      won: true,
      score: tries,
      line: tries === 1 ? t('mg-photo.line') : t('mg-photo.line.more', { n: tries }),
    });
  }

  // Il fuoco resta al mondo: Spazio continua a saltare.
  button.addEventListener('pointerdown', (event) => event.preventDefault());
  button.addEventListener('click', answer);
  const onKey = (event: KeyboardEvent) => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    // Con una finestra o la mappa davanti, i tasti non sono del gioco.
    if (document.querySelector('dialog[open], .cg-bigmap:not([hidden])')) return;
    if (event.code === 'KeyE') answer();
    else if (event.code === 'KeyF') enlarge();
  };
  window.addEventListener('keydown', onKey);

  return {
    // Dove andare non si indica: si cerca guardando la foto.
    spot: (gesture) => (gesture === 'watch' ? print : gesture === 'key-e' ? button : null),
    update(): void {
      if (big) {
        // Un passo la richiude.
        const [x, , z] = walker!.here().position;
        if (Math.hypot(x - big.x, z - big.z) > 0.2) shrink();
      }
      if (over) return;
      // Il bordo della foto dice se ci si sta avvicinando.
      print.dataset.warmth = warmth(shot, walker!.here());
      if (!calm) return;
      const now = aligned(shot, walker!.here().heading);
      if (now === facing) return;
      facing = now;
      hint(now ? t('mg-photo.aligned') : how);
      if (!now) return;
      // Un suono pieno: due note insieme.
      tone(392, 0.35);
      tone(587, 0.35);
    },
    dispose(): void {
      window.removeEventListener('keydown', onKey);
      shrink();
      box.remove();
    },
  };
};

export default create;
