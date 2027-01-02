import {
  AnimationMixer,
  BufferGeometry,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  Raycaster,
  SkinnedMesh,
  Triangle,
  Vector3,
} from 'three';
import { describe, expect, it } from 'vitest';
import { loadModel } from './glb';

const PEOPLE = [
  'avatar-female',
  'avatar-male',
  'npc-ada',
  'npc-amal',
  'npc-elio',
  'npc-lina',
  'npc-miro',
  'npc-nives',
  'npc-rocco',
  'npc-teo',
  'npc-tullio',
  'npc-vera',
];

/** La maglia del corpo, nella posa di partenza, con i punti a bocca chiusa e aperta (metri). */
async function body(name: string) {
  const model = await loadModel(name);
  if (name.startsWith('npc-')) model.scene.name = name;
  model.scene.updateMatrixWorld(true);
  // Le ciocche stanno in una maglia a parte, con le stesse forme a zero: serve quella del viso.
  const meshes: SkinnedMesh[] = [];
  model.scene.traverse((node) => {
    if (node instanceof SkinnedMesh && node.morphTargetDictionary) meshes.push(node);
  });
  const moves = (candidate: SkinnedMesh) => {
    const shape =
      candidate.geometry.morphAttributes.position![candidate.morphTargetDictionary!['mouth-open']!]!;
    return Array.from({ length: shape.count }, (_, i) => Math.abs(shape.getY(i))).reduce((a, b) => a + b, 0);
  };
  const mesh = meshes.sort((a, b) => moves(b) - moves(a))[0]!;
  const points = (open: number) => {
    mesh.morphTargetInfluences![mesh.morphTargetDictionary!['mouth-open']!] = open;
    mesh.morphTargetInfluences![mesh.morphTargetDictionary!['smile']!] = 0;
    return Array.from({ length: mesh.geometry.attributes.position!.count }, (_, i) =>
      mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld),
    );
  };
  const closed = points(0);
  const drop = points(1).map((point, i) => point.y - closed[i]!.y);
  // L'interno della bocca può stare in una maglia a parte (negli avatar ha il colore per vertice).
  const inner: Vector3[] = [];
  model.scene.traverse((node) => {
    if (!(node instanceof SkinnedMesh)) return;
    const color = node.geometry.attributes.color;
    if (!color) return;
    for (let i = 0; i < color.count; i++)
      if (color.getX(i) < 0.1 && color.getY(i) < 0.02)
        inner.push(node.getVertexPosition(i, new Vector3()).applyMatrix4(node.matrixWorld));
  });
  return { mesh, closed, drop, inner };
}

/** Dove stanno le labbra: l'altezza e la sporgenza dei punti che la bocca aperta abbassa di più. */
function lips(closed: Vector3[], drop: number[]) {
  const moving = closed.filter((point, i) => drop[i]! < -0.005 && Math.abs(point.x) < 0.012);
  return {
    y: Math.max(...moving.map((point) => point.y)),
    front: Math.max(...moving.map((point) => point.z)),
  };
}

describe('la bocca vista da vicino', () => {
  it.each(PEOPLE)('%s non lascia affiorare l’interno della bocca dalle labbra', async (name) => {
    const { closed, drop, inner } = await body(name);
    const mouth = lips(closed, drop);
    const inside = inner.filter(
      (point) =>
        Math.abs(point.x) < 0.035 && Math.abs(point.y - mouth.y) < 0.015 && point.z > mouth.front - 0.04,
    );
    expect(inside.length).toBeGreaterThan(10);
    expect(mouth.front - Math.max(...inside.map((point) => point.z))).toBeGreaterThan(0.005);
  });

  it.each(PEOPLE)('%s aprendo la bocca non si tira dietro lembi fra un labbro e l’altro', async (name) => {
    const { mesh, closed, drop } = await body(name);
    const mouth = lips(closed, drop);
    const index = mesh.geometry.index!;
    const near = (i: number) =>
      Math.abs(closed[i]!.x) < 0.012 &&
      Math.abs(closed[i]!.y - mouth.y) < 0.01 &&
      closed[i]!.z > mouth.front - 0.012;
    let stretch = 0;
    for (let t = 0; t < index.count; t += 3) {
      const corners = [index.getX(t), index.getX(t + 1), index.getX(t + 2)];
      if (!corners.every(near)) continue;
      const moves = corners.map((i) => drop[i]!);
      stretch = Math.max(stretch, Math.max(...moves) - Math.min(...moves));
    }
    expect(stretch).toBeLessThan(0.0055);
  });
});

describe('la figura', () => {
  it('Ada non ha punte di stoffa sopra le spalle', async () => {
    const { closed } = await body('npc-ada');
    const top = (from: number, to: number) =>
      Math.max(...closed.filter((p) => Math.abs(p.x) >= from && Math.abs(p.x) < to).map((p) => p.y));
    // A braccia aperte la linea scende dal collo verso il gomito, senza risalire.
    expect(top(0.11, 0.15) - top(0.18, 0.23)).toBeGreaterThan(0.008);
  });

  it.each(PEOPLE)('%s in piedi non sta in mezzo affondo', async (name) => {
    const { scene, animations } = await loadModel(name);
    if (name.startsWith('npc-')) scene.name = name;
    const where = (bone: string) => scene.getObjectByName(bone)!.getWorldPosition(new Vector3());
    for (const clip of animations.filter((item) => ['idle', 'talk', 'work'].includes(item.name))) {
      const mixer = new AnimationMixer(scene);
      mixer.clipAction(clip).play();
      for (const moment of [0, 0.25, 0.5, 0.75]) {
        mixer.setTime(clip.duration * moment);
        scene.updateMatrixWorld(true);
        const step = where('foot_l').sub(where('foot_r'));
        const hips = where('thigh_l').sub(where('thigh_r'));
        expect(Math.abs(step.z), `${clip.name}: un piede avanti`).toBeLessThan(0.12);
        expect(Math.abs(step.x), `${clip.name}: piedi larghi`).toBeLessThan(Math.abs(hips.x) + 0.08);
      }
      mixer.stopAllAction();
    }
  });

  it.each([
    'avatar-female',
    'npc-ada',
    'npc-amal',
    'npc-elio',
    'npc-lina',
    'npc-nives',
    'npc-rocco',
    'npc-teo',
    'npc-vera',
  ])('%s al banco tiene tutte e due le mani appena sopra il piano', async (name) => {
    const { scene, animations } = await loadModel(name);
    if (name.startsWith('npc-')) scene.name = name;
    const mixer = new AnimationMixer(scene);
    const clip = animations.find((item) => item.name === 'work')!;
    mixer.clipAction(clip).play();
    for (const moment of [0, 0.25, 0.5, 0.75]) {
      mixer.setTime(clip.duration * moment);
      scene.updateMatrixWorld(true);
      for (const bone of ['hand_l', 'hand_r']) {
        const wrist = scene.getObjectByName(bone)!.getWorldPosition(new Vector3());
        // Il banco è alto 0,9 m e il suo bordo sta a 0,38 m da chi lavora.
        expect(wrist.y).toBeGreaterThan(0.91);
        expect(wrist.y).toBeLessThan(1.0);
        expect(wrist.z).toBeGreaterThan(0.36);
      }
    }
  });

  it('dietro, sotto il gilet di Tullio, c’è solo la stoffa dei pantaloni', async () => {
    const { scene } = await loadModel('npc-tullio');
    scene.updateMatrixWorld(true);
    const layers: Mesh[] = [];
    scene.traverse((node) => {
      if (!(node instanceof SkinnedMesh)) return;
      const points = Array.from({ length: node.geometry.attributes.position!.count }, (_, i) =>
        node.getVertexPosition(i, new Vector3()).applyMatrix4(node.matrixWorld),
      );
      const still = new BufferGeometry().setFromPoints(points).setIndex(node.geometry.index);
      layers.push(new Mesh(still, new MeshBasicMaterial({ side: DoubleSide })));
    });
    const ray = new Raycaster();
    const behind = (x: number, y: number) => {
      ray.set(new Vector3(x, y, -1), new Vector3(0, 0, 1));
      const hits = ray.intersectObjects(layers);
      return hits.filter((hit) => hit.distance < hits[0]!.distance + 0.035).length;
    };
    for (const x of [-0.08, -0.04, 0, 0.04, 0.08]) {
      // Sotto l'orlo del gilet la camicia non c'è: niente lembi che affiorano dai pantaloni.
      expect(behind(x, 0.98)).toBe(1);
      expect(behind(x, 1.0)).toBe(1);
      expect(behind(x, 1.04)).toBeLessThanOrEqual(3);
    }
  });

  it('i ricci di Miro sono tondi, non schegge', async () => {
    const { scene } = await loadModel('npc-miro');
    const edges = new Map<string, Vector3[]>();
    scene.traverse((node) => {
      if (!(node instanceof SkinnedMesh)) return;
      const { position, uv } = node.geometry.attributes;
      const index = node.geometry.index!;
      for (let t = 0; t < index.count; t += 3) {
        const corners = [0, 1, 2].map((k) => index.getX(t + k));
        // Il riquadro dei capelli nella texture.
        if (!corners.every((i) => uv!.getX(i) > 0.5 && uv!.getX(i) < 0.75 && uv!.getY(i) < 0.25)) continue;
        const points = corners.map((i) => new Vector3().fromBufferAttribute(position!, i));
        const normal = new Triangle(points[0], points[1], points[2]).getNormal(new Vector3());
        const keys = points.map((point) =>
          point
            .toArray()
            .map((v) => v.toFixed(4))
            .join(','),
        );
        for (let k = 0; k < 3; k++) {
          const edge = [keys[k], keys[(k + 1) % 3]].sort().join('|');
          edges.set(edge, [...(edges.get(edge) ?? []), normal]);
        }
      }
    });
    const shared = [...edges.values()].filter((faces) => faces.length === 2);
    const sharp = shared.filter((faces) => faces[0]!.angleTo(faces[1]!) > Math.PI / 2);
    expect(shared.length).toBeGreaterThan(500);
    expect(sharp.length / shared.length).toBeLessThan(0.05);
  });
});

describe('la crocchia di Ada', () => {
  it('sta affondata nei capelli: non sporge oltre un palmo sopra il collo', async () => {
    const { scene } = await loadModel('npc-ada');
    scene.updateMatrixWorld(true);
    let top = -Infinity;
    scene.traverse((node) => {
      if (!(node instanceof SkinnedMesh)) return;
      for (let i = 0; i < node.geometry.attributes.position!.count; i++)
        top = Math.max(top, node.getVertexPosition(i, new Vector3()).applyMatrix4(node.matrixWorld).y);
    });
    // L'osso della testa è alla base del cranio; con la crocchia appoggiata sopra si arrivava a 28 cm.
    expect(top - scene.getObjectByName('head')!.getWorldPosition(new Vector3()).y).toBeLessThan(0.25);
  });
});
