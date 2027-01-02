// La fontana vera, nella piazza vera: si guarda dal basso verso il Garage, e i getti salgono uno alla
// volta verso un anello di metallo con un filo di luce.

import {
  AdditiveBlending,
  CanvasTexture,
  CircleGeometry,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  QuadraticBezierCurve3,
  Scene,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  Vector3,
  type BufferGeometry,
  type Material,
  type Texture,
} from 'three';
import type { QualityProfile, TextKey } from '../../contracts';
import { layout } from '../../content/areas/campus';
import { jetGeometry, nozzleAt, waterMaterial } from '../../world/campus/features-fountain';
import { canvasTexture, random } from '../../world/campus/kit';
import { clearPeople, dimPiazza, piazzaStage } from '../../world/campus/stage';
import { NOZZLES, type Chart, type JetsState } from './logic';

/** Da che parte stanno gli ugelli del gioco, in radianti dal lato di chi guarda: sinistra e destra, a coppie. */
const ANGLES = [-0.95, 0.95, -1.75, 1.75];
const LOW = 1.85;
const HIGH = 2.6;
/** Quanto sta lontano chi guarda, dal centro della vasca. */
const AWAY = 9.5;
const SEGMENTS = 24;
/** Indici di un tratto del tubo (5 facce). */
const PER_SEGMENT = 5 * 6;
const DROPS = 40;
/** Quota dello specchio d'acqua, per il riflesso dell'anello. */
const WATER = 0.595;

const CYAN = '#6fe0ff';
const LIME = '#a8f030';
const ORANGE = '#ff9a2e';

/** Un anello sfumato: la luce del cerchio vista nell'acqua. */
function mirrorTexture(): CanvasTexture {
  return canvasTexture(128, 128, (paint) => {
    const light = paint.createRadialGradient(64, 64, 20, 64, 64, 64);
    light.addColorStop(0, 'rgba(255,255,255,0)');
    light.addColorStop(0.35, 'rgba(255,255,255,0.75)');
    light.addColorStop(0.55, 'rgba(255,255,255,0.25)');
    light.addColorStop(1, 'rgba(255,255,255,0)');
    paint.fillStyle = light;
    paint.fillRect(0, 0, 128, 128);
  });
}

function haloTexture(): CanvasTexture {
  return canvasTexture(128, 128, (paint) => {
    const light = paint.createRadialGradient(64, 64, 0, 64, 64, 64);
    light.addColorStop(0, 'rgba(255,255,255,0.9)');
    light.addColorStop(0.35, 'rgba(255,255,255,0.28)');
    light.addColorStop(1, 'rgba(255,255,255,0)');
    paint.fillStyle = light;
    paint.fillRect(0, 0, 128, 128);
  });
}

interface Flight {
  readonly water: Mesh<BufferGeometry>;
  readonly curve: QuadraticBezierCurve3;
}

export interface JetsView {
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly contact: number;
  /** Ciò che non deve mai uscire dallo schermo. */
  readonly subject: readonly Vector3[];
  draw(state: JetsState): void;
  /** Pressione a vuoto: l'anello si accende e, se `shake`, trema. */
  nudge(now: number, shake: boolean): void;
  /** Per la prova guidata: la goccia in volo (`drop`), altrimenti l'anello dove arriva. */
  spot(drop: boolean): Vector3;
  dispose(): void;
}

export function createJetsView(
  chart: Chart,
  setup: { quality: QualityProfile; reflections: Texture; t(key: TextKey): string },
  reducedMotion: boolean,
): JetsView {
  const textures: Texture[] = [];
  const materials: Material[] = [];
  const keep = <T extends Texture>(texture: T): T => (textures.push(texture), texture);
  const surface = <T extends Material>(material: T): T => (materials.push(material), material);

  const tall = chart.jets.some((jet) => jet.high);
  const [fx, fz] = layout.fountain;
  const camera = new PerspectiveCamera(36, 16 / 9, 0.1, 200);
  camera.position.set(fx, 1.75, fz + AWAY);
  camera.lookAt(fx, tall ? 1.7 : 1.35, fz);
  const halfHeight = tall ? 2.75 : 2.15;

  const piazza = piazzaStage({ camera, ...setup });
  const scene = piazza.scene;
  // È sera: vetrine, lampioni e getti staccano. Chi sta fra l'obiettivo e la fontana si fa da parte.
  const relight = dimPiazza(scene, 0.4);
  const crowd = clearPeople(scene, (x, z) => Math.abs(x - fx) < 6 && z > fz - 2 && z < fz + AWAY);

  const halo = keep(haloTexture());
  const light = (color: string, size: number) => {
    const sprite = new Sprite(
      surface(
        new SpriteMaterial({
          map: halo,
          color,
          blending: AdditiveBlending,
          depthWrite: false,
          transparent: true,
          fog: false,
        }),
      ),
    );
    sprite.scale.setScalar(size);
    stage.add(sprite);
    return sprite;
  };
  // Tutto ciò che è del gioco sta attorno al centro della vasca, e se ne va con lui.
  const stage = new Group();
  stage.position.set(fx, 0, fz);
  scene.add(stage);

  // Anelli sospesi: un cerchio di metallo sottile con il filo di luce dentro.
  const frameShape = new TorusGeometry(0.46, 0.055, 10, 56);
  const wireShape = new TorusGeometry(0.39, 0.028, 8, 56);
  // Il cerchio che si stringe sull'anello mentre la goccia arriva.
  const closeShape = new TorusGeometry(0.46, 0.016, 8, 56);
  const steel = surface(new MeshStandardMaterial({ color: '#8d94a3', metalness: 0.95, roughness: 0.28 }));
  const rings = (tall ? [LOW, HIGH] : [LOW]).map((height) => {
    const material = surface(new MeshBasicMaterial({ color: CYAN, toneMapped: false }));
    const mesh = new Group();
    mesh.add(new Mesh(frameShape, steel), new Mesh(wireShape, material));
    mesh.position.set(0, height, 0);
    stage.add(mesh);
    // Un'ombra morbida dietro: il filo di luce si stacca anche davanti alle vetrine.
    const shade = new Sprite(
      surface(new SpriteMaterial({ map: halo, color: '#000000', opacity: 0.75, depthWrite: false })),
    );
    shade.scale.setScalar(2.2);
    shade.position.set(0, height, -0.2);
    stage.add(shade);
    const aura = light(CYAN, 1.3);
    aura.position.set(0, height, -0.05);
    aura.material.opacity = 0.35;
    const closing = new Mesh(
      closeShape,
      surface(new MeshBasicMaterial({ color: '#ffffff', toneMapped: false })),
    );
    closing.position.set(0, height, 0.02);
    closing.visible = false;
    stage.add(closing);
    return { mesh, material, aura, closing, flashed: -1, good: false };
  });
  // Il riflesso dell'anello sull'acqua: un cerchio di luce morbido, allungato verso chi guarda.
  const mirror = surface(
    new MeshBasicMaterial({
      map: keep(mirrorTexture()),
      color: CYAN,
      blending: AdditiveBlending,
      depthWrite: false,
      transparent: true,
      toneMapped: false,
    }),
  );
  const pool = new Mesh(new CircleGeometry(0.75, 40).rotateX(-Math.PI / 2), mirror);
  pool.position.set(0, WATER, 0.55);
  pool.scale.z = 1.9;
  pool.renderOrder = 2;
  stage.add(pool);

  // Le luci alla base dei quattro ugelli.
  const lampShape = new CircleGeometry(0.07, 20).rotateX(-Math.PI / 2);
  const lamps = ANGLES.slice(0, NOZZLES).map((angle) => {
    const material = surface(new MeshBasicMaterial({ color: '#1c3a46', toneMapped: false }));
    const mesh = new Mesh(lampShape, material);
    mesh.position.copy(nozzleAt(angle, 2.62, 0.6));
    stage.add(mesh);
    const aura = light(CYAN, 0.7);
    aura.position.copy(mesh.position);
    return { material, aura };
  });

  // Un tubo d'acqua per ogni getto della partita, e una goccia in testa.
  const stream = waterMaterial();
  materials.push(stream);
  const flights: Flight[] = chart.jets.map((jet) => {
    const angle = ANGLES[jet.nozzle]!;
    const height = jet.high ? HIGH : LOW;
    const curve = new QuadraticBezierCurve3(
      nozzleAt(angle),
      nozzleAt(angle, 1.35, height + 0.75),
      new Vector3(0, height, 0),
    );
    const mesh = new Mesh(jetGeometry(curve, SEGMENTS), stream);
    mesh.visible = false;
    mesh.frustumCulled = false;
    stage.add(mesh);
    return { water: mesh, curve };
  });

  const dropShape = new SphereGeometry(1, 10, 8);
  const bright = surface(new MeshBasicMaterial({ color: '#e8fbff', toneMapped: false }));
  const dim = surface(new MeshBasicMaterial({ color: '#3f7f98', toneMapped: false }));
  // Mai più di quattro getti in volo insieme: sei teste bastano.
  const heads = Array.from({ length: 6 }, () => {
    const mesh = new Mesh(dropShape, bright);
    mesh.visible = false;
    stage.add(mesh);
    const aura = light(CYAN, 0.55);
    aura.visible = false;
    return { mesh, aura };
  });

  // La corona di gocce quando il getto è preso: due, per i getti ravvicinati.
  const crowns = Array.from({ length: 2 }, () => {
    const mesh = new InstancedMesh(dropShape, bright, DROPS);
    mesh.visible = false;
    mesh.frustumCulled = false;
    stage.add(mesh);
    return { mesh, jet: -1 };
  });
  const speed = (() => {
    const rand = random(5);
    return Array.from({ length: DROPS }, () => [0.75 + rand() * 0.5, rand() - 0.5, 0.035 + rand() * 0.03]);
  })();
  const dummy = new Object3D();
  let nextCrown = 0;
  const seen = chart.jets.map(() => false);
  const point = new Vector3();
  const pointer = new Vector3();
  let last = 0;
  let trembling = -1;

  function burst(crown: (typeof crowns)[number], age: number, height: number): void {
    for (let i = 0; i < DROPS; i++) {
      const angle = (i / DROPS) * Math.PI * 2;
      const [push, depth, size] = speed[i]! as [number, number, number];
      // Col movimento ridotto la corona compare ferma.
      const t = reducedMotion ? 0.28 : age;
      const reach = 0.24 + t * push * 1.15;
      dummy.position.set(
        Math.cos(angle) * reach,
        height + Math.sin(angle) * reach * 0.8 - t * t * 1.9,
        depth * t * 1.4,
      );
      dummy.scale.setScalar(size * Math.max(0.15, 1 - age));
      dummy.updateMatrix();
      crown.mesh.setMatrixAt(i, dummy.matrix);
    }
    crown.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Con un riquadro stretto si allarga il campo: anelli e ugelli ci stanno tutti. */
  function frame(): void {
    const distance = camera.position.z;
    const half = Math.max(halfHeight / distance, 3.3 / (distance - 2.85) / camera.aspect);
    const fov = (2 * Math.atan(half) * 180) / Math.PI;
    if (Math.abs(fov - camera.fov) < 0.01) return;
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }

  return {
    scene,
    camera,
    contact: 0.5,
    subject: [
      ...rings.flatMap(({ mesh }) => {
        const { y } = mesh.position;
        return [new Vector3(fx - 0.6, y + 0.6, fz), new Vector3(fx + 0.6, y - 0.6, fz)];
      }),
      ...lamps.map((_, i) => nozzleAt(ANGLES[i]!, 2.62, 0.6).add(stage.position)),
    ],
    spot(drop) {
      const head = heads[0]!.mesh;
      return pointer.copy(drop && head.visible ? head.position : rings[0]!.mesh.position).add(stage.position);
    },
    nudge(now, shake) {
      for (const ring of rings) {
        ring.flashed = now;
        ring.good = false;
      }
      trembling = shake ? now : -1;
    },
    draw(state) {
      frame();
      const now = state.elapsed;
      // Il giro è ricominciato: ciò che era già successo si dimentica.
      if (now < last) {
        seen.fill(false);
        for (const ring of rings) ring.flashed = -1;
        for (const crown of crowns) crown.jet = -1;
        trembling = -1;
      }
      last = now;
      for (const ring of rings) ring.closing.visible = false;
      // I getti fissi della fontana tacciono: parlano solo quelli del gioco.
      piazza.fountain(reducedMotion ? 0 : now, 0);
      crowd.update();
      (stream.uniforms.uTime as { value: number }).value = reducedMotion ? 0 : now;

      let used = 0;
      for (const lamp of lamps) {
        lamp.material.color.set('#1c3a46');
        lamp.aura.visible = false;
      }
      for (let i = 0; i < chart.jets.length; i++) {
        const jet = chart.jets[i]!;
        const flight = flights[i]!;
        const verdict = state.verdict[i];
        const along = (now - jet.leave) / (jet.at - jet.leave);
        // Dopo l'arrivo l'acqua si stacca dall'ugello e finisce la sua corsa.
        const drained = (now - jet.at) / (chart.beat * 0.6);
        flight.water.visible = along > 0 && drained < 1;
        if (!flight.water.visible) continue;
        const to = Math.ceil(Math.min(1, along) * SEGMENTS);
        const from = Math.floor(Math.max(0, drained) * SEGMENTS);
        flight.water.geometry.setDrawRange(from * PER_SEGMENT, Math.max(0, to - from) * PER_SEGMENT);

        // Il primo getto in arrivo a quell'anello lo stringe; col movimento ridotto non si muove niente.
        const closing = rings[jet.high ? 1 : 0]!.closing;
        if (!jet.fake && !reducedMotion && verdict === null && along <= 1 && !closing.visible) {
          closing.visible = true;
          closing.scale.setScalar(1 + (1 - along) * 1.4);
        }

        if (!jet.fake && along < 0.3) {
          const lamp = lamps[jet.nozzle]!;
          lamp.material.color.set(CYAN);
          lamp.aura.visible = true;
        }
        const flying = along <= 1 || (verdict === null && now <= jet.at + chart.window);
        if (!flying || verdict === 'hit' || used >= heads.length) continue;
        const head = heads[used++]!;
        flight.curve.getPointAt(Math.min(1, along), point);
        head.mesh.visible = true;
        head.mesh.position.copy(point);
        head.mesh.material = jet.fake ? dim : bright;
        head.mesh.scale.setScalar(jet.fake ? 0.07 : 0.1);
        head.aura.visible = !jet.fake;
        head.aura.position.copy(point);
      }
      for (let i = used; i < heads.length; i++) heads[i]!.mesh.visible = heads[i]!.aura.visible = false;

      // Che cosa è appena successo: corona sui presi, anello colorato.
      for (let i = 0; i < chart.jets.length; i++) {
        const verdict = state.verdict[i];
        if (verdict === null || verdict === 'let-be' || seen[i]) continue;
        seen[i] = true;
        const ring = rings[chart.jets[i]!.high ? 1 : 0]!;
        ring.flashed = state.judgedAt[i]!;
        ring.good = verdict === 'hit';
        if (verdict !== 'hit') continue;
        const crown = crowns[nextCrown]!;
        nextCrown = (nextCrown + 1) % crowns.length;
        crown.jet = i;
      }
      for (const crown of crowns) {
        const age = crown.jet < 0 ? 1 : (now - state.judgedAt[crown.jet]!) / 0.75;
        crown.mesh.visible = age < 1;
        if (age < 1) burst(crown, Math.max(0, age), chart.jets[crown.jet]!.high ? HIGH : LOW);
      }
      for (const ring of rings) {
        const flash = ring.flashed < 0 ? 0 : Math.max(0, 1 - (now - ring.flashed) / 0.35);
        const color = flash > 0 ? (ring.good ? LIME : ORANGE) : CYAN;
        ring.material.color.set(color);
        ring.aura.material.color.set(color);
        ring.aura.material.opacity = 0.3 + flash * 0.6;
        if (!reducedMotion) ring.mesh.scale.setScalar(1 + (ring.good ? flash * 0.18 : 0));
        const shake = trembling < 0 ? 0 : Math.max(0, 1 - (now - trembling) / 0.35);
        ring.mesh.position.x = shake * Math.sin((now - trembling) * 45) * 0.08;
        if (ring === rings[0]) {
          mirror.color.copy(ring.material.color);
          mirror.opacity = 0.5 + flash * 0.5;
        }
      }
    },
    dispose() {
      scene.remove(stage);
      const shapes = new Set<BufferGeometry>([frameShape, wireShape, closeShape, lampShape, dropShape]);
      stage.traverse((node) => {
        if (node instanceof Mesh) shapes.add(node.geometry);
      });
      for (const shape of shapes) shape.dispose();
      for (const crown of crowns) crown.mesh.dispose();
      for (const material of materials) material.dispose();
      bright.dispose();
      dim.dispose();
      for (const texture of textures) texture.dispose();
      crowd.restore();
      relight();
      piazza.release();
    },
  };
}
