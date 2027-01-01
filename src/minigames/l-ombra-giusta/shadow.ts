// Il telo chiaro sul muro, con la sagoma di gesso e l'ombra dell'oggetto.

import { painted, scatter } from '../shell/stage';
import { project, type Pose, type Solid } from './logic';

const WIDE = 768;
const HIGH = 576;
/** Il quadrato in cui cade l'ombra: sta in basso, sotto il cartellino del livello anche nelle finestre piccole. */
const SIDE = 460;
const LEFT = (WIDE - SIDE) / 2;
const TOP = HIGH - SIDE - 12;

/** Tutti i triangoli girati nello stesso verso, così riempiti insieme fanno una macchia sola. */
function trace(c: CanvasRenderingContext2D, flat: Float32Array): void {
  c.beginPath();
  for (let t = 0; t + 5 < flat.length; t += 6) {
    const ax = flat[t]!;
    const ay = flat[t + 1]!;
    const bx = flat[t + 2]!;
    const by = flat[t + 3]!;
    const cx = flat[t + 4]!;
    const cy = flat[t + 5]!;
    const turn = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    c.moveTo(ax, ay);
    if (turn > 0) {
      c.lineTo(bx, by);
      c.lineTo(cx, cy);
    } else {
      c.lineTo(cx, cy);
      c.lineTo(bx, by);
    }
    c.closePath();
  }
}

const canvas = (width: number, height: number) =>
  Object.assign(document.createElement('canvas'), { width, height });

export function createShadow(shape: Solid, target: Pose) {
  const flat = new Float32Array((shape.corners.length / 3) * 2);

  /** Il contorno della sagoma, col gesso un poco sgranato. */
  const chalk = (color: string) => {
    const layer = canvas(SIDE, SIDE);
    const c = layer.getContext('2d');
    if (!c) return layer;
    project(shape, target, SIDE, flat);
    trace(c, flat);
    c.lineWidth = 11;
    c.lineJoin = 'round';
    c.strokeStyle = color;
    c.stroke();
    c.globalCompositeOperation = 'destination-out';
    c.fill();
    for (let i = 0; i < 2600; i++) c.fillRect(scatter(i) * SIDE, scatter(i + 2600) * SIDE, 2, 2);
    return layer;
  };
  const waiting = chalk('#c96a00');
  const done = chalk('#3f8a00');

  const cloth = canvas(WIDE, HIGH);
  const back = cloth.getContext('2d');
  if (back) {
    const pool = back.createRadialGradient(WIDE / 2, TOP + SIDE / 2, 60, WIDE / 2, TOP + SIDE / 2, 520);
    pool.addColorStop(0, '#f1e6d2');
    pool.addColorStop(0.6, '#d2c4ac');
    pool.addColorStop(1, '#8d8172');
    back.fillStyle = pool;
    back.fillRect(0, 0, WIDE, HIGH);
    for (let i = 0; i < 5000; i++) {
      back.fillStyle = i % 2 ? 'rgba(255,255,255,0.07)' : 'rgba(70,50,30,0.07)';
      back.fillRect(scatter(i) * WIDE, scatter(i + 5000) * HIGH, 3, 1);
    }
  }

  const texture = painted(WIDE, HIGH, (c) => c.drawImage(cloth, 0, 0));
  const paint = (texture.image as HTMLCanvasElement).getContext('2d');

  return {
    texture,
    draw(pose: Pose, fits: boolean): void {
      if (!paint) return;
      paint.drawImage(cloth, 0, 0);
      paint.save();
      paint.translate(LEFT, TOP);
      project(shape, pose, SIDE, flat);
      trace(paint, flat);
      paint.fillStyle = 'rgba(46, 28, 18, 0.64)';
      paint.fill();
      paint.drawImage(fits ? done : waiting, 0, 0);
      paint.restore();
      texture.needsUpdate = true;
    },
    dispose: () => texture.dispose(),
  };
}
