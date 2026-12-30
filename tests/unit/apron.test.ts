import { AnimationMixer, BufferGeometry, Mesh, Raycaster, SkinnedMesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { loadModel } from './glb';

/** Il modello ha un materiale solo: i pezzi di stoffa si riconoscono dai triangoli che si toccano. */
function pieces(mesh: SkinnedMesh) {
  const position = mesh.geometry.getAttribute('position');
  const index = mesh.geometry.getIndex()!;
  const parent: number[] = Array.from({ length: position.count }, (_, i) => i);
  const root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i]!)));
  const join = (a: number, b: number) => (parent[root(a)] = root(b));
  const seen = new Map<string, number>();
  for (let i = 0; i < position.count; i++) {
    const key = [position.getX(i), position.getY(i), position.getZ(i)].map((v) => v.toFixed(4)).join();
    const twin = seen.get(key);
    if (twin === undefined) seen.set(key, i);
    else join(i, twin);
  }
  for (let i = 0; i < index.count; i += 3) {
    join(index.getX(i), index.getX(i + 1));
    join(index.getX(i), index.getX(i + 2));
  }
  const boxes = new Map<number, { low: Vector3; high: Vector3 }>();
  for (let i = 0; i < position.count; i++) {
    const point = mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld);
    const box = boxes.get(root(i));
    if (box) {
      box.low.min(point);
      box.high.max(point);
    } else boxes.set(root(i), { low: point.clone(), high: point.clone() });
  }
  return { boxes, of: (vertex: number) => root(vertex) };
}

describe('il grembiule di Nives', () => {
  it('resta davanti alle gambe mentre cammina', async () => {
    const { scene, animations } = await loadModel('npc-nives');
    const meshes: SkinnedMesh[] = [];
    scene.traverse((node) => {
      if (node instanceof SkinnedMesh) meshes.push(node);
    });
    scene.updateMatrixWorld(true);
    const body = meshes.map((mesh) => ({ mesh, ...pieces(mesh) }));

    // La gonna del grembiule: tutta davanti, larga, dalla vita a sopra il ginocchio.
    const skirts = body.flatMap(({ mesh, boxes }) =>
      [...boxes]
        .filter(
          ([, { low, high }]) =>
            low.z > 0 && high.x - low.x > 0.26 && low.y > 0.3 && low.y < 0.7 && high.y > 0.85,
        )
        .map(([id, box]) => ({ mesh, id, box })),
    );
    expect(skirts).toHaveLength(1);
    const skirt = skirts[0]!;
    const hem = skirt.box.low.y;

    const mixer = new AnimationMixer(scene);
    const walk = animations.find((clip) => clip.name === 'walk')!;
    mixer.clipAction(walk).play();
    const ray = new Raycaster();
    const forward = new Vector3(0, 0, -1);
    const [left, bottom, right, top] = [-0.1, hem + 0.04, 0.1, hem + 0.34];
    let covered = 0;
    let through = 0;
    for (let frame = 0; frame < 12; frame++) {
      mixer.setTime((walk.duration * frame) / 12);
      scene.updateMatrixWorld(true);
      // La posa si calcola una volta sola, e restano i soli triangoli davanti alla zona guardata.
      const posed = body.map(({ mesh, boxes, of }) => {
        const points = Array.from({ length: mesh.geometry.getAttribute('position').count }, (_, i) =>
          mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld),
        );
        const index = mesh.geometry.getIndex()!;
        const kept: Vector3[] = [];
        const ids: number[] = [];
        for (let i = 0; i < index.count; i += 3) {
          const [a, b, c] = [0, 1, 2].map((k) => points[index.getX(i + k)]!) as [Vector3, Vector3, Vector3];
          if (Math.max(a.x, b.x, c.x) < left || Math.min(a.x, b.x, c.x) > right) continue;
          if (Math.max(a.y, b.y, c.y) < bottom || Math.min(a.y, b.y, c.y) > top) continue;
          kept.push(a, b, c);
          ids.push(of(index.getX(i)));
        }
        const front = new Mesh(new BufferGeometry().setFromPoints(kept), mesh.material);
        return { front, ids, boxes, source: mesh };
      });
      for (let x = -0.09; x <= 0.091; x += 0.03) {
        for (let y = hem + 0.05; y <= hem + 0.33; y += 0.035) {
          ray.set(new Vector3(x, y, 2), forward);
          const hits = ray
            .intersectObjects(
              posed.map(({ front }) => front),
              false,
            )
            .map((hit) => {
              const part = posed.find(({ front }) => front === hit.object)!;
              const id = part.ids[hit.faceIndex!]!;
              return { mesh: part.source, id, low: part.boxes.get(id)!.low.y };
            });
          if (!hits.some((hit) => hit.mesh === skirt.mesh && hit.id === skirt.id)) continue;
          covered++;
          // Davanti al grembiule non deve esserci un pezzo che scende fino alle caviglie (i calzoni).
          if (hits[0]!.low < 0.2) through++;
        }
      }
    }
    expect(covered).toBeGreaterThan(200);
    expect(through).toBe(0);
  });
});
