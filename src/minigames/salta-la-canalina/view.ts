// La canalina vera, vista di lato nella piazza vera: BYTE la percorre avanti e indietro. In fondo
// l'obiettivo passa dall'altra parte, così BYTE corre sempre da sinistra a destra e cambia il fondale.

import {
  AnimationMixer,
  Box3,
  BoxGeometry,
  CanvasTexture,
  CircleGeometry,
  ConeGeometry,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  SRGBColorSpace,
  Vector3,
  type BufferGeometry,
  type Material,
  type Texture,
} from 'three';
import type { ModelScope, QualityProfile, TextKey } from '../../contracts';
import { DRAIN_BYTE } from '../../world/campus/drain-byte';
import { Batch, random } from '../../world/campus/kit';
import { clearPeople, dimPiazza, piazzaStage, setAside, type Spot } from '../../world/campus/stage';
import { alongDrain, LEG, takeoffFor, TURN, WEST, type Course, type RunState } from './logic';

/** La z della canalina nella piazza, e i suoi capi. */
const Z = 8.6;
const FROM = -9;
const TO = 17;
/** Vuoti visibili insieme, al massimo. */
const HOLES = 5;
const BAR = 0.09;
const LIME = '#a8f030';
/** Quanto guarda avanti l'obiettivo, e quanto si ferma prima dei capi. */
const LEAD = 3.2;
const EDGE = 4;

/** Il carrello in carica sta a cavallo della canalina: si toglie da tutti e due i lati. */
const CART: Spot = [6.1, 8.2, 1.15];
/** Il copricavo a fasce gialle che dal carrello va al lampione: via con lui. */
const CABLE: Spot = [5.8, 6.9, 1.2];
/**
 * Ciò che sta fra l'obiettivo e la canalina: lampioni, panchine, fontana. Prima guardando da sud, poi da
 * nord; per ultima la pergola, che l'obiettivo attraversa girando attorno al capo ovest.
 */
const IN_THE_WAY: readonly (readonly Spot[])[] = [
  [[-5, 12, 0.9], [5, 12, 0.9], [6, 10, 1.6], [-9.3, 12.7, 0.6], [-9.3, 5.3, 0.6], CART, CABLE],
  [
    [-5, 5, 0.9],
    [5, 5, 0.9],
    [-5, 6, 0.9],
    [-5, -1, 0.9],
    [5, -3, 0.9],
    [-6, 3, 1.6],
    [6, -8, 1.6],
    [10, 2, 4.6],
    [-9.3, 5.3, 0.6],
    CART,
    CABLE,
  ],
  [[-14, 9, 6.6]],
];

const clamp = (value: number): number => Math.min(1, Math.max(0, value));
const ease = (value: number): number => value * value * (3 - 2 * value);

export interface DrainView {
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly contact: number;
  /** Da 0 a 1: col movimento ridotto il cambio di lato passa da una dissolvenza. */
  readonly veil: number;
  draw(state: RunState, delta: number): void;
  /** Per la prova guidata: il prossimo buco (`hole`), altrimenti BYTE. */
  spot(state: RunState, hole: boolean): Vector3;
  dispose(): void;
}

/** Disegnata una volta: contorno irregolare, il cielo riflesso e le scie dei lampioni. */
function puddleTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const shape = new Path2D();
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    const reach = 96 + Math.sin(a * 2 + 2) * 12 + Math.sin(a * 3 + 1) * 11 + Math.sin(a * 7 + 4) * 7;
    const x = 128 + Math.cos(a) * reach;
    const y = 128 + Math.sin(a) * reach;
    if (i) shape.lineTo(x, y);
    else shape.moveTo(x, y);
  }
  const sky = ctx.createLinearGradient(0, 0, 0, 256);
  sky.addColorStop(0, '#46688f');
  sky.addColorStop(0.45, '#22405f');
  sky.addColorStop(1, '#0a1424');
  ctx.fillStyle = sky;
  ctx.fill(shape);
  ctx.save();
  ctx.clip(shape);
  for (const [x, wide, color] of [
    [78, 16, 'rgba(255, 170, 90, 0.7)'],
    [170, 7, 'rgba(255, 214, 150, 0.5)'],
    [194, 11, 'rgba(110, 220, 255, 0.35)'],
  ] as const) {
    const streak = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    streak.addColorStop(0, color);
    streak.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
    ctx.save();
    ctx.translate(x, 120);
    ctx.scale(wide, 110);
    ctx.fillStyle = streak;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(170, 205, 240, 0.4)';
  ctx.lineWidth = 3;
  ctx.stroke(shape);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function createDrainView(
  run: Course,
  models: ModelScope,
  setup: { quality: QualityProfile; reflections: Texture; t(key: TextKey): string },
  /** Col segno lime che dice dove staccare. */
  guided: boolean,
  reducedMotion: boolean,
): DrainView {
  const materials: Material[] = [];
  const surface = <T extends Material>(material: T): T => (materials.push(material), material);

  const camera = new PerspectiveCamera(40, 16 / 9, 0.1, 200);
  /** Mezzo campo che si vede sulla canalina, distanza e altezza dell'obiettivo. */
  const wide = 6.4;
  const away = 8.6;
  const height = 4.2;
  camera.position.set(4, height, Z + away);
  camera.lookAt(4, 1.5, Z);

  const piazza = piazzaStage({ camera, ...setup });
  const scene = piazza.scene;
  const relight = dimPiazza(scene, 0.55);
  /** 0: si guarda da sud; 1: da nord. */
  let side = 0;
  const crowd = clearPeople(scene, (_, z) => {
    const near = side ? Z - z : z - Z;
    return near > -1.6 && near < away;
  });
  const clear = IN_THE_WAY.map((spots) => setAside(scene, spots));
  // Il BYTE che saltella sulla canalina si fa da parte: in gioco ce n'è uno solo.
  const waiting = scene.getObjectByName(DRAIN_BYTE);
  clear[0]!(true);
  // Tutto ciò che è del gioco, e se ne va con lui.
  const stage = new Group();
  scene.add(stage);

  // La canalina del gioco, larga quanto basta per vederla, sopra quella vera.
  const metal = surface(new MeshStandardMaterial({ color: '#a29a8e', metalness: 0.7, roughness: 0.4 }));
  const black = surface(new MeshBasicMaterial({ color: '#0c0b0a' }));
  const put = (geometry: BufferGeometry, material: Material, x: number, y: number, z: number) => {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    stage.add(mesh);
    return mesh;
  };
  const long = TO - FROM;
  const middle = (FROM + TO) / 2;
  put(new BoxGeometry(long, 0.01, 0.7), black, middle, 0.035, Z);
  for (const side of [-1, 1]) put(new BoxGeometry(long, 0.05, 0.07), metal, middle, 0.05, Z + side * 0.38);
  const count = Math.floor(long / BAR);
  const bars = new InstancedMesh(new BoxGeometry(0.045, 0.028, 0.69), metal, count);
  const dummy = new Object3D();
  for (let i = 0; i < count; i++) {
    dummy.position.set(FROM + (i + 0.5) * BAR, 0.052, Z);
    dummy.updateMatrix();
    bars.setMatrixAt(i, dummy.matrix);
  }
  bars.receiveShadow = true;
  stage.add(bars);
  // I tratti senza griglia: acqua scura, i due bordi segnati, il coperchio appoggiato accanto.
  const water = surface(new MeshStandardMaterial({ color: '#06121f', metalness: 0.9, roughness: 0.08 }));
  // Il bordo fa luce da sé: il buco si vede da lontano, anche al tramonto.
  const warn = surface(new MeshBasicMaterial({ color: '#ffd21f', fog: false }));
  // Una freccia che indica i primi tre vuoti.
  const point = new ConeGeometry(0.22, 0.42, 4).rotateX(Math.PI);
  const pit = new PlaneGeometry(1, 0.84).rotateX(-Math.PI / 2);
  const rim = new BoxGeometry(0.11, 0.08, 0.92);
  const lid = new BoxGeometry(0.5, 0.04, 0.5);
  // La pozzanghera: una macchia d'acqua che specchia il cielo al tramonto e le luci della piazza.
  const pool = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const puddleArt = puddleTexture();
  const wet = surface(
    new MeshBasicMaterial({
      map: puddleArt,
      color: '#b8c4d4',
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      fog: false,
    }),
  );
  const leafRandom = random(11);
  const heap = new Batch();
  for (let i = 0; i < 22; i++) {
    const leaf = new CircleGeometry(0.1 + leafRandom() * 0.05, 5)
      .scale(1, 0.6, 1)
      .rotateX(-Math.PI / 2 + (leafRandom() - 0.5) * 0.6)
      .rotateY(leafRandom() * 6.3);
    const color = ['#d9772a', '#e0ac38', '#93a832'][i % 3]!;
    const y = 0.075 + leafRandom() * 0.05;
    heap.add(leaf, color, (leafRandom() - 0.5) * 0.4, y + 0.03, (leafRandom() - 0.5) * 0.85);
  }
  const leafHeap = heap.mesh(new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), 'receive');
  const holes = Array.from({ length: HOLES }, () => {
    const group = new Group();
    const dark = new Mesh(pit, water);
    dark.position.y = 0.072;
    const edges = [0, 1].map(() => {
      const edge = new Mesh(rim, warn);
      edge.position.y = 0.08;
      return edge;
    });
    const cover = new Mesh(lid, metal);
    cover.rotation.set(0, 0.45, 0);
    cover.position.set(0, 0.07, 0.8);
    // Due mucchi, uno per bordo: si spostano con la larghezza del vuoto.
    const leaves = [1, -1].map((turn) => {
      const pile = new Mesh(leafHeap.geometry, leafHeap.material);
      pile.scale.z = turn;
      return pile;
    });
    const puddle = new Mesh(pool, wet);
    puddle.position.y = 0.074;
    const arrow = new Mesh(point, warn);
    group.add(dark, ...edges, cover, puddle, arrow, ...leaves);
    group.position.z = Z;
    group.visible = false;
    stage.add(group);
    return { group, dark, edges, cover, puddle, arrow, leaves };
  });

  // Un segno lime per terra dove conviene staccare.
  const marks = guided
    ? Array.from({ length: HOLES }, () => {
        const mark = put(
          new BoxGeometry(0.16, 0.02, 0.9),
          surface(new MeshBasicMaterial({ color: LIME })),
          0,
          0.05,
          Z,
        );
        mark.visible = false;
        return mark;
      })
    : [];

  // L'ombra sotto BYTE: si stringe quando salta.
  const shade = put(
    new CircleGeometry(0.34, 24).rotateX(-Math.PI / 2),
    surface(new MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.4, depthWrite: false })),
    0,
    0.085,
    Z,
  );

  const pointer = new Vector3();
  const byte = new Group();
  byte.position.set(alongDrain(0).x, 0.07, Z);
  byte.rotation.order = 'YXZ';
  stage.add(byte);
  let mixer: AnimationMixer | null = null;
  let gone = false;
  void models.load('byte').then(({ root, animations }) => {
    if (gone) return;
    const size = new Box3().setFromObject(root).getSize(new Vector3());
    root.scale.multiplyScalar(1.05 / Math.max(0.01, size.y));
    root.rotation.y = Math.PI / 2;
    root.traverse((node) => {
      if (node instanceof Mesh) node.castShadow = true;
    });
    byte.add(root);
    const walk = animations.find((clip) => clip.name === 'walk');
    if (walk) {
      mixer = new AnimationMixer(root);
      mixer.clipAction(walk).play();
    }
  });

  let travelled = -1;
  let clock = 0;
  let landed = 0;
  let veil = 0;

  /** Con un riquadro stretto si allarga il campo: davanti a BYTE serve vedere lontano. */
  function frame(): void {
    const half = Math.max(3 / away, wide / away / camera.aspect);
    const fov = (2 * Math.atan(half) * 180) / Math.PI;
    if (Math.abs(fov - camera.fov) < 0.01) return;
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }

  return {
    scene,
    camera,
    contact: 0.35,
    spot(state, hole) {
      const gap = hole ? run.gaps[state.next] : undefined;
      if (!gap) return pointer.copy(byte.position).setY(byte.position.y + 0.6);
      return pointer.set(alongDrain(gap.start + gap.width / 2).x, 0.1, Z);
    },
    get veil() {
      return veil;
    },
    draw(state, delta) {
      frame();
      clock += delta;
      const moved = travelled < 0 ? 0 : state.distance - travelled;
      travelled = state.distance;
      const { x, way, leg } = alongDrain(state.distance);
      const turning = state.turn > 0;
      /** Da 0 a 1 mentre BYTE si volta. */
      const p = turning ? 1 - state.turn / TURN : 1;
      const swing = ease(clamp((p - 0.2) / 0.75));
      const before = turning && (reducedMotion ? p < 0.5 : swing < 0.5);
      const shown = before ? leg - 1 : leg;
      if (shown % 2 !== side) {
        side = shown % 2;
        clear[1 - side]!(false);
        clear[side]!(true);
        crowd.restore();
      }
      crowd.update();
      // Il suo modello può arrivare a gioco iniziato: si rispegne ogni volta.
      if (waiting) waiting.visible = false;
      clear[2]!(!reducedMotion && turning && leg % 2 === 0);
      // In fondo l'obiettivo gira attorno al capo della canalina, fino all'altro lato. Col movimento
      // ridotto non gira: si scurisce un attimo ed è già di là.
      veil = reducedMotion && turning ? clamp((0.3 - Math.abs(p - 0.5)) / 0.2) : 0;
      const aim = Math.min(WEST + LEG - EDGE, Math.max(WEST + EDGE, x + way * LEAD));
      const angle = Math.PI * (reducedMotion ? shown : turning ? leg - 1 + swing : leg);
      camera.position.set(aim + Math.sin(angle) * away, height, Z + Math.cos(angle) * away);
      camera.lookAt(aim, 1.5, Z);

      // Si vedono solo i vuoti della vasca in corso: gli altri si aprono dopo la curva.
      let used = 0;
      for (let i = Math.max(0, state.next - 2); i < run.gaps.length && used < HOLES; i++) {
        const gap = run.gaps[i]!;
        const at = alongDrain(gap.start + gap.width / 2);
        if (at.leg < shown) continue;
        if (at.leg > shown) break;
        const hole = holes[used]!;
        hole.group.visible = true;
        hole.group.position.x = at.x;
        const water = !gap.leaves && i % 3 === 1;
        hole.puddle.visible = water;
        // Larga e bassa lungo la canalina: da lontano deve sembrare acqua per terra, non una cosa tonda.
        hole.puddle.scale.set(gap.width * 1.2 + 0.28, 1, 0.9);
        hole.dark.visible = hole.cover.visible = !water;
        hole.dark.scale.x = gap.width;
        hole.edges[0]!.position.x = -gap.width / 2;
        hole.edges[1]!.position.x = gap.width / 2;
        hole.arrow.visible = i < 3;
        hole.arrow.position.y = 1.35 + (reducedMotion ? 0 : 0.1 * Math.sin(clock * 5));
        for (let side = 0; side < 2; side++) {
          const pile = hole.leaves[side]!;
          pile.visible = gap.leaves;
          pile.position.x = ((side * 2 - 1) * gap.width) / 2;
        }
        const mark = marks[used];
        if (mark) {
          mark.visible = true;
          mark.position.x = alongDrain(takeoffFor(gap, run.speed)).x;
        }
        used += 1;
      }
      for (let i = used; i < HOLES; i++) {
        holes[i]!.group.visible = false;
        if (marks[i]) marks[i]!.visible = false;
      }

      const jumped = state.height;
      // La scivolata: va un poco oltre e torna, piegandosi all'indietro; intanto si gira.
      const skid = turning && !reducedMotion ? Math.sin(Math.PI * clamp(p / 0.6)) : 0;
      const at = x - way * skid * 0.6;
      byte.position.set(at, 0.07 + jumped - (state.sitting ? 0.14 : 0), Z);
      // In aria si inclina col salto; dopo un inciampo dondola; seduto si appoggia indietro.
      const trip = state.slow > 0 && !reducedMotion ? Math.sin(state.slow * 22) * 0.16 * state.slow : 0;
      const tilt = state.sitting ? 0.35 : (state.air ? state.rise * 0.07 : 0) + trip + skid * 0.3;
      const facing = turning && !reducedMotion ? leg - 1 + ease(clamp((p - 0.3) / 0.45)) : shown;
      byte.rotation.set(0, Math.PI * facing, tilt);
      if (!state.air && landed > 0.15 && !reducedMotion) byte.scale.set(1.08, 0.9, 1.08);
      else byte.scale.set(1, 1, 1);
      landed = state.air ? 0.3 : Math.max(0, landed - delta);
      shade.position.x = at;
      shade.scale.setScalar(Math.max(0.45, 1 - jumped * 0.7));
      if (mixer && !state.air && !state.sitting) mixer.update((moved / run.speed) * 1.8);
    },
    dispose() {
      gone = true;
      mixer?.stopAllAction();
      // BYTE è in memoria condivisa: si stacca prima di buttare il resto.
      stage.remove(byte);
      scene.remove(stage);
      const shapes = new Set<BufferGeometry>([pit, rim, point, lid, pool, leafHeap.geometry]);
      puddleArt.dispose();
      materials.push(leafHeap.material as Material);
      stage.traverse((node) => {
        if (!(node instanceof Mesh)) return;
        shapes.add(node.geometry);
        const used = node.material as Material;
        if (!materials.includes(used)) materials.push(used);
      });
      for (const shape of shapes) shape.dispose();
      bars.dispose();
      for (const material of materials) material.dispose();
      for (const put of clear) put(false);
      crowd.restore();
      if (waiting) waiting.visible = waiting.children.length > 0;
      relight();
      piazza.release();
    },
  };
}
