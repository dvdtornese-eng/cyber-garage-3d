// La fila vera sotto la pergola, vista da dentro: le lampadine del livello appese al suo filo, la presa,
// la sonda e le mollette dove il buio ha risposto.

import {
  AdditiveBlending,
  BoxGeometry,
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type Texture,
} from 'three';
import type { QualityProfile, TextKey } from '../../contracts';
import { buildBulbs, bulbAt, FILA, FILA_NAME, filaAt } from '../../world/campus/fila';
import { canvasTexture } from '../../world/campus/kit';
import { clearPeople, dimPiazza, piazzaStage } from '../../world/campus/stage';
import type { Run } from './logic';

/** Quanto è larga a schermo la parte da tenere in vista, metà per parte, in metri. */
const HALF = 4.1;
const EYE = { x: FILA.x - 5.4, y: 1.9, z: (FILA.from + FILA.to) / 2 };
/** Lampadine al secondo mentre la corrente corre. */
const FLOW = 45;

const ORANGE = '#ff9a2e';
const WARM = new Color('#ff9d33').multiplyScalar(1.5);
// Le sospette hanno il vetro quasi bianco e un alone freddo: spente si devono vedere bene contro il cielo.
const SUSPECT = new Color('#7f9fd8').multiplyScalar(0.6);
const PALE = new Color('#a9b6d6');
// Le assolte senza corrente: vetro scuro e nessun alone, così non si confondono con le sospette.
const CLEARED = new Color('#17181c');
const NONE = new Color('#000000');

function haloTexture() {
  return canvasTexture(64, 64, (paint) => {
    const light = paint.createRadialGradient(32, 32, 0, 32, 32, 32);
    light.addColorStop(0, 'rgba(255,255,255,0.85)');
    light.addColorStop(0.3, 'rgba(255,255,255,0.3)');
    light.addColorStop(1, 'rgba(255,255,255,0)');
    paint.fillStyle = light;
    paint.fillRect(0, 0, 64, 64);
  });
}

/** Ciò che lo schermo deve mostrare oltre a quel che dice la partita. */
export interface Show {
  /** La lampadina sotto il segno. */
  cursor: number;
  /** `null` finché si gioca; poi se si è indovinato. */
  ending: boolean | null;
}

export interface BulbView {
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly contact: number;
  /** La lampadina più vicina al punto dello schermo (da -1 a 1), o -1 se si è lontani dalla fila. */
  /** Ciò che non deve mai uscire dallo schermo. */
  readonly subject: readonly Vector3[];
  pick(x: number, y: number): number;
  /** Il posto di una lampadina: per la prova guidata. */
  at(index: number): Vector3;
  draw(run: Run, show: Show, delta: number): void;
  dispose(): void;
}

export function createBulbView(
  count: number,
  tests: number,
  setup: { quality: QualityProfile; reflections: Texture; t(key: TextKey): string },
  reducedMotion: boolean,
): BulbView {
  const camera = new PerspectiveCamera(46, 16 / 9, 0.1, 400);
  camera.position.set(EYE.x, EYE.y, EYE.z);
  camera.lookAt(FILA.x, 2.4, EYE.z);
  camera.updateMatrixWorld();
  const stage = piazzaStage({ camera, ...setup });
  const { scene } = stage;
  const restoreLight = dimPiazza(scene, 0.3);
  const people = clearPeople(scene, (x, z) => x > EYE.x - 1 && x < FILA.x + 0.5 && z > 4 && z < 14);
  const own = scene.getObjectByName(FILA_NAME);
  if (own) own.visible = false;

  const world = new Group();
  scene.add(world);
  // Più ce ne sono, più sono piccole.
  const size = count <= 10 ? 3.2 : count <= 16 ? 2.5 : count <= 24 ? 2 : count <= 32 ? 1.65 : 1.5;
  const bulbs = buildBulbs(count, size);
  world.add(bulbs.group);

  const matrix = new Matrix4();
  const hidden = new Matrix4().makeScale(0, 0, 0);

  const halo = haloTexture();
  const halos = new InstancedMesh(
    new PlaneGeometry(0.26 + 0.1 * size, 0.26 + 0.1 * size).rotateY(-Math.PI / 2),
    new MeshBasicMaterial({
      map: halo,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
    count,
  );
  for (let i = 0; i < count; i++) {
    halos.setMatrixAt(i, matrix.makeTranslation(bulbs.points[i]!));
    halos.setColorAt(i, SUSPECT);
  }

  // La presa: una scatola sul palo, con la sua spia.
  const plug = new Group();
  const box = new Mesh(
    new BoxGeometry(0.16, 0.22, 0.16),
    new MeshStandardMaterial({ color: '#2a2d31', roughness: 0.5, metalness: 0.4 }),
  );
  const led = new Mesh(
    new SphereGeometry(0.022, 10, 8),
    new MeshBasicMaterial({ color: new Color('#a8f030').multiplyScalar(1.8) }),
  );
  led.position.set(-0.09, 0.04, 0);
  plug.add(box, led);
  filaAt(0.02, plug.position);
  plug.position.y -= 0.08;

  // La sonda: una pinza arancione a cavallo del filo, con la spia che risponde.
  const clip = new Group();
  const jaw = new Mesh(
    new BoxGeometry(0.09, 0.15, 0.065),
    new MeshStandardMaterial({ color: ORANGE, roughness: 0.45 }),
  );
  const answer = new MeshBasicMaterial();
  const eye = new Mesh(new SphereGeometry(0.03, 10, 8), answer);
  eye.position.set(-0.055, 0.03, 0);
  clip.add(jaw, eye);
  // La sonda si deve vedere anche su una fila lunga.
  clip.scale.setScalar(2.5);
  clip.visible = false;

  const pegs = new InstancedMesh(
    new BoxGeometry(0.035, 0.17, 0.05),
    new MeshStandardMaterial({ color: '#b8402c', roughness: 0.6 }),
    tests,
  );
  for (let i = 0; i < tests; i++) pegs.setMatrixAt(i, hidden);

  const ring = new Mesh(
    new TorusGeometry(0.05 + 0.028 * size, 0.026, 8, 28).rotateY(Math.PI / 2),
    new MeshBasicMaterial({ color: new Color(ORANGE).multiplyScalar(1.5) }),
  );
  // Se si sbaglia, un cerchio ben spesso dice dov'era.
  const found = new Mesh(
    new TorusGeometry(0.08 + 0.03 * size, 0.032, 10, 32).rotateY(Math.PI / 2),
    ring.material,
  );
  found.visible = false;
  world.add(halos, plug, clip, pegs, ring, found);

  // 0 sospetta, 1 accesa perché già assolta.
  const state = new Int8Array(count).fill(-1);
  /** 0 sospetta, 1 accesa, 2 assolta ma spenta: in serie, oltre il guasto non arriva corrente. */
  const light = (index: number, next: 0 | 1 | 2): void => {
    if (state[index] === next) return;
    state[index] = next;
    bulbs.set(index, next === 1, next === 1 ? undefined : next === 2 ? CLEARED : PALE);
    halos.setColorAt(index, next === 1 ? WARM : next === 2 ? NONE : SUSPECT);
    halos.instanceColor!.needsUpdate = true;
  };
  for (let i = 0; i < count; i++) light(i, 0);

  const spot = new Vector3();
  let aspect = 0;
  let flow = 0;
  let probed = 0;
  let beat = 0;

  /** Il punto del filo fra la lampadina `at` e la successiva. */
  const between = (at: number, out: Vector3) => filaAt(bulbAt(at + 0.5, count), out);

  return {
    scene,
    camera,
    contact: 0.3,
    subject: bulbs.points.flatMap((point) => [
      point.clone().setY(point.y + 0.2),
      point.clone().setY(point.y - 0.2),
    ]),
    at: (index) => bulbs.points[index]!,
    pick(x, y) {
      let best = -1;
      // Le distanze in altezza di schermo: la fila è stretta in orizzontale, larga di tolleranza in verticale.
      let near = 0.2;
      for (let i = 0; i < count; i++) {
        spot.copy(bulbs.points[i]!).project(camera);
        const d = Math.hypot((spot.x - x) * camera.aspect, (spot.y - y) * 0.6);
        if (d < near) {
          near = d;
          best = i;
        }
      }
      return best;
    },
    draw(run, { cursor, ending }, delta) {
      if (camera.aspect !== aspect) {
        aspect = camera.aspect;
        camera.fov = (2 * Math.atan(HALF / (FILA.x - EYE.x) / aspect) * 180) / Math.PI;
        camera.updateProjectionMatrix();
      }
      people.update();

      // Si accende ciò che riceve corrente: le assolte prima del guasto. Quelle assolte di là restano spente
      // e si fanno scure. Trovata la colpevole si ripara e va tutto; sbagliando si vede fin dove arrivava.
      const want = ending === null ? run.low : ending ? count : run.broken;
      const last = run.probes[run.probes.length - 1];
      flow = reducedMotion ? want : Math.min(want, flow + FLOW * delta);
      for (let i = 0; i < count; i++) light(i, i < flow ? 1 : ending === null && i > run.high ? 2 : 0);

      if (run.probes.length !== probed) {
        probed = run.probes.length;
        clip.visible = true;
        between(last!, clip.position);
        answer.color.set(run.broken > last! ? '#a8f030' : '#ff5a36').multiplyScalar(1.8);
        let pegged = 0;
        for (let k = 0; k < probed; k++) {
          const at = run.probes[k]!;
          if (run.broken > at) continue;
          between(at, spot);
          pegs.setMatrixAt(pegged++, matrix.makeTranslation(spot.x, spot.y + 0.07, spot.z));
        }
        pegs.instanceMatrix.needsUpdate = true;
      }
      if (ending !== null) clip.visible = false;

      ring.visible = ending !== false;
      // Rimasta una sola, il cerchio la stringe e pulsa: è quella da confermare.
      const sole = ending === null && run.low === run.high;
      ring.position.copy(bulbs.points[ending ? run.broken : sole ? run.low : cursor]!);
      beat += delta;
      ring.scale.setScalar(sole && !reducedMotion ? 1.25 + 0.15 * Math.sin(beat * 6) : sole ? 1.3 : 1);
      found.visible = ending === false;
      found.position.copy(bulbs.points[run.broken]!);
    },
    dispose() {
      people.restore();
      restoreLight();
      if (own) own.visible = true;
      scene.remove(world);
      bulbs.dispose();
      for (const mesh of [halos, pegs]) {
        mesh.geometry.dispose();
        (mesh.material as MeshBasicMaterial).dispose();
        mesh.dispose();
      }
      found.geometry.dispose();
      for (const mesh of [box, led, jaw, eye, ring]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      halo.dispose();
      stage.release();
    },
  };
}
