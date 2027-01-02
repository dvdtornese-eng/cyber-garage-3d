// La fila di lampadine sul lato est della pergola: ampolle di vetro col filamento, una per una, così si
// possono spegnere. Il filo sta con la pergola; il gioco «La lampadina colpevole» ne appende di sue qui.

import {
  AdditiveBlending,
  Color,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';
import type { GameContext } from '../../contracts';
import { layout } from '../../content/areas/campus';
import { canvasTexture } from './kit';
import { onPhone } from './phone';

const [cx, cz] = layout.lounge.center;

/** Il filo: da `from` a `to` (in z), con la pancia. */
export const FILA = { x: cx + 4.8, y: 2.92, from: cz - 3.6, to: cz + 3.6, sag: 0.3 } as const;

export const FILA_NAME = 'pergola-fila';

/** Il punto del filo a `t` (0 = dalla parte della presa). */
export function filaAt(t: number, out = new Vector3()): Vector3 {
  return out.set(FILA.x, FILA.y - FILA.sag * 4 * t * (1 - t), FILA.from + (FILA.to - FILA.from) * t);
}

/** Vicino ai pali il filo finisce dietro il rampicante: le ampolle stanno un poco più in dentro. */
const ENDS = 0.035;

/** Dove sta sul filo la lampadina `index` di `count`; con -0.5 e interi a metà si hanno i punti fra l'una e l'altra. */
export const bulbAt = (index: number, count: number): number =>
  ENDS + ((1 - ENDS * 2) * (index + 0.5)) / count;

const ON = { glass: new Color('#ffd796').multiplyScalar(1.6), wire: new Color('#ffae45').multiplyScalar(3) };
// Spente restano vetro chiaro e freddo: si devono contare anche al buio.
const OFF = { glass: new Color('#93a3ba'), wire: new Color('#3a2a1c') };

export interface Bulbs {
  readonly group: Group;
  /** Il centro di ogni ampolla. */
  readonly points: readonly Vector3[];
  /** Accende o spegne: non crea niente. `glass` dà un altro colore al vetro. */
  set(index: number, lit: boolean, glass?: Color): void;
  dispose(): void;
}

export function buildBulbs(count: number, size = 1): Bulbs {
  const group = new Group();
  group.name = FILA_NAME;
  const socket = new InstancedMesh(
    new CylinderGeometry(0.022 * size, 0.028 * size, 0.07, onPhone(8, 6), 1, true),
    new MeshStandardMaterial({ color: '#17181a', roughness: 0.6 }),
    count,
  );
  const shell = new MeshStandardMaterial({
    roughness: 0.08,
    metalness: 0.1,
    transparent: true,
    opacity: 0.82,
  });
  // Le accese fanno luce da sé: il colore di ciascuna, dove passa il bianco, diventa bagliore.
  shell.onBeforeCompile = (program) => {
    program.fragmentShader = program.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\ntotalEmissiveRadiance += max(vColor.rgb - 0.7, 0.0) * 1.6;',
    );
  };
  const glass = new InstancedMesh(
    new SphereGeometry(0.038 * size, onPhone(14, 8), onPhone(10, 6)).scale(1, 1.3, 1),
    shell,
    count,
  );
  const filament = new InstancedMesh(
    new TorusGeometry(0.015 * size, 0.0045 * size, onPhone(5, 3), onPhone(10, 7), Math.PI * 1.5),
    new MeshBasicMaterial(),
    count,
  );
  const points: Vector3[] = [];
  const matrix = new Matrix4();
  for (let i = 0; i < count; i++) {
    const top = filaAt(bulbAt(i, count));
    const middle = new Vector3(top.x, top.y - 0.07 - 0.048 * size, top.z);
    points.push(middle);
    socket.setMatrixAt(i, matrix.makeTranslation(top.x, top.y - 0.035, top.z));
    glass.setMatrixAt(i, matrix.makeTranslation(middle));
    filament.setMatrixAt(i, matrix.makeRotationY(Math.PI / 2).setPosition(middle));
    glass.setColorAt(i, OFF.glass);
    filament.setColorAt(i, OFF.wire);
  }
  // Prima il filamento, poi il vetro che gli sta intorno.
  glass.renderOrder = 1;
  group.add(socket, filament, glass);
  return {
    group,
    points,
    set(index, lit, tint) {
      const color = lit ? ON : OFF;
      glass.setColorAt(index, tint ?? color.glass);
      filament.setColorAt(index, color.wire);
      glass.instanceColor!.needsUpdate = true;
      filament.instanceColor!.needsUpdate = true;
    },
    dispose() {
      for (const mesh of [socket, glass, filament]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
        mesh.dispose();
      }
    },
  };
}

/** La fila della piazza: mezza spenta finché non si è vinta una partita. */
export function buildFila(game: GameContext): { group: Group; dispose(): void } {
  const bulbs = buildBulbs(9, 1.8);
  // Da seduti sono lontane: l'alone, rivolto verso la pergola, fa vedere quali sono accese.
  const texture = canvasTexture(64, 64, (paint) => {
    const glow = paint.createRadialGradient(32, 32, 0, 32, 32, 32);
    glow.addColorStop(0, 'rgba(255,190,90,0.9)');
    glow.addColorStop(0.3, 'rgba(255,165,60,0.4)');
    glow.addColorStop(1, 'rgba(255,165,60,0)');
    paint.fillStyle = glow;
    paint.fillRect(0, 0, 64, 64);
  });
  const halos = new InstancedMesh(
    new PlaneGeometry(0.75, 0.75).rotateY(-Math.PI / 2),
    new MeshBasicMaterial({
      map: texture,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
    9,
  );
  bulbs.group.add(halos);
  const matrix = new Matrix4();
  const none = new Matrix4().makeScale(0, 0, 0);
  const light = (repaired: boolean) => {
    for (let i = 0; i < 9; i++) {
      // La mezza fila buia è quella a sinistra di chi è seduto, dove non ci sono altre lampadine.
      const lit = repaired || i >= 5;
      bulbs.set(i, lit);
      halos.setMatrixAt(i, lit ? matrix.makeTranslation(bulbs.points[i]!) : none);
    }
    halos.instanceMatrix.needsUpdate = true;
  };
  light((game.save.state.minigames['la-lampadina-colpevole']?.reached ?? 0) > 0);
  const off = game.events.on('minigame:finished', ({ minigameId, won }) => {
    if (won && minigameId === 'la-lampadina-colpevole') light(true);
  });
  return {
    group: bulbs.group,
    dispose() {
      off();
      bulbs.dispose();
      halos.geometry.dispose();
      halos.material.dispose();
      halos.dispose();
      texture.dispose();
    },
  };
}
