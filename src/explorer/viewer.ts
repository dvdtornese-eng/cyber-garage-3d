// Stato 3D di un oggetto smontabile: vista esplosa, parte scelta, percorsi. Niente HTML né mouse.

import * as THREE from 'three';
import type { ExplorableObject, Id, ObjectFlow } from '../contracts';
import { disposeTree } from '../rendering/dispose';

const FLOW_COLORS: Record<ObjectFlow['kind'], number> = {
  energy: 0xffb13d,
  signal: 0x4fe0ff,
  motion: 0xc58bff,
};
const PULSES = 14;
const HIGHLIGHT = new THREE.Color(0x6b4a00);

interface PartState {
  id: Id;
  node: THREE.Object3D;
  home: THREE.Vector3;
  explode: THREE.Vector3;
  /** Pezzi interni che si staccano ancora, con il loro spostamento. */
  inner: { node: THREE.Object3D; home: THREE.Vector3; explode: THREE.Vector3 }[];
  materials: THREE.Material[];
  /** Ritardo sull'inizio dell'animazione, 0..0.3: le parti non partono tutte insieme. */
  delay: number;
}

export interface Viewer {
  /** Contiene il modello e le linee dei percorsi. */
  group: THREE.Group;
  setExploded(on: boolean, instant?: boolean): void;
  exploded(): boolean;
  select(id: Id | null): void;
  selected(): Id | null;
  showFlow(id: Id | null): void;
  flow(): Id | null;
  pick(raycaster: THREE.Raycaster): Id | null;
  /** Centro della parte nello spazio della scena, o null. */
  partCenter(id: Id, target?: THREE.Vector3): THREE.Vector3 | null;
  /** Punto più alto della parte, per le etichette. */
  partTop(id: Id, target?: THREE.Vector3): THREE.Vector3 | null;
  /** Sfera che contiene l'oggetto, montato o smontato. */
  bounds(exploded: boolean): THREE.Sphere;
  /** true finché c'è qualcosa che si muove. */
  update(delta: number): boolean;
  dispose(): void;
}

export function createViewer(
  object: ExplorableObject,
  model: THREE.Object3D,
  reducedMotion: boolean,
): Viewer {
  const group = new THREE.Group();
  group.add(model);
  model.updateMatrixWorld(true);

  const parts: PartState[] = object.parts.flatMap((part, index) => {
    const node = model.getObjectByName(part.node);
    if (!node) {
      console.error(`Parte «${part.id}»: nel modello manca il nodo «${part.node}»`);
      return [];
    }
    const materials: THREE.Material[] = [];
    const inner: PartState['inner'] = [];
    node.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        // I materiali dei modelli caricati sono condivisi: se ne tinge una copia.
        if (object.model.kind === 'asset') {
          child.material = Array.isArray(child.material)
            ? child.material.map((item) => item.clone())
            : child.material.clone();
        }
        materials.push(...[child.material].flat());
      }
      const extra = child.userData.explode as [number, number, number] | undefined;
      if (child !== node && extra) {
        inner.push({ node: child, home: child.position.clone(), explode: new THREE.Vector3(...extra) });
      }
    });
    const delay = (index / Math.max(1, object.parts.length - 1)) * 0.3;
    return [
      {
        id: part.id,
        node,
        home: node.position.clone(),
        explode: new THREE.Vector3(...part.explode),
        inner,
        materials,
        delay,
      },
    ];
  });
  const byNode = new Map(parts.map((part) => [part.node, part.id]));
  const center = new THREE.Box3();

  let target = 0;
  let progress = 0;
  let selectedId: Id | null = null;
  let flowId: Id | null = null;
  let time = 0;

  // Il centro di ogni parte rispetto al suo nodo, misurato una volta sola.
  const heights = new Map<Id, number>();
  const centers = new Map(
    parts.map((part) => {
      const box = center.setFromObject(part.node);
      heights.set(part.id, (box.max.y - box.min.y) / 2);
      return [part.id, part.node.worldToLocal(box.getCenter(new THREE.Vector3()))];
    }),
  );

  // Un filo tratteggiato riporta ogni parte sollevata al suo posto sulla scheda.
  const lifted = parts.filter((part) => part.explode.lengthSq() > 0);
  const ends = new Float32Array(lifted.length * 6);
  const guides = new THREE.LineSegments(
    new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(ends, 3)),
    new THREE.LineDashedMaterial({ color: 0xc8ff4d, transparent: true, opacity: 0.65 }),
  );
  guides.frustumCulled = false;
  guides.visible = false;

  function drawGuides(amount: number): void {
    guides.visible = amount > 0;
    if (!guides.visible) return;
    lifted.forEach((part, i) => {
      partCenter(part.id, point);
      const home = point.clone().sub(part.node.position).add(part.home);
      home.toArray(ends, i * 6);
      point.toArray(ends, i * 6 + 3);
    });
    guides.geometry.getAttribute('position').needsUpdate = true;
    guides.computeLineDistances();
    Object.assign(guides.material, { dashSize: size * 0.018, gapSize: size * 0.012 });
  }

  function place(amount: number): void {
    for (const part of parts) {
      const raw = THREE.MathUtils.clamp((amount - part.delay) / 0.7, 0, 1);
      const eased = raw * raw * (3 - 2 * raw);
      part.node.position.copy(part.home).addScaledVector(part.explode, eased);
      for (const piece of part.inner)
        piece.node.position.copy(piece.home).addScaledVector(piece.explode, eased);
    }
    model.updateMatrixWorld(true);
    drawGuides(amount);
  }

  function partCenter(id: Id, out = new THREE.Vector3()): THREE.Vector3 | null {
    const local = centers.get(id);
    const part = parts.find((item) => item.id === id);
    return local && part ? part.node.localToWorld(out.copy(local)) : null;
  }

  // Percorso: un tubo per tratto, ad arco sopra la scheda, con pallini che scorrono.
  const flowGroup = new THREE.Group();
  group.add(flowGroup);
  group.add(guides);
  let curves: THREE.QuadraticBezierCurve3[] = [];
  let pulses: THREE.InstancedMesh | null = null;
  const matrix = new THREE.Matrix4();
  const point = new THREE.Vector3();
  const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3()).x;

  function buildFlow(): void {
    disposeTree(flowGroup);
    flowGroup.clear();
    curves = [];
    pulses = null;
    const flow = object.flows?.find((item) => item.id === flowId);
    if (!flow) return;
    const color = FLOW_COLORS[flow.kind];
    const points = flow.partIds.flatMap((id) => partCenter(id) ?? []);
    for (let i = 1; i < points.length; i++) {
      const from = points[i - 1]!;
      const to = points[i]!;
      const middle = from.clone().add(to).multiplyScalar(0.5);
      middle.y += size * 0.12 + Math.abs(to.y - from.y) * 0.2;
      const curve = new THREE.QuadraticBezierCurve3(from, middle, to);
      curves.push(curve);
      flowGroup.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(curve, 24, size * 0.006, 6),
          new THREE.MeshBasicMaterial({ color }),
        ),
      );
    }
    for (const at of points) {
      const dot = new THREE.Mesh(
        new THREE.SphereGeometry(size * 0.016, 10, 8),
        new THREE.MeshBasicMaterial({ color }),
      );
      dot.position.copy(at);
      flowGroup.add(dot);
    }
    pulses = new THREE.InstancedMesh(
      new THREE.SphereGeometry(size * 0.013, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      PULSES,
    );
    // Si muovono su tutta la scheda: la sfera di ingombro iniziale non basta.
    pulses.frustumCulled = false;
    flowGroup.add(pulses);
    movePulses();
  }

  function movePulses(): void {
    if (!pulses || curves.length === 0) return;
    for (let i = 0; i < PULSES; i++) {
      // Con il movimento ridotto i pallini restano fermi, fitti verso l'arrivo per indicare il verso.
      const step = reducedMotion ? (i / PULSES) ** 0.6 : (i / PULSES + time * 0.18) % 1;
      const along = step * curves.length;
      const index = Math.min(curves.length - 1, Math.floor(along));
      curves[index]!.getPoint(along - index, point);
      const scale = reducedMotion ? 0.4 + step * 0.8 : 1;
      matrix.makeScale(scale, scale, scale).setPosition(point);
      pulses.setMatrixAt(i, matrix);
    }
    pulses.instanceMatrix.needsUpdate = true;
  }

  // Colori di partenza, da cui attenuare e a cui tornare.
  const original = new Map(
    parts
      .flatMap((part) => part.materials)
      .map((material) => {
        const colored = material as THREE.MeshLambertMaterial;
        return [material, { color: colored.color?.clone(), emissive: colored.emissive?.clone() }];
      }),
  );

  function paint(): void {
    for (const part of parts) {
      const chosen = part.id === selectedId;
      for (const material of part.materials) {
        const colored = material as THREE.MeshLambertMaterial;
        const start = original.get(material)!;
        // Le altre parti si attenuano, quella scelta si accende.
        if (start.color)
          colored.color.copy(start.color).multiplyScalar(selectedId === null || chosen ? 1 : 0.38);
        if (start.emissive) colored.emissive.copy(chosen ? HIGHLIGHT : start.emissive);
      }
    }
  }

  const spheres = [false, true].map((open) => {
    place(open ? 1 : 0);
    return new THREE.Box3().setFromObject(model).getBoundingSphere(new THREE.Sphere());
  });
  place(0);

  return {
    group,
    setExploded(on, instant = false) {
      target = on ? 1 : 0;
      if (instant || reducedMotion) {
        progress = target;
        place(progress);
        buildFlow();
      }
    },
    exploded: () => target === 1,
    select(id) {
      selectedId = id;
      paint();
    },
    selected: () => selectedId,
    showFlow(id) {
      flowId = id;
      buildFlow();
    },
    flow: () => flowId,
    pick(raycaster) {
      for (const hit of raycaster.intersectObject(model, true)) {
        for (let node: THREE.Object3D | null = hit.object; node; node = node.parent) {
          const id = byNode.get(node);
          if (id) return id;
        }
      }
      return null;
    },
    partCenter,
    partTop(id, out) {
      const point = partCenter(id, out);
      if (point) point.y += heights.get(id) ?? 0;
      return point;
    },
    bounds: (exploded) => spheres[exploded ? 1 : 0]!,
    update(delta) {
      let moving = false;
      if (progress !== target) {
        const step = delta / 0.9;
        progress = target > progress ? Math.min(target, progress + step) : Math.max(target, progress - step);
        place(progress);
        // Il percorso si nasconde mentre le parti si muovono e si ridisegna una volta sola, all'arrivo.
        flowGroup.visible = progress === target;
        if (flowGroup.visible) buildFlow();
        moving = true;
      }
      if (pulses && !reducedMotion) {
        time += delta;
        movePulses();
        moving = true;
      }
      return moving;
    },
    dispose() {
      disposeTree(group);
      group.clear();
    },
  };
}
