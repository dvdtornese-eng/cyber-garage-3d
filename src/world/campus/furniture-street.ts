// Lampioni, muretti, terra delle fioriere e basamento del globo.

import { CircleGeometry, CylinderGeometry, LatheGeometry, TorusGeometry, Vector2 } from 'three';
import { layout } from '../../content/areas/campus';
import { ALU, RUBBER, STEEL, bolt, cyl, frameAt, lit, rbox, rod, tube, type Sinks } from './furniture-kit';
import { block } from './ground';
import { C } from './kit';

/** Lampione: montante 12 × 12 cm alto 4,5 m, testa piatta a LED verso il viale, sensore e sportello. */
function lamp({ glow, body, fine, shade }: Sinks, x: number, z: number): void {
  const inward = -Math.sign(x);
  const frame = frameAt(x, 0, z, inward > 0 ? 0 : Math.PI);
  // In coordinate proprie il viale sta verso +X.
  body.use(frame);
  fine.use(frame);
  fine.add(rbox(0.3, 0.03, 0.3, 0.008).translate(0, 0.015, 0), STEEL, 'metal');
  for (const sx of [-0.11, 0.11])
    for (const sz of [-0.11, 0.11]) {
      fine.add(new CircleGeometry(0.026, 6).rotateX(-Math.PI / 2).translate(sx, 0.036, sz), ALU, 'metal');
      fine.add(bolt(0.017).translate(sx, 0.043, sz), STEEL, 'metal');
    }
  fine.add(rbox(0.16, 0.14, 0.16, 0.01).translate(0, 0.1, 0), STEEL, 'metal');
  body.add(rbox(0.12, 4.36, 0.12, 0.014).translate(0, 2.33, 0), ALU, 'metal');
  // Sportello d'ispezione, sul lato di chi arriva (+Z o −Z secondo la fila).
  for (const side of [-1, 1]) {
    fine.add(rbox(0.082, 0.36, 0.006, 0.003).translate(0, 0.62, side * 0.062), STEEL, 'metal');
    fine.add(rbox(0.068, 0.345, 0.008, 0.003).translate(0, 0.62, side * 0.063), ALU, 'metal');
    for (const y of [0.47, 0.77])
      fine.add(
        bolt(0.009)
          .rotateX(Math.PI / 2)
          .translate(0, y, side * 0.069),
        STEEL,
        'metal',
      );
    fine.add(rbox(0.026, 0.007, 0.004, 0.001).translate(0, 0.62, side * 0.069), RUBBER, 'paint');
  }
  // Testa piatta: braccio corto, scocca sottile, dissipatore a lamelle.
  body.add(rbox(0.2, 0.05, 0.08, 0.012).translate(0.15, 4.46, 0), STEEL, 'metal');
  body.add(rbox(0.56, 0.065, 0.24, 0.02).translate(0.47, 4.485, 0), STEEL, 'metal');
  for (let i = 0; i < 7; i++)
    fine.add(rbox(0.018, 0.022, 0.18, 0.003).translate(0.28 + i * 0.062, 4.528, 0), ALU, 'metal');
  lit(glow, frame, rbox(0.42, 0.01, 0.17, 0.003).translate(0.49, 4.45, 0), '#fff0cc');
  // Sensore di presenza sotto il braccio e tappo in cima.
  fine.add(cyl(0.035, 0.045, 0.05, 8).translate(0.14, 4.41, 0), '#e4e8ec', 'paint');
  fine.add(cyl(0.02, 0.014, 0.02, 6).translate(0.14, 4.378, 0), RUBBER, 'paint');
  fine.add(rbox(0.13, 0.03, 0.13, 0.008).translate(0, 4.525, 0), STEEL, 'metal');
  // Spia di rete: piccola e ciano.
  lit(glow, frame, rbox(0.006, 0.09, 0.02, 0.002).translate(0.062, 3.55, 0), C.cyan);
  shade.round(x, z, 0.42, 0.6);
}

/** Fioriera: la vasca in corten la fa `vegetation.ts`; qui la terra e l'ombra al piede. */
function planter({ solid, shade }: Sinks, x: number, z: number, w: number, d: number): void {
  solid.slab(w - 0.14, d - 0.14, 0.22, 0.04, C.soil, x, 0.53, z);
  shade.rect(x, z, w + 0.55, d + 0.55, 0, 0.6);
}

/** Muretto a sedere: conci di pietra con la fuga, copertina sporgente. */
function wall({ body, shade }: Sinks, x: number, z: number, w: number, d: number): void {
  const blocks = Math.round(d / 1.6);
  const step = d / blocks;
  body.use();
  for (let i = 0; i < blocks; i++) {
    const at = z - d / 2 + step * (i + 0.5);
    body.add(block(w - 0.1, step - 0.02, 0.01, 0.53, 0.018).translate(x, 0, at), C.stone);
    body.add(block(w + 0.03, step - 0.012, 0.555, 0.645, 0.022).translate(x, 0, at), C.trim);
  }
  shade.rect(x, z, w + 0.45, d + 0.45, 0, 0.55);
}

/** Basamento del globo: gradino di pietra, corpo in metallo con griglie, lenti di proiezione e cavi. */
function globeBase({ solid, glow, body, fine, shade }: Sinks): void {
  const [gx, gz] = layout.globe;
  const frame = frameAt(gx, 0, gz);
  body.use(frame);
  fine.use(frame);
  const lathe = (profile: readonly (readonly [number, number])[], segments = 28) =>
    new LatheGeometry(
      profile.map(([r, y]) => new Vector2(r, y)),
      segments,
    );
  solid.add(
    lathe([
      [3, 0],
      [2.99, 0.24],
      [2.93, 0.3],
      [2.2, 0.3],
    ]),
    C.stone,
    gx,
    0,
    gz,
  );
  body.add(
    lathe([
      [2.2, 0.3],
      [2.18, 0.36],
      [2.1, 0.38],
      [2.04, 0.66],
      [1.98, 0.72],
      [1.3, 0.74],
      [1.2, 0.8],
      [0.86, 1.14],
      [0.9, 1.2],
      [0.86, 1.28],
      [0.3, 1.32],
      [0, 1.32],
    ]),
    STEEL,
    'metal',
  );
  // Griglie di aerazione: otto bocchette con le lamelle.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    body.use(frameAt(gx, 0, gz, a));
    fine.use(frameAt(gx, 0, gz, a));
    fine.add(rbox(0.62, 0.22, 0.04, 0.012).translate(0, 0.51, 2.07), RUBBER, 'paint');
    for (let k = 0; k < 4; k++)
      fine.add(
        rbox(0.56, 0.014, 0.022, 0.004)
          .rotateX(0.5)
          .translate(0, 0.442 + k * 0.045, 2.095),
        ALU,
        'metal',
      );
    for (const sx of [-0.34, 0.34])
      fine.add(
        bolt(0.018)
          .rotateX(Math.PI / 2)
          .translate(sx, 0.51, 2.09),
        ALU,
        'metal',
      );
  }
  // Lenti di proiezione: barilotto, ghiera e vetro acceso, puntati verso il globo.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const lens = frameAt(gx, 0, gz, a);
    body.use(lens);
    fine.use(lens);
    const aim = <T extends { rotateX(angle: number): T; translate(x: number, y: number, z: number): T }>(
      geometry: T,
      lift: number,
    ): T => geometry.translate(0, lift, 0).rotateX(-0.55).translate(0, 0.86, 1.55);
    fine.add(rbox(0.2, 0.08, 0.2, 0.02).translate(0, 0.78, 1.55), RUBBER, 'paint');
    fine.add(aim(cyl(0.11, 0.13, 0.16, 9), 0), ALU, 'metal');
    fine.add(aim(new TorusGeometry(0.095, 0.018, 4, 10).rotateX(Math.PI / 2), 0.085), RUBBER, 'paint');
    lit(glow, lens, aim(cyl(0.05, 0.075, 0.02, 8), 0.085), '#8fe8ff');
    fine.add(
      tube(
        [
          [0.08, 0.77, 1.62],
          [0.16, 0.73, 1.82],
          [0.2, 0.66, 2.08],
          [0.22, 0.34, 2.18],
        ],
        0.016,
        7,
        4,
        0.5,
      ),
      RUBBER,
      'paint',
    );
  }
  // Due cavi di alimentazione fino al pozzetto nel pavimento, sotto un coperchio.
  body.use(frame);
  fine.use(frame);
  for (const offset of [0, 0.07])
    fine.add(
      tube(
        [
          [1.9 + offset, 0.36, 0.7],
          [2.5 + offset, 0.33, 1.0],
          [3.05 + offset, 0.2, 1.3],
          [3.3 + offset, 0.035, 1.5],
          [3.55, 0.03, 1.9 + offset],
        ],
        0.022,
        14,
        4,
        0.5,
      ),
      RUBBER,
      'paint',
    );
  fine.add(rbox(0.42, 0.04, 0.32, 0.012).translate(3.58, 0.04, 2.02), STEEL, 'metal');
  for (const sx of [-0.17, 0.17]) fine.add(bolt(0.016).translate(3.58 + sx, 0.066, 2.02), ALU, 'metal');
  glow.add(new TorusGeometry(2.02, 0.018, 3, 48).rotateX(Math.PI / 2), C.cyan, gx, 0.73, gz);
  glow.add(new TorusGeometry(0.89, 0.016, 3, 28).rotateX(Math.PI / 2), C.cyan, gx, 1.2, gz);
  // Montanti radiali sottili fra le lenti.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3 + Math.PI / 6;
    fine.add(
      rod(
        [Math.sin(a) * 1.95, 0.73, Math.cos(a) * 1.95],
        [Math.sin(a) * 1.3, 0.76, Math.cos(a) * 1.3],
        0.012,
      ),
      ALU,
      'metal',
    );
  }
  shade.round(gx, gz, 3.7, 0.55);
}

function bollard({ body, glow, shade }: Sinks, x: number, z: number): void {
  body.use(frameAt(x, 0, z, 0));
  body.add(cyl(0.09, 0.1, 0.78, 10).translate(0, 0.39, 0), STEEL, 'metal');
  body.add(cyl(0.11, 0.11, 0.05, 10).translate(0, 0.89, 0), ALU, 'metal');
  glow.add(new CylinderGeometry(0.085, 0.085, 0.08, 10), '#ffe2b0', x, 0.825, z);
  shade.round(x, z, 0.3, 0.5);
}

export function buildStreet(sinks: Sinks): void {
  // I due davanti all'arrivo sono paletti bassi: lasciano libera l'inquadratura.
  for (const [x, z] of layout.posts)
    if (z < 12) lamp(sinks, x, z);
    else if (x > 0) bollard(sinks, x, z);
  // Bassi: basta l'ombra di contatto, senza pagare il secondo disegno per quella del sole.
  const low: Sinks = { ...sinks, body: sinks.fine };
  for (const [x, z, w, d] of layout.planters) planter(sinks, x, z, w, d);
  for (const [x, z, w, d] of layout.walls) wall(low, x, z, w, d);
  globeBase(sinks);
}
