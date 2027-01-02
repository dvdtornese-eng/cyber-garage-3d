import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import * as drone from '../../src/minigames/anelli-in-volo/logic';
import * as rings from '../../src/minigames/anelli-in-volo/scene';
import * as shadow from '../../src/minigames/l-ombra-giusta/logic';
import * as ombra from '../../src/minigames/l-ombra-giusta/scene';
import * as coin from '../../src/minigames/la-moneta/logic';
import * as moneta from '../../src/minigames/la-moneta/view';
import * as crane from '../../src/minigames/non-farlo-dondolare/logic';
import * as sway from '../../src/minigames/non-farlo-dondolare/scene';
import { keepWidth } from '../../src/minigames/shell/stage';
import { applyShift, fitInView, onScreen, type Rect } from '../../src/minigames/strato-su-strato/inview';
import * as stack from '../../src/minigames/strato-su-strato/logic';
import * as layers from '../../src/minigames/strato-su-strato/scene';
import { FIELD, RODS } from '../../src/minigames/table-football/logic';
import * as football from '../../src/minigames/table-football/view';

// Finestre di computer e telefoni di traverso, con le scritte dove le mette il guscio.
const FORMATS = [
  { w: 1280, h: 720, touch: false },
  { w: 1000, h: 562, touch: false },
  { w: 844, h: 390, touch: true },
  { w: 740, h: 360, touch: true },
];
type Format = (typeof FORMATS)[number];

const rect = (left: number, top: number, right: number, bottom: number): Rect => ({
  left,
  top,
  right,
  bottom,
});
/** Dove si può disegnare: sotto la testata e sopra la riga «Adesso». */
const region = ({ w, h, touch }: Format) => rect(0, touch ? 75 : 83, w, touch ? h - 32 : h - 53);
/** La barra del livello: in mezzo col mouse, in un angolo col dito. */
const bar = ({ w, touch }: Format, small = false) =>
  !touch ? rect(w / 2 - 124, 83, w / 2 + 124, 138) : small ? rect(14, 83, 127, 166) : rect(4, 75, 212, 128);

const camera = (fov: number, { w, h }: Format) => new THREE.PerspectiveCamera(fov, w / h, 0.05, 30);

/** Come il gioco: prima allarga (`keepWidth`), poi, col dito, compone nel riquadro (`fitToHost`). */
function widen(cam: THREE.PerspectiveCamera, design: number): void {
  const scene = new THREE.Scene();
  keepWidth(scene, cam, design);
  (scene.onBeforeRender as unknown as () => void)();
}
function inHost(cam: THREE.PerspectiveCamera, format: Format): void {
  const { w, h } = format;
  const top = 75;
  const tall = h - 32 - top;
  cam.aspect = (w - 8) / tall;
  cam.setViewOffset(w - 8, tall, -4, -top, w, h);
}

/**
 * Sposta la camera come fa il gioco e controlla che ogni punto di `seen` (dove l'oggetto va davvero) resti
 * sulla tela e fuori dalle scritte. `ends` sono gli estremi che il gioco dichiara.
 */
function check(
  format: Format,
  cam: THREE.PerspectiveCamera,
  ends: THREE.Vector3[],
  words: Rect[],
  seen: () => THREE.Vector3[],
): void {
  const { w, h } = format;
  const area = region(format);
  const shift = fitInView(ends, w, h, area, words);
  // Non si rimpicciolisce la scena fino a non capirci più niente.
  expect(shift.scale).toBeGreaterThan(0.55);
  applyShift(cam, shift, h);
  const bad: string[] = [];
  for (const point of seen()) {
    const x = ((point.x + 1) / 2) * w;
    const y = ((1 - point.y) / 2) * h;
    const under = words.some((r) => x > r.left && x < r.right && y > r.top && y < r.bottom);
    if (x < 0 || x > w || y < area.top || y > area.bottom || under)
      bad.push(`${Math.round(x)},${Math.round(y)}`);
  }
  expect(bad.slice(0, 5)).toEqual([]);
}

/** Numeri a caso, ma sempre gli stessi. */
const dice = (seed: number) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;

describe.each(FORMATS)('Ciò che si muove resta in vista a $w×$h', (format) => {
  const { w, h, touch } = format;
  const low = touch && h <= 560;

  it.each(drone.LEVELS.map((_, i) => i))('Anelli in volo, livello %i: drone e anelli', (level) => {
    const cam = camera(42, format);
    rings.pose(cam, low);
    widen(cam, 1.6);
    const flight = drone.createFlight(level);
    const ends = onScreen(cam, rings.extremes(flight.level, flight.rings));
    const chip = touch ? rect(w - 204, h - 83, w - 28, h - 32) : rect(w - 331, h - 87, w - 38, h - 53);
    check(format, cam, ends, [bar(format), chip], () => {
      // Il punto indicato salta da un estremo all'altro.
      const random = dice(level + 3);
      const points: THREE.Vector3[] = [];
      let aim = { z: 0, y: 0 };
      for (let i = 0; i < 2400; i++) {
        if (i % 60 === 0) aim = { z: random() < 0.5 ? -9 : 9, y: random() < 0.5 ? -9 : 9 };
        drone.fly(flight, aim, 1 / 60, 0);
        for (const x of [drone.NEAR, drone.FAR]) points.push(new THREE.Vector3(x, flight.y, flight.z));
      }
      return onScreen(cam, points);
    });
  });

  it.each(crane.LEVELS.map((_, i) => i))('Non farlo dondolare, livello %i: carrello e peso', (level) => {
    const rules = crane.LEVELS[level]!;
    const cam = camera(30, format);
    sway.pose(cam, low);
    widen(cam, 1.35);
    const ends = onScreen(cam, sway.extremes(rules));
    const chip = touch ? rect(w - 167, h - 62, w - 28, h - 32) : rect(w / 2 - 79, h - 95, w / 2 + 79, h - 62);
    check(format, cam, ends, [bar(format), chip], () => {
      // Si spinge sempre a favore del dondolio: più in là di così il peso non va.
      const rig = crane.rigAt(rules);
      const points: THREE.Vector3[] = [];
      let most = 0;
      for (let i = 0; i < 120 * 40; i++) {
        crane.resume(rig);
        crane.step(rig, { ...rules, gate: false }, { push: rig.spin > 0 ? -1 : 1 });
        most = Math.max(most, Math.abs(rig.angle));
        if (i % 6) continue;
        const long = Math.min(1.5, rules.cable) + 0.22;
        const x = rig.x + Math.sin(rig.angle) * long;
        points.push(new THREE.Vector3(x, 2.35 - Math.cos(rig.angle) * long, 0));
      }
      expect(most).toBeLessThanOrEqual(crane.MAX_SWING);
      return onScreen(cam, points);
    });
  });

  it.each(stack.LEVELS.map((_, i) => i))('Strato su strato, livello %i: strato in volo', (level) => {
    const cam = camera(30, format);
    layers.pose(cam, 0);
    widen(cam, 1.35);
    if (touch) inHost(cam, format);
    cam.updateProjectionMatrix();
    const ends = layers.extremes(cam, level);
    const chip = touch ? rect(9, h - 67, 306, h - 37) : rect(22, h - 95, 367, h - 62);
    check(format, cam, ends, [bar(format, true), chip], () => {
      const points: THREE.Vector3[] = [];
      for (let placed = 0; placed < stack.LEVELS[level]!.layers; placed++) {
        layers.pose(cam, placed);
        cam.updateMatrixWorld();
        // Il centro dello strato agli estremi del carro, sui due versi.
        for (const at of [-stack.REACH, stack.REACH])
          for (const [x, z] of [
            [at, 0],
            [0, at],
          ])
            points.push(new THREE.Vector3(x! * 0.5, 0.012 + (placed + 1) * 0.06, z! * 0.5).project(cam));
      }
      return points;
    });
  });

  it('Calcio balilla: manopole a fine corsa', () => {
    const cam = camera(34, format);
    football.pose(cam, w / h, touch);
    if (touch) {
      inHost(cam, format);
      football.pose(cam, cam.aspect, touch);
    }
    const ends = onScreen(cam, football.extremes());
    const chip = touch ? rect(9, h - 72, 207, h - 37) : rect(22, h - 97, 233, h - 59);
    check(format, cam, ends, [bar(format, true), chip], () =>
      onScreen(
        cam,
        RODS.flatMap(({ x, side, travel }) =>
          [-1, 0, 1].map(
            (slide) =>
              new THREE.Vector3(x, 0.082, (side === 0 ? 1 : -1) * (FIELD.width / 2 + 0.25) + slide * travel),
          ),
        ),
      ),
    );
  });

  it.each(coin.LEVELS.map((_, i) => i))('La moneta, livello %i: la moneta in ogni fessura', (level) => {
    const { rows, slots } = coin.LEVELS[level]!;
    const cam = camera(36, format);
    moneta.pose(cam, w / h, touch);
    if (touch) {
      inHost(cam, format);
      moneta.pose(cam, cam.aspect, touch);
    }
    const ends = onScreen(cam, moneta.extremes(level));
    const words = [bar(format, true)];
    if (touch) words.push(rect(16, h - 156, 208, h - 44), rect(w - 98, 87, w - 16, 131));
    else words.push(rect(w - 106, 158, w - 24, 200));
    check(format, cam, ends, words, () =>
      onScreen(
        cam,
        Array.from({ length: slots }, (_, slot) => [
          new THREE.Vector3(
            moneta.laneX(slot, slots),
            moneta.MOUTH + 0.055 + moneta.coinRadius(rows, slots),
            moneta.BOARD.z + 0.04,
          ),
          new THREE.Vector3(moneta.laneX(slot, slots), moneta.CUP, moneta.BOARD.z + 0.04),
        ]).flat(),
      ),
    );
  });

  it.each(shadow.LEVELS.map((_, i) => i))('L’ombra giusta, livello %i: oggetto e ombra', (level) => {
    const cam = camera(30, format);
    ombra.pose(cam, low);
    cam.updateProjectionMatrix();
    widen(cam, 1.6);
    const shape = shadow.solid(shadow.LEVELS[level]!.shape);
    const ends = onScreen(cam, ombra.extremes(shape.reach));
    const chip = touch
      ? rect(w - 204, h - 83, w - 28, h - 32)
      : rect(w / 2 - 142, h - 87, w / 2 + 142, h - 53);
    check(format, cam, ends, [bar(format), chip], () => {
      const flat = new Float32Array((shape.corners.length / 3) * 2);
      const points: THREE.Vector3[] = [];
      // L'ombra girando e inclinando, dove cade sul telo (un quadrato di 1,56 m).
      for (let yaw = -180; yaw < 180; yaw += 30)
        for (const tilt of [-shadow.TILT_MAX, 0, shadow.TILT_MAX]) {
          shadow.project(shape, { yaw, tilt }, 100, flat);
          for (let i = 0; i < flat.length; i += 14)
            points.push(
              new THREE.Vector3(
                -4.44,
                1.445 - (flat[i + 1]! / 100 - 0.5) * 1.558,
                -1.45 - (flat[i]! / 100 - 0.5) * 1.558,
              ),
            );
        }
      return onScreen(cam, points);
    });
  });
});

describe('fitInView', () => {
  const screen = rect(0, 0, 100, 100);
  it('ciò che ci sta già non si tocca', () => {
    expect(fitInView([new THREE.Vector3(0.5, 0.5)], 100, 100, screen, [])).toEqual({ scale: 1, lift: 0 });
  });
  it('sotto una scritta si scorre, fuori dallo schermo si rimpicciolisce', () => {
    const below = [new THREE.Vector3(0, -0.8)];
    const moved = fitInView(below, 100, 100, screen, [rect(20, 80, 80, 100)]);
    expect(moved.scale).toBe(1);
    expect(moved.lift).toBeLessThan(0);
    expect(fitInView([new THREE.Vector3(1.5, 0)], 100, 100, screen, []).scale).toBeLessThan(0.7);
  });
});
