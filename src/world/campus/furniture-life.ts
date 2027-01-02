// Segni di vita vicino all'arrivo: bici appoggiata, robot delle consegne in carica, tazza e quaderno,
// cavo sotto la canalina, cassa di materiali all'ingresso. Nessuno sta su un percorso.

import { TorusGeometry } from 'three';
import {
  ALU,
  LIME,
  RUBBER,
  STEEL,
  bolt,
  cyl,
  frameAt,
  lit,
  rbox,
  rod,
  soft,
  tube,
  type Sinks,
  type Vec,
} from './furniture-kit';
import { cup } from './furniture-seating';
import { C } from './kit';
import { onPhone } from './phone';

/** Bici appoggiata al lampione di sinistra: ruote con i raggi, telaio a tubi, sella e manubrio. */
function bicycle({ body, fine, shade }: Sinks): void {
  // Il manubrio guarda +Z; inclinata quel tanto che la sella tocca il palo.
  const frame = frameAt(-4.66, 0.01, 6.12, -0.42);
  body.use(frame);
  fine.use(frame);
  const lean = <T extends { rotateZ(angle: number): T }>(geometry: T): T => geometry.rotateZ(0.16);
  const teal = '#1f9bb5';
  const R = 0.33;
  for (const z of [-0.53, 0.53]) {
    body.add(
      lean(
        new TorusGeometry(R - 0.022, 0.024, onPhone(5, 4), onPhone(24, 16))
          .rotateY(Math.PI / 2)
          .translate(0, R, z),
      ),
      RUBBER,
      'paint',
    );
    fine.add(
      lean(new TorusGeometry(R - 0.052, 0.01, 3, onPhone(24, 16)).rotateY(Math.PI / 2).translate(0, R, z)),
      ALU,
      'metal',
    );
    fine.add(
      lean(
        cyl(0.028, 0.028, 0.09, 8)
          .rotateZ(Math.PI / 2)
          .translate(0, R, z),
      ),
      ALU,
      'metal',
    );
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI;
      const dy = Math.sin(a) * (R - 0.05);
      const dz = Math.cos(a) * (R - 0.05);
      fine.add(lean(rod([0, R - dy, z - dz], [0, R + dy, z + dz], 0.0028, 3)), ALU, 'metal');
    }
    // Parafango.
    fine.add(
      lean(
        new TorusGeometry(R + 0.02, 0.014, 4, 14, Math.PI * 0.62)
          .rotateZ(Math.PI * 0.19)
          .rotateY(Math.PI / 2)
          .translate(0, R, z),
      ),
      teal,
      'paint',
    );
  }
  const pipe = (from: Vec, to: Vec, r = 0.018, color = teal) =>
    body.add(lean(rod(from, to, r, 6)), color, 'paint');
  const crank: Vec = [0, 0.3, -0.07];
  const seat: Vec = [0, 0.76, -0.2];
  const head: Vec = [0, 0.73, 0.34];
  const rear: Vec = [0, R, -0.53];
  pipe(crank, seat, 0.021);
  pipe(crank, [0, 0.62, 0.38], 0.024);
  pipe([0, 0.72, -0.19], head, 0.019);
  pipe([0, 0.57, 0.4], [0, 0.82, 0.31], 0.027);
  for (const x of [-0.045, 0.045]) {
    pipe([x * 0.5, 0.3, -0.07], [x, rear[1], rear[2]], 0.011);
    pipe([x * 0.4, 0.71, -0.19], [x, rear[1], rear[2]], 0.01);
    pipe([x * 0.5, 0.57, 0.4], [x, R, 0.53], 0.013);
  }
  pipe(seat, [0, 0.86, -0.23], 0.012, ALU);
  body.add(lean(rbox(0.11, 0.045, 0.25, 0.02).translate(0, 0.88, -0.24)), '#6e4526', 'fabric');
  pipe([0, 0.82, 0.31], [0, 0.97, 0.3], 0.014, ALU);
  fine.add(
    lean(
      tube(
        [
          [-0.27, 0.98, 0.22],
          [-0.17, 0.98, 0.3],
          [0.17, 0.98, 0.3],
          [0.27, 0.98, 0.22],
        ],
        0.013,
        14,
        5,
        0.3,
      ),
    ),
    ALU,
    'metal',
  );
  for (const x of [-0.26, 0.26])
    fine.add(
      lean(
        cyl(0.019, 0.019, 0.1, 8)
          .rotateX(Math.PI / 2 - 0.6 * Math.sign(x) * 0)
          .translate(x, 0.98, 0.23),
      ),
      RUBBER,
      'paint',
    );
  fine.add(
    lean(new TorusGeometry(0.095, 0.008, 4, 20).rotateY(Math.PI / 2).translate(0.045, 0.3, -0.07)),
    STEEL,
    'metal',
  );
  for (const dy of [0.095, -0.075])
    fine.add(
      lean(rod([0.047, 0.3 + dy, -0.07], [0.047, R + Math.sign(dy) * 0.04, -0.53], 0.005, 4)),
      RUBBER,
      'paint',
    );
  for (const side of [-1, 1]) {
    fine.add(
      lean(rod([side * 0.07, 0.3, -0.07], [side * 0.07, 0.3 + side * 0.13, 0.0], 0.011)),
      ALU,
      'metal',
    );
    fine.add(
      lean(rbox(0.09, 0.025, 0.07, 0.006).translate(side * 0.12, 0.3 + side * 0.13, 0.0)),
      RUBBER,
      'paint',
    );
  }
  // Cestino davanti con dentro un tubo di disegni.
  for (const y of [0.76, 0.88])
    fine.add(
      lean(
        tube(
          [
            [-0.13, y, 0.42],
            [0.13, y, 0.42],
            [0.14, y, 0.62],
            [-0.14, y, 0.62],
            [-0.13, y, 0.42],
          ],
          0.008,
          20,
          4,
          0,
        ),
      ),
      STEEL,
      'metal',
    );
  for (const x of [-0.13, -0.065, 0, 0.065, 0.13])
    for (const z of [0.42, 0.62]) fine.add(lean(rod([x, 0.76, z], [x, 0.88, z], 0.004, 3)), STEEL, 'metal');
  fine.add(lean(rbox(0.26, 0.015, 0.2, 0.004).translate(0, 0.76, 0.52)), STEEL, 'metal');
  body.add(
    lean(cyl(0.042, 0.042, 0.46, 10).rotateZ(0.35).rotateX(-0.25).translate(0.02, 0.96, 0.52)),
    '#e9e3d6',
    'paint',
  );
  shade.rect(-4.7, 6.15, 0.55, 1.75, -0.42, 0.45);
}

/** Robot delle consegne fermo alla colonnina: sei ruote, coperchio, occhi ciano, bandierina. */
function courier({ glow, body, fine, shade }: Sinks): void {
  const frame = frameAt(5.9, 0, 8.25, -0.55);
  body.use(frame);
  fine.use(frame);
  const shell = '#e6e8ea';
  body.add(soft(0.58, 0.3, 0.76, 0.11).translate(0, 0.34, 0), shell, 'paint');
  fine.add(rbox(0.6, 0.07, 0.6, 0.02).translate(0, 0.22, 0), STEEL, 'metal');
  fine.add(soft(0.5, 0.09, 0.62, 0.04, 1).translate(0, 0.52, -0.02), '#f2a93b', 'paint');
  fine.add(rbox(0.505, 0.008, 0.625, 0.003).translate(0, 0.487, -0.02), RUBBER, 'paint');
  fine.add(rbox(0.16, 0.02, 0.045, 0.008).translate(0, 0.575, 0.22), STEEL, 'metal');
  // Muso: visiera scura con due occhi.
  fine.add(rbox(0.4, 0.13, 0.03, 0.014).translate(0, 0.37, 0.375), '#10161d', 'paint');
  for (const x of [-0.09, 0.09])
    lit(glow, frame, rbox(0.07, 0.032, 0.008, 0.003).translate(x, 0.375, 0.392), C.cyan);
  lit(glow, frame, rbox(0.3, 0.018, 0.01, 0.003).translate(0, 0.33, -0.382), '#e4483a');
  for (const x of [-0.33, 0.33])
    for (const z of [-0.26, 0, 0.26]) {
      // Le ruote stanno sotto la scocca: basta l'ombra di contatto.
      fine.add(
        cyl(0.11, 0.11, 0.09, 12)
          .rotateZ(Math.PI / 2)
          .translate(x, 0.115, z),
        RUBBER,
        'paint',
      );
      fine.add(
        cyl(0.055, 0.055, 0.1, 8)
          .rotateZ(Math.PI / 2)
          .translate(x, 0.115, z),
        ALU,
        'metal',
      );
      fine.add(
        bolt(0.018)
          .rotateZ(Math.PI / 2)
          .translate(x + Math.sign(x) * 0.058, 0.115, z),
        STEEL,
        'metal',
      );
    }
  fine.add(rod([-0.2, 0.55, -0.26], [-0.22, 1.18, -0.3], 0.007, 4), ALU, 'metal');
  fine.add(rbox(0.006, 0.1, 0.16, 0.002).translate(-0.22, 1.12, -0.215), '#e4483a', 'fabric');
  shade.rect(5.9, 8.25, 1.0, 1.15, -0.55, 0.6);

  // Colonnina di ricarica dietro, con il cavo che entra nel fianco.
  body.use();
  fine.use();
  body.add(rbox(0.3, 0.03, 0.26, 0.008).translate(6.55, 0.045, 7.85), STEEL, 'metal');
  body.add(rbox(0.16, 0.7, 0.13, 0.035).translate(6.55, 0.4, 7.85), ALU, 'metal');
  fine.add(rbox(0.09, 0.13, 0.012, 0.004).translate(6.55, 0.56, 7.92), '#10161d', 'paint');
  glow.add(rbox(0.05, 0.012, 0.004, 0.001), LIME, 6.55, 0.6, 7.929);
  glow.add(rbox(0.05, 0.012, 0.004, 0.001), LIME, 6.55, 0.575, 7.929);
  glow.add(rbox(0.05, 0.012, 0.004, 0.001), '#2b4a18', 6.55, 0.55, 7.929);
  fine.add(
    tube(
      [
        [6.47, 0.45, 7.85],
        [6.36, 0.2, 7.88],
        [6.34, 0.07, 8.05],
        [6.25, 0.14, 8.22],
        [6.14, 0.3, 8.25],
      ],
      0.016,
      20,
      5,
      0.5,
    ),
    RUBBER,
    'paint',
  );
  fine.add(
    cyl(0.035, 0.035, 0.07, 8)
      .rotateZ(Math.PI / 2)
      .rotateY(-0.55)
      .translate(6.16, 0.3, 8.23),
    STEEL,
    'metal',
  );
  shade.round(6.55, 7.85, 0.32, 0.55);

  // Canalina copricavo, dalla colonnina al lampione: nera, con le fasce gialle.
  const from: Vec = [6.5, 0, 7.75];
  const to: Vec = [5.12, 0, 6.08];
  const length = Math.hypot(to[0] - from[0], to[2] - from[2]);
  const yaw = Math.atan2(to[0] - from[0], to[2] - from[2]);
  const pieces = 9;
  for (let i = 0; i < pieces; i++) {
    const t = (i + 0.5) / pieces;
    fine.use(frameAt(from[0] + (to[0] - from[0]) * t, 0, from[2] + (to[2] - from[2]) * t, yaw));
    fine.add(
      rbox(0.2, 0.05, length / pieces - 0.008, 0.02).translate(0, 0.036, 0),
      i % 2 ? '#e8b424' : RUBBER,
      'paint',
    );
    fine.add(rbox(0.3, 0.014, length / pieces - 0.008, 0.005).translate(0, 0.035, 0), RUBBER, 'paint');
  }
}

/** Tazza, quaderno e matita dimenticati sulla panchina di destra. */
function leftovers({ fine }: Sinks): void {
  cup(fine, 5.93, 0.5, 10.62, '#d8322a');
  fine.use(frameAt(5.92, 0.5, 10.28, 0.32));
  fine.add(rbox(0.21, 0.022, 0.29, 0.006).translate(0, 0.012, 0), '#2f5a41', 'fabric');
  fine.add(rbox(0.195, 0.014, 0.275, 0.002).translate(0.006, 0.012, 0), '#f2ecdc', 'paint');
  fine.add(rbox(0.016, 0.004, 0.29, 0.001).translate(0.055, 0.025, 0), '#10161d', 'fabric');
  fine.add(
    cyl(0.007, 0.007, 0.18, 6)
      .rotateX(Math.PI / 2)
      .rotateY(0.5)
      .translate(-0.03, 0.031, 0.02),
    '#f2a93b',
    'paint',
  );
  // Uno zaino appoggiato al piede della panchina di sinistra.
  fine.use(frameAt(-5.62, 0, 4.42, 0.4));
  fine.add(soft(0.34, 0.44, 0.2, 0.09).translate(0, 0.25, 0), '#a5533a', 'fabric');
  fine.add(rbox(0.26, 0.2, 0.07, 0.03).translate(0, 0.18, 0.11), '#8c432e', 'fabric');
  fine.add(rbox(0.22, 0.012, 0.012, 0.003).translate(0, 0.265, 0.15), RUBBER, 'paint');
  fine.add(new TorusGeometry(0.05, 0.012, 5, 12, Math.PI).translate(0, 0.465, 0), RUBBER, 'fabric');
}

/** Cassa di materiali accanto all'ingresso, con tubi, profilati, una matassa e uno scatolone. */
function crate({ body, fine, shade }: Sinks): void {
  const frame = frameAt(4.55, 0, -18.35, 0.12);
  body.use(frame);
  fine.use(frame);
  const plank = '#bb9262';
  body.add(rbox(1.04, 0.06, 0.68, 0.01).translate(0, 0.11, 0), '#8a6a45', 'wood');
  for (const x of [-0.42, 0, 0.42])
    body.add(rbox(0.12, 0.08, 0.68, 0.01).translate(x, 0.045, 0), '#8a6a45', 'wood');
  for (const y of [0.22, 0.38, 0.54]) {
    for (const z of [-0.33, 0.33]) body.add(rbox(1.04, 0.13, 0.03, 0.008).translate(0, y, z), plank, 'wood');
    for (const x of [-0.505, 0.505])
      body.add(rbox(0.03, 0.13, 0.63, 0.008).translate(x, y, 0), plank, 'wood');
  }
  for (const x of [-0.5, 0.5])
    for (const z of [-0.325, 0.325]) {
      body.add(rbox(0.075, 0.5, 0.075, 0.008).translate(x, 0.38, z), '#8a6a45', 'wood');
      for (const y of [0.22, 0.54])
        fine.add(
          bolt(0.014)
            .rotateX(Math.PI / 2)
            .translate(x, y, z + Math.sign(z) * 0.042),
          STEEL,
          'metal',
        );
    }
  for (let i = 0; i < 5; i++)
    body.add(
      cyl(0.032, 0.032, 1.15 - i * 0.07, 6)
        .rotateZ(0.16 + i * 0.05)
        .rotateX(-0.08)
        .translate(-0.34 + i * 0.075, 0.72, -0.12 + (i % 2) * 0.09),
      i % 2 ? '#e6e8ea' : '#8f9aa3',
      'paint',
    );
  for (let i = 0; i < 3; i++)
    body.add(
      rbox(0.05, 1.05, 0.05, 0.006)
        .rotateZ(-0.2 - i * 0.04)
        .translate(0.3 - i * 0.07, 0.7, -0.18),
      ALU,
      'metal',
    );
  for (let i = 0; i < 3; i++)
    fine.add(
      new TorusGeometry(0.16 - i * 0.008, 0.018, 4, 12)
        .rotateX(Math.PI / 2 - 0.15)
        .translate(0.22, 0.6 + i * 0.03, 0.1),
      '#e8781f',
      'paint',
    );
  body.use(frameAt(3.95, 0, -17.82, -0.35));
  fine.use(frameAt(3.95, 0, -17.82, -0.35));
  body.add(rbox(0.42, 0.32, 0.32, 0.012).translate(0, 0.19, 0), '#a9825a', 'paint');
  fine.add(rbox(0.09, 0.004, 0.325, 0.001).translate(0, 0.352, 0), '#d8c9a4', 'paint');
  fine.add(rbox(0.16, 0.11, 0.004, 0.001).translate(0.06, 0.2, 0.162), '#f2ecdc', 'paint');
  shade.rect(4.55, -18.35, 1.4, 1.05, 0.12, 0.65);
  shade.rect(3.95, -17.82, 0.65, 0.55, -0.35, 0.55);
}

export function buildLife(sinks: Sinks): void {
  bicycle(sinks);
  courier(sinks);
  leftovers(sinks);
  crate(sinks);
}
