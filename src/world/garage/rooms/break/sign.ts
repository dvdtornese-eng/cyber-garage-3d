// Cartello accanto al varco: spento finché l'attività non è fatta, poi dice se qualche studente è seduto.

import { Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import { SEATS } from '../../../../content/rooms/garage-break';
import type { GameContext } from '../../../../contracts';
import { canvasTexture } from '../../kit';

export type SignState = 'off' | 'free' | 'busy';

const LOOK = {
  off: { text: null, paper: '#2b2721', ink: '#4a453c' },
  free: { text: 'room.garage.break.free', paper: '#8fdc14', ink: '#17130d' },
  busy: { text: 'room.garage.break.busy', paper: '#fa9f0b', ink: '#17130d' },
} as const;
/** Chi è qui vicino a un posto ci sta seduto. */
const ON_SEAT = 0.3;

export function signState(game: GameContext): SignState {
  if (!game.save.state.activities['vibe-coding']?.completed) return 'off';
  const taken = SEATS.some(({ host: { position } }) =>
    [...game.content.npcs.keys()].some((id) => {
      const at = game.locate({ kind: 'npc', id });
      return at !== null && Math.hypot(at[0] - position[0], at[2] - position[2]) < ON_SEAT;
    }),
  );
  return taken ? 'busy' : 'free';
}

export function sign(game: GameContext): Mesh {
  let shown: SignState = 'off';
  const paint = (c: CanvasRenderingContext2D) => {
    const { text, paper, ink } = LOOK[shown];
    c.fillStyle = '#14110d';
    c.fillRect(0, 0, 512, 192);
    c.fillStyle = paper;
    c.fillRect(14, 14, 484, 164);
    c.fillStyle = ink;
    if (!text) return void c.fillRect(120, 90, 272, 12);
    c.font = '800 84px "Avenir Next", "Segoe UI", Arial, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(game.text(text), 256, 100, 450);
  };
  const texture = canvasTexture(512, 192, paint);
  const mesh = new Mesh(new PlaneGeometry(0.72, 0.27), new MeshBasicMaterial({ map: texture }));
  mesh.name = 'break-sign';
  // Si ridisegna solo quando cambia, anche con il movimento ridotto.
  mesh.onBeforeRender = () => {
    const now = signState(game);
    if (now === shown) return;
    shown = now;
    paint((texture.image as HTMLCanvasElement).getContext('2d')!);
    texture.needsUpdate = true;
  };
  return mesh;
}
