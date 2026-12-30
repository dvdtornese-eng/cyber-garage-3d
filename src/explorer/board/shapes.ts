// Forme di base dei componenti: corpi smussati, piedini piegati, saldature, lamiere.

import * as THREE from 'three';

/**
 * Parallelepipedo con gli spigoli smussati in soli 44 triangoli. Le normali sono quelle delle facce
 * grandi, così lo smusso si vede arrotondato e prende la luce.
 */
export function chamferBox(w: number, h: number, d: number, bevel: number): THREE.BufferGeometry {
  const half = [w / 2, h / 2, d / 2] as const;
  const b = Math.min(bevel, w / 2.2, h / 2.2, d / 2.2);
  const position: number[] = [];
  const normal: number[] = [];
  /** Il vertice dell'angolo `s` che sta sulla faccia perpendicolare all'asse `axis`. */
  const vertex = (s: readonly number[], axis: number) => ({
    p: [0, 1, 2].map((i) => s[i]! * (i === axis ? half[i]! : half[i]! - b)),
    n: [0, 1, 2].map((i) => (i === axis ? s[i]! : 0)),
  });
  type Vertex = ReturnType<typeof vertex>;
  const triangle = (a: Vertex, b2: Vertex, c: Vertex) => {
    const [pa, pb, pc] = [a, b2, c].map((v) => new THREE.Vector3(...(v.p as [number, number, number])));
    const facing = pb!.clone().sub(pa!).cross(pc!.clone().sub(pa!));
    const outward = pa!.clone().add(pb!).add(pc!);
    for (const v of facing.dot(outward) > 0 ? [a, b2, c] : [a, c, b2]) {
      position.push(...v.p);
      normal.push(...v.n);
    }
  };
  const quad = (a: Vertex, b2: Vertex, c: Vertex, d2: Vertex) => {
    triangle(a, b2, c);
    triangle(a, c, d2);
  };
  for (let axis = 0; axis < 3; axis++) {
    const u = (axis + 1) % 3;
    const v = (axis + 2) % 3;
    const sign = (a: number, su: number, sv: number) => {
      const s = [0, 0, 0];
      s[axis] = a;
      s[u] = su;
      s[v] = sv;
      return s;
    };
    for (const a of [-1, 1]) {
      quad(
        vertex(sign(a, -1, -1), axis),
        vertex(sign(a, 1, -1), axis),
        vertex(sign(a, 1, 1), axis),
        vertex(sign(a, -1, 1), axis),
      );
    }
    // Gli smussi paralleli a questo asse.
    for (const su of [-1, 1]) {
      for (const sv of [-1, 1]) {
        quad(
          vertex(sign(-1, su, sv), u),
          vertex(sign(1, su, sv), u),
          vertex(sign(1, su, sv), v),
          vertex(sign(-1, su, sv), v),
        );
      }
    }
  }
  for (const x of [-1, 1]) {
    for (const y of [-1, 1]) {
      for (const z of [-1, 1]) triangle(vertex([x, y, z], 0), vertex([x, y, z], 1), vertex([x, y, z], 2));
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  return geometry;
}

/** Rettangolo dagli angoli tondi, centrato; i quattro raggi vanno da basso-sinistra in senso antiorario. */
export function roundedRect<T extends THREE.Path>(
  path: T,
  w: number,
  d: number,
  radius: number | readonly [number, number, number, number],
): T {
  const [a, b, c, e] = typeof radius === 'number' ? [radius, radius, radius, radius] : radius;
  const [x, y] = [w / 2, d / 2];
  path.moveTo(-x + a, -y);
  path.lineTo(x - b, -y);
  path.quadraticCurveTo(x, -y, x, -y + b);
  path.lineTo(x, y - c);
  path.quadraticCurveTo(x, y, x - c, y);
  path.lineTo(-x + e, y);
  path.quadraticCurveTo(-x, y, -x, y - e);
  path.lineTo(-x, -y + a);
  path.quadraticCurveTo(-x, -y, -x + a, -y);
  return path;
}

/** Estrusione lungo Z da 0 a `depth`, smusso compreso: le misure restano quelle chieste. */
export function extrude(
  shape: THREE.Shape,
  depth: number,
  bevel = 0,
  curveSegments = 8,
): THREE.BufferGeometry {
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: depth - bevel * 2,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelThickness: bevel,
    bevelSegments: 1,
    curveSegments,
  });
  geometry.translate(0, 0, bevel);
  return geometry;
}

/** Lastra orizzontale: la forma è vista dall'alto e sale da y = 0 a `height`. */
export function slab(shape: THREE.Shape, height: number, bevel = 0, curveSegments = 8): THREE.BufferGeometry {
  return extrude(shape, height, bevel, curveSegments).rotateX(-Math.PI / 2);
}

/** Direzione verso cui esce un piedino. */
export type Side = 'e' | 'n' | 'w' | 's';
const ANGLE: Record<Side, number> = { e: 0, n: Math.PI / 2, w: Math.PI, s: -Math.PI / 2 };

/**
 * Lamina piegata: la linea di mezzo è data come coppie [distanza verso fuori, altezza].
 * Serve per piedini a gabbiano, linguette e alette.
 */
export function strip(
  line: ReadonlyArray<readonly [number, number]>,
  thickness: number,
  width: number,
  side: Side,
): THREE.BufferGeometry {
  const points = line.map(([x, y]) => new THREE.Vector2(x, y));
  const offset = points.map((point, i) => {
    const before = point.clone().sub(points[i - 1] ?? point);
    const after = (points[i + 1] ?? point).clone().sub(point);
    const along = before.normalize().add(after.normalize()).normalize();
    return new THREE.Vector2(-along.y, along.x).multiplyScalar(thickness / 2);
  });
  const outline = [
    ...points.map((point, i) => point.clone().add(offset[i]!)),
    ...points.map((point, i) => point.clone().sub(offset[i]!)).reverse(),
  ];
  const geometry = extrude(new THREE.Shape(outline), width);
  geometry.translate(0, 0, -width / 2);
  return geometry.rotateY(ANGLE[side]);
}

/**
 * Piedino a gabbiano: esce dal corpo all'altezza `y`, scende e si appoggia sulla scheda.
 * L'origine è sul fianco del corpo, `reach` è quanto sporge.
 */
export function gullWing(reach: number, y: number, thickness: number, width: number, side: Side) {
  return strip(
    [
      [-0.01, y],
      [reach * 0.28, y],
      [reach * 0.42, y - (y - thickness / 2) * 0.2],
      [reach * 0.55, thickness / 2 + (y - thickness / 2) * 0.12],
      [reach * 0.68, thickness / 2],
      [reach, thickness / 2],
    ],
    thickness,
    width,
    side,
  );
}

/** Menisco di saldatura: un cuneo concavo che sale da terra contro il terminale. */
export function fillet(length: number, height: number, width: number, side: Side): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(length, 0);
  shape.quadraticCurveTo(length * 0.28, height * 0.22, 0, height);
  shape.closePath();
  const geometry = extrude(shape, width, 0, 3);
  geometry.translate(0, 0, -width / 2);
  return geometry.rotateY(ANGLE[side]);
}

/** Cordone di saldatura tondo attorno a un piedino passante. */
export function solderCone(radius: number, height: number, segments = 10): THREE.BufferGeometry {
  return new THREE.LatheGeometry(
    [
      new THREE.Vector2(radius, 0),
      new THREE.Vector2(radius * 0.62, height * 0.28),
      new THREE.Vector2(radius * 0.42, height * 0.7),
      new THREE.Vector2(0, height),
    ],
    segments,
  );
}
