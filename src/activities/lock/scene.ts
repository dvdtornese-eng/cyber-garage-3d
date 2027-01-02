// La scena del banco «Serratura»: un lucchetto grande con i rulli che girano davvero, il freno a leva e il display.
// La scena mostra ciò che la simulazione sa: quanti rulli, quali simboli, freno, prova. `attempt` fa girare i rulli.

import * as THREE from 'three';
import type { SimAction, TextKey } from '../../contracts';
import { createKit, type Detail } from '../../explorer/kit';
import { grade, type LockState } from '../../simulation/lock';
import { createLabel } from '../label';
import { createWall } from '../workshop';
import { brakeAction, tryAction } from './commands';

export interface LockScene {
  group: THREE.Group;
  set(state: LockState): void;
  /** Si prova: i rulli corrono, poi il lucchetto si apre o resta chiuso. */
  attempt(): void;
  /** Il freno o la prova: ciò che si tocca sulla scena. */
  pick(ray: THREE.Raycaster): SimAction | null;
  focus(): { center: THREE.Vector3; radius: number; direction: THREE.Vector3 };
  update(delta: number): void;
}

const MAX = 15;
/** Il corpo del lucchetto; i rulli stanno nella finestra in alto, il display sotto. */
const BODY = { width: 3, height: 1.95, depth: 0.62, y: 1.06 };
const WINDOW = { width: 2.56, height: 1.2, y: 1.3 };
const FRONT = BODY.depth / 2;
const ARCH = { radius: 0.82, tube: 0.15, y: BODY.y + BODY.height / 2 - 0.05 };

/** I simboli su ogni rullo. Con le lettere, quelle che servono alla parola famosa e qualche altra. */
const DIGITS = '0123456789';
const LETTERS = 'ACEGILMORSTZ';
const PICKS = {
  digits: { random: '739206841573902', common: '123456789012345' },
  letters: { random: 'TGZELRMSAIZCGOE', common: 'CIAOCIAOCIAOCIA' },
} as const;

const TRY_SECONDS = 1.5;
const ease = (u: number) => u * u * (3 - 2 * u);

/** Da tre rulli grandi a quindici piccoli: righe e colonne. */
export function layout(wheels: number): { rows: number; columns: number } {
  const rows = Math.min(3, wheels / 3);
  return { rows, columns: wheels / rows };
}

/** La striscia dei simboli avvolta sul rullo: ogni simbolo è coricato, perché il rullo ha l'asse orizzontale. */
function strip(symbols: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1536;
  canvas.height = 160;
  const pen = canvas.getContext('2d')!;
  const step = canvas.width / symbols.length;
  const brass = pen.createLinearGradient(0, 0, 0, canvas.height);
  brass.addColorStop(0, '#d8c49a');
  brass.addColorStop(0.5, '#fbf1d8');
  brass.addColorStop(1, '#d8c49a');
  pen.fillStyle = brass;
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.font = "700 128px 'CG Barlow', system-ui, sans-serif";
  [...symbols].forEach((symbol, i) => {
    pen.fillStyle = 'rgba(60, 36, 14, 0.35)';
    pen.fillRect(i * step - 2, 0, 4, canvas.height);
    pen.save();
    pen.translate((i + 0.5) * step, canvas.height / 2);
    pen.rotate(Math.PI / 2);
    pen.fillStyle = '#21160c';
    pen.fillText(symbol, 0, 6);
    pen.restore();
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** `calm`: con «riduci movimento» i rulli non corrono, si vede subito com'è andata. */
export function createLockScene(
  detail: Detail,
  state: LockState,
  t: (key: TextKey) => string,
  calm = false,
): LockScene {
  const high = detail === 'high';
  const group = new THREE.Group();
  const wall = createWall(detail);
  wall.position.set(0, -0.35, -3);
  group.add(wall);

  const kit = createKit(1, detail);
  kit.box([7, 0.1, 4], 0x2f3b36, [0, -0.06, 0.1], 'rubber', 0.04);
  kit.box([2.7, 0.14, 1.2], 0x7a4c26, [0, 0.06, 0], 'matte', 0.04);
  // Il corpo: ottone pieno, con la cornice d'acciaio attorno alla finestra e al display.
  kit.box([BODY.width, BODY.height, BODY.depth], 0xb98a34, [0, BODY.y, 0], 'brushed', 0.14);
  const frame = (w: number, h: number, y: number) => {
    for (const side of [-1, 1]) {
      kit.box([0.09, h + 0.18, 0.1], 0x8f959b, [side * (w / 2 + 0.045), y, FRONT + 0.02], 'brushed', 0.02);
      kit.box(
        [w + 0.18, 0.09, 0.1],
        0x8f959b,
        [0, y + side * (h / 2 + 0.045), FRONT + 0.02],
        'brushed',
        0.02,
      );
    }
  };
  frame(WINDOW.width, WINDOW.height, WINDOW.y);
  kit.box([WINDOW.width, WINDOW.height, 0.02], 0x15110c, [0, WINDOW.y, FRONT + 0.005], 'matte', 0);
  frame(WINDOW.width, 0.3, 0.38);
  for (const x of [-1, 1])
    for (const y of [0.24, 1.9]) {
      kit.add(
        new THREE.CylinderGeometry(0.065, 0.065, 0.05, 20).rotateX(Math.PI / 2),
        0xd8b662,
        [x * 1.4, y, FRONT + 0.01],
        'metal',
      );
      kit.box([0.085, 0.016, 0.012], 0x3a2a12, [x * 1.4, y, FRONT + 0.036], 'matte', 0);
    }
  for (const x of [-1, 1])
    kit.cylinder(ARCH.tube + 0.06, 0.08, 0x8f959b, [x * ARCH.radius, ARCH.y + 0.06, 0], 'metal', 28);
  group.add(kit.build('lucchetto'));

  // L'arco: si alza e gira sulla gamba sinistra quando il lucchetto cede.
  const archKit = createKit(1, detail);
  const points: [number, number, number][] = [[ARCH.radius, -0.3, 0]];
  for (let i = 0; i <= 14; i++) {
    const angle = (i / 14) * Math.PI;
    points.push([Math.cos(angle) * ARCH.radius, 0.34 + Math.sin(angle) * ARCH.radius * 0.72, 0]);
  }
  points.push([-ARCH.radius, -0.3, 0]);
  archKit.tube(points, ARCH.tube, 0xc4c9ce, 'metal');
  const arch = new THREE.Group();
  const steel = archKit.build('arco');
  steel.position.x = ARCH.radius;
  arch.add(steel);
  arch.position.set(-ARCH.radius, ARCH.y, 0);
  group.add(arch);

  // I rulli: una sola forma ripetuta, che gira sull'asse orizzontale.
  const round = high ? 40 : 24;
  const drumShape = new THREE.CylinderGeometry(1, 1, 1, round, 1, true);
  drumShape.rotateZ(Math.PI / 2);
  const maps = { digits: strip(DIGITS), letters: strip(LETTERS) };
  const drumMaterial = new THREE.MeshStandardMaterial({
    map: maps.digits,
    roughness: 0.4,
    metalness: 0.15,
    emissive: 0xffffff,
    emissiveMap: maps.digits,
    emissiveIntensity: 0.25,
  });
  const drums = new THREE.InstancedMesh(drumShape, drumMaterial, MAX);
  // I bordi zigrinati, da girare con le dita.
  const rimShape = new THREE.CylinderGeometry(1, 1, 1, high ? 28 : 18);
  rimShape.rotateZ(Math.PI / 2);
  const rims = new THREE.InstancedMesh(
    rimShape,
    new THREE.MeshStandardMaterial({
      color: 0xc69c45,
      metalness: high ? 0.9 : 0.3,
      roughness: 0.32,
      flatShading: true,
    }),
    MAX * 2,
  );
  // Una sbarra sopra e sotto ogni riga: si legge un simbolo solo per rullo.
  const bars = [0, 1, 2, 3].map(() => {
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(WINDOW.width + 0.16, 0.13, 0.2),
      new THREE.MeshStandardMaterial({ color: 0xa9afb5, metalness: high ? 0.5 : 0.3, roughness: 0.45 }),
    );
    bar.position.z = FRONT + 0.12;
    group.add(bar);
    return bar;
  });
  drums.frustumCulled = rims.frustumCulled = false;
  group.add(drums, rims);

  // Il freno: una leva sul fianco, in giù quando è tirata.
  const lever = new THREE.Group();
  const leverKit = createKit(1, detail);
  leverKit.add(
    new THREE.CylinderGeometry(0.16, 0.16, 0.14, 28).rotateZ(Math.PI / 2),
    0x8f959b,
    [0.05, 0, 0],
    'metal',
  );
  leverKit.box([0.09, 0.72, 0.1], 0xc4c9ce, [0.12, 0.36, 0], 'metal', 0.03);
  lever.add(leverKit.build('leva'));
  const knob = new THREE.Mesh(
    new THREE.SphereGeometry(0.15, 24, 16),
    new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.32 }),
  );
  knob.position.set(0.12, 0.78, 0);
  knob.castShadow = true;
  lever.add(knob);
  lever.position.set(BODY.width / 2, 1.15, 0);
  group.add(lever);
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.07, 20, 14),
    new THREE.MeshBasicMaterial({ color: 0x3c4a24, toneMapped: false }),
  );
  lamp.position.set(1.4, 0.62, FRONT + 0.02);
  group.add(lamp);

  const display = createLabel(WINDOW.width, 0.3, '#b8ff3c', '#0d0d0d');
  display.mesh.position.set(0, 0.38, FRONT + 0.03);
  group.add(display.mesh);

  // Toccare il corpo prova il lucchetto; toccare la leva tira il freno.
  const touch = new THREE.Mesh(new THREE.BoxGeometry(BODY.width, 2.9, 0.9), new THREE.MeshBasicMaterial());
  touch.position.set(0, 1.5, 0);
  touch.visible = false;
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.7, 0.7), touch.material);
  grip.position.set(BODY.width / 2 + 0.2, 1.3, 0.1);
  grip.visible = false;
  group.add(touch, grip);

  let current = state;
  /** Giro di ogni rullo: dov'è e dove deve arrivare, in radianti. */
  const angle = new Float32Array(MAX);
  const goal = new Float32Array(MAX);
  let trying = 0;
  let open = 0;
  let wantsOpen = false;
  let jolt = 0;
  let text = '';
  const matrix = new THREE.Matrix4();
  const turn = new THREE.Matrix4();
  const size = new THREE.Matrix4();

  /** Mette i rulli al loro posto, girati di quanto serve. */
  function place(): void {
    const { rows, columns } = layout(current.wheels);
    const pitchX = WINDOW.width / columns;
    const pitchY = WINDOW.height / rows;
    const radius = Math.min(pitchY * 0.8, 0.52);
    const wide = Math.min(pitchX * 0.74, 0.62);
    const rim = Math.min(pitchX * 0.1, 0.09);
    for (let i = 0; i < current.wheels; i++) {
      const x = ((i % columns) - (columns - 1) / 2) * pitchX;
      const y = WINDOW.y + ((rows - 1) / 2 - Math.floor(i / columns)) * pitchY;
      // Del rullo sporge solo la pancia: il resto sta dentro il corpo.
      const z = FRONT + 0.06 - radius * 0.8;
      turn.makeRotationX(angle[i]!);
      size.makeScale(wide, radius, radius);
      matrix.makeTranslation(x, y, z).multiply(turn).multiply(size);
      drums.setMatrixAt(i, matrix);
      for (const side of [0, 1]) {
        size.makeScale(rim, radius * 1.05, radius * 1.05);
        matrix
          .makeTranslation(x + (side - 0.5) * (wide + rim), y, z)
          .multiply(turn)
          .multiply(size);
        rims.setMatrixAt(i * 2 + side, matrix);
      }
    }
    bars.forEach((bar, i) => {
      bar.visible = i <= rows;
      bar.position.y = WINDOW.y + (rows / 2 - i) * pitchY;
    });
    drums.count = current.wheels;
    rims.count = current.wheels * 2;
    drums.instanceMatrix.needsUpdate = rims.instanceMatrix.needsUpdate = true;
  }

  /** L'angolo che porta davanti il simbolo voluto. */
  function facing(symbols: string, symbol: string): number {
    const at = (symbols.indexOf(symbol) + 0.5) / symbols.length;
    return at * Math.PI * 2;
  }

  function set(next: LockState): void {
    const changed =
      next.wheels !== current.wheels || next.symbols !== current.symbols || next.pick !== current.pick;
    current = next;
    if (changed || !text) {
      const symbols = next.symbols === 'digits' ? DIGITS : LETTERS;
      const word = PICKS[next.symbols][next.pick];
      drumMaterial.map = drumMaterial.emissiveMap = maps[next.symbols];
      for (let i = 0; i < MAX; i++) {
        goal[i] = facing(symbols, word[i]!);
        if (calm || !text) angle[i] = goal[i]!;
      }
    }
    // Cambiare il lucchetto lo richiude.
    wantsOpen = next.tried && grade(next) === 0 && (wantsOpen || trying > 0) && !changed;
    (lamp.material as THREE.MeshBasicMaterial).color.set(next.brake ? 0xb8ff3a : 0x3c4a24);
    const words = t(`bench.lock.grade.${grade(next)}`);
    if (words !== text) display.write((text = words));
    place();
  }

  set(state);
  lever.rotation.x = state.brake ? 1.1 : -0.35;

  return {
    group,
    set,
    attempt() {
      wantsOpen = false;
      open = 0;
      trying = calm ? 0.01 : TRY_SECONDS;
    },
    pick(ray) {
      if (ray.intersectObject(grip, false)[0]) return brakeAction;
      return ray.intersectObject(touch, false)[0] ? tryAction : null;
    },
    focus: () => ({
      center: new THREE.Vector3(0.1, 1.52, 0),
      radius: 1.78,
      direction: new THREE.Vector3(0.12, 0.16, 1),
    }),
    update(delta) {
      let moving = false;
      if (trying > 0) {
        trying = Math.max(0, trying - delta);
        // Col freno un colpo alla volta; senza, tutti di corsa.
        const speed = current.brake ? 0.9 : 26;
        for (let i = 0; i < current.wheels; i++) angle[i]! += delta * speed * (1 + (i % 5) * 0.16);
        moving = true;
        if (trying === 0) {
          wantsOpen = grade(current) === 0;
          jolt = wantsOpen ? 0 : 0.45;
        }
      } else
        for (let i = 0; i < current.wheels; i++) {
          const full = Math.PI * 2;
          const gap = ((((goal[i]! - angle[i]!) % full) + full * 1.5) % full) - Math.PI;
          if (Math.abs(gap) < 0.002) continue;
          angle[i]! += gap * Math.min(1, delta * 11);
          moving = true;
        }
      if (moving) place();
      open = calm ? Number(wantsOpen) : THREE.MathUtils.damp(open, Number(wantsOpen), 7, delta);
      jolt = Math.max(0, jolt - delta);
      const shake = calm ? 0 : Math.sin(jolt * 70) * 0.035 * (jolt / 0.45);
      const lift = ease(Math.min(1, open * 1.6));
      arch.position.y = ARCH.y + lift * 0.3 + Math.abs(shake);
      arch.rotation.y = -ease(Math.max(0, open * 1.8 - 0.8)) * 0.85;
      const pull = current.brake ? 1.1 : -0.35;
      lever.rotation.x = calm ? pull : THREE.MathUtils.damp(lever.rotation.x, pull, 9, delta);
    },
  };
}
