// «Leggi le regole: fai entrare solo chi può.» Una scatola per volta, sinistra fuori e destra dentro.

import { Vector3 } from 'three';
import { key, make } from '../shell/dom';
import type { ShellFactory } from '../shell/types';
import {
  createGame,
  current,
  decide,
  ERRORS_ALLOWED,
  isOver,
  judge,
  openPorts,
  worst,
  type Packet,
} from './logic';
import { createKnockScene } from './scene';
import '../anelli-in-volo/sides.css';
import './view.css';

/** Secondi: arrivo, uscita (nel cesto ci vuole di più), errore, metà partita, ultima scatola. */
const ARRIVE = 0.45;
const LEAVE = 0.4;
const DROP = 0.6;
const EXPLAIN = 1.6;
const NOTICE = 3;
const REST = 1.2;

type Phase = 'arrive' | 'wait' | 'explain' | 'leave' | 'notice' | 'done';

const create: ShellFactory = (context) => {
  const { level, seed, calm, host, t, sound, hint, finish, tone } = context;
  const game = createGame(level, seed);
  const { rules, fields, seconds, later, forgiving } = game.level;
  const timed = !calm && seconds > 0;
  const view = createKnockScene(context);

  const card = make('div', 'kn-rules');
  const list = make('ol');
  card.append(make('p', 'kn-head', t('mg-knock.card')), list);
  // La regola nuova arriva con un esempio già risolto.
  const example = level === 1 ? 'port' : level === 2 ? 'invite' : null;
  if (example) card.append(make('p', 'kn-example', t(`mg-knock.example.${example}`)));
  if (rules.length > 1) card.append(make('p', 'kn-first', t('mg-knock.first')));
  const tag = make('div', 'kn-tag');
  const count = make('p', 'kn-count');
  const values = make('dl');
  const timer = make('div', 'kn-timer');
  const bar = make('span');
  timer.append(bar);
  timer.hidden = !timed;
  tag.append(count, values, timer);
  // Chi non vede la stanza sente da qui ogni pacchetto e ogni errore.
  tag.setAttribute('aria-live', 'polite');
  const errors = make('p', 'kn-errors');
  errors.hidden = !!forgiving;
  const out = key(t('mg-knock.out'), 'out', () => answer(false), 'cg-btn kn-key');
  const into = key(t('mg-knock.in'), 'in', () => answer(true), 'cg-btn kn-key');
  const keys = make('div', 'kn-keys');
  keys.append(out, errors, into);
  host.append(card, tag, keys);
  host.classList.add('mg-sides');

  let phase: Phase = 'arrive';
  let time = 0;
  let enters = false;
  /** La risposta giusta per la scatola alla porta, e il suo punto per la prova guidata. */
  let expected = false;
  const point = new Vector3();

  const ports = () => {
    const [a, b] = openPorts(game);
    return t('mg-knock.or', { a: a!, b: b! });
  };

  function drawRules(): void {
    list.replaceChildren(...rules.map((id) => make('li', '', t(`mg-knock.r.${id}`, { ports: ports() }))));
    list.append(make('li', 'kn-rest', t('mg-knock.r.none')));
  }

  const fieldsOf = (packet: Packet) =>
    fields.map((field): [string, string] => {
      if (field === 'badge') return [t('mg-knock.f.badge'), packet.badge ?? t('mg-knock.f.nobadge')];
      if (field === 'port') return [t('mg-knock.f.port'), String(packet.port)];
      if (field === 'invite')
        return [t('mg-knock.f.invite'), t(packet.invited ? 'mg-knock.f.yes' : 'mg-knock.f.no')];
      const tags = [
        packet.tech ? t('mg-knock.f.tech') : '',
        packet.listed ? t('mg-knock.f.listed') : '',
      ].filter(Boolean);
      return [t('mg-knock.f.tags'), tags.join(', ') || t('mg-knock.f.plain')];
    });

  /** Il prossimo pacchetto parte: cartellino, etichetta e voce dicono le stesse cose. */
  function bring(): void {
    const packet = current(game)!;
    expected = judge(rules, packet, openPorts(game)).enters;
    const pairs = fieldsOf(packet);
    const head = t('mg-knock.packet', { n: game.index + 1, total: game.queue.length });
    count.textContent = head;
    values.replaceChildren(
      ...pairs.flatMap(([name, value]) => [make('dt', '', name), make('dd', '', value)]),
    );
    view.print(packet.badge ?? '—', String(fields.includes('port') ? packet.port : ''));
    view.door('wait');
    view.arrive(0);
    for (const item of list.children) item.classList.remove('kn-decided');
    hint(level === 0 ? t('how.chi-ha-bussato.now') : '');
    bar.style.transform = 'scaleX(1)';
    phase = 'arrive';
    time = 0;
  }

  /** A metà partita del quarto livello le porte cambiano, e lo si dice prima. */
  function next(): void {
    if (later && game.index === game.level.packets / 2) {
      drawRules();
      card.classList.add('kn-changed');
      values.replaceChildren();
      count.textContent = t('mg-knock.change', { ports: ports() });
      sound('try-again');
      phase = 'notice';
      time = 0;
      return;
    }
    bring();
  }

  function answer(wanted: boolean | null): void {
    // Si risponde anche mentre il pacchetto sta ancora arrivando.
    if (phase !== 'wait' && phase !== 'arrive') return;
    view.arrive(1);
    const packet = current(game)!;
    for (const item of list.children) item.classList.remove('kn-decided');
    const result = decide(game, wanted);
    const { right, why, rule } = result;
    // La scatola va dove doveva andare, anche se si è sbagliato.
    enters = result.enters;
    errors.textContent = t('mg-knock.errors', { n: game.errors, max: ERRORS_ALLOWED });
    view.door(right ? 'right' : 'wrong');
    time = 0;
    if (right) {
      tone(enters ? 720 : 420, 0.08);
      phase = 'leave';
      return;
    }
    sound('try-again');
    (list.children[rule < 0 ? rules.length : rule] as HTMLElement).classList.add('kn-decided');
    const words = t(`mg-knock.why.${why}`, { n: rule + 1, port: packet.port, badge: packet.badge ?? '' });
    count.textContent = wanted === null ? `${t('mg-knock.late')} ${words}` : words;
    // La stessa scatola aspetta: si può rispondere di nuovo subito.
    phase = game.again ? 'wait' : 'explain';
  }

  function finished(): void {
    const won = game.errors <= ERRORS_ALLOWED;
    const n = game.queue.length;
    const line = !won
      ? t(`mg-knock.lose.${worst(game)}`)
      : forgiving && game.mistakes.length > 0
        ? t('mg-knock.line.learned', { n })
        : game.errors === 0
          ? t('mg-knock.line', { n })
          : t(game.errors === 1 ? 'mg-knock.line.one' : 'mg-knock.line.two', { n });
    finish({ won, score: game.best, line });
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.repeat || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
    event.preventDefault();
    answer(event.key === 'ArrowRight');
  };
  host.addEventListener('keydown', onKeyDown);

  errors.textContent = t('mg-knock.errors', { n: 0, max: ERRORS_ALLOWED });
  drawRules();
  bring();

  return {
    view: { scene: view.scene, camera: view.camera },
    // Nella prova: prima si guarda la scatola, poi si tocca il tasto giusto.
    spot(gesture) {
      if (phase !== 'wait' && phase !== 'arrive') return null;
      if (gesture === 'watch') return view.boxAt(point);
      if (gesture !== 'click') return null;
      return expected ? into : out;
    },
    update(delta) {
      time += Math.min(delta, 0.1);
      if (phase === 'arrive') {
        view.arrive(Math.min(1, time / ARRIVE));
        if (time >= ARRIVE) {
          phase = 'wait';
          time = 0;
        }
      } else if (phase === 'wait') {
        if (!timed) return;
        bar.style.transform = `scaleX(${Math.max(0, 1 - time / seconds)})`;
        if (time >= seconds) answer(null);
      } else if (phase === 'explain') {
        if (time >= EXPLAIN) {
          phase = 'leave';
          time = 0;
        }
      } else if (phase === 'leave') {
        const long = enters ? LEAVE : DROP;
        view.leave(enters, Math.min(1, time / long));
        if (time < long) return;
        if (isOver(game)) {
          phase = 'done';
          time = 0;
          out.disabled = into.disabled = true;
        } else next();
      } else if (phase === 'done') {
        if (time < REST) return;
        time = -Infinity;
        finished();
      } else if (time >= NOTICE) {
        card.classList.remove('kn-changed');
        bring();
      }
    },
    dispose() {
      host.removeEventListener('keydown', onKeyDown);
      view.dispose();
    },
  };
};

export default create;
