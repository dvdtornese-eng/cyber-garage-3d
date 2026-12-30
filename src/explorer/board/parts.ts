// Le parti con un nome: ognuna è costruita attorno alle sue piazzole, con l'origine sul piano della scheda.

import * as THREE from 'three';
import { softDisc } from '../kit';
import { component, type Pad, PACKAGES, type PartId, PITCH, S } from './layout';
import { chamferBox, extrude, gullWing, roundedRect, slab, solderCone, strip } from './shapes';
import { dieFloorplan, substrateArt } from './surface';
import {
  assemble,
  chip,
  EPOXY,
  foot,
  GOLD,
  labelAt,
  local,
  placer,
  type Shop,
  SOLDER,
  STEEL,
  TIN,
} from './workshop';

function processor(shop: Shop): THREE.Group {
  const { kit, high } = shop;
  // Il supporto verde con sotto le sfere di stagno.
  kit.add(chamferBox(1.7, 0.072, 1.7, 0.016), 0x145240, [0, 0.082, 0]);
  const ball = new THREE.SphereGeometry(0.03, high ? 8 : 6, high ? 6 : 4).scale(1, 0.82, 1);
  for (const pad of PACKAGES.bga.pads) kit.add(ball.clone(), SOLDER, [pad.x, 0.024, pad.z], 'metal');
  ball.dispose();
  shop.labels.push({ at: [0, 0.1192, 0], w: 1.66, d: 1.66, key: 'substrate', draw: substrateArt });
  // Il silicio, con la resina scura che lo blocca tutto attorno.
  kit.add(chamferBox(0.72, 0.016, 0.72, 0.006), 0x11140f, [0, 0.124, 0]);
  kit.add(chamferBox(0.64, 0.046, 0.64, 0.006), 0x2b3454, [0, 0.141, 0], 'metal');
  shop.labels.push({ at: [0, 0.1652, 0], w: 0.62, d: 0.62, key: 'die', draw: dieFloorplan });
  // Condensatorini sul supporto, tra il silicio e il bordo del coperchio.
  const cap = { ...component('C5'), pack: 'c0402' as const };
  for (let i = 0; i < 6; i++) {
    const along = (i - 2.5) * 0.14;
    for (const side of [-0.47, 0.47]) {
      chip(placer(kit, along, 0.118, side), cap, 0xa5805a);
      if (i > 0 && i < 5) chip(placer(kit, side, 0.118, along, 1), cap, 0xa5805a);
    }
  }
  const part = assemble(shop, 'processor');

  // Il coperchio di rame nichelato si solleva da solo nella vista esplosa e scopre il silicio.
  const ring = roundedRect(new THREE.Shape(), 1.48, 1.48, 0.09);
  ring.holes.push(roundedRect(new THREE.Path(), 1.14, 1.14, 0.05));
  kit.add(slab(ring, 0.058, 0.012), STEEL, [0, 0.119, 0], 'brushed');
  kit.add(
    slab(roundedRect(new THREE.Shape(), 1.46, 1.46, 0.09), 0.036, 0.012),
    STEEL,
    [0, 0.177, 0],
    'brushed',
  );
  kit.add(
    slab(roundedRect(new THREE.Shape(), 1.18, 1.18, 0.12), 0.064, 0.022),
    0xcdd1d6,
    [0, 0.208, 0],
    'brushed',
  );
  // Due tacche di riferimento e il segno del piedino 1.
  for (const x of [-0.66, 0.66]) kit.cylinder(0.035, 0.006, 0x70757c, [x, 0.214, 0], 'metal', 12);
  const corner = new THREE.Shape([
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.1, 0),
    new THREE.Vector2(0, 0.1),
  ]);
  kit.add(slab(corner, 0.004), GOLD, [-0.68, 0.213, 0.68], 'metal');
  labelAt(shop, 'SCHEDA X\nSX-100  A2\n2451  IT', 'rgba(52,56,64,0.92)', [0, 0.2735, 0], 0.86, 0.62);
  const lid = assemble(shop, 'coperchio');
  // In su e un poco indietro, così il silicio resta in vista.
  lid.userData.explode = [0, 1 * S, -0.55 * S];
  part.add(lid);
  return part;
}

function memory(shop: Shop): THREE.Group {
  const { kit } = shop;
  for (const ref of ['U2', 'U3']) {
    const [x, z] = local(component(ref));
    const place = placer(kit, x, 0, z);
    place(chamferBox(1.1, 0.105, 0.48, 0.024), EPOXY, [0, 0.066, 0]);
    place(new THREE.CylinderGeometry(0.038, 0.038, 0.004, 14), 0x0a0b0d, [-0.43, 0.119, 0.13]);
    for (const pad of PACKAGES.tsop.pads) {
      const side = pad.z > 0 ? 's' : 'n';
      const sign = Math.sign(pad.z);
      place(gullWing(0.14, 0.066, 0.016, 0.034, side), TIN, [pad.x, 0, sign * 0.238], 'metal');
      foot(place, pad.x, sign * 0.376, 0.038, side, 0.024);
    }
    labelAt(shop, 'SX MEM 4G\nK2449  IT', '#b4bac2', [x + 0.08, 0.1208, z], 0.78, 0.3);
  }
  return assemble(shop, 'memory');
}

function pins(shop: Shop): THREE.Group {
  const { kit } = shop;
  for (let column = 0; column < 17; column++) {
    // Un blocchetto per colonna: tra l'uno e l'altro restano le tacche di spezzatura.
    kit.add(chamferBox(PITCH - 0.004, 0.25, 0.505, 0.035), 0x17191e, [(column - 8) * PITCH, 0.127, 0]);
  }
  const tip = new THREE.ConeGeometry(0.0453, 0.055, 4, 1, true).rotateY(Math.PI / 4);
  for (const pad of PACKAGES.header.pads) {
    kit.add(chamferBox(0.064, 0.53, 0.064, 0.009), GOLD, [pad.x, 0.505, pad.z], 'metal');
    kit.add(tip.clone(), GOLD, [pad.x, 0.795, pad.z], 'metal');
    // Il tratto sotto, che passa dentro la scheda: si vede quando il connettore si sfila.
    kit.add(chamferBox(0.064, 0.17, 0.064, 0.009), GOLD, [pad.x, -0.075, pad.z], 'metal');
    kit.add(chamferBox(0.11, 0.006, 0.11, 0.002), 0x07080a, [pad.x, 0.253, pad.z]);
  }
  tip.dispose();
  return assemble(shop, 'pins');
}

function power(shop: Shop): THREE.Group {
  const { kit, high } = shop;
  const body = 0x1a1c21;
  // Fronte ad arco con la bocca vera: dentro c'è il perno.
  const front = roundedRect(new THREE.Shape(), 0.9, 0.76, [0.04, 0.04, 0.37, 0.37]);
  const mouth = new THREE.Path();
  mouth.absarc(0, 0.02, 0.265, 0, Math.PI * 2, true);
  front.holes.push(mouth);
  kit.add(extrude(front, 0.56, 0.022, high ? 20 : 10), body, [0, 0.4, -0.7], 'gloss');
  kit.add(chamferBox(0.9, 0.6, 0.86, 0.07), body, [0, 0.32, 0.27], 'gloss');
  // Sul retro: il tappo con la nervatura di chiusura.
  kit.add(chamferBox(0.66, 0.4, 0.03, 0.014), 0x2a2e36, [0, 0.34, 0.706]);
  kit.add(chamferBox(0.56, 0.13, 0.7, 0.04), 0x2a2e36, [0, 0.655, 0.26]);
  for (const x of [-0.19, 0.19]) kit.add(chamferBox(0.05, 0.03, 0.6, 0.012), body, [x, 0.73, 0.26], 'gloss');
  kit.add(new THREE.CylinderGeometry(0.27, 0.27, 0.02, 28).rotateX(Math.PI / 2), 0x040507, [0, 0.42, -0.16]);
  kit.add(
    new THREE.CylinderGeometry(0.085, 0.085, 0.46, 20).rotateX(Math.PI / 2),
    STEEL,
    [0, 0.42, -0.4],
    'metal',
  );
  kit.add(new THREE.SphereGeometry(0.085, 20, 8).scale(1, 1, 0.6), STEEL, [0, 0.42, -0.63], 'metal');
  kit.add(chamferBox(0.09, 0.03, 0.42, 0.008), STEEL, [0, 0.19, -0.42], 'metal');
  kit.add(new THREE.TorusGeometry(0.29, 0.022, 8, high ? 36 : 20), 0x2a2e36, [0, 0.42, -0.7]);
  // Linguette di lamiera piegata e le loro saldature.
  const tab = [
    [-0.02, 0.27],
    [0.035, 0.25],
    [0.045, 0.2],
    [0.045, -0.12],
  ] as const;
  kit.add(strip(tab, 0.028, 0.26, 's'), TIN, [0, 0, 0.71], 'metal');
  kit.add(strip(tab, 0.028, 0.26, 'e'), TIN, [0.445, 0, 0.3], 'metal');
  for (const [x, z] of [
    [0, 0.74],
    [0.49, 0.3],
  ] as const) {
    kit.add(solderCone(0.1, 0.085, 16), SOLDER, [x, 0, z], 'metal');
  }
  return assemble(shop, 'power');
}

function regulator(shop: Shop): THREE.Group {
  const { kit, high } = shop;
  const u5 = placer(kit, 0, 0, 0);
  u5(chamferBox(0.65, 0.155, 0.35, 0.032), EPOXY, [0, 0.096, 0]);
  for (const pad of PACKAGES.sot223.pads) {
    const tab = pad.z < 0;
    const width = tab ? 0.3 : 0.075;
    u5(gullWing(0.21, 0.09, 0.028, width, tab ? 'n' : 's'), TIN, [pad.x, 0, tab ? -0.172 : 0.172], 'metal');
    foot(u5, pad.x, tab ? -0.38 : 0.38, width + 0.01, tab ? 'n' : 's', 0.035);
  }
  labelAt(shop, 'SX33\n2450 A', '#b9bfc6', [0, 0.175, 0], 0.48, 0.24);

  const around = high ? 40 : 18;
  for (const ref of ['C1', 'C2']) {
    const [x, z] = local(component(ref));
    const place = placer(kit, x, 0, z);
    place(chamferBox(0.66, 0.075, 0.66, 0.02), 0x14161a, [0, 0.045, 0]);
    for (const side of ['w', 'e'] as const) {
      const sign = side === 'w' ? -1 : 1;
      place(
        strip(
          [
            [0, 0.035],
            [0.05, 0.014],
            [0.13, 0.014],
          ],
          0.024,
          0.1,
          side,
        ),
        TIN,
        [sign * 0.32, 0, 0],
        'metal',
      );
      foot(place, sign * 0.445, 0, 0.11, side, 0.035);
    }
    // Guaina termoretratta, con la strozzatura in basso.
    kit.lathe(
      [
        [0.27, 0.08],
        [0.312, 0.1],
        [0.312, 0.14],
        [0.29, 0.165],
        [0.312, 0.19],
        [0.312, 0.71],
        [0.303, 0.738],
        [0.272, 0.752],
      ],
      0x1b2c58,
      [x, 0, z],
      'gloss',
      around,
    );
    // Testa di alluminio incassata, con il bordo rullato e le incisioni di sfogo.
    kit.lathe(
      [
        [0.272, 0.752],
        [0.258, 0.762],
        [0.243, 0.754],
        [0.238, 0.738],
        [0, 0.738],
      ],
      0xd9dde1,
      [x, 0, z],
      'brushed',
      around,
    );
    // Due incisioni a croce, sottili: se il condensatore cede, si apre lì.
    for (const angle of [0.55, 0.55 + Math.PI / 2]) {
      kit.add(chamferBox(0.4, 0.004, 0.012, 0.001).rotateY(angle), 0x8a9098, [x, 0.739, z], 'metal');
    }
    // La fascia chiara con i segni del polo negativo.
    kit.add(
      new THREE.CylinderGeometry(0.314, 0.314, 0.52, 10, 1, true, -0.1, 0.95),
      0xc6cbd6,
      [x, 0.45, z],
      'gloss',
    );
    for (const y of [0.3, 0.45, 0.6]) {
      const minus = chamferBox(0.1, 0.028, 0.006, 0.002).translate(0, 0, 0.315).rotateY(0.375);
      kit.add(minus, 0x1b2c58, [x, y, z], 'gloss');
    }
  }
  return assemble(shop, 'regulator');
}

function dataPort(shop: Shop): THREE.Group {
  const { kit } = shop;
  const height = 0.72;
  const y = 0.02 + height / 2;
  /** Sezione del guscio (larghezza lungo Z, altezza Y) estrusa lungo X, a partire da `x`. */
  const sleeve = (grow: number, depth: number, x: number) => {
    const shape = roundedRect(new THREE.Shape(), 1.2 + grow, height + grow, 0.08);
    shape.holes.push(roundedRect(new THREE.Path(), 1.1, height - 0.1, 0.045));
    kit.add(extrude(shape, depth, 0.012).rotateY(Math.PI / 2), STEEL, [x, y, 0], 'solder');
  };
  // Guscio di lamiera piegata, vuoto, con la bocca leggermente svasata.
  sleeve(0, 1.12, -0.56);
  sleeve(0.05, 0.05, -0.578);
  kit.add(chamferBox(0.05, height - 0.02, 1.18, 0.012), STEEL, [0.555, y, 0], 'solder');
  // Sui fianchi: nervature stampate e le finestrelle di aggancio.
  for (const side of [-0.6, 0.6]) {
    for (const [x, at, w] of [
      [-0.08, 0.6, 0.66],
      [-0.08, 0.16, 0.66],
    ] as const) {
      kit.add(chamferBox(w, 0.035, 0.022, 0.01), STEEL, [x, at, side], 'metal');
    }
    kit.add(chamferBox(0.2, 0.17, 0.008, 0.003), 0x0b0c10, [-0.22, y, side]);
    kit.add(chamferBox(0.13, 0.08, 0.02, 0.008), STEEL, [-0.19, y, side], 'metal');
  }
  kit.add(chamferBox(0.36, height - 0.12, 1.08, 0.02), 0x22262e, [0.34, y, 0]);
  // La linguetta con i quattro contatti dorati.
  kit.add(chamferBox(0.78, 0.14, 0.8, 0.025), 0xd8d4c6, [-0.14, 0.3, 0]);
  for (const z of [-0.27, -0.09, 0.09, 0.27]) {
    kit.add(chamferBox(0.56, 0.014, 0.085, 0.004), GOLD, [-0.22, 0.375, z], 'metal');
  }
  // Sopra: finestrelle di aggancio con la molletta, e la giunzione a incastro.
  const roof = 0.02 + height;
  for (const z of [-0.29, 0.29]) {
    kit.add(chamferBox(0.3, 0.008, 0.19, 0.002), 0x0b0c10, [-0.14, roof + 0.001, z]);
    kit.add(
      strip(
        [
          [0, 0.002],
          [0.1, 0.022],
          [0.22, 0.018],
        ],
        0.012,
        0.11,
        'w',
      ),
      STEEL,
      [-0.01, roof + 0.002, z],
      'brushed',
    );
  }
  for (const [x, z, w] of [
    [-0.36, 0, 0.42],
    [0.34, 0, 0.42],
    [-0.01, 0.028, 0.3],
  ] as const) {
    kit.add(chamferBox(w, 0.004, 0.012, 0.001), 0x454a52, [x, roof + 0.001, z], 'metal');
  }
  for (const pad of PACKAGES.port.pads as readonly Pad[]) {
    if (pad.hole) {
      // Alette di massa che entrano nella scheda.
      kit.add(chamferBox(0.2, 0.34, 0.036, 0.01), STEEL, [pad.x, 0.09, Math.sign(pad.z) * 0.62], 'solder');
      kit.add(solderCone(0.11, 0.09, 16).scale(1.25, 1, 0.8), SOLDER, [pad.x, 0, pad.z], 'metal');
    } else {
      kit.add(gullWing(0.19, 0.16, 0.022, 0.05, 'e'), GOLD, [0.575, 0, pad.z], 'metal');
      foot(placer(kit, 0, 0, 0), 0.758, pad.z, 0.056, 'e', 0.028);
    }
  }
  return assemble(shop, 'data-port');
}

function clock(shop: Shop): THREE.Group {
  const { kit, high } = shop;
  const stadium = (w: number, d: number) => roundedRect(new THREE.Shape(), w, d, d / 2 - 0.004);
  kit.add(chamferBox(1.1, 0.062, 0.48, 0.02), 0x17191e, [0, 0.034, 0]);
  kit.add(slab(stadium(1.07, 0.455), 0.036, 0.008, 16), STEEL, [0, 0.065, 0], 'metal');
  // Il barattolo sigillato: due smussi sovrapposti fanno il bordo tondo.
  kit.add(slab(stadium(0.99, 0.385), 0.25, 0.03, high ? 18 : 8), 0xd3d7db, [0, 0.096, 0], 'brushed');
  kit.add(slab(stadium(0.94, 0.335), 0.046, 0.026, high ? 18 : 8), 0xd3d7db, [0, 0.328, 0], 'brushed');
  for (const side of ['w', 'e'] as const) {
    const sign = side === 'w' ? -1 : 1;
    kit.add(gullWing(0.14, 0.05, 0.028, 0.13, side), TIN, [sign * 0.548, 0, 0], 'metal');
    foot(placer(kit, 0, 0, 0), sign * 0.686, 0, 0.14, side, 0.04);
  }
  labelAt(shop, '16.000\nSX 2450', '#3b4049', [0, 0.3755, 0], 0.6, 0.26);
  return assemble(shop, 'clock');
}

function statusLight(shop: Shop): THREE.Group {
  const { kit, high } = shop;
  kit.add(chamferBox(0.36, 0.085, 0.3, 0.014), 0xf1f2ee, [0, 0.05, 0]);
  const cup = roundedRect(new THREE.Shape(), 0.34, 0.28, 0.03);
  const hole = new THREE.Path();
  hole.absarc(0, 0, 0.118, 0, Math.PI * 2, true);
  cup.holes.push(hole);
  kit.add(slab(cup, 0.034, 0.006, 20), 0xf1f2ee, [0, 0.092, 0]);
  const around = high ? 28 : 14;
  kit.add(
    new THREE.SphereGeometry(0.115, around, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.7, 1),
    0x2ee870,
    [0, 0.095, 0],
    'glow',
  );
  kit.add(
    new THREE.SphereGeometry(0.06, around, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1),
    0xd5ffe2,
    [0, 0.148, 0],
    'glow',
  );
  for (const side of [-1, 1]) {
    kit.add(chamferBox(0.075, 0.055, 0.22, 0.012), TIN, [side * 0.198, 0.028, 0], 'metal');
    foot(placer(kit, 0, 0, 0), side * 0.232, 0, 0.2, side < 0 ? 'w' : 'e', 0.042);
  }
  const mark = new THREE.Shape([
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.07, 0),
    new THREE.Vector2(0, 0.07),
  ]);
  kit.add(slab(mark, 0.004), 0x1f8f55, [-0.165, 0.126, 0.135]);
  const part = assemble(shop, 'status-light');
  // Alone di luce: la spia si riconosce anche da lontano.
  const halo = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15 * S, 1.15 * S).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: softDisc(0x35ff85),
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  halo.position.y = 0.135 * S;
  halo.raycast = () => {};
  part.add(halo);
  return part;
}

function button(shop: Shop): THREE.Group {
  const { kit, high } = shop;
  const around = high ? 36 : 18;
  kit.add(chamferBox(0.8, 0.16, 0.8, 0.035), 0x17191e, [0, 0.092, 0]);
  // La piastra di acciaio stampato, con quattro borchie e le linguette ripiegate.
  const plate = roundedRect(new THREE.Shape(), 0.77, 0.77, 0.06);
  const hole = new THREE.Path();
  hole.absarc(0, 0, 0.262, 0, Math.PI * 2, true);
  plate.holes.push(hole);
  kit.add(slab(plate, 0.042, 0.01, high ? 24 : 12), STEEL, [0, 0.17, 0], 'brushed');
  for (const x of [-0.27, 0.27]) {
    for (const z of [-0.27, 0.27]) {
      kit.lathe(
        [
          [0.062, 0],
          [0.05, 0.022],
          [0.03, 0.032],
          [0, 0.035],
        ],
        0x2a2d33,
        [x, 0.21, z],
        'matte',
        16,
      );
    }
  }
  for (const z of [-0.393, 0.393])
    kit.add(chamferBox(0.26, 0.13, 0.026, 0.008), STEEL, [0, 0.14, z], 'brushed');
  kit.lathe(
    [
      [0.255, 0.17],
      [0.248, 0.245],
      [0.222, 0.262],
      [0.205, 0.245],
    ],
    0x17191e,
    [0, 0, 0],
    'matte',
    around,
  );
  kit.lathe(
    [
      [0.198, 0.2],
      [0.198, 0.392],
      [0.182, 0.418],
      [0.12, 0.428],
      [0, 0.414],
    ],
    0xc4213a,
    [0, 0, 0],
    'gloss',
    around,
  );
  const place = placer(kit, 0, 0, 0);
  for (const pad of PACKAGES.switch.pads) {
    const side = pad.x < 0 ? 'w' : 'e';
    const sign = Math.sign(pad.x);
    place(gullWing(0.13, 0.09, 0.028, 0.085, side), TIN, [sign * 0.398, 0, pad.z], 'metal');
    foot(place, sign * 0.524, pad.z, 0.095, side, 0.035);
  }
  return assemble(shop, 'button');
}

export const NAMED: Record<Exclude<PartId, 'base'>, (shop: Shop) => THREE.Group> = {
  processor,
  memory,
  pins,
  power,
  regulator,
  'data-port': dataPort,
  clock,
  'status-light': statusLight,
  button,
};
