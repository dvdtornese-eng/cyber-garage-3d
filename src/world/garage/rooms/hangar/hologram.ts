// Ologramma sul tavolo: un microchip che gira, disegnato a linee di luce.

import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  Color,
  ConeGeometry,
  DoubleSide,
  EdgesGeometry,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  Sprite,
  SpriteMaterial,
  type Texture,
} from 'three';

const SIZE = 0.44;

/** Contorno del chip: corpo, piedini e piste. */
function chipLines(): BufferGeometry {
  const points: number[] = [];
  const add = (geometry: BufferGeometry) => {
    const edges = new EdgesGeometry(geometry);
    points.push(...edges.getAttribute('position').array);
    geometry.dispose();
    edges.dispose();
  };
  add(new BoxGeometry(SIZE, 0.07, SIZE));
  add(new BoxGeometry(SIZE * 0.52, 0.035, SIZE * 0.52).translate(0, 0.055, 0));
  add(new BoxGeometry(SIZE * 0.3, 0.02, SIZE * 0.3).translate(0, 0.085, 0));
  for (let side = 0; side < 4; side++) {
    const turn = (side * Math.PI) / 2;
    for (let i = -3; i <= 3; i++) {
      const along = i * 0.056;
      add(new BoxGeometry(0.018, 0.012, 0.07).translate(along, -0.01, SIZE / 2 + 0.035).rotateY(turn));
      // Pista che parte dal piedino e piega a 45 gradi.
      const bend = Math.sign(i) * 0.05;
      const [c, s] = [Math.cos(turn), Math.sin(turn)];
      const path = [
        [along, SIZE / 2 + 0.07],
        [along, SIZE / 2 + 0.11],
        [along + bend, SIZE / 2 + 0.16],
        [along + bend, SIZE / 2 + 0.2 + (3 - Math.abs(i)) * 0.025],
      ];
      for (let j = 0; j < 3; j++)
        for (const [x, z] of [path[j]!, path[j + 1]!]) points.push(x! * c + z! * s, -0.035, -x! * s + z! * c);
    }
  }
  return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(points, 3));
}

export function createHologram(halo: Texture) {
  const light = { transparent: true, blending: AdditiveBlending, depthWrite: false } as const;
  const cyan = new Color('#38d0ff');
  const chip = new Group();
  chip.position.y = 0.52;
  chip.rotation.x = 0.22;
  const spin = new Group();
  spin.add(
    new LineSegments(
      chipLines(),
      new LineBasicMaterial({ ...light, color: cyan.clone().multiplyScalar(1.5) }),
    ),
    new Mesh(
      new BoxGeometry(SIZE, 0.07, SIZE),
      new MeshBasicMaterial({ ...light, color: cyan.clone().multiplyScalar(0.16) }),
    ),
  );
  chip.add(spin);
  // Fascio del proiettore: una sfumatura che si perde verso l'alto.
  const cone = new ConeGeometry(0.42, 0.52, 40, 1, true).rotateX(Math.PI).translate(0, 0.26, 0);
  const height = cone.getAttribute('position');
  const fade: number[] = [];
  for (let i = 0; i < height.count; i++) {
    const strength = 0.09 * (1 - height.getY(i) / 0.52);
    fade.push(cyan.r * strength, cyan.g * strength, cyan.b * strength);
  }
  cone.setAttribute('color', new Float32BufferAttribute(fade, 3));
  const beam = new Mesh(cone, new MeshBasicMaterial({ ...light, vertexColors: true, side: DoubleSide }));
  const glow = new Sprite(
    new SpriteMaterial({ map: halo, color: '#1f6fb0', blending: AdditiveBlending, depthWrite: false }),
  );
  glow.position.y = 0.5;
  glow.scale.setScalar(1.3);

  const object = new Group().add(chip, beam, glow);
  return {
    object,
    animate(time: number) {
      spin.rotation.y = time * 0.35;
      chip.position.y = 0.52 + Math.sin(time * 0.9) * 0.02;
    },
  };
}
