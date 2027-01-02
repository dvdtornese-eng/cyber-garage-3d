// L'ascensore fra i due piani: le porte si chiudono davanti a chi gioca, suona la corsa e si riaprono all'arrivo.
// L'attesa del caricamento sta qui dentro. Il suono è disegnato al momento: non pesa niente.

import type { Settings } from '../../contracts';
import { FLOORS } from './floors';
import './lift.css';

/** Durata dello scorrimento delle porte: la stessa di lift.css. */
const SLIDE = 450;
/** La corsa dura almeno tanto, anche se il piano è già pronto: altrimenti è uno sfarfallio. */
const RIDE = 1400;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export interface Lift {
  /** Torna a porte chiuse e corsa partita. */
  ride(): Promise<void>;
  /** Aspetta la fine della corsa, apre e toglie le porte. */
  arrive(): Promise<void>;
}

/** Il numero sulla targa: 0 il Garage, −1 il piano di sotto. */
export const floorNumber = (areaId: string): string =>
  (FLOORS as readonly string[]).indexOf(areaId) > 0 ? '−1' : '0';

/** true se fra le due aree si va in ascensore. */
export const isRide = (from: string, to: string): boolean =>
  from !== to && [from, to].every((id) => (FLOORS as readonly string[]).includes(id));

/** Un ronzio che scende (o sale) e il campanello all'arrivo, con il volume degli effetti. */
function motor(settings: Pick<Settings, 'muted' | 'volumes'>, down: boolean, seconds: number) {
  const volume = settings.muted ? 0 : settings.volumes.effects;
  if (!volume || typeof AudioContext === 'undefined') return;
  const context = new AudioContext();
  const now = context.currentTime;
  const tone = (type: OscillatorType, from: number, to: number, at: number, long: number, peak: number) => {
    const source = context.createOscillator();
    const gain = context.createGain();
    source.type = type;
    source.frequency.setValueAtTime(from, now + at);
    source.frequency.exponentialRampToValueAtTime(to, now + at + long);
    gain.gain.setValueAtTime(0, now + at);
    gain.gain.linearRampToValueAtTime(peak * volume, now + at + 0.08);
    gain.gain.linearRampToValueAtTime(0, now + at + long);
    source.connect(gain).connect(context.destination);
    source.start(now + at);
    source.stop(now + at + long);
  };
  const [high, low] = [150, 60];
  tone('triangle', down ? high : low, down ? low : high, 0, seconds, 0.22);
  tone('sine', 880, 880, seconds - 0.05, 0.5, 0.12);
  setTimeout(() => void context.close(), (seconds + 0.8) * 1000);
}

export function createLift(
  overlay: HTMLElement,
  { to, name, still, settings }: { to: string; name: string; still: boolean; settings: Settings },
): Lift {
  const down = to === FLOORS[1];
  const element = document.createElement('div');
  element.className = still ? 'lift lift-still' : 'lift';
  element.setAttribute('role', 'status');
  const doors = ['lift-door lift-left', 'lift-door lift-right'].map((className) => {
    const door = document.createElement('div');
    door.className = className;
    return door;
  });
  const sign = document.createElement('p');
  sign.className = 'lift-sign';
  const arrow = document.createElement('span');
  arrow.setAttribute('aria-hidden', 'true');
  arrow.textContent = down ? '▼' : '▲';
  // Parte dal piano che si lascia e cambia a metà corsa.
  const floor = document.createElement('strong');
  floor.className = 'lift-floor';
  floor.textContent = floorNumber(down ? FLOORS[0] : FLOORS[1]);
  sign.append(arrow, floor, name);
  element.append(...doors, sign);
  let arrival = Promise.resolve<unknown>(undefined);

  return {
    async ride() {
      overlay.append(element);
      // Le porte devono esserci, aperte, prima di chiedere loro di chiudersi.
      void element.offsetWidth;
      element.classList.add('lift-closed');
      motor(settings, down, RIDE / 1000);
      arrival = wait(RIDE);
      setTimeout(() => (floor.textContent = floorNumber(to)), RIDE / 2);
      await wait(still ? 0 : SLIDE);
    },
    async arrive() {
      await arrival;
      element.classList.remove('lift-closed');
      await wait(still ? 0 : SLIDE);
      element.remove();
    },
  };
}
