// La piazza vera, di lato: una passerella di legno con salite e discese, la bici che la percorre da
// sinistra a destra e, in alto, il primo piano della trasmissione.

import {
  BoxGeometry,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  Shape,
  ShapeGeometry,
  Vector3,
  type BufferGeometry,
} from 'three';
import type { ModelScope, QualityProfile, TextKey } from '../../contracts';
import { withSurfaces } from '../../rendering/surfaces';
import { canvasTexture, merge, paint, roundedRect } from '../../world/campus/kit';
import {
  clearPeople,
  dimPiazza,
  keepInView,
  piazzaStage,
  setAside,
  type Spot,
} from '../../world/campus/stage';
import { createBike, createDrivetrain, createKit } from './bike';
import { FRONT, heightAt, REAR, type GearState, type Kind, type Ride, type Slope } from './logic';
import { createRider } from './rider';

/** Dove corre la passerella nella piazza, e quanto sta alta da terra. */
const Z = 15.6;
const BASE = 0.45;
const WIDE = 0.9;
/** Distanza dell'obiettivo, mezzo campo che deve stare sempre in vista. */
const AWAY = 9;
const HALF_W = 3.9;
const HALF_H = 2.1;
/** Quanto sta più avanti della bici il centro dell'inquadratura: di più sul telefono in orizzontale,
 * così chi pedala passa a sinistra della targhetta del livello e può salire fino a lei. */
const LEAD = 1.7;
const LEAD_LOW = 2.4;

const TINT: Readonly<Record<Kind, string>> = { climb: '#ff7a33', rise: '#ffd21f', drop: '#38c6e8' };

export interface GearView {
  readonly scene: ReturnType<typeof piazzaStage>['scene'];
  readonly camera: PerspectiveCamera;
  readonly contact: number;
  /** Dove sta la bici nella scena, per scintille e camera. */
  readonly at: [number, number, number];
  draw(state: GearState, gear: number, delta: number): void;
  /** Per la prova guidata: la prossima pendenza. */
  spot(state: GearState): Vector3;
  dispose(): void;
}

export interface GearSetup {
  quality: QualityProfile;
  reflections: Parameters<typeof piazzaStage>[0]['reflections'];
  models: ModelScope;
  reducedMotion: boolean;
  canvas: HTMLElement;
  frame: HTMLElement;
  /** I comandi in fondo, che non devono coprire la bici. */
  below: HTMLElement;
  t(key: TextKey): string;
}

export function createGearView(run: Ride, setup: GearSetup): GearView {
  const { reducedMotion, t } = setup;
  const camera = new PerspectiveCamera(30, 16 / 9, 0.1, 200);
  const piazza = piazzaStage({ camera, ...setup });
  const scene = piazza.scene;
  const relight = dimPiazza(scene, 0.8);

  /** La passerella sta in mezzo alla piazza, qualunque sia la sua lunghezza. */
  const x0 = -run.length / 2;
  const crowd = clearPeople(scene, (_, z) => z > Z - 1.2 && z < Z + AWAY);
  const spots: Spot[] = [];
  for (let x = -24; x <= 24; x += 2) for (const z of [Z, Z + 2.4, Z + 4.8, Z + 7.2]) spots.push([x, z, 1.7]);
  const clear = setAside(scene, spots);
  clear(true);

  const stage = new Group();
  scene.add(stage);
  const kit = createKit();
  const { keep } = kit;
  const wood = keep(withSurfaces(new MeshStandardMaterial({ vertexColors: true })));
  const bright = keep(new MeshBasicMaterial({ vertexColors: true, fog: false }));

  // La passerella: assi, fianco, filo colorato sulle pendenze, montanti fino a terra.
  const planks: BufferGeometry[] = [];
  const marks: BufferGeometry[] = [];
  const high = (d: number) => BASE + heightAt(run, d);
  /** Un listello lungo il percorso, fra due distanze: il suo filo di sopra sta `below` sotto le assi. */
  const strip = (from: number, to: number, below: number, thick: number, z: number, depth: number) => {
    const a = high(from);
    const b = high(to);
    const geometry = new BoxGeometry(to - from, thick, depth);
    const position = geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++)
      position.setY(
        i,
        position.getY(i) - below - thick / 2 + a + (b - a) * (position.getX(i) / (to - from) + 0.5),
      );
    geometry.computeVertexNormals();
    return geometry.translate(x0 + (from + to) / 2, 0, Z + z);
  };
  const edges = [-5, ...run.slopes.flatMap((s) => [s.start, s.start + s.length]), run.length + 5];
  for (let i = 0; i + 1 < edges.length; i++) {
    const from = edges[i]!;
    const to = edges[i + 1]!;
    if (to - from < 0.01) continue;
    const slope = i % 2 ? run.slopes[(i - 1) / 2] : undefined;
    const count = Math.max(1, Math.round((to - from) / 0.42));
    const step = (to - from) / count;
    for (let k = 0; k < count; k++)
      planks.push(
        paint(
          strip(from + k * step, from + (k + 1) * step - 0.025, 0, 0.09, 0, WIDE),
          k % 2 ? '#c8986a' : '#b9824f',
          'wood',
        ),
      );
    planks.push(paint(strip(from, to, 0.09, 0.2, WIDE / 2 - 0.07, 0.06), '#5d3f28', 'wood'));
    marks.push(
      paint(
        strip(from, to, 0.012, slope ? 0.085 : 0.035, WIDE / 2 + 0.012, 0.015),
        slope ? TINT[slope.kind] : '#efe6d2',
      ),
    );
    if (!slope) continue;
    // Punte di freccia sul fianco: puntano dove si va, inclinate come la strada.
    const tilt = Math.atan2(slope.to - slope.from, slope.length);
    for (const k of [0.25, 0.5, 0.75]) {
      const d = from + (to - from) * k;
      for (const side of [-1, 1]) {
        const bar = new BoxGeometry(0.19, 0.035, 0.012)
          .rotateZ(-side * 0.7)
          .translate(-0.06, side * 0.058, 0)
          .rotateZ(tilt)
          .translate(x0 + d, high(d) - 0.19, Z + WIDE / 2 - 0.03);
        marks.push(paint(bar, TINT[slope.kind]));
      }
    }
  }
  for (let d = -4.6; d < run.length + 5; d += 1.3) {
    const top = high(d) - 0.08;
    for (const z of [-0.34, 0.34])
      planks.push(paint(new BoxGeometry(0.08, top, 0.08).translate(x0 + d, top / 2, Z + z), '#3d4a5c'));
    planks.push(paint(new BoxGeometry(0.16, 0.04, 0.9).translate(x0 + d, 0.02, Z), '#3d4a5c'));
  }

  // Il traguardo: una bandiera a scacchi appena oltre il punto in cui la bici si ferma.
  const end = run.length - 0.25;
  const pole = high(end) + 2.3;
  planks.push(paint(new BoxGeometry(0.07, pole, 0.07).translate(x0 + end, pole / 2, Z - 0.6), '#3d4a5c'));
  for (let i = 0; i < 5; i++)
    for (let row = 0; row < 3; row++)
      marks.push(
        paint(
          new BoxGeometry(0.17, 0.17, 0.02).translate(
            x0 + end + 0.12 + i * 0.17,
            pole - 0.09 - row * 0.17,
            Z - 0.6,
          ),
          (i + row) % 2 ? '#1b1d21' : '#f4f0e6',
        ),
      );

  // Le bandiere del vento, con la punta dalla parte in cui soffia.
  const windy = run.slopes.filter((slope) => slope.wind);
  const cloth = new Shape().moveTo(0, 0).lineTo(0.85, -0.2).lineTo(0, -0.44);
  const flags = windy.map((slope) => {
    const x = x0 + slope.start - 0.2;
    const foot = high(slope.start);
    planks.push(
      paint(new BoxGeometry(0.06, foot + 2.1, 0.06).translate(x, (foot + 2.1) / 2, Z - 0.65), '#dfe4ea'),
    );
    const flag = new Mesh(
      keep(
        merge([
          paint(
            new ExtrudeGeometry(cloth, { depth: 0.02, bevelEnabled: false }),
            slope.wind < 0 ? '#ff5a48' : '#8fe36a',
          ),
        ]),
      ),
      bright,
    );
    flag.position.set(x, foot + 2.08, Z - 0.65);
    flag.scale.x = slope.wind;
    stage.add(flag);
    return flag;
  });
  // Le bandiere contro vento sono specchiate: si vedono da tutte e due le parti.
  bright.side = DoubleSide;
  const streaks = new InstancedMesh(
    keep(new BoxGeometry(0.55, 0.018, 0.018)),
    keep(new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.6, depthWrite: false })),
    Math.max(1, windy.length * 6),
  );
  streaks.count = windy.length * 6;
  streaks.frustumCulled = false;
  stage.add(streaks);

  const track = new Mesh(keep(merge(planks)), wood);
  track.receiveShadow = true;
  stage.add(track, new Mesh(keep(merge(marks)), bright));

  // Il telo del cantiere davanti a certe pendenze, con il cartello sopra.
  const tarpArt = canvasTexture(256, 128, (ctx) => {
    ctx.fillStyle = '#3f6d8f';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 5;
    for (let x = 14; x < 256; x += 38) {
      ctx.beginPath();
      ctx.moveTo(x, 20);
      ctx.quadraticCurveTo(x + 14, 70, x, 128);
      ctx.stroke();
    }
    for (let x = -20; x < 260; x += 32) {
      ctx.fillStyle = '#ff9a2e';
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 16, 0);
      ctx.lineTo(x + 34, 18);
      ctx.lineTo(x + 18, 18);
      ctx.fill();
    }
  });
  const tarpSkin = keep(new MeshStandardMaterial({ map: tarpArt, roughness: 0.85, side: DoubleSide }));
  const signArt = (kind: Kind) =>
    canvasTexture(256, 192, (ctx) => {
      ctx.fillStyle = '#ffd21f';
      ctx.fillRect(0, 0, 256, 192);
      ctx.strokeStyle = '#15181d';
      ctx.lineWidth = 10;
      ctx.strokeRect(8, 8, 240, 176);
      ctx.fillStyle = '#15181d';
      ctx.beginPath();
      const rise = kind === 'rise' ? 38 : 88;
      ctx.moveTo(36, 124);
      ctx.lineTo(220, 124);
      ctx.lineTo(kind === 'drop' ? 36 : 220, 124 - rise);
      ctx.fill();
      ctx.font = 'bold 40px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(t(`mg-gear.sign.${kind}`), 128, 170);
    });
  const arts = new Map<Kind, MeshBasicMaterial>();
  const covers = run.slopes
    .filter((slope) => slope.hidden)
    .map((slope) => {
      const top = high(slope.from > slope.to ? slope.start : slope.start + slope.length) + 0.25;
      const wide = slope.length + 0.5;
      // Pende a pieghe dal suo tubo, fra due pali.
      const cloth = new PlaneGeometry(wide, top, 36, 1).translate(0, top / 2, 0);
      const folds = cloth.getAttribute('position');
      for (let i = 0; i < folds.count; i++) folds.setZ(i, Math.sin(folds.getX(i) * 11) * 0.06);
      cloth.computeVertexNormals();
      const tarp = new Mesh(keep(cloth), tarpSkin);
      const middle = x0 + slope.start + slope.length / 2;
      tarp.position.set(middle, 0, Z + WIDE / 2 + 0.12);
      const frame = [-wide / 2, wide / 2].map((dx) =>
        paint(
          new CylinderGeometry(0.035, 0.035, top + 0.06, 8).translate(middle + dx, top / 2, Z + 0.57),
          '#3d4a5c',
        ),
      );
      frame.push(paint(new BoxGeometry(wide, 0.06, 0.06).translate(middle, top, Z + 0.57), '#3d4a5c'));
      stage.add(new Mesh(keep(merge(frame)), wood));
      let board = arts.get(slope.kind);
      if (!board) {
        const map = signArt(slope.kind);
        board = keep(new MeshBasicMaterial({ map, color: '#e8e8e8' }));
        arts.set(slope.kind, board);
      }
      const sign = new Mesh(keep(new PlaneGeometry(1.04, 0.78)), board);
      // A cavallo del tubo: sopra i comandi anche sul telefono.
      sign.position.set(middle - wide / 2 + 0.72, top + 0.12, Z + WIDE / 2 + 0.22);
      stage.add(tarp, sign);
      return { slope, tarp, sign };
    });

  // La bici, chi la guida e la sua ombra.
  const bike = createBike(kit);
  stage.add(bike.group);
  const rider = createRider(bike.group, setup.models);
  const shade = new Mesh(
    keep(new CircleGeometry(1, 20).rotateX(-Math.PI / 2)),
    keep(new MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.32, depthWrite: false })),
  );
  shade.scale.set(0.85, 1, 0.3);
  stage.add(shade);

  // Il primo piano della catena: un riquadro fermo in alto a sinistra.
  const lens = new Group();
  const back = new Mesh(
    keep(new ShapeGeometry(roundedRect(0.9, 0.5, 0.08))),
    keep(new MeshBasicMaterial({ color: '#101820', fog: false })),
  );
  const rim = new Mesh(keep(new ShapeGeometry(roundedRect(0.93, 0.53, 0.095))), kit.mark);
  rim.position.z = -0.12;
  back.position.z = -0.11;
  const close = createDrivetrain(kit);
  close.group.position.set(0.21, -0.32, 0);
  lens.add(rim, back, close.group);
  stage.add(lens);

  const dummy = new Object3D();
  const low = matchMedia('(max-height: 450px)');
  const points = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  const ray = new Vector3();
  const side = new Vector3();
  const forward = new Vector3();
  const at: [number, number, number] = [0, 0, Z];
  const pointer = new Vector3();
  let eye = NaN;
  let clock = 0;

  /** Il punto del mondo, a distanza `d`, che cade sul pixel (x, y) della tela. */
  function onScreen(x: number, y: number, w: number, h: number, d: number, into: Vector3): void {
    into.set((x / w) * 2 - 1, 1 - (y / h) * 2, 0.5).unproject(camera);
    into.sub(camera.position);
    into.multiplyScalar(d / into.dot(forward)).add(camera.position);
  }

  function placeLens(): void {
    const screen = setup.canvas.getBoundingClientRect();
    const free = setup.frame.getBoundingClientRect();
    if (!screen.height || !free.height) return;
    const wide = low.matches ? 132 : Math.min(270, Math.max(150, free.height * 0.48));
    // Sul telefono la lente sta a sinistra dello spazio della bici, che le lascia il posto.
    const left = low.matches ? 8 : free.left - screen.left + 10;
    const top = free.top - screen.top + (low.matches ? 2 : 10);
    camera.updateMatrixWorld();
    camera.getWorldDirection(forward);
    onScreen(left + wide / 2, top + wide * 0.29, screen.width, screen.height, 3, ray);
    onScreen(left + wide, top + wide * 0.29, screen.width, screen.height, 3, side);
    lens.position.copy(ray);
    lens.quaternion.copy(camera.quaternion);
    lens.scale.setScalar((side.distanceTo(ray) * 2) / 0.93);
  }

  function frame(): void {
    const tangent = Math.max(HALF_H / AWAY, HALF_W / AWAY / camera.aspect);
    const fov = (2 * Math.atan(tangent) * 180) / Math.PI;
    if (Math.abs(fov - camera.fov) < 0.01) return;
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }

  const covering = (slope: Slope, state: GearState) => state.distance + FRONT < slope.start - 0.7;

  return {
    scene,
    camera,
    contact: 0.3,
    at,
    spot(state) {
      const slope = run.slopes[state.next] ?? run.slopes.at(-1)!;
      const d = slope.start + slope.length / 2;
      return pointer.set(x0 + d, high(d), Z + WIDE / 2);
    },
    draw(state, gear, delta) {
      clock += delta;
      const d = state.distance;
      const x = x0 + d;
      const behind = high(d - REAR);
      const ahead = high(d + FRONT);
      const pitch = Math.atan2(ahead - behind, FRONT + REAR);
      const y = behind + ((ahead - behind) * REAR) / (FRONT + REAR);
      bike.group.position.set(x, y, Z);
      bike.group.rotation.z = pitch;
      // Piantati si dondola.
      const strain = !reducedMotion && (state.effort === 'hard' || state.waiting) && state.cadence < 2;
      bike.group.rotation.x = strain ? Math.sin(clock * 9) * 0.03 : 0;
      bike.group.updateMatrixWorld(true);
      bike.pose(d, state.crank, gear);
      close.pose(state.crank, gear);
      const lean = 0.5 + Math.max(0, pitch) * 0.7 + (strain ? 0.14 * Math.abs(Math.sin(clock * 5)) : 0);
      // Fermo per sempre: un piede scende a terra.
      rider.pose(state.crank, lean, state.lost && state.speed < 0.2);
      shade.position.set(x + 0.05, y + 0.012, Z);
      shade.rotation.z = pitch;
      at[0] = x;
      at[1] = y + 0.5;

      const seen = (heightAt(run, d) + heightAt(run, d + 3.4)) / 2 + BASE;
      eye = Number.isNaN(eye) ? seen : eye + (seen - eye) * Math.min(1, delta * 2.5);
      frame();
      const lead = low.matches ? LEAD_LOW : LEAD;
      camera.position.set(x + lead, eye + 2.1, Z + AWAY);
      camera.lookAt(x + lead, eye + 0.75, Z);

      for (const cover of covers) {
        const full = covering(cover.slope, state);
        const now = cover.tarp.scale.y;
        const goal = full ? 1 : 0.001;
        cover.tarp.scale.y = reducedMotion ? goal : now + (goal - now) * Math.min(1, delta * 10);
        cover.tarp.visible = cover.tarp.scale.y > 0.02;
        cover.sign.visible = cover.tarp.scale.y > 0.7;
      }
      for (const [i, flag] of flags.entries())
        if (!reducedMotion) flag.rotation.y = Math.sin(clock * 7 + i) * 0.28;
      for (let i = 0; i < streaks.count; i++) {
        const slope = windy[Math.floor(i / 6)]!;
        const k = i % 6;
        const span = slope.length + 1.6;
        const flow = reducedMotion ? 0 : clock * 2.6 * slope.wind;
        const s = (((k * 0.37 * span + flow) % span) + span) % span;
        dummy.position.set(
          x0 + slope.start - 0.8 + s,
          high(slope.start + slope.length / 2) + 0.35 + ((k * 0.53) % 1) * 1.5,
          Z + (k % 2 ? 0.55 : -0.45),
        );
        dummy.updateMatrix();
        streaks.setMatrixAt(i, dummy.matrix);
      }
      streaks.instanceMatrix.needsUpdate = true;
      crowd.update();

      // Bici, testa e la strada che arriva restano in vista, sopra i comandi.
      points[0]!.set(x - 0.85, y - 0.05, Z + WIDE / 2);
      points[1]!.set(x + 0.1, y + 1.85, Z);
      points[2]!.set(x + 4.2, high(d + 4.2), Z + WIDE / 2);
      points[3]!.set(x + 1, y - 0.05, Z + WIDE / 2);
      // A partita finita i comandi spariscono e l'inquadratura resta com'è.
      if (!setup.below.hidden) keepInView(camera, setup.canvas, setup.frame, points, setup.below);
      lens.visible = !setup.below.hidden;
      if (lens.visible) placeLens();
    },
    dispose() {
      rider.dispose();
      scene.remove(stage);
      stage.traverse((node) => {
        if (node instanceof InstancedMesh) node.dispose();
      });
      tarpArt.dispose();
      for (const board of arts.values()) board.map?.dispose();
      kit.dispose();
      clear(false);
      crowd.restore();
      relight();
      piazza.release();
    },
  };
}
