// Le cose sul banco di «Decidi», oltre al vaso: il gancio con il suo carico, i modellini del lampione davanti al
// ventilatore, lo zaino con i suoi indizi. Ognuna reagisce alla scelta; `pose` non crea nulla.

import * as THREE from 'three';
import { createKit, type Detail, type Kit, type Vec } from '../../explorer/kit';

export interface Prop {
  group: THREE.Group;
  /**
   * `mood`: 'start' o la scelta fatta. `amount`: quanto è avanzata la reazione, da 0 a 1.
   * `time`: secondi, per ciò che continua a muoversi. `latest`: l'ultima cosa letta.
   */
  pose(mood: string, amount: number, time: number, latest: string): void;
}

const ease = (u: number) => u * u * (3 - 2 * u);
const part = (u: number, from: number, to: number) => Math.min(1, Math.max(0, (u - from) / (to - from)));
const mix = (a: number, b: number, u: number) => a + (b - a) * u;

function build(detail: Detail, draw: (kit: Kit) => void): THREE.Group {
  const kit = createKit(1, detail);
  draw(kit);
  return kit.build('cosa');
}

const STEEL = 0xc9ced4;
const DARK = 0x2b303c;
const STRING = 0x241a10;

/** L'asola per appendere: l'origine del pezzo è il suo punto più alto. */
const loop = (kit: Kit, drop: number) =>
  kit.tube(
    [
      [-0.07, -drop, 0],
      [-0.03, -0.02, 0],
      [0.03, -0.02, 0],
      [0.07, -drop, 0],
    ],
    0.009,
    STRING,
    'rubber',
  );

/** Il porta-niente: un gancio avvitato a un montante, e tre cose da appenderci. */
export function createHook(detail: Detail): Prop {
  const group = new THREE.Group();
  const POST = -1.6;
  const HIGH = 1.5;
  group.add(
    build(detail, (kit) => {
      kit.box([0.8, 0.14, 0.6], 0x7a4c26, [POST, 0.07, -0.1], 'matte', 0.04);
      kit.box([0.26, 1.75, 0.26], 0x9a6a38, [POST, 0.95, -0.1], 'matte', 0.03);
    }),
  );

  const hook = build(detail, (kit) => {
    kit.box([0.05, 0.26, 0.18], STEEL, [0.02, 0, 0], 'metal', 0.01);
    for (const y of [-0.08, 0.08]) kit.box([0.03, 0.04, 0.04], DARK, [0.055, y, 0], 'metal', 0.01);
    kit.tube(
      [
        [0.03, 0, 0],
        [0.5, 0, 0],
        [0.68, -0.01, 0],
        [0.72, -0.1, 0],
        [0.66, -0.16, 0],
        [0.6, -0.1, 0],
      ],
      0.032,
      STEEL,
      'metal',
    );
  });
  const hookX = POST + 0.13;
  /** Dove si appende, rispetto alla vite del gancio. */
  const TIP: readonly [number, number] = [0.66, -0.15];
  group.add(hook);

  const cap = build(detail, (kit) => {
    loop(kit, 0.12);
    kit.lathe(
      [
        [0.27, 0],
        [0.26, 0.09],
        [0.17, 0.2],
        [0, 0.23],
      ],
      0xc8412f,
      [0, -0.35, 0],
      'matte',
      28,
    );
    kit.box([0.24, 0.025, 0.2], 0x8f2c20, [0.22, -0.34, 0], 'matte', 0.01);
    kit.box([0.26, 0.012, 0.05], 0xffb21e, [0, -0.09, 0], 'gloss', 0.004);
  });
  const can = build(detail, (kit) => {
    loop(kit, 0.1);
    kit.cylinder(0.17, 0.44, STEEL, [0, -0.32, 0], 'metal', 28);
    kit.cylinder(0.174, 0.24, 0x2f7d5b, [0, -0.32, 0], 'gloss', 28);
    kit.cylinder(0.15, 0.015, 0x8d949c, [0, -0.095, 0], 'metal', 28);
  });
  const tools = build(detail, (kit) => {
    loop(kit, 0.16);
    kit.box([0.5, 0.06, 0.16], 0x4a4038, [0, -0.18, 0], 'rubber', 0.02);
    // Martello, chiave e pinze legati insieme.
    kit.box([0.08, 0.5, 0.08], 0x9a6a38, [-0.15, -0.45, 0], 'matte', 0.02);
    kit.box([0.28, 0.14, 0.14], DARK, [-0.15, -0.72, 0], 'metal', 0.03);
    kit.box([0.07, 0.52, 0.04], STEEL, [0.04, -0.47, 0.02], 'brushed', 0.01);
    kit.box([0.17, 0.12, 0.04], STEEL, [0.04, -0.76, 0.02], 'brushed', 0.02);
    for (const side of [-1, 1]) {
      kit.box([0.05, 0.3, 0.06], 0xe8740c, [0.2 + side * 0.04, -0.36, 0], 'gloss', 0.02);
      kit.box([0.035, 0.22, 0.04], STEEL, [0.2 + side * 0.02, -0.6, 0], 'metal', 0.01);
    }
  });
  /** Dove stanno in attesa, davanti, e quanto sono alti: appoggiati sul tappetino. */
  const loads = [
    { id: 'cap', object: cap, rest: -1.55, tall: 0.36 },
    { id: 'can', object: can, rest: -0.85, tall: 0.54 },
    { id: 'tools', object: tools, rest: -0.1, tall: 0.83 },
  ];
  for (const load of loads) group.add(load.object);

  return {
    group,
    pose(mood, amount) {
      const hung = part(amount, 0, 0.4);
      const after = part(amount, 0.4, 1);
      // La lattina piega il gancio; gli attrezzi lo strappano dal montante.
      const bend =
        mood === 'can' ? 0.6 * ease(after) : mood === 'tools' ? 1.35 * ease(part(after, 0, 0.6)) : 0;
      const fall = mood === 'tools' ? part(after, 0.2, 1) ** 2 : 0;
      hook.position.set(hookX + fall * 0.25, mix(HIGH, 0.08, fall), -0.1 + fall * 0.25);
      // A terra resta coricato.
      hook.rotation.set((-Math.PI / 2) * fall, 0, -bend * (1 - fall));
      const tipX = hook.position.x + TIP[0] * Math.cos(bend) + TIP[1] * Math.sin(bend);
      const tipY = hook.position.y - TIP[0] * Math.sin(bend) + TIP[1] * Math.cos(bend);
      for (const load of loads) {
        const chosen = load.id === mood;
        const u = chosen ? ease(hung) : 0;
        const o = load.object;
        o.position.set(
          mix(load.rest, tipX, u),
          mix(load.tall, tipY, u) + Math.sin(u * Math.PI) * 0.35,
          mix(0.85, -0.1, u),
        );
        // Il berretto regge: un dondolio che si spegne.
        o.rotation.z = chosen && mood === 'cap' ? Math.sin(after * Math.PI * 4) * 0.2 * (1 - after) : 0;
        o.rotation.x = 0;
        if (chosen && mood === 'tools') {
          // Cadono e restano coricati sul tappetino.
          o.position.set(
            mix(o.position.x, -0.35, fall),
            mix(o.position.y, 0.1, fall),
            mix(o.position.z, 0.15, fall),
          );
          o.rotation.set((-Math.PI / 2) * fall, 0, 0.35 * fall);
        }
      }
    },
  };
}

/** Un pannello con la sua cella blu, inclinato. */
function panel(kit: Kit, width: number, at: Vec): void {
  const [x, y, z] = at;
  kit.box([width, 0.035, 0.34], STEEL, at, 'metal', 0.008);
  kit.box([width - 0.05, 0.012, 0.29], 0x17406b, [x, y + 0.022, z], 'gloss', 0.004);
}

/** I tre disegni in piccolo, e il ventilatore che fa il vento della sera. */
export function createLampModels(detail: Detail): Prop {
  const group = new THREE.Group();
  /** Ogni modello ruota attorno al bordo della base verso cui il vento lo spinge. */
  const model = (radius: number, thick: number, base: THREE.Group) => {
    const pivot = new THREE.Group();
    const body = new THREE.Group();
    body.position.set(-radius, 0, 0);
    body.add(base);
    // Prima la direzione, poi l'inclinazione: si cade in avanti, non dentro lo schermo.
    pivot.rotation.order = 'YXZ';
    pivot.add(body);
    group.add(pivot);
    return { pivot, body, radius, thick };
  };

  const head = (top: THREE.Group, panels: number) => {
    const cap = build(detail, (kit) => {
      kit.box([0.24, 0.07, 0.16], DARK, [0, 0.03, 0], 'gloss', 0.02);
      kit.box([0.2, 0.012, 0.12], 0xfff2c4, [0, -0.01, 0], 'glow', 0);
      for (let i = 0; i < panels; i++) panel(kit, panels > 1 ? 0.36 : 0.46, [0, 0.16 + i * 0.16, -0.02]);
      if (panels > 1) kit.cylinder(0.012, panels * 0.16, DARK, [0, panels * 0.08, -0.02], 'gloss', 8);
    });
    top.add(cap);
  };

  const tall = model(
    0.11,
    0.035,
    build(detail, (kit) => {
      kit.cylinder(0.11, 0.06, 0x5b6270, [0, 0.03, 0], 'brushed', 28);
      kit.cylinder(0.035, 1.5, DARK, [0, 0.81, 0], 'gloss', 14);
    }),
  );
  const wide = model(
    0.34,
    0.045,
    build(detail, (kit) => {
      kit.cylinder(0.34, 0.16, 0x5b6270, [0, 0.08, 0], 'brushed', 32);
      kit.cylinder(0.045, 1.1, DARK, [0, 0.71, 0], 'gloss', 14);
    }),
  );
  const thin = model(
    0.2,
    0.018,
    build(detail, (kit) => kit.cylinder(0.2, 0.08, 0x5b6270, [0, 0.04, 0], 'brushed', 28)),
  );
  const topOf = (body: THREE.Group, y: number, panels: number, tilt: number) => {
    const top = new THREE.Group();
    top.position.y = y;
    top.rotation.z = tilt;
    head(top, panels);
    body.add(top);
    return top;
  };
  topOf(tall.body, 1.57, 1, 0);
  topOf(wide.body, 1.27, 1, 0);
  // Il palo sottile è fatto a tratti, così si può flettere come una canna.
  const joints: THREE.Group[] = [];
  let last: THREE.Group = thin.body;
  for (let i = 0; i < 6; i++) {
    const joint = new THREE.Group();
    joint.position.y = i ? 0.22 : 0.08;
    joint.add(build(detail, (kit) => kit.cylinder(0.018, 0.23, DARK, [0, 0.11, 0], 'gloss', 10)));
    last.add(joint);
    joints.push(joint);
    last = joint;
  }
  topOf(last, 0.22, 3, 0);

  const FAN = -2.3;
  group.add(
    build(detail, (kit) => {
      kit.cylinder(0.22, 0.07, DARK, [FAN, 0.035, 0], 'gloss', 28);
      kit.cylinder(0.035, 1.05, STEEL, [FAN, 0.57, 0], 'metal', 12);
      kit.box([0.22, 0.2, 0.2], 0xe8740c, [FAN, 1.15, 0], 'gloss', 0.06);
    }),
  );
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.34, 0.018, 8, 40).rotateY(Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: STEEL, metalness: 0.9, roughness: 0.3 }),
  );
  ring.position.set(FAN + 0.14, 1.15, 0);
  const blades = build(detail, (kit) => kit.cylinder(0.06, 0.08, DARK, [0, 0, 0], 'gloss', 16));
  blades.position.copy(ring.position);
  const blade = new THREE.BoxGeometry(0.015, 0.26, 0.13).translate(0, 0.17, 0);
  const paint = new THREE.MeshStandardMaterial({ color: 0x6fa9c9, roughness: 0.35 });
  for (let i = 0; i < 3; i++) {
    const wing = new THREE.Mesh(blade, paint);
    wing.rotation.x = (i * Math.PI * 2) / 3;
    wing.castShadow = true;
    blades.add(wing);
  }
  group.add(ring, blades);

  const models = [
    { id: 'tall', ...tall, rest: -1.6 },
    { id: 'wide', ...wide, rest: -0.9 },
    { id: 'thin', ...thin, rest: -0.2 },
  ];

  return {
    group,
    pose(mood, amount, time) {
      const chosen = models.some((m) => m.id === mood);
      const come = ease(part(amount, 0, 0.35));
      const blow = part(amount, 0.35, 1);
      blades.rotation.x = chosen ? time * 14 : 0;
      for (const m of models) {
        m.pivot.visible = !chosen || m.id === mood;
        const u = m.id === mood ? come : 0;
        const size = mix(0.85, 1.12, u);
        m.pivot.scale.setScalar(size);
        m.pivot.position.set(mix(m.rest, -1.3, u) + m.radius * size, 0, 0.15);
        m.pivot.rotation.set(0, 0, 0);
      }
      // Stretto: si inclina e cade.
      if (mood === 'tall') tall.pivot.rotation.set(0, -0.6 * blow, -1.5 * blow * blow);
      // Largo: un fremito, e resta dov'è.
      if (mood === 'wide') wide.pivot.rotation.z = -Math.sin(blow * Math.PI * 5) * 0.015 * (1 - blow);
      // Tre pannelli: il palo si flette e continua a oscillare.
      const bend = mood === 'thin' ? ease(blow) * (0.15 + Math.sin(time * 5) * 0.025) : 0;
      for (const joint of joints) joint.rotation.z = -bend;
    },
  };
}

/** Lo zaino di Lina, con ciò che si vede da fuori: il quaderno, l'elastico e il portachiavi. */
export function createForgottenBag(detail: Detail): Prop {
  const group = new THREE.Group();
  const bag = new THREE.Group();
  bag.position.set(-1, 0, 0.1);
  bag.scale.setScalar(1.3);
  bag.rotation.y = 0.22;
  group.add(bag);
  bag.add(
    build(detail, (kit) => {
      kit.box([1.0, 1.15, 0.5], 0xb5342a, [0, 0.58, 0], 'matte', 0.2);
      kit.box([0.76, 0.5, 0.16], 0x8f2c20, [0, 0.38, 0.28], 'matte', 0.07);
      // La cerniera della tasca e quella in alto, lasciata aperta.
      kit.box([0.66, 0.025, 0.02], STEEL, [0, 0.6, 0.36], 'metal', 0.008);
      kit.box([0.78, 0.03, 0.22], STRING, [0, 1.155, -0.02], 'rubber', 0.01);
      kit.tube(
        [
          [-0.16, 1.14, -0.2],
          [-0.1, 1.3, -0.22],
          [0.1, 1.3, -0.22],
          [0.16, 1.14, -0.2],
        ],
        0.03,
        DARK,
        'rubber',
      );
      kit.tube(
        [
          [0.44, 1.0, 0.16],
          [0.62, 0.72, 0.2],
          [0.6, 0.3, 0.2],
          [0.48, 0.1, 0.14],
        ],
        0.045,
        DARK,
        'rubber',
      );
      // Il quaderno che spunta, con le righe di codice.
      kit.box([0.46, 0.5, 0.06], 0xf3e7c9, [-0.14, 1.3, -0.02], 'matte', 0.015);
      kit.box([0.48, 0.5, 0.02], 0x2a5d9f, [-0.14, 1.3, -0.065], 'gloss', 0.006);
      [0.26, 0.18, 0.3, 0.14].forEach((width, i) =>
        kit.box(
          [width, 0.022, 0.006],
          0x2f7d5b,
          [-0.32 + width / 2 + (i % 2) * 0.05, 1.47 - i * 0.07, 0.013],
          'matte',
          0,
        ),
      );
      // Il portachiavi a tazza appeso alla cerniera.
      kit.tube(
        [
          [0.24, 0.6, 0.37],
          [0.25, 0.5, 0.4],
          [0.25, 0.42, 0.41],
        ],
        0.008,
        STEEL,
        'metal',
      );
      kit.lathe(
        [
          [0, 0],
          [0.055, 0],
          [0.075, 0.11],
          [0.065, 0.11],
          [0.05, 0.02],
        ],
        0xf2efe8,
        [0.25, 0.3, 0.42],
        'gloss',
        20,
      );
      kit.tube(
        [
          [0.32, 0.39, 0.42],
          [0.36, 0.38, 0.42],
          [0.355, 0.34, 0.42],
          [0.31, 0.33, 0.42],
        ],
        0.012,
        0xf2efe8,
        'gloss',
      );
    }),
  );
  // L'elastico per capelli sulla cinghia.
  const tie = new THREE.Mesh(
    new THREE.TorusGeometry(0.075, 0.028, 10, 28).rotateX(Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0xd46aa8, roughness: 0.7 }),
  );
  tie.position.set(0.62, 0.66, 0.2);
  tie.rotation.z = 0.35;
  tie.castShadow = true;
  bag.add(tie);

  /** Dove si posano la luce e l'anello, per ogni indizio. */
  const clues: Record<string, Vec> = {
    note: [-0.14, 1.38, 0.06],
    tie: [0.62, 0.66, 0.3],
    badge: [0.27, 0.38, 0.5],
  };
  const sizes: Record<string, number> = { note: 0.33, tie: 0.16, badge: 0.16 };
  const ring = new THREE.TorusGeometry(1, 0.06, 8, 48);
  const lime = new THREE.MeshBasicMaterial({ color: 0xb8ff3a, toneMapped: false });
  const halos = Object.entries(clues).map(([id, at]) => {
    const mesh = new THREE.Mesh(ring, lime);
    mesh.position.set(at[0], at[1], at[2]);
    mesh.raycast = () => {};
    bag.add(mesh);
    return { id, mesh };
  });
  const light = new THREE.PointLight(0xfff2c4, 0, 1.6, 2);
  bag.add(light);
  let clue = '';
  let since = 0;

  return {
    group,
    pose(mood, amount, time, latest) {
      if (latest !== clue) {
        clue = latest;
        since = time;
      }
      const at = clues[latest];
      // Tempo fermo a zero (movimento ridotto): l'anello è subito al suo posto.
      const open = time ? ease(Math.min(1, (time - since) / 0.35)) : 1;
      // Con la risposta giusta restano accesi tutti e tre: tre indizi, una persona sola.
      const all = mood === 'lina';
      for (const { id, mesh } of halos) {
        mesh.visible = all || (mood === 'start' && id === latest);
        mesh.scale.setScalar(sizes[id]! * mix(1.8, 1, all ? ease(amount) : open));
      }
      light.visible = at !== undefined && mood === 'start';
      if (at) {
        light.position.set(at[0], at[1] + 0.25, at[2] + 0.3);
        light.intensity = 2.2 * open;
      }
      // Lina: lo zaino salta su, è il suo. Gli altri: scuote la testa.
      const right = mood === 'lina';
      const wrong = mood === 'ada' || mood === 'rocco';
      bag.position.y = right ? Math.abs(Math.sin(amount * Math.PI * 2)) * 0.22 * (1 - amount * 0.6) : 0;
      bag.rotation.z = wrong ? Math.sin(amount * Math.PI * 6) * 0.09 * (1 - amount) : 0;
    },
  };
}
