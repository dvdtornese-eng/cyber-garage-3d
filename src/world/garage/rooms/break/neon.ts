// Insegne al neon: le lettere sono tubi piegati, disegnati dal testo che arriva dai contenuti.

import { CylinderGeometry, Quaternion, SphereGeometry, Vector3, type BufferGeometry } from 'three';

type Stroke = readonly (readonly [number, number])[];

/** Tratti di ogni lettera su una griglia larga 4 e alta 6. */
const GLYPHS: Readonly<Record<string, readonly Stroke[]>> = {
  A: [
    [
      [0, 0],
      [0, 4],
      [2, 6],
      [4, 4],
      [4, 0],
    ],
    [
      [0, 2.5],
      [4, 2.5],
    ],
  ],
  C: [
    [
      [4, 5],
      [3, 6],
      [1, 6],
      [0, 5],
      [0, 1],
      [1, 0],
      [3, 0],
      [4, 1],
    ],
  ],
  E: [
    [
      [4, 6],
      [0, 6],
      [0, 0],
      [4, 0],
    ],
    [
      [0, 3],
      [3, 3],
    ],
  ],
  È: [
    [
      [4, 6],
      [0, 6],
      [0, 0],
      [4, 0],
    ],
    [
      [0, 3],
      [3, 3],
    ],
    [
      [1.4, 8],
      [2.6, 7],
    ],
  ],
  F: [
    [
      [0, 0],
      [0, 6],
      [4, 6],
    ],
    [
      [0, 3],
      [3, 3],
    ],
  ],
  O: [
    [
      [1, 0],
      [0, 1],
      [0, 5],
      [1, 6],
      [3, 6],
      [4, 5],
      [4, 1],
      [3, 0],
      [1, 0],
    ],
  ],
  P: [
    [
      [0, 0],
      [0, 6],
      [3, 6],
      [4, 5],
      [4, 4],
      [3, 3],
      [0, 3],
    ],
  ],
  S: [
    [
      [4, 5],
      [3, 6],
      [1, 6],
      [0, 5],
      [0, 4],
      [1, 3],
      [3, 3],
      [4, 2],
      [4, 1],
      [3, 0],
      [1, 0],
      [0, 1],
    ],
  ],
  T: [
    [
      [0, 6],
      [4, 6],
    ],
    [
      [2, 6],
      [2, 0],
    ],
  ],
  U: [
    [
      [0, 6],
      [0, 1],
      [1, 0],
      [3, 0],
      [4, 1],
      [4, 6],
    ],
  ],
  '·': [
    [
      [0.7, 3],
      [1.3, 3],
    ],
  ],
  ' ': [],
};

const NARROW = new Set(['·', ' ']);
const GAP = 1.6;
const UP = new Vector3(0, 1, 0);

export const canWrite = (text: string): boolean => [...text].every((letter) => letter in GLYPHS);

/**
 * I pezzi di tubo di una scritta, centrata sull'origine nel piano XY.
 * `height`: altezza delle maiuscole in metri.
 */
export function neonTubes(text: string, height: number, radius: number): BufferGeometry[] {
  const unit = height / 6;
  const letters = [...text];
  const advance = (letter: string): number => (NARROW.has(letter) ? 2 : 4) + GAP;
  const width = letters.reduce((sum, letter) => sum + advance(letter), -GAP);
  const pieces: BufferGeometry[] = [];
  const direction = new Vector3();
  const turn = new Quaternion();
  let x = -width / 2;
  for (const letter of letters) {
    for (const stroke of GLYPHS[letter] ?? []) {
      const points = stroke.map(([u, v]) => new Vector3((x + u) * unit, (v - 3) * unit, 0));
      points.forEach((point, i) => {
        pieces.push(new SphereGeometry(radius, 8, 6).translate(point.x, point.y, 0));
        const next = points[i + 1];
        if (!next) return;
        direction.subVectors(next, point);
        const length = direction.length();
        turn.setFromUnitVectors(UP, direction.normalize());
        pieces.push(
          new CylinderGeometry(radius, radius, length, 8, 1, true)
            .applyQuaternion(turn)
            .translate((point.x + next.x) / 2, (point.y + next.y) / 2, 0),
        );
      });
    }
    x += advance(letter);
  }
  return pieces;
}
