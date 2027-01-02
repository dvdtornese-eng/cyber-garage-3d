// La gabbia vera vista da chi pilota dietro la rete: gli anelli sui loro treppiedi, il drone del banco,
// la sua ombra a terra per leggere la distanza e, quando c'è aria, il ventilatore con i nastri.

import * as THREE from 'three';
import lightUrl from '../../assets/rooms/drones-light.webp?url';
import light from '../../assets/rooms/drones-light.json';
import { isTouch } from '../../explorer/touch';
import { disposeTree } from '../../rendering/dispose';
import { HOOPS } from '../../world/garage/rooms/drones/flight';
import { addRoom } from '../shell/room';
import { keepInView, onScreen } from '../strato-su-strato/inview';
import { createStage, keepWidth } from '../shell/stage';
import type { ShellContext } from '../shell/types';
import { depth, FAR, heightAt, NEAR, NET, windAt, type Flight, type Level, type Ring } from './logic';

/** Quanto è largo il drone in volo, in metri: passa anche nell'anello più stretto. */
const SPAN = 0.55;

/** Il pilone da gara a metà gabbia: starebbe in mezzo alla rotta. */
const PYLON = [3.75, -0.1] as const;
const PARKED = [6.1, -2.55] as const;

/** Ciò che nella stanza starebbe fra chi pilota e il volo: pilone, anelli fermi, montanti e varco della rete. */
function inTheWay({ x, y, z }: THREE.Vector3): boolean {
  if (y > 0.008 && y < 2.2 && Math.hypot(x - PYLON[0], z - PYLON[1]) < 0.75) return true;
  // Un secondo drone fermo sulla piazzola si confonde col proprio quando si vola basso.
  if (y > 0.08 && y < 0.6 && Math.hypot(x - PARKED[0], z - PARKED[1]) < 0.6) return true;
  if (y < 0.08) return false;
  if (
    x > 0.3 &&
    x < 0.95 &&
    y < 4 &&
    (Math.abs(Math.abs(z) - 1.2) < 0.3 || (z > -0.35 && z < 1.5 && y < 2.75))
  )
    return true;
  return y < 3.6 && HOOPS.some(({ at }) => Math.hypot(x - at[0], z - at[2]) < 0.85);
}

/** La camera di chi pilota. `low`: telefono di traverso, in alto c'è la testata: la scena si allontana e scende. */
export function pose(camera: THREE.PerspectiveCamera, low: boolean): void {
  camera.fov = 42;
  camera.position.set(-1.9, 2.05, 0);
  camera.lookAt(3.6, 1.6, 0);
  if (low) {
    camera.zoom = 0.8;
    camera.setViewOffset(camera.aspect, 1, 0, -0.07, camera.aspect, 1);
  }
  camera.updateProjectionMatrix();
}

/** Fin dove arrivano il drone e gli anelli: tutto questo deve restare in vista. */
export function extremes(level: Level, rings: readonly Ring[]): THREE.Vector3[] {
  const points: THREE.Vector3[] = [];
  for (const x of [NEAR, (NEAR + FAR) / 2, FAR])
    for (const y of [NET.y[0] - 0.08, NET.y[1] + 0.08])
      for (const side of [-1, 0, 1]) points.push(new THREE.Vector3(x, y, side * (NET.z[1] + SPAN / 2)));
  const radius = level.width / 2 + 0.07;
  for (const ring of rings) {
    const lift = ring.moving ? 0.45 : 0;
    points.push(
      new THREE.Vector3(ring.x, ring.y + lift + radius, ring.z),
      new THREE.Vector3(ring.x, ring.y - lift - radius, ring.z),
      new THREE.Vector3(ring.x, ring.y, ring.z - radius),
      new THREE.Vector3(ring.x, ring.y, ring.z + radius),
    );
  }
  return points;
}

export function createRingScene(
  context: Pick<ShellContext, 'environment' | 'models' | 'quality' | 'reducedMotion' | 'canvas' | 'host'>,
  flight: Flight,
) {
  const stage = createStage(context, true);
  const { scene, camera, mesh, standard, keep } = stage;
  pose(camera, isTouch() && window.innerHeight <= 560);
  keepWidth(scene, camera);
  const points = extremes(flight.level, flight.rings);
  const unkeep = keepInView(scene, camera, context.canvas, context.host, (base) => onScreen(base, points));
  const removeRoom = addRoom(scene, context.models, {
    model: 'room-drones',
    light: lightUrl,
    scale: light.scala,
    at: [0, 0, 0],
    glow: 0.9,
    hide: inTheWay,
  });

  const radius = flight.level.width / 2;
  const alloy = standard('#aab2b9', 0.35, 0.85);
  const dark = standard('#2b3036', 0.6, 0.4);
  const led = (color: string) => keep(new THREE.MeshBasicMaterial({ color }));
  const colours = { now: led('#ff9d1f'), next: led('#5d6a72'), hit: led('#9dee2a'), miss: led('#ff3d2e') };

  // Due anelli bastano: quello da passare e, spento, quello che viene dopo.
  // Quello dopo è in trasparenza: si capisce quale è più vicino.
  const faint = (material: THREE.MeshStandardMaterial) => {
    const copy = keep(material.clone());
    copy.transparent = true;
    copy.opacity = 0.35;
    copy.depthWrite = false;
    return copy;
  };
  const ghost = { alloy: faint(alloy), dark: faint(dark) };
  colours.next.transparent = true;
  colours.next.opacity = 0.45;
  const hoop = (far = false) => {
    const metal = far ? ghost.alloy : alloy;
    const base = far ? ghost.dark : dark;
    const group = new THREE.Group();
    const ring = new THREE.Group();
    mesh(new THREE.TorusGeometry(radius + 0.04, 0.03, 10, 64).rotateY(Math.PI / 2), metal, [0, 0, 0], ring);
    const strip = mesh(
      new THREE.TorusGeometry(radius, 0.016, 8, 64).rotateY(Math.PI / 2),
      colours.next,
      [0, 0, 0],
      ring,
    );
    strip.castShadow = false;
    const pole = mesh(new THREE.CylinderGeometry(0.018, 0.018, 1, 10), metal, [0, 0, 0], group);
    const foot = mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.05, 24), base, [0, 0.025, 0], group);
    group.add(ring);
    scene.add(group);
    return {
      group,
      strip,
      place(x: number, y: number, z: number): void {
        group.position.set(x, 0, z);
        ring.position.y = y;
        const tall = Math.max(0.05, y - radius - 0.05);
        pole.scale.y = tall;
        pole.position.y = tall / 2;
        foot.visible = true;
      },
    };
  };
  const hoops = [hoop(), hoop(true)];
  /** L'anello appena passato resta un attimo, verde o rosso. */
  const passed = hoop();
  let flash = 0;
  let shown = 0;

  // Dove stava il pilone la luce cotta lascia il suo buio: lo copre una piazzola.
  const pad = [PYLON[0], 0.006, PYLON[1]] as const;
  mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.012, 48), dark, pad);
  mesh(new THREE.TorusGeometry(0.43, 0.012, 6, 64).rotateX(Math.PI / 2), colours.now, [
    pad[0],
    0.014,
    pad[2],
  ]).castShadow = false;

  // La riga a terra sotto l'anello: dice quanto è lontano.
  const line = mesh(new THREE.BoxGeometry(0.06, 0.012, flight.level.width), colours.now, [0, 0.03, 0]);
  line.castShadow = false;
  const shade = mesh(
    new THREE.CircleGeometry(SPAN * 0.45, 24).rotateX(-Math.PI / 2),
    keep(
      new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.42, depthWrite: false }),
    ),
    [0, 0.035, 0],
  );
  shade.castShadow = false;
  const plumb = mesh(new THREE.BoxGeometry(0.006, 1, 0.006), colours.next, [0, 0, 0]);
  plumb.castShadow = false;

  // Il drone del banco di montaggio.
  const drone = new THREE.Group();
  scene.add(drone);
  // Due spie verso chi pilota: il drone si trova con un'occhiata anche davanti alle finestre scure.
  for (const side of [-1, 1]) {
    const spot = mesh(
      new THREE.SphereGeometry(0.022, 10, 8),
      colours.hit,
      [-0.13, 0.015, side * 0.11],
      drone,
    );
    spot.castShadow = false;
  }
  const blades: THREE.Object3D[] = [];
  let gone = false;
  let model: THREE.Object3D | undefined;
  void context.models.load('object-drone').then(({ root }) => {
    if (gone) return;
    model = root;
    const radio = root.getObjectByName('radio');
    if (radio) radio.visible = false;
    for (const corner of ['front-left', 'front-right', 'rear-left', 'rear-right']) {
      const blade = root.getObjectByName(`propeller-${corner}`);
      if (blade) blades.push(blade);
    }
    const frame = root.getObjectByName('frame') ?? root;
    const box = new THREE.Box3().setFromObject(frame);
    const size = box.getSize(new THREE.Vector3());
    const scale = SPAN / Math.max(size.x, size.z);
    const centre = box.getCenter(new THREE.Vector3());
    root.scale.setScalar(scale);
    root.position.copy(centre).multiplyScalar(-scale);
    // Il davanti del modello guarda verso -z; in gabbia si va verso +x.
    const turned = new THREE.Group();
    turned.rotation.y = -Math.PI / 2;
    turned.add(root);
    drone.add(turned);
  });

  // Il ventilatore e i suoi nastri, uno per lato: si vede quello che soffia.
  const fans = flight.level.wind
    ? [1, -1].map((way) => {
        const group = new THREE.Group();
        group.position.set(3.4, 0, -way * 2.9);
        mesh(new THREE.TorusGeometry(0.4, 0.045, 10, 40), dark, [0, 2.5, 0], group);
        mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.1, 10), alloy, [0, 1.05, 0], group);
        mesh(new THREE.CylinderGeometry(0.25, 0.3, 0.06, 24), dark, [0, 0.03, 0], group);
        const rotor = new THREE.Group();
        rotor.position.y = 2.5;
        for (let i = 0; i < 3; i++) {
          const blade = mesh(new THREE.BoxGeometry(0.12, 0.34, 0.012), alloy, [0, 0, 0], rotor);
          blade.geometry.translate(0, 0.19, 0);
          blade.rotation.z = (i * Math.PI * 2) / 3;
        }
        group.add(rotor);
        const ribbons = [-0.25, 0, 0.25].map((lift) => {
          const geometry = new THREE.PlaneGeometry(1.5, 0.05, 18, 1)
            .translate(0.75, 0, 0)
            .rotateY(-Math.PI / 2);
          const ribbon = mesh(
            geometry,
            keep(new THREE.MeshBasicMaterial({ color: '#ff9d1f', side: THREE.DoubleSide })),
            [0, 2.5 + lift, 0],
            group,
          );
          // Lungo z, dalla griglia verso il centro della gabbia.
          ribbon.scale.z = way;
          ribbon.castShadow = false;
          return ribbon;
        });
        scene.add(group);
        return { way, group, rotor, ribbons };
      })
    : [];

  function ripple(time: number, ribbon: THREE.Mesh, seed: number): void {
    const position = ribbon.geometry.getAttribute('position');
    const calm = context.reducedMotion ? 0 : 1;
    for (let i = 0; i < position.count; i++) {
      const along = Math.abs(position.getZ(i));
      const side = i < position.count / 2 ? 0.025 : -0.025;
      position.setY(i, side + Math.sin(along * 5 - time * 9 + seed) * 0.06 * along * calm);
    }
    position.needsUpdate = true;
  }

  let spin = 0;
  const target = new THREE.Vector3();

  return {
    scene,
    camera,
    /** La profondità a cui si trova il drone: lì si indica il punto. */
    get reach(): number {
      return depth(flight.s);
    },
    /** Il centro dell'anello da passare; null quando non ce ne sono più. */
    get ring(): THREE.Vector3 | null {
      const next = flight.rings[flight.next];
      return next && !flight.over ? target.set(next.x, heightAt(next, flight.t), next.z) : null;
    },
    update(delta: number): void {
      const x = depth(flight.s);
      drone.position.set(x, flight.y, flight.z);
      // Si inclina dalla parte in cui sta andando.
      drone.rotation.set(flight.vz * 0.16, 0, -0.1);
      shade.position.set(x, 0.035, flight.z);
      plumb.scale.y = Math.max(0.01, flight.y - 0.14);
      plumb.position.set(x, plumb.scale.y / 2, flight.z);
      spin += delta * 34;
      for (const blade of blades) blade.rotation.y = spin;

      if (flight.next !== shown) {
        const done = flight.rings[shown]!;
        passed.place(done.x, heightAt(done, flight.t), done.z);
        passed.strip.material = flight.last?.why === 'hit' ? colours.hit : colours.miss;
        flash = 0.8;
        shown = flight.next;
      }
      flash -= delta;
      passed.group.visible = flash > 0;
      hoops.forEach((each, i) => {
        const ring = flight.rings[flight.next + i];
        each.group.visible = !!ring && !flight.over;
        if (!ring) return;
        each.place(ring.x, heightAt(ring, flight.t), ring.z);
        each.strip.material = i ? colours.next : colours.now;
      });
      const now = flight.rings[flight.next];
      line.visible = !!now && !flight.over;
      if (now) line.position.set(now.x, 0.03, now.z);

      if (!fans.length) return;
      const wind = windAt(flight.level, flight.t);
      for (const fan of fans) {
        const blows = Math.sign(wind) === fan.way;
        fan.group.visible = blows;
        if (!context.reducedMotion) fan.rotor.rotation.z = spin * 0.5;
        if (blows) fan.ribbons.forEach((ribbon, i) => ripple(flight.t, ribbon, i * 2));
      }
    },
    dispose(): void {
      gone = true;
      unkeep();
      if (model) disposeTree(model);
      removeRoom();
      stage.dispose();
    },
  };
}
