// Comandi a tocco, per giocare dal telefono: levetta a sinistra, pulsanti a destra.
// Compaiono solo dove si tocca; tastiera e mouse restano come sono.

import type { GameContext } from '../contracts';
import { stickPush, type Push } from './logic/stick';
import './touch.css';

export interface Touch {
  /** La spinta della levetta, zero se nessuno la tocca. */
  readonly push: Readonly<Push>;
  readonly run: boolean;
  /** `visible`: si sta camminando. `crouched`: lo stato del corpo, per il suo pulsante. */
  update(visible: boolean, crouched: boolean): void;
  /** Il dito si considera alzato. */
  release(): void;
}

/** `act`: salto o accovacciata, come i tasti Spazio e C. */
export function createTouch(game: GameContext, act: (code: 'Space' | 'KeyC') => void): Touch {
  const push: Push = { forward: 0, side: 0 };
  let run = false;
  let finger: number | null = null;
  let shown = false;
  let low = false;
  let usable = false;
  /** Nati al primo bisogno: su un computer non esistono. */
  let parts: {
    layer: HTMLElement;
    knob: HTMLElement;
    use: HTMLElement;
    crouch: HTMLElement;
  } | null = null;

  const release = () => {
    if (finger === null) return;
    finger = null;
    push.forward = push.side = 0;
    if (parts) parts.knob.style.translate = '';
  };

  const build = () => {
    const t = game.text.bind(game);
    const layer = document.createElement('div');
    layer.className = 'cg-touch';

    const stick = document.createElement('div');
    stick.className = 'cg-stick';
    stick.setAttribute('role', 'application');
    stick.setAttribute('aria-label', t('touch.stick'));
    const knob = document.createElement('span');
    stick.append(knob);

    const move = (event: PointerEvent) => {
      if (event.pointerId !== finger) return;
      const box = stick.getBoundingClientRect();
      const radius = box.width / 2;
      const dx = event.clientX - box.left - radius;
      const dy = event.clientY - box.top - radius;
      stickPush(push, dx, dy, radius);
      // Provata la levetta, l'aiuto che la spiega ha finito.
      if (push.forward || push.side) document.documentElement.dataset.walked = '';
      const kept = Math.min(1, radius / (Math.hypot(dx, dy) || 1));
      knob.style.translate = `${dx * kept}px ${dy * kept}px`;
    };
    stick.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      finger = event.pointerId;
      stick.setPointerCapture(event.pointerId);
      move(event);
    });
    stick.addEventListener('pointermove', move);
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
      stick.addEventListener(type, (event) => event.pointerId === finger && release());

    const pad = document.createElement('div');
    pad.className = 'cg-pad';
    const button = (name: string, on: 'pointerdown' | 'pointerup', press: () => void) => {
      const node = document.createElement('button');
      node.type = 'button';
      node.className = `cg-touch-button cg-touch-${name}`;
      node.textContent = t(`touch.${name}`);
      // È il doppione di un tasto: da tastiera non serve arrivarci.
      node.tabIndex = -1;
      // Il clic sintetico finirebbe su ciò che si è appena aperto.
      node.addEventListener('touchend', (event) => event.preventDefault());
      // Non `click`: con un dito già sulla levetta il browser non lo manda.
      node.addEventListener(on, press);
      pad.append(node);
      return node;
    };
    // «Usa» è il tasto E: chi ascolta decide che cosa si ha davanti.
    const use = button('use', 'pointerup', () =>
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', key: 'e', cancelable: true })),
    );
    use.hidden = !usable;
    const runButton = button('run', 'pointerup', () => {
      run = !run;
      runButton.setAttribute('aria-pressed', String(run));
    });
    runButton.setAttribute('aria-pressed', 'false');
    button('jump', 'pointerdown', () => act('Space'));
    const crouch = button('crouch', 'pointerup', () => act('KeyC'));
    crouch.setAttribute('aria-pressed', String(low));

    layer.append(stick, pad);
    layer.hidden = !shown;
    game.overlay.append(layer);
    parts = { layer, knob, use, crouch };
  };

  game.events.on('interaction:focus', ({ interactableId, npcId }) => {
    usable = !!(interactableId || npcId);
    if (parts) parts.use.hidden = !usable;
  });

  const enable = () => {
    if (parts) return;
    // Il segno comune: testi, pannelli e giochi si adattano guardando questo.
    document.documentElement.dataset.input = 'touch';
    game.canvas.style.touchAction = 'none';
    build();
  };
  if (globalThis.matchMedia?.('(pointer: coarse)').matches) enable();
  // Un computer con lo schermo a tocco: al primo dito.
  addEventListener('pointerdown', (event) => event.pointerType === 'touch' && enable(), true);

  return {
    push,
    get run() {
      return run;
    },
    update(visible, crouched) {
      if (visible !== shown) {
        shown = visible;
        if (parts) parts.layer.hidden = !visible;
        if (!visible) release();
      }
      if (crouched !== low) {
        low = crouched;
        parts?.crouch.setAttribute('aria-pressed', String(crouched));
      }
    },
    release,
  };
}
