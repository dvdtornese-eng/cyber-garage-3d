// Spie che lampeggiano sui frontali degli armadi dei server.

import { BoxGeometry, Color, InstancedMesh, Matrix4, MeshBasicMaterial } from 'three';
import { seeded } from './kit';

const TINTS = ['#38d0ff', '#38d0ff', '#8fdc14', '#1f8bff', '#fa9f0b'];
const ROWS = 15;

/** `x`, `z`: prima spia di un armadio; `along`: da che parte seguono le altre due. */
export function createServerLights(racks: readonly { x: number; z: number; along: 'x' | 'z' }[]) {
  const random = seeded(23);
  const spots = racks.flatMap(({ x, z, along }) =>
    Array.from({ length: ROWS * 3 }, (_, i) => {
      const step = (i % 3) * 0.03;
      return {
        at: [
          x + (along === 'x' ? step : 0),
          0.26 + Math.floor(i / 3) * 0.122,
          z + (along === 'z' ? step : 0),
        ] as const,
        tint: new Color(TINTS[Math.floor(random() * TINTS.length)]).multiplyScalar(1.6),
        pace: 0.6 + random() * 2.6,
      };
    }),
  );
  const mesh = new InstancedMesh(new BoxGeometry(0.01, 0.012, 0.01), new MeshBasicMaterial(), spots.length);
  const matrix = new Matrix4();
  spots.forEach(({ at, tint }, i) => {
    mesh.setMatrixAt(i, matrix.makeTranslation(...at));
    mesh.setColorAt(i, tint);
  });
  const shade = new Color();
  return {
    mesh,
    animate(time: number) {
      for (let i = 0; i < spots.length; i++) {
        const { tint, pace } = spots[i]!;
        mesh.setColorAt(
          i,
          shade.copy(tint).multiplyScalar(Math.sin(time * pace * 3 + i * 1.7) > -0.2 ? 1 : 0.12),
        );
      }
      mesh.instanceColor!.needsUpdate = true;
    },
  };
}
