// Il vaso vero, nella piazza vera: il braccio col rubinetto, la pianta col sensore e il tubo di vetro con le
// due tacche, dove si legge quanta acqua c'è.

import {
  Color,
  ConeGeometry,
  BoxGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  QuadraticBezierCurve3,
  Scene,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  AdditiveBlending,
  TorusGeometry,
  TubeGeometry,
  Vector3,
  type BufferGeometry,
  type CanvasTexture,
  type Material,
  type Texture,
} from 'three';
import type { QualityProfile, TextKey } from '../../contracts';
import { layout } from '../../content/areas/campus';
import { withSurfaces } from '../../rendering/surfaces';
import { C, canvasTexture, merge, paint } from '../../world/campus/kit';
import {
  createPlant,
  LEAF_SHEET,
  POT,
  potGeometry,
  sensorProngs,
  soilGeometry,
} from '../../world/campus/pot';
import { clearPeople, dimPiazza, piazzaStage, setAside } from '../../world/campus/stage';
import { FALL, inside, marks, type Run } from './logic';

/** Il piano del banchetto, e da lì tutte le altre quote. */
const TOP = layout.secrets.potTable;
/** Il tubo di vetro: piede, altezza, quanto sta di fianco e davanti al suo vaso. */
const TUBE = { foot: TOP + 0.04, tall: 0.5, aside: 0.33, front: 0.1 } as const;
/** I due vasi, dal centro. */
const APART = 0.4;
/** Il braccio: il palo dietro, la quota del rubinetto e dove cade la goccia, davanti al centro del vaso. */
const POST = -0.34;
const ARM = TOP + 0.62;
const FRONT = 0.1;
const DROPS = 48;

const LIME = '#a8f030';
const ORANGE = '#f2811d';
const WATER = '#2c9be6';

/** Il foglio disegnato delle foglie: nervatura e venature, il gambo, il petalo bianco e lo spadice. */
function leafTexture(): CanvasTexture {
  const side = 256;
  return canvasTexture(side, side, (paint) => {
    /** Riempie una regione data in coordinate di texture (v dal basso). */
    const region = ([u, v, w, h]: readonly number[], fill: CanvasGradient | string) => {
      paint.fillStyle = fill;
      paint.fillRect(u! * side - 2, (1 - v! - h!) * side, w! * side + 4, h! * side);
    };
    const wide = LEAF_SHEET.blade[2] * side;
    const across = paint.createLinearGradient(0, 0, wide, 0);
    across.addColorStop(0, '#2c7330');
    across.addColorStop(0.48, '#62b548');
    across.addColorStop(0.52, '#55a840');
    across.addColorStop(1, '#27692b');
    region(LEAF_SHEET.blade, across);
    region(LEAF_SHEET.stalk, '#4f8a35');
    region(LEAF_SHEET.petal, '#f4f1e2');
    region(LEAF_SHEET.heart, '#e9c84a');
    paint.lineCap = 'round';
    const middle = wide / 2;
    const line = (color: string, width: number, points: readonly number[]) => {
      paint.strokeStyle = color;
      paint.lineWidth = width;
      paint.beginPath();
      paint.moveTo(points[0]!, points[1]!);
      paint.quadraticCurveTo(points[2]!, points[3]!, points[4]!, points[5]!);
      paint.stroke();
    };
    // Le venature salgono ad arco dalla nervatura verso il margine.
    for (let i = 0; i < 9; i++) {
      const y = side - 14 - i * 27;
      for (const way of [-1, 1]) {
        line('rgba(168,214,120,0.75)', 2.2, [
          middle,
          y,
          middle + way * 40,
          y - 12,
          middle + way * 72,
          y - 46,
        ]);
        line('rgba(20,70,28,0.5)', 3, [middle, y + 12, middle + way * 38, y, middle + way * 70, y - 32]);
      }
    }
    line('#c4e28a', 6, [middle, side, middle, side / 2, middle, 8]);
    // Il petalo ha la sua nervatura verde chiaro.
    line('#c3d3a0', 3, [224, 128, 224, 64, 224, 6]);
    for (const way of [-1, 1]) line('#dcdcc4', 2, [224, 126, 224 + way * 24, 80, 224 + way * 10, 14]);
  });
}

function glowTexture(): CanvasTexture {
  return canvasTexture(128, 128, (paint) => {
    const light = paint.createRadialGradient(64, 64, 0, 64, 64, 64);
    light.addColorStop(0, 'rgba(255,250,225,1)');
    light.addColorStop(0.22, 'rgba(255,214,120,0.8)');
    light.addColorStop(1, 'rgba(255,190,80,0)');
    paint.fillStyle = light;
    paint.fillRect(0, 0, 128, 128);
  });
}

export interface PotView {
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly contact: number;
  /** Ciò che non deve mai uscire dallo schermo. */
  readonly subject: readonly Vector3[];
  draw(run: Run, delta: number): void;
  /** Per la prova guidata: il rubinetto (`tap`) o il tubo di vetro. */
  spot(tap: boolean): Vector3;
  dispose(): void;
}

export function createPotView(
  run: Run,
  setup: { quality: QualityProfile; reflections: Texture; t(key: TextKey): string },
  sunny: boolean,
  reducedMotion: boolean,
): PotView {
  const pots = run.pots.length;
  const [px, pz] = layout.secrets.pot;
  const camera = new PerspectiveCamera(32, 16 / 9, 0.1, 200);
  camera.position.set(px, TOP + 0.68, pz + 1.32);
  camera.lookAt(px, TOP + 0.36, pz);

  const piazza = piazzaStage({ camera, ...setup });
  const scene = piazza.scene;
  // Col sole la piazza si accende; al primo livello il cielo è velato.
  const relight = dimPiazza(scene, sunny ? 1.4 : 0.6);
  const crowd = clearPeople(scene, (x, z) => Math.abs(x - px) < 2.5 && z > pz - 2.5 && z < pz + 3.5);
  // Il banchetto di chi passa si fa da parte: al suo posto c'è questo, da vicino.
  const aside = setAside(scene, [
    [px, pz, 0.75],
    [px, pz + 1.7, 1.2],
  ]);
  aside(true);

  const owned: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(item: T): T => (owned.push(item), item);
  const stage = new Group();
  stage.position.set(px, 0, pz);
  scene.add(stage);
  const add = (
    geometry: BufferGeometry,
    material: Material,
    parent: Object3D = stage,
    shadows = true,
  ): Mesh => {
    const mesh = new Mesh(keep(geometry), material);
    mesh.castShadow = mesh.receiveShadow = shadows;
    parent.add(mesh);
    return mesh;
  };

  const painted = keep(withSurfaces(new MeshStandardMaterial({ vertexColors: true, roughness: 0.75 })));
  const brass = keep(new MeshStandardMaterial({ color: '#d2a04a', metalness: 0.9, roughness: 0.3 }));
  const glass = keep(
    new MeshStandardMaterial({
      color: '#dff4ff',
      roughness: 0.05,
      metalness: 0.4,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    }),
  );
  const water = keep(
    new MeshStandardMaterial({ color: WATER, emissive: '#0b456f', roughness: 0.15, metalness: 0.1 }),
  );
  const leaves = keep(leafTexture());

  const solid: BufferGeometry[] = [];
  const metal: BufferGeometry[] = [];
  const clear: BufferGeometry[] = [];
  const box = (w: number, h: number, d: number, color: string, x: number, y: number, z: number) =>
    solid.push(paint(new BoxGeometry(w, h, d), color).translate(x, y, z));
  const rod = (r: number, h: number, x: number, y: number, z: number, sides = 10) =>
    new CylinderGeometry(r, r, h, sides).translate(x, y, z);

  // Il banchetto di legno.
  const half = pots === 2 ? 0.82 : 0.52;
  box(half * 2, 0.05, 0.74, C.wood, 0, TOP - 0.025, -0.08);
  box(half * 2 - 0.12, 0.06, 0.66, C.woodDark, 0, TOP - 0.08, -0.08);
  for (const x of [-1, 1])
    for (const z of [-0.38, 0.22])
      box(0.06, TOP - 0.05, 0.06, C.woodDark, x * (half - 0.07), (TOP - 0.05) / 2, z);

  // Il palo con la bottiglia capovolta.
  metal.push(
    rod(0.018, 0.64, 0, TOP + 0.32, POST),
    rod(0.07, 0.02, 0, TOP + 0.01, POST, 20),
    rod(0.028, 0.05, 0, ARM, POST, 16),
    rod(0.04, 0.04, 0, ARM + 0.045, POST, 16),
    new TorusGeometry(0.068, 0.007, 6, 24).rotateX(Math.PI / 2).translate(0, ARM + 0.085, POST),
  );
  clear.push(
    rod(0.066, 0.1, 0, ARM + 0.115, POST, 20),
    new SphereGeometry(0.066, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, ARM + 0.165, POST),
  );
  add(rod(0.058, 0.09, 0, ARM + 0.11, POST, 18), water, stage, false);

  const sheet = (x: number) => x + Math.sign(x || 1) * TUBE.aside;
  const parts = Array.from({ length: pots }, (_, i) => {
    const x = pots === 2 ? (i ? APART : -APART) : 0;
    const tube = sheet(x);
    solid.push(paint(potGeometry(), '#b9623a', 'stone').translate(x, TOP, 0));
    // Il sensore: scheda, zampe nella terra, e il suo filo che scende dal bordo.
    const sensor = x - Math.sign(tube - x) * 0.09;
    metal.push(...sensorProngs(sensor, 0.105).map((prong) => prong.translate(0, TOP, 0)));
    box(0.05, 0.07, 0.01, '#1f6b4a', sensor, TOP + POT.soil + 0.085, 0.105);
    box(0.034, 0.012, 0.004, '#d8b25a', sensor, TOP + POT.soil + 0.062, 0.112);
    const wire = new QuadraticBezierCurve3(
      new Vector3(sensor, TOP + POT.soil + 0.1, 0.1),
      new Vector3(sensor - Math.sign(tube - x) * 0.17, TOP + 0.45, 0.16),
      new Vector3(sensor - Math.sign(tube - x) * 0.18, TOP + 0.005, 0.2),
    );
    solid.push(paint(new TubeGeometry(wire, 20, 0.004, 5), '#22262c'));

    // La stecca chiara dietro il tubo, il gomito che lo porta al vaso, le ghiere e il vetro.
    const mid = TUBE.foot + TUBE.tall / 2;
    box(0.16, TUBE.tall + 0.08, 0.022, '#f3ead2', tube, mid, TUBE.front - 0.06);
    box(0.19, 0.035, 0.08, C.woodDark, tube, TOP + 0.017, TUBE.front - 0.045);
    metal.push(
      new CylinderGeometry(0.012, 0.012, Math.abs(tube - x) - 0.12, 8)
        .rotateZ(Math.PI / 2)
        .translate((tube + x + Math.sign(tube - x) * 0.12) / 2, TOP + 0.035, TUBE.front - 0.01),
      rod(0.052, 0.03, tube, TUBE.foot - 0.012, TUBE.front, 18),
      rod(0.052, 0.022, tube, TUBE.foot + TUBE.tall + 0.01, TUBE.front, 18),
    );
    clear.push(new CylinderGeometry(0.046, 0.046, TUBE.tall, 18, 1, true).translate(tube, mid, TUBE.front));

    const column = add(new CylinderGeometry(0.037, 0.037, 1, 16).translate(0, 0.5, 0), water, stage, false);
    column.position.set(tube, TUBE.foot, TUBE.front);

    // Le due tacche: un anello sul vetro e una linguetta a punta per parte.
    const clip = keep(new MeshStandardMaterial({ color: ORANGE, roughness: 0.4, metalness: 0.2 }));
    const ticks = [0, 1].map(() => {
      const pieces: BufferGeometry[] = [
        new TorusGeometry(0.049, 0.0095, 8, 24).rotateX(Math.PI / 2),
        ...[-1, 1].map((way) =>
          new ConeGeometry(0.025, 0.06, 4).rotateZ((way * Math.PI) / 2).translate(way * 0.083, 0, 0),
        ),
      ];
      const mesh = add(merge(pieces), clip);
      mesh.position.set(tube, TUBE.foot, TUBE.front);
      return mesh;
    });
    // Fra le due, sulla stecca, la fascia buona.
    const band = add(
      new PlaneGeometry(0.156, 1),
      keep(
        new MeshBasicMaterial({
          color: '#79c93a',
          transparent: true,
          opacity: 0.45,
          depthWrite: false,
          toneMapped: false,
        }),
      ),
      stage,
      false,
    );
    band.position.set(tube, TUBE.foot, TUBE.front - 0.047);

    const soil = keep(new MeshStandardMaterial({ color: '#8a6a4c', roughness: 0.95 }));
    add(soilGeometry(), soil).position.set(x, TOP, 0);
    const led = keep(new MeshBasicMaterial({ color: ORANGE, toneMapped: false }));
    add(new SphereGeometry(0.011, 10, 8), led, stage, false).position.set(
      sensor,
      TOP + POT.soil + 0.103,
      0.114,
    );

    const plant = createPlant();
    const foliage = keep(new MeshStandardMaterial({ map: leaves, side: DoubleSide, roughness: 0.55 }));
    const bush = add(plant.geometry, foliage);
    bush.position.set(x, TOP, 0);
    bush.frustumCulled = false;

    return { x, tube, column, ticks, band, clip, soil, led, plant, foliage, shown: 0, sag: 0.3, built: -1 };
  });

  add(merge(solid), painted);
  add(merge(metal), brass);
  add(merge(clear.map((part) => part.toNonIndexed())), glass, stage, false);
  for (const part of clear) part.dispose();

  // Il braccio col rubinetto gira attorno al palo, da un vaso all'altro.
  const swing = pots === 2 ? Math.atan2(APART, FRONT - POST) : 0;
  const reach = Math.hypot(pots === 2 ? APART : 0, FRONT - POST);
  const arm = new Group();
  arm.position.set(0, ARM, POST);
  stage.add(arm);
  add(
    merge([
      rod(0.013, reach, 0, 0, 0)
        .rotateX(Math.PI / 2)
        .translate(0, 0, reach / 2),
      new SphereGeometry(0.03, 16, 10).translate(0, 0, reach),
      rod(0.012, 0.05, 0, -0.04, reach),
      new CylinderGeometry(0.018, 0.01, 0.022, 14).translate(0, -0.07, reach),
    ]),
    brass,
    arm,
  );
  // La levetta: giù mentre si preme.
  const lever = new Group();
  lever.position.set(0, 0.028, reach);
  arm.add(lever);
  add(
    merge([
      paint(rod(0.008, 0.07, 0, 0.03, 0), '#c9ced3', 'metal'),
      paint(new SphereGeometry(0.024, 14, 10).translate(0, 0.07, 0), ORANGE, 'paint'),
    ]),
    painted,
    lever,
  );

  const dropShape = keep(new SphereGeometry(0.0125, 10, 8).scale(1, 1.7, 1));
  const drop = keep(
    new MeshStandardMaterial({ color: '#6cc6ff', emissive: '#1f6fae', roughness: 0.1, metalness: 0.2 }),
  );
  const rain = new InstancedMesh(dropShape, drop, DROPS);
  rain.count = 0;
  rain.frustumCulled = false;
  stage.add(rain);
  const ripple = keep(
    new MeshBasicMaterial({ color: '#bfe9ff', transparent: true, opacity: 0, depthWrite: false }),
  );
  const splash = add(new TorusGeometry(0.03, 0.004, 4, 24).rotateX(Math.PI / 2), ripple, stage, false);

  // Il sole che esce, dietro le piante.
  const sunMap = keep(glowTexture());
  if (sunny) {
    const sun = new Sprite(
      keep(
        new SpriteMaterial({
          map: sunMap,
          blending: AdditiveBlending,
          depthWrite: false,
          transparent: true,
          fog: false,
        }),
      ),
    );
    sun.position.set(-half - 0.12, TOP + 0.86, -0.5);
    sun.scale.setScalar(0.62);
    stage.add(sun);
  }

  const dummy = new Object3D();
  const dry = new Color('#8a6a4c');
  const damp = new Color('#3a281a');
  const fresh = new Color('#ffffff');
  const faded = new Color('#d9bd62');
  const pointer = new Vector3();
  const nozzle = ARM - 0.095;
  let landed = 0;
  let splashed = 1;
  let turned = 0;

  const subject = [
    ...[-1, 1].flatMap((way) => [
      // Del banchetto basta il piano sotto i vasi: il resto può uscire dallo schermo.
      new Vector3(px + way * (half - 0.08), TOP - 0.01, pz + 0.14),
      new Vector3(px + way * (half - 0.08), TOP + 0.57, pz + 0.1),
    ]),
    new Vector3(px, ARM + 0.23, pz + POST),
  ];

  return {
    scene,
    camera,
    contact: 0.5,
    subject,
    spot(tap) {
      if (tap) {
        stage.updateMatrixWorld(true);
        return lever.localToWorld(pointer.set(0, 0.05, 0));
      }
      const part = parts[0]!;
      return pointer.set(px + part.tube, TUBE.foot + TUBE.tall * 0.55, pz + TUBE.front);
    },
    draw(state, delta) {
      piazza.fountain(0, 0);
      crowd.update();
      const ease = Math.min(1, delta * 12);
      const [low, high] = marks(state);
      for (let i = 0; i < parts.length; i++) {
        const part = parts[i]!;
        const level = state.pots[i]!.water;
        const good = inside(state, i);
        part.shown += (level - part.shown) * (part.built < 0 ? 1 : ease);
        part.column.scale.y = Math.max(0.004, part.shown * TUBE.tall);
        part.ticks[0]!.position.y = TUBE.foot + low * TUBE.tall;
        part.ticks[1]!.position.y = TUBE.foot + high * TUBE.tall;
        part.band.scale.y = (high - low) * TUBE.tall;
        part.band.position.y = TUBE.foot + ((low + high) / 2) * TUBE.tall;
        part.clip.color.set(good ? LIME : ORANGE);
        part.led.color.set(good ? LIME : ORANGE);
        part.soil.color.lerpColors(dry, damp, Math.min(1, level / 0.7));
        // La pianta si tira su appena l'acqua è giusta e si piega appena non lo è, poi sempre di più.
        const droop = state.pots[i]!.droop;
        const pose = Math.max(0, Math.min(1, droop * 0.85 + (good ? -0.04 : 0.17)));
        part.sag += (pose - part.sag) * Math.min(1, delta * (reducedMotion ? 30 : 3.5));
        if (Math.abs(part.sag - part.built) > 0.006) {
          part.built = part.sag;
          part.plant.shape(part.sag);
          part.foliage.color.lerpColors(fresh, faded, Math.max(0, part.sag - 0.25) * 1.3);
        }
      }

      arm.rotation.y = swing * (state.arm * 2 - 1);
      turned += ((state.held ? 1.15 : 0) - turned) * (reducedMotion ? 1 : ease);
      lever.rotation.z = -turned;

      let count = 0;
      for (let i = 0; i < state.drops.length && count < DROPS; i++) {
        const falling = state.drops[i]!;
        const along = Math.max(0, Math.min(1, 1 - falling.left / FALL));
        const part = parts[falling.pot]!;
        dummy.position.set(part.x, nozzle - (nozzle - TOP - POT.soil - 0.02) * along * along, FRONT);
        // Più acqua, goccia più grossa: nell'ultimo livello si vede il getto crescere.
        dummy.scale.setScalar(Math.max(0.75, Math.min(1.5, Math.sqrt(falling.amount / 0.028))));
        dummy.updateMatrix();
        rain.setMatrixAt(count++, dummy.matrix);
      }
      rain.count = count;
      rain.instanceMatrix.needsUpdate = true;

      if (state.landed !== landed) {
        landed = state.landed;
        if (splashed > 0.6) splashed = 0;
      }
      splashed = Math.min(1, splashed + delta * 3.5);
      splash.position.set(parts[state.wet]!.x, TOP + POT.soil + 0.022, FRONT);
      splash.scale.setScalar(0.4 + splashed * 1.4);
      ripple.opacity = reducedMotion ? 0 : (1 - splashed) * 0.8;
    },
    dispose() {
      scene.remove(stage);
      rain.dispose();
      for (const item of owned) item.dispose();
      aside(false);
      crowd.restore();
      relight();
      piazza.release();
    },
  };
}
