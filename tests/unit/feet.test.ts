// Quanto scivolano i piedi del giocatore mentre cammina, corre, parte, si ferma e si gira: si misura sul
// modello vero, guidato come lo guida il gioco (posizione e direzione del corpo, poi il movimento).
import { Object3D, Vector3 } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { soleBones } from '../../src/animation/gait';
import type { GameContext, ModelScope } from '../../src/contracts';
import { createAvatar, type Avatar } from '../../src/player/avatar';
import { loadModel } from './glb';

const DT = 1 / 60;

async function person(body: 'male' | 'female') {
  const { scene, animations } = await loadModel(`avatar-${body}`);
  vi.stubGlobal('document', {
    createElement: () => ({
      getContext: () => ({
        createRadialGradient: () => ({ addColorStop: () => {} }),
        fillRect: () => {},
      }),
    }),
  });
  const colors = { skin: '#c98', hair: '#321', shirt: '#f70', trousers: '#222', shoes: '#111' };
  const game = {
    content: { models: new Map([[`avatar-${body}`, {}]]) },
    quality: { shadows: false },
    save: { state: { avatar: { body, hair: 'short', colors } } },
  } as unknown as GameContext;
  const models = {
    load: async () => ({ root: scene, animations, placeholder: false }),
  } as unknown as ModelScope;
  const avatar = await createAvatar(game, models);
  vi.unstubAllGlobals();
  return { avatar, scene };
}

/** Come si muove il corpo in un secondo dato: metri al secondo voluti e direzione voluta. */
type Drive = (time: number) => { speed: number; heading: number };

/**
 * Per ogni appoggio, di quanti metri si sposta la suola finché resta a terra. Le stesse molle del gioco:
 * velocità e direzione inseguono quelle volute.
 */
function run(avatar: Avatar, scene: Object3D, seconds: number, drive: Drive) {
  const feet = soleBones(scene);
  const stance = { crouch: 0, air: 0, dip: 0, takeoff: 0, height: 0 };
  let speed = 0;
  let heading = 0;
  let blend = 0;
  const frames: Vector3[][] = [];
  for (let i = 0; i < seconds / DT; i++) {
    const wanted = drive(i * DT);
    speed += (wanted.speed - speed) * (1 - Math.exp(-(wanted.speed ? 9 : 14) * DT));
    if (speed < 0.05 && !wanted.speed) speed = 0;
    const turn = Math.atan2(Math.sin(wanted.heading - heading), Math.cos(wanted.heading - heading));
    heading += turn * (1 - Math.exp(-12 * DT));
    blend += ((speed > 0.2 ? 1 : 0) - blend) * (1 - Math.exp(-10 * DT));
    avatar.root.position.x += Math.sin(heading) * speed * DT;
    avatar.root.position.z += Math.cos(heading) * speed * DT;
    avatar.root.rotation.y = heading;
    avatar.animate(DT, blend, speed, false, false, stance);
    avatar.root.updateMatrixWorld(true);
    // Il primo mezzo secondo è la posa da fermo, che sta più in basso di un passo: non fa testo.
    if (i * DT >= 0.5) frames.push(feet.map((foot) => foot.getWorldPosition(new Vector3())));
  }
  const slid: number[] = [];
  for (const foot of [0, 1]) {
    const floor = Math.min(...frames.map((frame) => frame[foot]!.y));
    let from: Vector3 | null = null;
    let most = 0;
    let length = 0;
    for (const frame of frames) {
      const at = frame[foot]!;
      if (at.y <= floor + 0.015) {
        from ??= at.clone();
        most = Math.max(most, Math.hypot(at.x - from.x, at.z - from.z));
        length++;
      } else if (from) {
        if (length > 2) slid.push(most);
        from = null;
        most = length = 0;
      }
    }
    if (from && length > 2) slid.push(most);
  }
  slid.sort((a, b) => a - b);
  return {
    steps: slid.length,
    typical: slid[Math.floor(slid.length / 2)] ?? 0,
    worst: slid[Math.floor(slid.length * 0.9)] ?? 0,
  };
}

const SCENES: Record<string, [number, Drive]> = {
  'al passo': [6, () => ({ speed: 2.2, heading: 0 })],
  'di corsa': [6, () => ({ speed: 4.8, heading: 0 })],
  'parte e si ferma': [8, (t) => ({ speed: t % 2 < 1.2 ? 2.2 : 0, heading: 0 })],
  'si gira da fermo': [8, (t) => ({ speed: 0, heading: Math.floor(t / 2) * 2 })],
  'cambia direzione': [8, (t) => ({ speed: 2.2, heading: Math.floor(t / 2) * 1.6 })],
};

describe.each(['male', 'female'] as const)('i piedi del giocatore (%s)', (body) => {
  let who: Awaited<ReturnType<typeof person>>;
  beforeAll(async () => {
    who = await person(body);
  });

  it.each(Object.entries(SCENES))('%s: a terra non scivolano', (name, [seconds, drive]) => {
    const result = run(who.avatar, who.scene, seconds, drive);
    if (process.env.PIEDI) console.log(body, name, JSON.stringify(result));
    // Senza appoggi contati la prova non direbbe niente.
    expect(result.steps).toBeGreaterThan(5);
    expect(result.typical).toBeLessThan(0.02);
    expect(result.worst).toBeLessThan(0.03);
  });
});
