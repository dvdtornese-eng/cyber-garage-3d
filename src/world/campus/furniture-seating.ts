// Panchine del viale e salotto all'aperto sotto la pergola: tavolini, sedie e divani.

import { LatheGeometry, TorusGeometry, Vector2 } from 'three';
import { layout } from '../../content/areas/campus';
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
  type Parts,
  type Sinks,
} from './furniture-kit';
import { C } from './kit';

/** Panchina: doghe smussate su fianchi in tubo piegato, viti a vista e presa di ricarica. */
function bench({ glow, body, fine, shade }: Sinks, x: number, z: number): void {
  // In coordinate proprie lo schienale sta verso +X e la panchina è lunga lungo Z.
  const frame = frameAt(x, 0, z, x > 0 ? 0 : Math.PI);
  body.use(frame);
  fine.use(frame);
  const woods = ['#b9824f', '#ad7544', '#c08b57'];
  const seat = [-0.24, -0.08, 0.08, 0.235];
  seat.forEach((sx, i) => {
    // La doga davanti scende appena, come sulle panchine vere.
    const y = i === 0 ? 0.462 : 0.475;
    body.add(rbox(0.135, 0.045, 2.1, 0.016).translate(sx, y, 0), woods[i % 3]!, 'wood');
    for (const dz of [-0.85, 0, 0.85]) fine.add(bolt(0.013).translate(sx, y + 0.024, dz), STEEL, 'metal');
  });
  const back: [number, number][] = [
    [0.34, 0.65],
    [0.372, 0.8],
    [0.404, 0.95],
  ];
  back.forEach(([sx, y], i) => {
    body.add(rbox(0.04, 0.125, 2.1, 0.016).rotateZ(-0.21).translate(sx, y, 0), woods[(i + 1) % 3]!, 'wood');
    for (const dz of [-0.85, 0, 0.85])
      fine.add(
        bolt(0.013)
          .rotateZ(Math.PI / 2 - 0.21)
          .translate(sx - 0.023, y - 0.004, dz),
        STEEL,
        'metal',
      );
  });
  for (const dz of [-0.85, 0, 0.85]) {
    // Gamba davanti, sedile e schienale in un solo tubo; gamba dietro a parte.
    body.add(
      tube(
        [
          [-0.33, 0.02, dz],
          [-0.29, 0.33, dz],
          [-0.24, 0.425, dz],
          [0.22, 0.43, dz],
          [0.34, 0.48, dz],
          [0.4, 0.68, dz],
          [0.45, 0.98, dz],
        ],
        0.026,
        12,
        5,
      ),
      STEEL,
      'metal',
    );
    body.add(rod([0.37, 0.02, dz], [0.24, 0.43, dz], 0.026), STEEL, 'metal');
    body.add(rod([-0.3, 0.2, dz], [0.31, 0.2, dz], 0.016), STEEL, 'metal');
    for (const fx of [-0.33, 0.37]) {
      body.add(cyl(0.045, 0.05, 0.02, 10).translate(fx, 0.012, dz), STEEL, 'metal');
      fine.add(bolt(0.012).translate(fx + 0.02, 0.028, dz), ALU, 'metal');
    }
  }
  for (const dz of [-1.07, 1.07]) {
    body.add(
      tube(
        [
          [-0.29, 0.34, dz],
          [-0.31, 0.6, dz],
          [-0.24, 0.66, dz],
          [0.2, 0.665, dz],
          [0.37, 0.7, dz],
        ],
        0.022,
        9,
        5,
      ),
      STEEL,
      'metal',
    );
    body.add(rod([-0.29, 0.425, dz * 0.8], [-0.29, 0.36, dz], 0.018), STEEL, 'metal');
    body.add(rbox(0.46, 0.028, 0.085, 0.012).translate(-0.04, 0.695, dz), '#8a5d38', 'wood');
  }
  // Presa di ricarica sul bracciolo dal lato dell'arrivo: due prese e la spia.
  const near = (x > 0 ? 1 : -1) * 1.07;
  const out = Math.sign(near);
  body.add(rbox(0.15, 0.1, 0.06, 0.014).translate(-0.19, 0.6, near + out * 0.045), ALU, 'metal');
  for (const sx of [-0.225, -0.185])
    fine.add(rbox(0.018, 0.036, 0.006, 0.002).translate(sx, 0.595, near + out * 0.076), RUBBER, 'paint');
  lit(
    glow,
    frame,
    cyl(0.011, 0.011, 0.008, 8)
      .rotateX(Math.PI / 2)
      .translate(-0.142, 0.618, near + out * 0.076),
    LIME,
  );
  shade.rect(x, z, 1.25, 2.55, 0, 0.55);
}

/** Tavolino da bar: piano con il bordo tornito, colonna e quattro piedi piegati. */
function table({ body, fine, shade }: Sinks, x: number, z: number, turn: number): void {
  const frame = frameAt(x, 0, z, turn);
  body.use(frame);
  fine.use(frame);
  const profile = [
    [0.001, 0.73],
    [0.52, 0.73],
    [0.55, 0.745],
    [0.55, 0.765],
    [0.535, 0.78],
    [0.001, 0.78],
  ].map(([r, y]) => new Vector2(r, y));
  body.add(new LatheGeometry(profile, 24), '#d8d5cc', 'concrete');
  fine.add(new TorusGeometry(0.55, 0.008, 3, 24).rotateX(Math.PI / 2).translate(0, 0.755, 0), ALU, 'metal');
  body.add(cyl(0.035, 0.045, 0.7, 10).translate(0, 0.38, 0), STEEL, 'metal');
  body.add(cyl(0.11, 0.06, 0.05, 12).translate(0, 0.71, 0), STEEL, 'metal');
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + 0.4;
    const s = Math.sin(a);
    const c = Math.cos(a);
    body.add(
      tube(
        [
          [s * 0.03, 0.16, c * 0.03],
          [s * 0.14, 0.09, c * 0.14],
          [s * 0.36, 0.028, c * 0.36],
        ],
        0.022,
        8,
        5,
        0.5,
      ),
      STEEL,
      'metal',
    );
    fine.add(cyl(0.028, 0.032, 0.014, 8).translate(s * 0.37, 0.012, c * 0.37), RUBBER, 'paint');
  }
  shade.round(x, z, 0.72, 0.55);
}

/** Tazza con manico e caffè: si posa in (x, y, z). */
export function cup(fine: Parts, x: number, y: number, z: number, color: string): void {
  const profile = [
    [0.001, 0],
    [0.032, 0],
    [0.042, 0.09],
    [0.036, 0.094],
    [0.033, 0.088],
    [0.001, 0.08],
  ].map(([r, h]) => new Vector2(r, h));
  fine.use(frameAt(x, y, z, 0.7));
  fine.add(new LatheGeometry(profile, 12), color, 'paint');
  fine.add(cyl(0.033, 0.033, 0.004, 12).translate(0, 0.083, 0), '#4a2c1a', 'paint');
  fine.add(
    new TorusGeometry(0.025, 0.007, 5, 10, Math.PI).rotateZ(-Math.PI / 2).translate(0.042, 0.048, 0),
    color,
    'paint',
  );
}

/** Sedia da caffè: telaio in tubo verniciato, seduta e schienale a doghe. `yaw` guarda il tavolo (+Z). */
function chair({ body, shade }: Sinks, x: number, z: number, yaw: number, paintColor: string): void {
  body.use(frameAt(x, 0, z, yaw));
  for (const sx of [-1, 1]) {
    body.add(rod([sx * 0.2, 0.01, 0.2], [sx * 0.17, 0.455, 0.16], 0.016, 5), paintColor, 'paint');
    // Gamba dietro e montante dello schienale: un tubo solo.
    body.add(
      tube(
        [
          [sx * 0.21, 0.01, -0.24],
          [sx * 0.17, 0.45, -0.17],
          [sx * 0.175, 0.68, -0.205],
          [sx * 0.16, 0.89, -0.25],
        ],
        0.017,
        8,
        4,
        0.3,
      ),
      paintColor,
      'paint',
    );
    body.add(rod([sx * 0.17, 0.445, -0.17], [sx * 0.17, 0.445, 0.17], 0.014, 5), paintColor, 'paint');
    body.add(rod([sx * 0.19, 0.18, -0.215], [sx * 0.19, 0.18, 0.19], 0.009, 4), paintColor, 'paint');
  }
  for (let k = 0; k < 4; k++)
    body.add(rbox(0.385, 0.02, 0.078, 0.008).translate(0, 0.466, -0.14 + k * 0.093), '#c0925f', 'wood');
  for (const [y, back] of [
    [0.73, -0.213],
    [0.855, -0.243],
  ] as const)
    body.add(rbox(0.355, 0.075, 0.018, 0.008).rotateX(-0.16).translate(0, y, back), '#c0925f', 'wood');
  shade.round(x, z, 0.42, 0.65);
}

/** Divano da esterno: struttura in legno, cuscini gonfi con il bordo, un cuscino buttato di traverso. */
function sofa({ body, fine, shade }: Sinks, x: number, z: number, w: number, d: number, back: number): void {
  const frame = frameAt(x, 0, z, back > 0 ? 0 : Math.PI);
  body.use(frame);
  fine.use(frame);
  const wood = '#8a5d38';
  for (const sx of [-w / 2 + 0.06, w / 2 - 0.06])
    for (const sz of [-d / 2 + 0.06, d / 2 - 0.06])
      body.add(rbox(0.07, 0.2, 0.07, 0.012).translate(sx, 0.1, sz), STEEL, 'metal');
  body.add(rbox(w, 0.09, d, 0.02).translate(0, 0.23, 0), wood, 'wood');
  body.add(rbox(0.07, 0.5, d, 0.018).translate(w / 2 - 0.035, 0.52, 0), wood, 'wood');
  for (const side of [-1, 1]) {
    for (const sx of [-w / 2 + 0.07, w / 2 - 0.09])
      body.add(rbox(0.07, 0.34, 0.07, 0.012).translate(sx, 0.44, side * (d / 2 - 0.05)), wood, 'wood');
    body.add(rbox(w, 0.045, 0.13, 0.018).translate(0, 0.63, side * (d / 2 - 0.065)), wood, 'wood');
    const half = d / 2 - 0.13;
    body.add(
      soft(w - 0.14, 0.17, half - 0.012, 0.065, 1).translate(-0.04, 0.36, side * (half / 2 + 0.004)),
      '#2b5573',
      'fabric',
    );
    body.add(
      soft(0.18, 0.4, half - 0.03, 0.08, 1)
        .rotateZ(-0.16)
        .translate(w / 2 - 0.19, 0.645, side * (half / 2 + 0.004)),
      '#2b5573',
      'fabric',
    );
    // Cordoncino sul bordo del cuscino.
    fine.add(
      rbox(0.008, 0.008, half - 0.11, 0.003).translate(-w / 2 + 0.035, 0.425, side * (half / 2 + 0.004)),
      '#7fb6cf',
      'fabric',
    );
  }
  body.add(
    soft(0.13, 0.32, 0.36, 0.064, 1)
      .rotateX(0.35)
      .rotateZ(-0.3)
      .translate(w / 2 - 0.3, 0.6, -d / 2 + 0.37),
    '#d98b2b',
    'fabric',
  );
  shade.rect(x, z, w + 0.4, d + 0.4, 0, 0.6);
}

export function buildSeating(sinks: Sinks): void {
  const { fine, glow } = sinks;
  // Sotto la pergola il sole non arriva quasi: il salotto ha solo le ombre di contatto.
  const lounge: Sinks = { ...sinks, body: fine };
  for (const [x, z] of layout.benches) bench(sinks, x, z);

  const [cx, cz] = layout.lounge.center;
  layout.tables.forEach(([x, z], i) => {
    const tx = cx + x;
    const tz = cz + z;
    table(lounge, tx, tz, i);
    cup(fine, tx + 0.22, 0.78, tz + 0.12, i % 2 ? '#e9e3d6' : C.cyan);
    for (let k = 0; k < 3; k++) {
      // Nessuna sedia è spinta sotto come le altre.
      const a = (k / 3) * Math.PI * 2 + i + Math.sin(i * 5 + k * 3) * 0.16;
      const r = 0.86 + Math.sin(i * 7 + k) * 0.07;
      const turned = a + Math.PI + Math.sin(i + k * 4) * 0.3;
      chair(lounge, tx + Math.sin(a) * r, tz + Math.cos(a) * r, turned, i % 2 ? '#c4761f' : '#2b6470');
    }
  });
  // Un portatile rimasto aperto su un tavolino.
  const [lx, lz] = layout.tables[1];
  const laptop = frameAt(cx + lx - 0.12, 0.78, cz + lz + 0.05, -0.5);
  fine.use(laptop);
  fine.add(rbox(0.36, 0.018, 0.25, 0.008).translate(0, 0.01, 0), ALU, 'metal');
  fine.add(rbox(0.3, 0.003, 0.12, 0.001).translate(0, 0.02, -0.03), RUBBER, 'paint');
  fine.add(
    rbox(0.36, 0.24, 0.012, 0.004).translate(0, 0.12, 0).rotateX(-0.28).translate(0, 0.012, -0.125),
    ALU,
    'metal',
  );
  lit(
    glow,
    laptop,
    rbox(0.32, 0.2, 0.002, 0.001).translate(0, 0.12, 0.008).rotateX(-0.28).translate(0, 0.012, -0.125),
    '#2a7fa0',
  );

  for (const [x, z, w, d] of layout.sofas) sofa(lounge, cx + x, cz + z, w, d, Math.sign(x));
}
