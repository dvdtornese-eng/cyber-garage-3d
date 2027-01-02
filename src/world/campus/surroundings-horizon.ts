// L'orizzonte dietro i palazzi: una strada ad anello, poi siepe e due file di alberi in ombra coi lampioni.

import {
  CylinderGeometry,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  RepeatWrapping,
  RingGeometry,
  type Group,
} from 'three';
import { canvasTexture, random } from './kit';
import { onPhone } from './phone';

/** Quanto è lontana la quinta di alberi, e quante volte la tela si ripete lungo il giro. */
const RADIUS = 62;
const REPEAT = 8;
const HEIGHT = 7.5;

/** Una fila di chiome: cerchi sovrapposti, che si richiudono ai bordi della tela. */
function crowns(
  ctx: CanvasRenderingContext2D,
  rand: () => number,
  color: string,
  base: number,
  size: number,
): void {
  ctx.fillStyle = color;
  ctx.fillRect(0, base, 1024, 256 - base);
  ctx.beginPath();
  for (let x = 0; x < 1024; x += size * 0.7 + rand() * size * 0.5) {
    const top = base - rand() * size * 0.9;
    for (let lobe = 0; lobe < 9; lobe++) {
      const cx = x + (rand() - 0.5) * size;
      const cy = top + rand() * size * 0.8;
      const r = size * (0.16 + rand() * 0.2);
      for (const wrap of [-1024, 0, 1024]) {
        ctx.moveTo(cx + wrap + r, cy);
        ctx.arc(cx + wrap, cy, r, 0, Math.PI * 2);
      }
    }
  }
  ctx.fill();
}

export function horizon(world: Group): void {
  const map = canvasTexture(1024, 256, (ctx) => {
    const rand = random(83);
    crowns(ctx, rand, '#4a4766', 132, 62);
    crowns(ctx, rand, '#2e3346', 178, 46);
    // Lampioni davanti agli alberi, col loro alone caldo.
    for (let x = 60; x < 1024; x += 170) {
      ctx.fillStyle = '#1d2030';
      ctx.fillRect(x - 1.5, 150, 3, 96);
      const light = ctx.createRadialGradient(x, 150, 0, x, 150, 20);
      light.addColorStop(0, 'rgba(255,214,150,1)');
      light.addColorStop(0.25, 'rgba(255,190,120,0.7)');
      light.addColorStop(1, 'rgba(255,190,120,0)');
      ctx.fillStyle = light;
      ctx.fillRect(x - 20, 130, 40, 40);
    }
    // La siepe bassa che chiude il prato.
    ctx.fillStyle = '#232c2a';
    ctx.fillRect(0, 228, 1024, 28);
    crowns(ctx, rand, '#232c2a', 232, 14);
  });
  map.wrapS = RepeatWrapping;
  map.repeat.x = REPEAT;
  const trees = new Mesh(
    new CylinderGeometry(RADIUS, RADIUS, HEIGHT, onPhone(72, 48), 1, true),
    new MeshBasicMaterial({ map, alphaTest: 0.5, side: DoubleSide }),
  );
  trees.position.y = HEIGHT / 2 - 0.1;

  const road = new Mesh(
    new RingGeometry(RADIUS - 6.5, RADIUS - 1, onPhone(72, 48)).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ color: '#35323f' }),
  );
  road.position.y = 0.03;
  world.add(trees, road);
}
