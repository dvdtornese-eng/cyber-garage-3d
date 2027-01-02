// Il circuito al neon vero, sul retro del Garage: specchi lucidi che girano, il raggio con il suo alone
// e la polvere che ci passa dentro, il nodo che si riempie.

import {
  AdditiveBlending,
  BoxGeometry,
  CircleGeometry,
  Color,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  OctahedronGeometry,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  TorusGeometry,
  Vector3,
  type BufferGeometry,
  type Material,
  type Texture,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { QualityProfile, TextKey } from '../../contracts';
import { canvasTexture } from '../../world/campus/kit';
import { clearPeople, dimPiazza, piazzaStage } from '../../world/campus/stage';
import type { Cell, Run } from './logic';
import { buildBoard, glintTexture, plate } from './parts';

/** Il centro del pannello sul muro del retro (x, y) e il piano su cui stanno i pezzi (z). */
const AT = { x: -2.9, y: 2.2, z: -29.27 };
const AWAY = 4;
/** Metri da tenere in vista, metà per parte. */
const HALF = { w: 3.3, h: 1.6 };
const DUST = 36;
const SEGMENTS = 48;

const CYAN = new Color('#5fe4ff');
const LIME = new Color('#a8f030');
const ORANGE = new Color('#ff9a2e');

/** Sfumatura di traverso: l'alone del raggio. */
function glowTexture() {
  return canvasTexture(4, 64, (paint) => {
    const light = paint.createLinearGradient(0, 0, 0, 64);
    light.addColorStop(0, 'rgba(255,255,255,0)');
    light.addColorStop(0.5, 'rgba(255,255,255,0.75)');
    light.addColorStop(1, 'rgba(255,255,255,0)');
    paint.fillStyle = light;
    paint.fillRect(0, 0, 4, 64);
  });
}

export interface Show {
  /** Lo specchio scelto. */
  cursor: number;
  calm: boolean;
}

export interface MazeView {
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly contact: number;
  /** Lo specchio sotto il punto dello schermo (da -1 a 1), o -1. */
  /** Ciò che non deve mai uscire dallo schermo. */
  readonly subject: readonly Vector3[];
  pick(x: number, y: number): number;
  /** Dove sta sullo schermo il bordo basso del nodo d'arrivo, in frazioni del riquadro (0..1). */
  goal(): readonly [number, number];
  /** Il centro di una cella, anche appena fuori griglia: per la prova guidata. */
  at(where: Cell): Vector3;
  draw(run: Run, show: Show, delta: number): void;
  dispose(): void;
}

export function createMazeView(
  run: Run,
  setup: { quality: QualityProfile; reflections: Texture; t(key: TextKey): string },
  reducedMotion: boolean,
): MazeView {
  const { rows, cols, mirrors, walls, entry, target } = run.puzzle;
  // La griglia si centra con il bersaglio compreso, così le celle sono le più grandi possibili.
  const top = Math.min(0, target[0]);
  const bottom = Math.max(rows - 1, target[0]);
  const right = Math.max(cols - 1, target[1]);
  const midRow = (top + bottom) / 2;
  const midCol = (right - 1) / 2;
  const cell = Math.min(4.4 / (right + 2), 2.24 / (bottom - top + 1.1), 0.52);
  // Un filo più in basso del centro: in alto c'è il cartellino del livello.
  const midY = AT.y - 0.1;
  const camera = new PerspectiveCamera(46, 16 / 9, 0.1, 400);
  camera.position.set(AT.x, AT.y, AT.z - AWAY);
  camera.lookAt(AT.x, AT.y, AT.z);
  camera.updateMatrixWorld();
  const stage = piazzaStage({ camera, ...setup });
  const { scene } = stage;
  const restoreLight = dimPiazza(scene, 0.4);
  const people = clearPeople(
    scene,
    (x, z) => x > AT.x - 4 && x < AT.x + 4 && z > AT.z - AWAY - 1 && z < AT.z,
  );

  /** Dove sta una cella: le colonne vanno verso destra sullo schermo, cioè verso le x che scendono. */
  const place = ([r, c]: Cell, out: Vector3, z = AT.z) =>
    out.set(AT.x - (c - midCol) * cell, midY - (r - midRow) * cell, z);

  const world = new Group();
  scene.add(world);
  const dummy = new Object3D();
  const spot = new Vector3();
  const other = new Vector3();
  const pointer = new Vector3();

  /** Tante copie dello stesso pezzo, già ai loro posti. */
  const copies = (
    geometry: BufferGeometry,
    material: Material,
    at: readonly Cell[],
    z = AT.z,
  ): InstancedMesh => {
    const mesh = new InstancedMesh(geometry, material, at.length);
    at.forEach((where, i) => {
      place(where, dummy.position, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    world.add(mesh);
    return mesh;
  };

  const spotOf = (where: Cell) => {
    const { x, y } = place(where, spot);
    return { x, y };
  };
  world.add(
    buildBoard({
      mirrors: mirrors.map(spotOf),
      walls: walls.map(spotOf),
      source: spotOf([entry, -1]),
      target: spotOf(target),
      cell,
      at: AT,
      reach: ((right + 2) / 2) * cell,
    }),
  );

  const dots: Cell[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) dots.push([r, c]);
  copies(
    new CircleGeometry(cell * 0.045, 8).rotateY(Math.PI),
    new MeshBasicMaterial({ color: '#2b5a7a' }),
    dots,
    AT.z + 0.03,
  );
  const mirror = plate(cell);
  const glint = glintTexture();
  const frames = copies(
    mirror.frame,
    new MeshStandardMaterial({ color: '#7d8a9b', roughness: 0.3, metalness: 0.95, emissive: '#1a2230' }),
    mirrors,
    AT.z - 0.02,
  );
  const faces = copies(
    mirror.face,
    new MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.04,
      metalness: 1,
      envMapIntensity: 2.6,
      // Il riflesso obliquo si vede anche su quelli al buio.
      emissive: '#9db6d6',
      emissiveMap: glint,
      emissiveIntensity: 0.8,
    }),
    mirrors,
    AT.z - 0.02,
  );
  // Dove il raggio colpisce, la ghiera prende il suo riflesso.
  const arcs = [0.35, 1.35].map((turn) =>
    new TorusGeometry(cell * 0.46, cell * 0.034, 6, 16, Math.PI * 0.42).rotateZ(Math.PI * turn),
  );
  const lit = copies(
    mergeGeometries(arcs)!,
    new MeshBasicMaterial({ color: CYAN.clone().multiplyScalar(1.4) }),
    mirrors,
    AT.z - 0.035,
  );

  // La luce nel beccuccio e il vetro del bersaglio, spento finché non arriva il raggio.
  const lens = new Mesh(
    new CircleGeometry(cell * 0.075, 16).rotateY(Math.PI),
    new MeshBasicMaterial({ color: CYAN.clone().multiplyScalar(1.8) }),
  );
  place([entry, -1], lens.position, AT.z - 0.05);
  lens.position.x -= cell * 0.44;
  lens.position.z -= cell * 0.2;
  const glass = new Mesh(
    new CircleGeometry(cell * 0.28, 28).rotateY(Math.PI),
    new MeshStandardMaterial({ color: '#123232', roughness: 0.05, metalness: 0.6, envMapIntensity: 3 }),
  );
  place(target, glass.position, AT.z - 0.02);
  const ring = new Mesh(
    new TorusGeometry(cell * 0.28, cell * 0.018, 6, 32),
    new MeshBasicMaterial({ color: ORANGE.clone().multiplyScalar(1.4) }),
  );
  place(target, ring.position, AT.z - 0.05);
  const fill = new Mesh(
    new CircleGeometry(cell * 0.27, 28).rotateY(Math.PI),
    new MeshBasicMaterial({ color: LIME.clone().multiplyScalar(1.7) }),
  );
  fill.position.copy(ring.position);
  fill.scale.setScalar(0.001);
  for (const arc of arcs) arc.dispose();
  world.add(lens, glass, ring, fill);

  // Il raggio: un filo chiaro e, intorno, il suo alone.
  // Senza il bagliore dell'alta, il colore deve venire dal raggio stesso e da un alone più largo.
  const plain = setup.quality.level !== 'high';
  const core = new InstancedMesh(
    new BoxGeometry(1, cell * (plain ? 0.09 : 0.05), 0.012),
    // Il tono di scena sbianca i colori accesi: senza bagliore il raggio lo salta e resta ciano.
    new MeshBasicMaterial({
      color: plain ? new Color('#6fe9ff') : CYAN.clone().multiplyScalar(1.25),
      toneMapped: !plain,
    }),
    SEGMENTS,
  );
  const halo = glowTexture();
  const aura = new InstancedMesh(
    new PlaneGeometry(1, cell * (plain ? 0.62 : 0.36)).rotateY(Math.PI),
    new MeshBasicMaterial({
      map: halo,
      color: plain ? new Color('#12b4f0') : CYAN,
      toneMapped: !plain,
      transparent: true,
      opacity: plain ? 0.9 : 0.55,
      blending: AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
    SEGMENTS,
  );
  const dust = new InstancedMesh(
    new OctahedronGeometry(cell * 0.022),
    new MeshBasicMaterial({
      color: '#dff8ff',
      transparent: true,
      opacity: 0.85,
      blending: AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
    DUST,
  );

  const chosen = new Mesh(
    new TorusGeometry(cell * 0.77, 0.009, 6, 4).rotateZ(Math.PI / 4),
    new MeshBasicMaterial({ color: '#ffffff' }),
  );
  const stuck = new Mesh(
    new TorusGeometry(cell * 0.56, 0.014, 8, 32),
    new MeshBasicMaterial({ color: ORANGE.clone().multiplyScalar(1.6) }),
  );
  world.add(core, aura, dust, chosen, stuck);
  core.frustumCulled = aura.frustumCulled = dust.frustumCulled = false;

  /** Gli estremi dei tratti del raggio, x e y: si riscrivono a ogni giro di specchio. */
  const legs = new Float32Array(SEGMENTS * 4);
  let count = 0;
  let length = 0;
  let drawn: Run['beam'] | null = null;

  function lay(): void {
    const { points, end } = run.beam;
    count = Math.min(SEGMENTS, points.length - 1);
    length = 0;
    const blocked = end !== null && walls.some(([r, c]) => r === end[0] && c === end[1]);
    for (let i = 0; i < count; i++) {
      place(points[i]!, spot, AT.z - 0.05);
      place(points[i + 1]!, other, AT.z - 0.05);
      // Contro un ostacolo il raggio si ferma sulla sua faccia, non nel mezzo.
      if (blocked && i === count - 1)
        other.addScaledVector(dummy.position.subVectors(spot, other).normalize(), cell * 0.42);
      legs.set([spot.x, spot.y, other.x, other.y], i * 4);
      const span = Math.hypot(other.x - spot.x, other.y - spot.y);
      length += span;
      dummy.position.addVectors(spot, other).multiplyScalar(0.5);
      dummy.rotation.set(0, 0, Math.atan2(other.y - spot.y, other.x - spot.x));
      dummy.scale.set(span, 1, 1);
      dummy.updateMatrix();
      core.setMatrixAt(i, dummy.matrix);
      dummy.position.z -= 0.012;
      dummy.updateMatrix();
      aura.setMatrixAt(i, dummy.matrix);
    }
    mirrors.forEach((where, i) => {
      place(where, dummy.position, AT.z - 0.035);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(run.beam.hit.includes(i) ? 1 : 0);
      dummy.updateMatrix();
      lit.setMatrixAt(i, dummy.matrix);
    });
    lit.instanceMatrix.needsUpdate = true;
    core.count = aura.count = count;
    core.instanceMatrix.needsUpdate = aura.instanceMatrix.needsUpdate = true;
  }

  const angles = Float32Array.from(run.puzzle.start, (mirror, i) => {
    return (mirror === '/' ? 0.75 : 0.25) * Math.PI + (run.turns[i]! * Math.PI) / 2;
  });
  let clock = 0;
  let full = 0;
  let aspect = 0;

  return {
    scene,
    camera,
    contact: 0.3,
    // La tavola intera, con il beccuccio e il bersaglio fuori griglia.
    subject: [top - 0.5, bottom + 0.5].flatMap((r) =>
      [-1.5, right + 0.5].map((c) => place([r, c], new Vector3())),
    ),
    at: (where) => place(where, pointer, AT.z - 0.05),
    goal() {
      camera.updateMatrixWorld();
      spot.copy(ring.position);
      spot.y -= cell * 0.38;
      spot.project(camera);
      return [(spot.x + 1) / 2, (1 - spot.y) / 2];
    },
    pick(x, y) {
      spot.set(x, y, 0.5).unproject(camera).sub(camera.position);
      const reach = (AT.z - camera.position.z) / spot.z;
      spot.multiplyScalar(reach).add(camera.position);
      const c = Math.round((AT.x - spot.x) / cell + midCol);
      const r = Math.round((midY - spot.y) / cell + midRow);
      return mirrors.findIndex(([row, col]) => row === r && col === c);
    },
    draw(now, { cursor, calm }, delta) {
      if (camera.aspect !== aspect) {
        aspect = camera.aspect;
        const half = Math.max(HALF.h, HALF.w / aspect);
        camera.fov = (2 * Math.atan(half / AWAY) * 180) / Math.PI;
        camera.updateProjectionMatrix();
      }
      people.update();
      clock += delta;

      // Gli specchi girano sempre dallo stesso verso, un quarto alla volta.
      let moving = false;
      for (let i = 0; i < mirrors.length; i++) {
        const want = (now.puzzle.start[i] === '/' ? 0.75 : 0.25) * Math.PI + (now.turns[i]! * Math.PI) / 2;
        const angle = reducedMotion ? want : Math.min(want, angles[i]! + delta * 9);
        if (angle < want) moving = true;
        angles[i] = angle;
        place(mirrors[i]!, dummy.position, AT.z - 0.02);
        dummy.rotation.set(0, 0, angle);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        frames.setMatrixAt(i, dummy.matrix);
        faces.setMatrixAt(i, dummy.matrix);
      }
      frames.instanceMatrix.needsUpdate = faces.instanceMatrix.needsUpdate = true;

      // Il raggio si sposta quando lo specchio è arrivato.
      if (!moving && drawn !== now.beam) {
        drawn = now.beam;
        lay();
      }

      for (let i = 0; i < DUST; i++) {
        let along = ((i * 0.618 + clock * (reducedMotion ? 0 : 0.12)) % 1) * length;
        let leg = 0;
        for (; leg < count - 1; leg++) {
          const span = Math.hypot(
            legs[leg * 4 + 2]! - legs[leg * 4]!,
            legs[leg * 4 + 3]! - legs[leg * 4 + 1]!,
          );
          if (along <= span) break;
          along -= span;
        }
        const [ax, ay, bx, by] = [legs[leg * 4]!, legs[leg * 4 + 1]!, legs[leg * 4 + 2]!, legs[leg * 4 + 3]!];
        const t = along / (Math.hypot(bx - ax, by - ay) || 1);
        const drift = Math.sin(clock * 2 + i * 7) * cell * 0.08;
        dummy.position.set(ax + (bx - ax) * t + drift, ay + (by - ay) * t - drift * 0.6, AT.z - 0.08);
        dummy.rotation.set(clock + i, i, 0);
        dummy.scale.setScalar(0.6 + ((i * 7) % 5) * 0.2);
        dummy.updateMatrix();
        dust.setMatrixAt(i, dummy.matrix);
      }
      dust.instanceMatrix.needsUpdate = true;

      full = now.done && drawn === now.beam ? Math.min(1, full + delta * (reducedMotion ? 99 : 2.5)) : 0;
      fill.scale.setScalar(Math.max(0.001, full));
      ring.material.color.copy(full > 0 ? LIME : ORANGE).multiplyScalar(1.4);
      // Il bersaglio pulsa piano finché non è acceso.
      ring.scale.setScalar(full > 0 || reducedMotion ? 1 : 1.06 + 0.1 * Math.sin(clock * 3));
      lens.material.color.copy(CYAN).multiplyScalar(1.8);

      chosen.visible = !now.done;
      place(mirrors[cursor]!, chosen.position, AT.z - 0.07);
      const last = now.beam.hit[now.beam.hit.length - 1];
      stuck.visible = calm && !now.done && last !== undefined;
      if (last !== undefined) place(mirrors[last]!, stuck.position, AT.z - 0.06);
    },
    dispose() {
      people.restore();
      restoreLight();
      scene.remove(world);
      world.traverse((node) => {
        if (!(node instanceof Mesh)) return;
        node.geometry.dispose();
        (node.material as Material).dispose();
        if (node instanceof InstancedMesh) node.dispose();
      });
      halo.dispose();
      glint.dispose();
      stage.release();
    },
  };
}
